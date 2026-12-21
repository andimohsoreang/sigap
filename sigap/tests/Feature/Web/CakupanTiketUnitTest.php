<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\FeatureAccess;
use App\Services\DispositionService;
use App\Services\NotificationService;
use App\Services\TicketService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * PRD-UNIT-KERJA F3: unit bercakupan "unit" hanya melihat tiket yang
 * didisposisikan kepadanya (beserta sub-unit), menanggapi setelah Terima, dan
 * bisa Mengembalikan tiket yang bukan kewenangannya.
 */
class CakupanTiketUnitTest extends TestCase
{
    use RefreshDatabase;

    private Unit $ditjen;

    private Unit $direktorat;

    private Unit $pusdatin;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->ditjen = Unit::create(['code' => 'DJ-PKT', 'name' => 'Ditjen Pengembangan Kawasan', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $this->direktorat = Unit::create(['code' => 'DJ-PKT-1', 'name' => 'Direktorat Penataan', 'level' => Unit::LEVEL_ESELON_2, 'parent_id' => $this->ditjen->id, 'cakupan_tiket' => 'unit']);
        $this->pusdatin = Unit::create(['code' => 'PUSDATIN', 'name' => 'Pusat Data dan Informasi', 'level' => Unit::LEVEL_ESELON_2]);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    private function petugas(Unit $unit, string $name = 'Petugas'): User
    {
        return User::factory()->admin(UserRole::AdminKawasan)->create(['name' => $name, 'unit_id' => $unit->id]);
    }

    private function ticket(string $title = 'Sertifikat lahan belum terbit'): Ticket
    {
        return app(TicketService::class)->create([
            'title' => $title,
            'description' => 'Sertifikat lahan usaha belum terbit sejak 2019.',
            'impact' => 'sedang',
            'province' => 'Kalimantan Tengah',
            'reporter_name' => 'Budi Santoso',
        ]);
    }

    private function dispose(Ticket $ticket, Unit $unit): void
    {
        app(DispositionService::class)->dispose($ticket, $unit, $this->super);
        $ticket->refresh();
    }

    /** @return list<string> */
    private function listedFor(User $user, array $query = []): array
    {
        $numbers = [];
        $this->actingAs($user)->get('/admin/tiket'.($query ? '?'.http_build_query($query) : ''))
            ->assertOk()
            ->assertInertia(function (Assert $page) use (&$numbers) {
                $numbers = collect($page->toArray()['props']['tickets']['data'])->pluck('nomor')->all();
            });

        return $numbers;
    }

    public function test_unit_officer_sees_only_tickets_of_own_unit_and_sub_units(): void
    {
        $kosong = $this->ticket('Belum didisposisi');
        $keDirektorat = $this->ticket('Untuk direktorat');
        $keDitjen = $this->ticket('Untuk ditjen');
        $kePusdatin = $this->ticket('Untuk pusdatin');
        $this->dispose($keDirektorat, $this->direktorat);
        $this->dispose($keDitjen, $this->ditjen);
        $this->dispose($kePusdatin, $this->pusdatin);

        // Direktorat: hanya tiketnya sendiri.
        $direktorat = $this->petugas($this->direktorat);
        $this->assertEqualsCanonicalizing([$keDirektorat->ticket_no], $this->listedFor($direktorat));
        $this->actingAs($direktorat)->get("/admin/tiket/{$keDitjen->ticket_no}")->assertForbidden();
        $this->actingAs($direktorat)->get("/admin/tiket/{$kosong->ticket_no}")->assertForbidden();

        // Eselon I: tiketnya + tiket sub-unitnya.
        $ditjen = $this->petugas($this->ditjen);
        $this->assertEqualsCanonicalizing([$keDirektorat->ticket_no, $keDitjen->ticket_no], $this->listedFor($ditjen));

        // Unit bercakupan "semua" (petugas layanan) dan Super Admin melihat semuanya.
        $petugasLayanan = $this->petugas($this->pusdatin);
        $this->assertCount(4, $this->listedFor($petugasLayanan));
        $this->assertCount(4, $this->listedFor($this->super));
    }

    public function test_unit_officer_must_accept_before_responding(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $andi = $this->petugas($this->direktorat, 'Andi');

        $this->actingAs($andi)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('boleh_kelola', false)
                ->where('disposisi.boleh_terima', true)
                ->where('disposisi.perlu_terima', true));
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/tanggapan", ['message' => 'Sedang kami cek.'])->assertForbidden();

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertSessionHas('success');

        $ticket->refresh();
        $this->assertSame($andi->id, $ticket->assignee_id);
        $this->assertSame(TicketDisposition::STATUS_ACCEPTED, $ticket->activeDisposition()->status);
        $this->actingAs($andi)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('boleh_kelola', true)
                ->where('disposisi.boleh_terima', false)
                ->where('disposisi.diterima_oleh', 'Andi'));
    }

