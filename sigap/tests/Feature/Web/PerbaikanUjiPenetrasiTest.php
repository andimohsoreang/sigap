<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Mail\ReporterTicketMail;
use App\Models\ChatConversation;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Services\DispositionService;
use App\Services\TicketService;
use App\Support\ClientIp;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Perbaikan tahap 1 dari laporan uji penetrasi 26-12-2026 (T1, S1–S5, S8).
 * Tiap tes mengulang langkah serangan yang berhasil di produksi.
 */
class PerbaikanUjiPenetrasiTest extends TestCase
{
    use RefreshDatabase;

    private Unit $unitA;

    private Unit $unitB;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->unitA = Unit::create(['code' => 'UJI-A', 'name' => 'Unit Uji A', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $this->unitB = Unit::create(['code' => 'UJI-B', 'name' => 'Unit Uji B', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    /** Admin unit A seperti akun pentest: cakupan unit, Disposisi Kelola, tanpa Pesan Masuk. */
    private function adminUnitA(): User
    {
        $u = User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $this->unitA->id]);
        $u->forceFill([
            'fitur' => ['disposisi' => 'kelola', 'tiket' => 'lihat', 'input_manual' => 'kelola', 'tiket_internal' => 'lihat'],
            'cakupan_tiket' => 'unit',
        ])->save();

        return $u->fresh();
    }

    private function ticketFor(Unit $unit, array $extra = []): Ticket
    {
        $t = app(TicketService::class)->create($extra + [
            'title' => 'Tiket uji',
            'description' => 'Deskripsi tiket uji penetrasi.',
            'impact' => 'rendah',
            'province' => 'Papua Selatan',
            'reporter_name' => 'Siti Rahmawati',
            'reporter_phone' => '081234567890',
            'reporter_email' => 'siti@example.test',
        ]);
        app(DispositionService::class)->dispose($t, $unit, $this->super);

        return $t->refresh();
    }

    public function test_t1_unit_admin_cannot_pull_another_units_ticket_with_disposition(): void
    {
        $admin = $this->adminUnitA();
        $milikB = $this->ticketFor($this->unitB);

        $this->actingAs($admin)->get("/admin/tiket/{$milikB->ticket_no}")->assertForbidden();
        $this->actingAs($admin)->post("/admin/tiket/{$milikB->ticket_no}/disposisi", ['unit_id' => $this->unitA->id])->assertForbidden();
        $this->actingAs($admin)->delete("/admin/tiket/{$milikB->ticket_no}/disposisi")->assertForbidden();

        $this->assertSame($this->unitB->id, $milikB->refresh()->unit_id);
        $this->actingAs($admin)->get("/admin/tiket/{$milikB->ticket_no}")->assertForbidden();
    }

    public function test_t1_unit_admin_can_still_redirect_own_ticket(): void
    {
        $admin = $this->adminUnitA();
        $milikA = $this->ticketFor($this->unitA);

        $this->actingAs($admin)->post("/admin/tiket/{$milikA->ticket_no}/disposisi", ['unit_id' => $this->unitB->id])
            ->assertSessionHas('success');
        $this->assertSame($this->unitB->id, $milikA->refresh()->unit_id);
    }

    public function test_s1_api_internal_list_respects_unit_scope(): void
    {
        $milikA = $this->ticketFor($this->unitA, ['is_internal' => true, 'title' => 'Internal A']);
        $milikB = $this->ticketFor($this->unitB, ['is_internal' => true, 'title' => 'Internal B']);

        Sanctum::actingAs($this->adminUnitA());
        $ids = collect($this->getJson('/api/v1/admin/tiket-internal')->assertOk()->json('data'))->pluck('id')->all();

        $this->assertContains($milikA->ticket_no, $ids);
        $this->assertNotContains($milikB->ticket_no, $ids);
    }

    public function test_s8_api_masks_confidential_reporter_for_view_only_admin(): void
    {
        $rahasia = $this->ticketFor($this->unitA, ['visibility' => 'rahasia']);
        $lihat = User::factory()->admin(UserRole::AdminKawasan)->create();
        $lihat->forceFill(['fitur' => ['tiket' => 'lihat'], 'cakupan_tiket' => 'semua'])->save();

        Sanctum::actingAs($lihat->fresh());
        $detail = $this->getJson("/api/v1/admin/tickets/{$rahasia->ticket_no}")->assertOk()->json('data');
        $this->assertNotSame('Siti Rahmawati', $detail['pelapor']);
        $this->assertNotSame('081234567890', $detail['telepon']);
        $this->assertNotSame('siti@example.test', $detail['email']);

        $list = collect($this->getJson('/api/v1/admin/tickets')->assertOk()->json('data'))->firstWhere('nomor_tiket', $rahasia->ticket_no);
        $this->assertNotSame('Siti Rahmawati', $list['nama_pelapor']);

        // Super Admin (Kelola) tetap melihat identitas lengkap.
        Sanctum::actingAs($this->super);
        $this->assertSame('Siti Rahmawati', $this->getJson("/api/v1/admin/tickets/{$rahasia->ticket_no}")->json('data.pelapor'));
    }

    public function test_s2_input_manual_does_not_open_chats_the_admin_may_not_read(): void
    {
        $chat = ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'Rahasia warga', 'guest_name' => 'Warga Lain']);
        $admin = $this->adminUnitA();

        $this->actingAs($admin)->get("/admin/input-manual?percakapan={$chat->id}")->assertForbidden();
        $this->actingAs($admin)->get('/admin/input-manual')->assertOk();
        $this->actingAs($this->super)->get("/admin/input-manual?percakapan={$chat->id}")->assertOk();
    }

