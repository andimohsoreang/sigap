<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Mail\TicketNotificationMail;
use App\Mail\WbsReporterMail;
use App\Models\ActivityLog;
use App\Models\Unit;
use App\Models\User;
use App\Models\WbsAttachment;
use App\Models\WbsReport;
use App\Modules\Access\AdminFootprint;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsService;
use Database\Factories\WbsReportFactory;
use Database\Seeders\MasterSeeder;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Laporan WBS di panel admin: hak akses, alur status, pesan, penelaah, bukti, notifikasi, log. */
class WbsAdminTest extends TestCase
{
    use RefreshDatabase;

    private User $super;

    private User $kelola;

    private User $lihat;

    private User $tanpa;

    protected function setUp(): void
    {
        parent::setUp();
        // Tes ini memeriksa kontrak props, tidak bergantung pada hasil build halaman.
        config(['inertia.testing.ensure_pages_exist' => false]);
        $this->withoutVite();
        $this->seed(MasterSeeder::class);
        Storage::fake('local');
        Mail::fake();

        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Super Admin Uji']);
        $this->kelola = $this->admin(['wbs' => 'kelola'], 'Auditor Kelola');
        $this->lihat = $this->admin(['wbs' => 'lihat'], 'Auditor Lihat');
        // Admin Kawasan dengan akses bawaan peran: tanpa fitur WBS.
        $this->tanpa = $this->admin(null, 'Admin Biasa');
    }

