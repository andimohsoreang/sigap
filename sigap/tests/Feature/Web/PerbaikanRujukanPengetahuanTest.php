<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\KnowledgeArticle;
use App\Models\KnowledgeSource;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\Region;
use App\Models\User;
use App\Modules\Knowledge\Ingestion\SourceIngestor;
use App\Modules\Knowledge\Retrieval\KnowledgeRetriever;
use App\Modules\Referral\ReferralService;
use App\Support\ChatSatisfaction;
use Database\Seeders\MasterSeeder;
use Database\Seeders\PortalSeeder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Perbaikan Rujukan, Basis Pengetahuan, dan Katalog Portal (tur interaktif
 * 01 dan 07, bagian Temuan).
 */
class PerbaikanRujukanPengetahuanTest extends TestCase
{
    use RefreshDatabase;

    private const PAGE = 'https://ppid.transmigrasi.go.id/faq';

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([MasterSeeder::class, PortalSeeder::class]);
        config(['services.ai.enabled' => true, 'services.ai.driver' => 'fake']);
        Carbon::setTestNow(Carbon::parse('2026-10-13 10:00', 'Asia/Jakarta'));
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Budi Santoso']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /** Admin dengan hak fitur tertentu (null = bawaan peran). */
    private function admin(?array $fitur = null, string $name = 'Rina Wulandari'): User
    {
        $user = User::factory()->admin(UserRole::AdminKawasan)->create(['region_id' => Region::query()->value('id'), 'name' => $name]);
        if ($fitur !== null) {
            $user->forceFill(['fitur' => $fitur])->save();
        }

        return $user->fresh();
    }

    private function referral(): Referral
    {
        $this->postJson('/chat/mulai', ['nama' => 'Siti Aminah', 'provinsi' => 'Kalimantan Barat'])->assertCreated();
        $conversation = ChatConversation::query()->latest('id')->firstOrFail();
        $referrals = app(ReferralService::class);
        $referral = $referrals->create(Portal::query()->where('code', 'trans-tuntas')->firstOrFail(), $conversation, 'Sengketa batas lahan di SP2');
        $referrals->sendCard($referral->load(['portal', 'assignee', 'ticket']), $conversation);
        $this->flushSession();

        return Referral::query()->latest('id')->firstOrFail();
    }

    // ---- Rujukan -------------------------------------------------------

    public function test_view_only_admin_cannot_list_or_open_other_officers_referrals(): void
    {
        $referral = $this->referral();
        $viewer = $this->admin(['rujukan' => 'lihat']);

        $this->actingAs($viewer)->get('/admin/rujukan?milik=semua&tab=semua')->assertInertia(fn (Assert $page) => $page
            ->where('milik', 'saya')
            ->has('referrals', 0)
            ->where('board', null));
        $this->actingAs($viewer)->get("/admin/rujukan?rujukan={$referral->code}")->assertInertia(fn (Assert $page) => $page->where('active', null));

        // Kelola tetap melihat semua.
        $this->actingAs($this->admin(['rujukan' => 'kelola'], 'Kelola'))->get('/admin/rujukan?milik=semua&tab=semua')
            ->assertInertia(fn (Assert $page) => $page->where('milik', 'semua')->has('referrals', 1));
    }

    public function test_only_owner_or_manager_can_message_or_note_the_citizen(): void
    {
        $referral = $this->referral();
        $viewer = $this->admin(['rujukan' => 'lihat']);

        $this->actingAs($viewer)->post("/admin/rujukan/{$referral->code}/pesan", ['pesan' => 'Halo, ada kendala?'])->assertForbidden();
        $this->actingAs($viewer)->post("/admin/rujukan/{$referral->code}/catatan", ['catatan' => 'Sudah ditelepon'])->assertForbidden();
        $this->assertSame(0, ChatMessage::query()->where('sender_type', 'admin')->count());

        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/pesan", ['pesan' => 'Halo, ada kendala?'])->assertSessionHas('success');
        $this->assertSame(1, ChatMessage::query()->where('sender_type', 'admin')->count());
    }

