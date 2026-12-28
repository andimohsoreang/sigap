<?php

use App\Models\ChatConversation;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Services\TicketConversationService;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Channel Broadcast Contact Center (PRD D5 — Reverb)
|--------------------------------------------------------------------------
| Otentikasi channel privat. Warga hanya boleh mengakses percakapannya
| sendiri; admin dengan fitur Pesan Masuk boleh memantau semua chat.
| Notifikasi panel dikirim per pengguna lewat kanal `user.{id}`.
*/

// Percakapan chat: pemilik percakapan (warga login) atau admin.
//
// Catatan: kanal ini privat sehingga tamu tanpa akun tidak dapat berlangganan
// (Pusher menolak kanal privat tanpa pengguna terautentikasi). Widget tamu
// otomatis memakai fallback polling — lihat live-chat-widget.tsx.
Broadcast::channel('chat.{conversationId}', function (User $user, int $conversationId) {
    if ($user->isAdmin()) {
        // Pemegang Pesan Masuk, atau petugas unit yang membuka tiket dari chat ini.
        $conversation = ChatConversation::query()->find($conversationId);

        return $conversation !== null && TicketConversationService::mayView($user, $conversation);
    }

    return ChatConversation::query()
        ->where('id', $conversationId)
        ->where('user_id', $user->id)
        ->exists();
});

// Kotak masuk chat petugas: badge "Pesan Masuk" & daftar percakapan realtime
// (ChatUnreadChanged `.chat.unread`). Hanya admin.
// Akun unit tidak ikut: totalnya mencakup semua chat; badge unit memakai polling bercakupan.
Broadcast::channel('admin.chat', fn (User $user) => $user->isAdmin() && $user->canFeature(Feature::PesanMasuk) && FeatureAccess::ticketUnitIds($user) === null);

// Tanda "data berubah" untuk semua halaman panel (LiveChanged: hanya topik,
// tanpa isi, jadi cukup berperan admin; datanya dimuat lewat rute biasa).
Broadcast::channel('admin.panel', fn (User $user) => $user->isAdmin());

// Notifikasi in-app per pengguna (D10): hanya ke diri sendiri. Dipakai oleh
// TicketChanged (`.ticket.changed`) dan NotificationBroadcast
// (`.notification.incoming`) — keduanya menyiarkan ke `private-user.{id}`.
Broadcast::channel('user.{id}', function (User $user, int|string $id) {
    return (int) $user->id === (int) $id;
});
