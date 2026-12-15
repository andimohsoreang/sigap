<?php

namespace App\Services;

use App\Models\Ticket;
use App\Models\User;
use App\Modules\Knowledge\Retrieval\IndonesianText;
use Illuminate\Support\Collection;

/**
 * Mencari tiket lain yang kemungkinan menyampaikan aduan yang sama.
 *
 * Sinyal: pelapor yang sama (akun, NIK, surel, atau nomor HP), kawasan dan
 * kategori yang sama, serta kemiripan isi (judul dan uraian) berdasarkan kata
 * dasar Bahasa Indonesia. Hasilnya hanya saran untuk petugas; keputusan
 * menautkan tetap di tangan petugas.
 */
class DuplicateTicketFinder
{
    /** Rentang waktu pencarian, dihitung dari tanggal tiket yang diperiksa. */
    public const WINDOW_DAYS = 90;

    /** Jumlah tiket pembanding paling banyak. */
    private const POOL = 400;

    /** Ambang kemiripan isi menurut sinyal lain yang menyertainya. */
    private const MIN_TEXT = 0.45;

    private const MIN_TEXT_SAME_REPORTER = 0.15;

    private const MIN_TEXT_SAME_PLACE = 0.3;

    /**
     * @return Collection<int, array{ticket: Ticket, skor: float, kemiripan: float, alasan: list<string>}>
     */
    public function candidates(Ticket $ticket, User $viewer, int $limit = 5): Collection
    {
        $anchor = $ticket->created_at ?? now();
        $words = self::terms($ticket->title.' '.$ticket->description);

        $pool = Ticket::query()
            ->visibleTo($viewer)
            ->with(['category', 'region'])
            ->whereKeyNot($ticket->getKey())
            ->whereNull('duplicate_of_id')
            ->where('is_internal', (bool) $ticket->is_internal)
            ->whereBetween('created_at', [$anchor->copy()->subDays(self::WINDOW_DAYS), $anchor->copy()->addDays(self::WINDOW_DAYS)])
            ->latest('id')
            ->limit(self::POOL)
            ->get();

        return $pool
            ->map(function (Ticket $other) use ($ticket, $words) {
                $text = self::similarity($words, self::terms($other->title.' '.$other->description));
                $reporter = self::sameReporter($ticket, $other);
                $place = $ticket->region_id !== null && $ticket->region_id === $other->region_id;
                $category = $ticket->category_id !== null && $ticket->category_id === $other->category_id;

                $match = $text >= self::MIN_TEXT
                    || ($reporter && $text >= self::MIN_TEXT_SAME_REPORTER)
                    || ($place && $category && $text >= self::MIN_TEXT_SAME_PLACE);

                if (! $match) {
                    return null;
                }

                $alasan = [];
                if ($reporter) {
                    $alasan[] = 'Pelapor sama';
                }
                if ($place) {
                    $alasan[] = 'Kawasan sama';
                }
                if ($category) {
                    $alasan[] = 'Kategori sama';
                }
                $alasan[] = 'Isi mirip '.(int) round($text * 100).'%';

                return [
                    'ticket' => $other,
                    'skor' => $text + ($reporter ? 0.35 : 0) + ($place ? 0.1 : 0) + ($category ? 0.05 : 0),
                    'kemiripan' => $text,
                    'alasan' => $alasan,
                ];
            })
            ->filter()
            ->sortByDesc('skor')
            ->take($limit)
            ->values();
    }

    /**
     * Kata dasar penting dari satu teks, tanpa kata pengisi dan kata domain
     * yang muncul di hampir semua aduan (misalnya "transmigrasi").
     *
     * @return array<string, true>
     */
    public static function terms(string $text): array
    {
        $terms = [];
        foreach (IndonesianText::words($text) as $keys) {
            if (IndonesianText::isGeneric($keys)) {
                continue;
            }
            usort($keys, fn (string $a, string $b) => mb_strlen($a) <=> mb_strlen($b));
            $terms[$keys[0]] = true;
        }

        return $terms;
    }

    /**
     * Koefisien Dice dua kumpulan kata: 1 bila sama persis, 0 bila tidak ada
     * kata yang sama.
     *
     * @param  array<string, true>  $a
     * @param  array<string, true>  $b
     */
    public static function similarity(array $a, array $b): float
    {
        if ($a === [] || $b === []) {
            return 0.0;
        }

        return 2 * count(array_intersect_key($a, $b)) / (count($a) + count($b));
    }

    public static function sameReporter(Ticket $a, Ticket $b): bool
    {
        if ($a->reporter_id !== null && $a->reporter_id === $b->reporter_id) {
            return true;
        }
        $nikA = $a->getAttribute('reporter_nik_hash');
        if (filled($nikA) && $nikA === $b->getAttribute('reporter_nik_hash')) {
            return true;
        }
        if (filled($a->reporter_email) && mb_strtolower(trim((string) $a->reporter_email)) === mb_strtolower(trim((string) $b->reporter_email))) {
            return true;
        }
        $phoneA = self::phone($a->reporter_phone);

        return $phoneA !== null && $phoneA === self::phone($b->reporter_phone);
    }

    /** Nomor HP dalam bentuk seragam (08…), atau null bila terlalu pendek. */
    private static function phone(?string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone) ?? '';
        if (str_starts_with($digits, '62')) {
            $digits = '0'.substr($digits, 2);
        }

        return strlen($digits) >= 9 ? $digits : null;
    }
}
