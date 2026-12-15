<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Portal;
use App\Models\SocialReport;
use App\Models\Ticket;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PengaduanMedsosTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        Storage::fake('local');
    }

    /** @param  array<string, string>  $fitur */
    private function adminWith(array $fitur): User
    {
        return User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $fitur]);
    }

    /** @return array<string, mixed> */
    private function aduan(array $extra = []): array
    {
        return $extra + [
            'platform' => 'instagram',
            'akun' => '@warga_sp2kurik',
            'tautan' => 'https://www.instagram.com/p/contoh123/',
            'waktu_posting' => now()->subHour()->format('Y-m-d\TH:i'),
            'judul' => 'Lahan usaha II belum diterima',
            'isi' => 'Sudah delapan tahun di SP 2 Kurik, lahan usaha II belum juga dibagikan.',
            'category_id' => Category::query()->value('id'),
            'provinsi' => 'Papua Selatan',
            'lokasi' => 'Kab. Merauke, SP 2 Kurik',
            'tindak_lanjut' => 'tiket',
            'impact' => 'sedang',
        ];
    }

    public function test_menu_needs_medsos_access(): void
    {
        $this->actingAs($this->adminWith(['tiket' => 'kelola']))->get('/admin/medsos')->assertForbidden();
        $this->actingAs($this->adminWith(['medsos' => 'lihat']))->get('/admin/medsos')
            ->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/medsos')->where('bisa_kelola', false));
        $this->actingAs($this->adminWith(['medsos' => 'lihat']))->get('/admin/medsos/baru')->assertForbidden();
        $this->actingAs($this->adminWith(['medsos' => 'lihat']))->post('/admin/medsos', $this->aduan())->assertForbidden();
    }

    public function test_aduan_jadi_tiket_with_screenshot(): void
    {
        $admin = $this->adminWith(['medsos' => 'kelola', 'tiket' => 'kelola']);
        $png = UploadedFile::fake()->image('postingan.png', 600, 400);

        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tangkapan' => $png, 'catatan' => 'Sisa isian lain']))->assertRedirect();

        $report = SocialReport::query()->sole();
        $ticket = Ticket::query()->sole();
        $this->assertSame($ticket->id, $report->ticket_id);
        $this->assertSame('instagram', $ticket->source);
        $this->assertSame('@warga_sp2kurik', $ticket->reporter_name);
        $this->assertSame('https://www.instagram.com/p/contoh123/', $ticket->source_url);
        $this->assertNotNull($report->screenshot_path);
        $this->assertNull($report->action_note);
        $this->assertSame($report->screenshot_path, $ticket->attachment_path);
        Storage::disk('local')->assertExists($report->screenshot_path);

        $this->actingAs($admin)->get("/admin/medsos/{$report->id}/tangkapan")->assertOk();
        $this->actingAs($this->adminWith(['tiket' => 'kelola']))->get("/admin/medsos/{$report->id}/tangkapan")->assertForbidden();
    }

    public function test_rujuk_and_dijawab_do_not_create_ticket(): void
    {
        $admin = $this->adminWith(['medsos' => 'kelola']);
        $portal = Portal::query()->create(['code' => 'TT', 'name' => 'Trans Tuntas', 'url' => 'https://transtuntas.example', 'purpose' => 'Sengketa dan sertifikat lahan', 'is_active' => true]);

        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tindak_lanjut' => 'rujuk', 'impact' => null]))
            ->assertSessionHasErrors(['portal_id' => 'Pilih portal tujuan rujukan.']);
        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tindak_lanjut' => 'rujuk', 'portal_id' => $portal->id]))
            ->assertRedirect('/admin/medsos');

        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tindak_lanjut' => 'dijawab']))
            ->assertSessionHasErrors(['catatan']);
        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tindak_lanjut' => 'dijawab', 'catatan' => 'Sudah kami jawab di kolom komentar.']))
            ->assertRedirect('/admin/medsos');

        $this->assertSame(0, Ticket::query()->count());
        $this->assertEqualsCanonicalizing(['rujuk', 'dijawab'], SocialReport::query()->pluck('action')->all());
        $this->assertSame($portal->id, SocialReport::query()->where('action', 'rujuk')->value('portal_id'));
    }

    public function test_rekap_filters_and_counts(): void
    {
        $admin = $this->adminWith(['medsos' => 'kelola']);
        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['tindak_lanjut' => 'dijawab', 'catatan' => 'Dijawab.']));
        $this->actingAs($admin)->post('/admin/medsos', $this->aduan(['platform' => 'tiktok', 'akun' => '@lain', 'tindak_lanjut' => 'dijawab', 'catatan' => 'Dijawab.']));

        $this->actingAs($admin)->get('/admin/medsos?platform=tiktok')->assertInertia(fn (Assert $p) => $p
            ->where('stats.total', 2)
            ->where('stats.per_platform.tiktok', 1)
            ->has('reports.data', 1)
            ->where('reports.data.0.akun', '@lain'));

        $csv = $this->actingAs($admin)->get('/admin/medsos/unduh')->assertOk()->streamedContent();
        $this->assertStringContainsString("'@warga_sp2kurik", $csv);
        $this->assertStringContainsString('Dijawab di media sosial', $csv);
    }

    public function test_future_post_time_is_rejected(): void
    {
        $this->actingAs($this->adminWith(['medsos' => 'kelola']))
            ->post('/admin/medsos', $this->aduan(['waktu_posting' => now()->addDay()->format('Y-m-d\TH:i')]))
            ->assertSessionHasErrors(['waktu_posting' => 'Waktu postingan tidak boleh di masa depan.']);
    }

    public function test_waktu_perangkat_wib_diterima_dan_masuk_bulan_yang_benar(): void
    {
        $this->travelTo('2026-11-30 17:30:00'); // 1 Desember 00.30 WIB
        $admin = $this->adminWith(['medsos' => 'kelola']);

        $this->actingAs($admin)->post('/admin/medsos', $this->aduan([
            'waktu_posting' => '2026-12-01T00:20:00+07:00', 'tindak_lanjut' => 'dijawab', 'catatan' => 'Dijawab.',
        ]))->assertSessionHasNoErrors();

        $this->assertSame('2026-11-30 17:20:00', SocialReport::query()->sole()->posted_at->format('Y-m-d H:i:s'));
        $this->actingAs($admin)->get('/admin/medsos?bulan=2026-12')->assertInertia(fn (Assert $p) => $p->has('reports.data', 1));
        $this->actingAs($admin)->get('/admin/medsos?bulan=2026-11')->assertInertia(fn (Assert $p) => $p->has('reports.data', 0));
        $this->assertStringContainsString('2026-12-01 00:20', $this->actingAs($admin)->get('/admin/medsos/unduh')->streamedContent());
    }
}
