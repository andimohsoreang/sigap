<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Events\LiveChanged;
use App\Models\Category;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Services\DispositionService;
use App\Services\TicketService;
use App\Support\Live;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Semua pengaduan chat masuk ke Pesan Masuk, diverifikasi petugas layanan
 * menjadi tiket (unit kerja atau dirujuk ke portal), lalu dikawal petugas unit
 * di chat yang sama sampai selesai.
 */
class AlurVerifikasiPercakapanTest extends TestCase
{
    use RefreshDatabase;

    private const JENIS = 'Sengketa, penyerobotan, atau batas lahan';

    private User $layanan;

    private User $petugasUnit;

    private Unit $unit;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        Carbon::setTestNow(Carbon::parse('2026-12-15 10:00', 'Asia/Jakarta'));
        $this->unit = Unit::create(['code' => 'ppp', 'name' => 'Direktorat Penataan Persebaran', 'short_name' => 'Dit. PPP', 'sort' => 1]);
        $this->layanan = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Rina Layanan', 'fitur' => [
            'pesan_masuk' => 'kelola', 'rujukan' => 'kelola', 'disposisi' => 'kelola', 'input_manual' => 'kelola', 'tiket' => 'kelola',
        ]]);
        $this->petugasUnit = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Dedi Unit', 'unit_id' => $this->unit->id, 'cakupan_tiket' => 'unit', 'fitur' => ['tiket' => 'kelola']]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function conversation(): ChatConversation
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();
        $this->postJson('/chat/pesan', ['body' => 'Lahan saya diserobot orang sejak Juli di SP2'])->assertCreated();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    private function verify(ChatConversation $conversation, array $extra = [], ?User $by = null): TestResponse
    {
        return $this->actingAs($by ?? $this->layanan)->post('/admin/input-manual', $extra + [
            'sumber_laporan' => 'live_chat',
            'percakapan_id' => $conversation->id,
            'nama' => 'Siti Aminah',
            'telepon' => '081234567890',
            'judul' => 'Lahan diserobot di SP2',
            'uraian' => 'Lahan usaha warga diserobot sejak Juli 2026.',
            'provinsi' => 'Papua',
            'category_id' => Category::query()->value('id'),
            'impact' => 'sedang',
        ]);
    }

    /** @return array{0: ChatConversation, 1: Ticket, 2: Referral} */
    private function referred(array $extra = []): array
    {
        $conversation = $this->conversation();
        $this->verify($conversation, $extra + ['portal' => 'trans-tuntas', 'jenis_rujukan' => self::JENIS])->assertSessionHas('success');

        return [$conversation->fresh(), Ticket::query()->latest('id')->firstOrFail(), Referral::query()->latest('id')->firstOrFail()];
    }

    /** Kembali sebagai tamu (sesi chat tetap sama). */
    private function asGuest(): self
    {
        $this->app['auth']->guard('web')->forgetUser();

        return $this;
    }

    public function test_unit_takes_over_chat_after_accepting_and_closing_the_ticket_closes_the_chat(): void
    {
        $conversation = $this->conversation();
        $this->verify($conversation, ['unit_id' => $this->unit->id, 'catatan_disposisi' => 'Cek ke lapangan'])
            ->assertRedirect("/admin/chat?conversation={$conversation->id}");

        $ticket = Ticket::query()->latest('id')->firstOrFail();
        $this->assertSame(TicketStatus::Verifikasi, $ticket->status);
        $this->assertSame($this->unit->id, $ticket->unit_id);
        $this->assertNull($conversation->fresh()->closed_at);

        // Belum menerima disposisi: boleh melihat tiket, belum boleh membalas chat.
        $this->actingAs($this->petugasUnit)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Halo'])->assertForbidden();

        app(DispositionService::class)->accept($ticket->fresh(), $this->petugasUnit);
        $this->assertSame($this->petugasUnit->id, $conversation->fresh()->assigned_to);

        $this->actingAs($this->petugasUnit)->get("/admin/tiket/{$ticket->ticket_no}")->assertInertia(fn (Assert $page) => $page
            ->where('chat.id', $conversation->id)
            ->where('chat.boleh_balas', true)
            ->where('chat.boleh_tutup', true));
        $this->actingAs($this->petugasUnit)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Kami cek ke lokasi besok.'])->assertSessionHas('success');
        // Petugas unit juga diberi tahu bila warga tidak membalas.
        $this->travelMinutes(15);
        $this->artisan('cc:warga-belum-membalas');
        $this->assertSame(1, $this->petugasUnit->notifications()->where('data->event', 'warga_belum_membalas')->count());
        // Tanpa akses Pesan Masuk, daftar percakapan warga lain tetap tertutup.
        $this->actingAs($this->petugasUnit)->get('/admin/chat')->assertForbidden();

        $this->actingAs($this->layanan)->get('/admin/chat?tab=tiket')->assertInertia(fn (Assert $page) => $page
            ->where('tab_counts.tiket', 1)->where('tab_counts.menunggu', 0)
            ->where('conversations.0.tiket', $ticket->ticket_no));

        $tickets = app(TicketService::class);
        $tickets->changeStatus($ticket->refresh(), TicketStatus::Diproses, $this->petugasUnit);
        $tickets->changeStatus($ticket->refresh(), TicketStatus::Selesai, $this->petugasUnit, 'Batas lahan sudah dipasang.');

        $conversation->refresh();
        $this->assertSame('tiket', $conversation->outcome);
        $this->assertNotNull($conversation->closed_at);
        $this->assertTrue($conversation->messages()->where('meta->kind', 'survei')->exists());
    }

    public function test_referral_issues_a_ticket_in_process_and_asks_the_citizen_for_data_first(): void
    {
        [$conversation, $ticket, $referral] = $this->referred();

        $this->assertSame(TicketStatus::Diproses, $ticket->status);
        $this->assertNotNull($ticket->responded_at);
        $this->assertSame([$ticket->id, self::JENIS, $this->layanan->id], [$referral->ticket_id, $referral->report_type, $referral->assigned_to]);
        $this->assertNull($conversation->closed_at);
        $this->assertNotNull($conversation->waiting_citizen_since);

        $messages = $this->asGuest()->getJson('/chat/pesan')->assertOk()->assertJsonPath('panel.rujukan.kode', $referral->code)->json('messages');
        $card = collect($messages)->firstWhere('jenis', 'rujukan');
        $this->assertSame('menunggu', $card['isian']['status']);
        $this->assertSame('Siti Aminah', $card['isian']['kolom'][0]['awal']);
        $this->assertNotEmpty($card['isian']['langkah']);

        $url = "/chat/rujukan/{$card['id']}/isian";
        $this->postJson($url, ['jawaban' => ['Siti Aminah']])->assertUnprocessable()->assertJsonValidationErrors('jawaban.1');

        $answers = ['Siti Aminah', '081234567890', 'Papua, Merauke', 'SP2 blok C', 'Diserobot sejak Juli, NIK 3201010101010001', '', ''];
        $this->postJson($url, ['jawaban' => $answers])->assertOk()
            ->assertJsonPath('kartu.isian.status', 'terisi')
            ->assertJsonPath('message.mine', true);
        $this->assertStringContainsString('SP2 blok C', $referral->fresh()->summary);
        $this->actingAs($this->layanan)->get("/admin/chat?tab=tiket&conversation={$conversation->id}")
            ->assertInertia(fn (Assert $page) => $page->where('active.tunggu_warga.portal', $referral->portal->name));
        $this->asGuest();
        // NIK yang tetap ditulis warga disimpan tersamar.
        $this->assertStringNotContainsString('3201010101010001', ChatMessage::query()->get()->toJson().$referral->fresh()->summary);
        $this->postJson($url, ['jawaban' => $answers])->assertUnprocessable();

        // Orang lain tidak bisa mengisi kartu ini.
        $this->flushSession();
        $this->postJson($url, ['jawaban' => $answers])->assertNotFound();
    }

    public function test_portal_code_is_recorded_on_the_ticket_which_stays_open_until_staff_finishes_it(): void
    {
        [$conversation, $ticket, $referral] = $this->referred();

        $this->asGuest()->postJson('/chat/pesan', ['body' => 'kodenya tt-2026-00777'])->assertCreated();

        $this->assertSame(Referral::STATUS_DONE, $referral->fresh()->status);
        $this->assertSame(TicketStatus::Diproses, $ticket->fresh()->status);
        $reply = $ticket->replies()->latest('id')->firstOrFail();
        $this->assertStringContainsString('TT-2026-00777', $reply->body);
        $this->assertFalse((bool) $reply->is_public);
        $this->assertSame($this->layanan->id, $reply->author_id);
        // Kepuasan ditanyakan lewat survei tiket nanti, bukan sekarang.
        $this->assertFalse($conversation->messages()->where('meta->kind', 'nilai_layanan')->exists());
        $this->assertNull($conversation->fresh()->closed_at);
    }

    public function test_report_type_is_required_and_disposition_needs_its_own_access(): void
    {
        $conversation = $this->conversation();
        $this->verify($conversation, ['portal' => 'trans-tuntas'])->assertSessionHasErrors('jenis_rujukan');
        $this->verify($conversation, ['portal' => 'tc-more'])->assertSessionHasErrors('portal');

        $tanpaDisposisi = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => ['pesan_masuk' => 'kelola', 'input_manual' => 'kelola']]);
        $this->verify($conversation, ['unit_id' => $this->unit->id], $tanpaDisposisi)->assertForbidden();
        $this->assertSame(0, Ticket::query()->count());

        $this->verify($conversation)->assertSessionHas('success');
        $this->verify($conversation)->assertSessionHas('error');
        $this->assertSame(1, Ticket::query()->count());
    }

    public function test_staff_is_alerted_once_after_the_configured_minutes_and_can_nudge(): void
    {
        $conversation = $this->conversation();
        $this->actingAs($this->layanan)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Di mana lokasinya?']);
        $alerts = fn () => $this->layanan->notifications()->where('data->event', 'warga_belum_membalas')->count();

        $this->travelMinutes(14);
        $this->artisan('cc:warga-belum-membalas')->assertSuccessful();
        $this->assertSame(0, $alerts());

        $this->travelMinutes(1);
        $this->artisan('cc:warga-belum-membalas');
        $this->artisan('cc:warga-belum-membalas');
        $this->assertSame(1, $alerts());
        $this->actingAs($this->layanan)->get("/admin/chat?tab=semua&conversation={$conversation->id}")->assertInertia(fn (Assert $page) => $page
            ->where('active.tunggu_warga.lewat', true)->where('active.tunggu_warga.batas_menit', 15));

        // Diingatkan: pesan terkirim ke warga, hitungannya mulai lagi.
        $this->actingAs($this->layanan)->post("/admin/chat/{$conversation->id}/ingatkan", ['pesan' => ''])->assertSessionHas('success');
        $this->assertSame(ChatService::NUDGE_TEXT, $conversation->messages()->reorder('id', 'desc')->value('body'));
        $this->travelMinutes(16);
        $this->artisan('cc:warga-belum-membalas');
        $this->assertSame(2, $alerts());

        // Warga membalas: tidak ada lagi yang ditunggu.
        $this->asGuest()->postJson('/chat/pesan', ['body' => 'Di SP2'])->assertCreated();
        $this->assertNull($conversation->fresh()->waiting_citizen_since);

        // Batasnya mengikuti Pengaturan.
        $super = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($super)->put('/admin/pengaturan', ['citizen_reminder_minutes' => 0])->assertSessionHasErrors('citizen_reminder_minutes');
        $this->actingAs($super)->put('/admin/pengaturan', ['citizen_reminder_minutes' => 60])->assertSessionHas('success');
        $this->assertSame(60, (int) Setting::get('citizen_reminder_minutes'));
        $this->actingAs($this->layanan)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Baik, SP2 blok mana?']);
        $this->travelMinutes(30);
        $this->artisan('cc:warga-belum-membalas');
        $this->assertSame(2, $alerts());
    }

    public function test_closing_unanswered_needs_a_note_and_finishes_ticket_and_referral(): void
    {
        [$conversation, $ticket, $referral] = $this->referred();
        $url = "/admin/chat/{$conversation->id}/tutup-tanpa-balasan";

        $this->actingAs($this->layanan)->post($url, ['catatan' => '  '])->assertSessionHasErrors('catatan');
        $this->actingAs($this->layanan)->post($url, ['catatan' => 'Sudah diingatkan 2 kali sejak kemarin.'])->assertSessionHas('success');

        $conversation->refresh();
        $this->assertSame('tidak_dibalas', $conversation->outcome);
        $this->assertSame('Sudah diingatkan 2 kali sejak kemarin.', $conversation->close_note);
        $this->assertSame(TicketStatus::Selesai, $ticket->fresh()->status);
        $this->assertStringContainsString('Sudah diingatkan 2 kali', $ticket->histories()->latest('id')->value('note'));
        $this->assertSame(Referral::STATUS_CLOSED, $referral->fresh()->status);
        $this->assertFalse($conversation->messages()->where('meta->kind', 'survei')->exists());
        $this->assertStringContainsString('Sudah diingatkan 2 kali', $conversation->messages()->where('meta->kind', 'ditutup')->reorder('id', 'desc')->value('body'));

        $this->actingAs($this->layanan)->post($url, ['catatan' => 'Dua kali menutup'])->assertSessionHas('error');
    }

    public function test_reopened_ticket_reopens_its_chat_and_citizen_message_returns_to_the_handler(): void
    {
        [$conversation, $ticket] = $this->referred();

        // Warga mengakhiri chat lalu menulis lagi: kembali ke petugas yang sama, bukan sesi AI baru.
        $this->asGuest()->postJson('/chat/akhiri')->assertOk();
        $this->postJson('/chat/pesan', ['body' => 'Maaf, saya masih butuh bantuan'])->assertCreated();
        $conversation->refresh();
        $this->assertNull($conversation->closed_at);
        $this->assertSame(['petugas', $this->layanan->id], [$conversation->handled_by, $conversation->assigned_to]);

        $tickets = app(TicketService::class);
        $tickets->changeStatus($ticket->refresh(), TicketStatus::Selesai, $this->layanan);
        $this->assertTrue($conversation->fresh()->isClosed());
        $tickets->changeStatus($ticket->refresh(), TicketStatus::Diproses, $this->layanan);
        $this->assertFalse($conversation->fresh()->isClosed());
    }

    public function test_changes_are_signalled_without_content_and_only_when_something_changed(): void
    {
        [$conversation, $ticket] = $this->referred();

        Event::fake([LiveChanged::class]);
        $this->actingAs($this->layanan)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Rahasia warga']);
        Event::assertDispatched(LiveChanged::class, function (LiveChanged $e) use ($conversation) {
            $this->assertSame(['topik' => $e->topics], $e->broadcastWith());

            return in_array('chat', $e->topics, true) && in_array(Live::channel('chat', $conversation->id), $e->public, true);
        });

        // Membuka halaman tidak boleh memicu siaran, agar tidak saling memuat ulang tanpa henti.
        $this->actingAs($this->layanan)->get("/admin/tiket/{$ticket->ticket_no}");
        Event::fake([LiveChanged::class]);
        $this->actingAs($this->layanan)->get("/admin/tiket/{$ticket->ticket_no}")->assertOk();
        $this->actingAs($this->layanan)->get("/admin/chat?conversation={$conversation->id}")->assertOk();
        $this->asGuest()->getJson('/chat/pesan?baca=1')->assertJsonPath('kanal_live', Live::channel('chat', $conversation->id));
        $this->getJson('/chat/pesan?baca=1');
        Event::assertNotDispatched(LiveChanged::class);
    }

    public function test_portal_form_refuses_asking_nik_in_chat(): void
    {
        $super = User::factory()->admin(UserRole::SuperAdmin)->create();
        $portal = Portal::query()->where('code', 'trans-tuntas')->firstOrFail();
        $payload = $portal->only(['code', 'name', 'url', 'audience', 'purpose']) + ['track_completion' => true, 'is_active' => true];

        $this->actingAs($super)->put("/admin/portal/{$portal->id}", $payload + ['report_types' => "Sengketa\n- NIK"])->assertSessionHasErrors('report_types');
        $this->actingAs($super)->put("/admin/portal/{$portal->id}", $payload + ['report_types' => "Sengketa\n- Nama\n- Bukti (opsional)"])->assertSessionHas('success');
        $this->assertSame([['nama' => 'Sengketa', 'kolom' => [['label' => 'Nama', 'wajib' => true], ['label' => 'Bukti', 'wajib' => false]]]], $portal->fresh()->reportTypeList());
    }

    private function travelMinutes(int $minutes): void
    {
        Carbon::setTestNow(now()->addMinutes($minutes));
    }
}
