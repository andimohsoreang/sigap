<?php

namespace App\Policies;

use App\Enums\TicketStatus;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;

/**
 * Otorisasi tiket (SEC-07).
 *
 * - Warga hanya boleh mengakses tiket miliknya.
 * - Admin: tiket publik menurut fitur "Manajemen Tiket", tiket internal
 *   menurut fitur "Tiket Internal" (Lihat = buka, Kelola = balas/ubah).
 * - Super admin akses penuh.
 */
class TicketPolicy
{
    /** Lihat daftar & detail tiket di panel admin. */
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    /** Terbitkan tiket dari input manual (admin/agen). */
    public function create(User $user): bool
    {
        return $user->canFeature(Feature::InputManual, Level::Kelola);
    }

    public function view(User $user, Ticket $ticket): bool
    {
        if ($user->isAdmin()) {
            return $user->canFeature($ticket->is_internal ? Feature::TiketInternal : Feature::Tiket)
                && FeatureAccess::coversTicket($user, $ticket);
        }

        // Warga: hanya tiket miliknya.
        return $ticket->reporter_id !== null && $ticket->reporter_id === $user->id;
    }

    /** Ubah status / kelola tiket. */
    public function update(User $user, Ticket $ticket): bool
    {
        if (! $this->canManageFeature($user, $ticket)) {
            return false;
        }
        if (FeatureAccess::ticketScope($user) === FeatureAccess::SCOPE_ALL) {
            return true;
        }

        // Petugas unit menanggapi setelah menerima disposisi (PRD-UNIT-KERJA §6).
        return FeatureAccess::coversTicket($user, $ticket)
            && $ticket->activeDisposition()?->status === TicketDisposition::STATUS_ACCEPTED;
    }

    /**
     * Catatan internal. Selain yang boleh {@see update}, petugas unit tetap
     * boleh mencatat pada tiket yang sudah ditutup bila unitnya yang menangani.
     */
    public function note(User $user, Ticket $ticket): bool
    {
        return $this->update($user, $ticket) || $this->handledByOwnUnit($user, $ticket);
    }

    /**
     * Menangani tinjau ulang dari survei (tandai sudah ditinjau atau buka
     * kembali tiket). Petugas unit yang menangani tiket sebelum ditutup tetap
     * boleh, karena notifikasi tinjau ulang juga dikirim kepadanya.
     */
    public function review(User $user, Ticket $ticket): bool
    {
        return $this->update($user, $ticket)
            || ($ticket->needsReview() && $this->handledByOwnUnit($user, $ticket));
    }

    /**
     * Terima atau kembalikan disposisi: hanya anggota unit penerima dengan
     * akses Kelola. Petugas bercakupan unit memakai cakupannya (unit sendiri
     * dan sub-unit); petugas layanan dan Super Admin hanya bila unit kerjanya sendiri
     * yang menjadi tujuan disposisi.
     */
    public function respondDisposition(User $user, Ticket $ticket): bool
    {
        if (! $user->isAdmin() || ! $user->canFeature($ticket->is_internal ? Feature::TiketInternal : Feature::Tiket, Level::Kelola)) {
            return false;
        }

        if (FeatureAccess::ticketScope($user) === FeatureAccess::SCOPE_UNIT) {
            return FeatureAccess::coversTicket($user, $ticket);
        }

        return $user->unit_id !== null && $ticket->unit_id === $user->unit_id;
    }

    public function reply(User $user, Ticket $ticket): bool
    {
        return $this->update($user, $ticket);
    }

    private function canManageFeature(User $user, Ticket $ticket): bool
    {
        return $user->isAdmin() && $user->canFeature($ticket->is_internal ? Feature::TiketInternal : Feature::Tiket, Level::Kelola);
    }

    /**
     * Tiket sudah ditutup (Selesai/Ditolak) dan disposisi terakhirnya ikut
     * selesai bersama tiket di unit dalam cakupan petugas unit ini.
     */
    private function handledByOwnUnit(User $user, Ticket $ticket): bool
    {
        if (! $this->canManageFeature($user, $ticket)
            || FeatureAccess::ticketScope($user) !== FeatureAccess::SCOPE_UNIT
            || ! FeatureAccess::coversTicket($user, $ticket)
            || ($ticket->status instanceof TicketStatus && $ticket->status->isOpen())) {
            return false;
        }

        return $ticket->dispositions()->first()?->status === TicketDisposition::STATUS_DONE;
    }

    /** Daftar & statistik tiket internal pegawai (A-05): fitur "Tiket Internal". */
    public function viewInternal(User $user): bool
    {
        return $user->canFeature(Feature::TiketInternal);
    }

    /** Kelola master data (kawasan, kanal, admin, pengaturan). */
    public function manageMaster(User $user): bool
    {
        return $user->isAdmin();
    }

    public function manageAdmins(User $user): bool
    {
        return $user->isSuperAdmin();
    }
}
