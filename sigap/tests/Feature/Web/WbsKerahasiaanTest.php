<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Ticket;
use App\Models\User;
use App\Models\WbsReport;
use App\Modules\Access\Feature;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Kerahasiaan Laporan WBS (docs/SPEC-WBS.md §2): isi laporan tidak muncul di
 * tiket, Matriks, Lacak, API, Log Aktivitas, maupun props bersama.
 */
class WbsKerahasiaanTest extends TestCase
{
    use RefreshDatabase;

    private const TANDA = ['Jejak Rahasia Wbs', 'Terlapor Jejak Rahasia', 'Uraian jejak rahasia', 'Pelapor Jejak Rahasia', 'jejak.rahasia@example.test'];

    private User $super;

    private WbsReport $report;

    protected function setUp(): void
    {
        parent::setUp();
        config(['inertia.testing.ensure_pages_exist' => false]);
        $this->withoutVite();
        $this->seed(MasterSeeder::class);
        Storage::fake('local');
        Mail::fake();

        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create();
        $auditor = User::factory()->admin(UserRole::AdminKawasan)->create();
        $auditor->forceFill(['fitur' => ['wbs' => 'kelola']])->save();

        $this->actingAs(User::factory()->warga()->create())->post('/wbs', [
            'jenis_pelanggaran' => 'korupsi',
            'judul' => 'Jejak Rahasia Wbs soal proyek',
            'terlapor_nama' => 'Terlapor Jejak Rahasia',
            'uraian' => 'Uraian jejak rahasia: ada pemberian uang kepada pejabat saat serah terima pekerjaan.',
            'waktu_keterangan' => 'bulan lalu',
            'lokasi' => 'Kantor kawasan',
            'anonim' => '0',
            'pelapor_nama' => 'Pelapor Jejak Rahasia',
            'pelapor_email' => 'jejak.rahasia@example.test',
            'pernyataan' => '1',
        ])->assertRedirect('/wbs/terkirim');
        // Pemeriksaan berikut dari sudut pandang pengunjung lain, bukan pelapor.
        auth()->guard('web')->logout();
        $this->flushSession();

        $this->report = WbsReport::query()->sole();
        $wbs = app(WbsService::class);
        $wbs->changeStatus($this->report, $auditor->fresh(), Wbs::STATUS_DITELAAH, 'Uraian jejak rahasia di catatan status.');
        $wbs->note($this->report, $auditor->fresh(), 'Uraian jejak rahasia di catatan internal.');
    }

    private function assertBersih(string $isi, string $tempat): void
    {
        foreach ([...self::TANDA, $this->report->nomor] as $tanda) {
            $this->assertStringNotContainsString($tanda, $isi, "{$tempat} memuat \"{$tanda}\"");
        }
    }

    public function test_wbs_reports_are_not_tickets_and_do_not_reach_ticket_pages(): void
    {
        $this->assertSame(0, Ticket::query()->count());
        Ticket::factory()->create(['title' => 'Tiket biasa pembanding']);

        // Mencari nomor WBS di Manajemen Tiket tidak menemukan apa pun.
        $this->actingAs($this->super)->get('/admin/tiket?q='.$this->report->nomor)->assertInertia(fn ($p) => $p->where('tickets.data', []));

        foreach (['/admin/tiket', '/admin/tiket?q=Jejak', '/admin/matriks', '/admin/tiket-internal', '/admin/input-manual', '/admin/rujukan', '/admin/chat', '/admin/kawasan'] as $url) {
            $response = $this->actingAs($this->super)->get($url)->assertOk();
            $this->assertBersih(json_encode($response->viewData('page')), $url);
        }

        // Super Admin tidak punya penghitung WBS di props bersama.
        $this->actingAs($this->super)->get('/admin/matriks')->assertInertia(fn ($p) => $p->where('wbs_baru', null)->missing('auth.user.fitur.wbs'));
        // Tiket pembanding tetap tampil, jadi halaman memang memuat data.
        $this->assertStringContainsString('Tiket biasa pembanding', json_encode($this->actingAs($this->super)->get('/admin/tiket')->viewData('page')));
    }