    public function test_second_officer_cannot_accept_again(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $andi = $this->petugas($this->direktorat, 'Andi');
        $budi = $this->petugas($this->direktorat, 'Budi');

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertSessionHas('success');
        $this->actingAs($budi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")
            ->assertSessionHasErrors(['disposisi' => 'Disposisi ini sudah diterima oleh Andi.']);

        $this->assertSame($andi->id, $ticket->refresh()->assignee_id);
    }

    public function test_returning_sends_ticket_back_to_triage_with_reason(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $andi = $this->petugas($this->direktorat, 'Andi');
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima");

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/kembalikan", ['alasan' => ''])
            ->assertSessionHasErrors('alasan');

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/kembalikan", ['alasan' => 'Bukan kewenangan kami.'])
            ->assertRedirect(route('admin.tiket'));

        $ticket->refresh();
        $this->assertNull($ticket->unit_id);
        $this->assertNull($ticket->assignee_id);
        $this->assertSame('Bukan kewenangan kami.', TicketDisposition::query()->where('ticket_id', $ticket->id)->latest('id')->value('return_reason'));

        // Keluar dari cakupan unit; muncul di tab "Dikembalikan unit" petugas layanan.
        $this->actingAs($andi)->get("/admin/tiket/{$ticket->ticket_no}")->assertForbidden();
        $this->assertSame([$ticket->ticket_no], $this->listedFor($this->super, ['status' => 'aktif', 'unit' => 'kembali']));
        $this->actingAs($this->super)->get('/admin/tiket')
            ->assertInertia(fn (Assert $page) => $page->where('tab_counts.dikembalikan', 1));

        // Setelah didisposisikan ulang, tidak lagi terhitung "dikembalikan".
        $this->dispose($ticket, $this->pusdatin);
        $this->assertSame([], $this->listedFor($this->super, ['status' => 'aktif', 'unit' => 'kembali']));
    }

    public function test_triage_officers_cannot_accept_or_return(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $petugasLayanan = $this->petugas($this->pusdatin);
        $lain = $this->petugas($this->ditjen);
        Unit::query()->whereKey($this->ditjen->id)->update(['cakupan_tiket' => 'unit']);
        $kawan = $this->petugas(Unit::create(['code' => 'X', 'name' => 'Biro Lain', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit']));

        $this->actingAs($petugasLayanan)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertForbidden();
        $this->actingAs($kawan)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/kembalikan", ['alasan' => 'Bukan kami.'])->assertForbidden();
        // Induk boleh menerima tiket sub-unitnya (memantau dan bertindak).
        $this->actingAs($lain)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertSessionHas('success');
    }

    public function test_notifications_reach_only_officers_in_scope(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $direktorat = $this->petugas($this->direktorat);
        $pusdatinUnit = Unit::create(['code' => 'Y', 'name' => 'Biro Hukum', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit']);
        $hukum = $this->petugas($pusdatinUnit);
        $petugasLayanan = $this->petugas($this->pusdatin);

        $ids = app(NotificationService::class)->recipientsFor($ticket)->pluck('id')->all();

        $this->assertContains($direktorat->id, $ids);
        $this->assertContains($petugasLayanan->id, $ids);
        $this->assertContains($this->super->id, $ids);
        $this->assertNotContains($hukum->id, $ids);
    }

    public function test_custom_access_admin_uses_own_scope(): void
    {
        $ticket = $this->ticket();
        $this->dispose($ticket, $this->direktorat);
        $admin = $this->petugas($this->direktorat);

        $this->actingAs($this->super)->put("/admin/petugas/{$admin->id}/akses", [
            'mode' => 'khusus',
            'fitur' => ['tiket' => 'kelola'],
            'cakupan_tiket' => 'semua',
        ])->assertSessionHasNoErrors();
        $this->assertSame(FeatureAccess::SCOPE_ALL, FeatureAccess::ticketScope($admin->refresh()));

        // Kembali ikut unit: cakupan khusus dibuang.
        $this->actingAs($this->super)->put("/admin/petugas/{$admin->id}/akses", ['mode' => 'unit', 'cakupan_tiket' => 'semua']);
        $admin->refresh();
        $this->assertNull($admin->cakupan_tiket);
        $this->assertSame(FeatureAccess::SCOPE_UNIT, FeatureAccess::ticketScope($admin));
    }

    public function test_super_admin_sets_unit_scope(): void
    {
        $this->actingAs($this->super)->put("/admin/unit-kerja/{$this->pusdatin->id}/akses", ['mode' => 'bawaan', 'cakupan_tiket' => 'unit'])
            ->assertSessionHasNoErrors();

        $this->assertSame('unit', $this->pusdatin->refresh()->cakupan_tiket);
        $this->actingAs($this->super)->get('/admin/unit-kerja')
            ->assertInertia(fn (Assert $page) => $page->where('units', fn ($units) => collect($units)->firstWhere('id', $this->pusdatin->id)['cakupan_tiket'] === 'unit'));
    }

    public function test_existing_units_keep_seeing_everything_after_deploy(): void
    {
        $unit = Unit::create(['code' => 'Z', 'name' => 'Unit Lama', 'level' => Unit::LEVEL_ESELON_2]);
        $this->assertSame('semua', $unit->refresh()->cakupan_tiket);
        $this->assertSame(FeatureAccess::SCOPE_ALL, FeatureAccess::ticketScope($this->petugas($unit)));
    }
}