    public function test_s3_citizen_text_cannot_become_a_link_in_official_email(): void
    {
        $html = (new ReporterTicketMail([
            'subject' => 'uji',
            'nama' => 'Budi. [Klik untuk verifikasi](https://phishing.invalid/masuk)',
            'quote' => 'Isi aduan [tautan](https://phishing.invalid/b)',
            'nomor' => 'TKT-UJI',
            'judul' => 'uji',
            'status' => 'Baru',
            'pesan' => 'uji',
            'url' => 'https://contact-center.transmigrasi.go.id/lacak',
        ]))->render();

        $this->assertStringNotContainsString('href="https://phishing.invalid', $html);
        $this->assertStringContainsString('[Klik untuk verifikasi](https://phishing.invalid/masuk)', $html);

        // Produksi memakai templat yang sudah dikompilasi (`artisan optimize`):
        // render kedua memakai hasil kompilasi pertama dan harus tetap aman.
        $this->artisan('view:cache');
        $again = (new ReporterTicketMail(['subject' => 'uji', 'nama' => 'Ani [Login](https://phishing.invalid/x)', 'url' => 'https://contact-center.transmigrasi.go.id/lacak']))->render();
        $this->assertStringNotContainsString('href="https://phishing.invalid', $again);
        $this->artisan('view:clear');
    }

    public function test_s5_ipv6_addresses_in_one_block_share_a_rate_limit_key(): void
    {
        $this->assertSame(ClientIp::key('2404:c0:2150:1:ba65:cf51::1'), ClientIp::key('2404:c0:2150:1:1234:d1d1:9:2'));
        $this->assertNotSame(ClientIp::key('2404:c0:2150:1::1'), ClientIp::key('2404:c0:2150:2::1'));
        $this->assertSame('203.0.113.7', ClientIp::key('203.0.113.7'));
        $this->assertSame('2404:c0:2150:1::/64', ClientIp::key(Request::create('/', 'GET', server: ['REMOTE_ADDR' => '2404:c0:2150:1:aa::5'])));
    }

    public function test_s4_s5_rotating_ipv6_login_attempts_are_still_throttled(): void
    {
        $last = null;
        for ($i = 1; $i <= 6; $i++) {
            $last = $this->withServerVariables(['REMOTE_ADDR' => "2404:c0:2150:1::{$i}"])
                ->post('/masuk', ['identifier' => 'tidak-ada', 'password' => 'SalahSekali123']);
        }

        // Alamat berbeda dalam satu blok /64 dihitung sebagai satu sumber: percobaan ke-6 ditahan.
        $last->assertStatus(429);
    }

    public function test_s4_thirty_wrong_passwords_from_many_networks_no_longer_lock_the_account(): void
    {
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create(['username' => 'korban', 'password' => 'SandiBenar12345']);

        for ($i = 1; $i <= 31; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "198.51.100.{$i}"])
                ->post('/masuk', ['identifier' => 'korban', 'password' => 'SalahSekali123']);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.50'])
            ->post('/masuk', ['identifier' => 'korban', 'password' => 'SandiBenar12345'])
            ->assertRedirect();
        $this->assertAuthenticatedAs($admin);
    }

    public function test_s3_guest_complaint_name_cannot_carry_a_link(): void
    {
        $form = [
            'provinsi' => 'Jawa Barat', 'agree' => '1', 'nik' => '3273010101900001',
            'email' => 'korban@example.com', 'judul' => 'Jalan rusak',
            'uraian' => 'Jalan poros desa rusak berat sejak Januari.', 'impact' => 'tinggi',
        ];

        $this->post('/pengaduan/baru', $form + ['nama' => 'Budi [Verifikasi](https://phishing.invalid/x)'])->assertSessionHasErrors('nama');
        $this->post('/pengaduan/baru', $form + ['nama' => 'Budi https://phishing.invalid'])->assertSessionHasErrors('nama');
        $this->assertSame(0, Ticket::query()->count());

        $this->post('/pengaduan/baru', $form + ['nama' => "Siti Nur'aini, S.Pd."])->assertSessionHasNoErrors();
        $this->assertSame(1, Ticket::query()->count());
    }
}
