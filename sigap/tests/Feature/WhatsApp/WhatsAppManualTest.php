<?php

namespace Tests\Feature\WhatsApp;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\WhatsApp\Jobs\SummarizeWhatsAppChat;
use App\Modules\WhatsApp\WhatsAppExport;
use App\Modules\WhatsApp\WhatsAppPresenter;
use App\Modules\WhatsApp\WhatsAppTicket;
use App\Services\TicketService;
use App\Support\WhatsAppSettings;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;
use ZipArchive;

/**
 * Kanal WhatsApp manual: satu nomor Contact Center, impor ekspor chat dari HP,
 * link pendaftaran pelapor sekali pakai + kode konfirmasi, dan wajib impor
 * sebelum tiket WhatsApp ditutup.
 */
class WhatsAppManualTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private const ANDROID = <<<'TXT'
21/12/26 09.15 - Pesan dan panggilan terenkripsi end-to-end.
21/12/26 09.16 - Darto: Selamat pagi, sertifikat lahan saya belum terbit
sudah 3 tahun pak
21/12/26 09.18 - Contact Center: Selamat pagi Pak Darto, kode pengaduan Bapak CC-7K2M.
21/12/26 09.20 - Darto: <Media tidak disertakan>
TXT;

    private const IOS = <<<'TXT'
