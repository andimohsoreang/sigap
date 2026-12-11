<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Survey;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\Assistant\TicketLookup;
use App\Modules\ContactCenter\ChatService;
use App\Services\TicketService;
use App\Support\ChatSatisfaction;
use App\Support\SurveyQuestionnaire;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Survei kepuasan sesuai Permenpan RB 14/2017: 9 unsur SKM, IKM diumumkan,
 * ajakan survei di chat, dan kepuasan singkat untuk chat tanpa tiket.
 */
class SurveiKepuasanSkmTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
    }

    private function guestChat(): ChatConversation
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();
        $this->postJson('/chat/pesan', ['body' => 'Halo, mau tanya jadwal'])->assertCreated();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    private function card(ChatConversation $conversation): ?ChatMessage
    {
        return ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', ChatSatisfaction::KIND)->latest('id')->first();
    }

    public function test_questionnaire_uses_the_nine_official_skm_elements(): void
    {
        $this->assertSame(
            ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8', 'U9'],
            array_column(SurveyQuestionnaire::ASPECTS, 'kode'),
        );
        $this->assertSame(['Sangat mahal', 'Cukup mahal', 'Murah', 'Gratis'], SurveyQuestionnaire::ASPECTS['biaya']['pilihan']);
        foreach (SurveyQuestionnaire::ASPECTS as $q) {
            $this->assertCount(4, $q['pilihan']);
        }
    }

    public function test_old_questionnaire_is_shown_but_not_counted_in_ikm(): void
    {
        $lama = Ticket::factory()->create(['status' => TicketStatus::Selesai]);
        $baru = Ticket::factory()->create(['status' => TicketStatus::Selesai]);
        $legacy = Survey::create(['ticket_id' => $lama->id, 'version' => 2, 'answers' => ['kemudahan' => 1, 'kerahasiaan' => 1], 'overall' => 1, 'resolved' => 'penuh', 'reuse' => 1, 'skm_index' => 25]);
        Survey::create(['ticket_id' => $baru->id, 'version' => 3, 'answers' => array_fill_keys(array_keys(SurveyQuestionnaire::ASPECTS), 4), 'overall' => 4, 'resolved' => 'penuh', 'reuse' => 4, 'skm_index' => 100]);

        $described = SurveyQuestionnaire::describe($legacy);
        $this->assertFalse($described['resmi']);
        $this->assertSame('Kemudahan menyampaikan', $described['aspek'][0]['aspek']);
        $this->assertSame('Tidak mudah', $described['aspek'][0]['jawaban']);

        // Halaman Data dihapus; IKM diumumkan di Beranda dan dirinci di dashboard admin.
        $this->get('/tentang')->assertRedirect('/');
        $this->get('/')->assertInertia(fn (Assert $page) => $page
            ->where('ikm.tahun.0.indeks', 100)
            ->where('ikm.tahun.0.responden', 1)
            ->where('ikm.tahun.0.mutu.huruf', 'A'));
        $this->actingAs(User::factory()->admin(UserRole::SuperAdmin)->create())->get('/admin/matriks?periode=semua')
            ->assertInertia(fn (Assert $page) => $page
                ->where('rekap.ikm_tahunan.tahun.0.indeks', 100)
                ->where('rekap.ikm_tahunan.tahun.0.responden', 1)
                ->where('rekap.ikm_tahunan.tahun.0.mutu.huruf', 'A')
                ->where('rekap.ikm_tahunan.unsur.3', ['kode' => 'U4', 'aspek' => 'Biaya/tarif', 'rata' => 4])
                ->where('rekap.survei.responden', 1)
                ->where('rekap.survei.lama', 1));
    }

    public function test_closing_a_chat_without_ticket_asks_satisfaction_once(): void
    {
        $conversation = $this->guestChat();
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/ambil", ['dari' => $conversation->assigned_to]);
        $this->actingAs($admin)->post("/admin/chat/{$conversation->id}/tutup", ['hasil' => 'terjawab_petugas'])->assertSessionHas('success');

        $card = $this->card($conversation);
        $this->assertNotNull($card);
        $this->assertSame(ChatSatisfaction::QUESTION, $card->body);

        // Warga menjawab "Puas" (3) dari utas chatnya sendiri.
        auth()->logout();
        $this->postJson("/chat/kepuasan/{$card->id}", ['nilai' => 3])->assertOk()->assertJsonPath('message.kepuasan.nilai', 3);
        $this->postJson("/chat/kepuasan/{$card->id}", ['nilai' => 1])->assertStatus(422);

        $this->assertSame(3, $conversation->fresh()->csat);
        $this->assertSame(['responden' => 1, 'puas' => 1, 'persen' => 100.0, 'rata' => 3.0], ChatSatisfaction::summary());

        // Petugas melihat jawaban warga di utas.
        $this->actingAs($admin)->get("/admin/chat?conversation={$conversation->id}")
            ->assertInertia(fn (Assert $page) => $page->where('active.messages', fn ($messages) => collect($messages)
                ->contains(fn ($m) => ($m['kepuasan']['label'] ?? null) === 'Puas')));
    }

    public function test_other_visitors_cannot_answer_someone_elses_card(): void
    {
        $conversation = $this->guestChat();
        $card = app(ChatService::class)->askSatisfaction($conversation);

        $this->flushSession();
        $this->withCookies([])->postJson('/chat/mulai', ['nama' => 'Orang Lain', 'provinsi' => 'Papua'])->assertCreated();
        $this->postJson("/chat/kepuasan/{$card->id}", ['nilai' => 4])->assertNotFound();
    }

    public function test_unanswered_card_is_not_repeated(): void
    {
        $conversation = $this->guestChat();
        $chat = app(ChatService::class);

        $this->assertNotNull($chat->askSatisfaction($conversation));
        $this->assertNull($chat->askSatisfaction($conversation));
    }

    public function test_citizen_ending_chat_gets_the_card_in_the_reply(): void
    {
        $this->guestChat();

        $this->postJson('/chat/akhiri')->assertOk()
            ->assertJsonPath('balasan.0.jenis', 'diakhiri')
            ->assertJsonPath('balasan.1.jenis', ChatSatisfaction::KIND)
            ->assertJsonCount(4, 'balasan.1.kepuasan.pilihan');
    }

    public function test_finished_ticket_from_chat_invites_survey_in_chat(): void
    {
        $conversation = $this->guestChat();
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $ticket = app(TicketService::class)->create([
            'title' => 'Sertifikat belum terbit',
            'description' => 'Sertifikat lahan belum terbit sejak 2019.',
            'impact' => 'sedang',
            'province' => 'Kalimantan Tengah',
            'reporter_name' => 'Siti Aminah',
        ]);
        $conversation->forceFill(['ticket_id' => $ticket->id])->save();
        app(ChatService::class)->close($conversation, 'tiket', $admin->id, $ticket);
        // Sesi bertiket tidak mendapat kartu kepuasan singkat.
        $this->assertNull($this->card($conversation));

        app(TicketService::class)->changeStatus($ticket, TicketStatus::Diproses, $admin);
        app(TicketService::class)->changeStatus($ticket->refresh(), TicketStatus::Selesai, $admin);

        $invite = ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'survei')->sole();
        $this->assertSame($ticket->refresh()->surveyUrl(), $invite->meta['tiket']['url']);
        $this->assertStringContainsString($ticket->ticket_no, $invite->body);

        // Status tiket di chat juga menawarkan survei selama belum diisi.
        $reply = app(TicketLookup::class)->reply($conversation, $ticket->ticket_no, null);
        $this->assertSame($ticket->surveyUrl(), $reply->meta['tiket']['survei']);
    }

    public function test_referral_closure_waits_for_success_before_asking_satisfaction(): void
    {
        $conversation = $this->guestChat();
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $chat = app(ChatService::class);

        $chat->close($conversation, 'rujuk_portal', $admin->id);
        $this->assertNull($this->card($conversation));

        // Modul rujukan memanggil ini saat rujukan dinyatakan berhasil.
        $this->assertNotNull($chat->askSatisfaction($conversation));
    }

    public function test_reopened_chat_keeps_its_ticket_so_the_survey_invite_still_arrives(): void
    {
        $conversation = $this->guestChat();
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $ticket = app(TicketService::class)->create([
            'title' => 'Sertifikat belum terbit',
            'description' => 'Sertifikat lahan belum terbit sejak 2019.',
            'impact' => 'sedang',
            'province' => 'Kalimantan Tengah',
            'reporter_name' => 'Siti Aminah',
        ]);
        app(ChatService::class)->close($conversation, 'tiket', $admin->id, $ticket);

        // Warga menulis lagi setelah tiket terbit: percakapan dibuka, tiket tetap terkait.
        $this->postJson('/chat/pesan', ['body' => 'Terima kasih, Kak.'])->assertCreated();
        $this->assertNull($conversation->fresh()->closed_at);
        $this->assertSame($ticket->id, $conversation->fresh()->ticket_id);
        $this->getJson('/chat/pesan')->assertJsonPath('panel.tiket.nomor', $ticket->ticket_no);

        // Sesi baru tanpa tiket baru tetap ditanya kepuasan singkat saat diakhiri.
        $this->postJson('/chat/akhiri')->assertOk()->assertJsonPath('balasan.1.jenis', ChatSatisfaction::KIND);
        $this->assertNotSame('tiket', $conversation->fresh()->outcome);

        app(TicketService::class)->changeStatus($ticket, TicketStatus::Diproses, $admin);
        app(TicketService::class)->changeStatus($ticket->refresh(), TicketStatus::Selesai, $admin);

        $this->assertTrue(ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'survei')->exists());
    }
}
