<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\Notifications\AdminNotifications;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Lonceng notifikasi panel admin: tandai dibaca. Daftar notifikasi dibagikan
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
}
