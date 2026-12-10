<?php

namespace App\Support;

use App\Models\ChatMessage;
use Carbon\CarbonInterface;

/**
 * Kepuasan singkat layanan chat (satu pertanyaan, skala 1–4) untuk sesi chat
 * yang selesai tanpa tiket. Bukan bagian IKM: IKM resmi hanya dari survei 9
 * unsur SKM pada tiket ({@see SurveyQuestionnaire}). Jawaban disimpan di kartu
 * pesan `nilai_layanan`, karena satu warga memakai satu utas chat untuk banyak
 * sesi.
 */
final class ChatSatisfaction
{
    public const KIND = 'nilai_layanan';

    public const QUESTION = 'Seberapa puas Anda dengan layanan chat ini?';

    /** @var list<string> nilai 1–4 */
    public const CHOICES = ['Tidak puas', 'Kurang puas', 'Puas', 'Sangat puas'];

    /** @return array{pertanyaan: string, pilihan: list<array{value: int, label: string}>, nilai: int|null}|null */
    public static function card(ChatMessage $m): ?array
    {
        if ($m->kind() !== self::KIND) {
            return null;
        }
        $value = $m->meta['nilai'] ?? null;

        return [
            'pertanyaan' => self::QUESTION,
            'pilihan' => array_map(fn (string $label, int $i) => ['value' => $i + 1, 'label' => $label], self::CHOICES, array_keys(self::CHOICES)),
            'nilai' => is_int($value) ? $value : null,
        ];
    }

    public static function label(?int $value): ?string
    {
        return $value === null ? null : (self::CHOICES[$value - 1] ?? null);
    }

    /**
     * Rekap kepuasan chat: jumlah penilaian dan persentase "Puas/Sangat puas".
     *
     * @param  array{0: CarbonInterface, 1: CarbonInterface}|null  $range
     * @return array{responden: int, puas: int, persen: float|null, rata: float|null}
     */
    public static function summary(?array $range = null): array
    {
        $values = ChatMessage::query()
            ->where('meta->kind', self::KIND)
            ->when($range, fn ($q) => $q->whereBetween('created_at', $range))
            ->pluck('meta')
            ->map(fn ($meta) => is_array($meta) ? ($meta['nilai'] ?? null) : null)
            ->filter(fn ($v) => is_int($v) && $v >= 1 && $v <= 4)
            ->values();

        $count = $values->count();
        $happy = $values->filter(fn (int $v) => $v >= 3)->count();

        return [
            'responden' => $count,
            'puas' => $happy,
            'persen' => $count === 0 ? null : round($happy / $count * 100, 1),
            'rata' => $count === 0 ? null : round((float) $values->avg(), 2),
        ];
    }
}
