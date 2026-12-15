<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\Ticket;
use App\Models\User;
use App\Services\DuplicateTicketFinder;
use App\Services\TicketService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Deteksi dan penautan aduan duplikat (masukan kick-off 7 Desember 2026).
 */
class DuplikatTiketTest extends TestCase
{
    use RefreshDatabase;

    private function aduan(array $attrs = []): Ticket
    {
        return Ticket::factory()->create(array_merge([
            'status' => TicketStatus::Baru,
            'is_internal' => false,
            'title' => 'Jalan poros SP 2 Kurik rusak parah',
            'description' => 'Jalan poros menuju SP 2 Kurik berlubang dan tergenang banjir sejak bulan lalu, kendaraan pengangkut hasil panen tidak bisa lewat.',
            'reporter_email' => 'sari@example.test',
        ], $attrs));
    }

    public function test_finder_suggests_similar_complaint_and_skips_unrelated(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan();
        $lain = $this->aduan([
            'title' => 'Bantuan bibit sawit belum diterima',
            'description' => 'Bibit sawit yang dijanjikan untuk warga SP 5 belum dibagikan sampai sekarang.',
            'reporter_email' => 'budi@example.test',
        ]);
        $baru = $this->aduan([
            'title' => 'Jalan poros Kurik rusak',
            'description' => 'Jalan poros ke SP 2 Kurik berlubang dan banjir, kendaraan hasil panen tidak bisa lewat.',
            'reporter_email' => 'warga.lain@example.test',
        ]);

        $nomor = app(DuplicateTicketFinder::class)->candidates($baru, $admin)->map(fn ($c) => $c['ticket']->ticket_no);

        $this->assertContains($lama->ticket_no, $nomor);
        $this->assertNotContains($lain->ticket_no, $nomor);
        $this->assertNotContains($baru->ticket_no, $nomor);
    }

    public function test_same_reporter_lowers_the_text_threshold(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan(['reporter_phone' => '+62 812-3456-7890', 'reporter_email' => null]);
        $baru = $this->aduan([
            'title' => 'Menanyakan kembali soal jalan',
            'description' => 'Sudah lapor sebelumnya, jalan poros masih rusak.',
            'reporter_phone' => '081234567890',
            'reporter_email' => null,
        ]);

        $hasil = app(DuplicateTicketFinder::class)->candidates($baru, $admin)->firstWhere(fn ($c) => $c['ticket']->is($lama));

        $this->assertNotNull($hasil);
        $this->assertContains('Pelapor sama', $hasil['alasan']);
    }

    public function test_detail_page_shows_candidates(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan();
        $baru = $this->aduan(['reporter_email' => 'lain@example.test']);

        $this->actingAs($admin)->get("/admin/tiket/{$baru->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('duplikat.boleh_tautkan', true)
                ->where('duplikat.kandidat.0.nomor', $lama->ticket_no)
                ->etc());
    }

    public function test_linking_closes_ticket_and_notes_parent(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan(['status' => TicketStatus::Diproses]);
        $baru = $this->aduan();

        $this->actingAs($admin)->post("/admin/tiket/{$baru->ticket_no}/duplikat", ['induk' => mb_strtolower($lama->ticket_no)])
            ->assertSessionHasNoErrors();

        $baru->refresh();
        $this->assertSame($lama->id, $baru->duplicate_of_id);
        $this->assertSame(TicketStatus::Ditolak, $baru->status);
        // Pelapor sama: nomor tiket induk disebut di alasan penutupan.
        $this->assertDatabaseHas('ticket_replies', ['ticket_id' => $baru->id, 'is_public' => true]);
        $this->assertStringContainsString($lama->ticket_no, $baru->replies()->where('is_public', true)->value('body'));
        $this->assertDatabaseHas('ticket_replies', ['ticket_id' => $lama->id, 'is_public' => false]);

        $this->actingAs($admin)->get("/admin/tiket/{$lama->ticket_no}")
            ->assertInertia(fn (Assert $page) => $page->where('duplikat.turunan.0.nomor', $baru->ticket_no)->etc());
    }

    public function test_other_reporter_does_not_see_parent_number(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan();
        $baru = $this->aduan(['reporter_email' => 'orang.lain@example.test']);

        app(TicketService::class)->linkDuplicate($baru, $lama, $admin);

        $this->assertStringNotContainsString($lama->ticket_no, $baru->replies()->where('is_public', true)->value('body'));
    }

    public function test_duplicate_of_duplicate_points_to_root_and_self_link_is_rejected(): void
    {
        $admin = User::factory()->admin()->create();
        $induk = $this->aduan();
        $kedua = $this->aduan();
        $ketiga = $this->aduan();
        $service = app(TicketService::class);

        $service->linkDuplicate($kedua, $induk, $admin);
        $service->linkDuplicate($ketiga, $kedua->fresh(), $admin);
        $this->assertSame($induk->id, $ketiga->fresh()->duplicate_of_id);

        $this->actingAs($admin)->post("/admin/tiket/{$induk->ticket_no}/duplikat", ['induk' => $kedua->ticket_no])
            ->assertSessionHasErrors('induk');
        $this->assertNull($induk->fresh()->duplicate_of_id);
    }

    public function test_unlink_reopens_ticket(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan();
        $baru = $this->aduan();
        app(TicketService::class)->linkDuplicate($baru, $lama, $admin);

        $this->actingAs($admin)->delete("/admin/tiket/{$baru->ticket_no}/duplikat")->assertSessionHasNoErrors();

        $baru->refresh();
        $this->assertNull($baru->duplicate_of_id);
        $this->assertSame(TicketStatus::Verifikasi, $baru->status);
    }

    public function test_reopening_via_status_clears_link(): void
    {
        $admin = User::factory()->admin()->create();
        $lama = $this->aduan();
        $baru = $this->aduan();
        app(TicketService::class)->linkDuplicate($baru, $lama, $admin);

        app(TicketService::class)->changeStatus($baru->fresh(), TicketStatus::Verifikasi, $admin);

        $this->assertNull($baru->fresh()->duplicate_of_id);
    }

    public function test_view_only_staff_cannot_link(): void
    {
        $lama = $this->aduan();
        $baru = $this->aduan();
        $pemantau = User::factory()->admin(UserRole::AdminKawasan)->create();
        $pemantau->forceFill(['fitur' => ['tiket' => 'lihat']])->save();

        $this->actingAs($pemantau)->post("/admin/tiket/{$baru->ticket_no}/duplikat", ['induk' => $lama->ticket_no])
            ->assertForbidden();
        $this->assertNull($baru->fresh()->duplicate_of_id);
    }
}