[21/12/26 09.16.02] Darto: Selamat pagi, sertifikat lahan saya belum terbit
[21/12/26 09.21.40] Contact Center: Baik Pak, kami teruskan ke unit.
TXT;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        // Kanal WhatsApp manual hanya aktif bila nomor Contact Center sudah diatur.
        Setting::put('whatsapp_cc_number', '081100001111');
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Rina']);
    }

    public function test_catat_chat_whatsapp_ditolak_bila_nomor_contact_center_belum_diatur(): void
    {
        Setting::put('whatsapp_cc_number', '');

        $this->actingAs($this->admin)
            ->post('/admin/chat/whatsapp', ['nama' => 'Budi', 'nomor' => '0812-3456-7890'])
            ->assertForbidden();

        $this->assertSame(0, ChatConversation::query()->count());
    }

    private function catat(string $nomor = '0812-3456-7890'): ChatConversation
    {
        $this->actingAs($this->admin)
            ->post('/admin/chat/whatsapp', ['nama' => 'Darto', 'nomor' => $nomor])
            ->assertSessionHasNoErrors();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    private function upload(string $text, string $name = 'Chat WhatsApp dengan Darto.txt'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $text);
    }

    public function test_pembaca_ekspor_android_dan_iphone(): void
    {
        $a = WhatsAppExport::parse(self::ANDROID);
        $this->assertCount(3, $a->messages);
        $this->assertSame("Selamat pagi, sertifikat lahan saya belum terbit\nsudah 3 tahun pak", $a->messages[0]['body']);
        $this->assertTrue($a->messages[2]['omitted']);
        $this->assertSame('', $a->messages[2]['body']);
        $this->assertSame(['Darto' => 2, 'Contact Center' => 1], $a->participants);
        $this->assertSame(['CC-7K2M'], $a->codes);
        // 09.16 WIB = 02.16 UTC.
        $this->assertSame('2026-12-21T02:16:00+00:00', $a->messages[0]['at']->toIso8601String());

        $i = WhatsAppExport::parse(self::IOS);
        $this->assertCount(2, $i->messages);
        $this->assertSame('Contact Center', $i->messages[1]['sender']);

        $this->expectException(ValidationException::class);
        WhatsAppExport::parse("bukan ekspor chat\nsama sekali");
    }

    public function test_ekspor_zip_dibaca_dari_chat_txt(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'wa').'.zip';
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE);
        $zip->addFromString('_chat.txt', self::IOS);
        $zip->addFromString('IMG-0001.jpg', 'x');
        $zip->close();

        $export = WhatsAppExport::fromUpload(new UploadedFile($path, 'Chat WhatsApp.zip', 'application/zip', null, true));
        $this->assertCount(2, $export->messages);
        @unlink($path);
    }

    public function test_catat_percakapan_whatsapp_menyimpan_nomor_terenkripsi_dan_kode(): void
    {
        $c = $this->catat();

        $this->assertTrue($c->isWhatsApp());
        $this->assertMatchesRegularExpression('/^CC-[2-9A-HJKMNP-Z]{4,5}$/', $c->kode);
        $this->assertSame('6281234567890', $c->wa_number);
        $this->assertSame($this->admin->id, $c->assigned_to);
        $this->assertStringNotContainsString('6281234567890', (string) \DB::table('chat_conversations')->where('id', $c->id)->value('wa_number'));

        // Nomor yang sama dengan percakapan terbuka: tidak membuat percakapan baru.
        $this->actingAs($this->admin)->post('/admin/chat/whatsapp', ['nama' => 'Darto', 'nomor' => '+62 812 3456 7890']);
        $this->assertSame(1, ChatConversation::query()->where('channel', 'whatsapp')->count());

        $this->actingAs($this->admin)->post('/admin/chat/whatsapp', ['nama' => 'X', 'nomor' => '123'])->assertSessionHasErrors('nomor');
    }

    public function test_impor_menambah_pesan_baru_saja_dan_meringkas(): void
    {
        Queue::fake();
        $c = $this->catat();

        $preview = $this->actingAs($this->admin)
            ->post("/admin/chat/{$c->id}/whatsapp/pratinjau", ['berkas' => $this->upload(self::ANDROID)])
            ->assertOk()->json();
        $this->assertSame(3, $preview['baru']);
        $this->assertSame('Darto', $preview['peserta'][0]['nama']);

        $this->actingAs($this->admin)
            ->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload(self::ANDROID), 'warga' => 'Darto'])
            ->assertSessionHasNoErrors();

        $this->assertSame(3, $c->messages()->count());
        $this->assertSame(2, $c->messages()->where('sender_type', 'guest')->count());
        $this->assertNotNull($c->fresh()->wa_imported_at);
        Queue::assertPushed(SummarizeWhatsAppChat::class);

        // Ekspor ulang berisi pesan lama + 1 pesan baru: hanya pesan baru yang masuk.
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", [
            'berkas' => $this->upload(self::ANDROID."\n21/12/26 10.02 - Darto: Terima kasih"),
            'warga' => 'Darto',
        ])->assertSessionHasNoErrors();
        $this->assertSame(4, $c->messages()->count());
        $this->assertDatabaseCount('whatsapp_imports', 2);

        // Nama warga harus salah satu peserta chat.
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload(self::ANDROID), 'warga' => 'Orang Lain'])
            ->assertSessionHasErrors('warga');
    }

    public function test_pratinjau_memilih_warga_otomatis(): void
    {
        $pratinjau = fn (ChatConversation $c, string $text) => $this->actingAs($this->admin)
            ->post("/admin/chat/{$c->id}/whatsapp/pratinjau", ['berkas' => $this->upload($text)])
            ->assertOk()->json();

        // Cocok dengan nama warga yang dicatat petugas.
        $c = $this->catat();
        $p = $pratinjau($c, self::IOS);
        $this->assertSame('Darto', $p['warga_saran']);
        $this->assertSame('Cocok dengan nama warga.', $p['warga_alasan']);

        // Warga tidak tersimpan di kontak HP: ekspor memakai nomornya.
        $byPhone = "[21/12/26 09.16.02] +62 812-3456-7890: Halo, jalan rusak\n[21/12/26 09.21.40] Contact Center: Baik, kami catat.";
        $p = $pratinjau($c, $byPhone);
        $this->assertSame('+62 812-3456-7890', $p['warga_saran']);
        $this->assertSame('Cocok dengan nomor WhatsApp warga.', $p['warga_alasan']);

        // Nama di HP berbeda dari nama yang dicatat: belum bisa ditebak, petugas memilih.
        $lain = "[21/12/26 09.16.02] Pak D: Halo\n[21/12/26 09.21.40] Contact Center: Baik.";
        $this->assertNull($pratinjau($c, $lain)['warga_saran']);

        // Setelah impor pertama, nama yang sama dikenali sebagai warga.
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload($lain), 'warga' => 'Pak D'])
            ->assertSessionHasNoErrors();
        $p = $pratinjau($c, $lain."\n[21/12/26 10.00.00] Pak D: Terima kasih");
        $this->assertSame('Pak D', $p['warga_saran']);
        $this->assertTrue($p['warga_terkunci']);
    }

    public function test_akun_cc_diingat_dan_tidak_bisa_dipilih_sebagai_warga(): void
    {
        Queue::fake();
        $pratinjau = fn (ChatConversation $c, string $text) => $this->actingAs($this->admin)
            ->post("/admin/chat/{$c->id}/whatsapp/pratinjau", ['berkas' => $this->upload($text)])
            ->assertOk()->json();

        // Impor pertama: belum ada nama akun CC, nama warga tidak cocok, petugas memilih.
        $c = $this->catat();
        $lain = "[21/12/26 09.16.02] Pak D: Halo\n[21/12/26 09.21.40] CC Kementrans: Baik.";
        $p = $pratinjau($c, $lain);
        $this->assertFalse($p['warga_terkunci']);
        $this->assertNull($p['akun_cc']);
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload($lain), 'warga' => 'Pak D'])
            ->assertSessionHasNoErrors();
        $this->assertSame('CC Kementrans', WhatsAppSettings::accountName());

        // Percakapan lain dengan warga baru: dua nama, satu akun CC, langsung terkunci.
        $c2 = $this->catat('0813-1111-2222');
        $baru = "[22/12/26 08.00.00] Bu Rina: Bantuan bibit belum datang\n[22/12/26 08.05.00] CC Kementrans: Kami cek, Bu.";
        $p = $pratinjau($c2, $baru);
        $this->assertTrue($p['warga_terkunci']);
        $this->assertSame('Bu Rina', $p['warga_saran']);
        $this->assertSame('CC Kementrans', $p['akun_cc']);

        // Server menolak akun CC sebagai warga, walau petugas mengirimnya.
        $this->actingAs($this->admin)->post("/admin/chat/{$c2->id}/whatsapp/impor", ['berkas' => $this->upload($baru), 'warga' => 'CC Kementrans'])
            ->assertSessionHasErrors('warga');
        $this->assertSame(0, $c2->messages()->count());

        // Tiga nama: tidak dikunci, tapi akun CC tetap tidak bisa dipilih.
        $tiga = $baru."\n[22/12/26 08.06.00] Pak RT: Saya ketua RT-nya.";
        $p = $pratinjau($c2, $tiga);
        $this->assertFalse($p['warga_terkunci']);
        $this->assertSame('CC Kementrans', $p['akun_cc']);
        $this->actingAs($this->admin)->post("/admin/chat/{$c2->id}/whatsapp/impor", ['berkas' => $this->upload($tiga), 'warga' => 'CC Kementrans'])
            ->assertSessionHasErrors('warga');
    }

    public function test_tukar_warga_dan_petugas_di_impor_terakhir(): void
    {
        Queue::fake();
        $c = $this->catat();
        $lain = "[21/12/26 09.16.02] Pak D: Halo, jalan rusak\n[21/12/26 09.21.40] CC Kementrans: Baik, kami catat.";
        // Salah pilih: akun CC dipilih sebagai warga (impor pertama, sistem belum tahu).
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload($lain), 'warga' => 'CC Kementrans'])
            ->assertSessionHasNoErrors();
        $this->assertSame('Pak D', WhatsAppSettings::accountName());
        $this->assertSame('admin', $c->messages()->orderBy('created_at')->first()->sender_type);

        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/tukar", ['warga' => 'Pak D'])
            ->assertSessionHasNoErrors()->assertSessionHas('success');

        $msgs = $c->messages()->orderBy('created_at')->get();
        $this->assertSame('guest', $msgs[0]->sender_type);
        $this->assertSame('admin', $msgs[1]->sender_type);
        // Nama akun CC yang keliru dipelajari ikut dibetulkan.
        $this->assertSame('CC Kementrans', WhatsAppSettings::accountName());
        $this->assertSame('Pak D', $c->whatsappImports()->first()->citizen_name);
        Queue::assertPushed(SummarizeWhatsAppChat::class, 2);

        // Percakapan lain: akun CC yang sudah mapan tidak bisa dijadikan warga lewat tombol tukar.
        $c2 = $this->catat('0813-1111-2222');
        $baru = "[22/12/26 08.00.00] Bu Rina: Bantuan bibit belum datang\n[22/12/26 08.05.00] CC Kementrans: Kami cek, Bu.";
        $this->actingAs($this->admin)->post("/admin/chat/{$c2->id}/whatsapp/impor", ['berkas' => $this->upload($baru), 'warga' => 'Bu Rina'])
            ->assertSessionHasNoErrors();
        $this->assertFalse(app(WhatsAppPresenter::class)->conversation($c2->fresh())['impor_bisa_tukar']);
        $this->assertTrue(app(WhatsAppPresenter::class)->conversation($c->fresh())['impor_bisa_tukar']);
        $this->actingAs($this->admin)->post("/admin/chat/{$c2->id}/whatsapp/tukar", ['warga' => 'CC Kementrans'])
            ->assertSessionHasErrors('warga');
        $this->assertSame('CC Kementrans', WhatsAppSettings::accountName());

        // Nama yang tidak ada di impor terakhir ditolak.
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/tukar", ['warga' => 'Orang Lain'])
            ->assertSessionHasErrors('warga');
    }

    /** .zip ekspor "Sertakan media" berisi teks chat dan berkas-berkasnya. */
    private function zipUpload(string $chatName, string $text, array $files): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'wa').'.zip';
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE);
        $zip->addFromString($chatName, $text);
        foreach ($files as $name => $bytes) {
            $zip->addFromString($name, $bytes);
        }
        $zip->close();

        return new UploadedFile($path, 'Chat WhatsApp dengan Darto.zip', 'application/zip', null, true);
    }

    private static function jpeg(): string
    {
        $img = imagecreatetruecolor(40, 30);
        imagefill($img, 0, 0, imagecolorallocate($img, 200, 80, 40));
        ob_start();
        imagejpeg($img);
        imagedestroy($img);

        return (string) ob_get_clean();
    }

    public function test_impor_dengan_media_menyimpan_foto_dan_pdf(): void
    {
        Storage::fake('local');
        Queue::fake();
        $c = $this->catat();

        $android = "21/12/26 09.16 - Darto: Jalan di depan rumah rusak\n"
            ."21/12/26 09.17 - Darto: IMG-20261221-WA0001.jpg (file terlampir)\nIni fotonya pak\n"
            ."21/12/26 09.18 - Darto: Surat RT.pdf (file terlampir)\n"
            ."21/12/26 09.19 - Darto: VID-20261221-WA0002.mp4 (file terlampir)\n"
            .'21/12/26 09.20 - Contact Center: Baik Pak, kami terima.';
        $files = [
            'IMG-20261221-WA0001.jpg' => self::jpeg(),
            'Surat RT.pdf' => "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF",
            'VID-20261221-WA0002.mp4' => 'bukan-video',
        ];

        $p = $this->actingAs($this->admin)
            ->post("/admin/chat/{$c->id}/whatsapp/pratinjau", ['berkas' => $this->zipUpload('Chat WhatsApp dengan Darto.txt', $android, $files)])
            ->assertOk()->json();
        $this->assertSame(2, $p['lampiran']);
        $this->assertSame(1, $p['lampiran_lain']);
        $this->assertSame(0, $p['lampiran_hilang']);

        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", [
            'berkas' => $this->zipUpload('Chat WhatsApp dengan Darto.txt', $android, $files),
            'warga' => 'Darto',
        ])->assertSessionHasNoErrors()->assertSessionHas('success', fn ($m) => str_contains($m, '2 foto/dokumen disimpan'));

        $msgs = $c->messages()->orderBy('created_at')->get();
        $this->assertCount(5, $msgs);
        $foto = $msgs[1];
        $this->assertSame('Ini fotonya pak', $foto->body);
        $this->assertSame('image/jpeg', $foto->meta['lampiran']['mime']);
        Storage::disk('local')->assertExists($foto->meta['lampiran']['path']);
        $this->assertSame('application/pdf', $msgs[2]->meta['lampiran']['mime']);
        $this->assertStringContainsString('Hanya foto dan PDF', $msgs[3]->body);
        $this->assertArrayNotHasKey('lampiran', $msgs[3]->meta);

        // Petugas bisa membuka fotonya.
        $this->actingAs($this->admin)->get("/admin/chat/lampiran/{$foto->id}")->assertOk();
    }

    public function test_impor_ulang_dengan_media_melengkapi_pesan_lama(): void
    {
        Storage::fake('local');
        Queue::fake();
        $c = $this->catat();

        // Impor pertama "Tanpa media" (iPhone).
        $tanpa = "[21/12/26 09.16.02] Darto: Jalan rusak\n[21/12/26 09.17.10] Darto: \u{200E}gambar tidak disertakan";
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload($tanpa), 'warga' => 'Darto'])
            ->assertSessionHasNoErrors();
        $lama = $c->messages()->orderBy('created_at')->get()[1];
        $this->assertStringContainsString('Lampiran tidak ikut diekspor', $lama->body);

        // Ekspor ulang "Lampirkan Media": pesan yang sama, kini dengan fotonya.
        $dengan = "[21/12/26 09.16.02] Darto: Jalan rusak\n[21/12/26 09.17.10] Darto: \u{200E}<attached: 00000002-PHOTO-2026-12-21-09-17-10.jpg>";
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", [
            'berkas' => $this->zipUpload('_chat.txt', $dengan, ['00000002-PHOTO-2026-12-21-09-17-10.jpg' => self::jpeg()]),
            'warga' => 'Darto',
        ])->assertSessionHasNoErrors()->assertSessionHas('success', fn ($m) => str_contains($m, '1 pesan lama dilengkapi'));

        $this->assertSame(2, $c->messages()->count());
        $lama->refresh();
        $this->assertSame('image/jpeg', $lama->meta['lampiran']['mime']);
        $this->assertStringNotContainsString('tidak ikut diekspor', $lama->body);
    }

    public function test_berkas_palsu_di_zip_tidak_disimpan(): void
    {
        Storage::fake('local');
        Queue::fake();
        $c = $this->catat();

        $text = "21/12/26 09.17 - Darto: IMG-1.jpg (file terlampir)\n21/12/26 09.18 - Contact Center: Baik.";
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", [
            'berkas' => $this->zipUpload('Chat.txt', $text, ['IMG-1.jpg' => '<?php echo "bukan foto";']),
            'warga' => 'Darto',
        ])->assertSessionHasNoErrors();

        $msg = $c->messages()->orderBy('created_at')->first();
        $this->assertArrayNotHasKey('lampiran', $msg->meta);
        $this->assertStringContainsString('Lampiran tidak ikut diekspor', $msg->body);
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_impor_ditolak_untuk_percakapan_web_dan_tanpa_akses(): void
    {
        $web = ChatConversation::create(['guest_token' => str()->random(40), 'guest_name' => 'Web', 'last_message_at' => now()]);
        $this->actingAs($this->admin)->post("/admin/chat/{$web->id}/whatsapp/impor", ['berkas' => $this->upload(self::ANDROID), 'warga' => 'Darto'])
            ->assertNotFound();

        $c = $this->catat();
        $tamu = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => ['matriks' => 'lihat']]);
        $this->actingAs($tamu)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload(self::ANDROID), 'warga' => 'Darto'])
            ->assertForbidden();
    }

    public function test_pendaftaran_pelapor_link_sekali_pakai_lalu_kode_konfirmasi(): void
    {
        Setting::put('whatsapp_cc_number', '081100001111');
        $c = $this->catat();

        $link = $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/pendaftaran")->assertOk()->json();
        $this->assertStringContainsString('/data-pelapor/', $link['url']);
        $this->assertStringContainsString($c->kode, $link['pesan']);
        $path = parse_url($link['url'], PHP_URL_PATH);

        auth()->logout();
        $this->get($path)->assertOk()->assertInertia(fn ($p) => $p->component('public/pendaftaran')
            ->where('status', 'aktif')
            ->where('kode', $c->kode)
            ->where('nomor_tersamar', '0812-••••-7890'));

        $data = [
            'nama' => 'Darto Wibowo', 'nik' => '7301 0123 4567 8901', 'provinsi' => 'Sulawesi Tengah', 'kabupaten' => 'Poso',
            'hubungan' => 'eks_transmigran', 'kawasan' => 'UPT Tambarana', 'tahun_penempatan' => 1998, 'setuju' => '1',
            'tanggal_lahir' => '1970-03-12', 'jenis_kelamin' => 'L', 'pendidikan' => 'smp', 'pekerjaan' => 'Petani/pekebun',
        ];
        $this->post($path, ['hubungan' => 'eks_transmigran'] + array_diff_key($data, ['kawasan' => 1]))->assertSessionHasErrors('kawasan');

        $done = $this->post($path, $data)->assertOk();
        $done->assertInertia(fn ($p) => $p->where('status', 'dipakai')->has('konfirmasi.pesan')->where('konfirmasi.url', fn ($u) => str_starts_with($u, 'https://wa.me/6281100001111')));

        $c->refresh();
        $this->assertSame('7301012345678901', $c->reporter_profile['nik']);
        $this->assertSame('diisi_warga', $c->reporter_profile['nik_status']);
        $this->assertSame('Darto Wibowo', $c->guest_name);
        $this->assertNotNull($c->reg_used_at);
        // NIK tersimpan terenkripsi.
        $this->assertStringNotContainsString('7301012345678901', (string) \DB::table('chat_conversations')->where('id', $c->id)->value('reporter_profile'));

        // Link sekali pakai.
        $this->post($path, $data)->assertRedirect($path);

        // Petugas mencocokkan kode dari pesan warga.
        $code = $c->reg_confirm_code;
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/pendaftaran/verifikasi", ['kode' => 'ZZZZ'])->assertSessionHasErrors('kode');
        $this->assertNull($c->fresh()->wa_verified_at);
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/pendaftaran/verifikasi", ['kode' => "{$c->kode} · {$code}"])->assertSessionHasNoErrors();
        $this->assertNotNull($c->fresh()->wa_verified_at);
    }

    public function test_link_pendaftaran_kedaluwarsa_setelah_24_jam(): void
    {
        $c = $this->catat();
        $link = $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/pendaftaran")->json();
        $path = parse_url($link['url'], PHP_URL_PATH);

        Carbon::setTestNow(now()->addHours(25));
        auth()->logout();
        $this->get($path)->assertInertia(fn ($p) => $p->where('status', 'kedaluwarsa'));
        $this->get('/data-pelapor/'.str_repeat('a', 40))->assertInertia(fn ($p) => $p->where('status', 'tidak_dikenal'));
        Carbon::setTestNow();
    }

    public function test_tiket_whatsapp_wajib_impor_sebelum_selesai(): void
    {
        Queue::fake();
        $c = $this->catat();
        $ticket = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'source' => 'whatsapp']);
        $c->forceFill(['ticket_id' => $ticket->id])->save();
        $this->assertTrue(app(WhatsAppTicket::class)->needsImport($ticket));

        $this->actingAs($this->admin)
            ->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'selesai', 'catatan' => 'Sertifikat sudah terbit.'])
            ->assertSessionHasErrors('status');
        $this->assertSame(TicketStatus::Diproses, $ticket->fresh()->status);

        $this->travel(1)->minutes();
        $this->actingAs($this->admin)->post("/admin/chat/{$c->id}/whatsapp/impor", ['berkas' => $this->upload(self::ANDROID), 'warga' => 'Darto']);
        $this->assertFalse(app(WhatsAppTicket::class)->needsImport($ticket->fresh()));

        app(TicketService::class)->changeStatus($ticket->fresh(), TicketStatus::Selesai, $this->admin, 'Sertifikat sudah terbit.');
        $this->assertSame(TicketStatus::Selesai, $ticket->fresh()->status);

        // Tiket yang sudah ditutup tidak lagi ditandai "Perlu impor chat".
        $this->travel(1)->minutes();
        $this->assertFalse(app(WhatsAppTicket::class)->needsImport($ticket->fresh()));
    }

    public function test_kartu_whatsapp_di_detail_tiket(): void
    {
        $c = $this->catat();
        $ticket = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'source' => 'whatsapp', 'reporter_name' => 'Darto']);
        $c->forceFill(['ticket_id' => $ticket->id])->save();

        $this->actingAs($this->admin)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn ($p) => $p
                ->where('whatsapp.kode', $c->kode)
                ->where('whatsapp.nomor', '0812-3456-7890')
                ->where('whatsapp.buka_chat', fn ($u) => str_starts_with($u, 'https://wa.me/6281234567890'))
                ->where('whatsapp.pesan_serah', fn ($t) => str_contains($t, $c->kode) && str_contains($t, 'Rina'))
                ->where('whatsapp.perlu_impor', true));
    }
}