    public function test_actions_on_closed_referral_are_refused(): void
    {
        $referral = $this->referral();
        $referral->forceFill(['status' => Referral::STATUS_DONE, 'closed_at' => now()])->save();
        $due = $referral->follow_up_due_at;
        $colleague = $this->admin();

        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/catatan", ['catatan' => 'Catatan terlambat'])->assertSessionHas('error');
        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/pesan", ['pesan' => 'Halo lagi'])->assertSessionHas('error');
        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/alihkan", ['admin_id' => $colleague->id])->assertSessionHas('error');

        $referral->refresh();
        $this->assertSame($this->super->id, $referral->assigned_to);
        $this->assertEquals($due, $referral->follow_up_due_at);
        $this->assertSame(0, ChatMessage::query()->where('sender_type', 'admin')->count());
    }

    public function test_replying_to_help_request_moves_referral_back_to_waiting(): void
    {
        $referral = $this->referral();
        $this->post("/rujukan/{$referral->token}/bantuan", ['pesan' => 'Formulir tidak bisa dikirim'])->assertRedirect();
        $this->assertTrue($referral->fresh()->needsAction());

        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/pesan", ['pesan' => 'Coba muat ulang halaman portal.'])->assertSessionHas('success');

        $referral->refresh();
        $this->assertSame(Referral::STATUS_REFERRED, $referral->status);
        $this->assertFalse($referral->needsAction());
        $this->actingAs($this->super)->get('/admin/rujukan?tab=menunggu')->assertInertia(fn (Assert $page) => $page->has('referrals', 1));
    }

    public function test_reassigning_moves_the_open_chat_to_the_new_owner(): void
    {
        $referral = $this->referral();
        $conversation = $referral->conversation;
        $conversation->forceFill(['handled_by' => ChatConversation::HANDLED_STAFF, 'assigned_to' => $this->super->id])->save();
        $colleague = $this->admin();

        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/alihkan", ['admin_id' => $colleague->id])->assertSessionHas('success');

        $this->assertSame($colleague->id, $conversation->fresh()->assigned_to);
    }

