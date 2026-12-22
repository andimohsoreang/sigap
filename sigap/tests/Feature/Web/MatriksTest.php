<?php

namespace Tests\Feature\Web;

use App\Enums\TicketImpact;
use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\Category;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\Region;
use App\Models\Survey;
use App\Models\Ticket;
use App\Models\User;
use App\Support\SurveyQuestionnaire;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Matriks Rekapitulasi (panel admin): alur penanganan, KPI, matriks per
 * sumbu, kartu dampak/kanal/kawasan, dan daftar "Perlu tindakan".
 */
class MatriksTest extends TestCase
{
    use RefreshDatabase;

    private Category $infra;

    private Category $lahan;

    private Region $merauke;

    private Region $bulungan;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-15 10:00:00');
        $this->seed([MasterSeeder::class, PortalSeeder::class]);

        $this->infra = Category::query()->where('slug', 'infrastruktur-dasar')->firstOrFail();
        $this->lahan = Category::query()->where('slug', 'tata-kelola-lahan')->firstOrFail();
        $this->merauke = Region::query()->where('code', 'KWS-001')->firstOrFail();
        $this->bulungan = Region::query()->where('code', 'KWS-002')->firstOrFail();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function superAdmin(): User
    {
        return User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    /** @param  array<string, mixed>  $attributes */
    private function ticket(array $attributes): Ticket
    {
        return Ticket::factory()->create($attributes + [
            'category_id' => $this->infra->id,
            'region_id' => $this->merauke->id,
            'created_at' => now()->subDays(3),
        ]);
    }

    /**
     * Enam tiket bulan berjalan (berbeda status/kategori/dampak/pintu masuk)
     * + satu tiket lewat tenggat dari bulan lalu.
     */
    private function seedTickets(User $petugas): void
    {
        // Formulir web — Menunggu, kritis, lewat tenggat 2 hari.
        $this->ticket(['ticket_no' => 'TKT-261012-AAAAAA', 'status' => TicketStatus::Baru, 'impact' => TicketImpact::Kritis, 'sla_due_at' => now()->subDays(2)]);
        // Input manual (call center) — Diproses, tinggi, lewat tenggat 5 jam, ditangani petugas.
        $this->ticket(['ticket_no' => 'TKT-261012-BBBBBB', 'status' => TicketStatus::Diproses, 'impact' => TicketImpact::Tinggi, 'source' => 'call_center', 'received_by' => 'Petugas', 'assignee_id' => $petugas->id, 'sla_due_at' => now()->subHours(5), 'responded_at' => now()->subDays(3)->addHours(4)]);
        // Input manual (live chat) — Selesai tepat waktu, sedang.
        $tepat = $this->ticket(['ticket_no' => 'TKT-261012-CCCCCC', 'category_id' => $this->lahan->id, 'region_id' => $this->bulungan->id, 'status' => TicketStatus::Selesai, 'impact' => TicketImpact::Sedang, 'source' => 'live_chat', 'sla_due_at' => now()->addDays(5), 'responded_at' => now()->subDays(3)->addHours(2), 'resolved_at' => now()->subDay()]);
        // Input manual (Instagram) — Selesai terlambat, rendah.
        $this->ticket(['ticket_no' => 'TKT-261012-DDDDDD', 'category_id' => $this->lahan->id, 'region_id' => $this->bulungan->id, 'status' => TicketStatus::Selesai, 'impact' => TicketImpact::Rendah, 'source' => 'instagram', 'sla_due_at' => now()->subDays(2), 'resolved_at' => now()->subDay()]);
        // Diterbitkan dari percakapan Pesan Masuk (tanpa kolom source) — Ditolak.
        $dariChat = $this->ticket(['ticket_no' => 'TKT-261012-EEEEEE', 'region_id' => $this->bulungan->id, 'status' => TicketStatus::Ditolak, 'impact' => TicketImpact::Sedang]);
        ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'x', 'ticket_id' => $dariChat->id, 'outcome' => 'tiket']);
        // Formulir web — Diverifikasi, belum lewat tenggat.
        $this->ticket(['ticket_no' => 'TKT-261012-FFFFFF', 'status' => TicketStatus::Verifikasi, 'impact' => TicketImpact::Tinggi, 'sla_due_at' => now()->addDays(3)]);

