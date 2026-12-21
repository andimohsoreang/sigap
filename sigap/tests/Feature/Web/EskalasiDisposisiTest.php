<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\Setting;
use App\Models\TicketDisposition;
use App\Models\Unit;
use App\Models\User;
use App\Services\DispositionEscalation;
use App\Services\DispositionService;
use App\Services\TicketService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Rapat 16 Des 2026: disposisi yang belum diterima unit dieskalasi. */
class EskalasiDisposisiTest extends TestCase
{
    use RefreshDatabase;

    private Unit $balai;

    private User $layanan;

    private User $petugasBalai;

    private User $petugasLain;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        // Senin 10.00 WIB: jam layanan.
        Carbon::setTestNow(Carbon::parse('2026-12-21 10:00', 'Asia/Jakarta'));

        $this->balai = Unit::create(['code' => 'BALAI-DENPASAR', 'name' => 'Balai Denpasar', 'level' => Unit::LEVEL_BALAI, 'cakupan_tiket' => 'unit']);
        $lain = Unit::create(['code' => 'BALAI-PEKANBARU', 'name' => 'Balai Pekanbaru', 'level' => Unit::LEVEL_BALAI, 'cakupan_tiket' => 'unit']);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->layanan = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => ['tiket' => 'kelola', 'disposisi' => 'kelola']]);
        $this->petugasBalai = User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $this->balai->id]);
        $this->petugasLain = User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $lain->id]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function disposed(): TicketDisposition
    {
        $ticket = app(TicketService::class)->create([
            'title' => 'Pelatihan transmigran ditunda',
            'description' => 'Jadwal pelatihan di balai ditunda tanpa kabar.',
            'impact' => 'sedang',
            'reporter_name' => 'Made Sudarma',
        ]);

        return app(DispositionService::class)->dispose($ticket, $this->balai, $this->layanan);
    }

    private function eventsFor(User $user): array
    {
        return $user->notifications()->get()->pluck('data.event')->all();
    }

    private function escalateAt(string $at): array
    {
        Carbon::setTestNow(Carbon::parse($at, 'Asia/Jakarta'));

        return app(DispositionEscalation::class)->run();
    }

    public function test_two_stage_escalation_until_accepted(): void
    {
        $d = $this->disposed();

        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-21 13:59'));

        $this->assertSame(['tahap1' => 1, 'tahap2' => 0], $this->escalateAt('2026-12-21 14:00'));
        $this->assertSame(1, $d->refresh()->escalation_level);
        $this->assertContains('disposisi_eskalasi', $this->eventsFor($this->petugasBalai));
        $this->assertContains('disposisi_eskalasi', $this->eventsFor($this->layanan));
        $this->assertNotContains('disposisi_eskalasi', $this->eventsFor($this->petugasLain));
        $this->assertNotContains('disposisi_eskalasi', $this->eventsFor($this->super));

        // Tidak dikirim ulang sebelum jeda berikutnya.
        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-21 16:30'));

        // Di luar jam layanan tidak berjalan; tahap 2 menunggu hari kerja berikutnya.
        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-21 20:00'));
        $this->assertSame(['tahap1' => 0, 'tahap2' => 1], $this->escalateAt('2026-12-22 08:15'));
        $this->assertSame(2, $d->refresh()->escalation_level);
        $this->assertContains('disposisi_eskalasi', $this->eventsFor($this->super));
        $this->assertSame(2, ActivityLog::query()->where('action', 'disposisi.eskalasi')->count());

        // Tahap terakhir: tidak ada kiriman lagi.
        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-23 10:00'));
    }

    public function test_accepted_disposition_and_zero_setting_are_not_escalated(): void
    {
        $d = $this->disposed();
        app(DispositionService::class)->accept($d->ticket, $this->petugasBalai);
        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-21 15:00'));

        Setting::put(DispositionEscalation::SETTING_HOURS, 0);
        $this->disposed();
        $this->assertSame(['tahap1' => 0, 'tahap2' => 0], $this->escalateAt('2026-12-22 15:00'));
    }

    public function test_setting_is_saved_from_pengaturan(): void
    {
        $this->actingAs($this->super)->put('/admin/pengaturan', ['disposition_escalation_hours' => 2])
            ->assertSessionHasNoErrors();
        $this->assertSame(2, DispositionEscalation::hours());

        $this->actingAs($this->super)->put('/admin/pengaturan', ['disposition_escalation_hours' => 100])
            ->assertSessionHasErrors('disposition_escalation_hours');
    }

    public function test_ticket_list_shows_how_long_disposition_waits(): void
    {
        $d = $this->disposed();
        $no = $d->ticket->ticket_no;

        Carbon::setTestNow(Carbon::parse('2026-12-21 12:30', 'Asia/Jakarta'));
        $this->actingAs($this->layanan)->get('/admin/tiket')
            ->assertInertia(fn ($p) => $p->where('tickets.data.0.nomor', $no)
                ->where('tickets.data.0.belum_diterima.jam', 2)
                ->where('tickets.data.0.belum_diterima.unit', 'Balai Denpasar')
                ->where('tickets.data.0.belum_diterima.lewat', false));

        Carbon::setTestNow(Carbon::parse('2026-12-21 15:00', 'Asia/Jakarta'));
        $this->actingAs($this->layanan)->get('/admin/tiket')
            ->assertInertia(fn ($p) => $p->where('tickets.data.0.belum_diterima.jam', 5)
                ->where('tickets.data.0.belum_diterima.lewat', true));

        app(DispositionService::class)->accept($d->ticket->refresh(), $this->petugasBalai);
        $this->actingAs($this->layanan)->get('/admin/tiket')
            ->assertInertia(fn ($p) => $p->where('tickets.data.0.belum_diterima', null));
    }
}
