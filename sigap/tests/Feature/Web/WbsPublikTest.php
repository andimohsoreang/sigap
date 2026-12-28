<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Mail\WbsReporterMail;
use App\Models\ActivityLog;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Models\WbsAttachment;
use App\Models\WbsEvent;
use App\Models\WbsReport;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsService;
use Database\Factories\WbsReportFactory;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Laporan WBS sisi publik: formulir, tanda terima, dan Pantau Laporan (docs/SPEC-WBS.md §5). */
class WbsPublikTest extends TestCase
{
    use RefreshDatabase;

    private const SALAH = 'Nomor laporan atau kode akses tidak cocok.';

    protected function setUp(): void
    {
        parent::setUp();
        // Tes ini memeriksa kontrak props, tidak bergantung pada hasil build halaman.
        config(['inertia.testing.ensure_pages_exist' => false]);
        $this->withoutVite();
        $this->seed(MasterSeeder::class);
        Storage::fake('local');
        Storage::fake('public');
        Mail::fake();
        // Laporan WBS web wajib dikirim dari akun warga.
        $this->actingAs(User::factory()->warga()->create(['name' => 'Pelapor Uji']));
    }

    /** @param  array<string, mixed>  $extra */
    private function isian(array $extra = []): array
    {
        return array_replace([
            'jenis_pelanggaran' => 'pungli',
            'judul' => 'Pungutan saat pengurusan sertifikat lahan',
            'terlapor_nama' => 'Oknum Petugas Lapangan',
            'terlapor_unit' => 'Lainnya / tidak tahu',
            'uraian' => 'Pada saat pengurusan sertifikat lahan usaha, petugas meminta uang di luar ketentuan resmi.',
            'waktu_kejadian' => now('Asia/Jakarta')->subDays(3)->toDateString(),
            'provinsi' => 'Kalimantan Tengah',
            'lokasi' => 'Kantor kawasan transmigrasi',
            'masih_berlangsung' => 'tidak_tahu',
            'nilai_kerugian' => '1.500.000',
            'anonim' => '0',
            'pelapor_nama' => 'Siti Pelapor Rahasia',
            'pelapor_status' => 'masyarakat',
            'pelapor_nik' => '3174012345678901',
            'pelapor_email' => 'siti.pelapor@example.test',
            'pelapor_telepon' => '0812-3456-7890',
            'pernyataan' => '1',
        ], $extra);
    }

    /** @return array{0: WbsReport, 1: string} */
    private function kirim(array $extra = []): array
    {
        $response = $this->post('/wbs', $this->isian($extra));
        $response->assertRedirect('/wbs/terkirim')->assertSessionHasNoErrors();
        $terkirim = session('wbs_terkirim');

        return [WbsReport::query()->where('nomor', $terkirim['nomor'])->sole(), $terkirim['kode']];
    }

