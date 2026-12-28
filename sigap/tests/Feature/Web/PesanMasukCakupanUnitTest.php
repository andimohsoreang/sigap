<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\Unit;
use App\Models\User;
use App\Modules\ContactCenter\HandoverService;
use App\Services\DispositionService;
use App\Services\TicketService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Chat warga yang baru masuk ditangani petugas layanan lebih dulu. Akun unit
 * (cakupan tiket "unit") hanya melihat percakapan yang tiketnya sudah
 * didisposisikan ke unitnya, walau memegang fitur Pesan Masuk.
 */
class PesanMasukCakupanUnitTest extends TestCase
{
    use RefreshDatabase;

    private User $layanan;

    private User $petugasUnit;

    private Unit $unit;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->unit = Unit::create(['code' => 'dit-uji', 'name' => 'Direktorat Uji', 'cakupan_tiket' => 'unit', 'sort' => 1]);
        $this->layanan = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Rina Layanan']);
        $this->petugasUnit = User::factory()->admin(UserRole::AdminKawasan)->create([
            'name' => 'Dedi Unit',
            'unit_id' => $this->unit->id,
            'cakupan_tiket' => 'unit',
            'fitur' => ['tiket' => 'kelola', 'pesan_masuk' => 'kelola'],
        ]);
    }

    private function chat(string $nama): ChatConversation
    {
        return ChatConversation::create([
            'guest_token' => str()->random(40),
            'guest_name' => $nama,
            'subject' => 'Aduan',
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'handoff_at' => now(),
            'unread_admin' => 2,
            'last_message_at' => now(),
        ]);
    }

    /** @return array{0: ChatConversation, 1: ChatConversation} [chat baru tanpa tiket, chat bertiket ke unit] */
    private function duaChat(): array
    {
        $baru = $this->chat('Warga Baru');
        $bertiket = $this->chat('Warga Bertiket');
        $ticket = app(TicketService::class)->create([
            'title' => 'Jalan rusak',
            'description' => 'Jalan poros rusak berat.',
            'impact' => 'sedang',
            'province' => 'Sulawesi Tengah',
            'reporter_name' => 'Warga Bertiket',
        ]);
        app(DispositionService::class)->dispose($ticket, $this->unit, $this->layanan);
        $bertiket->forceFill(['ticket_id' => $ticket->id])->save();

        return [$baru, $bertiket->fresh()];
    }

    public function test_akun_unit_hanya_melihat_chat_yang_tiketnya_sampai_ke_unitnya(): void
    {
        [$baru, $bertiket] = $this->duaChat();

        $this->actingAs($this->petugasUnit)->get('/admin/chat?tab=semua')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('conversations', 1)
                ->where('conversations.0.id', $bertiket->id)
                ->where('chat_unread', 2)
                ->where('chat_waiting', []));

        // Membuka langsung lewat URL juga tidak menampilkan chat yang belum bertiket.
        $this->actingAs($this->petugasUnit)->get("/admin/chat?conversation={$baru->id}")
            ->assertInertia(fn (Assert $page) => $page->where('active', null));

        $this->actingAs($this->petugasUnit)->getJson('/admin/chat/belum-dibaca')->assertJson(['total' => 2]);
    }

    public function test_petugas_layanan_tetap_melihat_semua_chat(): void
    {
        $this->duaChat();

        $this->actingAs($this->layanan)->get('/admin/chat?tab=semua')
            ->assertInertia(fn (Assert $page) => $page->has('conversations', 2)->where('chat_unread', 4));
    }

    public function test_akun_unit_tidak_bisa_mengambil_chat_baru_dan_tidak_menerima_chat_otomatis(): void
    {
        [$baru] = $this->duaChat();

        $this->actingAs($this->petugasUnit)->post("/admin/chat/{$baru->id}/ambil")->assertNotFound();
        $this->assertNull($baru->fresh()->assigned_to);

        $staff = app(HandoverService::class)->staff()->pluck('id');
        $this->assertTrue($staff->contains($this->layanan->id));
        $this->assertFalse($staff->contains($this->petugasUnit->id));
    }
}
