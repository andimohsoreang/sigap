<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Models\Ticket;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Status Ditunda: wajib alasan & perkiraan, SLA berhenti selama ditunda,
 * tenggat bergeser saat dilanjutkan, dan pengingat bila perkiraan lewat.
 */
class TiketDitundaTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    private function ticket(): Ticket
    {
        return Ticket::factory()->create([
            'status' => TicketStatus::Diproses,
            'sla_due_at' => now()->addDays(2),
        ]);
    }

    public function test_ditunda_wajib_alasan_dan_perkiraan(): void
    {
        $t = $this->ticket();

        $this->actingAs($this->admin)
            ->post("/admin/tiket/{$t->ticket_no}/status", ['status' => 'ditunda'])
            ->assertSessionHasErrors(['pause_reason', 'resume_eta']);

        $this->actingAs($this->admin)
            ->post("/admin/tiket/{$t->ticket_no}/status", ['status' => 'ditunda', 'pause_reason' => 'Menunggu data kabupaten', 'resume_eta' => now()->subDay()->toDateString()])
            ->assertSessionHasErrors(['resume_eta']);

        $this->assertSame(TicketStatus::Diproses, $t->fresh()->status);
    }

    public function test_ditunda_menghentikan_sla_lalu_menggeser_tenggat_saat_dilanjutkan(): void
    {
        Carbon::setTestNow('2026-12-21 09:00:00');
        $t = $this->ticket();
        $due = $t->sla_due_at->copy();

        $this->actingAs($this->admin)
            ->post("/admin/tiket/{$t->ticket_no}/status", [
                'status' => 'ditunda',
                'pause_reason' => 'Menunggu hasil pengukuran BPN',
                'resume_eta' => '2026-12-28',
            ])
            ->assertSessionHasNoErrors();

        $t->refresh();
        $this->assertSame(TicketStatus::Ditunda, $t->status);
        $this->assertSame('Menunggu hasil pengukuran BPN', $t->pause_reason);
        $this->assertTrue($t->status->isOpen());
        $this->assertFalse($t->status->slaRunning());
        // Pelapor diberi tahu lewat tanggapan publik.
        $this->assertDatabaseHas('ticket_replies', ['ticket_id' => $t->id, 'is_public' => true]);

        // Lewat tenggat asli saat ditunda: tidak dihitung terlambat.
        Carbon::setTestNow('2026-12-24 09:00:00');
        $this->assertFalse($t->fresh()->isOverdue());
        $this->actingAs($this->admin)->get('/admin/tiket?ews=1')->assertInertia(fn ($p) => $p->where('tickets.meta.total', 0));

        $this->actingAs($this->admin)
            ->post("/admin/tiket/{$t->ticket_no}/status", ['status' => 'diproses'])
            ->assertSessionHasNoErrors();

        $t->refresh();
        $this->assertSame(TicketStatus::Diproses, $t->status);
        $this->assertNull($t->paused_at);
        $this->assertSame(3 * 86400, $t->paused_seconds);
        $this->assertSame($due->copy()->addDays(3)->toIso8601String(), $t->sla_due_at->toIso8601String());
        Carbon::setTestNow();
    }

    public function test_pengingat_tunda_jatuh_tempo_dikirim_sekali(): void
    {
        Carbon::setTestNow('2026-12-21 09:00:00');
        $t = $this->ticket();
        $this->actingAs($this->admin)->post("/admin/tiket/{$t->ticket_no}/status", [
            'status' => 'ditunda', 'pause_reason' => 'Menunggu dokumen', 'resume_eta' => '2026-12-22',
        ]);

        Carbon::setTestNow('2026-12-23 08:00:00');
        $this->assertTrue($t->fresh()->isPauseOverdue());
        $this->actingAs($this->admin)->get('/admin/tiket?tunda_lewat=1')->assertInertia(fn ($p) => $p->where('tickets.meta.total', 1)->where('tab_counts.tunda_lewat', 1));

        $this->artisan('cc:tunda-jatuh-tempo')->assertSuccessful();
        $this->assertNotNull($t->fresh()->resume_reminded_at);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $this->admin->id]);
        $count = \DB::table('notifications')->count();

        $this->artisan('cc:tunda-jatuh-tempo')->assertSuccessful();
        $this->assertSame($count, \DB::table('notifications')->count());
        Carbon::setTestNow();
    }
}