    private function holder(string $level = 'kelola', string $name = 'Auditor'): User
    {
        $user = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => $name]);
        $user->forceFill(['fitur' => ['wbs' => $level]])->save();

        return $user->fresh();
    }

    public function test_form_page_lists_choices_and_active_units(): void
    {
        Unit::create(['code' => 'ITJEN', 'name' => 'Inspektorat Jenderal', 'level' => Unit::LEVEL_ESELON_1]);
        Unit::create(['code' => 'LAMA', 'name' => 'Unit Lama', 'level' => Unit::LEVEL_ESELON_1, 'is_active' => false]);

        $this->get('/wbs')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('public/wbs-form')
            ->where('jenis.0', ['value' => 'korupsi', 'label' => 'Korupsi, suap, atau gratifikasi'])
            ->has('jenis', 8)
            ->where('units', fn ($units) => collect($units)->contains('Inspektorat Jenderal')
                && ! collect($units)->contains('Unit Lama')
                && collect($units)->last() === 'Lainnya / tidak tahu')
            ->has('provinsi', 38)
            ->has('status_pelapor', 4)
            ->where('maks_berkas', 5)
            ->where('maks_mb', 5)
            ->where('wbs_baru', null));
    }

    public function test_submit_stores_report_shows_code_once_and_keeps_secrets_out_of_plain_storage(): void
    {
        [$report, $kode] = $this->kirim([
            'bukti' => [
                UploadedFile::fake()->image('kuitansi pungutan.jpg'),
                UploadedFile::fake()->create('surat.pdf', 200, 'application/pdf'),
            ],
            'keterangan_bukti' => 'Foto kuitansi dan surat edaran.',
        ]);

        $this->assertMatchesRegularExpression(WbsReport::NUMBER_PATTERN, $report->nomor);
        $this->assertMatchesRegularExpression('/^[2-9A-HJKMNP-Z]{10}$/', $kode);
        $this->assertSame(Wbs::STATUS_DITERIMA, $report->status);
        $this->assertSame('web', $report->sumber);
        $this->assertNull($report->dicatat_oleh);
        $this->assertSame(1500000, $report->nilai_kerugian);
        $this->assertSame('081234567890', $report->pelapor_telepon);
        $this->assertSame(['dibuat'], $report->events->pluck('jenis')->all());

        // Kode akses hanya tersimpan sebagai hash.
        $raw = (array) DB::table('wbs_reports')->where('id', $report->id)->first();
        $this->assertNotSame($kode, $raw['kode_hash']);
        $this->assertTrue(Hash::check($kode, $raw['kode_hash']));
        $this->assertStringNotContainsString($kode, json_encode($raw));
        // Identitas pelapor terenkripsi di database.
        foreach (['Siti Pelapor Rahasia', '3174012345678901', 'siti.pelapor@example.test', '081234567890'] as $plain) {
            $this->assertStringNotContainsString($plain, json_encode($raw));
        }
        $this->assertSame('Siti Pelapor Rahasia', $report->pelapor_nama);
        $this->assertSame('3174012345678901', $report->pelapor_nik);

        // Bukti di disk privat dengan nama acak; nama asli hanya di database.
        $berkas = WbsAttachment::query()->where('wbs_report_id', $report->id)->get();
        $this->assertCount(2, $berkas);
        foreach ($berkas as $b) {
            Storage::disk('local')->assertExists($b->path);
            $this->assertMatchesRegularExpression('#^wbs/[0-9a-f-]{36}\.(jpg|pdf)$#', $b->path);
            $this->assertNull($b->wbs_event_id);
        }
        $this->assertSame(['kuitansi pungutan.jpg', 'surat.pdf'], $berkas->pluck('nama_asli')->all());
        $this->assertSame([], Storage::disk('public')->allFiles());

        // Tanda terima tampil sekali.
        $this->get('/wbs/terkirim')->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertInertia(fn (Assert $p) => $p->component('public/wbs-terkirim')->where('nomor', $report->nomor)->where('kode', $kode));
        $this->get('/wbs/terkirim')->assertRedirect('/wbs');

        // Bukan tiket, dan pelapor tidak menerima surel berisi kode.
        $this->assertSame(0, Ticket::query()->count());
        Mail::assertNothingOutgoing();
    }

    public function test_submission_links_only_the_account_and_leaves_no_trace_in_logs(): void
    {
        $warga = User::factory()->warga()->create(['name' => 'Warga Masuk']);

        $this->actingAs($warga)->post('/wbs', $this->isian(['anonim' => '1', 'pelapor_nama' => null]))->assertRedirect('/wbs/terkirim');

        $report = WbsReport::query()->sole();
        // Tautan akun hanya untuk Portal Saya; tidak ikut terserialisasi.
        $this->assertSame($warga->id, $report->user_id);
        $this->assertArrayNotHasKey('user_id', $report->toArray());
        $log = ActivityLog::query()->where('action', 'wbs.created')->sole();
        $this->assertNull($log->user_id);
        $this->assertNull($log->username);
        $this->assertNull($log->ip_address);
        $this->assertNull($log->user_agent);
        $this->assertSame("Laporan WBS {$report->nomor} diterima lewat formulir web.", $log->description);
        $this->assertNull($report->dicatat_oleh);
        $this->assertSame(0, Ticket::query()->where('reporter_id', $warga->id)->count());
    }

    public function test_guest_must_register_or_sign_in_before_reporting(): void
    {
        auth()->guard('web')->logout();

        $this->get('/wbs')
            ->assertInertia(fn (Assert $page) => $page->component('public/wbs-form')->where('perlu_akun', 'tamu'))
            ->assertSessionHas('url.intended', route('wbs.form'));

        $this->post('/wbs', $this->isian())->assertRedirect('/masuk');
        $this->assertSame(0, WbsReport::query()->count());

        // Petugas tidak memakai formulir warga; ia diarahkan ke panel admin.
        $petugas = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($petugas)->get('/wbs')->assertInertia(fn (Assert $page) => $page->where('perlu_akun', 'petugas'));
        $this->actingAs($petugas)->post('/wbs', $this->isian())->assertRedirect();
        $this->assertSame(0, WbsReport::query()->count());
    }

    public function test_signed_in_citizen_gets_identity_prefilled_and_opens_own_reports_without_code(): void
    {
        $warga = User::factory()->warga()->create(['name' => 'Siti Pemilik', 'phone' => '081234567890']);
        $lain = User::factory()->warga()->create();

        $this->actingAs($warga)->get('/wbs')->assertInertia(fn (Assert $page) => $page
            ->missing('perlu_akun')
            ->where('akun.nama', 'Siti Pemilik')
            ->where('akun.telepon', '081234567890'));

        $this->actingAs($warga)->post('/wbs', $this->isian())->assertRedirect('/wbs/terkirim');
        $report = WbsReport::query()->sole();

        // Portal Saya dan halaman Pantau mendaftar laporan milik akun.
        $this->actingAs($warga)->get('/portal-warga')->assertInertia(fn (Assert $page) => $page->where('wbs.0.nomor', $report->nomor));
        $this->actingAs($warga)->get('/wbs/pantau')->assertInertia(fn (Assert $page) => $page
            ->where('laporan', null)
            ->where('laporan_akun.0.nomor', $report->nomor));

        // Akun lain tidak bisa membukanya tanpa kode, dan tidak melihatnya di daftar.
        $this->actingAs($lain)->get('/wbs/pantau')->assertInertia(fn (Assert $page) => $page->where('laporan_akun', []));
        $this->actingAs($lain)->post('/wbs/pantau/akun', ['nomor' => $report->nomor])->assertRedirect('/wbs/pantau');
        $this->actingAs($lain)->get('/wbs/pantau')->assertInertia(fn (Assert $page) => $page->where('laporan', null));

        // Pemilik membuka langsung tanpa kode akses.
        $this->actingAs($warga)->post('/wbs/pantau/akun', ['nomor' => strtolower($report->nomor)])->assertRedirect('/wbs/pantau');
        $this->actingAs($warga)->get('/wbs/pantau')->assertInertia(fn (Assert $page) => $page->where('laporan.nomor', $report->nomor));
    }

    public function test_phone_number_must_look_like_an_indonesian_number(): void
    {
        foreach (['081234567890123456789', '0812345', '12345678901', '+1 555 123 4567'] as $salah) {
            $this->post('/wbs', $this->isian(['pelapor_telepon' => $salah]))->assertSessionHasErrors('pelapor_telepon');
        }
        foreach (['0812-3456-7890', '+62 812 3456 7890', '6281234567890', '0215551234'] as $benar) {
            $this->post('/wbs', $this->isian(['pelapor_telepon' => $benar]))->assertSessionDoesntHaveErrors('pelapor_telepon');
        }
    }

    public function test_anonymous_report_drops_identity_but_keeps_contact_email(): void
    {
        [$report] = $this->kirim(['anonim' => '1']);

        $this->assertTrue($report->anonim);
        $this->assertNull($report->pelapor_nama);
        $this->assertNull($report->pelapor_nik);
        $this->assertNull($report->pelapor_telepon);
        $this->assertNull($report->pelapor_status);
        $this->assertSame('siti.pelapor@example.test', $report->pelapor_email);

        // Tanpa nama pun boleh, selama anonim.
        $this->post('/wbs', $this->isian(['anonim' => '1', 'pelapor_nama' => null, 'pelapor_email' => null]))->assertSessionHasNoErrors();
    }

    public function test_validation_rules(): void
    {
        // Banyak kiriman berturut-turut: pembatas laju diuji terpisah.
        $this->withoutMiddleware(ThrottleRequests::class);
        $gagal = function (array $extra, string|array $field): void {
            $this->post('/wbs', $this->isian($extra))->assertSessionHasErrors($field);
        };

        // Nama wajib bila tidak anonim.
        $gagal(['pelapor_nama' => null], 'pelapor_nama');
        // Salah satu isian waktu wajib; salah satunya saja cukup.
        $gagal(['waktu_kejadian' => null, 'waktu_keterangan' => null], 'waktu_kejadian');
        $this->post('/wbs', $this->isian(['waktu_kejadian' => null, 'waktu_keterangan' => 'sekitar awal Maret 2026']))->assertSessionHasNoErrors();
        $gagal(['waktu_kejadian' => now('Asia/Jakarta')->addDays(2)->toDateString()], 'waktu_kejadian');

        $gagal(['jenis_pelanggaran' => 'asal'], 'jenis_pelanggaran');
        $gagal(['judul' => 'Pendek'], 'judul');
        $gagal(['uraian' => 'Terlalu singkat.'], 'uraian');
        $gagal(['terlapor_nama' => null], 'terlapor_nama');
        $gagal(['lokasi' => null], 'lokasi');
        $gagal(['provinsi' => 'Atlantis'], 'provinsi');
        $gagal(['masih_berlangsung' => 'mungkin'], 'masih_berlangsung');
        $gagal(['nilai_kerugian' => '-5'], 'nilai_kerugian');
        $gagal(['nilai_kerugian' => 'banyak'], 'nilai_kerugian');
        $gagal(['pelapor_nik' => '12345'], 'pelapor_nik');
        $gagal(['pelapor_email' => 'bukan-email'], 'pelapor_email');
        $gagal(['pelapor_telepon' => '12345'], 'pelapor_telepon');
        $gagal(['pelapor_status' => 'raja'], 'pelapor_status');
        $gagal(['pernyataan' => '0'], 'pernyataan');

        // Berkas: jenis, ukuran, dan jumlah.
        $gagal(['bukti' => [UploadedFile::fake()->create('virus.exe', 10, 'application/x-msdownload')]], 'bukti.0');
        $gagal(['bukti' => [UploadedFile::fake()->create('halaman.html', 10, 'text/html')]], 'bukti.0');
        $gagal(['bukti' => [UploadedFile::fake()->create('besar.pdf', 5121, 'application/pdf')]], 'bukti.0');
        // Total sekali kirim maksimal 10 MB (batas server), walau tiap berkas masih di bawah 5 MB.
        $gagal(['bukti' => array_map(fn (int $i) => UploadedFile::fake()->create("b{$i}.pdf", 4096, 'application/pdf'), range(1, 3))], 'bukti');
        $gagal(['bukti' => array_map(fn (int $i) => UploadedFile::fake()->image("foto{$i}.png"), range(1, 6))], 'bukti');
        $this->post('/wbs', $this->isian(['bukti' => [UploadedFile::fake()->create('pas.pdf', 5120, 'application/pdf')]]))->assertSessionHasNoErrors();

        $this->assertSame(2, WbsReport::query()->count());
    }

    public function test_failed_validation_does_not_keep_the_report_in_the_session(): void
    {
        $this->post('/wbs', $this->isian(['judul' => 'Pendek']))
            ->assertSessionHasErrors('judul')
            ->assertSessionMissing('_old_input');

        $this->post('/wbs/pantau', ['nomor' => 'WBS-261212-ABCDEF', 'kode' => 'KODESALAH2'])
            ->assertSessionHasErrors('nomor')
            ->assertSessionMissing('_old_input');
    }

    public function test_recaptcha_is_verified_with_the_wbs_action(): void
    {
        config(['services.recaptcha.secret' => 'kunci-uji', 'services.recaptcha.verify_url' => 'https://recaptcha.test/verify', 'services.recaptcha.min_score' => 0.5]);

        Http::fake(['recaptcha.test/*' => Http::sequence()
            ->push(['success' => true, 'score' => 0.9, 'action' => 'pengaduan'])
            ->push(['success' => true, 'score' => 0.9, 'action' => 'wbs'])]);
        $this->post('/wbs', $this->isian(['recaptcha_token' => 'token']))->assertSessionHasErrors('recaptcha_token');
        $this->assertSame(0, WbsReport::query()->count());

        $this->post('/wbs', $this->isian(['recaptcha_token' => 'token']))->assertSessionHasNoErrors();
        $this->assertSame(1, WbsReport::query()->count());
    }

    public function test_tracking_gives_the_same_answer_for_wrong_number_and_wrong_code(): void
    {
        [$report, $kode] = $this->kirim();
        $this->flushSession();

        $jawaban = [];
        foreach ([
            'kode salah' => ['nomor' => $report->nomor, 'kode' => 'ZZZZZZZZZZ'],
            'nomor salah' => ['nomor' => 'WBS-261212-ZZZZZZ', 'kode' => $kode],
            'bukan nomor' => ['nomor' => "1' OR '1'='1", 'kode' => $kode],
            'kode kosong setelah dirapikan' => ['nomor' => $report->nomor, 'kode' => ' - '],
        ] as $kasus => $isian) {
            // Sesi dibaca langsung setelah tiap permintaan.
            $response = $this->post('/wbs/pantau', $isian)->assertRedirect();
            $jawaban[$kasus] = [$response->headers->get('Location'), session('errors')->getBag('default')->toArray()];
            $this->assertNull(session('wbs_pantau'), $kasus);
        }
        foreach ($jawaban as $kasus => $isi) {
            $this->assertSame(['nomor' => [self::SALAH]], $isi[1], $kasus);
            $this->assertSame($jawaban['kode salah'], $isi, $kasus);
        }

        $this->get('/wbs/pantau')->assertOk()->assertInertia(fn (Assert $p) => $p->component('public/wbs-pantau')->where('laporan', null));
    }

    public function test_tracking_with_right_code_shows_status_without_internal_details(): void
    {
        [$report, $kode] = $this->kirim(['bukti' => [UploadedFile::fake()->image('bukti awal.png')]]);
        $this->flushSession();
        $auditor = $this->holder();
        $wbs = app(WbsService::class);
        $wbs->note($report, $auditor, 'Catatan internal rahasia auditor.');
        $wbs->assign($report, $auditor, $auditor);
        $wbs->changeStatus($report, $auditor, Wbs::STATUS_DITELAAH, 'Alasan telaah yang internal.');
        $wbs->message($report, $auditor, 'Mohon lengkapi tanggal kejadian.');

        // Huruf kecil dan spasi pada kode diterima.
        $this->post('/wbs/pantau', ['nomor' => strtolower($report->nomor), 'kode' => strtolower(substr($kode, 0, 5).' '.substr($kode, 5))])
            ->assertRedirect('/wbs/pantau')->assertSessionHasNoErrors();
        // Sesi hanya menyimpan id laporan.
        $this->assertSame($report->id, session('wbs_pantau'));
        $this->assertStringNotContainsString($kode, json_encode(session()->all()));

        $response = $this->get('/wbs/pantau')->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        $response->assertInertia(fn (Assert $p) => $p
            ->where('laporan.nomor', $report->nomor)
            ->where('laporan.judul', 'Pungutan saat pengurusan sertifikat lahan')
            ->where('laporan.jenis', 'Pungutan liar')
            ->where('laporan.status', ['value' => 'ditelaah', 'label' => 'Ditelaah'])
            ->where('laporan.boleh_kirim', true)
            ->where('laporan.langkah', [
                ['label' => 'Diterima', 'selesai' => true, 'aktif' => false],
                ['label' => 'Ditelaah', 'selesai' => false, 'aktif' => true],
                ['label' => 'Ditindaklanjuti', 'selesai' => false, 'aktif' => false],
                ['label' => 'Selesai', 'selesai' => false, 'aktif' => false],
            ])
            ->where('laporan.riwayat', fn ($riwayat) => collect($riwayat)->pluck('jenis')->all() === ['dibuat', 'status', 'pesan_petugas'])
            ->where('laporan.riwayat.0.berkas', [['nama' => 'bukti awal.png']])
            ->where('laporan.riwayat.1.judul', 'Status: Ditelaah')
            ->where('laporan.riwayat.1.isi', null)
            ->where('laporan.riwayat.2.isi', 'Mohon lengkapi tanggal kejadian.'));

        // Tidak ada catatan internal, nama petugas, identitas, atau tautan unduh.
        $payload = json_encode($response->viewData('page')['props']['laporan']);
        foreach (['Catatan internal rahasia', 'Alasan telaah', 'Auditor', 'Siti Pelapor', '3174012345678901', '/bukti/', 'hasil', 'penelaah', '"oleh"', 'url'] as $bocor) {
            $this->assertStringNotContainsString($bocor, $payload);
        }
    }

    public function test_reporter_adds_information_with_files_and_reviewer_is_notified(): void
    {
        [$report, $kode] = $this->kirim();
        $this->flushSession();
        $auditor = $this->holder('kelola', 'Auditor Satu');
        $lain = $this->holder('lihat', 'Auditor Dua');
        DB::table('notifications')->delete();

        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => $kode])->assertRedirect('/wbs/pantau');

        $this->post('/wbs/pantau/pesan', ['isi' => 'Singkat'])->assertSessionHasErrors('isi');
        $this->post('/wbs/pantau/pesan', [
            'isi' => 'Saya tambahkan foto papan tarif.',
            'bukti' => array_map(fn (int $i) => UploadedFile::fake()->image("f{$i}.png"), range(1, 4)),
        ])->assertSessionHasErrors('bukti');
        $this->post('/wbs/pantau/pesan', ['isi' => 'Saya tambahkan berkas.', 'bukti' => [UploadedFile::fake()->create('x.exe', 5, 'application/x-msdownload')]])
            ->assertSessionHasErrors('bukti.0');
        $this->assertSame(0, WbsEvent::query()->where('jenis', 'pesan_pelapor')->count());

        $this->travel(5)->minutes();
        $this->post('/wbs/pantau/pesan', [
            'isi' => 'Saya tambahkan foto papan tarif tidak resmi.',
            'bukti' => [UploadedFile::fake()->image('papan tarif.jpg')],
        ])->assertRedirect('/wbs/pantau')->assertSessionHas('success');

        $event = WbsEvent::query()->where('jenis', 'pesan_pelapor')->sole();
        $this->assertSame('Saya tambahkan foto papan tarif tidak resmi.', $event->isi);
        $this->assertNull($event->user_id);
        $this->assertSame(['papan tarif.jpg'], $event->attachments->pluck('nama_asli')->all());
        $report->refresh();
        $this->assertNotNull($report->pelapor_pesan_at);
        $this->assertTrue($report->pesanBaru());

        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p
            ->where('laporan.riwayat.1.jenis', 'pesan_pelapor')
            ->where('laporan.riwayat.1.berkas', [['nama' => 'papan tarif.jpg']]));

        // Belum ada penelaah: semua pemegang fitur diberi tahu, tanpa isi pesan.
        $notes = DB::table('notifications')->get();
        $this->assertEqualsCanonicalizing([$auditor->id, $lain->id], $notes->pluck('notifiable_id')->map(fn ($id) => (int) $id)->all());
        foreach ($notes as $note) {
            $this->assertStringContainsString("Pelapor mengirim tambahan informasi pada {$report->nomor}", json_decode($note->data, true)['isi']);
            $this->assertStringNotContainsString('papan tarif', $note->data);
        }

        // Sudah ada penelaah: hanya penelaah.
        DB::table('notifications')->delete();
        app(WbsService::class)->assign($report, $auditor, $auditor);
        $this->post('/wbs/pantau/pesan', ['isi' => 'Tambahan kedua dari pelapor.'])->assertSessionHas('success');
        $this->assertSame([$auditor->id], DB::table('notifications')->pluck('notifiable_id')->map(fn ($id) => (int) $id)->all());

        // Pelapor tidak mendapat surel atas pesannya sendiri.
        Mail::assertNotQueued(WbsReporterMail::class);
    }

    public function test_closed_report_rejects_follow_up(): void
    {
        $report = WbsReport::factory()->status(Wbs::STATUS_TIDAK)->create();

        // Service sendiri menolak, terlepas dari pemeriksaan di controller.
        try {
            app(WbsService::class)->reporterMessage($report, 'Pesan ke laporan yang sudah ditutup.');
            $this->fail('Laporan tertutup seharusnya menolak pesan.');
        } catch (\DomainException) {
            $this->assertNull($report->fresh()->pelapor_pesan_at);
        }

        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE])->assertRedirect('/wbs/pantau');
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p->where('laporan.boleh_kirim', false));

        $this->post('/wbs/pantau/pesan', ['isi' => 'Masih ada yang ingin saya sampaikan.'])
            ->assertSessionHasErrors(['isi' => 'Laporan ini sudah ditutup. Tambahan informasi tidak dapat dikirim lagi.']);
        $this->assertSame(0, WbsEvent::query()->where('jenis', 'pesan_pelapor')->count());
    }

    public function test_closed_step_list_shows_where_the_report_stopped(): void
    {
        $report = WbsReport::factory()->create();
        $auditor = $this->holder();
        $wbs = app(WbsService::class);
        $wbs->changeStatus($report, $auditor, Wbs::STATUS_DITELAAH);
        $wbs->changeStatus($report, $auditor, Wbs::STATUS_TIDAK, 'Bukti tidak memadai.');

        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE]);
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p
            ->where('laporan.status.value', 'tidak_ditindaklanjuti')
            ->where('laporan.langkah', [
                ['label' => 'Diterima', 'selesai' => true, 'aktif' => false],
                ['label' => 'Ditelaah', 'selesai' => true, 'aktif' => false],
                ['label' => 'Tidak dapat ditindaklanjuti', 'selesai' => true, 'aktif' => true],
            ])
            // Alasan penutupan internal tidak tampil ke pelapor.
            ->where('laporan.riwayat', fn ($r) => ! str_contains(json_encode($r), 'Bukti tidak memadai')));
    }

    public function test_follow_up_without_session_and_logout_and_idle_expiry(): void
    {
        $report = WbsReport::factory()->create();

        $this->post('/wbs/pantau/pesan', ['isi' => 'Tanpa sesi pantau sama sekali.'])->assertRedirect('/wbs/pantau')->assertSessionHas('error');
        $this->assertSame(0, WbsEvent::query()->where('jenis', 'pesan_pelapor')->count());

        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE])->assertRedirect('/wbs/pantau');
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p->where('laporan.nomor', $report->nomor));
        $this->post('/wbs/pantau/keluar')->assertRedirect('/wbs/pantau');
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p->where('laporan', null));

        $this->post('/wbs/pantau', ['nomor' => $report->nomor, 'kode' => WbsReportFactory::KODE]);
        $this->travel(31)->minutes();
        $this->get('/wbs/pantau')->assertInertia(fn (Assert $p) => $p->where('laporan', null));
        $this->post('/wbs/pantau/pesan', ['isi' => 'Sesi sudah berakhir karena lama.'])->assertSessionHas('error');
        $this->assertSame(0, WbsEvent::query()->where('jenis', 'pesan_pelapor')->count());
    }

    public function test_tracking_lookup_is_rate_limited(): void
    {
        $this->assertContains('throttle:lookup', app('router')->getRoutes()->getByName('wbs.pantau.masuk')->gatherMiddleware());
        $this->assertContains('throttle:pengaduan', app('router')->getRoutes()->getByName('wbs.store')->gatherMiddleware());
        $this->assertContains('throttle:pengaduan', app('router')->getRoutes()->getByName('wbs.pantau.pesan')->gatherMiddleware());

        for ($i = 0; $i < 30; $i++) {
            $this->post('/wbs/pantau', ['nomor' => 'WBS-261212-ZZZZZZ', 'kode' => 'ZZZZZZZZZZ'])->assertRedirect();
        }
        $this->post('/wbs/pantau', ['nomor' => 'WBS-261212-ZZZZZZ', 'kode' => 'ZZZZZZZZZZ'])->assertStatus(429);
    }
}
