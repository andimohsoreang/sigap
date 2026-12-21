<?php

namespace App\Modules\WhatsApp;

use App\Enums\TicketStatus;
use App\Models\ChatConversation;
use App\Models\Ticket;
use App\Models\User;
use App\Models\WhatsAppImport;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Support\WhatsAppSettings;

/**
 * Data kanal WhatsApp untuk panel petugas: Pesan Masuk (percakapan) dan
 * "Kartu WhatsApp" di detail tiket untuk unit penerima disposisi.
 */
final class WhatsAppPresenter
{
    public function __construct(
        private readonly ReporterRegistration $registration,
        private readonly WhatsAppTicket $tickets,
        private readonly WhatsAppImporter $importer,
    ) {}

    /** @return array<string, mixed>|null */
    public function conversation(ChatConversation $conversation): ?array
    {
        if (! $conversation->isWhatsApp() || $conversation->wa_number === null) {
            return null;
        }

        $number = $conversation->wa_number;
        $last = $conversation->whatsappImports()->with('user:id,name')->first();

        return [
            'nomor' => WhatsAppNumber::display($number),
            'nomor_tersamar' => WhatsAppNumber::maskDisplay($number),
            'buka_chat' => WhatsAppNumber::link($number),
            'nomor_cc' => WhatsAppSettings::number(),
            'impor_terakhir' => $last ? $this->importRow($last) : null,
            // "Tukar warga dan petugas": hanya untuk impor terakhir berisi tepat dua nama.
            'impor_pengirim' => $senders = ($last && $last->added > 0 ? $this->importer->importSenders($last) : []),
            'impor_bisa_tukar' => $last !== null && $this->canSwap($last, $senders),
            'jumlah_impor' => $conversation->whatsappImports()->count(),
            'perlu_impor' => $conversation->ticket !== null && $this->tickets->needsImport($conversation->ticket),
            'terverifikasi_at' => $conversation->wa_verified_at?->toIso8601String(),
            ...$this->registration->summary($conversation),
        ];
    }

    /**
     * Kartu WhatsApp di detail tiket: nomor warga, pesan siap salin untuk
     * unit, dan pesan "Kirim update" sesuai status tiket.
     *
     * @return array<string, mixed>|null
     */
    public function ticketCard(Ticket $ticket, User $viewer): ?array
    {
        $conversation = ChatConversation::query()->where('ticket_id', $ticket->id)->latest('id')->first();
        $number = $conversation?->wa_number;
        if ($number === null && filled($ticket->reporter_phone ?? null)) {
            $number = WhatsAppNumber::normalize((string) $ticket->reporter_phone);
        }
        if ($number === null) {
            return null;
        }

        $isWa = $conversation?->isWhatsApp() ?? false;
        $kode = $conversation?->kode;
        $nama = $conversation?->reporter_profile['nama'] ?? $conversation?->participantName() ?? $ticket->reporter_name ?? 'Bapak/Ibu';
        $sapaan = $this->firstName((string) $nama);
        $unit = $ticket->unit?->displayName();
        $ref = $kode ? "{$kode} / tiket {$ticket->ticket_no}" : "tiket {$ticket->ticket_no}";

        $handover = "Halo {$sapaan}, saya {$viewer->name}".($unit ? " dari {$unit}" : '').", Kementerian Transmigrasi.\n\n"
            ."Pengaduan Anda ({$ref}) sekarang kami tangani. Mohon ceritakan perkembangan terbaru atau kirimkan dokumen pendukung bila ada. Kami akan mengabari Anda lewat nomor WhatsApp ini.";

        $last = $conversation?->isWhatsApp() ? $conversation->whatsappImports()->with('user:id,name')->first() : null;

        return [
            'kanal' => $isWa ? 'whatsapp' : 'web',
            'percakapan_id' => $conversation?->id,
            'kode' => $kode,
            'nama' => $nama,
            'nomor' => WhatsAppNumber::display($number),
            'nomor_tersamar' => WhatsAppNumber::maskDisplay($number),
            'nomor_cc' => WhatsAppSettings::number(),
            'unit' => $unit,
            'buka_chat' => WhatsAppNumber::link($number),
            'pesan_serah' => $handover,
            'pesan_update' => $this->updateText($ticket, $sapaan, $ref),
            'impor_terakhir' => $last ? $this->importRow($last) : null,
            'perlu_impor' => $isWa && $this->tickets->needsImport($ticket),
            'terverifikasi' => $conversation?->wa_verified_at !== null,
        ];
    }

    /** Pesan kabar status tiket untuk dikirim lewat WhatsApp. */
    public function updateText(Ticket $ticket, string $sapaan, string $ref): string
    {
        $status = $ticket->status;
        $body = match ($status) {
            TicketStatus::Ditunda => 'penanganannya kami tunda sementara.'.($ticket->pause_reason ? " Alasannya: {$ticket->pause_reason}." : '')
                .($ticket->resume_eta ? ' Perkiraan dilanjutkan '.$ticket->resume_eta->locale('id')->translatedFormat('j F Y').'.' : ''),
            TicketStatus::Selesai => 'sudah selesai kami tangani.'.(filled($ticket->status_note) ? " Hasilnya: {$ticket->status_note}" : '')
                ."\n\nMohon bantu nilai layanan kami lewat tautan ini: ".url('/lacak/'.$ticket->ticket_no),
            TicketStatus::Ditolak => 'tidak dapat kami proses.'.(filled($ticket->status_note) ? " Alasannya: {$ticket->status_note}" : ''),
            TicketStatus::Diproses => 'sedang kami proses'.($ticket->unit ? ' oleh '.$ticket->unit->displayName() : '').'.',
            default => 'sudah kami terima dan sedang diperiksa.',
        };

        return "Halo {$sapaan}, kabar terbaru pengaduan Anda ({$ref}): {$body}\n\nAnda juga bisa melihat perkembangannya di ".url('/lacak/'.$ticket->ticket_no).'.';
    }

    /** @return array{pada: string|null, oleh: string|null, ditambahkan: int, dilewati: int} */
    /**
     * Tukar boleh bila impor berisi dua nama dan nama lainnya bukan akun
     * Contact Center yang sudah mapan (diisi admin atau dari impor lain).
     *
     * @param  list<string>  $senders
     */
    private function canSwap(WhatsAppImport $import, array $senders): bool
    {
        if ($import->citizen_name === null || count($senders) !== 2) {
            return false;
        }
        $other = array_values(array_diff($senders, [$import->citizen_name]))[0] ?? null;

        return $other !== WhatsAppSettings::accountName() || WhatsAppSettings::accountLearnedFrom($import->id);
    }

    private function importRow(WhatsAppImport $import): array
    {
        return [
            'pada' => $import->created_at?->toIso8601String(),
            'oleh' => $import->user?->name,
            'ditambahkan' => $import->added,
            'dilewati' => $import->skipped,
            'warga' => $import->citizen_name,
            'dibetulkan_at' => $import->swapped_at?->toIso8601String(),
        ];
    }

    /** "Budi Santoso" → "Bapak/Ibu Budi"; tanpa nama → "Bapak/Ibu". */
    private function firstName(string $name): string
    {
        $first = trim((string) strtok(trim($name), ' '));

        return $first !== '' && $first !== 'Bapak/Ibu' ? "Bapak/Ibu {$first}" : 'Bapak/Ibu';
    }
}
