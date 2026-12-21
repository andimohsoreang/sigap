<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Events\NotificationBroadcast;
use App\Events\TicketChanged;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** Rapat 16 Des 2026: SLA dicek tiap jam + peringatan sebelum tenggat habis. */
class PeringatanSlaTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create(['role' => 'super_admin', 'email' => 'super@contoh.test']);
    }

    public function test_tickets_near_deadline_get_one_early_warning_then_overdue_warning(): void
    {
        Setting::put('ews_enabled', true);
        Setting::put('ews_warning_hours', 24);
        Event::fake([TicketChanged::class, NotificationBroadcast::class]);
        Mail::fake();
        $admin = $this->admin();

        $soon = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->addHours(5)]);
        $far = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->addDays(3)]);
        $paused = Ticket::factory()->create(['status' => TicketStatus::Ditunda, 'sla_due_at' => now()->addHours(2)]);

        $this->artisan('sigap:ews-check')->assertSuccessful();

        Event::assertDispatched(NotificationBroadcast::class, fn (NotificationBroadcast $e) => $e->payload['event'] === 'ews_segera'
            && $e->payload['tickets'] === [$soon->ticket_no]);
        $this->assertNotNull($soon->fresh()->sla_warned_at);
        $this->assertNull($far->fresh()->sla_warned_at);
        $this->assertNull($paused->fresh()->sla_warned_at);
        $this->assertSame(1, $admin->notifications()->count());
        // Keterangan waktu berbahasa Indonesia ("sisa 5 jam"), bukan "5 hours".
        $isi = $admin->notifications()->first()->data['isi'];
        $this->assertStringContainsString('jam', $isi);
        $this->assertDoesNotMatchRegularExpression('/\b(hours?|minutes?|days?)\b/', $isi);

        // Satu jam kemudian: tidak dikirim ulang.
        $this->travel(1)->hours();
        $this->artisan('sigap:ews-check')->expectsOutputToContain('Tidak ada tiket')->assertSuccessful();
        $this->assertSame(1, $admin->notifications()->count());

        // Tenggat terlewati: peringatan "lewat" dikirim sekali.
        $this->travel(5)->hours();
        $this->artisan('sigap:ews-check')->assertSuccessful();
        $this->assertSame(2, $admin->notifications()->count());
        $this->assertSame('ews', $admin->notifications()->latest('created_at')->first()->data['event']);
        $this->assertNotNull($soon->fresh()->ews_notified_at);
    }

    public function test_shifted_deadline_resets_warnings_and_zero_disables_early_warning(): void
    {
        Setting::put('ews_enabled', true);
        Setting::put('ews_warning_hours', 0);
        Event::fake([TicketChanged::class, NotificationBroadcast::class]);
        Mail::fake();
        $this->admin();

        $t = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->addHours(3)]);
        $this->artisan('sigap:ews-check')->expectsOutputToContain('Tidak ada tiket')->assertSuccessful();
        $this->assertNull($t->fresh()->sla_warned_at);

        $t->forceFill(['sla_warned_at' => now(), 'ews_notified_at' => now()])->save();
        $t->forceFill(['sla_due_at' => now()->addDays(2)])->save();
        $this->assertNull($t->fresh()->sla_warned_at);
        $this->assertNull($t->fresh()->ews_notified_at);
    }

    public function test_early_warning_setting_is_shown_and_validated(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->get('/admin/pengaturan')
            ->assertInertia(fn ($p) => $p->where('settings.ews_warning_hours', 24));

        $this->assertStringContainsString(
            "command('sigap:ews-check')->timezone(\$wib)->weekdays()->hourly()",
            file_get_contents(base_path('bootstrap/app.php')),
        );
    }

    public function test_ticket_list_tab_shows_tickets_near_deadline(): void
    {
        Setting::put('ews_warning_hours', 24);
        $admin = $this->admin();
        $soon = Ticket::factory()->create(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->addHours(5)]);
        Ticket::factory()->create(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->addDays(4)]);

        $this->actingAs($admin)->get('/admin/tiket?sla_segera=1')
            ->assertInertia(fn ($p) => $p->where('tab_counts.sla_segera', 1)
                ->has('tickets.data', 1)
                ->where('tickets.data.0.nomor', $soon->ticket_no));
    }
}