    /** @param  array<string, string>|null  $fitur */
    private function admin(?array $fitur, string $name, ?Unit $unit = null): User
    {
        $user = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => $name, 'unit_id' => $unit?->id]);
        $user->forceFill(['fitur' => $fitur])->save();

        return $user->fresh();
    }

    /** @param  array<string, mixed>  $extra */
    private function laporan(array $extra = []): WbsReport
    {
        return WbsReport::factory()->create($extra + [
            'judul' => 'Dugaan suap proyek jalan kawasan',
            'uraian' => 'Rekanan menyerahkan amplop kepada pejabat pembuat komitmen sebelum lelang.',
            'terlapor_nama' => 'Pejabat Terlapor Rahasia',
            'pelapor_nama' => 'Budi Pelapor Rahasia',
            'pelapor_nik' => '3174012345678901',
            'pelapor_email' => 'budi.pelapor@example.test',
            'pelapor_telepon' => '081299990000',
            'pelapor_status' => 'pegawai',
        ]);
    }

    /** @param  array<string, mixed>  $extra */
    private function isian(array $extra = []): array
    {
        return array_replace([
            'jenis_pelanggaran' => 'korupsi',
            'judul' => 'Laporan lewat surat tentang gratifikasi',
            'terlapor_nama' => 'Kepala Seksi Contoh',
            'uraian' => 'Surat pelapor menyebut adanya pemberian uang kepada kepala seksi saat serah terima pekerjaan.',
            'waktu_keterangan' => 'sekitar awal Maret 2026',
            'lokasi' => 'Kantor pusat',
            'anonim' => '0',
            'pelapor_nama' => 'Pengirim Surat',
            'sumber' => 'surat',
        ], $extra);
    }

    /** @return list<TestResponse> semua rute /admin/wbs* untuk satu pengguna */
    private function semuaRute(User $user, WbsReport $report, int $berkasId): array
    {
        $n = $report->nomor;

        return [
            $this->actingAs($user)->get('/admin/wbs'),
            $this->actingAs($user)->get('/admin/wbs/baru'),
            $this->actingAs($user)->post('/admin/wbs', $this->isian()),
            $this->actingAs($user)->get("/admin/wbs/{$n}"),
            $this->actingAs($user)->post("/admin/wbs/{$n}/status", ['status' => 'ditelaah']),
            $this->actingAs($user)->post("/admin/wbs/{$n}/pesan", ['isi' => 'Pesan uji coba.', 'tujuan' => 'internal']),
            $this->actingAs($user)->post("/admin/wbs/{$n}/penelaah", ['user_id' => $this->kelola->id]),
            $this->actingAs($user)->get("/admin/wbs/{$n}/bukti/{$berkasId}"),
            // Nomor yang tidak ada tetap 403, bukan 404 (tidak membocorkan keberadaan laporan).
            $this->actingAs($user)->get('/admin/wbs/WBS-261212-ZZZZZZ'),
        ];
    }

    private function berkas(WbsReport $report, string $nama = 'bukti.pdf'): WbsAttachment
    {
        $path = UploadedFile::fake()->create($nama, 20, 'application/pdf')->store('wbs', 'local');

        return WbsAttachment::create(['wbs_report_id' => $report->id, 'path' => $path, 'nama_asli' => $nama, 'mime' => 'application/pdf', 'ukuran' => 20480]);
    }

    public function test_super_admin_and_admin_without_feature_get_403_everywhere(): void
    {
        $report = $this->laporan();
        $berkas = $this->berkas($report);

        foreach ([$this->super, $this->tanpa] as $user) {
            foreach ($this->semuaRute($user, $report, $berkas->id) as $i => $response) {
                $this->assertSame(403, $response->getStatusCode(), "Rute ke-{$i} untuk {$user->name}");
            }
        }

        // Tidak ada yang berubah dan tidak ada yang tercatat seolah dibuka.
        $this->assertSame(1, WbsReport::query()->count());
        $this->assertSame(Wbs::STATUS_DITERIMA, $report->fresh()->status);
        $this->assertSame(0, ActivityLog::query()->where('action', 'like', 'wbs.%')->count());
        // Tamu dialihkan ke halaman masuk.
        auth()->logout();
        $this->get('/admin/wbs')->assertRedirect('/masuk');
        $this->get("/admin/wbs/{$report->nomor}")->assertRedirect('/masuk');
    }

    public function test_super_admin_has_no_wbs_but_can_grant_it_and_the_grant_is_logged(): void
    {
        $this->assertArrayNotHasKey('wbs', FeatureAccess::everything());
        $this->assertArrayNotHasKey('wbs', FeatureAccess::grants($this->super));
        $this->assertFalse($this->super->canFeature(Feature::Wbs));
        $this->assertNotSame('/admin/wbs', FeatureAccess::home($this->super));
        // Checklist tetap menawarkan WBS, dengan dua tingkat.
        $entry = collect(FeatureAccess::catalog())->firstWhere('key', 'wbs');
        $this->assertSame('Laporan WBS', $entry['label']);
        $this->assertSame('kerja', $entry['group']);
        $this->assertSame(['lihat', 'kelola'], array_column($entry['tingkat'], 'value'));
        $this->assertSame(['wbs' => 'kelola'], FeatureAccess::normalize(['wbs' => 'kelola', 'asal' => 'lihat']));
        $this->assertSame('/admin/wbs', FeatureAccess::home($this->lihat));

        $unit = Unit::create(['code' => 'ITJEN', 'name' => 'Inspektorat Jenderal', 'level' => Unit::LEVEL_ESELON_1]);
        $anggota = $this->admin(null, 'Auditor Unit', $unit);
        $this->assertFalse($anggota->canFeature(Feature::Wbs));

        $this->actingAs($this->super)->put("/admin/unit-kerja/{$unit->id}/akses", ['mode' => 'atur', 'fitur' => ['wbs' => 'lihat']])->assertSessionHas('success');
        $this->assertTrue($anggota->fresh()->canFeature(Feature::Wbs));
        $this->assertFalse($anggota->fresh()->canFeature(Feature::Wbs, Level::Kelola));

        $this->actingAs($this->super)->put("/admin/petugas/{$this->tanpa->id}/akses", ['mode' => 'khusus', 'fitur' => ['wbs' => 'kelola']])->assertSessionHas('success');
        $this->assertTrue($this->tanpa->fresh()->canFeature(Feature::Wbs, Level::Kelola));

        $unitLog = ActivityLog::query()->where('action', 'unit.access_updated')->latest('id')->first();
        $adminLog = ActivityLog::query()->where('action', 'admin.access_updated')->latest('id')->first();
        $this->assertSame(['wbs' => 'lihat'], $unitLog->properties['fitur']);
        $this->assertSame(['wbs' => 'kelola'], $adminLog->properties['fitur']);
        $this->assertSame($this->super->id, $adminLog->user_id);

        // Super Admin tidak bisa memberi dirinya sendiri, dan tetap 403.
        $this->actingAs($this->super)->put("/admin/petugas/{$this->super->id}/akses", ['mode' => 'khusus', 'fitur' => ['wbs' => 'kelola']])->assertSessionHas('error');
        $this->actingAs($this->super->fresh())->get('/admin/wbs')->assertForbidden();

        // Pencabutan juga tercatat.
        $this->actingAs($this->super)->put("/admin/petugas/{$this->tanpa->id}/akses", ['mode' => 'khusus', 'fitur' => ['tiket' => 'lihat']])->assertSessionHas('success');
        $this->assertFalse($this->tanpa->fresh()->canFeature(Feature::Wbs));
        $this->assertSame(['tiket' => 'lihat'], ActivityLog::query()->where('action', 'admin.access_updated')->latest('id')->first()->properties['fitur']);
    }

    public function test_view_level_sees_report_with_identity_masked_and_cannot_change_anything(): void
    {
        $report = $this->laporan();
        $berkas = $this->berkas($report);
        app(WbsService::class)->reporterMessage($report, 'Tambahan informasi dari pelapor.');

        $this->actingAs($this->lihat)->get('/admin/wbs')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('admin/wbs')
            ->where('can_kelola', false)
            ->where('rows.0.nomor', $report->nomor)
            ->where('rows.0.pesan_baru', true));

        $response = $this->actingAs($this->lihat)->get("/admin/wbs/{$report->nomor}")->assertOk();
        $response->assertInertia(fn (Assert $p) => $p
            ->component('admin/wbs-detail')
            ->where('can_kelola', false)
            ->where('laporan.uraian', $report->uraian)
            ->where('laporan.pelapor', ['anonim' => false, 'disamarkan' => true, 'nama' => null, 'status' => null, 'nik' => null, 'email' => null, 'telepon' => null])
            ->where('penelaah_opsi', [])
            ->where('kode_baru', null));
        // Identitas tidak dikirim ke peramban sama sekali.
        $page = json_encode($response->viewData('page'));
        foreach (['Budi Pelapor Rahasia', '3174012345678901', 'budi.pelapor@example.test', '081299990000'] as $identitas) {
            $this->assertStringNotContainsString($identitas, $page);
        }
        // Tingkat Lihat tidak menandai pesan pelapor terbaca.
        $this->assertNull($report->fresh()->petugas_baca_at);

        $n = $report->nomor;
        $this->actingAs($this->lihat)->get('/admin/wbs/baru')->assertForbidden();
        $this->actingAs($this->lihat)->post('/admin/wbs', $this->isian())->assertForbidden();
        $this->actingAs($this->lihat)->post("/admin/wbs/{$n}/status", ['status' => 'ditelaah'])->assertForbidden();
        $this->actingAs($this->lihat)->post("/admin/wbs/{$n}/pesan", ['isi' => 'Pesan ke pelapor.', 'tujuan' => 'pelapor'])->assertForbidden();
        $this->actingAs($this->lihat)->post("/admin/wbs/{$n}/pesan", ['isi' => 'Catatan internal.', 'tujuan' => 'internal'])->assertForbidden();
        $this->actingAs($this->lihat)->post("/admin/wbs/{$n}/penelaah", ['user_id' => $this->lihat->id])->assertForbidden();

        $report->refresh();
        $this->assertSame(Wbs::STATUS_DITERIMA, $report->status);
        $this->assertNull($report->penelaah_id);
        $this->assertSame(['dibuat', 'pesan_pelapor'], $report->events->pluck('jenis')->all());
        $this->assertSame(1, WbsReport::query()->count());

        // Unduh bukti boleh untuk tingkat Lihat.
        $this->actingAs($this->lihat)->get("/admin/wbs/{$n}/bukti/{$berkas->id}")->assertOk();
    }

    public function test_manage_level_sees_identity_and_opening_marks_messages_read(): void
    {
        $report = $this->laporan();
        app(WbsService::class)->reporterMessage($report, 'Tambahan informasi dari pelapor.');
        $this->assertSame(1, WbsReport::query()->pesanBaru()->count());
        $this->travel(2)->minutes();
        $sebelum = $report->fresh()->updated_at;

        $this->actingAs($this->kelola)->get("/admin/wbs/{$report->nomor}")->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertInertia(fn (Assert $p) => $p
                ->where('can_kelola', true)
                ->where('laporan.nomor', $report->nomor)
                ->where('laporan.jenis', ['value' => 'pungli', 'label' => 'Pungutan liar'])
                ->where('laporan.status', ['value' => 'diterima', 'label' => 'Diterima'])
                ->where('laporan.hasil', null)
                ->where('laporan.sumber', 'Formulir web')
                ->where('laporan.terlapor.nama', 'Pejabat Terlapor Rahasia')
                ->where('laporan.kejadian.waktu_keterangan', 'awal tahun ini')
                ->where('laporan.pelapor', [
                    'anonim' => false, 'disamarkan' => false, 'nama' => 'Budi Pelapor Rahasia', 'status' => 'Pegawai Kementerian',
                    'nik' => '3174012345678901', 'email' => 'budi.pelapor@example.test', 'telepon' => '081299990000',
                ])
                ->where('laporan.riwayat.1.jenis', 'pesan_pelapor')
                ->where('laporan.riwayat.1.oleh', 'Pelapor')
                ->where('transisi', [
                    ['value' => 'ditelaah', 'label' => 'Ditelaah'],
                    ['value' => 'tidak_ditindaklanjuti', 'label' => 'Tidak dapat ditindaklanjuti'],
                ])
                ->has('hasil_opsi', 3)
                ->where('penelaah_opsi', fn ($opsi) => collect($opsi)->pluck('id')->sort()->values()->all() === collect([$this->kelola->id, $this->lihat->id])->sort()->values()->all()));

        $report->refresh();
        $this->assertNotNull($report->petugas_baca_at);
        $this->assertFalse($report->pesanBaru());
        $this->assertSame(0, WbsReport::query()->pesanBaru()->count());
        // Membuka laporan tidak mengubah "diperbarui".
        $this->assertTrue($sebelum->equalTo($report->updated_at));

        // Laporan anonim: identitas kosong, surel kontak tetap mengikuti aturan Kelola.
        $anonim = WbsReport::factory()->anonim()->create(['pelapor_email' => 'kabar@example.test']);
        $this->actingAs($this->kelola)->get("/admin/wbs/{$anonim->nomor}")->assertInertia(fn (Assert $p) => $p
            ->where('laporan.pelapor', ['anonim' => true, 'disamarkan' => false, 'nama' => null, 'status' => null, 'nik' => null, 'email' => 'kabar@example.test', 'telepon' => null]));
        $this->actingAs($this->lihat)->get("/admin/wbs/{$anonim->nomor}")->assertInertia(fn (Assert $p) => $p
            ->where('laporan.pelapor.email', null)->where('laporan.pelapor.disamarkan', true));
    }

    public function test_status_follows_the_allowed_flow_only(): void
    {
        $report = $this->laporan();
        $url = "/admin/wbs/{$report->nomor}/status";
        $as = fn () => $this->actingAs($this->kelola);

        // Lompatan yang tidak ada di alur ditolak.
        foreach (['ditindaklanjuti', 'selesai', 'diterima', 'asal'] as $tujuan) {
            $as()->post($url, ['status' => $tujuan, 'catatan' => 'Catatan lengkap.', 'hasil' => 'terbukti'])->assertSessionHasErrors('status');
        }
        $this->assertSame('diterima', $report->fresh()->status);

        $as()->post($url, ['status' => 'ditelaah'])->assertSessionHas('success');
        $this->assertSame('ditelaah', $report->fresh()->status);
        $this->assertNull($report->fresh()->ditutup_at);
        $as()->post($url, ['status' => 'selesai', 'catatan' => 'Catatan lengkap.', 'hasil' => 'terbukti'])->assertSessionHasErrors('status');
        $as()->post($url, ['status' => 'diterima'])->assertSessionHasErrors('status');

        $as()->post($url, ['status' => 'ditindaklanjuti', 'catatan' => 'Diteruskan ke tim audit.'])->assertSessionHas('success');
        $this->assertSame('ditindaklanjuti', $report->fresh()->status);

        // Selesai wajib hasil dan catatan.
        $as()->post($url, ['status' => 'selesai'])->assertSessionHasErrors(['catatan', 'hasil']);
        $as()->post($url, ['status' => 'selesai', 'catatan' => 'Audit selesai.'])->assertSessionHasErrors('hasil');
        $as()->post($url, ['status' => 'selesai', 'hasil' => 'terbukti'])->assertSessionHasErrors('catatan');
        $as()->post($url, ['status' => 'selesai', 'catatan' => 'Audit selesai.', 'hasil' => 'asal'])->assertSessionHasErrors('hasil');
        $this->assertSame('ditindaklanjuti', $report->fresh()->status);

        $as()->post($url, ['status' => 'selesai', 'catatan' => 'Audit selesai, rekomendasi sanksi.', 'hasil' => 'terbukti'])->assertSessionHas('success');
        $report->refresh();
        $this->assertSame('selesai', $report->status);
        $this->assertSame('terbukti', $report->hasil);
        $this->assertNotNull($report->ditutup_at);

        // Status akhir tidak bisa dipindah lagi.
        foreach (['ditelaah', 'ditindaklanjuti', 'tidak_ditindaklanjuti', 'selesai'] as $tujuan) {
            $as()->post($url, ['status' => $tujuan, 'catatan' => 'Buka kembali.', 'hasil' => 'terbukti'])->assertSessionHasErrors('status');
        }
        $this->assertSame('selesai', $report->fresh()->status);
        $as()->get("/admin/wbs/{$report->nomor}")->assertInertia(fn (Assert $p) => $p
            ->where('transisi', [])
            ->where('laporan.hasil', ['value' => 'terbukti', 'label' => 'Terbukti'])
            ->where('laporan.ditutup', fn ($v) => $v !== null));

        $this->assertSame(
            [['diterima', 'ditelaah'], ['ditelaah', 'ditindaklanjuti'], ['ditindaklanjuti', 'selesai']],
            $report->events->where('jenis', 'status')->map(fn ($e) => [$e->status_dari, $e->status_ke])->values()->all(),
        );
        $this->assertSame(3, ActivityLog::query()->where('action', 'wbs.status_changed')->count());
    }

    public function test_the_service_itself_refuses_illegal_moves(): void
    {
        $report = $this->laporan();
        $wbs = app(WbsService::class);

        foreach ([
            fn () => $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_SELESAI, 'Catatan.', 'terbukti'),
            fn () => $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_TIDAK),
            fn () => $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_DITINDAKLANJUTI),
        ] as $langkah) {
            try {
                $langkah();
                $this->fail('Perpindahan tidak sah seharusnya ditolak.');
            } catch (\DomainException) {
                $this->assertSame(Wbs::STATUS_DITERIMA, $report->fresh()->status);
            }
        }

        // Selesai tanpa hasil atau tanpa catatan juga ditolak service.
        $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_DITELAAH);
        $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_DITINDAKLANJUTI);
        foreach ([['Audit selesai.', null], ['Audit selesai.', 'asal'], [null, 'terbukti'], ['  ', 'terbukti']] as [$catatan, $hasil]) {
            try {
                $wbs->changeStatus($report, $this->kelola, Wbs::STATUS_SELESAI, $catatan, $hasil);
                $this->fail('Selesai tanpa hasil dan catatan seharusnya ditolak.');
            } catch (\DomainException) {
                $this->assertSame(Wbs::STATUS_DITINDAKLANJUTI, $report->fresh()->status);
            }
        }
    }

    public function test_closing_without_follow_up_needs_a_reason_and_can_be_shared_with_reporter(): void
    {
        $report = $this->laporan();
        $url = "/admin/wbs/{$report->nomor}/status";

        $this->actingAs($this->kelola)->post($url, ['status' => 'tidak_ditindaklanjuti'])->assertSessionHasErrors('catatan');
        $this->assertSame('diterima', $report->fresh()->status);
        Mail::assertNotQueued(WbsReporterMail::class);

        $this->actingAs($this->kelola)->post($url, [
            'status' => 'tidak_ditindaklanjuti', 'catatan' => 'Laporan di luar kewenangan Kementerian.', 'sampaikan' => '1', 'hasil' => 'terbukti',
        ])->assertSessionHas('success');

        $report->refresh();
        $this->assertSame('tidak_ditindaklanjuti', $report->status);
        $this->assertNull($report->hasil);
        $this->assertNotNull($report->ditutup_at);
        $this->assertSame(['dibuat', 'status', 'pesan_petugas'], $report->events->pluck('jenis')->all());
        $this->assertSame('Laporan di luar kewenangan Kementerian.', $report->events->last()->isi);

        // Satu surel umum ke pelapor, tanpa isi dan tanpa kode.
        Mail::assertQueued(WbsReporterMail::class, 1);
        Mail::assertQueued(WbsReporterMail::class, fn (WbsReporterMail $m) => $m->hasTo('budi.pelapor@example.test') && $m->nomor === $report->nomor);

        // Pelapor melihat pesan itu di Pantau.
        auth()->logout();
        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE]);
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p
            ->where('laporan.boleh_kirim', false)
            ->where('laporan.riwayat.2.jenis', 'pesan_petugas')
            ->where('laporan.riwayat.2.isi', 'Laporan di luar kewenangan Kementerian.'));
    }

    public function test_reporter_mail_is_generic_and_mail_failure_does_not_break_the_request(): void
    {
        $html = (new WbsReporterMail('WBS-261212-ABCDEF'))->render();
        $this->assertStringContainsString('Demi kerahasiaan, isi laporan tidak dicantumkan di surel ini.', $html);
        $this->assertStringContainsString('/wbs/pantau', $html);
        $this->assertStringNotContainsString('SIGAP', $html);
        $this->assertInstanceOf(ShouldQueue::class, new WbsReporterMail('x'));
        $this->assertInstanceOf(ShouldBeEncrypted::class, new WbsReporterMail('x'));

        $report = $this->laporan();
        Mail::shouldReceive('to')->andThrow(new \RuntimeException('SMTP mati untuk budi.pelapor@example.test'));

        $this->actingAs($this->kelola)->post("/admin/wbs/{$report->nomor}/status", ['status' => 'ditelaah'])->assertSessionHas('success');
        $this->assertSame('ditelaah', $report->fresh()->status);
        $this->actingAs($this->kelola)->post("/admin/wbs/{$report->nomor}/pesan", ['isi' => 'Mohon kirim bukti tambahan.', 'tujuan' => 'pelapor'])->assertSessionHas('success');
        $this->assertSame(1, $report->events()->where('jenis', 'pesan_petugas')->count());
    }

    public function test_messages_to_reporter_and_internal_notes(): void
    {
        $report = $this->laporan();
        $tanpaEmail = WbsReport::factory()->anonim()->create();
        $url = "/admin/wbs/{$report->nomor}/pesan";

        $this->actingAs($this->kelola)->post($url, ['isi' => 'Hai', 'tujuan' => 'pelapor'])->assertSessionHasErrors('isi');
        $this->actingAs($this->kelola)->post($url, ['isi' => 'Pesan tanpa tujuan.'])->assertSessionHasErrors('tujuan');
        $this->actingAs($this->kelola)->post($url, ['isi' => 'Pesan tujuan asal.', 'tujuan' => 'publik'])->assertSessionHasErrors('tujuan');

        $this->actingAs($this->kelola)->post($url, ['isi' => 'Catatan internal: cek ke bagian keuangan.', 'tujuan' => 'internal'])->assertSessionHas('success');
        Mail::assertNotQueued(WbsReporterMail::class);

        $this->actingAs($this->kelola)->post($url, ['isi' => 'Mohon kirim foto kuitansi bila ada.', 'tujuan' => 'pelapor'])->assertSessionHas('success');
        Mail::assertQueued(WbsReporterMail::class, 1);

        // Tanpa surel pelapor: pesan tersimpan, tidak ada surel.
        $this->actingAs($this->kelola)->post("/admin/wbs/{$tanpaEmail->nomor}/pesan", ['isi' => 'Terima kasih atas laporannya.', 'tujuan' => 'pelapor'])->assertSessionHas('success');
        Mail::assertQueued(WbsReporterMail::class, 1);

        $events = $report->fresh()->events;
        $this->assertSame(['dibuat', 'catatan_internal', 'pesan_petugas'], $events->pluck('jenis')->all());
        $this->assertSame($this->kelola->id, $events->last()->user_id);
        $this->assertSame(1, ActivityLog::query()->where('action', 'wbs.note_added')->count());
        $this->assertSame(2, ActivityLog::query()->where('action', 'wbs.message_sent')->count());

        // Pelapor hanya melihat pesan untuknya, bukan catatan internal.
        auth()->logout();
        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE]);
        $pantau = $this->get('/wbs/pantau');
        $pantau->assertInertia(fn (Assert $p) => $p->has('laporan.riwayat', 2)->where('laporan.riwayat.1.isi', 'Mohon kirim foto kuitansi bila ada.'));
        $this->assertStringNotContainsString('bagian keuangan', json_encode($pantau->viewData('page')));
    }

    public function test_reviewer_must_be_an_active_admin_holding_the_feature(): void
    {
        $report = $this->laporan();
        $url = "/admin/wbs/{$report->nomor}/penelaah";
        $nonaktif = $this->admin(['wbs' => 'kelola'], 'Auditor Nonaktif');
        $nonaktif->forceFill(['is_active' => false])->save();

        foreach ([$this->super->id, $this->tanpa->id, $nonaktif->id, 999999, 'abc'] as $bukan) {
            $this->actingAs($this->kelola)->post($url, ['user_id' => $bukan])->assertSessionHasErrors('user_id');
        }
        $this->assertNull($report->fresh()->penelaah_id);

        $this->actingAs($this->kelola)->post($url, ['user_id' => $this->lihat->id])->assertSessionHas('success');
        $this->assertSame($this->lihat->id, $report->fresh()->penelaah_id);
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=semua')->assertInertia(fn (Assert $p) => $p->where('rows.0.penelaah', 'Auditor Lihat'));

        $this->actingAs($this->kelola)->post($url, ['user_id' => null])->assertSessionHas('success');
        $this->assertNull($report->fresh()->penelaah_id);

        $events = $report->fresh()->events->where('jenis', 'penelaah')->values();
        $this->assertSame(['Auditor Lihat', null], $events->pluck('isi')->all());
        $this->assertSame(2, ActivityLog::query()->where('action', 'wbs.assigned')->count());
        // Admin yang punya jejak WBS hanya boleh dinonaktifkan, tidak dihapus.
        $this->assertStringContainsString('laporan WBS', AdminFootprint::blockers([$this->kelola->id])[$this->kelola->id]);
    }

    public function test_attachment_download_is_scoped_to_its_report_and_logged(): void
    {
        $report = $this->laporan();
        $lain = $this->laporan();
        $berkas = $this->berkas($report, 'kuitansi asli.pdf');
        $berkasLain = $this->berkas($lain, 'milik-laporan-lain.pdf');

        $this->actingAs($this->lihat)->get("/admin/wbs/{$report->nomor}/bukti/{$berkas->id}")
            ->assertOk()
            ->assertHeader('Content-Disposition', 'attachment; filename="kuitansi asli.pdf"');
        // Berkas laporan lain tidak bisa diambil lewat nomor laporan ini.
        $this->actingAs($this->lihat)->get("/admin/wbs/{$report->nomor}/bukti/{$berkasLain->id}")->assertNotFound();
        $this->actingAs($this->lihat)->get("/admin/wbs/{$report->nomor}/bukti/999999")->assertNotFound();
        $this->actingAs($this->lihat)->get("/admin/wbs/WBS-261212-ZZZZZZ/bukti/{$berkas->id}")->assertNotFound();

        $log = ActivityLog::query()->where('action', 'wbs.attachment_downloaded')->sole();
        $this->assertSame($this->lihat->id, $log->user_id);
        $this->assertSame("Bukti laporan WBS {$report->nomor} diunduh.", $log->description);

        // Tautan unduh di detail menunjuk rute admin, dan pelapor tidak punya rute unduh.
        $this->actingAs($this->lihat)->get("/admin/wbs/{$report->nomor}")->assertInertia(fn (Assert $p) => $p
            ->where('laporan.bukti', [['id' => $berkas->id, 'nama' => 'kuitansi asli.pdf', 'ukuran' => 20480, 'url' => "/admin/wbs/{$report->nomor}/bukti/{$berkas->id}"]]));
        auth()->logout();
        $this->get("/admin/wbs/{$report->nomor}/bukti/{$berkas->id}")->assertRedirect('/masuk');
        $this->get("/wbs/pantau/bukti/{$berkas->id}")->assertNotFound();
    }

    public function test_admin_records_a_report_from_another_channel(): void
    {
        $this->actingAs($this->kelola)->get('/admin/wbs/baru')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('admin/wbs-baru')
            ->has('jenis', 8)
            ->has('units')
            ->has('provinsi', 38)
            ->where('maks_berkas', 5)
            ->where('sumber', fn ($s) => collect($s)->pluck('value')->all() === ['surat', 'tatap_muka', 'telepon', 'email', 'limpahan']));

        // Sama seperti formulir publik, ditambah sumber (bukan web); tanpa pernyataan dan reCAPTCHA.
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['sumber' => null]))->assertSessionHasErrors('sumber');
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['sumber' => 'web']))->assertSessionHasErrors('sumber');
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['pelapor_nama' => null]))->assertSessionHasErrors('pelapor_nama');
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['uraian' => 'Singkat']))->assertSessionHasErrors('uraian')->assertSessionMissing('_old_input');
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['waktu_keterangan' => null]))->assertSessionHasErrors('waktu_kejadian');
        $this->assertSame(0, WbsReport::query()->count());

        $response = $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian(['bukti' => [UploadedFile::fake()->create('pindai surat.pdf', 100, 'application/pdf')]]));
        $report = WbsReport::query()->sole();
        $response->assertRedirect("/admin/wbs/{$report->nomor}")->assertSessionHas('wbs_kode');
        $kode = session('wbs_kode');

        $this->assertSame('surat', $report->sumber);
        $this->assertSame($this->kelola->id, $report->dicatat_oleh);
        $this->assertSame('Pengirim Surat', $report->pelapor_nama);
        $this->assertTrue(Hash::check($kode, $report->kode_hash));
        $this->assertCount(1, $report->attachments);
        $log = ActivityLog::query()->where('action', 'wbs.created')->sole();
        $this->assertSame($this->kelola->id, $log->user_id);
        $this->assertSame("Laporan WBS {$report->nomor} dicatat petugas.", $log->description);

        // Kode akses tampil sekali di detail.
        $this->actingAs($this->kelola)->get("/admin/wbs/{$report->nomor}")->assertInertia(fn (Assert $p) => $p
            ->where('kode_baru', $kode)
            ->where('laporan.sumber', 'Surat')
            ->where('laporan.riwayat.0.judul', 'Laporan dicatat petugas')
            ->where('laporan.riwayat.0.oleh', 'Auditor Kelola'));
        $this->actingAs($this->kelola)->get("/admin/wbs/{$report->nomor}")->assertInertia(fn (Assert $p) => $p->where('kode_baru', null));

        // Kode itu membuka Pantau untuk pelapor.
        auth()->logout();
        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => $kode])->assertRedirect('/wbs/pantau')->assertSessionHasNoErrors();
    }

    public function test_new_report_notifies_only_feature_holders_without_report_content(): void
    {
        $unit = Unit::create(['code' => 'ITJEN', 'name' => 'Inspektorat Jenderal', 'level' => Unit::LEVEL_ESELON_1]);
        $unit->forceFill(['fitur' => ['wbs' => 'lihat']])->save();
        $anggota = $this->admin(null, 'Auditor Unit', $unit);
        $nonaktif = $this->admin(['wbs' => 'kelola'], 'Auditor Nonaktif');
        $nonaktif->forceFill(['is_active' => false])->save();

        $this->assertEqualsCanonicalizing(
            [$this->kelola->id, $this->lihat->id, $anggota->id],
            app(WbsService::class)->pemegang()->pluck('id')->all(),
        );

        auth()->logout();
        $this->actingAs(User::factory()->warga()->create())->post('/wbs', [
            'jenis_pelanggaran' => 'pungli',
            'judul' => 'Pungutan gelap di loket layanan',
            'terlapor_nama' => 'Terlapor Sangat Rahasia',
            'uraian' => 'Uraian rahasia: petugas loket meminta uang pelicin kepada setiap pemohon layanan.',
            'waktu_keterangan' => 'minggu lalu',
            'lokasi' => 'Loket layanan rahasia',
            'anonim' => '0',
            'pelapor_nama' => 'Pelapor Sangat Rahasia',
            'pelapor_email' => 'sangat.rahasia@example.test',
            'pernyataan' => '1',
        ])->assertRedirect('/wbs/terkirim');
        $report = WbsReport::query()->sole();
        $kode = session('wbs_terkirim')['kode'];

        $notes = DB::table('notifications')->get();
        $this->assertEqualsCanonicalizing(
            [$this->kelola->id, $this->lihat->id, $anggota->id],
            $notes->pluck('notifiable_id')->map(fn ($id) => (int) $id)->all(),
        );
        $rahasia = ['Pungutan gelap', 'Terlapor Sangat Rahasia', 'Uraian rahasia', 'Loket layanan rahasia', 'Pelapor Sangat Rahasia', 'sangat.rahasia@example.test', $kode, 'pungli', 'Pungutan liar'];
        foreach ($notes as $note) {
            $data = json_decode($note->data, true);
            $this->assertSame('Laporan WBS', $data['judul']);
            $this->assertSame("Laporan WBS baru {$report->nomor}", $data['isi']);
            $this->assertSame("/admin/wbs/{$report->nomor}", $data['url']);
            foreach ($rahasia as $teks) {
                $this->assertStringNotContainsString($teks, $note->data);
            }
        }

        // Surel notifikasi admin memakai payload yang sama: nomor saja.
        Mail::assertQueued(TicketNotificationMail::class, 3);
        Mail::assertQueued(TicketNotificationMail::class, function (TicketNotificationMail $m) use ($rahasia, $report) {
            $payload = json_encode($m->payload);
            foreach ($rahasia as $teks) {
                $this->assertStringNotContainsString($teks, $payload);
            }

            return $m->payload['subject'] === "[Contact Center] Laporan WBS baru {$report->nomor}"
                && ! $m->hasTo($this->super->email) && ! $m->hasTo($this->tanpa->email);
        });
        Mail::assertNotQueued(WbsReporterMail::class);

        // Lonceng Super Admin dan admin tanpa fitur tetap kosong.
        $this->actingAs($this->super)->get('/admin/tiket')->assertInertia(fn (Assert $p) => $p->where('notifikasi.items', [])->where('wbs_baru', null));
        $this->actingAs($this->tanpa)->get('/admin/tiket')->assertInertia(fn (Assert $p) => $p->where('notifikasi.items', [])->where('wbs_baru', null));

        // Laporan yang dicatat admin: pencatatnya sendiri tidak diberi tahu.
        DB::table('notifications')->delete();
        $this->actingAs($this->kelola)->post('/admin/wbs', $this->isian())->assertSessionHas('wbs_kode');
        $this->assertEqualsCanonicalizing([$this->lihat->id, $anggota->id], DB::table('notifications')->pluck('notifiable_id')->map(fn ($id) => (int) $id)->all());
    }

    public function test_every_open_is_logged_and_logs_carry_the_number_only(): void
    {
        $report = $this->laporan();
        $n = $report->nomor;

        $this->actingAs($this->kelola)->get("/admin/wbs/{$n}")->assertOk();
        $this->actingAs($this->lihat)->get("/admin/wbs/{$n}")->assertOk();
        $this->actingAs($this->kelola)->get("/admin/wbs/{$n}")->assertOk();
        // Daftar bukan pembukaan detail.
        $this->actingAs($this->kelola)->get('/admin/wbs')->assertOk();

        $viewed = ActivityLog::query()->where('action', 'wbs.viewed')->orderBy('id')->get();
        $this->assertSame([$this->kelola->id, $this->lihat->id, $this->kelola->id], $viewed->pluck('user_id')->all());
        $this->assertSame(["Laporan WBS {$n} dibuka."], $viewed->pluck('description')->unique()->values()->all());

        $this->actingAs($this->kelola)->post("/admin/wbs/{$n}/status", ['status' => 'ditelaah', 'catatan' => 'Catatan rahasia status.']);
        $this->actingAs($this->kelola)->post("/admin/wbs/{$n}/pesan", ['isi' => 'Isi pesan rahasia ke pelapor.', 'tujuan' => 'pelapor']);
        $this->actingAs($this->kelola)->post("/admin/wbs/{$n}/pesan", ['isi' => 'Isi catatan rahasia internal.', 'tujuan' => 'internal']);
        $this->actingAs($this->kelola)->post("/admin/wbs/{$n}/penelaah", ['user_id' => $this->kelola->id]);

        $logs = ActivityLog::query()->where('action', 'like', 'wbs.%')->get();
        $this->assertEqualsCanonicalizing(
            ['wbs.viewed', 'wbs.status_changed', 'wbs.message_sent', 'wbs.note_added', 'wbs.assigned'],
            $logs->pluck('action')->unique()->values()->all(),
        );
        foreach ($logs as $log) {
            $this->assertStringContainsString($n, $log->description);
            $this->assertNull($log->properties);
            foreach (['rahasia', 'Dugaan suap', 'Pejabat Terlapor', 'Budi Pelapor', 'budi.pelapor'] as $teks) {
                $this->assertStringNotContainsString($teks, json_encode($log->toArray()));
            }
        }
    }

    public function test_list_tabs_search_filter_stats_and_sidebar_counter(): void
    {
        $baru = $this->laporan(['judul' => 'Laporan baru soal pengadaan', 'jenis_pelanggaran' => 'pengadaan']);
        $telaah = $this->laporan(['status' => 'ditelaah', 'terlapor_nama' => 'Kepala Gudang']);
        $tindak = $this->laporan(['status' => 'ditindaklanjuti', 'anonim' => true]);
        $selesai = $this->laporan(['status' => 'selesai', 'hasil' => 'terbukti', 'ditutup_at' => now()]);
        $ditolak = $this->laporan(['status' => 'tidak_ditindaklanjuti', 'ditutup_at' => now()->subMonths(2)]);
        app(WbsService::class)->reporterMessage($telaah, 'Tambahan informasi dari pelapor.');

        $this->actingAs($this->kelola)->get('/admin/wbs')->assertInertia(fn (Assert $p) => $p
            ->where('tab', 'diterima')->where('q', '')->where('jenis', '')
            ->where('tabs', [
                ['key' => 'diterima', 'label' => 'Diterima', 'count' => 1],
                ['key' => 'ditelaah', 'label' => 'Ditelaah', 'count' => 1],
                ['key' => 'ditindaklanjuti', 'label' => 'Ditindaklanjuti', 'count' => 1],
                ['key' => 'selesai', 'label' => 'Selesai', 'count' => 2],
                ['key' => 'semua', 'label' => 'Semua', 'count' => 5],
            ])
            ->has('jenis_opsi', 8)
            ->where('stats', ['baru' => 1, 'berjalan' => 2, 'selesai_bulan_ini' => 1, 'pesan_belum_dibaca' => 1])
            ->has('rows', 1)
            ->where('rows.0', [
                'nomor' => $baru->nomor, 'judul' => 'Laporan baru soal pengadaan', 'jenis' => 'Pelanggaran pengadaan barang/jasa',
                'status' => ['value' => 'diterima', 'label' => 'Diterima'], 'terlapor' => 'Pejabat Terlapor Rahasia', 'terlapor_unit' => null,
                'anonim' => false, 'sumber' => 'Formulir web', 'dibuat' => $baru->created_at->toIso8601String(), 'penelaah' => null, 'pesan_baru' => false,
            ])
            ->where('pagination', ['current' => 1, 'last' => 1, 'total' => 1])
            ->where('can_kelola', true)
            // Baru (1) + pesan pelapor belum dibuka (1).
            ->where('wbs_baru', 2));

        // Tab "selesai" memuat selesai dan tidak dapat ditindaklanjuti.
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=selesai')->assertInertia(fn (Assert $p) => $p
            ->where('rows', fn ($rows) => collect($rows)->pluck('nomor')->sort()->values()->all() === collect([$selesai->nomor, $ditolak->nomor])->sort()->values()->all()));
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=asal')->assertInertia(fn (Assert $p) => $p->where('tab', 'diterima'));
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=semua&q=gudang')->assertInertia(fn (Assert $p) => $p
            ->has('rows', 1)->where('rows.0.nomor', $telaah->nomor)->where('rows.0.pesan_baru', true)->where('q', 'gudang')
            ->where('tabs.4.count', 1));
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=semua&q='.strtolower($tindak->nomor))->assertInertia(fn (Assert $p) => $p
            ->has('rows', 1)->where('rows.0.anonim', true));
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=semua&jenis=pengadaan')->assertInertia(fn (Assert $p) => $p
            ->has('rows', 1)->where('rows.0.nomor', $baru->nomor)->where('jenis', 'pengadaan'));
        // Identitas pelapor tidak bisa dicari dan tidak ada di daftar.
        $list = $this->actingAs($this->kelola)->get('/admin/wbs?tab=semua&q=Budi');
        $list->assertInertia(fn (Assert $p) => $p->has('rows', 0));
        $this->assertStringNotContainsString('Budi Pelapor', json_encode($this->actingAs($this->kelola)->get('/admin/wbs?tab=semua')->viewData('page')));

        // Paginasi 20 per halaman.
        WbsReport::factory()->count(21)->create();
        $this->actingAs($this->kelola)->get('/admin/wbs?tab=diterima&page=2')->assertInertia(fn (Assert $p) => $p
            ->has('rows', 2)->where('pagination', ['current' => 2, 'last' => 2, 'total' => 22]));

        $this->actingAs($this->lihat)->get('/admin/wbs')->assertInertia(fn (Assert $p) => $p->where('wbs_baru', 23));
    }
}
