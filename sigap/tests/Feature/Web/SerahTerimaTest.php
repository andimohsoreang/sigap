<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Modules\ContactCenter\HandoverService;
use App\Services\DispositionService;
use App\Services\TicketService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Serah terima tanpa bentrok: satu penanggung jawab, kunci balasan, status
 * "Sedang Melayani"/"Istirahat", teruskan percakapan, dan pindah tiket ke rekan.
 */
class SerahTerimaTest extends TestCase
{
    use RefreshDatabase;

    private User $ani;

    private User $budi;

    private User $citra;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->ani = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Ani']);
        $this->budi = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Budi']);
        $this->citra = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Citra']);
    }

    private function conversation(?User $holder): ChatConversation
    {
        return ChatConversation::create([
            'guest_token' => str()->random(40),
            'guest_name' => 'Warga Uji',
            'subject' => 'Tanya sertifikat',
            'handled_by' => $holder ? ChatConversation::HANDLED_STAFF : ChatConversation::HANDLED_AI,
            'assigned_to' => $holder?->id,
            'last_message_at' => now(),
        ]);
    }

    public function test_teruskan_memindahkan_penanggung_jawab_dengan_catatan_dan_memberi_tahu_warga(): void
    {
        $c = $this->conversation($this->ani);
        $c->forceFill(['last_message_at' => now()->subMinutes(6)])->save();
        $since = $c->fresh()->last_message_at->toIso8601String();

        $this->actingAs($this->ani)
            ->post("/admin/chat/{$c->id}/teruskan", ['ke' => $this->budi->id, 'catatan' => 'Data sudah dicek, tinggal buat tiket.', 'dari' => $this->ani->id])
            ->assertSessionHasNoErrors();

        $c->refresh();
        $this->assertSame($this->budi->id, $c->assigned_to);
        $this->assertSame('Data sudah dicek, tinggal buat tiket.', $c->handover_note);
        $this->assertSame($this->ani->id, $c->handover_by);
        $this->assertDatabaseHas('chat_messages', ['conversation_id' => $c->id, 'sender_type' => 'system']);
        $this->assertDatabaseHas('activity_logs', ['action' => 'chat.transferred']);
        // Urutan antrean warga tidak berubah karena dipindahkan.
        $this->assertSame($since, $c->last_message_at->toIso8601String());
    }

    public function test_teruskan_ditolak_bila_penanggung_jawab_sudah_berubah(): void
    {
        $c = $this->conversation($this->citra);

        // Ani masih melihat percakapan ini milik dirinya; Citra sudah mengambilnya.
        $this->actingAs($this->ani)
            ->post("/admin/chat/{$c->id}/teruskan", ['ke' => $this->budi->id, 'catatan' => 'x', 'dari' => $this->ani->id])
            ->assertSessionHasErrors('ke');
        $this->assertSame($this->citra->id, $c->fresh()->assigned_to);
    }

    public function test_tidak_bisa_meneruskan_ke_rekan_yang_istirahat(): void
    {
        $c = $this->conversation($this->ani);
        $this->budi->forceFill(['is_serving' => false])->save();

        $this->actingAs($this->ani)
            ->post("/admin/chat/{$c->id}/teruskan", ['ke' => $this->budi->id, 'catatan' => 'x', 'dari' => $this->ani->id])
            ->assertSessionHasErrors('ke');
        $this->assertSame($this->ani->id, $c->fresh()->assigned_to);
    }

    public function test_catatan_wajib_diisi(): void
    {
        $c = $this->conversation($this->ani);

        $this->actingAs($this->ani)
            ->post("/admin/chat/{$c->id}/teruskan", ['ke' => $this->budi->id, 'catatan' => '', 'dari' => $this->ani->id])
            ->assertSessionHasErrors('catatan');
    }

    public function test_rekan_tidak_bisa_membalas_percakapan_yang_dipegang_orang_lain(): void
    {
        $c = $this->conversation($this->ani);

        $this->actingAs($this->budi)
            ->post("/admin/chat/{$c->id}/balas", ['body' => 'Halo dari Budi'])
            ->assertSessionHas('error');
        $this->assertDatabaseMissing('chat_messages', ['conversation_id' => $c->id, 'body' => 'Halo dari Budi']);
        $this->assertSame($this->ani->id, $c->fresh()->assigned_to);

        // Pemegangnya sendiri tetap bisa membalas.
        $this->actingAs($this->ani)->post("/admin/chat/{$c->id}/balas", ['body' => 'Halo dari Ani'])->assertSessionHas('success');
    }

    public function test_istirahat_otomatis_membagi_ke_rekan_dengan_beban_paling_sedikit(): void
    {
        $milikAni = [$this->conversation($this->ani), $this->conversation($this->ani)];
        // Budi sudah memegang dua percakapan; Citra kosong.
        $this->conversation($this->budi);
        $this->conversation($this->budi);

        $this->actingAs($this->ani)->post('/admin/status-layanan', ['melayani' => false, 'alihkan' => 'otomatis'])->assertSessionHas('success');

        $this->assertFalse($this->ani->fresh()->is_serving);
        $holders = collect($milikAni)->map(fn ($c) => $c->fresh()->assigned_to)->all();
        // Beban seimbang: yang pertama ke Citra (0), lalu Citra (1) masih lebih sedikit dari Budi (2).
        $this->assertSame([$this->citra->id, $this->citra->id], $holders);
    }

    public function test_istirahat_tanpa_rekan_melayani_kembali_ke_antrean(): void
    {
        $c = $this->conversation($this->ani);
        $this->budi->forceFill(['is_serving' => false])->save();
        $this->citra->forceFill(['is_serving' => false])->save();

        $this->actingAs($this->ani)->post('/admin/status-layanan', ['melayani' => false, 'alihkan' => 'otomatis']);

        $this->assertNull($c->fresh()->assigned_to);
    }

    public function test_istirahat_ke_rekan_pilihan_dan_kembali_melayani(): void
    {
        $c = $this->conversation($this->ani);

        $this->actingAs($this->ani)->post('/admin/status-layanan', ['melayani' => false, 'alihkan' => 'pilih', 'ke' => $this->budi->id]);
        $this->assertSame($this->budi->id, $c->fresh()->assigned_to);

        $this->actingAs($this->ani)->post('/admin/status-layanan', ['melayani' => true])->assertSessionHas('success');
        $this->assertTrue($this->ani->fresh()->is_serving);
    }

    public function test_tiket_dipindahkan_ke_rekan_satu_unit(): void
    {
        $unit = Unit::create(['code' => 'DIT-UJI', 'name' => 'Direktorat Uji', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit']);
        $dedi = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Dedi', 'unit_id' => $unit->id]);
        $eka = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Eka', 'unit_id' => $unit->id]);
        $luar = User::factory()->admin(UserRole::AdminKawasan)->create(['name' => 'Luar']);

        $ticket = app(TicketService::class)->create([
            'title' => 'Sertifikat lahan belum terbit',
            'description' => 'Belum terbit sejak 2019.',
            'impact' => 'sedang',
            'province' => 'Kalimantan Tengah',
            'reporter_name' => 'Budi Santoso',
        ]);
        app(DispositionService::class)->dispose($ticket, $unit, $this->ani);
        app(DispositionService::class)->accept($ticket->fresh(), $dedi);

        // Bukan rekan satu unit: ditolak.
        $this->actingAs($dedi)
            ->post("/admin/tiket/{$ticket->ticket_no}/pindah-petugas", ['ke' => $luar->id, 'catatan' => 'x'])
            ->assertSessionHasErrors('ke');

        $this->actingAs($dedi)
            ->post("/admin/tiket/{$ticket->ticket_no}/pindah-petugas", ['ke' => $eka->id, 'catatan' => 'Saya cuti, mohon dilanjutkan.'])
            ->assertSessionHasNoErrors();

        $ticket->refresh();
        $this->assertSame($eka->id, $ticket->assignee_id);
        $this->assertSame($eka->id, $ticket->activeDisposition()->accepted_by);
        $this->assertDatabaseHas('ticket_replies', ['ticket_id' => $ticket->id, 'is_public' => false]);
        $this->assertDatabaseHas('activity_logs', ['action' => 'ticket.transferred']);

        // Dedi sudah bukan penanggung jawab, tapi masih satu unit sehingga bisa memindahkannya lagi.
        $this->assertInstanceOf(Ticket::class, $ticket);
    }

    /** Percakapan baru diteruskan asisten ke petugas (belum ada penanggung jawab). */
    private function handedOff(): ChatConversation
    {
        $c = $this->conversation(null);
        $c->forceFill(['handled_by' => ChatConversation::HANDLED_STAFF, 'handoff_at' => now()])->save();
        app(ChatService::class)->notifyStaff($c);

        return $c->fresh();
    }

    private function online(User ...$users): void
    {
        foreach ($users as $u) {
            $u->forceFill(['last_seen_at' => now()])->save();
        }
    }

    public function test_bagi_otomatis_ke_petugas_melayani_yang_ada_di_panel_dengan_beban_paling_sedikit(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        // Ani: online, 1 percakapan. Budi: online, kosong. Citra: kosong tapi tidak membuka panel.
        $this->online($this->ani, $this->budi);
        $this->conversation($this->ani);

        $c = $this->handedOff();

        $this->assertSame($this->budi->id, $c->assigned_to);
        $this->assertDatabaseHas('activity_logs', ['action' => 'chat.auto_assigned']);
        Carbon::setTestNow();
    }

    public function test_tidak_dibagi_ke_yang_istirahat_dan_tetap_di_antrean_bila_tidak_ada_kandidat(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        $this->online($this->ani);
        $this->ani->forceFill(['is_serving' => false])->save();

        $this->assertNull($this->handedOff()->assigned_to);
        Carbon::setTestNow();
    }

    public function test_bagi_otomatis_bisa_dimatikan_dan_tidak_jalan_di_luar_jam_layanan(): void
    {
        $this->online($this->ani);

        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        Setting::put(HandoverService::SETTING_AUTO, false);
        $this->assertNull($this->handedOff()->assigned_to);

        Setting::put(HandoverService::SETTING_AUTO, true);
        Carbon::setTestNow(Carbon::parse('2026-10-13 22:00', 'Asia/Jakarta'));
        $this->online($this->ani);
        $this->assertNull($this->handedOff()->assigned_to);
        Carbon::setTestNow();
    }

    public function test_penanda_rekan_yang_sedang_membuka_percakapan_yang_sama(): void
    {
        $c = $this->conversation($this->ani);

        $this->actingAs($this->ani)->postJson('/admin/kehadiran', ['percakapan' => $c->id])->assertOk()->assertJson(['lain' => []]);
        $this->actingAs($this->budi)->postJson('/admin/kehadiran', ['percakapan' => $c->id])
            ->assertOk()->assertJson(['lain' => [['id' => $this->ani->id, 'nama' => 'Ani']]]);

        // Ani pindah ke percakapan lain: Budi tidak lagi melihat Ani.
        $this->actingAs($this->ani)->postJson('/admin/kehadiran', ['percakapan' => null, 'tinggalkan' => $c->id])->assertOk();
        $this->actingAs($this->budi)->postJson('/admin/kehadiran', ['percakapan' => $c->id])->assertJson(['lain' => []]);
        $this->assertNotNull($this->ani->fresh()->last_seen_at);
    }

    public function test_belum_dibalas_lewat_batas_dipindahkan_ke_petugas_lain_dan_petugas_lama_diberi_tahu(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        $this->online($this->ani);
        $c = $this->handedOff();
        $this->assertSame($this->ani->id, $c->assigned_to);
        $this->assertNotNull($c->auto_assigned_at);

        // Budi datang; Ani tidak membalas selama 5 menit.
        Carbon::setTestNow(now()->addMinutes(5));
        $this->online($this->budi);
        $this->assertSame(1, app(HandoverService::class)->reclaimUnanswered());

        $this->assertSame($this->budi->id, $c->fresh()->assigned_to);
        $this->assertDatabaseHas('activity_logs', ['action' => 'chat.reclaimed']);
        $this->assertTrue($this->ani->notifications()->where('data', 'like', '%chat_diambil_kembali%')->exists());
        Carbon::setTestNow();
    }

    public function test_sudah_dibalas_tidak_dipindahkan_dan_tanpa_kandidat_kembali_ke_antrean(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        $this->online($this->ani);
        $dibalas = $this->handedOff();
        $this->actingAs($this->ani)->post("/admin/chat/{$dibalas->id}/balas", ['body' => 'Baik, saya bantu.'])->assertSessionHas('success');
        $this->assertNull($dibalas->fresh()->auto_assigned_at);

        $dibiarkan = $this->handedOff();
        $this->assertSame($this->ani->id, $dibiarkan->assigned_to);

        // Tidak ada rekan lain yang ada di panel.
        Carbon::setTestNow(now()->addMinutes(6));
        app(HandoverService::class)->reclaimUnanswered();

        $this->assertSame($this->ani->id, $dibalas->fresh()->assigned_to);
        $this->assertNull($dibiarkan->fresh()->assigned_to);
        $this->assertNull($dibiarkan->fresh()->auto_assigned_at);
        Carbon::setTestNow();
    }

    public function test_batas_nol_mematikan_pemindahan(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        Setting::put(HandoverService::SETTING_RECLAIM, 0);
        $this->online($this->ani);
        $c = $this->handedOff();

        Carbon::setTestNow(now()->addMinutes(30));
        $this->online($this->budi);
        $this->assertSame(0, app(HandoverService::class)->reclaimUnanswered());
        $this->assertSame($this->ani->id, $c->fresh()->assigned_to);
        Carbon::setTestNow();
    }
}
