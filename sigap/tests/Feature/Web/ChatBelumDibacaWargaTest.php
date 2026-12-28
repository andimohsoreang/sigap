<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Models\ChatConversation;
use App\Models\Survey;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Support\Live;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Ringkasan chat warga di halaman publik: lencana balasan petugas, toast,
 * tombol Kembali ke chat, dan pengingat survei tiket selesai.
 */
class ChatBelumDibacaWargaTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_without_conversation_gets_empty_summary(): void
    {
        $this->getJson('/chat/belum-dibaca')->assertOk()->assertExactJson([
            'ada_percakapan' => false,
            'belum_dibaca' => 0,
            'kanal_live' => null,
            'terakhir' => null,
            'survei_tertunda' => [],
        ]);
    }

    public function test_officer_reply_shows_count_and_snippet_without_marking_read(): void
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();
        $conversation = ChatConversation::query()->latest('id')->firstOrFail();
        // Lencana Chat TARA mendengar kanal percakapan ini agar balasan langsung tampil.
        $this->getJson('/chat/belum-dibaca')->assertJsonPath('kanal_live', Live::channel('chat', $conversation->id));
        $petugas = User::factory()->admin()->create(['name' => 'Rina Petugas']);
        app(ChatService::class)->send($conversation, 'Selamat siang, laporan Anda sedang kami periksa.', 'admin', $petugas->id);

        $this->getJson('/chat/belum-dibaca')->assertOk()
            ->assertJsonPath('ada_percakapan', true)
            ->assertJsonPath('belum_dibaca', 1)
            ->assertJsonPath('terakhir.dari', 'Rina Petugas')
            ->assertJsonPath('terakhir.cuplikan', 'Selamat siang, laporan Anda sedang kami periksa.');

        $this->assertSame(1, $conversation->fresh()->unread_user);
    }

    public function test_citizen_sees_only_own_finished_tickets_without_survey(): void
    {
        $warga = User::factory()->warga()->create();
        $belum = Ticket::factory()->create(['status' => TicketStatus::Selesai, 'reporter_id' => $warga->id, 'resolved_at' => now()]);
        $sudah = Ticket::factory()->create(['status' => TicketStatus::Selesai, 'reporter_id' => $warga->id, 'resolved_at' => now()]);
        Survey::create(['ticket_id' => $sudah->id, 'version' => 3, 'answers' => ['kemudahan' => 4], 'overall' => 4, 'resolved' => 'penuh', 'reuse' => 4, 'skm_index' => 100]);
        Ticket::factory()->create(['status' => TicketStatus::Diproses, 'reporter_id' => $warga->id]);
        Ticket::factory()->create(['status' => TicketStatus::Selesai, 'reporter_id' => User::factory()->warga()->create()->id]);

        $nomor = collect($this->actingAs($warga)->getJson('/chat/belum-dibaca')->assertOk()->json('survei_tertunda'))->pluck('nomor')->all();

        $this->assertSame([$belum->ticket_no], $nomor);
    }
}
