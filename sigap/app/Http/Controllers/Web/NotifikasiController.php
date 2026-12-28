<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\Notifications\AdminNotifications;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Lonceng notifikasi panel admin: tandai dibaca dan hapus. Daftar notifikasi dibagikan
 * ke setiap halaman lewat HandleInertiaRequests (`notifikasi`).
 */
class NotifikasiController extends Controller
{
    /** Tandai semua notifikasi lonceng milik admin ini sudah dibaca. */
    public function markRead(Request $request): RedirectResponse
    {
        AdminNotifications::markAllRead($request->user());

        return back();
    }

    /** Hapus satu notifikasi dari lonceng. */
    public function destroy(Request $request, string $id): RedirectResponse
    {
        AdminNotifications::delete($request->user(), $id);

        return back();
    }

    /** Hapus semua notifikasi di lonceng. */
    public function destroyAll(Request $request): RedirectResponse
    {
        AdminNotifications::deleteAll($request->user());

        return back();
    }
}
