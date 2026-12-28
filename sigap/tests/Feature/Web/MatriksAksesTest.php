<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Events\NotificationBroadcast;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Services\NotificationService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Matriks & Sebaran Wilayah: hanya pengaduan publik, penjelasan untuk admin
 * tanpa akses tiket, periode Sebaran Wilayah, data akun di shared props, dan
 * riwayat lonceng notifikasi yang tersimpan.
 */
class MatriksAksesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-15 10:00:00');
        $this->seed(MasterSeeder::class);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function superAdmin(): User
    {
        return User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    /** @param  array<string, string>  $fitur */
    private function adminWith(array $fitur, array $attributes = []): User
    {
        return User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $fitur] + $attributes);
    }

    /** @param  array<string, mixed>  $attributes */
    private function ticket(array $attributes = []): Ticket
    {
        return Ticket::factory()->create($attributes + [
            'status' => TicketStatus::Baru,
            'province' => 'Papua Selatan',
            'created_at' => now()->subDays(2),
        ]);
    }

    public function test_matriks_counts_only_public_tickets_like_ticket_management(): void
    {
        $this->ticket();
        $this->ticket();
        $this->ticket(['is_internal' => true, 'province' => null]);

        $this->actingAs($this->superAdmin())
            ->get('/admin/matriks')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.total', 2)
                ->has('tickets.data', 2)
                ->where('tickets.meta.total', 2)
                ->where('akses_tiket', true)
                ->missing('own_region')
                // Baris "Formulir internal pegawai" tidak muncul lagi.
                ->has('rekap.matriks.rows', 7)
                ->where('rekap.kawasan.0.label', 'Papua Selatan'));

        $this->get('/admin/tiket')->assertInertia(fn (Assert $page) => $page->where('tickets.meta.total', 2));
    }

    public function test_admin_with_matriks_but_no_ticket_feature_gets_explanation_flag(): void
    {
        $this->ticket();

        $this->actingAs($this->adminWith(['matriks' => 'lihat', 'tiket_internal' => 'lihat']))
            ->get('/admin/matriks')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('akses_tiket', false)
                ->where('rekap.total', 0));
    }

    public function test_sebaran_wilayah_follows_period_and_excludes_internal_tickets(): void
    {
        $this->ticket();
        $this->ticket(['created_at' => now()->subMonths(2)]);
        $this->ticket(['is_internal' => true, 'province' => null]);
        $admin = $this->superAdmin();

        // Bawaan bulan berjalan, sama dengan Matriks.
        $this->actingAs($admin)
            ->get('/admin/kawasan')
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/sebaran-wilayah')
                ->where('periode.value', '2026-10')
                ->where('periode.label', 'Oktober 2026')
                ->where('total', 1)
                ->where('tanpa_provinsi', 0)
                ->where('rows.0.provinsi', 'Papua Selatan')
                ->where('months.0.value', '2026-10'));

        $this->get('/admin/kawasan?periode=semua')
            ->assertInertia(fn (Assert $page) => $page
                ->where('periode.label', 'Semua waktu')
                ->where('total', 2)
                ->where('tanpa_provinsi', 0));

        $this->get('/admin/kawasan?periode=2026-08')
            ->assertInertia(fn (Assert $page) => $page->where('total', 1));
    }

    public function test_shared_props_describe_ticket_scope_and_unit(): void
    {
        $unit = Unit::create(['code' => 'PUSDATIN', 'name' => 'Pusat Data dan Informasi', 'short_name' => 'Pusdatin', 'level' => Unit::LEVEL_ESELON_2]);
        $unitAdmin = $this->adminWith(['matriks' => 'lihat', 'tiket' => 'lihat'], ['cakupan_tiket' => 'unit', 'unit_id' => $unit->id]);
        $tanpaUnit = $this->adminWith(['matriks' => 'lihat', 'tiket' => 'lihat'], ['cakupan_tiket' => 'unit', 'unit_id' => null]);

        $this->actingAs($unitAdmin)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.cakupan_tiket', 'unit')
            ->where('auth.user.unit', 'Pusdatin')
            // Tanpa Pesan Masuk: antrean chat tidak dikirim, sidebar menyembunyikannya.
            ->where('chat_waiting', null));

        $this->actingAs($tanpaUnit)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.cakupan_tiket', 'unit')
            ->where('auth.user.unit', null));

        $this->actingAs($this->superAdmin())->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.cakupan_tiket', 'semua'));
    }

    public function test_bell_history_is_stored_shared_and_marked_read(): void
    {
        Event::fake([NotificationBroadcast::class]);
        $admin = $this->superAdmin();
        $other = $this->superAdmin();

        app(NotificationService::class)->notify([
            'event' => 'status',
            'title' => 'Tiket TKT-1',
            'body' => 'Status: diproses',
            'cta_url' => '/admin/tiket/TKT-1',
        ], $admin);
        Carbon::setTestNow(now()->addMinute());
        app(NotificationService::class)->notify([
            'event' => 'luar',
            'title' => 'Tautan luar',
            'body' => 'Tidak boleh dibuka',
            'cta_url' => 'https://contoh.test/x',
        ], $admin);

        $id = $admin->notifications()->where('data->event', 'status')->value('id');
        $this->assertNotNull($id);
        // Siaran langsung membawa id yang sama agar lonceng tidak dobel.
        Event::assertDispatched(NotificationBroadcast::class, fn (NotificationBroadcast $e) => $e->broadcastWith()['id'] === $id);

        $this->actingAs($admin)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('notifikasi.belum_dibaca', 2)
            ->has('notifikasi.items', 2)
            ->where('notifikasi.items.1.judul', 'Tiket TKT-1')
            ->where('notifikasi.items.1.url', '/admin/tiket/TKT-1')
            ->where('notifikasi.items.0.url', null)
            ->where('notifikasi.items.0.dibaca', false));

        // Riwayat orang lain tidak ikut.
        $this->actingAs($other)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('notifikasi.belum_dibaca', 0)
            ->has('notifikasi.items', 0));

        $this->actingAs($admin)->post('/admin/notifikasi/dibaca')->assertRedirect();

        $this->actingAs($admin)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('notifikasi.belum_dibaca', 0)
            ->has('notifikasi.items', 2)
            ->where('notifikasi.items.0.dibaca', true));
    }

    public function test_bell_mark_read_is_admin_only(): void
    {
        $warga = User::factory()->create();

        $this->post('/admin/notifikasi/dibaca')->assertRedirect('/masuk');
        // Bukan admin: ditolak middleware peran (dialihkan, tidak diproses).
        $this->actingAs($warga)->post('/admin/notifikasi/dibaca')->assertRedirect();
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_bell_notifications_can_be_deleted_one_by_one_or_all(): void
    {
        Event::fake([NotificationBroadcast::class]);
        $admin = $this->superAdmin();
        $other = $this->superAdmin();
        $payload = ['event' => 'status', 'title' => 'Tiket TKT-1', 'body' => 'Status: diproses', 'cta_url' => '/admin/tiket/TKT-1'];
        app(NotificationService::class)->notify($payload, $admin);
        app(NotificationService::class)->notify($payload, $admin);
        app(NotificationService::class)->notify($payload, $other);

        $mine = $admin->notifications()->pluck('id');
        $theirs = $other->notifications()->value('id');

        // Notifikasi akun lain tidak bisa dihapus.
        $this->actingAs($admin)->delete("/admin/notifikasi/{$theirs}")->assertRedirect();
        $this->assertDatabaseHas('notifications', ['id' => $theirs]);

        $this->actingAs($admin)->delete("/admin/notifikasi/{$mine[0]}")->assertRedirect();
        $this->assertDatabaseMissing('notifications', ['id' => $mine[0]]);
        $this->assertDatabaseHas('notifications', ['id' => $mine[1]]);

        $this->actingAs($admin)->delete('/admin/notifikasi')->assertRedirect();
        $this->assertSame(0, $admin->notifications()->count());
        $this->assertSame(1, $other->notifications()->count());

        // Bukan admin ditolak.
        $warga = User::factory()->create();
        $this->actingAs($warga)->delete("/admin/notifikasi/{$theirs}")->assertRedirect();
        $this->assertDatabaseHas('notifications', ['id' => $theirs]);
    }
}