    public function test_server_side_search_finds_referrals_outside_the_visible_list(): void
    {
        $referral = $this->referral();
        Referral::query()->whereKey($referral->id)->update(['citizen_name' => 'Siti Aminah 50%']);

        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q=aminah')->assertInertia(fn (Assert $page) => $page
            ->where('q', 'aminah')
            ->has('referrals', 1));
        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q='.strtolower($referral->code))->assertInertia(fn (Assert $page) => $page->has('referrals', 1));
        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q=tuntas')->assertInertia(fn (Assert $page) => $page->has('referrals', 1));
        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q=tidak-ada')->assertInertia(fn (Assert $page) => $page->has('referrals', 0));
        // Wildcard dari pengguna diperlakukan sebagai huruf biasa.
        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q=%25')->assertInertia(fn (Assert $page) => $page->has('referrals', 1));
        $this->actingAs($this->super)->get('/admin/rujukan?tab=semua&q=_x')->assertInertia(fn (Assert $page) => $page->has('referrals', 0));
    }

    public function test_officer_and_citizen_proof_forms_use_the_same_rule(): void
    {
        $referral = $this->referral();

        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/berhasil", ['bukti' => '<script>'])->assertSessionHasErrors('bukti');
        $this->assertTrue($referral->fresh()->isOpen());
        $this->actingAs($this->super)->post("/admin/rujukan/{$referral->code}/berhasil", ['bukti' => 'TT-2026/001 #2'])->assertSessionHas('success');
    }

    public function test_confirmed_referral_asks_chat_satisfaction_once(): void
    {
        $referral = $this->referral();

        $this->post("/rujukan/{$referral->token}/berhasil", ['bukti' => 'TT-2026-00123'])->assertSessionHas('success');

        $cards = ChatMessage::query()->where('conversation_id', $referral->conversation_id)->where('meta->kind', ChatSatisfaction::KIND)->count();
        $this->assertSame(1, $cards);

        // Sudah menilai setelah rujukan dibuat → rujukan kedua tidak bertanya lagi.
        $referral->conversation->forceFill(['csat' => 4, 'csat_at' => now()->addMinute()])->save();
        ChatMessage::query()->where('meta->kind', ChatSatisfaction::KIND)->get()->each(fn (ChatMessage $m) => $m->forceFill(['meta' => [...$m->meta, 'nilai' => 4]])->save());
        $second = app(ReferralService::class)->create($referral->portal, $referral->conversation, 'Aduan kedua');
        $second->forceFill(['created_at' => now()->subMinute()])->save();
        app(ReferralService::class)->confirm($second->fresh(), 'TT-2');
        $this->assertSame(1, ChatMessage::query()->where('meta->kind', ChatSatisfaction::KIND)->count());
    }

    // ---- Halaman rujukan warga ----------------------------------------

    public function test_citizen_page_always_offers_portal_with_chat_label_and_quiet_help_confirmation(): void
    {
        Portal::query()->where('code', 'trans-tuntas')->update(['is_reachable' => false, 'action_label' => null]);
        $referral = $this->referral();
        $portal = $referral->portal->fresh();

        // Portal tidak dapat diakses tetap dirujuk (bukan diteruskan ke petugas).
        $this->assertSame(Referral::STATUS_REFERRED, $referral->status);

        $this->get("/rujukan/{$referral->token}")->assertInertia(fn (Assert $page) => $page
            ->where('portal.tombol', $portal->card()['tombol'])
            ->where('portal.tombol', 'Buka Trans Tuntas')
            ->where('portal.url', $portal->destination())
            ->where('portal.tersedia', false));

        // Satu konfirmasi saja: pita di halaman, tanpa pesan kilat.
        $this->post("/rujukan/{$referral->token}/bantuan", ['pesan' => 'Formulir tidak bisa dikirim', 'kontak' => '0812-3456-7890'])
            ->assertRedirect("/rujukan/{$referral->token}")
            ->assertSessionMissing('success');
    }

    public function test_referral_contact_uses_the_chat_rule(): void
    {
        $referral = $this->referral();

        foreach (['12345678', '+1 555 0100 22', 'bukan-kontak'] as $bad) {
            $this->post("/rujukan/{$referral->token}/bantuan", ['pesan' => 'Ada kendala', 'kontak' => $bad])
                ->assertSessionHasErrors(['kontak' => 'Masukkan nomor WhatsApp (08…) atau alamat surel yang valid.']);
        }
        $this->post("/rujukan/{$referral->token}/bantuan", ['pesan' => 'Ada kendala', 'kontak' => 'siti@contoh.id'])->assertSessionHasNoErrors();
        $this->assertSame('siti@contoh.id', $referral->fresh()->contact);
    }

    // ---- Katalog Portal ------------------------------------------------

    public function test_portal_check_treats_404_as_unreachable_and_view_only_does_not_save(): void
    {
        $portal = Portal::query()->where('code', 'sipukat')->firstOrFail();
        $portal->forceFill(['is_reachable' => true, 'last_status' => 200])->save();
        $viewer = $this->admin(['portal' => 'lihat']);

        Http::fake(['sipukat.transmigrasi.go.id/*' => Http::response('', 404)]);
        $this->actingAs($viewer)->post("/admin/portal/{$portal->id}/cek")->assertSessionHas('error');
        $this->assertTrue($portal->fresh()->is_reachable, 'Lihat tidak menyimpan hasil cek');
        $this->assertSame(200, $portal->fresh()->last_status);

        $this->actingAs($this->super)->post("/admin/portal/{$portal->id}/cek")->assertSessionHas('error');
        $this->assertFalse($portal->fresh()->is_reachable);
        $this->assertSame(404, $portal->fresh()->last_status);
    }

    public function test_portal_behind_login_still_counts_as_reachable(): void
    {
        $portal = Portal::query()->where('code', 'sipukat')->firstOrFail();
        Http::fake(['sipukat.transmigrasi.go.id/*' => Http::response('', 403)]);

        $this->actingAs($this->super)->post("/admin/portal/{$portal->id}/cek")->assertSessionHas('success');
        $this->assertTrue($portal->fresh()->is_reachable);
    }

    // ---- Basis Pengetahuan ---------------------------------------------

    public function test_new_site_is_not_used_by_assistant_until_a_reviewer_approves_it(): void
    {
        Queue::fake();
        $writer = $this->admin(['pengetahuan' => 'kelola']);

        $this->actingAs($writer)->post('/admin/pengetahuan/sumber', ['url' => self::PAGE])->assertRedirect();
        $source = KnowledgeSource::query()->sole();
        $this->assertFalse($source->isApproved());

        Http::fake([self::PAGE => Http::response('<html><body><main><h2>Batas usia</h2><p>Calon transmigran berusia 19 sampai 53 tahun pada saat mendaftar di dinas kabupaten.</p></main></body></html>', 200, ['Content-Type' => 'text/html'])]);
        app(SourceIngestor::class)->sync($source);
        $this->assertGreaterThan(0, $source->fresh()->passages_count);
        $this->assertEmpty(app(KnowledgeRetriever::class)->passages('batas usia calon transmigran'));

        // Penulis tanpa hak terbit tidak dapat menyetujui sendiri.
        $this->actingAs($writer)->post("/admin/pengetahuan/sumber/{$source->id}/setujui")->assertForbidden();

        // Peninjau melihatnya di antrean tinjau, lalu menyetujui.
        $reviewer = $this->admin(['terbitkan_pengetahuan' => 'kelola'], 'Peninjau');
        $this->actingAs($reviewer)->get('/admin/pengetahuan/tinjau')->assertInertia(fn (Assert $page) => $page
            ->has('sources', 1)
            ->where('sources.0.id', $source->id));
        $this->actingAs($reviewer)->post("/admin/pengetahuan/sumber/{$source->id}/setujui")->assertSessionHas('success');

        $source->refresh();
        $this->assertTrue($source->isApproved());
        $this->assertSame($reviewer->id, $source->approved_by);
        $this->assertNotEmpty(app(KnowledgeRetriever::class)->passages('batas usia calon transmigran'));
        $this->assertDatabaseHas('activity_logs', ['action' => 'knowledge.source_approved', 'user_id' => $reviewer->id]);
    }

    public function test_publish_and_return_only_from_awaiting_review(): void
    {
        $draft = KnowledgeArticle::create(['title' => 'Draf', 'body' => 'Isi artikel draf yang cukup panjang.', 'status' => KnowledgeArticle::STATUS_DRAFT]);
        $published = KnowledgeArticle::create(['title' => 'Terbit', 'body' => 'Isi artikel terbit yang cukup panjang.', 'status' => KnowledgeArticle::STATUS_PUBLISHED]);

        $this->actingAs($this->super)->post("/admin/pengetahuan/{$draft->id}/terbitkan")->assertSessionHas('error');
        $this->assertSame(KnowledgeArticle::STATUS_DRAFT, $draft->fresh()->status);
        $this->actingAs($this->super)->post("/admin/pengetahuan/{$published->id}/kembalikan")->assertSessionHas('error');
        $this->assertSame(KnowledgeArticle::STATUS_PUBLISHED, $published->fresh()->status);
    }

    public function test_return_note_reaches_the_author_and_stays_on_the_article_until_resubmitted(): void
    {
        $author = $this->admin(['pengetahuan' => 'kelola'], 'Penulis');
        $this->actingAs($author)->post('/admin/pengetahuan', [
            'title' => 'Berapa lama masa keberatan?',
            'body' => 'Masa keberatan 30 hari sejak informasi diterima.',
            'status' => 'terbit',
        ])->assertSessionHas('success', 'Artikel disimpan dan menunggu persetujuan peninjau sebelum dipakai AI.');
        $article = KnowledgeArticle::query()->sole();
        $this->assertSame(KnowledgeArticle::STATUS_REVIEW, $article->status);

        $this->actingAs($this->super)->post("/admin/pengetahuan/{$article->id}/kembalikan", ['catatan' => 'Di sumber 30 hari kerja, bukan 30 hari'])
            ->assertSessionHas('success');

        $this->assertSame('Di sumber 30 hari kerja, bukan 30 hari', $article->fresh()->review_note);
        $notice = $author->notifications()->sole();
        $this->assertSame('Artikel perlu diperbaiki', $notice->data['judul']);
        $this->assertStringContainsString('30 hari kerja', $notice->data['isi']);
        $this->assertSame(0, $this->super->notifications()->count());

        $this->actingAs($author)->get('/admin/pengetahuan')->assertInertia(fn (Assert $page) => $page
            ->where('articles.0.review_note', 'Di sumber 30 hari kerja, bukan 30 hari'));

        // Diajukan lagi → catatan hilang.
        $this->actingAs($author)->put("/admin/pengetahuan/{$article->id}", [
            'title' => 'Berapa lama masa keberatan?',
            'body' => 'Masa keberatan 30 hari kerja sejak informasi diterima.',
            'status' => 'terbit',
        ]);
        $this->assertNull($article->fresh()->review_note);
    }

    public function test_overdue_review_date_reminds_the_author_once(): void
    {
        $author = $this->admin(['pengetahuan' => 'kelola'], 'Penulis');
        $article = KnowledgeArticle::create([
            'title' => 'Syarat peserta',
            'body' => 'Isi artikel terbit yang cukup panjang.',
            'status' => KnowledgeArticle::STATUS_PUBLISHED,
            'review_at' => now()->subDays(2)->toDateString(),
            'created_by' => $author->id,
        ]);
        KnowledgeArticle::create(['title' => 'Belum jatuh tempo', 'body' => 'Isi artikel lain.', 'status' => 'terbit', 'review_at' => now()->addDays(5)->toDateString(), 'created_by' => $author->id]);

        $this->artisan('sigap:pengingat-tinjau-pengetahuan')->expectsOutput('1 artikel lewat tanggal tinjau ulang.')->assertSuccessful();
        $this->artisan('sigap:pengingat-tinjau-pengetahuan')->expectsOutput('0 artikel lewat tanggal tinjau ulang.')->assertSuccessful();
        $this->assertSame(1, $author->notifications()->count());
        $this->assertSame('Artikel perlu ditinjau ulang', $author->notifications()->first()->data['judul']);

        // Tanggal tinjau baru yang lewat lagi → diingatkan lagi.
        $article->update(['review_at' => now()->addDay()->toDateString()]);
        Carbon::setTestNow(now()->addDays(3));
        $this->artisan('sigap:pengingat-tinjau-pengetahuan')->expectsOutput('1 artikel lewat tanggal tinjau ulang.')->assertSuccessful();
    }

    public function test_reviewer_without_knowledge_view_access_can_still_review(): void
    {
        $reviewer = $this->admin(['terbitkan_pengetahuan' => 'kelola'], 'Peninjau');
        KnowledgeArticle::create(['title' => 'Ditinjau', 'body' => 'Isi artikel ditinjau.', 'status' => KnowledgeArticle::STATUS_REVIEW]);

        $this->actingAs($reviewer)->get('/admin/pengetahuan/tinjau')->assertOk();
        $this->actingAs($reviewer)->get('/admin/pengetahuan')->assertForbidden();
    }

    // ---- Jadwal --------------------------------------------------------

    public function test_schedules_follow_jakarta_time(): void
    {
        $events = collect(app(Schedule::class)->events());
        foreach (['sigap:pantau-rujukan', 'sigap:sinkron-sumber', 'sigap:cek-portal', 'sigap:ews-check', 'sigap:sync-channels', 'sigap:pengingat-tinjau-pengetahuan'] as $command) {
            $event = $events->first(fn ($e) => str_contains((string) $e->command, $command));
            $this->assertNotNull($event, $command);
            $this->assertSame('Asia/Jakarta', (string) $event->timezone, $command);
        }
    }
}
