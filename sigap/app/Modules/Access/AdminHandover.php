<?php

namespace App\Modules\Access;

use App\Enums\TicketStatus;
use App\Models\ChatConversation;
use App\Models\Referral;
use App\Models\ReferralEvent;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Pekerjaan terbuka seorang admin (chat yang sedang ditangani, rujukan yang
 * dipegang, tiket yang belum selesai) dan pengalihannya saat akun
 * dinonaktifkan: ke petugas pengganti, atau kembali ke antrean (tanpa
 * penanggung jawab).
 */
final class AdminHandover
{
    public const KINDS = ['chat', 'rujukan', 'tiket'];

    /**
     * Jumlah pekerjaan terbuka per admin.
     *
     * @param  list<int>  $userIds
     * @return array<int, array{chat: int, rujukan: int, tiket: int}>
     */
    public static function counts(array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }

        $result = array_fill_keys($userIds, ['chat' => 0, 'rujukan' => 0, 'tiket' => 0]);
        $tally = function (Builder $query, string $column, string $kind) use (&$result, $userIds): void {
            $rows = $query->whereIn($column, $userIds)
                ->selectRaw("{$column} as uid, count(*) as total")
                ->groupBy($column)
                ->pluck('total', 'uid');
            foreach ($rows as $uid => $total) {
                $result[(int) $uid][$kind] = (int) $total;
            }
        };

        $tally(self::chats(), 'assigned_to', 'chat');
        $tally(self::referrals(), 'assigned_to', 'rujukan');
        $tally(self::tickets(), 'assignee_id', 'tiket');

        return $result;
    }

    /**
     * Alihkan semua pekerjaan terbuka $from ke $to; null = kembali ke antrean.
     *
     * @return array{chat: int, rujukan: int, tiket: int}
     */
    public static function transfer(User $from, ?User $to): array
    {
        return DB::transaction(function () use ($from, $to): array {
            $toId = $to?->id;

            $chat = self::chats()->where('assigned_to', $from->id)->update(['assigned_to' => $toId]);

            $referralIds = self::referrals()->where('assigned_to', $from->id)->pluck('id');
            Referral::query()->whereKey($referralIds)->update(['assigned_to' => $toId]);
            $note = $to
                ? "Dialihkan dari {$from->name} ke {$to->name} karena akun {$from->name} dinonaktifkan."
                : "Dikembalikan ke antrean karena akun {$from->name} dinonaktifkan.";
            foreach ($referralIds as $id) {
                ReferralEvent::create([
                    'referral_id' => $id,
                    'user_id' => auth()->id(),
                    'actor' => 'petugas',
                    'type' => 'dialihkan',
                    'note' => $note,
                ]);
            }

            $tiket = self::tickets()->where('assignee_id', $from->id)->update(['assignee_id' => $toId]);

            return ['chat' => $chat, 'rujukan' => $referralIds->count(), 'tiket' => $tiket];
        });
    }

    /** Chat yang belum ditutup. */
    private static function chats(): Builder
    {
        return ChatConversation::query()->whereNull('closed_at');
    }

    /** Rujukan yang masih berjalan. */
    private static function referrals(): Builder
    {
        return Referral::query()->open();
    }

    /** Tiket yang belum selesai atau ditolak. */
    private static function tickets(): Builder
    {
        $open = array_map(fn (TicketStatus $s) => $s->value, array_filter(TicketStatus::cases(), fn (TicketStatus $s) => $s->isOpen()));

        return Ticket::query()->whereIn('status', $open);
    }
}
