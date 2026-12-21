<?php

namespace Tests\Feature\Web;

use App\Events\ChatTyping;
use App\Models\ChatConversation;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

/** Tanda "warga sedang mengetik" untuk petugas. */
class ChatMengetikTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
    }

    public function test_tamu_yang_sudah_mulai_chat_menyiarkan_tanda_mengetik(): void
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();
        $id = ChatConversation::query()->value('id');
        Event::fake([ChatTyping::class]);

        $this->postJson('/chat/mengetik')->assertNoContent();

        Event::assertDispatched(ChatTyping::class, fn (ChatTyping $e) => $e->conversationId === $id);
    }

    public function test_tanpa_percakapan_tidak_menyiarkan_dan_tidak_membuat_percakapan(): void
    {
        Event::fake([ChatTyping::class]);

        $this->postJson('/chat/mengetik')->assertNoContent();

        Event::assertNotDispatched(ChatTyping::class);
        $this->assertDatabaseCount('chat_conversations', 0);
    }

    public function test_percakapan_tertutup_tidak_menyiarkan(): void
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();
        ChatConversation::query()->update(['closed_at' => now()]);
        Event::fake([ChatTyping::class]);

        $this->postJson('/chat/mengetik')->assertNoContent();

        Event::assertNotDispatched(ChatTyping::class);
    }

    public function test_isi_siaran_tanpa_teks_ke_kanal_petugas(): void
    {
        $event = new ChatTyping(7);

        $this->assertSame(['conversation_id' => 7], $event->broadcastWith());
        $this->assertSame(['private-admin.chat', 'private-chat.7'], array_map(fn (PrivateChannel $c) => $c->name, $event->broadcastOn()));
        $this->assertSame('chat.typing', $event->broadcastAs());
    }

    public function test_dibatasi_agar_tidak_membanjiri(): void
    {
        // Dibatasi per akun (tamu: per sesi) dan per IP.
        $this->actingAs(User::factory()->create());
        Event::fake([ChatTyping::class]);

        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/chat/mengetik')->assertNoContent();
        }
        $this->postJson('/chat/mengetik')->assertTooManyRequests();
    }
}