    public function test_public_tracking_and_public_pages_do_not_expose_wbs_reports(): void
    {
        $n = $this->report->nomor;

        foreach (["/lacak/{$n}", "/lacak?ticket={$n}", "/lacak/{$n}?kode=ABCDEFGH23", '/', '/katalog', '/peta', '/wbs', '/wbs/pantau'] as $url) {
            $response = $this->get($url)->assertOk();
            $page = $response->viewData('page');
            // Halaman Lacak boleh menggemakan nomor yang diketik, tetapi tidak menemukan tiket.
            if (str_starts_with($url, '/lacak')) {
                $this->assertNull($page['props']['ticket'], $url);
                unset($page['props']['query'], $page['url']);
            }
            $this->assertBersih(json_encode($page), $url);
        }

        $api = $this->getJson("/api/v1/tiket/{$n}");
        $this->assertContains($api->getStatusCode(), [400, 404]);
        $this->assertBersih((string) $api->getContent(), 'API tiket');
        $survei = $this->get("/lacak/{$n}/survei");
        $this->assertNotSame(200, $survei->getStatusCode());
    }

    public function test_activity_log_page_shows_wbs_events_by_number_only(): void
    {
        // Tanpa hak WBS, jejak WBS tidak tampil sama sekali (uji penetrasi R8).
        $tanpaWbs = json_encode($this->actingAs($this->super)->get('/admin/log-aktivitas')->assertOk()->viewData('page'));
        $this->assertStringNotContainsString($this->report->nomor, $tanpaWbs);

        $petugasWbs = User::factory()->admin(UserRole::AdminKawasan)->create();
        $petugasWbs->forceFill(['fitur' => ['log_aktivitas' => 'lihat', 'wbs' => 'lihat']])->save();
        $response = $this->actingAs($petugasWbs->fresh())->get('/admin/log-aktivitas')->assertOk();
        $page = json_encode($response->viewData('page'));

        $this->assertStringContainsString("Laporan WBS {$this->report->nomor} diterima lewat formulir web.", $page);
        foreach (self::TANDA as $tanda) {
            $this->assertStringNotContainsString($tanda, $page);
        }
    }

    public function test_there_is_no_delete_route_and_no_api_route_for_wbs(): void
    {
        $routes = collect(Route::getRoutes()->getRoutes())->filter(fn ($r) => str_contains($r->uri(), 'wbs'));

        $this->assertNotEmpty($routes);
        foreach ($routes as $route) {
            $this->assertNotContains('DELETE', $route->methods(), $route->uri());
            $this->assertFalse(str_starts_with($route->uri(), 'api/'), $route->uri());
        }
        $this->actingAs($this->super)->delete("/admin/wbs/{$this->report->nomor}")->assertStatus(405);
        $this->assertSame(1, WbsReport::query()->count());

        // Setiap rute admin WBS dijaga fitur `wbs` (bukan hanya peran admin).
        $admin = $routes->filter(fn ($r) => str_starts_with($r->uri(), 'admin/wbs'));
        $this->assertCount(8, $admin);
        $this->assertTrue(Feature::Wbs->restricted());
    }

    public function test_model_serialization_never_includes_code_hash_or_identity(): void
    {
        $json = json_encode($this->report->fresh()->toArray());

        $this->assertStringNotContainsString('kode_hash', $json);
        $this->assertStringNotContainsString('Pelapor Jejak Rahasia', $json);
        $this->assertStringNotContainsString('jejak.rahasia@example.test', $json);
        $this->assertStringNotContainsString('pelapor_nama', $json);
    }

    public function test_chat_close_message_points_to_the_wbs_form(): void
    {
        $petugas = User::factory()->admin(UserRole::SuperAdmin)->create();
        $conversation = ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'Pungli', 'handled_by' => 'petugas', 'assigned_to' => $petugas->id]);

        $this->actingAs($petugas)->post("/admin/chat/{$conversation->id}/tutup", ['hasil' => 'wbs'])->assertSessionHas('success');

        $notice = ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'ditutup')->sole()->body;
        $this->assertStringContainsString(url('/wbs'), $notice);
        $this->assertStringNotContainsString('LAPOR', $notice);
        $this->assertStringNotContainsString('—', $notice);
    }
}
