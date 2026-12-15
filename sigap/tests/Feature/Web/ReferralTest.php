<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\ReferralEvent;
use App\Models\Region;
use App\Models\User;
use App\Modules\Referral\PortalDirectory;
use App\Modules\Referral\ReferralService;
use App\Support\ChatSatisfaction;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Contact center sebagai gerbang portal: rujukan aduan lahan ke Trans
 * Tuntas dengan pengantar, dan penanggung jawab sampai warga berhasil.
 */
class ReferralTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        config(['services.ai.enabled' => true, 'services.ai.driver' => 'fake']);
        // Selasa 10.00 WIB = jam layanan.
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Budi Santoso']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function startGuest(): ChatConversation
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Papua'])->assertCreated();

        return ChatConversation::query()->latest('id')->firstOrFail();
    }

    private function referLandComplaint(): Referral
    {
        $this->startGuest();
        $this->postJson('/chat/pesan', ['body' => 'Lahan saya diserobot orang, sengketa batas lahan di SP2'])->assertCreated();

        return Referral::query()->latest('id')->firstOrFail();
    }

    public function test_land_complaint_is_referred_to_trans_tuntas_with_introduction_and_owner(): void
    {
        $conversation = $this->startGuest();

        $this->postJson('/chat/pesan', ['body' => 'Lahan saya diserobot orang, sengketa batas lahan di SP2'])
            ->assertCreated()
            ->assertJsonPath('balasan.0.sender_type', 'ai')
            ->assertJsonPath('balasan.0.jenis', 'rujukan')
            ->assertJsonPath('balasan.0.portal.kode', 'trans-tuntas')
            ->assertJsonPath('balasan.0.portal.domain', 'tuntas-trans.transmigrasi.go.id')
            ->assertJsonPath('balasan.0.rujukan.pendamping', 'Budi');

        $referral = Referral::query()->firstOrFail();
        $this->assertSame('trans-tuntas', $referral->portal->code);
        $this->assertSame($this->admin->id, $referral->assigned_to);
        $this->assertSame(Referral::STATUS_REFERRED, $referral->status);
        $this->assertSame('Siti Aminah', $referral->citizen_name);
        $this->assertTrue($referral->follow_up_due_at->equalTo(now()->addWeekdays(2)));
        $this->assertSame(['dibuat', 'ditugaskan'], $referral->events->pluck('type')->all());

        // Tidak masuk antrean petugas: warga didampingi lewat rujukan.
        $this->assertSame('ai', $conversation->fresh()->handled_by);
    }

    public function test_internal_portals_are_never_offered_and_invented_codes_are_ignored(): void
    {
        $codes = collect(app(PortalDirectory::class)->forAssistant('absen rapat'))->pluck('kode');

        $this->assertContains('trans-tuntas', $codes);
        $this->assertNotContains('tc-more', $codes);
        $this->assertNotContains('transcloud', $codes);
        $this->assertNull(app(PortalDirectory::class)->find('tc-more'));
        $this->assertNull(app(PortalDirectory::class)->find('portal-karangan'));
    }

    public function test_unreachable_portal_is_still_referred_with_its_link(): void
    {
        // Keputusan pemilik produk: tautan portal selalu ditawarkan; status cek hanya catatan.
        Portal::query()->where('code', 'trans-tuntas')->update(['is_reachable' => false]);
        $conversation = $this->startGuest();

        $this->postJson('/chat/pesan', ['body' => 'Lahan saya diserobot orang, sengketa batas lahan'])
            ->assertCreated()
            ->assertJsonPath('balasan.0.jenis', 'rujukan')
            ->assertJsonPath('balasan.0.portal.url', 'https://tuntas-trans.transmigrasi.go.id/dashboard/public/lapor/')
            ->assertJsonPath('balasan.0.portal.tersedia', false);

        $this->assertSame(1, Referral::query()->count());
        $this->assertNotSame('portal_gangguan', $conversation->fresh()->handoff_reason);
    }

    public function test_introduction_page_is_private_and_not_indexed(): void
    {
        $referral = $this->referLandComplaint();

        $this->get('/rujukan/'.$referral->token)
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertHeader('Referrer-Policy', 'same-origin')
            ->assertInertia(fn (Assert $page) => $page
                ->component('public/rujukan')
                ->where('portal.nama', 'Trans Tuntas')
                ->where('portal.bukti', 'Kode tracking')
                ->where('portal.url', 'https://tuntas-trans.transmigrasi.go.id/dashboard/public/lapor/')
                ->where('rujukan.kode', $referral->code)
                ->where('rujukan.pendamping', 'Budi')
                ->has('portal.langkah', 7));

        $this->get('/rujukan/'.str_repeat('a', 48))->assertNotFound();
        $this->get('/rujukan/pendek')->assertNotFound();
    }

    public function test_citizen_opens_portal_then_submits_tracking_code(): void
    {
        $referral = $this->referLandComplaint();

        $this->postJson('/rujukan/'.$referral->token.'/buka')
            ->assertOk()
            ->assertJsonPath('url', 'https://tuntas-trans.transmigrasi.go.id/dashboard/public/lapor/');
        $this->assertSame(Referral::STATUS_OPENED, $referral->fresh()->status);

        $this->post('/rujukan/'.$referral->token.'/berhasil', ['bukti' => '<script>'])->assertSessionHasErrors('bukti');
        $this->post('/rujukan/'.$referral->token.'/berhasil', ['bukti' => 'tt-2026-00123'])
            ->assertRedirect('/rujukan/'.$referral->token)
            ->assertSessionHas('success');

        $referral->refresh();
        $this->assertSame(Referral::STATUS_DONE, $referral->status);
        $this->assertSame('TT-2026-00123', $referral->external_ref);
        $this->assertNotNull($referral->closed_at);
        $this->assertSame(['dibuat', 'ditugaskan', 'dibuka', 'berhasil'], $referral->events()->pluck('type')->all());
        $this->assertStringContainsString('TT-2026-00123', (string) ChatMessage::query()->where('meta->kind', 'info')->latest('id')->value('body'));
        // Urusan tuntas: warga baru ditanya kepuasan chat sekarang.
        $this->assertSame(ChatSatisfaction::KIND, ChatMessage::query()->latest('id')->firstOrFail()->kind());

        // Rujukan yang sudah selesai tidak dapat diubah lagi.
        $this->post('/rujukan/'.$referral->token.'/berhasil', ['bukti' => 'LAIN-1'])->assertSessionHas('error');
        $this->assertSame('TT-2026-00123', $referral->fresh()->external_ref);
    }

    public function test_help_request_puts_conversation_with_the_owner(): void
    {
        $referral = $this->referLandComplaint();

        $this->post('/rujukan/'.$referral->token.'/bantuan', ['pesan' => 'Saya tidak punya KTP-el', 'kontak' => '081234567890'])
            ->assertSessionHasNoErrors()
            ->assertRedirect('/rujukan/'.$referral->token);

        $referral->refresh();
        $this->assertSame(Referral::STATUS_HELP, $referral->status);
        $this->assertSame('081234567890', $referral->contact);
        $this->assertTrue($referral->needsAction());

        $conversation = $referral->conversation;
        $this->assertSame('petugas', $conversation->handled_by);
        $this->assertSame($this->admin->id, $conversation->assigned_to);
        $this->assertSame('rujukan', $conversation->handoff_reason);

        $this->actingAs($this->admin)->get('/admin/rujukan')->assertInertia(fn (Assert $page) => $page
            ->component('admin/rujukan')
            ->where('tab', 'perlu_tindakan')
            ->has('referrals', 1)
            ->where('active.kode', $referral->code)
            ->where('active.kontak', '081234567890')
            ->where('rujukan_perlu', 1));
    }

    public function test_overdue_referral_needs_action_and_owner_is_reminded_once_a_day(): void
    {
        $referral = $this->referLandComplaint();
        $this->assertFalse($referral->needsAction());

        Carbon::setTestNow(now()->addWeekdays(2)->addMinute());
        $this->assertTrue($referral->fresh()->needsAction());

        $this->artisan('sigap:pantau-rujukan')->expectsOutput('1 rujukan perlu tindak lanjut.')->assertSuccessful();
        $this->artisan('sigap:pantau-rujukan')->expectsOutput('0 rujukan perlu tindak lanjut.')->assertSuccessful();
        $this->assertSame(1, ReferralEvent::query()->where('type', 'pengingat')->count());

        // Catatan tindak lanjut memperpanjang batas 2 hari kerja.
        $this->actingAs($this->admin)->post("/admin/rujukan/{$referral->code}/catatan", ['catatan' => 'Sudah ditelepon, warga menyiapkan KTP'])
            ->assertSessionHas('success');
        $this->assertFalse($referral->fresh()->needsAction());
    }

    public function test_only_owner_or_super_admin_can_close_confirm_or_reassign(): void
    {
        $referral = $this->referLandComplaint();
        $regionId = Region::query()->value('id');
        $other = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => $regionId]);
        $colleague = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => $regionId]);

        $this->actingAs($other)->post("/admin/rujukan/{$referral->code}/tutup", ['alasan' => 'Warga tidak dapat dihubungi'])->assertForbidden();
        $this->actingAs($other)->post("/admin/rujukan/{$referral->code}/berhasil", ['bukti' => 'TT-1'])->assertForbidden();
        // Tanpa Kelola, rujukan orang lain tidak terlihat dan tidak dapat dicatat.
        $this->actingAs($other)->post("/admin/rujukan/{$referral->code}/catatan", ['catatan' => 'Membantu menghubungi'])->assertForbidden();

        // Admin tanpa akses Rujukan tidak bisa menjadi tujuan pengalihan dan tidak ada di daftar pilihan.
        $tanpaAkses = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => $regionId, 'fitur' => ['tiket' => 'kelola']]);
        $this->actingAs($this->admin)->post("/admin/rujukan/{$referral->code}/alihkan", ['admin_id' => $tanpaAkses->id])->assertSessionHas('error');
        $this->assertNotSame($tanpaAkses->id, $referral->fresh()->assigned_to);
        $this->actingAs($this->admin)->get('/admin/rujukan')->assertInertia(fn ($page) => $page
            ->where('admins', fn ($admins) => ! collect($admins)->pluck('id')->contains($tanpaAkses->id) && collect($admins)->pluck('id')->contains($colleague->id)));

        $this->actingAs($this->admin)->post("/admin/rujukan/{$referral->code}/alihkan", ['admin_id' => $colleague->id])->assertSessionHas('success');
        $this->assertSame($colleague->id, $referral->fresh()->assigned_to);

        $this->actingAs($colleague)->post("/admin/rujukan/{$referral->code}/tutup", ['alasan' => 'pendek'])->assertSessionHasErrors('alasan');
        $this->actingAs($colleague)->post("/admin/rujukan/{$referral->code}/tutup", ['alasan' => 'Warga tidak dapat dihubungi 3 kali'])->assertSessionHas('success');
        $this->assertSame(Referral::STATUS_FAILED, $referral->fresh()->status);

        // Tampilan "saya": kolega tidak lagi punya rujukan terbuka.
        $this->actingAs($colleague)->get('/admin/rujukan?tab=semua')->assertInertia(fn (Assert $page) => $page
            ->where('milik', 'saya')
            ->has('referrals', 1)
            ->where('kpi.aktif', 0));

        $this->actingAs(User::factory()->warga()->create())->get('/admin/rujukan')->assertRedirect('/portal-warga');
    }

    public function test_staff_refers_from_inbox_and_becomes_owner(): void
    {
        $conversation = $this->startGuest();
        $petugas = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => Region::query()->value('id'), 'name' => 'Rina Wulandari']);

        $this->actingAs($petugas)->post("/admin/chat/{$conversation->id}/rujuk", ['portal' => 'tc-more'])->assertSessionHasErrors('portal');
        $this->actingAs($petugas)->post("/admin/chat/{$conversation->id}/rujuk", ['portal' => 'trans-tuntas'])->assertSessionHas('success');

        $referral = Referral::query()->firstOrFail();
        $this->assertSame($petugas->id, $referral->assigned_to);
        $this->assertSame($petugas->id, $referral->created_by);

        $conversation->refresh();
        $this->assertSame('rujuk_portal', $conversation->outcome);
        $notice = ChatMessage::query()->where('conversation_id', $conversation->id)->where('meta->kind', 'rujukan')->latest('id')->firstOrFail();
        $this->assertSame('rujukan', $notice->kind());
        $this->assertSame('trans-tuntas', $notice->meta['portal']['kode']);
        $this->assertSame('Rina', $notice->meta['rujukan']['pendamping']);
    }

    public function test_ai_assigns_service_officers_first_and_super_admin_last(): void
    {
        $layanan = ['pesan_masuk' => 'kelola', 'rujukan' => 'kelola'];
        $lain = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => ['rujukan' => 'lihat']]);
        $satu = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $layanan]);
        $dua = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $layanan]);

        // Petugas layanan bergantian, walau admin lain dan Super Admin masih kosong.
        foreach ([$satu, $dua, $satu] as $petugas) {
            $this->assertSame($petugas->id, $this->referLandComplaint()->assigned_to);
            $this->flushSession();
        }

        // Tidak ada petugas layanan aktif: admin lain, lalu Super Admin.
        User::query()->whereKey([$satu->id, $dua->id])->update(['is_active' => false]);
        $this->assertSame($lain->id, $this->referLandComplaint()->assigned_to);
        $this->flushSession();
        $lain->update(['is_active' => false]);
        $this->assertSame($this->admin->id, $this->referLandComplaint()->assigned_to);
    }

    public function test_portal_catalog_is_managed_by_super_admin_and_checked(): void
    {
        $portal = Portal::query()->where('code', 'sipukat')->firstOrFail();
        $kawasan = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => Region::query()->value('id')]);
        $payload = ['code' => 'sipukat', 'name' => 'SIPUKAT', 'url' => 'https://sipukat.transmigrasi.go.id/', 'audience' => 'internal', 'purpose' => 'Peta kawasan', 'track_completion' => true, 'is_active' => true];

        $this->actingAs($kawasan)->get('/admin/portal')->assertInertia(fn (Assert $page) => $page->component('admin/portal')->where('can_edit', false));
        $this->actingAs($kawasan)->put("/admin/portal/{$portal->id}", $payload)->assertForbidden();

        $this->actingAs($this->admin)->put("/admin/portal/{$portal->id}", $payload)->assertSessionHas('success');
        $portal->refresh();
        $this->assertSame('internal', $portal->audience);
        $this->assertFalse($portal->track_completion);

        Http::fake(['sipukat.transmigrasi.go.id/*' => Http::response('', 503)]);
        // Portal Lihat: hasil cek ditampilkan tanpa disimpan.
        $this->actingAs($kawasan)->post("/admin/portal/{$portal->id}/cek")->assertSessionHas('error');
        $this->assertNull($portal->fresh()->last_status);
        $this->actingAs($this->admin)->post("/admin/portal/{$portal->id}/cek")->assertSessionHas('error');
        $this->assertFalse($portal->fresh()->is_reachable);
        $this->assertSame(503, $portal->fresh()->last_status);
    }

    public function test_unused_portal_can_be_deleted_by_super_admin_only(): void
    {
        $portal = Portal::query()->where('code', 'sipukat')->firstOrFail();
        $kawasan = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => Region::query()->value('id')]);

        $this->actingAs($this->admin)->get('/admin/portal')
            ->assertInertia(fn (Assert $page) => $page->where('portals', fn ($rows) => collect($rows)->firstWhere('code', 'sipukat')['blokir_hapus'] === null));

        $this->actingAs($kawasan)->delete("/admin/portal/{$portal->id}")->assertForbidden();
        $this->assertModelExists($portal);

        $this->actingAs($this->admin)->delete("/admin/portal/{$portal->id}")->assertSessionHas('success');
        $this->assertModelMissing($portal);
        $this->assertDatabaseHas('activity_logs', ['action' => 'portal.deleted', 'user_id' => $this->admin->id]);
    }

    public function test_portal_with_referrals_cannot_be_deleted(): void
    {
        $referral = $this->referLandComplaint();
        $portal = $referral->portal;

        $this->actingAs($this->admin)->get('/admin/portal')
            ->assertInertia(fn (Assert $page) => $page->where('portals', fn ($rows) => collect($rows)->firstWhere('id', $portal->id)['blokir_hapus'] === 'sudah dipakai untuk 1 rujukan warga'));

        $this->actingAs($this->admin)->delete("/admin/portal/{$portal->id}")->assertSessionHas('error');
        $this->assertModelExists($portal);
        $this->assertModelExists($referral);
    }

    public function test_citizen_can_reply_tracking_code_in_chat(): void
    {
        $referral = $this->referLandComplaint();

        $this->postJson('/chat/pesan', ['body' => 'kodenya tt-2026-00777'])
            ->assertCreated()
            ->assertJsonCount(1, 'balasan')
            ->assertJsonPath('balasan.0.sender_type', 'system')
            ->assertJsonPath('balasan.0.referensi', $referral->code);

        $referral->refresh();
        $this->assertSame(Referral::STATUS_DONE, $referral->status);
        $this->assertSame('TT-2026-00777', $referral->external_ref);
        $this->assertSame('warga', $referral->events()->reorder('id', 'desc')->value('actor'));
    }

    public function test_code_detection_ignores_sentences_phones_and_tickets(): void
    {
        $service = app(ReferralService::class);

        $this->assertSame('TT-2026-00123', $service->extractCode('TT-2026-00123'));
        $this->assertSame('ABC123', $service->extractCode('ini kodenya abc123'));
        $this->assertSame('TT/26/0099', $service->extractCode('Sudah berhasil, kode tracking TT/26/0099'));
        $this->assertNull($service->extractCode('jalan di SP3 rusak sejak tahun 2024, mohon dibantu segera ya pak'));
        $this->assertNull($service->extractCode('081234567890'));
        $this->assertNull($service->extractCode('TKT-261012-7KQ4MZ'));
        $this->assertNull($service->extractCode('terima kasih'));
    }

    public function test_follow_up_message_about_same_problem_goes_to_owner_not_new_referral(): void
    {
        $referral = $this->referLandComplaint();

        $this->postJson('/chat/pesan', ['body' => 'Formulir lahan Trans Tuntas error terus, sengketa lahan saya belum bisa dilaporkan'])->assertCreated();

        $this->assertSame(1, Referral::query()->count());
        $this->assertSame(Referral::STATUS_HELP, $referral->fresh()->status);
    }

    public function test_citizen_is_reminded_in_chat_once_after_a_day(): void
    {
        $referral = $this->referLandComplaint();

        $this->artisan('sigap:pantau-rujukan')->expectsOutput('0 warga diingatkan lewat chat.')->assertSuccessful();

        Carbon::setTestNow(now()->addHours(21));
        $this->artisan('sigap:pantau-rujukan')->expectsOutput('1 warga diingatkan lewat chat.')->assertSuccessful();
        $this->artisan('sigap:pantau-rujukan')->expectsOutput('0 warga diingatkan lewat chat.')->assertSuccessful();

        $reminder = ChatMessage::query()->where('conversation_id', $referral->conversation_id)->latest('id')->firstOrFail();
        $this->assertSame('minta_bukti', $reminder->kind());
        $this->assertStringContainsString('kode tracking', $reminder->body);
        $this->assertSame(1, ReferralEvent::query()->where('type', 'pengingat_warga')->count());
    }
}
