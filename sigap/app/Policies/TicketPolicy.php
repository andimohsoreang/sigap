<?php

namespace App\Policies;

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
        if (! $user->isAdmin() || ! $user->canFeature($ticket->is_internal ? Feature::TiketInternal : Feature::Tiket, Level::Kelola)) {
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
     * Terima atau kembalikan disposisi: petugas bercakupan unit pada tiket
     * unitnya, atau Super Admin. Petugas pemilah (cakupan semua) tidak.
     */
    public function respondDisposition(User $user, Ticket $ticket): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        return $user->isAdmin()
            && FeatureAccess::ticketScope($user) === FeatureAccess::SCOPE_UNIT
            && $user->canFeature($ticket->is_internal ? Feature::TiketInternal : Feature::Tiket, Level::Kelola)
            && FeatureAccess::coversTicket($user, $ticket);
    }

    public function reply(User $user, Ticket $ticket): bool
    {
        return $this->update($user, $ticket);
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
