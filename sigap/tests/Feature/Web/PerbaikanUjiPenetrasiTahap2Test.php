<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Http\Requests\RegisterWargaRequest;
use App\Models\ActivityLog;
use App\Models\User;
use App\Modules\Knowledge\Ingestion\DocxTextExtractor;
use App\Services\AuthService;
use App\Services\ChatAttachmentService;
use App\Support\PublicUrl;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Uji ulang temuan rendah (R1–R8, R10) dari laporan uji penetrasi
 * 26 Desember 2026. S7 diuji di AkunWargaPerbaikanTest.
 */
class PerbaikanUjiPenetrasiTahap2Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        RateLimiter::clear('x');
    }

    /** PNG berisi header IHDR saja: dimensi besar tanpa data piksel. */
    private static function pngHeader(int $w, int $h): string
    {
        $ihdr = pack('NNCCCCC', $w, $h, 8, 6, 0, 0, 0);

        return "\x89PNG\r\n\x1a\n".pack('N', 13).'IHDR'.$ihdr.pack('N', crc32('IHDR'.$ihdr)).str_repeat("\0", 64);
    }

    public function test_r1_huge_pixel_image_is_rejected_before_decoding(): void
    {
        Storage::fake(ChatAttachmentService::DISK);

        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('Ukuran gambar terlalu besar');
        app(ChatAttachmentService::class)->storeBytes(self::pngHeader(20_000, 20_000), 'bom.png', 1);
    }

    public function test_r1_normal_photo_is_still_accepted(): void
    {
        Storage::fake(ChatAttachmentService::DISK);
        $img = imagecreatetruecolor(800, 600);
        ob_start();
        imagepng($img);
        $png = (string) ob_get_clean();

        $saved = app(ChatAttachmentService::class)->storeBytes($png, 'foto.png', 1);
        $this->assertNotEmpty($saved);
    }

    public function test_r2_internal_addresses_are_not_safe_targets(): void
    {
        foreach (['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5/', 'http://192.168.100.22/',
            'http://[::1]/', 'http://localhost/', 'http://8.8.8.8:6379/', 'http://user:pw@8.8.8.8/', 'file:///etc/passwd', 'gopher://8.8.8.8/'] as $url) {
            $this->assertFalse(PublicUrl::isSafe($url), $url);
        }
        $this->assertTrue(PublicUrl::isSafe('https://8.8.8.8/'));
    }

    public function test_r2_portal_form_rejects_internal_url(): void
    {
        $super = User::factory()->admin(UserRole::SuperAdmin)->create();
        $form = ['code' => 'uji-ssrf', 'name' => 'Uji', 'audience' => 'publik', 'purpose' => 'Uji SSRF'];

        $this->actingAs($super)->post('/admin/portal', $form + ['url' => 'http://169.254.169.254/latest'])->assertSessionHasErrors('url');
        $this->actingAs($super)->post('/admin/portal', $form + ['url' => 'http://localhost:6379/'])->assertSessionHasErrors('url');
    }

    public function test_r3_oversized_docx_content_is_refused(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'docx');
        $zip = new \ZipArchive;
        $zip->open($path, \ZipArchive::OVERWRITE);
        $zip->addFromString('word/document.xml', str_repeat(' ', DocxTextExtractor::MAX_XML_BYTES + 1));
        $zip->close();

        try {
            $this->expectException(\RuntimeException::class);
            $this->expectExceptionMessage('terlalu besar');
            (new DocxTextExtractor)->sections($path);
        } finally {
            @unlink($path);
        }
    }

    public function test_r4_resume_guessing_stops_per_reference_across_networks(): void
    {
        for ($i = 1; $i <= 10; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.9.{$i}.1"])
                ->postJson('/chat/lanjutkan', ['referensi' => 'REF-TEBAK1', 'kontak' => "08120000{$i}"])
                ->assertStatus(422);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.9.99.1'])
            ->postJson('/chat/lanjutkan', ['referensi' => 'REF-TEBAK1', 'kontak' => '081299999999'])
            ->assertStatus(429);
    }

    public function test_r5_registration_does_not_reveal_which_field_is_taken(): void
    {
        User::factory()->warga()->create(['nik' => '3273010101900077', 'email' => 'ada@example.com']);
        $form = ['nama' => 'Warga Baru', 'password' => 'RahasiaBaru123', 'password_confirmation' => 'RahasiaBaru123', 'setuju' => '1'];

        $this->post('/daftar', $form + ['nik' => '3273010101900077', 'email' => 'baru@example.com'])
            ->assertSessionHasErrors(['nik' => RegisterWargaRequest::TAKEN]);
        $this->post('/daftar', $form + ['nik' => '3273010101900088', 'email' => 'ada@example.com'])
            ->assertSessionHasErrors(['email' => RegisterWargaRequest::TAKEN]);
    }

    public function test_r6_admin_remember_me_lasts_fourteen_days(): void
    {
        User::factory()->admin(UserRole::SuperAdmin)->create(['username' => 'admin-ingat', 'password' => 'SandiAdminKuat123']);

        $res = $this->post('/masuk', ['identifier' => 'admin-ingat', 'password' => 'SandiAdminKuat123', 'remember' => '1']);
        $cookie = collect($res->headers->getCookies())->first(fn ($c) => str_starts_with($c->getName(), 'remember_web'));

        $this->assertNotNull($cookie);
        $days = ($cookie->getExpiresTime() - time()) / 86400;
        $this->assertEqualsWithDelta(AuthService::ADMIN_REMEMBER_MINUTES / 1440, $days, 0.1);
    }

    public function test_r7_admin_email_change_requires_current_password(): void
    {
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create(['email' => 'lama@kementrans.test', 'password' => 'SandiAdminKuat123']);

        $this->actingAs($admin)->put('/admin/profil', ['name' => $admin->name, 'email' => 'penyerang@example.com'])
            ->assertSessionHasErrors('current_password');
        $this->assertSame('lama@kementrans.test', $admin->fresh()->email);

        $this->actingAs($admin)->put('/admin/profil', ['name' => $admin->name, 'email' => 'baru@kementrans.test', 'current_password' => 'SandiAdminKuat123'])
            ->assertSessionHasNoErrors();
        $this->assertSame('baru@kementrans.test', $admin->fresh()->email);

        // Ganti nama saja tetap tanpa sandi.
        $this->actingAs($admin)->put('/admin/profil', ['name' => 'Nama Baru', 'email' => 'baru@kementrans.test'])->assertSessionHasNoErrors();
    }

    public function test_r8_activity_log_hides_wbs_entries_without_wbs_access(): void
    {
        ActivityLog::create(['action' => 'wbs.status_changed', 'description' => 'WBS-RAHASIA-01 diproses']);
        ActivityLog::create(['action' => 'ticket.created', 'description' => 'Tiket umum dibuat']);

        $auditor = User::factory()->admin(UserRole::AdminKawasan)->create();
        $auditor->forceFill(['fitur' => ['log_aktivitas' => 'lihat']])->save();

        $page = $this->actingAs($auditor->fresh())->get('/admin/log-aktivitas')->assertOk()->viewData('page');
        $this->assertSame(['ticket.created'], collect($page['props']['logs']['data'])->pluck('action')->unique()->values()->all());
        $this->assertNotContains('wbs.status_changed', $page['props']['actions']);

        // WBS tidak otomatis ikut peran super admin; yang berhak WBS tetap melihatnya.
        $petugasWbs = User::factory()->admin(UserRole::AdminKawasan)->create();
        $petugasWbs->forceFill(['fitur' => ['log_aktivitas' => 'lihat', 'wbs' => 'lihat']])->save();
        $page = $this->actingAs($petugasWbs->fresh())->get('/admin/log-aktivitas')->viewData('page');
        $this->assertContains('wbs.status_changed', collect($page['props']['logs']['data'])->pluck('action')->all());
    }

    public function test_r10_unknown_login_identifier_is_not_stored_raw(): void
    {
        $this->post('/masuk', ['identifier' => 'SandiSayaYangSalahKolom99', 'password' => 'apa saja']);

        $log = ActivityLog::query()->where('action', 'auth.login_failed')->latest('id')->firstOrFail();
        $this->assertStringNotContainsString('SandiSayaYangSalahKolom99', json_encode($log->properties));
        $this->assertStringContainsString('Sa***', json_encode($log->properties));
    }
}
