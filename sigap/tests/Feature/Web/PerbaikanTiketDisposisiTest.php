<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Mail\ReporterTicketMail;
use App\Models\Category;
use App\Models\ChatConversation;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\TicketReply;
use App\Models\Unit;
use App\Models\User;
use App\Services\DispositionService;
use App\Services\NotificationService;
use App\Services\TicketService;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Perbaikan alur Manajemen Tiket, disposisi, dan Input Manual
 * (docs/tur-interaktif/06-admin-tiket-disposisi.md, bagian Temuan).
 */
class PerbaikanTiketDisposisiTest extends TestCase
{
    use RefreshDatabase;

    private Unit $direktorat;

    private Unit $biro;

    private User $super;

    /** @var \ArrayObject<int, array{event: string, body: string, cta: string, to: list<int>}> */
    private \ArrayObject $sent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->direktorat = Unit::create(['code' => 'DIR-A', 'name' => 'Direktorat Penataan', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit']);
        $this->biro = Unit::create(['code' => 'BIRO-B', 'name' => 'Biro Hukum', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit']);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Super']);

        // Catat setiap notifikasi admin (lonceng/surel) tanpa mengirimnya.
        $this->sent = new \ArrayObject;
        $this->app->instance(NotificationService::class, new class($this->sent) extends NotificationService
        {
            public function __construct(private \ArrayObject $log) {}

            public function notify(?array $payload, User|iterable $recipients): void
            {
                if ($payload === null) {
                    return;
                }
                $recipients = $recipients instanceof User ? [$recipients] : $recipients;
                $ids = [];
                foreach ($recipients as $u) {
                    $ids[] = $u->id;
                }
                $this->log[] = ['event' => $payload['event'], 'body' => $payload['body'], 'cta' => $payload['cta_url'], 'to' => $ids];
            }
        });
    }

    private function ticket(array $data = []): Ticket
    {
        return app(TicketService::class)->create($data + [
            'title' => 'Sertifikat lahan belum terbit',
            'description' => 'Sertifikat lahan usaha belum terbit sejak 2019.',
            'impact' => 'sedang',
            'province' => 'Kalimantan Tengah',
            'reporter_name' => 'Budi Santoso',
        ]);
    }

    private function officer(Unit $unit, string $name = 'Andi', array $fitur = ['tiket' => 'kelola']): User
    {
        return $this->withAccess(User::factory()->admin(UserRole::AdminKawasan)->create(['name' => $name, 'unit_id' => $unit->id]), $fitur, 'unit');
    }

    private function withAccess(User $user, array $fitur, string $scope = 'semua'): User
    {
        $user->forceFill(['fitur' => $fitur, 'cakupan_tiket' => $scope])->save();

        return $user;
    }

    private function sorter(string $name = 'Petugas Layanan'): User
    {
        return $this->withAccess(User::factory()->admin(UserRole::AdminKawasan)->create(['name' => $name]), ['tiket' => 'kelola', 'disposisi' => 'kelola']);
    }

    /** @return list<array{event: string, body: string, cta: string, to: list<int>}> */
    private function sentEvent(string $event): array
    {
        return array_values(array_filter($this->sent->getArrayCopy(), fn ($n) => $n['event'] === $event));
    }

    private function manualPayload(array $extra = []): array
    {
        return $extra + [
            'sumber_laporan' => 'call_center',
            'nama' => 'Siti Aminah',
            'telepon' => '081234567890',
            'judul' => 'Jalan poros rusak berat',
            'uraian' => 'Jalan poros SP 3 rusak berat sejak Juli.',
            'provinsi' => 'Kalimantan Tengah',
            'category_id' => Category::query()->value('id'),
            'impact' => 'tinggi',
        ];
    }

    /* 9 */
    public function test_ticket_cannot_be_issued_from_closed_conversation(): void
    {
        $conversation = ChatConversation::create(['guest_token' => fake()->uuid(), 'guest_name' => 'Siti Aminah', 'closed_at' => now(), 'outcome' => 'terjawab']);

        $this->actingAs($this->super)->get("/admin/input-manual?percakapan={$conversation->id}")
            ->assertRedirect("/admin/chat?conversation={$conversation->id}")
            ->assertSessionHas('error', fn (string $m) => str_contains($m, 'sudah ditutup'));

        $this->actingAs($this->super)->post('/admin/input-manual', $this->manualPayload(['sumber_laporan' => 'live_chat', 'percakapan_id' => $conversation->id]))
            ->assertRedirect("/admin/chat?conversation={$conversation->id}")
            ->assertSessionHas('error');

        $this->assertSame(0, Ticket::count());
        $this->assertSame('terjawab', $conversation->fresh()->outcome);
        $this->assertNull($conversation->fresh()->ticket_id);
    }

    /* 10 */
    public function test_anonymous_reporter_identity_is_masked_for_view_only_admins(): void
    {
        $ticket = $this->ticket(['visibility' => 'anonim', 'reporter_phone' => '081234567890', 'reporter_email' => 'budi@example.com']);
        $lihat = $this->withAccess(User::factory()->admin(UserRole::AdminKawasan)->create(), ['tiket' => 'lihat']);

        $this->actingAs($lihat)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('ticket.pelapor', 'B*** S***')
                ->where('ticket.telepon', '08********90')
                ->where('ticket.email', 'b***@example.com')
                ->where('ticket.identitas_disamarkan', true));
        $this->actingAs($lihat)->get('/admin/tiket')
            ->assertInertia(fn (Assert $page) => $page->where('tickets.data.0.pelapor', 'B*** S***'));

        $this->actingAs($this->super)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('ticket.pelapor', 'Budi Santoso')
                ->where('ticket.telepon', '081234567890')
                ->where('ticket.email', 'budi@example.com')
                ->where('ticket.identitas_disamarkan', false));

