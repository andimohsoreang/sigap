<?php

namespace Tests\Feature\Web;

use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Modules\ContactCenter\ReporterRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Fase 2 chat: lampiran foto/dokumen dan kartu konfirmasi data. */
class ChatAttachmentConfirmationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function startGuest(string $name = 'Siti Aminah'): ChatConversation
    {
        $this->postJson('/chat/mulai', ['nama' => $name, 'provinsi' => 'Papua'])->assertCreated();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    /** JPEG valid dengan segmen APP1 "Exif" berisi penanda rahasia. */
    private function jpegWithExif(string $marker): UploadedFile
    {
        $img = imagecreatetruecolor(40, 30);
        ob_start();
        imagejpeg($img);
        $jpeg = (string) ob_get_clean();
        $payload = "Exif\0\0".$marker;
        $app1 = "\xFF\xE1".pack('n', strlen($payload) + 2).$payload;
        $path = tempnam(sys_get_temp_dir(), 'exif').'.jpg';
        file_put_contents($path, substr($jpeg, 0, 2).$app1.substr($jpeg, 2));

        return new UploadedFile($path, 'foto_SKPT.jpg', 'image/jpeg', null, true);
    }

    public function test_guest_uploads_photo_metadata_is_stripped_and_only_owner_can_view(): void
    {
        $conversation = $this->startGuest();

        $res = $this->post('/chat/lampiran', ['lampiran' => $this->jpegWithExif('GPS-RAHASIA-123'), 'body' => 'Ini foto SKPT saya'], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('message.lampiran.gambar', true)
            ->assertJsonPath('message.lampiran.nama', 'foto_SKPT.jpg')
            ->assertJsonPath('message.body', 'Ini foto SKPT saya');

        $message = ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'lampiran')->firstOrFail();
        $path = $message->meta['lampiran']['path'];
        $this->assertStringStartsWith("chat/{$conversation->id}/", $path);
        Storage::disk('local')->assertExists($path);
        $this->assertStringNotContainsString('GPS-RAHASIA-123', Storage::disk('local')->get($path));
        $this->assertArrayNotHasKey('path', $res->json('message.lampiran'));

        $this->get($res->json('message.lampiran.url'))
            ->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg')
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        // Tamu lain (sesi baru) tidak bisa membuka lampiran ini.
        $this->flushSession();
        $this->startGuest('Orang Lain');
        $this->get('/chat/lampiran/'.$message->id)->assertNotFound();

        // Petugas bisa lewat rute admin; warga tidak.
        $this->actingAs(User::factory()->admin()->create())->get('/admin/chat/lampiran/'.$message->id)->assertOk();
        $this->actingAs(User::factory()->warga()->create())->get('/admin/chat/lampiran/'.$message->id)->assertRedirect();
    }

    public function test_pdf_is_downloaded_as_attachment(): void
    {
        $this->startGuest();
        $pdf = UploadedFile::fake()->createWithContent('surat.pdf', "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

        $url = $this->post('/chat/lampiran', ['lampiran' => $pdf], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('message.lampiran.gambar', false)
            ->json('message.lampiran.url');

        $this->assertStringContainsString('attachment;', $this->get($url)->assertOk()->headers->get('Content-Disposition'));
    }

    public function test_disguised_or_oversized_files_are_rejected(): void
    {
        $this->startGuest();

        $fake = UploadedFile::fake()->createWithContent('foto.jpg', '<html><script>alert(1)</script></html>');
        $this->post('/chat/lampiran', ['lampiran' => $fake], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('lampiran');

        $big = UploadedFile::fake()->create('besar.pdf', 6000, 'application/pdf');
        $this->post('/chat/lampiran', ['lampiran' => $big], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('lampiran');

        $this->assertSame(0, ChatMessage::query()->where('meta->kind', 'lampiran')->count());
    }

    public function test_attachment_requires_identity(): void
    {
        $this->post('/chat/lampiran', ['lampiran' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'identity_required');
    }

    public function test_ai_mode_tells_guest_that_attachments_need_staff(): void
    {
        config(['services.ai.enabled' => true]);
        $this->startGuest();

        $this->post('/chat/lampiran', ['lampiran' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('balasan.0.jenis', 'lampiran_ai');
    }

    /** Isi formulir lewat link dari kartu terakhir di chat. */
    private function formUrl(): string
    {
        $card = collect($this->getJson('/chat/pesan')->assertOk()->json('messages'))->last(fn ($m) => ($m['jenis'] ?? null) === 'data_pelapor');

        return (string) parse_url($card['formulir']['url'], PHP_URL_PATH);
    }

    /** @return array<string, mixed> */
    private function biodata(array $extra = []): array
    {
        return $extra + [
            'nama' => 'Ahmad Sujarwo', 'nik' => '7324 0101 0190 0012', 'telepon' => '0812 3456 7890',
            'provinsi' => 'Sulawesi Selatan', 'kabupaten' => 'Luwu Timur', 'kecamatan' => 'Mangkutana',
            'hubungan' => 'transmigran', 'kawasan' => 'UPT Mahalona SP2', 'setuju' => true,
            'tanggal_lahir' => '1990-01-01', 'jenis_kelamin' => 'L', 'pendidikan' => 'sma', 'pekerjaan' => 'Petani/pekebun',
        ];
    }

    public function test_reporter_form_rejects_invalid_phone_numbers(): void
    {
        $conversation = $this->startGuest();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();
        $url = $this->formUrl();

        foreach (['7123456789', '081234567890123456', '08123'] as $nomor) {
            $this->post($url, $this->biodata(['telepon' => $nomor]))->assertSessionHasErrors('telepon');
        }
        $this->assertNull(User::findByNik('7324010101900012'));

        $this->post($url, $this->biodata(['telepon' => '+62 812-3456-7890']))->assertOk()->assertSessionHasNoErrors();
        $this->assertNotNull(User::findByNik('7324010101900012'));
    }

    public function test_staff_sends_reporter_form_and_guest_fills_it(): void
    {
        $conversation = $this->startGuest();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/data-pelapor")->assertSessionHas('success');
        $this->assertSame($admin->id, $conversation->fresh()->assigned_to);
        auth()->logout();

        $state = $this->getJson('/chat/pesan')->assertOk()->assertJsonPath('panel.data_pelapor', 'menunggu');
        $card = collect($state->json('messages'))->last();
        $this->assertSame('menunggu', $card['formulir']['status']);

        $url = $this->formUrl();
        $this->get($url)->assertOk()->assertInertia(fn ($p) => $p->component('public/pendaftaran')
            ->where('kanal', 'web')->where('status', 'aktif')->where('awal.nama', 'Siti Aminah')->where('konfirmasi', null));

        $this->post($url, $this->biodata())->assertOk()->assertInertia(fn ($p) => $p->where('status', 'dipakai')->where('kanal', 'web')->where('akun', 'dibuat'));

        // Formulir diisi di perangkat chat yang sama: akun warga dibuat dan langsung masuk.
        $warga = User::findByNik('7324010101900012');
        $this->assertNotNull($warga);
        $this->assertAuthenticatedAs($warga);
        $this->assertSame($admin->id, $warga->registered_by);
        $this->assertSame(['1990-01-01', 'L', 'sma', 'Petani/pekebun'], [$warga->birth_date->toDateString(), $warga->gender, $warga->education, $warga->occupation]);
        $this->assertSame($warga->id, $conversation->fresh()->user_id);
        $this->assertTrue(ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'aktivasi')->exists());

        $conversation->refresh();
        $this->assertNotNull($conversation->data_verified_at);
        $this->assertSame('7324010101900012', $conversation->reporter_profile['nik']);
        $this->getJson('/chat/pesan')
            ->assertJsonPath('panel.data_pelapor', 'diisi')
            ->assertJsonFragment(['body' => 'Data pelapor sudah diisi. Terima kasih, petugas akan melanjutkan laporan Anda.']);
        $this->assertSame('diisi', ChatMessage::query()->where('meta->kind', 'data_pelapor')->firstOrFail()->meta['status']);

        // Petugas melihat NIK tersamar; link tidak ikut ke panel petugas.
        $this->actingAs($admin);
        $panel = app(ReporterRegistration::class)->summary($conversation);
        $this->assertSame('7324••••••••0012', $panel['data_pelapor']['nik']);
        $this->assertSame('0812 3456 7890', $panel['data_pelapor']['telepon']);
        $this->assertSame('Laki-laki', $panel['data_pelapor']['jenis_kelamin']);
        $this->assertSame('SMA/SMK/sederajat', $panel['data_pelapor']['pendidikan']);
        $this->assertStringNotContainsString('/data-pelapor/', json_encode(ReporterRegistration::card(ChatMessage::query()->where('meta->kind', 'data_pelapor')->firstOrFail(), withLink: false)));

        // Link sekali pakai.
        auth()->logout();
        $this->post($url, $this->biodata())->assertRedirect($url);
    }

    public function test_form_opened_on_another_device_does_not_create_an_account(): void
    {
        $conversation = $this->startGuest();
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();
        $url = $this->formUrl();

        $this->flushSession();
        $this->post($url, $this->biodata())->assertOk()->assertInertia(fn ($p) => $p->where('status', 'dipakai')->where('akun', null));

        $this->assertGuest();
        $this->assertNull(User::findByNik('7324010101900012'));
        $this->assertNull($conversation->fresh()->user_id);
    }

    public function test_existing_nik_is_asked_to_sign_in_instead_of_auto_login(): void
    {
        User::factory()->warga()->create(['nik' => '7324010101900012']);
        $conversation = $this->startGuest();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();

        $this->post($this->formUrl(), $this->biodata())->assertOk()->assertInertia(fn ($p) => $p->where('akun', 'sudah_ada'));
        $this->assertGuest();
        $this->assertNull($conversation->fresh()->user_id);
    }

    public function test_signed_in_citizen_gets_the_form_prefilled_without_nik(): void
    {
        $warga = User::factory()->warga()->create(['phone' => '081299990000', 'birth_date' => '1985-05-05', 'gender' => 'P', 'education' => 's1', 'occupation' => 'Guru/dosen']);
        $this->actingAs($warga)->postJson('/chat/pesan', ['body' => 'Halo, saya mau bertanya.'])->assertSuccessful();
        $conversation = ChatConversation::query()->where('user_id', $warga->id)->firstOrFail();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");

        $this->actingAs($warga)->get($this->formUrl())->assertInertia(fn ($p) => $p
            ->where('awal.telepon', '081299990000')
            ->where('awal.tanggal_lahir', '1985-05-05')
            ->where('awal.jenis_kelamin', 'P')
            ->where('awal.pendidikan', 's1')
            ->where('awal.pekerjaan', 'Guru/dosen')
            ->missing('awal.nik'));
    }

    public function test_reporter_form_requires_the_new_profile_fields(): void
    {
        $conversation = $this->startGuest();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();

        $this->post($this->formUrl(), array_diff_key($this->biodata(), array_flip(['tanggal_lahir', 'jenis_kelamin', 'pendidikan', 'pekerjaan'])))
            ->assertSessionHasErrors(['tanggal_lahir', 'jenis_kelamin', 'pendidikan', 'pekerjaan']);
        $this->post($this->formUrl(), $this->biodata(['tanggal_lahir' => now()->addDay()->toDateString(), 'pendidikan' => 'tk']))
            ->assertSessionHasErrors(['tanggal_lahir', 'pendidikan']);
    }

    public function test_new_form_replaces_the_old_one(): void
    {
        $conversation = $this->startGuest();
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();
        $old = $this->formUrl();

        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();

        $this->get($old)->assertInertia(fn ($p) => $p->where('status', 'tidak_dikenal'));
        $statuses = ChatMessage::query()->where('meta->kind', 'data_pelapor')->orderBy('id')->get()->map(fn ($m) => $m->meta['status'])->all();
        $this->assertSame(['diganti', 'menunggu'], $statuses);
    }

    public function test_reporter_form_rejects_invalid_nik_and_phone(): void
    {
        $conversation = $this->startGuest();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();

        $this->post($this->formUrl(), $this->biodata(['nik' => '1234', 'telepon' => 'abc']))
            ->assertSessionHasErrors(['nik', 'telepon']);
        $this->assertNull($conversation->fresh()->data_verified_at);
    }

    public function test_other_guest_does_not_get_the_form_link(): void
    {
        $conversation = $this->startGuest();
        $this->actingAs(User::factory()->admin()->create())->post("/admin/chat/{$conversation->id}/data-pelapor");
        auth()->logout();

        $this->flushSession();
        $this->startGuest('Penyusup');
        $this->assertStringNotContainsString('/data-pelapor/', $this->getJson('/chat/pesan')->getContent());
    }

    public function test_whatsapp_conversation_uses_registration_link_instead(): void
    {
        $admin = User::factory()->admin()->create();
        $conversation = ChatConversation::create(['channel' => 'whatsapp', 'wa_number' => '6281234567890', 'guest_name' => 'Bu Rina', 'handled_by' => ChatConversation::HANDLED_STAFF, 'assigned_to' => $admin->id]);

        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/data-pelapor")->assertStatus(422);
    }

    public function test_pruning_guest_conversation_deletes_its_files(): void
    {
        $conversation = $this->startGuest();
        $this->post('/chat/lampiran', ['lampiran' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])->assertCreated();
        $this->assertNotEmpty(Storage::disk('local')->files('chat/'.$conversation->id));

        $conversation->forceFill(['last_message_at' => now()->subDays(200)])->saveQuietly();
        $this->artisan('model:prune', ['--model' => [ChatConversation::class]])->assertSuccessful();

        $this->assertEmpty(Storage::disk('local')->files('chat/'.$conversation->id));
    }
}
