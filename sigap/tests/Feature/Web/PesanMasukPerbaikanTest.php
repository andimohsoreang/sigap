<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\AiCall;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\User;
use App\Modules\Ai\LlmClient;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Perbaikan Pesan Masuk (tur interaktif 05, Temuan). */
class PesanMasukPerbaikanTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        config(['services.ai.enabled' => true, 'services.ai.driver' => 'fake']);
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Andi Petugas']);
    }

    private function conversation(array $attributes = []): ChatConversation
    {
        return ChatConversation::create($attributes + [
            'guest_token' => fake()->uuid(),
            'guest_name' => 'Siti Aminah',
            'handled_by' => 'petugas',
            'handoff_at' => now(),
            'last_message_at' => now(),
        ]);
    }

    private function message(ChatConversation $conversation, string $sender, string $body): ChatMessage
    {
        return ChatMessage::create(['conversation_id' => $conversation->id, 'sender_type' => $sender, 'sender_id' => $sender === 'admin' ? $this->admin->id : null, 'body' => $body]);
    }

    public function test_reply_to_a_closed_conversation_is_refused_and_not_stored(): void
    {
        $conversation = $this->conversation(['outcome' => 'terjawab_petugas', 'closed_at' => now(), 'assigned_to' => $this->admin->id]);

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Masih ada yang bisa dibantu?'])
            ->assertSessionHas('error', 'Percakapan sudah ditutup.');

        $this->assertDatabaseMissing('chat_messages', ['conversation_id' => $conversation->id, 'sender_type' => 'admin']);
        $this->assertNotNull($conversation->fresh()->closed_at);
    }

    public function test_data_confirmation_card_is_refused_on_a_closed_conversation(): void
    {
        $conversation = $this->conversation(['outcome' => 'terjawab_petugas', 'closed_at' => now()]);

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/konfirmasi-data", ['nama' => 'Siti Aminah'])
            ->assertSessionHas('error');

        $this->assertSame(0, ChatMessage::query()->where('conversation_id', $conversation->id)->count());
    }

    public function test_closing_as_not_finished_tells_the_citizen_why(): void
    {
        $conversation = $this->conversation();

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/tutup", ['hasil' => 'tidak_selesai'])->assertSessionHas('success');

        $notice = ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'ditutup')->sole();
        $this->assertSame('system', $notice->sender_type);
        $this->assertStringContainsString('belum ada balasan dari Anda', $notice->body);
        $this->assertSame('tidak_selesai', $conversation->fresh()->outcome);
    }

    public function test_opening_the_inbox_selects_nothing_and_keeps_unread(): void
    {
        $conversation = $this->conversation(['unread_admin' => 2]);
        $this->message($conversation, 'guest', 'Halo, jalan kami rusak.');

        $this->actingAs($this->admin)->get('/admin/chat')->assertInertia(fn (Assert $page) => $page
            ->where('active', null)
            ->where('conversations.0.unread', 2));
        $this->assertSame(2, $conversation->fresh()->unread_admin);

        $this->actingAs($this->admin)->get('/admin/chat?tab=menunggu')->assertInertia(fn (Assert $page) => $page->where('tab', 'menunggu')->where('active', null));
        $this->assertSame(2, $conversation->fresh()->unread_admin);
    }

    public function test_waiting_tab_only_holds_conversations_whose_last_citizen_message_is_unanswered(): void
    {
        $waiting = $this->conversation();
        $this->message($waiting, 'guest', 'Halo, jalan kami rusak.');
        $answered = $this->conversation();
        $this->message($answered, 'guest', 'Bantuan bibit kapan cair?');
        $this->message($answered, 'admin', 'Sedang kami cek, Bu.');
        $handedOff = $this->conversation();
        $this->message($handedOff, 'ai', 'Saya teruskan ke petugas.');

        $this->actingAs($this->admin)->get('/admin/chat?tab=menunggu')->assertInertia(fn (Assert $page) => $page
            ->where('tab_counts.menunggu', 2)
            ->where('tab_counts.dibalas', 1)
            ->has('conversations', 2)
            ->where('conversations', fn ($rows) => collect($rows)->pluck('id')->sort()->values()->all() === [$waiting->id, $handedOff->id]));

        $this->actingAs($this->admin)->get('/admin/chat?tab=dibalas')->assertInertia(fn (Assert $page) => $page
            ->has('conversations', 1)
            ->where('conversations.0.id', $answered->id));

        // Warga menulis lagi setelah dibalas: kembali menunggu.
        $this->message($answered, 'guest', 'Terima kasih, saya tunggu.');
        $this->actingAs($this->admin)->get('/admin/chat?tab=menunggu')->assertInertia(fn (Assert $page) => $page
            ->where('tab_counts.menunggu', 3)
            ->where('tab_counts.dibalas', 0));
    }

    public function test_search_runs_on_the_server_across_names_messages_and_reference(): void
    {
        $old = $this->conversation(['guest_name' => 'Rahmat', 'last_message_at' => now()->subYear(), 'reference' => 'REF-250101-WXYZ']);
        $this->message($old, 'guest', 'Sertifikat lahan SP2 belum terbit');
        foreach (range(1, 101) as $i) {
            $this->conversation(['guest_name' => "Warga {$i}"]);
        }
        $citizen = User::factory()->warga()->create(['name' => 'Yohana Lumban']);
        $closed = $this->conversation(['guest_name' => null, 'user_id' => $citizen->id, 'closed_at' => now(), 'outcome' => 'terjawab_petugas']);

        // Percakapan lama di luar 100 baris teratas tetap ditemukan lewat isi pesan.
        $this->actingAs($this->admin)->get('/admin/chat?tab=semua&q=sertifikat%20LAHAN')->assertInertia(fn (Assert $page) => $page
            ->where('cari', 'sertifikat LAHAN')
            ->has('conversations', 1)
            ->where('conversations.0.id', $old->id));

        $this->actingAs($this->admin)->get('/admin/chat?tab=semua&q=ref-250101')->assertInertia(fn (Assert $page) => $page
            ->has('conversations', 1)
            ->where('conversations.0.id', $old->id));

        // Nama warga terdaftar; jumlah per tab ikut tersaring sehingga hasil di tab lain terlihat.
        $this->actingAs($this->admin)->get('/admin/chat?tab=menunggu&q=yohana')->assertInertia(fn (Assert $page) => $page
            ->has('conversations', 0)
            ->where('tab_counts.selesai', 1)
            ->where('tab_counts.semua', 1));
        $this->actingAs($this->admin)->get('/admin/chat?tab=selesai&q=yohana')->assertInertia(fn (Assert $page) => $page
            ->where('conversations.0.id', $closed->id));

        // Karakter wildcard dari input diperlakukan sebagai teks biasa.
        $this->actingAs($this->admin)->get('/admin/chat?tab=semua&q=%25')->assertInertia(fn (Assert $page) => $page->has('conversations', 0));
    }

    public function test_ticket_suggestion_is_cached_until_the_citizen_writes_again(): void
    {
        $conversation = $this->conversation(['ai_summary' => 'Jalan poros SP3 Bulungan rusak berat sejak Juli.']);
        $this->message($conversation, 'guest', 'Jalan poros di SP3 Bulungan rusak parah');
        $calls = fn () => AiCall::query()->where('task', 'saran_tiket')->count();
        // Model tiruan yang menjawab tugas saran tiket.
        $this->app->instance(LlmClient::class, new class implements LlmClient
        {
            public function complete(array $messages, bool $json = false): string
            {
                return (string) json_encode(['judul' => 'Jalan poros SP3 rusak', 'dampak' => 'tinggi', 'alasan' => 'Akses warga terputus.']);
            }
        });

        $this->actingAs($this->admin)->getJson("/admin/chat/{$conversation->id}/saran-tiket")->assertOk()->assertJsonPath('sumber', 'ai');
        $this->assertSame(1, $calls());

        $this->actingAs($this->admin)->getJson("/admin/chat/{$conversation->id}/saran-tiket")->assertOk()->assertJsonPath('sumber', 'ai');
        $this->assertSame(1, $calls(), 'Membuka panel lagi tidak memanggil AI.');

        // Pesan petugas tidak mengubah saran; pesan warga baru menghitung ulang.
        $this->message($conversation, 'admin', 'Baik, kami catat.');
        $this->actingAs($this->admin)->getJson("/admin/chat/{$conversation->id}/saran-tiket")->assertOk();
        $this->assertSame(1, $calls());

        $this->message($conversation, 'guest', 'Sekarang jembatannya juga putus.');
        $this->actingAs($this->admin)->getJson("/admin/chat/{$conversation->id}/saran-tiket")->assertOk();
        $this->assertSame(2, $calls());
    }

    public function test_taking_over_by_replying_is_logged_once(): void
    {
        $conversation = $this->conversation(['handled_by' => 'ai', 'handoff_at' => null]);

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Saya bantu, Bu.'])->assertSessionHas('success');
        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Mohon kirim fotonya.'])->assertSessionHas('success');

        $this->assertSame($this->admin->id, $conversation->fresh()->assigned_to);
        $log = ActivityLog::query()->where('action', 'chat.taken')->sole();
        $this->assertStringContainsString('Andi Petugas dengan membalas', $log->description);
    }

    public function test_replying_to_someone_elses_conversation_is_not_logged_as_take_over(): void
    {
        $other = User::factory()->admin(UserRole::AdminKawasan)->create();
        $conversation = $this->conversation(['assigned_to' => $other->id]);

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/balas", ['body' => 'Saya bantu jawab.'])->assertSessionHas('success');

        $this->assertSame($other->id, $conversation->fresh()->assigned_to);
        $this->assertSame(0, ActivityLog::query()->where('action', 'chat.taken')->count());
    }

    public function test_confirmation_card_take_over_is_logged(): void
    {
        $conversation = $this->conversation(['handled_by' => 'ai', 'handoff_at' => null]);

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/konfirmasi-data", ['nama' => 'Siti Aminah'])->assertSessionHas('success');

        $this->assertSame($this->admin->id, $conversation->fresh()->assigned_to);
        $this->assertSame(1, ActivityLog::query()->where('action', 'chat.taken')->count());
    }

    public function test_unreachable_portal_stays_listed_with_url_and_can_be_referred(): void
    {
        $portal = Portal::query()->publicActive()->where('track_completion', true)->orderBy('sort')->firstOrFail();
        $portal->forceFill(['is_reachable' => false])->save();
        $conversation = $this->conversation();

        $this->actingAs($this->admin)->get("/admin/chat?conversation={$conversation->id}")->assertInertia(fn (Assert $page) => $page
            ->where('portal_rujukan', fn ($rows) => collect($rows)->contains(fn ($p) => $p['kode'] === $portal->code
                && $p['tersedia'] === false
                && $p['url'] === $portal->destination())));

        $this->actingAs($this->admin)->post("/admin/chat/{$conversation->id}/rujuk", ['portal' => $portal->code])->assertSessionHas('success');
        $this->assertSame(1, Referral::query()->where('conversation_id', $conversation->id)->count());
    }

    public function test_thread_and_list_show_the_current_handler(): void
    {
        $other = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Budi Petugas']);
        $conversation = $this->conversation(['assigned_to' => $other->id]);

        $this->actingAs($this->admin)->get("/admin/chat?tab=semua&conversation={$conversation->id}")->assertInertia(fn (Assert $page) => $page
            ->where('conversations.0.petugas', 'Budi Petugas')
            ->where('active.petugas', 'Budi Petugas')
            ->where('active.petugas_id', $other->id)
            ->where('active.milik_saya', false));
    }
}