        // Bulan lalu, masih berjalan & lewat tenggat.
        $this->ticket(['ticket_no' => 'TKT-260920-GGGGGG', 'status' => TicketStatus::Baru, 'impact' => TicketImpact::Sedang, 'created_at' => now()->subMonth(), 'sla_due_at' => now()->subDays(10)]);

        Survey::create(['ticket_id' => $tepat->id, 'version' => SurveyQuestionnaire::VERSION, 'answers' => array_fill_keys(array_keys(SurveyQuestionnaire::ASPECTS), 3), 'overall' => 3, 'resolved' => 'penuh', 'reuse' => 3, 'skm_index' => 75]);
    }

    public function test_rekap_props_follow_status_category_impact_and_overdue(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        // Ditangani tanpa tiket: 1 percakapan dijawab TARA, 1 arahan PPID, 2 rujukan (1 berhasil).
        $chat = ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'Info', 'handled_by' => 'ai']);
        ChatMessage::create(['conversation_id' => $chat->id, 'sender_type' => 'ai', 'body' => 'Jawaban', 'meta' => ['kind' => 'jawaban']]);
        $ppid = ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'Kebijakan', 'handled_by' => 'ai']);
        ChatMessage::create(['conversation_id' => $ppid->id, 'sender_type' => 'ai', 'body' => 'PPID', 'meta' => ['kind' => 'tidak_tahu', 'kebijakan' => true]]);
        $portal = Portal::query()->firstOrFail();
        foreach ([Referral::STATUS_DONE, Referral::STATUS_REFERRED] as $i => $status) {
            Referral::create(['token' => Str::random(40), 'code' => 'RJK-'.$i, 'portal_id' => $portal->id, 'status' => $status]);
        }

        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=kategori')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/matriks')
                ->where('periode.value', '2026-10')
                ->where('periode.label', 'Oktober 2026')
                ->where('filters.sumbu', 'kategori')
                ->has('tickets.data', 6)
                ->where('rekap.total', 6)
                // Alur: pintu masuk & tahap.
                ->where('rekap.alur.pintu.0', ['key' => 'web', 'label' => 'Formulir web', 'total' => 2])
                ->where('rekap.alur.pintu.1.total', 2)
                ->where('rekap.alur.pintu.2', ['key' => 'chat', 'label' => 'Chat TARA → petugas', 'total' => 2])
                ->where('rekap.alur.tahap.baru', ['jumlah' => 1, 'ews' => 1])
                ->where('rekap.alur.tahap.verifikasi', ['jumlah' => 1, 'ews' => 0])
                ->where('rekap.alur.tahap.diproses', ['jumlah' => 1, 'ews' => 1])
                ->where('rekap.alur.tahap.selesai.jumlah', 2)
                ->where('rekap.alur.tahap.selesai.tepat_waktu', 1)
                ->where('rekap.alur.tahap.ditolak.jumlah', 1)
                ->where('rekap.alur.tanpa_tiket', ['dijawab_tara' => 1, 'rujukan' => 2, 'rujukan_berhasil' => 1, 'ppid' => 1])
                // KPI.
                ->where('rekap.kpi.berjalan', 3)
                ->where('rekap.kpi.ews', 2)
                ->where('rekap.kpi.ews_luar_periode', 1)
                ->where('rekap.kpi.sla_pct', 50)
                ->where('rekap.kpi.sla_tepat', 1)
                ->where('rekap.kpi.sla_selesai', 2)
                ->where('rekap.kpi.respons_jam', 3)
                ->where('rekap.kpi.penyelesaian_hari', 2)
                // Matriks per kategori (baris Infrastruktur Dasar).
                ->where('rekap.matriks.rows.0.label', 'Infrastruktur Dasar')
                ->where('rekap.matriks.rows.0.param', ['category_id' => (string) $this->infra->id])
                ->where('rekap.matriks.rows.0.counts', ['baru' => 1, 'verifikasi' => 1, 'diproses' => 1, 'ditunda' => 0, 'selesai' => 0, 'ditolak' => 1])
                ->where('rekap.matriks.rows.0.total', 4)
                ->where('rekap.matriks.rows.0.ews', 2)
                ->where('rekap.matriks.rows.0.sla_pct', null)
                ->where('rekap.matriks.rows.1.label', 'Tata Kelola Lahan')
                ->where('rekap.matriks.rows.1.counts.selesai', 2)
                ->where('rekap.matriks.rows.1.sla_pct', 50)
                ->has('rekap.matriks.rows', 4)
                ->where('rekap.matriks.total.total', 6)
                // Dampak × SLA.
                ->where('rekap.dampak.0.value', 'kritis')
                ->where('rekap.dampak.0.target', 'Respons 1×24 jam · selesai 3 hari kerja')
                ->where('rekap.dampak.0.tiket', 1)
                ->where('rekap.dampak.0.lewat', 1)
                ->where('rekap.dampak.2.value', 'sedang')
                ->where('rekap.dampak.2.target', 'Respons 5 hari · selesai 14 hari kerja')
                ->where('rekap.dampak.2.tepat', 1)
                ->where('rekap.dampak.2.selesai', 1)
                // Kanal & kawasan.
                ->where('rekap.kanal.0', ['key' => 'web', 'label' => 'Formulir web', 'total' => 2])
                // Wilayah = provinsi pengaduan (31-10-2026).
                ->where('rekap.kawasan', fn ($rows) => collect($rows)->firstWhere('label', 'Papua Selatan') === ['provinsi' => 'Papua Selatan', 'label' => 'Papua Selatan', 'total' => 3, 'ews' => 2])
                // Indeks SKM 25–100: 75 → mutu C; survei bintang lama tidak ikut dihitung.
                ->where('rekap.survei.indeks', 75)
                ->where('rekap.survei.mutu', ['huruf' => 'C', 'mutu' => 'Kurang baik'])
                ->where('rekap.survei.responden', 1)
                ->where('rekap.survei.lama', 0)
                ->where('rekap.survei.selesai', 2)
                ->where('rekap.survei.aspek.0', ['kode' => 'U1', 'aspek' => 'Persyaratan', 'rata' => 3])
                ->where('rekap.survei.chat', ['responden' => 0, 'puas' => 0, 'persen' => null, 'rata' => null])
                // Perlu tindakan: terlama lewat tenggat lebih dulu.
                ->where('rekap.perlu_tindakan.total', 2)
                ->has('rekap.perlu_tindakan.items', 2)
                ->where('rekap.perlu_tindakan.items.0.nomor', 'TKT-261012-AAAAAA')
                ->where('rekap.perlu_tindakan.items.0.lewat_menit', 2 * 24 * 60)
                ->where('rekap.perlu_tindakan.items.1.petugas', $admin->name)
            );
    }

    public function test_period_selection_and_all_time(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $this->actingAs($admin)
            ->get('/admin/matriks?periode=semua')
            ->assertInertia(fn (Assert $page) => $page
                ->where('periode.label', 'Semua waktu')
                ->where('rekap.total', 7)
                ->where('rekap.kpi.ews', 3)
                ->where('rekap.kpi.ews_luar_periode', 0)
                ->has('tickets.data', 7));

        $this->actingAs($admin)
            ->get('/admin/matriks?periode=2026-09')
            ->assertInertia(fn (Assert $page) => $page
                ->where('periode.label', 'September 2026')
                ->where('rekap.total', 1)
                ->where('tickets.data.0.nomor', 'TKT-260920-GGGGGG')
                ->where('options.months.0', ['value' => '2026-10', 'label' => 'Oktober 2026'])
                ->where('options.months.1', ['value' => '2026-09', 'label' => 'September 2026']));
    }

    public function test_matrix_axis_can_be_switched(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=kawasan')
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.sumbu', 'kawasan')
                ->where('rekap.matriks.sumbu', 'kawasan')
                // Sumbu "kawasan" berisi provinsi pengaduan (31-10-2026).
                ->has('rekap.matriks.rows', 2)
                ->where('rekap.matriks.rows', fn ($rows) => collect($rows)->mapWithKeys(fn ($r) => [$r['label'] => [$r['param'], $r['total']]])->all() === [
                    'Papua Selatan' => [['provinsi' => 'Papua Selatan'], 3],
                    'Kalimantan Utara' => [['provinsi' => 'Kalimantan Utara'], 3],
                ] || collect($rows)->mapWithKeys(fn ($r) => [$r['label'] => [$r['param'], $r['total']]])->all() === [
                    'Kalimantan Utara' => [['provinsi' => 'Kalimantan Utara'], 3],
                    'Papua Selatan' => [['provinsi' => 'Papua Selatan'], 3],
                ]));

        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=kanal')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.matriks.rows.0.key', 'web')
                ->where('rekap.matriks.rows.0.total', 2)
                ->where('rekap.matriks.rows.1.key', 'chat')
                ->where('rekap.matriks.rows.1.param', ['kanal' => 'chat'])
                ->where('rekap.matriks.rows.1.total', 2)
                ->where('rekap.matriks.rows.2.key', 'whatsapp')
                ->where('rekap.matriks.rows.2.total', 0)
                ->where('rekap.matriks.rows.3.key', 'medsos')
                ->where('rekap.matriks.rows.3.total', 1));

        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=petugas')
            ->assertInertia(fn (Assert $page) => $page
                ->has('rekap.matriks.rows', 2)
                ->where('rekap.matriks.rows.0.label', 'Belum ditugaskan')
                ->where('rekap.matriks.rows.0.total', 5)
                ->where('rekap.matriks.rows.1.label', $admin->name)
                ->where('rekap.matriks.rows.1.param', ['petugas' => (string) $admin->id]));

        // Tampilan awal dan sumbu tak dikenal: rekap per kanal layanan.
        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=hapus')
            ->assertInertia(fn (Assert $page) => $page->where('rekap.matriks.sumbu', 'kanal'));
        $this->actingAs($admin)
            ->get('/admin/matriks')
            ->assertInertia(fn (Assert $page) => $page->where('rekap.matriks.sumbu', 'kanal'));
    }

    public function test_reporters_are_counted_once_per_person(): void
    {
        $admin = $this->superAdmin();
        // Siti melapor dua kali lewat web (NIK sama); Budi sekali lewat call center (hanya telepon).
        $this->ticket(['reporter_nik' => '6401010101010001', 'reporter_email' => null]);
        $this->ticket(['reporter_nik' => '6401010101010001', 'reporter_email' => 'siti@contoh.id']);
        $this->ticket(['reporter_nik' => null, 'reporter_email' => null, 'reporter_phone' => '081234', 'source' => 'call_center']);

        $this->actingAs($admin)->get('/admin/matriks')->assertInertia(fn (Assert $page) => $page
            ->where('rekap.total', 3)
            ->where('rekap.pelapor', 2)
            ->where('rekap.matriks.rows.0.key', 'web')
            ->where('rekap.matriks.rows.0.total', 2)
            ->where('rekap.matriks.rows.0.pelapor', 1)
            ->where('rekap.matriks.total.pelapor', 2));
    }

    public function test_clicked_row_filters_the_whole_dashboard(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        // Klik kanal "Formulir web": semua rekap ikut tersaring, lalu lihat per kategori.
        $this->actingAs($admin)->get('/admin/matriks?kanal=web&sumbu=kategori')->assertInertia(fn (Assert $page) => $page
            ->where('rekap.total', 2)
            ->where('rekap.matriks.total.total', 2)
            ->where('rekap.kpi.berjalan', 2)
            ->where('chips', fn ($chips) => collect($chips)->contains('label', 'Kanal: Formulir web')));

        $this->actingAs($admin)->get('/admin/matriks?category_id='.$this->lahan->id)->assertInertia(fn (Assert $page) => $page
            ->where('rekap.total', 2)
            ->where('rekap.matriks.rows', fn ($rows) => collect($rows)->sum('total') === 2));

        $this->actingAs($admin)->get('/admin/matriks?petugas='.$admin->id)->assertInertia(fn (Assert $page) => $page
            ->where('rekap.total', 1));
    }

    public function test_empty_period_keeps_structure_with_zero_values(): void
    {
        $admin = $this->superAdmin();
        // Tiket bulan lalu tidak ikut periode berjalan.
        $this->ticket(['status' => TicketStatus::Selesai, 'created_at' => now()->subMonth(), 'resolved_at' => now()->subMonth()->addDay()]);
        ChatConversation::create(['guest_token' => Str::random(20), 'subject' => 'Info', 'handled_by' => 'ai']);

        $this->actingAs($admin)
            ->get('/admin/matriks')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.total', 0)
                ->has('tickets.data', 0)
                ->where('rekap.alur.tahap.baru', ['jumlah' => 0, 'ews' => 0])
                ->where('rekap.kpi.berjalan', 0)
                ->where('rekap.kpi.sla_pct', null)
                ->where('rekap.kpi.respons_jam', null)
                ->where('rekap.kpi.penyelesaian_hari', null)
                // Rekap per kanal: 7 kanal utama tetap tampil walau kosong.
                ->has('rekap.matriks.rows', 7)
                ->where('rekap.matriks.rows.0.total', 0)
                ->where('rekap.matriks.rows.0.pelapor', 0)
                ->where('rekap.matriks.rows.0.sla_pct', null)
                ->where('rekap.survei.indeks', null)
                ->has('rekap.perlu_tindakan.items', 0));
    }

    /** 31-10-2026: admin kawasan melihat rekap semua pengaduan publik; saringan provinsi tetap berlaku. */
    public function test_admin_kawasan_rekap_covers_all_public_tickets(): void
    {
        $this->seedTickets($this->superAdmin());
        $this->ticket(['ticket_no' => 'TKT-261012-IIIIII', 'status' => TicketStatus::Baru, 'is_internal' => true]);
        $admin = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => $this->merauke->id]);

        $this->actingAs($admin)
            ->get('/admin/matriks?sumbu=kawasan')
            ->assertInertia(fn (Assert $page) => $page
                ->missing('region_locked')
                ->where('rekap.total', 6)
                ->has('rekap.matriks.rows', 2)
                ->has('rekap.kawasan', 2));

        $this->actingAs($admin)
            ->get('/admin/matriks?provinsi=Kalimantan%20Utara')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.total', 3)
                ->has('tickets.data', 3));
    }

    public function test_ticket_list_accepts_matrix_drilldown_filters(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $this->actingAs($admin)
            ->get('/admin/tiket?category_id='.$this->infra->id.'&status=baru&periode=2026-10')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/tiket')
                ->has('tickets.data', 1)
                ->where('tickets.data.0.nomor', 'TKT-261012-AAAAAA')
                ->where('filters.category_id', (string) $this->infra->id)
                ->where('chips.0', ['key' => 'periode', 'label' => 'Periode: Oktober 2026'])
                ->where('chips.1', ['key' => 'category_id', 'label' => 'Kategori: Infrastruktur Dasar']));

        $this->actingAs($admin)
            ->get('/admin/tiket?kanal=chat')
            ->assertInertia(fn (Assert $page) => $page->has('tickets.data', 2));

        $this->actingAs($admin)
            ->get('/admin/tiket?ews=1')
            ->assertInertia(fn (Assert $page) => $page->has('tickets.data', 3));

        $this->actingAs($admin)
            ->get('/admin/tiket?petugas='.$admin->id)
            ->assertInertia(fn (Assert $page) => $page
                ->has('tickets.data', 1)
                ->where('tickets.data.0.nomor', 'TKT-261012-BBBBBB'));
    }

    public function test_rekap_has_province_category_and_trend_data(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $this->actingAs($admin)
            ->get('/admin/matriks')
            ->assertInertia(function (Assert $page) {
                $provinsi = collect($page->toArray()['props']['rekap']['provinsi'])->keyBy('provinsi');
                $this->assertSame(3, $provinsi['Papua Selatan']['total']);
                $this->assertSame(2, $provinsi['Papua Selatan']['ews']);
                // Lokasi bebas yang ditulis pelapor (tiket contoh ini tanpa lokasi).
                $this->assertSame([], $provinsi['Papua Selatan']['kawasan']);
                $this->assertSame(3, $provinsi['Kalimantan Utara']['total']);
                $this->assertSame(2, $provinsi['Kalimantan Utara']['counts']['selesai']);
                $this->assertEquals(50, $provinsi['Kalimantan Utara']['sla_pct']);

                $kategori = collect($page->toArray()['props']['rekap']['kategori'])->pluck('total', 'label')->all();
                $this->assertSame(['Infrastruktur Dasar' => 4, 'Tata Kelola Lahan' => 2], $kategori);

                $tren = $page->toArray()['props']['rekap']['tren'];
                $this->assertSame('hari', $tren['satuan']);
                $this->assertCount(15, $tren['titik']); // 1–15 Oktober (hari ini)
                $byDay = collect($tren['titik'])->keyBy('key');
                $this->assertSame(6, $byDay['2026-10-12']['masuk']);
                $this->assertSame(2, $byDay['2026-10-14']['selesai']);
                $this->assertSame(6, collect($tren['titik'])->sum('masuk'));
            });

        $this->actingAs($admin)
            ->get('/admin/matriks?periode=semua')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.tren.satuan', 'bulan')
                ->where('rekap.tren.titik.0.key', '2026-09')
                ->where('rekap.tren.titik.0.masuk', 1)
                ->where('rekap.tren.titik.1.masuk', 6));
    }

    public function test_province_filter_narrows_rekap_list_and_chip(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $this->actingAs($admin)
            ->get('/admin/matriks?provinsi=Kalimantan%20Utara')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.total', 3)
                ->has('tickets.data', 3)
                ->where('filters.provinsi', 'Kalimantan Utara')
                ->where('chips', fn ($chips) => collect($chips)->contains(fn ($c) => $c['key'] === 'provinsi' && $c['label'] === 'Provinsi: Kalimantan Utara'))
                ->where('rekap.kawasan', fn ($rows) => collect($rows)->pluck('label')->all() === ['Kalimantan Utara'])
                ->where('rekap.provinsi', fn ($rows) => collect($rows)->pluck('provinsi')->all() === ['Kalimantan Utara']));
    }

    public function test_public_map_shows_complaints_per_province_without_internal_tickets(): void
    {
        $this->seedTickets($this->superAdmin());
        $this->ticket(['ticket_no' => 'TKT-261012-HHHHHH', 'status' => TicketStatus::Baru, 'is_internal' => true]);

        $this->get('/peta')->assertInertia(function (Assert $page) {
            $provinsi = collect($page->toArray()['props']['provinsi'])->keyBy('provinsi');
            // Merauke: 3 bulan ini + 1 bulan lalu (semua waktu); tiket internal tidak dihitung.
            // Lokasi bebas pelapor tidak ditampilkan di halaman publik (bisa memuat data pribadi).
            $this->assertSame(['provinsi' => 'Papua Selatan', 'total' => 4, 'selesai' => 0, 'berjalan' => 4], $provinsi['Papua Selatan']);
            $this->assertSame(3, $provinsi['Kalimantan Utara']['total']);
            $this->assertSame(2, $provinsi['Kalimantan Utara']['selesai']);
            $this->assertArrayNotHasKey('Sulawesi Selatan', $provinsi->all());
        });
    }

    public function test_rekap_counts_reporters_by_gender_and_age_from_nik(): void
    {
        $admin = $this->superAdmin();
        // Laki-laki 35 th (dua tiket, satu orang), perempuan 25 th, NIK tak sah, tanpa NIK.
        $this->ticket(['reporter_nik' => '7501012304910003']);
        $this->ticket(['reporter_nik' => '7501012304910003']);
        $this->ticket(['reporter_nik' => '7501016304010003']);
        $this->ticket(['reporter_nik' => '7501019913900001']);
        $this->ticket(['reporter_nik' => null, 'reporter_email' => 'warga@contoh.id']);
        // Di luar periode: tidak dihitung.
        $this->ticket(['reporter_nik' => '7501016304010007', 'created_at' => now()->subMonths(2)]);

        $this->actingAs($admin)->get('/admin/matriks')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.demografi.total', 4)
                ->where('rekap.demografi.dari_nik', 2)
                ->where('rekap.demografi.jenis_kelamin.0', ['key' => 'L', 'label' => 'Laki-laki', 'total' => 1])
                ->where('rekap.demografi.jenis_kelamin.1', ['key' => 'P', 'label' => 'Perempuan', 'total' => 1])
                ->where('rekap.demografi.jenis_kelamin.2', ['key' => '-', 'label' => 'Tidak diketahui', 'total' => 2])
                ->where('rekap.demografi.usia.1.total', 1)
                ->where('rekap.demografi.usia.2.total', 1)
                ->where('rekap.demografi.usia.6.total', 2));

        $t = Ticket::query()->where('reporter_nik_hash', '!=', null)->first();
        $this->assertNotNull($t->reporter_gender);
    }

    public function test_gender_and_age_filters_narrow_rekap_and_ticket_list(): void
    {
        $admin = $this->superAdmin();
        $this->ticket(['reporter_nik' => '7501012304910003']); // L, 35
        $this->ticket(['reporter_nik' => '7501016304010003']); // P, 25
        $this->ticket(['reporter_nik' => '7501016512900003']); // P, 35
        $this->ticket(['reporter_nik' => null]);

        $this->actingAs($admin)->get('/admin/matriks?jk=P')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.total', 2)
                ->where('tickets.meta.total', 2)
                ->where('filters.jk', 'P')
                ->where('chips', fn ($chips) => collect($chips)->contains('label', 'Jenis kelamin: Perempuan')));

        $this->actingAs($admin)->get('/admin/matriks?jk=P&usia=u40')
            ->assertInertia(fn (Assert $page) => $page->where('rekap.total', 1)->where('tickets.meta.total', 1));

        $this->actingAs($admin)->get('/admin/matriks?usia=-')
            ->assertInertia(fn (Assert $page) => $page->where('rekap.total', 1));

        $this->actingAs($admin)->get('/admin/tiket?jk=L')
            ->assertInertia(fn (Assert $page) => $page->where('tickets.meta.total', 1));

        // Nilai tak dikenal diabaikan.
        $this->actingAs($admin)->get('/admin/matriks?jk=X&usia=abc')
            ->assertInertia(fn (Assert $page) => $page->where('rekap.total', 4)->where('filters.jk', ''));
    }

    public function test_reporter_data_csv_follows_period_and_filters(): void
    {
        $admin = $this->superAdmin();
        $this->ticket(['reporter_nik' => '7501012304910003']); // L, 35
        $this->ticket(['reporter_nik' => '7501016304010003']); // P, 25
        $this->ticket(['reporter_nik' => '7501016304010007', 'created_at' => now()->subMonths(2)]);

        $csv = $this->actingAs($admin)->get('/admin/matriks/data-pelapor.csv?jk=P')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8')
            ->streamedContent();

        $this->assertStringContainsString('Periode,"Oktober 2026"', $csv);
        $this->assertStringContainsString('Jenis kelamin: Perempuan', $csv);
        $this->assertStringContainsString('"Jenis kelamin",Perempuan,1,100%', $csv);
        $this->assertStringContainsString('"Kelompok usia",20–29,1,100%', $csv);
        $this->assertDatabaseHas('activity_logs', ['action' => 'matriks.demografi_diunduh']);

        // Bukan admin: tidak bisa mengunduh.
        $warga = User::factory()->create();
        $this->actingAs($warga)->get('/admin/matriks/data-pelapor.csv')->assertRedirect();
    }

    public function test_full_rekap_csv_contains_all_axes_and_follows_filters(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $csv = $this->actingAs($admin)->get('/admin/matriks/rekap.csv')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8')
            ->streamedContent();

        $this->assertStringContainsString('Periode,"Oktober 2026"', $csv);
        $this->assertStringContainsString('"Laporan masuk",6', $csv);
        foreach (['REKAP PER KANAL LAYANAN', 'REKAP PER KATEGORI', 'REKAP PER PROVINSI', 'REKAP PER PETUGAS', 'TINGKAT DAMPAK', 'DATA PELAPOR'] as $bagian) {
            $this->assertStringContainsString($bagian, $csv);
        }
        $this->assertStringContainsString('Pelapor,Laporan,Menunggu,Diverifikasi,Diproses,Ditunda,Selesai,Ditolak', $csv);
        $this->assertDatabaseHas('activity_logs', ['action' => 'matriks.diunduh']);

        // Saringan kategori ikut: hanya 2 tiket tata kelola lahan.
        $lahan = $this->actingAs($admin)->get('/admin/matriks/rekap.csv?category_id='.$this->lahan->id)->streamedContent();
        $this->assertStringContainsString('"Laporan masuk",2', $lahan);
        $this->assertStringContainsString('Kategori: ', $lahan);
    }

    public function test_full_rekap_xlsx_has_one_sheet_per_section_and_follows_filters(): void
    {
        $admin = $this->superAdmin();
        $this->seedTickets($admin);

        $res = $this->actingAs($admin)->get('/admin/matriks/rekap.xlsx')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        $this->assertStringContainsString('rekap-matriks-2026-10.xlsx', (string) $res->headers->get('content-disposition'));

        $book = $this->unzip($res->getContent());
        $this->assertStringContainsString('<sheet name="Ringkasan"', $book['xl/workbook.xml']);
        foreach (['Per kanal layanan', 'Per kategori', 'Per provinsi', 'Per petugas', 'Dampak', 'Data pelapor'] as $sheet) {
            $this->assertStringContainsString('name="'.$sheet.'"', $book['xl/workbook.xml']);
        }
        $this->assertCount(7, array_filter(array_keys($book), fn ($k) => str_starts_with($k, 'xl/worksheets/sheet')));
        $this->assertStringContainsString('<t xml:space="preserve">Laporan masuk</t></is></c><c r="B7" s="0"><v>6</v>', $book['xl/worksheets/sheet1.xml']);
        $this->assertStringContainsString('Oktober 2026', $book['xl/worksheets/sheet1.xml']);
        $this->assertStringContainsString('state="frozen"', $book['xl/worksheets/sheet2.xml']);
        $this->assertStringNotContainsString('NIK uji', implode('', $book));
        $this->assertDatabaseHas('activity_logs', ['action' => 'matriks.diunduh']);

        $lahan = $this->unzip($this->actingAs($admin)->get('/admin/matriks/rekap.xlsx?category_id='.$this->lahan->id)->getContent());
        $this->assertStringContainsString('<t xml:space="preserve">Laporan masuk</t></is></c><c r="B7" s="0"><v>2</v>', $lahan['xl/worksheets/sheet1.xml']);

        $warga = User::factory()->create();
        $this->actingAs($warga)->get('/admin/matriks/rekap.xlsx')->assertRedirect();
    }

    /** @return array<string, string> */
    private function unzip(string $bytes): array
    {
        $path = tempnam(sys_get_temp_dir(), 'xt');
        file_put_contents($path, $bytes);
        $zip = new \ZipArchive;
        $this->assertTrue($zip->open($path) === true, 'Berkas bukan zip/xlsx yang sah.');
        $out = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            $out[$name] = (string) $zip->getFromIndex($i);
            if (str_ends_with($name, '.xml') || str_ends_with($name, '.rels')) {
                $this->assertNotFalse(simplexml_load_string($out[$name]), "XML rusak: {$name}");
            }
        }
        $zip->close();
        @unlink($path);

        return $out;
    }
}
