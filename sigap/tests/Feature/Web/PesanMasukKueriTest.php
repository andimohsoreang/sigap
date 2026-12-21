<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Ticket;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Pesan Masuk memuat relasi sekaligus (eager loading): jumlah kueri tidak
 * bertambah seiring banyaknya percakapan di daftar.
 */
class PesanMasukKueriTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        config(['services.ai.enabled' => true, 'services.ai.driver' => 'fake']);
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    private function seedConversations(int $n): ?int
    {
        $last = null;
        for ($i = 0; $i < $n; $i++) {
            $warga = $i % 2 === 0 ? User::factory()->create() : null;
            $c = ChatConversation::create([
                'guest_token' => fake()->uuid(),
                'guest_name' => $warga ? null : 'Tamu '.$i,
                'user_id' => $warga?->id,
                'handled_by' => 'petugas',
                'assigned_to' => $this->admin->id,
                'handoff_at' => now(),
                'last_message_at' => now()->subMinutes($i),
                'waiting_citizen_since' => $i % 3 === 0 ? now()->subMinutes(5) : null,
            ]);
            foreach (['guest', 'admin', 'guest'] as $s) {
                ChatMessage::create(['conversation_id' => $c->id, 'sender_type' => $s, 'sender_id' => $s === 'admin' ? $this->admin->id : null, 'body' => 'Pesan '.$s]);
            }
            if ($warga && $i % 4 === 0) {
                $c->forceFill(['ticket_id' => Ticket::factory()->create(['reporter_id' => $warga->id])->id])->save();
            }
            $last = $c->id;
        }

        return $last;
    }

    private function countQueries(string $url): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->actingAs($this->admin)->get($url)->assertOk();
        $n = count(DB::getQueryLog());
        DB::disableQueryLog();

        return $n;
    }

    public function test_daftar_tidak_n_plus_satu(): void
    {
        $this->seedConversations(3);
        $sedikit = $this->countQueries('/admin/chat?tab=semua');

        $this->seedConversations(15);
        $banyak = $this->countQueries('/admin/chat?tab=semua');

        $this->assertSame($sedikit, $banyak, "Kueri naik dari {$sedikit} ke {$banyak} saat percakapan bertambah.");
    }

    public function test_utas_aktif_tidak_n_plus_satu(): void
    {
        $id = $this->seedConversations(2);
        $sedikit = $this->countQueries("/admin/chat?tab=semua&conversation={$id}");

        $c = ChatConversation::findOrFail($id);
        // Pesan terakhir tetap dari warga, supaya posisi percakapan (perlu dibalas) tidak berubah.
        for ($i = 0; $i < 20; $i++) {
            ChatMessage::create(['conversation_id' => $c->id, 'sender_type' => $i % 2 ? 'guest' : 'admin', 'sender_id' => $i % 2 ? null : $this->admin->id, 'body' => 'Tambahan '.$i]);
        }
        $banyak = $this->countQueries("/admin/chat?tab=semua&conversation={$id}");

        $this->assertSame($sedikit, $banyak, "Kueri naik dari {$sedikit} ke {$banyak} saat pesan bertambah.");
    }

    public function test_cuplikan_memakai_pesan_terakhir(): void
    {
        $c = ChatConversation::create(['guest_token' => fake()->uuid(), 'guest_name' => 'Siti', 'handled_by' => 'petugas', 'handoff_at' => now(), 'last_message_at' => now()]);
        ChatMessage::create(['conversation_id' => $c->id, 'sender_type' => 'guest', 'body' => 'Pesan pertama']);
        ChatMessage::create(['conversation_id' => $c->id, 'sender_type' => 'guest', 'body' => 'Pesan terbaru']);

        $this->actingAs($this->admin)->get('/admin/chat?tab=semua')
            ->assertInertia(fn (Assert $page) => $page->where('conversations.0.cuplikan', 'Pesan terbaru'));
    }
}
