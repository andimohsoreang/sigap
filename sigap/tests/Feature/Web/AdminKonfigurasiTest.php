<?php

namespace Tests\Feature\Web;

use App\Enums\TicketImpact;
use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\ChatConversation;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Services\SlaCalculator;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Perbaikan halaman konfigurasi admin: Pengaturan, Kategori, Kanal, Daftar
 * Admin (ubah data, atur ulang sandi, pengalihan pekerjaan), Unit Kerja.
 */
class AdminKonfigurasiTest extends TestCase
{
    use RefreshDatabase;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    private function kawasan(array $attrs = []): User
    {
        return User::factory()->admin(UserRole::AdminKawasan)->create($attrs);
    }

    /* ------------------------------ Pengaturan ------------------------------ */

    public function test_pengaturan_hides_unused_settings_and_shows_sla_per_impact(): void
    {
        Setting::put('sla_response_minutes', 45);

        $this->actingAs($this->super)->get('/admin/pengaturan')
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/pengaturan')
                ->where('settings', ['ews_enabled' => true, 'ews_warning_hours' => 24, 'citizen_reminder_minutes' => 15, 'chat_auto_assign' => true, 'chat_reclaim_minutes' => 5, 'disposition_escalation_hours' => 4, 'whatsapp_cc_number' => '', 'whatsapp_cc_account' => ''])
                ->has('sla_dampak', 4)
                ->where('sla_dampak.0', ['dampak' => 'Kritis', 'respons_jam' => 24, 'selesai_hari' => 3])
                ->where('sla_dampak.3', ['dampak' => 'Rendah', 'respons_jam' => 120, 'selesai_hari' => 14]));
    }

    public function test_saving_only_ews_keeps_hidden_settings(): void
    {
        Setting::put('sla_response_minutes', 45);
        Setting::put('auto_disposition', true);

        $this->actingAs($this->super)->put('/admin/pengaturan', ['ews_enabled' => false])
            ->assertRedirect()->assertSessionHasNoErrors();

        $this->assertFalse((bool) Setting::get('ews_enabled'));
        $this->assertSame(45, Setting::get('sla_response_minutes'));
        $this->assertTrue((bool) Setting::get('auto_disposition'));
    }

    /* ------------------------------ Kategori -------------------------------- */

    public function test_duplicate_or_too_long_category_name_is_a_field_error(): void
    {
        $this->actingAs($this->super)->post('/admin/kategori', ['name' => 'Infrastruktur Dasar'])
            ->assertSessionHasErrors(['name' => 'Nama kategori sudah dipakai.']);
        // Beda huruf besar/kecil tetap bentrok di slug.
        $this->actingAs($this->super)->post('/admin/kategori', ['name' => 'infrastruktur dasar'])
            ->assertSessionHasErrors(['slug' => 'Nama kategori sudah dipakai.']);
        $this->actingAs($this->super)->post('/admin/kategori', ['name' => str_repeat('a', 101)])
            ->assertSessionHasErrors('name');

        $this->assertSame(4, Category::count());
    }

    public function test_category_sla_days_is_optional_and_bounded(): void
    {
        $this->actingAs($this->super)->post('/admin/kategori', ['name' => 'Air Bersih', 'sla_days' => 5])
            ->assertSessionHasNoErrors();
        $this->actingAs($this->super)->post('/admin/kategori', ['name' => 'Jalan Desa'])
            ->assertSessionHasNoErrors();

        $air = Category::where('name', 'Air Bersih')->firstOrFail();
        $this->assertSame(5, $air->sla_days);
        $this->assertNull(Category::where('name', 'Jalan Desa')->value('sla_days'));

        foreach ([0, 61, 'abc'] as $bad) {
            $this->actingAs($this->super)->put("/admin/kategori/{$air->id}", ['sla_days' => $bad])->assertSessionHasErrors('sla_days');
        }
        $this->actingAs($this->super)->put("/admin/kategori/{$air->id}", ['sla_days' => 2])->assertSessionHasNoErrors();
        $this->assertSame(2, $air->fresh()->sla_days);
        $this->assertDatabaseHas('activity_logs', ['action' => 'category.updated']);

        // Batas kategori dipakai bila lebih ketat dari dampak.
        $this->assertSame(2, app(SlaCalculator::class)->resolveDays(TicketImpact::Rendah, $air->fresh()->sla_days));

        $this->actingAs($this->super)->put("/admin/kategori/{$air->id}", ['sla_days' => null])->assertSessionHasNoErrors();
        $this->assertNull($air->fresh()->sla_days);
    }

    public function test_only_pengaturan_kelola_can_update_category(): void
    {
        $category = Category::firstOrFail();

        $this->actingAs($this->kawasan())->put("/admin/kategori/{$category->id}", ['sla_days' => 3])->assertForbidden();
    }

    /* ------------------------------- Kanal ---------------------------------- */

    public function test_channel_validation_matches_required_fields_on_screen(): void
    {
        $this->actingAs($this->super)->post('/admin/kanal', ['type' => 'sosmed', 'name' => '@kemen'])
            ->assertSessionHasErrors(['account_name', 'url']);
        $this->actingAs($this->super)->post('/admin/kanal', ['type' => 'kantor', 'name' => 'Dinas Papua'])
            ->assertSessionHasErrors(['account_name' => 'Penanggung jawab (PIC) wajib diisi.']);
        $this->actingAs($this->super)->post('/admin/kanal', ['type' => 'nasional', 'name' => 'X', 'account_name' => 'Y'])
            ->assertSessionHasErrors('type');

        $this->actingAs($this->super)->post('/admin/kanal', ['type' => 'kantor', 'name' => 'Dinas Papua', 'account_name' => 'Pak Yan'])
            ->assertSessionHasNoErrors();
        $this->actingAs($this->super)->post('/admin/kanal', ['type' => 'sosmed', 'name' => '@kemen', 'account_name' => 'Instagram', 'url' => 'https://instagram.com/kemen'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('channels', ['name' => 'Dinas Papua', 'account_name' => 'Pak Yan']);
    }

    public function test_stub_sync_is_shown_as_sample_data_not_ticket_count(): void
    {
        $this->actingAs($this->super)->post('/admin/integrasi/sp4n')
            ->assertSessionHas('success', 'Uji coba sinkronisasi dijalankan. Integrasi belum tersambung, jadi tidak ada tiket yang ditarik.');

        $this->actingAs($this->super)->get('/admin/kanal')
            ->assertInertia(fn (Assert $page) => $page->where('logs.0.contoh', true));
        $this->assertStringContainsString('data contoh', ActivityLog::where('action', 'channel.synced')->value('description'));
    }

    /* --------------------- Daftar Admin: ubah data & sandi ------------------- */

    public function test_super_admin_edits_name_nip_and_role_of_another_admin(): void
    {
        $staff = $this->kawasan(['name' => 'Lama', 'username' => 'NIP-1']);

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}", [
            'name' => 'Baru', 'nip' => 'NIP-2', 'role' => UserRole::SuperAdmin->value,
        ])->assertSessionHasNoErrors()->assertSessionHas('success');

        $staff->refresh();
        $this->assertSame(['Baru', 'NIP-2', UserRole::SuperAdmin], [$staff->name, $staff->username, $staff->role]);
        $log = ActivityLog::where('action', 'admin.updated')->firstOrFail();
        $this->assertSame(['name', 'nip', 'role'], $log->properties['fields']);
    }

    public function test_nip_must_stay_unique_and_route_is_super_admin_only(): void
    {
        $a = $this->kawasan(['username' => 'NIP-A']);
        $b = $this->kawasan(['username' => 'NIP-B']);

        $this->actingAs($this->super)->put("/admin/petugas/{$a->id}", ['name' => $a->name, 'nip' => 'NIP-B', 'role' => 'admin_kawasan'])
            ->assertSessionHasErrors(['nip' => 'NIP sudah dipakai akun lain.']);
        $this->actingAs($b)->put("/admin/petugas/{$a->id}", ['name' => 'X', 'nip' => 'NIP-X', 'role' => 'super_admin'])
            ->assertForbidden();
        $this->assertSame(UserRole::AdminKawasan, $a->fresh()->role);
    }

    public function test_super_admin_cannot_demote_self_but_can_demote_another_super_admin(): void
    {
        $this->actingAs($this->super)->put("/admin/petugas/{$this->super->id}", [
            'name' => $this->super->name, 'nip' => $this->super->username, 'role' => 'admin_kawasan',
        ])->assertSessionHas('error');
        $this->assertSame(UserRole::SuperAdmin, $this->super->fresh()->role);

        $other = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($this->super)->put("/admin/petugas/{$other->id}", [
            'name' => $other->name, 'nip' => $other->username, 'role' => 'admin_kawasan',
        ])->assertSessionHasNoErrors()->assertSessionMissing('error');
        $this->assertSame(UserRole::AdminKawasan, $other->fresh()->role);
    }

    public function test_reset_password_sets_temporary_password_shown_once_and_logged(): void
    {
        $staff = $this->kawasan(['password' => 'KataSandiLama2026']);

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/sandi")->assertRedirect();
        $temp = session('sandi_sementara')['sandi'];

        $this->assertMatchesRegularExpression('/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{14}$/', $temp);
        $this->assertTrue(Hash::check($temp, $staff->fresh()->password));
        $this->assertFalse(Hash::check('KataSandiLama2026', $staff->fresh()->password));
        $this->assertDatabaseHas('activity_logs', ['action' => 'admin.password_reset', 'subject_id' => $staff->id]);
        $this->assertStringNotContainsString($temp, (string) ActivityLog::where('action', 'admin.password_reset')->value('description'));

        // Halaman berikutnya menampilkan sandi sekali; setelahnya tidak lagi.
        $this->actingAs($this->super)->get('/admin/petugas')
            ->assertInertia(fn (Assert $page) => $page->where('sandi_sementara.sandi', $temp)->where('sandi_sementara.id', $staff->id));
        $this->actingAs($this->super)->get('/admin/petugas')
            ->assertInertia(fn (Assert $page) => $page->where('sandi_sementara', null));
    }

    public function test_reset_password_is_not_for_self_or_non_super_admin(): void
    {
        $hash = $this->super->password;
        $this->actingAs($this->super)->put("/admin/petugas/{$this->super->id}/sandi")->assertSessionHas('error');
        $this->assertSame($hash, $this->super->fresh()->password);

        $staff = $this->kawasan();
        $this->actingAs($this->kawasan())->put("/admin/petugas/{$staff->id}/sandi")->assertForbidden();
    }

    /* ------------------- Daftar Admin: pengalihan pekerjaan ------------------ */

    /** @return array{chat: ChatConversation, closedChat: ChatConversation, referral: Referral, doneReferral: Referral, ticket: Ticket, doneTicket: Ticket} */
    private function openWorkFor(User $user): array
    {
        $this->seed(PortalSeeder::class);
        $portal = Portal::firstOrFail();
        $chat = fn (array $a) => ChatConversation::query()->forceCreate([
            'subject' => 'Live Chat', 'handled_by' => ChatConversation::HANDLED_STAFF, 'assigned_to' => $user->id, ...$a,
        ]);
        $referral = fn (string $status) => Referral::query()->forceCreate([
            'token' => Str::random(40), 'code' => 'RJ-'.Str::upper(Str::random(6)), 'portal_id' => $portal->id,
            'status' => $status, 'assigned_to' => $user->id,
        ]);

        return [
            'chat' => $chat([]),
            'closedChat' => $chat(['closed_at' => now()]),
            'referral' => $referral(Referral::STATUS_REFERRED),
            'doneReferral' => $referral(Referral::STATUS_DONE),
            'ticket' => Ticket::factory()->create(['assignee_id' => $user->id, 'status' => TicketStatus::Diproses]),
            'doneTicket' => Ticket::factory()->create(['assignee_id' => $user->id, 'status' => TicketStatus::Selesai]),
        ];
    }

    public function test_admins_page_lists_open_work_counts(): void
    {
        $staff = $this->kawasan();
        $this->openWorkFor($staff);

        $this->actingAs($this->super)->get('/admin/petugas')
            ->assertInertia(fn (Assert $page) => $page->where('admins.1.id', $staff->id)
                ->where('admins.1.pekerjaan_terbuka', ['chat' => 1, 'rujukan' => 1, 'tiket' => 1]));
    }

    public function test_deactivating_admin_with_open_work_requires_a_replacement(): void
    {
        $staff = $this->kawasan();
        $this->openWorkFor($staff);

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false])
            ->assertSessionHasErrors('pengganti');
        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false, 'pengganti' => $staff->id])
            ->assertSessionHasErrors('pengganti');
        $inactive = $this->kawasan(['is_active' => false]);
        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false, 'pengganti' => $inactive->id])
            ->assertSessionHasErrors('pengganti');

        $this->assertTrue($staff->fresh()->is_active);
    }

    public function test_open_work_moves_to_replacement_on_deactivation(): void
    {
        $staff = $this->kawasan();
        $replacement = $this->kawasan();
        $work = $this->openWorkFor($staff);

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false, 'pengganti' => $replacement->id])
            ->assertSessionHasNoErrors()->assertSessionHas('success');

        $this->assertFalse($staff->fresh()->is_active);
        $this->assertSame($replacement->id, $work['chat']->fresh()->assigned_to);
        $this->assertSame($replacement->id, $work['referral']->fresh()->assigned_to);
        $this->assertSame($replacement->id, $work['ticket']->fresh()->assignee_id);
        // Pekerjaan yang sudah selesai tetap atas nama petugas lama.
        $this->assertSame($staff->id, $work['closedChat']->fresh()->assigned_to);
        $this->assertSame($staff->id, $work['doneReferral']->fresh()->assigned_to);
        $this->assertSame($staff->id, $work['doneTicket']->fresh()->assignee_id);

        $log = ActivityLog::where('action', 'admin.work_handed_over')->firstOrFail();
        $this->assertSame([1, 1, 1, $replacement->id], [$log->properties['chat'], $log->properties['rujukan'], $log->properties['tiket'], $log->properties['pengganti_id']]);
        $this->assertDatabaseHas('referral_events', ['referral_id' => $work['referral']->id, 'type' => 'dialihkan']);
    }

    public function test_open_work_can_go_back_to_queue(): void
    {
        $staff = $this->kawasan();
        $work = $this->openWorkFor($staff);

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false, 'pengganti' => 'antrean'])
            ->assertSessionHasNoErrors();

        $this->assertNull($work['chat']->fresh()->assigned_to);
        $this->assertNull($work['referral']->fresh()->assigned_to);
        $this->assertNull($work['ticket']->fresh()->assignee_id);
    }

    public function test_deactivating_admin_without_open_work_needs_no_replacement(): void
    {
        $staff = $this->kawasan();

        $this->actingAs($this->super)->put("/admin/petugas/{$staff->id}/status", ['aktif' => false])
            ->assertSessionHasNoErrors();

        $this->assertFalse($staff->fresh()->is_active);
        $this->assertDatabaseMissing('activity_logs', ['action' => 'admin.work_handed_over']);
    }

    /* --------------------------- Unit & petugas ----------------------------- */

    public function test_staff_in_inactive_unit_shows_old_unit_name(): void
    {
        $unit = Unit::query()->create(['code' => 'LAMA', 'name' => 'Biro Lama', 'level' => 'eselon_2', 'is_active' => false]);
        $staff = $this->kawasan(['unit_id' => $unit->id]);

        $this->actingAs($this->super)->get('/admin/petugas')
            ->assertInertia(fn (Assert $page) => $page->where('admins.1.id', $staff->id)
                ->where('admins.1.unit', 'Biro Lama')
                ->where('admins.1.unit_aktif', false));
    }

    public function test_changing_unit_of_custom_access_staff_says_features_stay(): void
    {
        $unit = Unit::query()->create(['code' => 'BARU', 'name' => 'Biro Baru', 'level' => 'eselon_2', 'is_active' => true]);
        $custom = $this->kawasan(['fitur' => ['tiket' => 'lihat']]);
        $follow = $this->kawasan();

        $this->actingAs($this->super)->put("/admin/petugas/{$custom->id}/unit", ['unit_id' => $unit->id])
            ->assertSessionHas('success', fn (string $m) => str_contains($m, 'diatur khusus'));
        $this->actingAs($this->super)->put("/admin/petugas/{$follow->id}/unit", ['unit_id' => $unit->id])
            ->assertSessionHas('success', fn (string $m) => ! str_contains($m, 'diatur khusus'));
    }

    public function test_unit_officer_count_includes_inactive_accounts_like_delete_guard(): void
    {
        $unit = Unit::query()->create(['code' => 'HITUNG', 'name' => 'Biro Hitung', 'level' => 'eselon_1', 'is_active' => true]);
        $this->kawasan(['unit_id' => $unit->id]);
        $this->kawasan(['unit_id' => $unit->id, 'is_active' => false]);

        $this->actingAs($this->super)->get('/admin/unit-kerja')
            ->assertInertia(fn (Assert $page) => $page
                ->where('units', fn ($units) => collect($units)->contains(fn ($u) => $u['id'] === $unit->id && $u['petugas'] === 2 && $u['petugas_aktif'] === 1)));

        $this->actingAs($this->super)->delete("/admin/unit-kerja/{$unit->id}")->assertSessionHas('error');
        $this->assertDatabaseHas('units', ['id' => $unit->id]);
    }
}
