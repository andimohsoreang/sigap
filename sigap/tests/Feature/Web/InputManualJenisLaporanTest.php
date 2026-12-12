<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Http\Requests\StoreInputManualRequest;
use App\Http\Requests\StorePengaduanInternalRequest;
use App\Models\Category;
use App\Models\Ticket;
use App\Models\User;
use App\Services\MatrixService;
use App\Support\TicketIntake;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Input Manual: pilihan "Jenis laporan" (docs/SPEC-WBS.md §8).
 */
class InputManualJenisLaporanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
    }

    private function superAdmin(): User
    {
        return User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    /** @param  array<string, string>  $fitur */
    private function adminWith(array $fitur): User
    {
        return User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $fitur]);
    }

    /** @param  array<string, mixed>  $extra */
    private function pengaduan(array $extra = []): array
    {
        return $extra + [
            'sumber_laporan' => 'tatap_muka',
            'nama' => 'Warga Datang',
            'judul' => 'Jalan poros rusak',
            'uraian' => 'Jalan poros rusak berat sejak bulan lalu',
            'provinsi' => 'Papua Selatan',
            'category_id' => Category::query()->value('id'),
            'impact' => 'sedang',
        ];
    }

    /** @param  array<string, mixed>  $extra */
    private function internal(array $extra = []): array
    {
        return $extra + [
            'jenis_laporan' => 'internal',
            'nip' => '199001012015011001',
            'nama' => 'Pegawai Lapor',
            'unit' => 'Lainnya',
            'kontak' => 'ext. 1234',
            'kategori' => 'Internet / Jaringan',
            'urgensi' => 'Tinggi',
            'lokasi' => 'Gedung A Lantai 2',
            'deskripsi' => 'Jaringan internet terputus sejak pagi',
        ];
    }

    /* ------------------------------ Props ------------------------------ */

    public function test_form_props_list_jenis_and_super_admin_cannot_record_wbs(): void
    {
        $this->actingAs($this->superAdmin())->get('/admin/input-manual')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/input-manual')
                ->where('jenis_opsi', [
                    ['value' => 'pengaduan', 'label' => 'Pengaduan masyarakat', 'boleh' => true],
                    ['value' => 'lapor', 'label' => 'Aduan dari SP4N-LAPOR', 'boleh' => true],
                    ['value' => 'internal', 'label' => 'Internal pegawai', 'boleh' => true],
                    ['value' => 'wbs', 'label' => 'Laporan WBS', 'boleh' => true],
                ])
                ->where('internal.categories', StorePengaduanInternalRequest::CATEGORIES)
                ->where('internal.units', StorePengaduanInternalRequest::units())
                // Super Admin tidak otomatis memegang fitur WBS.
                ->where('wbs.boleh_catat', false)
                ->where('wbs.url_publik', url('/wbs'))
                ->missing('own_region'));
    }

    public function test_form_props_flag_internal_as_not_allowed_without_tiket_internal_kelola(): void
    {
        foreach ([['input_manual' => 'kelola'], ['input_manual' => 'kelola', 'tiket_internal' => 'lihat']] as $fitur) {
            $this->actingAs($this->adminWith($fitur))->get('/admin/input-manual')
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->where('jenis_opsi.0.boleh', true)
                    ->where('jenis_opsi.1.boleh', true)
                    ->where('jenis_opsi.2', ['value' => 'internal', 'label' => 'Internal pegawai', 'boleh' => false])
                    ->where('jenis_opsi.3.boleh', true)
                    ->where('internal', null)
                    ->where('wbs.boleh_catat', false));
        }
    }

    public function test_form_props_allow_recording_wbs_only_with_wbs_kelola(): void
    {
        $this->actingAs($this->adminWith(['input_manual' => 'kelola', 'wbs' => 'lihat']))->get('/admin/input-manual')
            ->assertInertia(fn (Assert $page) => $page->where('wbs.boleh_catat', false));

        $this->actingAs($this->adminWith(['input_manual' => 'kelola', 'wbs' => 'kelola', 'tiket_internal' => 'kelola']))->get('/admin/input-manual')
            ->assertInertia(fn (Assert $page) => $page
                ->where('wbs.boleh_catat', true)
                ->where('jenis_opsi.2.boleh', true)
                ->has('internal.units'));
    }

    /* ---------------------------- Pengaduan ---------------------------- */

    public function test_default_jenis_is_pengaduan_and_behaves_as_before(): void
    {
        $admin = $this->superAdmin();

        // Tanpa jenis_laporan (klien lama) dan dengan jenis_laporan = pengaduan.
        foreach ([[], ['jenis_laporan' => 'pengaduan', 'judul' => 'Jalan poros rusak lagi']] as $extra) {
            $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan($extra + ['external_ref' => 'LP-TIDAK-DIPAKAI']))
                ->assertSessionHasNoErrors()
                ->assertRedirectContains('/admin/tiket/TKT-');
        }

        $this->assertSame(2, Ticket::count());
        $ticket = Ticket::query()->with('histories')->where('title', 'Jalan poros rusak')->firstOrFail();
        $this->assertSame('tatap_muka', $ticket->source);
        $this->assertFalse((bool) $ticket->is_internal);
        // Nomor tracking hanya disimpan untuk jenis "lapor".
        $this->assertNull($ticket->external_ref);
        $this->assertSame($admin->name, $ticket->received_by);
        $this->assertSame("Dicatat oleh {$admin->name} dari Datang langsung.", $ticket->histories->first()->note);
    }

    public function test_source_picker_does_not_accept_lapor_for_ordinary_pengaduan(): void
    {
        $this->assertNotContains('lapor', StoreInputManualRequest::sourceChoices());
        $this->assertSame('SP4N-LAPOR', StoreInputManualRequest::SOURCE_LABELS['lapor']);

        $this->actingAs($this->superAdmin())->post('/admin/input-manual', $this->pengaduan(['sumber_laporan' => 'lapor']))
            ->assertSessionHasErrors('sumber_laporan');

        $this->assertSame(0, Ticket::count());
    }

    /* ------------------------------ LAPOR ------------------------------ */

    public function test_lapor_forces_source_and_stores_tracking_number(): void
    {
        $admin = $this->superAdmin();

        // Sumber kiriman klien diabaikan; nomor tracking dirapikan.
        $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan([
            'jenis_laporan' => 'lapor',
            'sumber_laporan' => 'instagram',
            'external_ref' => '  LP-2026-000123  ',
        ]))->assertSessionHasNoErrors()->assertRedirectContains('/admin/tiket/TKT-');

        $ticket = Ticket::query()->with('histories')->sole();
        $this->assertSame('lapor', $ticket->source);
        $this->assertSame('LP-2026-000123', $ticket->external_ref);
        $this->assertFalse((bool) $ticket->is_internal);
        $this->assertSame($admin->name, $ticket->received_by);
        $this->assertSame("Dicatat oleh {$admin->name} dari SP4N-LAPOR, nomor tracking LP-2026-000123.", $ticket->histories->first()->note);

        // Tanpa sumber_laporan sama sekali juga diterima (pemilih sumber disembunyikan).
        $payload = $this->pengaduan(['jenis_laporan' => 'lapor', 'external_ref' => 'LP-2']);
        unset($payload['sumber_laporan']);
        $this->actingAs($admin)->post('/admin/input-manual', $payload)->assertSessionHasNoErrors();
        $this->assertSame(2, Ticket::where('source', 'lapor')->count());

        $this->actingAs($admin)->get('/admin/tiket/'.$ticket->ticket_no)
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('ticket.sumber_laporan', 'lapor')
                ->where('ticket.external_ref', 'LP-2026-000123'));
    }

    public function test_lapor_requires_tracking_number_of_at_most_60_characters(): void
    {
        $admin = $this->superAdmin();

        foreach ([null, '', '   ', str_repeat('9', 61)] as $ref) {
            $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan(['jenis_laporan' => 'lapor', 'external_ref' => $ref]))
                ->assertSessionHasErrors('external_ref');
        }

        $this->assertSame(0, Ticket::count());

        $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan(['jenis_laporan' => 'lapor', 'external_ref' => str_repeat('9', 60)]))
            ->assertSessionHasNoErrors();
        $this->assertSame(1, Ticket::count());
    }

    public function test_lapor_is_its_own_kanal_in_matriks_and_ticket_filter(): void
    {
        $admin = $this->superAdmin();
        $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan(['jenis_laporan' => 'lapor', 'external_ref' => 'LP-9']));
        $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan(['judul' => 'Aduan tatap muka']));
        // Sumber lama yang tidak dikenal tetap jatuh ke "Lainnya".
        Ticket::factory()->create(['source' => 'whatsapp', 'province' => 'Papua Selatan']);

        $this->assertSame('SP4N-LAPOR', TicketIntake::KANAL['lapor']);
        $this->assertSame(TicketIntake::PINTU_MANUAL, TicketIntake::KANAL_PINTU['lapor']);
        // Setiap kanal punya pintu masuk, dan kanal ini tidak ditampilkan saat kosong.
        $this->assertSame([], array_diff(array_keys(TicketIntake::KANAL), array_keys(TicketIntake::KANAL_PINTU)));
        $this->assertNotContains('lapor', TicketIntake::KANAL_UTAMA);

        $kanal = fn (string $key) => TicketIntake::applyKanal(Ticket::query(), $key)->pluck('source')->all();
        $this->assertSame(['lapor'], $kanal('lapor'));
        $this->assertSame(['tatap_muka'], $kanal('tatap_muka'));
        $this->assertSame(['whatsapp'], $kanal('lainnya'));

        $rekap = app(MatrixService::class)->build(Ticket::query()->public(), null, 'kanal');
        $this->assertContains(['key' => 'lapor', 'label' => 'SP4N-LAPOR', 'total' => 1], $rekap['kanal']);
        $pintu = collect($rekap['alur']['pintu'])->pluck('total', 'key');
        $this->assertSame(3, $pintu[TicketIntake::PINTU_MANUAL]);
        $row = collect($rekap['matriks']['rows'])->firstWhere('key', 'lapor');
        $this->assertSame('SP4N-LAPOR', $row['label']);
        $this->assertSame(['kanal' => 'lapor'], $row['param']);

        $this->actingAs($admin)->get('/admin/tiket?kanal=lapor')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tickets.meta.total', 1)
                ->where('tickets.data.0.judul', 'Jalan poros rusak'));
    }

    /* ----------------------------- Internal ---------------------------- */

    public function test_internal_creates_internal_ticket_like_the_employee_form(): void
    {
        Storage::fake('local');
        $admin = $this->superAdmin();

        $response = $this->actingAs($admin)->post('/admin/input-manual', $this->internal([
            'email' => 'Pegawai@Transmigrasi.go.id',
            'attachment' => UploadedFile::fake()->create('bukti.pdf', 10, 'application/pdf'),
            // Isian pengaduan publik yang ikut terkirim diabaikan.
            'sumber_laporan' => 'instagram',
            'provinsi' => 'Papua Selatan',
            'external_ref' => 'LP-1',
        ]))->assertSessionHasNoErrors();

        $ticket = Ticket::query()->with('histories')->sole();
        $response->assertRedirect('/admin/tiket/'.$ticket->ticket_no);

        $this->assertTrue((bool) $ticket->is_internal);
        $this->assertSame('Pengaduan internal (Tinggi) — Internet / Jaringan', $ticket->title);
        $this->assertSame('Jaringan internet terputus sejak pagi', $ticket->description);
        $this->assertSame('tinggi', $ticket->impact->value);
        $this->assertSame('Pegawai Lapor', $ticket->reporter_name);
        $this->assertSame('199001012015011001', $ticket->reporter_nip);
        $this->assertSame('Lainnya', $ticket->reporter_unit);
        $this->assertSame('ext. 1234', $ticket->reporter_phone);
        $this->assertSame('pegawai@transmigrasi.go.id', $ticket->reporter_email);
        $this->assertSame('Gedung A Lantai 2', $ticket->location);
        $this->assertNull($ticket->source);
        $this->assertNull($ticket->external_ref);
        $this->assertNull($ticket->province);
        $this->assertNull($ticket->category_id);
        $this->assertSame($admin->name, $ticket->received_by);
        $this->assertNotNull($ticket->attachment_path);
        $this->assertSame("Dicatat oleh {$admin->name} atas laporan pegawai.", $ticket->histories->first()->note);
        $this->assertSame($admin->id, $ticket->histories->first()->actor_id);

        // Bentuk data sama dengan formulir internal pegawai (selain jejak petugas).
        $this->post('/logout');
        $this->post('/pengaduan/internal', collect($this->internal())->except('jenis_laporan')->all())->assertRedirect();
        $publik = Ticket::query()->latest('id')->firstOrFail();
        $this->assertNotSame($ticket->id, $publik->id);
        foreach (['title', 'description', 'is_internal', 'reporter_name', 'reporter_nip', 'reporter_unit', 'reporter_phone', 'location', 'source', 'province', 'region_id', 'category_id'] as $kolom) {
            $this->assertEquals($publik->getAttribute($kolom), $ticket->getAttribute($kolom), $kolom);
        }
        $this->assertSame($publik->impact, $ticket->impact);

        // Masuk daftar Tiket Internal, tidak di Manajemen Tiket.
        $this->actingAs($admin)->get('/admin/tiket-internal')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tickets.meta.total', 2)
                ->where('tickets.data', fn ($rows) => collect($rows)->pluck('nomor')->contains($ticket->ticket_no)));
        $this->actingAs($admin)->get('/admin/tiket')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('tickets.meta.total', 0));
    }

    public function test_internal_validates_the_employee_form_fields(): void
    {
        $this->actingAs($this->superAdmin())->post('/admin/input-manual', ['jenis_laporan' => 'internal', 'nama' => 'Pegawai', 'unit' => 'Unit Karangan', 'kategori' => 'Bukan kategori', 'urgensi' => 'sedang'])
            ->assertSessionHasErrors(['nip', 'unit', 'kontak', 'kategori', 'lokasi', 'deskripsi'])
            // Isian pengaduan publik tidak ikut diwajibkan.
            ->assertSessionDoesntHaveErrors(['sumber_laporan', 'judul', 'uraian', 'category_id', 'impact', 'provinsi']);

        $this->assertSame(0, Ticket::count());
    }

    public function test_internal_is_forbidden_without_tiket_internal_kelola(): void
    {
        foreach ([['input_manual' => 'kelola'], ['input_manual' => 'kelola', 'tiket' => 'kelola', 'tiket_internal' => 'lihat']] as $fitur) {
            $this->actingAs($this->adminWith($fitur))->post('/admin/input-manual', $this->internal())->assertForbidden();
            $this->actingAs($this->adminWith($fitur), 'sanctum')->postJson('/api/v1/admin/input-manual', $this->internal())->assertForbidden();
        }

        $this->assertSame(0, Ticket::count());
    }

    public function test_internal_is_allowed_with_tiket_internal_kelola(): void
    {
        $admin = $this->adminWith(['input_manual' => 'kelola', 'tiket_internal' => 'kelola']);

        $this->actingAs($admin)->post('/admin/input-manual', $this->internal())->assertSessionHasNoErrors();

        $ticket = Ticket::query()->sole();
        $this->assertTrue((bool) $ticket->is_internal);
        $this->assertSame($admin->name, $ticket->received_by);
    }

    public function test_officer_who_cannot_open_the_new_ticket_returns_to_empty_form_with_its_number(): void
    {
        // Punya Input Manual saja: tiket publik yang baru dicatat tidak bisa dibukanya.
        $this->actingAs($this->adminWith(['input_manual' => 'kelola']))
            ->post('/admin/input-manual', $this->pengaduan(['jenis_laporan' => 'lapor', 'external_ref' => 'LP-3']))
            ->assertRedirect('/admin/input-manual')
            ->assertSessionHas('success', fn (string $pesan) => str_contains($pesan, Ticket::query()->sole()->ticket_no));
    }

    /* -------------------------------- WBS ------------------------------ */

    public function test_wbs_and_unknown_jenis_are_rejected(): void
    {
        $admin = $this->adminWith(['input_manual' => 'kelola', 'wbs' => 'kelola', 'tiket_internal' => 'kelola']);

        foreach (['wbs', 'lainnya', ['internal']] as $jenis) {
            $this->actingAs($admin)->post('/admin/input-manual', $this->pengaduan(['jenis_laporan' => $jenis]) + $this->internal())
                ->assertSessionHasErrors('jenis_laporan');
        }

        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/admin/input-manual', $this->pengaduan(['jenis_laporan' => 'wbs']))
            ->assertStatus(422)
            ->assertJsonValidationErrors('jenis_laporan');

        $this->assertSame(0, Ticket::count());
    }
}
