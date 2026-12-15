import { usePage } from '@inertiajs/react';

import type { FeatureLevel, SharedData } from '@/types';

/** Kunci fitur panel admin (App\Modules\Access\Feature). */
export type FeatureKey =
    | 'matriks'
    | 'tiket'
    | 'disposisi'
    | 'tiket_internal'
    | 'pesan_masuk'
    | 'rujukan'
    | 'input_manual'
    | 'medsos'
    | 'wbs'
    | 'pengetahuan'
    | 'terbitkan_pengetahuan'
    | 'wilayah'
    | 'kanal'
    | 'portal'
    | 'pengaturan'
    | 'kesehatan_ai'
    | 'log_aktivitas';

/** Apakah checklist `fitur` mengizinkan fitur ini pada tingkat ini (Kelola mencakup Lihat). */
export function allows(fitur: Record<string, FeatureLevel> | null | undefined, key: FeatureKey, level: FeatureLevel = 'lihat'): boolean {
    const granted = fitur?.[key];
    if (!granted) return false;
    return level === 'lihat' || granted === 'kelola';
}

/**
 * Hak akses admin yang sedang masuk, untuk menyembunyikan menu & tombol.
 * Hanya kenyamanan tampilan: server tetap memeriksa setiap permintaan.
 */
export function useFeature() {
    const { auth } = usePage<SharedData>().props;
    const fitur = auth?.user?.fitur ?? null;
    return (key: FeatureKey, level: FeatureLevel = 'lihat') => allows(fitur, key, level);
}
