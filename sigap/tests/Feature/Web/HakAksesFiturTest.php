<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\ChatConversation;
use App\Models\Portal;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\ContactCenter\ChatService;
use App\Modules\Referral\ReferralService;
use App\Services\NotificationService;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;
use ReflectionMethod;
use Tests\TestCase;

/** Hak akses fitur panel admin: checklist Lihat/Kelola per unit kerja dan per admin. */
class HakAksesFiturTest extends TestCase
{
    use RefreshDatabase;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    /** @param  array<string, string>|null  $fitur  null = ikuti unit/bawaan */
    private function kawasan(?array $fitur = null, ?Unit $unit = null): User
    {
        $user = User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $unit?->id]);
        $user->forceFill(['fitur' => $fitur])->save();

        return $user->fresh();
    }

    private function unit(?array $fitur): Unit
    {
        $unit = Unit::query()->create(['code' => 'UJI-'.fake()->unique()->numerify('###'), 'name' => 'Unit Uji', 'level' => array_key_first(Unit::LEVELS), 'is_active' => true]);
        $unit->forceFill(['fitur' => $fitur])->save();

        return $unit->fresh();
    }

    public function test_admin_kawasan_without_checklist_keeps_previous_access(): void
    {
        $kawasan = $this->kawasan();

        $this->assertSame(FeatureAccess::SOURCE_ROLE, FeatureAccess::source($kawasan));
        $this->assertSame(FeatureAccess::normalize(FeatureAccess::ADMIN_KAWASAN_DEFAULT), FeatureAccess::grants($kawasan));

        $this->actingAs($kawasan)->get('/admin/matriks')->assertOk();
        $this->actingAs($kawasan)->get('/admin/portal')->assertInertia(fn (Assert $p) => $p->where('can_edit', false));
        $this->actingAs($kawasan)->post('/admin/portal', [])->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/kawasan')->assertOk();
        $this->actingAs($kawasan)->post('/admin/kawasan', [])->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/kanal')->assertInertia(fn (Assert $p) => $p->where('can_edit', false));
        $this->actingAs($kawasan)->get('/admin/pengaturan')->assertInertia(fn (Assert $p) => $p->where('can_view', true)->where('can_edit', false));
        $this->actingAs($kawasan)->get('/admin/pengetahuan')->assertInertia(fn (Assert $p) => $p->where('can_edit', true)->where('can_publish', false));
        $this->actingAs($kawasan)->get('/admin/pengetahuan/tinjau')->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/tiket-internal')->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/log-aktivitas')->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/kesehatan-ai')->assertForbidden();
        $this->actingAs($kawasan)->get('/admin/petugas')->assertForbidden();
    }

    public function test_super_admin_always_has_everything(): void
    {
        $this->super->forceFill(['fitur' => []])->save();

        $this->assertSame(FeatureAccess::everything(), FeatureAccess::grants($this->super->fresh()));
        $this->actingAs($this->super->fresh())->get('/admin/log-aktivitas')->assertOk();
    }

    public function test_admin_follows_unit_unless_set_individually(): void
    {
        $unit = $this->unit(['portal' => 'kelola', 'tiket' => 'lihat']);
        $follows = $this->kawasan(null, $unit);
        $custom = $this->kawasan(['log_aktivitas' => 'lihat'], $unit);

        $this->assertSame(FeatureAccess::SOURCE_UNIT, FeatureAccess::source($follows));
        $this->assertSame(['tiket' => 'lihat', 'portal' => 'kelola'], FeatureAccess::grants($follows));
        $this->assertSame(['log_aktivitas' => 'lihat'], FeatureAccess::grants($custom));

        // Unit tanpa checklist = akses bawaan peran.
        $plain = $this->kawasan(null, $this->unit(null));
        $this->assertSame(FeatureAccess::SOURCE_ROLE, FeatureAccess::source($plain));
    }

    public function test_inactive_admin_has_no_feature(): void
    {
        $kawasan = $this->kawasan();
        $kawasan->forceFill(['is_active' => false])->save();

        $this->assertFalse($kawasan->fresh()->canFeature(Feature::Matriks));
    }

    public function test_custom_checklist_controls_pages_menu_and_home(): void
    {
        $kawasan = $this->kawasan(['portal' => 'kelola']);

        $this->actingAs($kawasan)->get('/admin')->assertRedirect('/admin/portal');
        $this->actingAs($kawasan)->get('/admin/portal')
            ->assertInertia(fn (Assert $p) => $p->where('can_edit', true)
                ->where('auth.user.fitur', ['portal' => 'kelola'])
                ->where('chat_unread', null)
                ->where('rujukan_perlu', null));
        $this->actingAs($kawasan)->post('/admin/portal', [
            'code' => 'uji', 'name' => 'Portal Uji', 'url' => 'https://contoh.go.id/', 'audience' => 'publik', 'purpose' => 'Uji hak akses',
        ])->assertSessionHas('success');

        foreach (['/admin/matriks', '/admin/tiket', '/admin/chat', '/admin/rujukan', '/admin/input-manual', '/admin/pengetahuan', '/admin/kanal'] as $url) {
            $response = $this->actingAs($kawasan)->get($url);
            $url === '/admin/matriks' ? $response->assertRedirect('/admin/portal') : $response->assertForbidden();
        }
        $this->actingAs($kawasan)->get('/admin/chat/belum-dibaca')->assertForbidden();
    }

    public function test_admin_without_any_feature_can_still_edit_own_profile(): void
    {
        $kawasan = $this->kawasan([]);

        $this->actingAs($kawasan)->get('/admin')->assertRedirect('/admin/pengaturan')->assertSessionHas('error');
        $this->actingAs($kawasan)->get('/admin/pengaturan')
            ->assertInertia(fn (Assert $p) => $p->where('can_view', false)->where('settings', null)->where('categories', []));
        $this->actingAs($kawasan)->put('/admin/profil', ['name' => $kawasan->name, 'email' => 'saya@transmigrasi.go.id', 'current_password' => 'password'])->assertSessionHasNoErrors();
        $this->assertSame('saya@transmigrasi.go.id', $kawasan->fresh()->email);
        $this->actingAs($kawasan)->put('/admin/pengaturan', [])->assertForbidden();
    }

    public function test_view_only_ticket_access_cannot_change_tickets(): void
    {
        $public = Ticket::factory()->create(['is_internal' => false]);
        $internal = Ticket::factory()->create(['is_internal' => true]);
        $viewer = $this->kawasan(['tiket' => 'lihat']);

        $this->actingAs($viewer)->get("/admin/tiket/{$public->ticket_no}")->assertOk();
        $this->actingAs($viewer)->get("/admin/tiket/{$internal->ticket_no}")->assertForbidden();
        $this->actingAs($viewer)->post("/admin/tiket/{$public->ticket_no}/status", ['status' => 'diproses'])->assertForbidden();
        $this->actingAs($viewer)->post("/admin/tiket/{$public->ticket_no}/tanggapan", ['body' => 'Halo'])->assertForbidden();

        $internalOnly = $this->kawasan(['tiket_internal' => 'lihat']);
        $this->actingAs($internalOnly)->get("/admin/tiket/{$internal->ticket_no}")->assertOk();
        $this->actingAs($internalOnly)->get("/admin/tiket/{$public->ticket_no}")->assertForbidden();
        $this->actingAs($internalOnly)->get('/admin/tiket-internal')->assertOk();
        $this->assertSame([$internal->id], Ticket::query()->visibleTo($internalOnly)->pluck('id')->all());
        $this->assertSame([], Ticket::query()->visibleTo($this->kawasan([]))->pluck('id')->all());
    }

    public function test_view_only_chat_reader_does_not_clear_unread_badge(): void
    {
        $conversation = ChatConversation::create(['guest_token' => 'g', 'subject' => 'Live Chat (Tamu)']);
        app(ChatService::class)->send($conversation, 'Halo, ada yang bisa bantu?', 'guest');
        $viewer = $this->kawasan(['pesan_masuk' => 'lihat']);

        $this->actingAs($viewer)->get("/admin/chat?tab=semua&conversation={$conversation->id}")->assertOk();
        $this->actingAs($viewer)->postJson("/admin/chat/{$conversation->id}/baca")->assertOk();
        $this->assertSame(1, $conversation->fresh()->unread_admin);
        $this->assertNull($conversation->messages()->first()->read_at);

        $handler = $this->kawasan(['pesan_masuk' => 'kelola']);
        $this->actingAs($handler)->get("/admin/chat?tab=semua&conversation={$conversation->id}")->assertOk();
        $this->assertSame(0, $conversation->fresh()->unread_admin);
    }

    public function test_disposition_and_publishing_can_be_granted_to_admin_kawasan(): void
    {
        $ticket = Ticket::factory()->create(['is_internal' => false]);
        $kawasan = $this->kawasan(['tiket' => 'kelola', 'disposisi' => 'kelola', 'pengetahuan' => 'lihat', 'terbitkan_pengetahuan' => 'kelola']);

        $this->actingAs($kawasan)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $p) => $p->has('disposisi'));
        $this->actingAs($kawasan)->get('/admin/pengetahuan/tinjau')->assertOk();
        $this->actingAs($kawasan)->get('/admin/pengetahuan')->assertInertia(fn (Assert $p) => $p->where('can_edit', false)->where('can_publish', true));
        $this->actingAs($kawasan)->post('/admin/pengetahuan', [])->assertForbidden();
    }

    public function test_admin_api_follows_the_same_checklist(): void
    {
        Sanctum::actingAs($this->kawasan(['portal' => 'lihat']));

        $this->getJson('/api/v1/admin/tickets')->assertForbidden();
        $this->getJson('/api/v1/admin/rekap')->assertForbidden();
        $this->getJson('/api/v1/admin/kawasan')->assertForbidden();
    }

    public function test_notifications_and_referrals_only_reach_admins_with_the_feature(): void
    {
        $ticket = Ticket::factory()->create(['is_internal' => false]);
        $withTickets = $this->kawasan();
        $withoutTickets = $this->kawasan(['portal' => 'lihat']);

        $recipients = app(NotificationService::class)->recipientsFor($ticket)->pluck('id');
        $this->assertContains($withTickets->id, $recipients);
        $this->assertContains($this->super->id, $recipients);
        $this->assertNotContains($withoutTickets->id, $recipients);

        // Pembagian rujukan: admin tanpa fitur Rujukan dilewati walau bebannya paling ringan.
        User::query()->whereKeyNot($withoutTickets->id)->update(['is_active' => false]);
        $this->assertNull(app(ReferralService::class)->leastLoadedAdmin());
        User::query()->whereKey($withTickets->id)->update(['is_active' => true]);
        $this->assertSame($withTickets->id, app(ReferralService::class)->leastLoadedAdmin()?->id);
    }

    public function test_super_admin_sets_admin_and_unit_access(): void
    {
        $unit = $this->unit(null);
        $kawasan = $this->kawasan(null, $unit);

        $this->actingAs($this->super)->put("/admin/unit-kerja/{$unit->id}/akses", ['mode' => 'atur', 'fitur' => ['tiket' => 'lihat', 'matriks' => 'lihat']])
            ->assertSessionHas('success');
        $this->assertSame(['matriks' => 'lihat', 'tiket' => 'lihat'], FeatureAccess::grants($kawasan->fresh()));

        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/akses", ['mode' => 'khusus', 'fitur' => ['portal' => 'kelola']])
            ->assertSessionHas('success');
        $this->assertSame(['portal' => 'kelola'], FeatureAccess::grants($kawasan->fresh()));

        // Tingkat yang tidak tersedia ditolak, bukan disesuaikan diam-diam.
        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/akses", ['mode' => 'khusus', 'fitur' => ['matriks' => 'kelola']])
            ->assertSessionHasErrors('fitur');
        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/akses", ['mode' => 'khusus', 'fitur' => ['daftar_admin' => 'lihat']])
            ->assertSessionHasErrors('fitur');

        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/akses", ['mode' => 'unit'])->assertSessionHas('success');
        $this->assertNull($kawasan->fresh()->fitur);
        $this->actingAs($this->super)->put("/admin/unit-kerja/{$unit->id}/akses", ['mode' => 'bawaan'])->assertSessionHas('success');
        $this->assertSame(FeatureAccess::SOURCE_ROLE, FeatureAccess::source($kawasan->fresh()));

        $this->actingAs($this->super)->put("/admin/petugas/{$this->super->id}/akses", ['mode' => 'khusus', 'fitur' => []])->assertSessionHas('error');
        $this->assertDatabaseHas('activity_logs', ['action' => 'admin.access_updated']);
        $this->assertDatabaseHas('activity_logs', ['action' => 'unit.access_updated']);

        // Admin biasa tidak dapat mengatur hak akses, termasuk miliknya sendiri.
        $this->actingAs($kawasan->fresh())->put("/admin/petugas/{$kawasan->id}/akses", ['mode' => 'khusus', 'fitur' => FeatureAccess::everything()])->assertForbidden();
    }

    public function test_deactivating_admin_signs_them_out_and_blocks_the_panel(): void
    {
        config(['session.driver' => 'database']);
        $kawasan = $this->kawasan();
        DB::table('sessions')->insert(['id' => 'sesi-uji', 'user_id' => $kawasan->id, 'payload' => '', 'last_activity' => time()]);
        $kawasan->createToken('uji');

        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/status", ['aktif' => false])->assertSessionHas('success');

        $this->assertFalse($kawasan->fresh()->is_active);
        $this->assertDatabaseMissing('sessions', ['id' => 'sesi-uji']);
        $this->assertSame(0, $kawasan->tokens()->count());
        $this->assertDatabaseHas('activity_logs', ['action' => 'admin.deactivated']);
        $this->actingAs($kawasan->fresh())->get('/admin/matriks')->assertRedirect();

        $this->actingAs($this->super)->put("/admin/petugas/{$kawasan->id}/status", ['aktif' => true])->assertSessionHas('success');
        $this->assertTrue($kawasan->fresh()->is_active);
    }

    public function test_super_admin_cannot_lock_the_panel(): void
    {
        $this->actingAs($this->super)->put("/admin/petugas/{$this->super->id}/status", ['aktif' => false])->assertSessionHas('error');
        $this->actingAs($this->super)->delete("/admin/petugas/{$this->super->id}")->assertSessionHas('error');
        $this->assertTrue($this->super->fresh()->is_active);

        // Super Admin lain boleh dinonaktifkan selama masih ada Super Admin aktif.
        $other = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($this->super)->put("/admin/petugas/{$other->id}/status", ['aktif' => false])->assertSessionHas('success');
        $this->actingAs($other->fresh())->get('/admin/petugas')->assertRedirect();
    }

    public function test_only_admin_without_history_can_be_deleted(): void
    {
        $fresh = $this->kawasan();
        $worked = $this->kawasan();
        ActivityLog::query()->create(['user_id' => $worked->id, 'action' => 'auth.login', 'description' => 'Masuk']);

        $this->actingAs($this->super)->get('/admin/petugas')->assertInertia(fn (Assert $p) => $p
            ->where('admins', fn ($rows) => collect($rows)->firstWhere('id', $fresh->id)['blokir_hapus'] === null
                && collect($rows)->firstWhere('id', $worked->id)['blokir_hapus'] === 'sudah punya riwayat log aktivitas'));

        $this->actingAs($this->super)->delete("/admin/petugas/{$worked->id}")->assertSessionHas('error');
        $this->assertModelExists($worked);

        $this->actingAs($this->super)->delete("/admin/petugas/{$fresh->id}")->assertSessionHas('success');
        $this->assertModelMissing($fresh);
        $this->assertDatabaseHas('activity_logs', ['action' => 'admin.deleted', 'user_id' => $this->super->id]);

        $this->actingAs($worked->fresh())->delete("/admin/petugas/{$this->super->id}")->assertForbidden();
    }

    /**
     * Setiap route panel/API admin yang bukan khusus Super Admin harus
     * diperiksa hak akses fiturnya di controller, agar route baru tidak
     * lolos tanpa checklist.
     */
    public function test_every_admin_route_checks_a_feature(): void
    {
        $exempt = [
            // Beranda mengarahkan ke fitur pertama; profil sendiri selalu boleh.
            'AdminController@matriks', 'AdminController@pengaturan', 'AdminController@updateOwnProfile',
            // Lonceng notifikasi milik sendiri.
            'NotifikasiController@markRead', 'NotifikasiController@destroy', 'NotifikasiController@destroyAll',
            'PushSubscriptionController@store', 'PushSubscriptionController@destroy',
        ];
        $checks = '/requireFeature\(|authorize\(\'(view|update|reply|viewInternal|create|updateRegion|respondDisposition)\'|authorizeOwner\(|authorizeHandler\(|TicketConversationService::may(View|Handle)\(/';

        $unchecked = collect(Route::getRoutes()->getRoutes())
            ->filter(fn (RouteDefinition $r) => (str_starts_with($r->uri(), 'admin') || str_starts_with($r->uri(), 'api/v1/admin'))
                && ! in_array('role:super_admin', $r->gatherMiddleware(), true)
                && is_string($r->getAction('uses')) && str_contains($r->getAction('uses'), '@')
                && ! str_contains($r->getAction('uses'), 'RedirectController'))
            ->reject(function (RouteDefinition $r) use ($exempt, $checks) {
                [$class, $method] = explode('@', $r->getAction('uses'));
                if (in_array(class_basename($class).'@'.$method, $exempt, true)) {
                    return true;
                }
                $ref = new ReflectionMethod($class, $method);
                $lines = array_slice(file($ref->getFileName()), $ref->getStartLine() - 1, $ref->getEndLine() - $ref->getStartLine() + 1);

                return preg_match($checks, implode('', $lines)) === 1;
            })
            ->map(fn (RouteDefinition $r) => $r->methods()[0].' '.$r->uri())
            ->values()
            ->all();

        $this->assertSame([], $unchecked, 'Route admin tanpa pemeriksaan fitur.');
        $this->assertTrue(Portal::query()->exists());
        $this->assertTrue(Level::Kelola->rank() > Level::Lihat->rank());
    }
}
