<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Enums\TicketVisibility;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\TicketHistory;
use App\Models\TicketReply;
use App\Models\User;
use App\Services\PublicChannels;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Kode akses untuk tiket Rahasia dan laporan internal, validasi server
 * formulir publik/internal, dan isian otomatis akun warga.
 */
class PengaduanKodeAksesTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, mixed> */
    private function publicPayload(array $override = []): array
    {
        return $override + [
            'nik' => '3273010101900001',
            'nama' => 'Budi Santoso',
            'judul' => 'Jalan rusak',
            'uraian' => 'Jalan poros desa rusak berat sejak Januari.',
            'impact' => 'sedang',
            'provinsi' => 'Jawa Barat',
            'visibility' => 'publik',
            'agree' => '1',
        ];
    }

    /** @return array<string, mixed> */
    private function internalPayload(array $override = []): array
    {
        return $override + [
            'nip' => '199001012015011001',
            'nama' => 'Pegawai Web',
            'unit' => 'Lainnya',
            'kontak' => '08123456789',
            'kategori' => 'Internet / Jaringan',
            'urgensi' => 'Tinggi',
            'lokasi' => 'Gedung A Lantai 2',
            'deskripsi' => 'Jaringan internet terputus sejak pagi',
        ];
    }

    // ---- #19 Rahasia + kode akses -------------------------------------

    public function test_rahasia_guest_gets_access_code_and_can_track_only_with_it(): void
    {
        $response = $this->post('/pengaduan/baru', $this->publicPayload(['visibility' => 'rahasia']));

        $ticket = Ticket::query()->sole();
        $response->assertRedirect('/lacak/'.$ticket->ticket_no.'?kode='.$ticket->lookup_token)
            ->assertSessionHas('success', fn (string $m) => str_contains($m, $ticket->lookup_token));

        $this->get('/lacak/'.$ticket->ticket_no)
            ->assertInertia(fn (Assert $p) => $p->where('ticket', false));
        $this->get('/lacak/'.$ticket->ticket_no.'?kode=SALAH123')
            ->assertInertia(fn (Assert $p) => $p->where('ticket', false));
        $this->get('/lacak/'.$ticket->ticket_no.'?kode='.strtolower($ticket->lookup_token))
            ->assertInertia(fn (Assert $p) => $p->where('ticket.nomor', $ticket->ticket_no)->where('ticket.pelapor', 'Anonim'));

        // Asisten/API tanpa kode tetap tidak menemukan tiket Rahasia.
        $this->getJson('/api/v1/tiket/'.$ticket->ticket_no)->assertNotFound();
    }

    public function test_rahasia_guest_can_open_and_submit_survey_with_access_code(): void
    {
        $ticket = Ticket::factory()->create(['visibility' => TicketVisibility::Rahasia, 'status' => TicketStatus::Selesai]);

        $this->get('/lacak/'.$ticket->ticket_no.'/survei')->assertRedirect('/lacak');
        $this->get('/lacak/'.$ticket->ticket_no.'/survei?kode='.$ticket->lookup_token)
            ->assertInertia(fn (Assert $p) => $p->component('public/survei')
                ->where('kode', $ticket->lookup_token)
                ->where('boleh_isi', true));

        $this->assertStringContainsString('?kode='.$ticket->lookup_token, $ticket->surveyUrl());
    }

    // ---- #25 / #26 validasi server --------------------------------------

    public function test_public_form_requires_consent_and_province_server_side(): void
    {
        $payload = $this->publicPayload();
        unset($payload['agree'], $payload['provinsi']);

        $this->post('/pengaduan/baru', $payload)->assertSessionHasErrors(['agree', 'provinsi']);
        $this->post('/pengaduan/baru', $this->publicPayload(['agree' => '0']))->assertSessionHasErrors('agree');
        $this->assertDatabaseCount('tickets', 0);

        // API lama tetap boleh tanpa provinsi/persetujuan.
        $this->postJson('/api/v1/pengaduan', $payload)->assertCreated();
    }

    // ---- #27 isian otomatis akun warga ----------------------------------

    public function test_logged_in_warga_form_is_prefilled_and_ticket_uses_account_identity(): void
    {
        $warga = User::factory()->create(['role' => 'warga', 'nik' => '3171999988887777', 'name' => 'Siti Akun']);

        $this->actingAs($warga)->get('/pengaduan/baru')
            ->assertInertia(fn (Assert $p) => $p->where('akun.nama', 'Siti Akun')
                ->where('akun.nik', fn (string $nik) => $nik !== '3171999988887777' && str_starts_with($nik, '3171')));

        $this->actingAs($warga)->post('/pengaduan/baru', $this->publicPayload(['nik' => '', 'nama' => 'Nama Lain']))
            ->assertSessionHasNoErrors();

        $ticket = Ticket::query()->sole();
        $this->assertSame($warga->id, $ticket->reporter_id);
        $this->assertSame('3171999988887777', $ticket->reporter_nik);
        $this->assertSame('Siti Akun', $ticket->reporter_name);
    }

    public function test_guest_form_has_no_account_prefill(): void
    {
        $this->get('/pengaduan/baru')->assertInertia(fn (Assert $p) => $p->where('akun', null)->where('internal_aktif', true));
    }

    // ---- #28 laporan internal + kode akses ------------------------------

    public function test_internal_report_returns_number_and_code_and_tracks_limited_info_only_with_code(): void
    {
        $response = $this->post('/pengaduan/internal', $this->internalPayload());

        $ticket = Ticket::query()->sole();
        $this->assertTrue($ticket->is_internal);
        $response->assertRedirect('/lacak/'.$ticket->ticket_no.'?kode='.$ticket->lookup_token)
            ->assertSessionHas('success', fn (string $m) => str_contains($m, $ticket->ticket_no) && str_contains($m, $ticket->lookup_token));

        $this->get('/lacak/'.$ticket->ticket_no)->assertInertia(fn (Assert $p) => $p->where('ticket', false));
        $this->get('/lacak/'.$ticket->ticket_no.'?kode=SALAH123')->assertInertia(fn (Assert $p) => $p->where('ticket', false));

        $this->get('/lacak/'.$ticket->ticket_no.'?kode='.$ticket->lookup_token)
            ->assertInertia(fn (Assert $p) => $p->where('ticket.nomor', $ticket->ticket_no)
                ->where('ticket.is_internal', true)
                ->where('ticket.status', 'baru')
                ->where('ticket.pelapor', null)
                ->where('ticket.deskripsi', '')
                ->where('ticket.kawasan', null)
                ->has('ticket.riwayat'));

        $page = $this->get('/lacak/'.$ticket->ticket_no.'?kode='.$ticket->lookup_token)->getContent();
        $this->assertStringNotContainsString('Pegawai Web', $page);
        $this->assertStringNotContainsString('199001012015011001', $page);
        $this->assertStringNotContainsString('Jaringan internet terputus', $page);
    }

    public function test_internal_ticket_never_reachable_via_api_or_survey_even_with_code(): void
    {
        $ticket = Ticket::factory()->internal()->create(['status' => TicketStatus::Selesai]);

        $this->getJson('/api/v1/tiket/'.$ticket->ticket_no.'?kode='.$ticket->lookup_token)->assertNotFound();
        $this->get('/lacak/'.$ticket->ticket_no.'/survei?kode='.$ticket->lookup_token)->assertRedirect('/lacak');
    }

    // ---- #34 kanal internal ditutup -------------------------------------

    public function test_internal_form_is_closed_when_channel_disabled(): void
    {
        Setting::put(PublicChannels::KEY, ['internal' => ['aktif' => false]]);

        $this->get('/pengaduan/internal')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('public/formulir-internal')->where('tutup', true));
        $this->post('/pengaduan/internal', $this->internalPayload())->assertRedirect('/pengaduan/internal');
        $this->get('/pengaduan/baru')->assertInertia(fn (Assert $p) => $p->where('internal_aktif', false));

        $this->assertDatabaseCount('tickets', 0);
    }

    // ---- #35 unit & kategori dari daftar --------------------------------

    public function test_internal_form_rejects_unit_and_category_outside_lists(): void
    {
        $this->post('/pengaduan/internal', $this->internalPayload(['unit' => 'Unit Karangan', 'kategori' => 'Bebas']))
            ->assertSessionHasErrors(['unit', 'kategori']);

        $this->assertDatabaseCount('tickets', 0);
    }

    // ---- #44 tiket ditolak di Lacak -------------------------------------

    public function test_rejected_ticket_shows_public_staff_reply_as_reason_but_never_status_note(): void
    {
        $admin = User::factory()->admin()->create();
        $ticket = Ticket::factory()->create(['status' => TicketStatus::Ditolak]);
        TicketHistory::create([
            'ticket_id' => $ticket->id, 'from_status' => 'baru', 'to_status' => 'ditolak',
            'actor_id' => $admin->id, 'note' => 'CATATAN-INTERNAL',
        ]);
        TicketReply::create(['ticket_id' => $ticket->id, 'author_id' => $admin->id, 'body' => 'Di luar kewenangan kementerian.', 'is_public' => true]);

        $this->get('/lacak/'.$ticket->ticket_no)
            ->assertInertia(fn (Assert $p) => $p->where('ticket.alasan_tolak', 'Di luar kewenangan kementerian.'));
        $this->assertStringNotContainsString('CATATAN-INTERNAL', $this->get('/lacak/'.$ticket->ticket_no)->getContent());
    }

    // ---- #69 survei tiket berakun ---------------------------------------

    public function test_survey_flags_when_logged_in_with_a_different_account(): void
    {
        $owner = User::factory()->create(['role' => 'warga']);
        $other = User::factory()->create(['role' => 'warga']);
        $ticket = Ticket::factory()->forReporter($owner)->create(['status' => TicketStatus::Selesai]);

        $this->get('/lacak/'.$ticket->ticket_no.'/survei')
            ->assertInertia(fn (Assert $p) => $p->where('boleh_isi', false)->where('masuk_akun_lain', false));
        $this->actingAs($other)->get('/lacak/'.$ticket->ticket_no.'/survei')
            ->assertInertia(fn (Assert $p) => $p->where('boleh_isi', false)->where('masuk_akun_lain', true));
    }
}
