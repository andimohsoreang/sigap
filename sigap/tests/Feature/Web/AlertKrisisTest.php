<?php

namespace Tests\Feature\Web;

use App\Models\ChatConversation;
use App\Models\User;
use App\Modules\ContactCenter\CrisisDetector;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Alert krisis: pesan tentang bencana alam, kejahatan, atau ancaman nyawa
 * ditandai KRITIS, TARA tidak menjawab sendiri, petugas layanan menerima
 * alert, dan tiketnya berdampak Kritis.
 */
class AlertKrisisTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        config(['services.ai.enabled' => true, 'services.ai.driver' => 'fake', 'services.ai.async' => false]);
        // Selasa 10.00 WIB = jam layanan.
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function guestSays(string $body): ChatConversation
    {
        $this->postJson('/chat/mulai', ['nama' => 'Pak Darto', 'provinsi' => 'Sulawesi Tengah'])->assertCreated();
        $this->postJson('/chat/pesan', ['body' => $body])->assertCreated();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    public function test_detector_recognises_disaster_crime_and_life_threat(): void
    {
        $this->assertSame('bencana', CrisisDetector::detect('Desa kami kebanjiran sejak semalam, air setinggi dada'));
        $this->assertSame('kejahatan', CrisisDetector::detect('Tetangga saya dibacok orang tak dikenal'));
        $this->assertSame('ancaman_nyawa', CrisisDetector::detect('Saya sudah tidak kuat, ingin bunuh diri'));
        $this->assertNull(CrisisDetector::detect('Bagaimana cara mendaftar program transmigrasi?'));
        $this->assertNull(CrisisDetector::detect('Sertifikat lahan saya belum terbit'));
    }

    public function test_crisis_message_is_handed_to_staff_and_alerts_service_officers(): void
    {
        $layanan = User::factory()->admin()->create(['is_serving' => true]);

        $this->postJson('/chat/mulai', ['nama' => 'Pak Darto', 'provinsi' => 'Sulawesi Tengah'])->assertCreated();
        $this->postJson('/chat/pesan', ['body' => 'Tolong, banjir bandang menghanyutkan rumah warga di UPT kami'])
            ->assertCreated()
            ->assertJsonPath('balasan.0.jenis', 'diteruskan');

        $c = ChatConversation::query()->latest('id')->firstOrFail();
        $this->assertSame('bencana', $c->crisis_type);
        $this->assertNotNull($c->crisis_flagged_at);
        $this->assertSame(ChatConversation::HANDLED_STAFF, $c->handled_by);
        $this->assertSame('darurat', $c->handoff_reason);
        $this->assertDatabaseHas('activity_logs', ['action' => 'chat.crisis_flagged']);

        $this->actingAs($layanan)->get('/admin/chat?tab=semua')->assertInertia(fn (Assert $p) => $p
            ->where('krisis.0.id', $c->id)
            ->where('krisis.0.jenis', 'Bencana alam')
            ->where('conversations.0.id', $c->id)
            ->where('conversations.0.krisis.aktif', true));
    }

    public function test_crisis_reaches_staff_outside_service_hours_when_someone_is_serving(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-17 21:00', 'Asia/Jakarta')); // Sabtu malam
        User::factory()->admin()->create(['is_serving' => true]);

        $this->postJson('/chat/mulai', ['nama' => 'Bu Rina', 'provinsi' => 'Papua'])->assertCreated();
        $this->postJson('/chat/pesan', ['body' => 'Suami saya dianiaya dan sekarang tidak sadarkan diri'])
            ->assertCreated()
            ->assertJsonPath('balasan.0.jenis', 'diteruskan');
    }

    public function test_replying_acknowledges_and_ticket_gets_critical_impact(): void
    {
        $layanan = User::factory()->admin()->create(['is_serving' => true]);
        $c = $this->guestSays('Rumah kami terbakar, kebakaran hebat di blok C');

        $this->actingAs($layanan)->post("/admin/chat/{$c->id}/balas", ['body' => 'Kami segera menghubungi BPBD setempat.'])->assertSessionHas('success');
        $this->assertNotNull($c->fresh()->crisis_acknowledged_at);
        $this->actingAs($layanan)->get('/admin/chat')->assertInertia(fn (Assert $p) => $p->where('krisis', []));

        $this->actingAs($layanan)->getJson("/admin/chat/{$c->id}/saran-tiket")->assertOk()->assertJsonPath('impact', 'kritis');
    }

    public function test_officer_can_clear_a_false_alarm(): void
    {
        $layanan = User::factory()->admin()->create();
        $c = $this->guestSays('Mau tanya info bantuan bencana untuk transmigran');
        $this->assertNotNull($c->crisis_flagged_at);

        $this->actingAs($layanan)->post("/admin/chat/{$c->id}/krisis", ['bukan' => true])->assertSessionHas('success');
        $this->assertNull($c->fresh()->crisis_flagged_at);
        $this->assertDatabaseHas('activity_logs', ['action' => 'chat.crisis_cleared']);
    }
}