        // Tiket publik tidak disamarkan.
        $publik = $this->ticket(['reporter_name' => 'Rina Publik']);
        $this->actingAs($lihat)->get("/admin/tiket/{$publik->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('ticket.pelapor', 'Rina Publik'));
    }

    /* 11 */
    /** Tiket baru dan tiket yang dikembalikan unit masuk ke petugas layanan dulu, bukan ke Super Admin. */
    public function test_undisposed_tickets_reach_service_officers_first(): void
    {
        $akses = ['tiket' => 'kelola', 'tiket_internal' => 'kelola', 'disposisi' => 'kelola'];
        $layanan = User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => $akses]);
        User::factory()->admin(UserRole::AdminKawasan)->create(['fitur' => ['tiket' => 'lihat']]);
        $unit = User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $this->direktorat->id]);

        $ticket = $this->ticket();
        $this->ticket(['is_internal' => true]);
        $baru = array_values(array_filter((array) $this->sent, fn ($n) => $n['event'] === 'created'));
        $this->assertSame([[$layanan->id], [$layanan->id]], array_column($baru, 'to'));

        $this->actingAs($layanan)->post("/admin/tiket/{$ticket->ticket_no}/disposisi", ['unit_id' => $this->direktorat->id])->assertSessionHasNoErrors();
        $this->actingAs($unit)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/kembalikan", ['alasan' => 'Bukan kewenangan kami.'])->assertSessionHasNoErrors();
        $kembali = collect((array) $this->sent)->firstWhere('event', 'disposisi_dikembalikan');
        $this->assertSame([$layanan->id], $kembali['to']);

        // Tanpa petugas layanan aktif, tiket tidak boleh terlewat: penerima lain diberi tahu.
        $layanan->update(['is_active' => false]);
        $this->ticket();
        $this->assertContains($this->super->id, $this->sent[count($this->sent) - 1]['to']);
    }

    public function test_status_note_stays_out_of_admin_notifications(): void
    {
        $ticket = $this->ticket();

        $this->actingAs($this->super)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'diproses', 'note' => 'CATATAN-INTERNAL'])
            ->assertSessionHasNoErrors();

        $status = $this->sentEvent('status');
        $this->assertCount(1, $status);
        $this->assertSame('Status diubah menjadi Diproses.', $status[0]['body']);
        $this->assertStringNotContainsString('CATATAN-INTERNAL', json_encode($this->sent->getArrayCopy()));
        $this->assertSame('CATATAN-INTERNAL', $ticket->histories()->latest('id')->value('note'));
    }

    /* 21 */
    public function test_rejection_requires_reason_that_reaches_reporter(): void
    {
        Mail::fake();
        $ticket = $this->ticket(['reporter_email' => 'pelapor@example.com']);

        $this->actingAs($this->super)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'ditolak'])
            ->assertSessionHasErrors('note');
        $this->assertSame(TicketStatus::Baru, $ticket->fresh()->status);

        $this->actingAs($this->super)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'ditolak', 'note' => 'Di luar kewenangan Kementerian.'])
            ->assertSessionHasNoErrors();

        $reply = TicketReply::query()->where('ticket_id', $ticket->id)->sole();
        $this->assertTrue($reply->is_public);
        $this->assertSame('Di luar kewenangan Kementerian.', $reply->body);
        $this->assertSame($this->super->id, $reply->author_id);

        $mail = Mail::queued(ReporterTicketMail::class)->last();
        $this->assertSame('Di luar kewenangan Kementerian.', $mail->payload['quote']);

        // Status lain: catatan tetap internal, tidak jadi tanggapan.
        $other = $this->ticket();
        app(TicketService::class)->changeStatus($other, TicketStatus::Diproses, $this->super, 'Hanya internal');
        $this->assertSame(0, TicketReply::query()->where('ticket_id', $other->id)->count());
    }

    /* 70 */
    public function test_reporter_mail_failure_is_recorded_and_cleared(): void
    {
        $ticket = $this->ticket(['reporter_email' => 'pelapor@example.com']);
        // SMTP tanpa server (seperti produksi tanpa pengaturan surel).
        config(['mail.mailers.rusak' => ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 1, 'timeout' => 2], 'mail.default' => 'rusak']);

        app(TicketService::class)->changeStatus($ticket, TicketStatus::Diproses, $this->super);
        $this->assertNotNull($ticket->fresh()->reporter_mail_failed_at);

        $this->actingAs($this->super)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->whereType('ticket.surel_pelapor_gagal', 'string'));

        // Pengiriman berikutnya berhasil: catatan gagal dihapus.
        config(['mail.default' => 'array']);
        (new ReporterTicketMail(['subject' => 'Uji'], $ticket->id))->to('pelapor@example.com')->send(app('mailer'));
        $this->assertNull($ticket->fresh()->reporter_mail_failed_at);

        // Job antrean gagal (semua percobaan habis).
        (new ReporterTicketMail(['subject' => 'Uji'], $ticket->id))->failed(new \RuntimeException('x'));
        $this->assertNotNull($ticket->fresh()->reporter_mail_failed_at);
    }

    /* 71 */
    public function test_view_only_unit_officer_is_told_to_ask_colleague(): void
    {
        $ticket = $this->ticket();
        app(DispositionService::class)->dispose($ticket, $this->direktorat, $this->super);
        $lihat = $this->officer($this->direktorat, 'Lihat', ['tiket' => 'lihat']);

        $this->actingAs($lihat)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('boleh_kelola', false)
                ->where('disposisi.perlu_terima', true)
                ->where('disposisi.boleh_terima', false));
        $this->actingAs($lihat)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertForbidden();
    }

    /* 72 */
    public function test_unit_officer_keeps_notes_and_review_rights_after_closing(): void
    {
        $ticket = $this->ticket();
        app(DispositionService::class)->dispose($ticket, $this->direktorat, $this->super);
        $andi = $this->officer($this->direktorat);
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima");
        app(TicketService::class)->changeStatus($ticket->refresh(), TicketStatus::Diproses, $andi);
        app(TicketService::class)->changeStatus($ticket, TicketStatus::Selesai, $andi);

        $this->actingAs($andi)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('boleh_kelola', false)
                ->where('boleh_catat', true)
                ->where('boleh_tinjau', false));

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/tanggapan", ['body' => 'Catatan sesudah selesai', 'is_public' => false])
            ->assertSessionHasNoErrors();
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/tanggapan", ['body' => 'Ke pelapor', 'is_public' => true])
            ->assertForbidden();
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'diproses'])->assertForbidden();

        // Pelapor meminta tinjau ulang: petugas unit bisa membuka kembali.
        $ticket->forceFill(['review_requested_at' => now(), 'review_reason' => Ticket::REVIEW_REQUESTED])->save();
        $this->actingAs($andi)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('boleh_tinjau', true));
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'diproses'])
            ->assertSessionHasNoErrors();

        $ticket->refresh();
        $this->assertSame(TicketStatus::Diproses, $ticket->status);
        $this->assertFalse($ticket->needsReview());
        // Disposisi unit yang sama aktif lagi; petugas bisa langsung menanggapi.
        $this->assertSame(TicketDisposition::STATUS_ACCEPTED, $ticket->activeDisposition()?->status);
        $this->assertTrue($andi->can('update', $ticket));

        // Unit lain tetap tidak boleh.
        $lain = $this->officer($this->biro, 'Lain');
        $this->actingAs($lain)->post("/admin/tiket/{$ticket->ticket_no}/tanggapan", ['body' => 'x', 'is_public' => false])->assertForbidden();
    }

    public function test_unit_officer_can_close_review_without_reopening(): void
    {
        $ticket = $this->ticket();
        app(DispositionService::class)->dispose($ticket, $this->direktorat, $this->super);
        $andi = $this->officer($this->direktorat);
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima");
        app(TicketService::class)->changeStatus($ticket->refresh(), TicketStatus::Ditolak, $andi, 'Bukan kewenangan.');
        $ticket->forceFill(['review_requested_at' => now(), 'review_reason' => Ticket::REVIEW_LOW_SCORE])->save();

        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/tinjau-ulang", ['note' => 'Sudah dikonfirmasi.'])
            ->assertSessionHas('success');
        $this->assertFalse($ticket->fresh()->needsReview());
    }

    /* 73 + 74 */
    public function test_redirect_and_withdraw_clear_assignee_and_notify_former_unit(): void
    {
        $sorter = $this->sorter();
        $ticket = $this->ticket();
        $andi = $this->officer($this->direktorat);
        $rekanBiro = $this->officer($this->biro, 'Rekan Biro');

        $this->actingAs($sorter)->post("/admin/tiket/{$ticket->ticket_no}/disposisi", ['unit_id' => $this->direktorat->id])->assertSessionHasNoErrors();
        $this->actingAs($andi)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertSessionHas('success');

        // Terima: petugas layanan yang mendisposisikan diberi tahu.
        $diterima = $this->sentEvent('disposisi_diterima');
        $this->assertCount(1, $diterima);
        $this->assertSame([$sorter->id], $diterima[0]['to']);
        $this->assertSame($andi->id, $ticket->fresh()->assignee_id);

        // Alihkan: petugas lama dilepas, unit lama diberi tahu.
        $this->actingAs($sorter)->post("/admin/tiket/{$ticket->ticket_no}/disposisi", ['unit_id' => $this->biro->id])->assertSessionHasNoErrors();
        $this->assertNull($ticket->fresh()->assignee_id);
        $dialihkan = $this->sentEvent('disposisi_dialihkan');
        $this->assertCount(1, $dialihkan);
        $this->assertSame([$andi->id], $dialihkan[0]['to']);
        $this->assertSame('/admin/tiket', $dialihkan[0]['cta']);

        // Tarik setelah diterima unit baru: petugas dilepas, unit baru diberi tahu.
        $this->actingAs($rekanBiro)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertSessionHas('success');
        $this->actingAs($sorter)->delete("/admin/tiket/{$ticket->ticket_no}/disposisi")->assertSessionHasNoErrors();
        $this->assertNull($ticket->fresh()->assignee_id);
        $ditarik = $this->sentEvent('disposisi_ditarik');
        $this->assertCount(1, $ditarik);
        $this->assertSame([$rekanBiro->id], $ditarik[0]['to']);
    }

    /* 75 */
    public function test_super_admin_does_not_get_unit_buttons(): void
    {
        $ticket = $this->ticket();
        app(DispositionService::class)->dispose($ticket, $this->direktorat, $this->super);

        $this->actingAs($this->super)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('disposisi.boleh_ubah', true)
                ->where('disposisi.boleh_terima', false)
                ->where('disposisi.boleh_kembalikan', false));
        $this->actingAs($this->super)->post("/admin/tiket/{$ticket->ticket_no}/disposisi/terima")->assertForbidden();

        // Super Admin yang memang anggota unit penerima tetap boleh.
        $this->super->forceFill(['unit_id' => $this->direktorat->id])->save();
        $this->actingAs($this->super)->get("/admin/tiket/{$ticket->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('disposisi.boleh_terima', true));
    }

    /* 76 */
    public function test_sorter_changing_status_before_disposition_is_not_assignee(): void
    {
        $sorter = $this->sorter();
        $ticket = $this->ticket();

        $this->actingAs($sorter)->post("/admin/tiket/{$ticket->ticket_no}/status", ['status' => 'verifikasi'])->assertSessionHasNoErrors();

        $this->assertSame(TicketStatus::Verifikasi, $ticket->fresh()->status);
        $this->assertNull($ticket->fresh()->assignee_id);
    }

    /* 77 + 78 + 79 */
    public function test_manual_input_records_officer_email_and_opens_new_ticket(): void
    {
        Mail::fake();

        $this->actingAs($this->super)->post('/admin/input-manual', $this->manualPayload(['email' => 'bukan-surel']))
            ->assertSessionHasErrors('email');

        $response = $this->actingAs($this->super)->post('/admin/input-manual', $this->manualPayload(['email' => ' Siti@Example.com ']));

        $ticket = Ticket::query()->sole();
        $response->assertRedirect("/admin/tiket/{$ticket->ticket_no}")->assertSessionHas('success');
        $this->assertSame('siti@example.com', $ticket->reporter_email);
        $this->assertSame('Dicatat oleh Super dari Telepon call center.', $ticket->histories()->value('note'));
        Mail::assertQueued(ReporterTicketMail::class, fn (ReporterTicketMail $m) => $m->hasTo('siti@example.com'));
    }

    public function test_manual_input_without_ticket_access_returns_to_form(): void
    {
        $penginput = $this->withAccess(User::factory()->admin(UserRole::AdminKawasan)->create(), ['input_manual' => 'kelola']);

        $this->actingAs($penginput)->post('/admin/input-manual', $this->manualPayload())
            ->assertRedirect('/admin/input-manual')
            ->assertSessionHas('success');
    }

    /* 82 */
    public function test_overdue_dispositions_have_their_own_tab(): void
    {
        $sorter = $this->sorter();
        $lewat = $this->ticket(['title' => 'Lewat tenggat']);
        $aman = $this->ticket(['title' => 'Masih aman']);
        app(DispositionService::class)->dispose($lewat, $this->direktorat, $sorter, null, now()->addDay());
        app(DispositionService::class)->dispose($aman, $this->biro, $sorter, null, now()->addDays(5));
        $this->travel(2)->days();

        $this->actingAs($sorter)->get('/admin/tiket?disposisi=lewat')
            ->assertInertia(fn (Assert $page) => $page
                ->has('tickets.data', 1)
                ->where('tickets.data.0.judul', 'Lewat tenggat')
                ->where('tab_counts.disposisi_lewat', 1)
                ->where('filters.disposisi', 'lewat'));

        $this->actingAs($sorter)->get("/admin/tiket/{$lewat->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('disposisi.riwayat.0.lewat_tenggat', true));
        $this->actingAs($sorter)->get("/admin/tiket/{$aman->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('disposisi.riwayat.0.lewat_tenggat', false));

        // Tiket yang sudah selesai tidak lagi terhitung.
        app(TicketService::class)->changeStatus($lewat, TicketStatus::Ditolak, $sorter, 'Tidak relevan.');
        $this->actingAs($sorter)->get('/admin/tiket')
            ->assertInertia(fn (Assert $page) => $page->where('tab_counts.disposisi_lewat', 0));
    }
}
