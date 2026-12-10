<?php

namespace App\Policies;

use App\Models\Region;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;

/**
 * Otorisasi atas akun & master data (SEC-07, A-05).
 *
 * `manageMaster`  : admin kawasan & super admin — MELIHAT halaman master
 *                   (kawasan, kanal, pengaturan).
 * `updateRegion`  : fitur Sebaran Wilayah (Kelola), atau admin kawasan untuk kawasannya sendiri.
 * `manageAdmins`  : super admin saja — akun admin, integrasi, pengaturan
 *                   sistem, kategori, serta membuat/menghapus kawasan & kanal.
 */
class UserPolicy
{
    public function manageMaster(User $user): bool
    {
        return $user->isAdmin();
    }

    /**
     * Ubah kawasan: fitur "Sebaran Wilayah" tingkat Kelola, atau Admin
     * Kawasan dengan tingkat Lihat untuk kawasannya sendiri (perilaku lama).
     */
    public function updateRegion(User $user, Region $region): bool
    {
        if ($user->canFeature(Feature::Wilayah, Level::Kelola)) {
            return true;
        }

        return $user->canFeature(Feature::Wilayah)
            && $user->region_id !== null
            && $user->region_id === $region->id;
    }

    public function manageAdmins(User $user): bool
    {
        return $user->isSuperAdmin();
    }
}
