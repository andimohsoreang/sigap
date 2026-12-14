<?php

namespace Tests\Feature\Web;

use App\Enums\TicketStatus;
use App\Models\Ticket;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Data matriks publik di halaman Peta Wilayah. */
class PetaMatriksTest extends TestCase
{
    use RefreshDatabase;

    private function tiket(array $atribut): Ticket
    {
        return Ticket::factory()->create($atribut + ['province' => 'Papua Selatan', 'source' => null, 'channel_id' => null]);
    }

    public function test_ringkasan_nasional_hanya_menghitung_tiket_publik(): void
    {
        $masuk = Carbon::parse('2026-12-01 08:00');
        // Selesai tepat waktu: 24 jam.
        $this->tiket(['status' => TicketStatus::Selesai, 'created_at' => $masuk, 'resolved_at' => $masuk->copy()->addHours(24), 'sla_due_at' => $masuk->copy()->addDays(3)]);
        // Selesai lewat tenggat: 96 jam.
        $this->tiket(['status' => TicketStatus::Selesai, 'created_at' => $masuk, 'resolved_at' => $masuk->copy()->addHours(96), 'sla_due_at' => $masuk->copy()->addDays(2)]);
        // Berjalan dan sudah lewat tenggat (EWS).
        $this->tiket(['status' => TicketStatus::Diproses, 'sla_due_at' => now()->subDay(), 'province' => 'Aceh']);
        // Tiket internal tidak boleh terhitung.
        Ticket::factory()->internal()->create(['status' => TicketStatus::Selesai, 'resolved_at' => now()]);

        $this->get('/peta')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/peta')
            ->where('pilihan', null)
            ->where('matriks.total', 3)
            ->where('matriks.ews', 1)
            ->where('matriks.status', fn ($rows) => collect($rows)->firstWhere('key', 'selesai')['total'] === 2)
            ->where('matriks.kanal.0.key', 'web')
            ->where('matriks.kanal.0.total', 3)
            ->where('matriks.penyelesaian.semua.jam', 60)
            ->where('matriks.penyelesaian.semua.jumlah', 2)
            ->where('matriks.penyelesaian.tepat_waktu.jam', 24)
            ->where('matriks.penyelesaian.lewat_tenggat.jam', 96)
        );
    }

    public function test_provinsi_menyaring_data_dan_provinsi_asing_diabaikan(): void
    {
        $this->tiket(['status' => TicketStatus::Baru]);
        $this->tiket(['status' => TicketStatus::Baru, 'province' => 'Aceh']);

        $this->get('/peta?provinsi=Aceh')->assertInertia(fn (Assert $page) => $page
            ->where('pilihan', 'Aceh')
            ->where('matriks.total', 1)
        );

        $this->get('/peta?provinsi=Bukan%20Provinsi')->assertInertia(fn (Assert $page) => $page
            ->where('pilihan', null)
            ->where('matriks.total', 2)
        );
    }
}
