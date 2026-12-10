<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\Category;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Dua petugas menekan tombol yang sama pada satu percakapan. Petugas kedua
 * memakai halaman yang belum dimuat ulang; tindakannya harus ditolak dengan
 * pesan yang jelas, bukan menggandakan tiket/rujukan atau menimpa diam-diam.
 */
class ChatDuaPetugasTest extends TestCase
{
    use RefreshDatabase;

    private User $andi;

    private User $budi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        config(['services.ai.enabled' => true]);
        $this->andi = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Andi Petugas']);
        $this->budi = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Budi Petugas']);
    }

    private function waiting(): ChatConversation
    {
        return ChatConversation::create([
            'guest_token' => fake()->uuid(),
            'guest_name' => 'Siti Aminah',
            'handled_by' => 'petugas',
            'handoff_at' => now(),
            'handoff_reason' => 'aduan',
            'last_message_at' => now(),
        ]);
    }

    /** @return array<string, mixed> */
    private function ticketForm(ChatConversation $conversation): array
    {
        return [
            'sumber_laporan' => 'live_chat',
            'nama' => 'Siti Aminah',
            'judul' => 'Jalan poros SP3 rusak berat',
            'uraian' => 'Jalan poros rusak berat sejak Juli.',
            'provinsi' => 'Kalimantan Utara',
            'category_id' => Category::query()->value('id'),
            'impact' => 'tinggi',
            'percakapan_id' => $conversation->id,
        ];
    }

    public function test_one_chat_never_becomes_two_tickets(): void
    {
        $conversation = $this->waiting();

        $this->actingAs($this->andi)->post('/admin/input-manual', $this->ticketForm($conversation))->assertSessionHas('success');
        $first = Ticket::query()->sole();

        $this->actingAs($this->budi)->post('/admin/input-manual', $this->ticketForm($conversation))
            ->assertRedirect("/admin/chat?conversation={$conversation->id}")
            ->assertSessionHas('error', "Percakapan ini sudah jadi tiket {$first->ticket_no}; tiket tidak diterbitkan dua kali.");

        $this->assertSame(1, Ticket::query()->count());
        $this->assertSame(1, ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'tiket_terbit')->count());
    }

    public function test_second_officer_cannot_silently_take_a_chat_already_taken(): void
    {
        $conversation = $this->waiting();

        // Keduanya melihat "belum ada petugas" lalu menekan Ambil.
        $this->actingAs($this->andi)->post("/admin/chat/{$conversation->id}/ambil", ['dari' => null])->assertSessionHas('success');
        $this->actingAs($this->budi)->post("/admin/chat/{$conversation->id}/ambil", ['dari' => null])
            ->assertSessionHas('error', 'Percakapan ini baru saja diambil Andi Petugas.');
        $this->assertSame($this->andi->id, $conversation->fresh()->assigned_to);

        // Mengambil alih dengan sadar (layar sudah menunjukkan Andi) tetap boleh.
        $this->actingAs($this->budi)->post("/admin/chat/{$conversation->id}/ambil", ['dari' => $this->andi->id])->assertSessionHas('success');
        $this->assertSame($this->budi->id, $conversation->fresh()->assigned_to);
    }

    public function test_replying_to_an_ai_chat_does_not_steal_it_from_whoever_took_it(): void
    {
        $conversation = $this->waiting();
        $conversation->forceFill(['handled_by' => 'ai', 'handoff_at' => null])->save();
        $stale = ChatConversation::query()->findOrFail($conversation->id);

        $chat = app(ChatService::class);

        $this->assertNull($chat->takeOverIf($conversation, $this->andi->id, null));
        // Budi memakai data lama yang masih menunjukkan "dijawab AI".
        $this->assertSame('Percakapan ini baru saja diambil Andi Petugas.', $chat->takeOverIf($stale, $this->budi->id, null));

        $this->actingAs($this->budi)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Baik, kami cek.'])->assertSessionHas('success');
        $this->assertSame($this->andi->id, $conversation->fresh()->assigned_to);
        $this->assertDatabaseHas('chat_messages', ['conversation_id' => $conversation->id, 'sender_id' => $this->budi->id]);
    }

    public function test_closing_twice_keeps_the_first_outcome_and_notifies_citizen_once(): void
    {
        $conversation = $this->waiting();

        $this->actingAs($this->andi)->post("/admin/chat/{$conversation->id}/tutup", ['hasil' => 'terjawab_petugas'])->assertSessionHas('success');
        $this->actingAs($this->budi)->post("/admin/chat/{$conversation->id}/tutup", ['hasil' => 'wbs'])
            ->assertSessionHas('error', 'Percakapan sudah ditutup oleh Andi Petugas.');

        $this->assertSame('terjawab_petugas', $conversation->fresh()->outcome);
        $system = ChatMessage::query()->where('conversation_id', $conversation->id)->where('sender_type', 'system')->get();
        // Satu pemberitahuan penutupan + satu kartu kepuasan, bukan dua-duanya ganda.
        $this->assertSame(['ditutup', 'nilai_layanan'], $system->map->kind()->all());
    }

    public function test_referring_a_closed_chat_creates_no_referral(): void
    {
        $conversation = $this->waiting();
        $portal = Portal::query()->publicActive()->firstOrFail();

        $this->actingAs($this->andi)->post("/admin/chat/{$conversation->id}/rujuk", ['portal' => $portal->code])->assertSessionHas('success');
        $this->actingAs($this->budi)->post("/admin/chat/{$conversation->id}/rujuk", ['portal' => $portal->code])
            ->assertSessionHas('error', 'Percakapan sudah ditutup oleh Andi Petugas.');

        $this->assertSame(1, Referral::query()->count());
    }
}
