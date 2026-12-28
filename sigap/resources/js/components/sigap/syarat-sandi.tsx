import { cn } from '@/lib/utils';
import { Check, Circle, X } from 'lucide-react';

/**
 * Daftar syarat kata sandi yang diperiksa saat mengetik. Aturannya sama dengan
 * validasi server: admin = Password::min(12)->mixedCase()->numbers(),
 * warga = Password::min(8)->letters()->numbers().
 */
export type TingkatSandi = 'admin' | 'warga';

type Syarat = { label: string; ok: (v: string) => boolean };

const SYARAT: Record<TingkatSandi, Syarat[]> = {
    admin: [
        { label: 'Minimal 12 karakter', ok: (v) => [...v].length >= 12 },
        { label: 'Ada huruf besar', ok: (v) => /\p{Lu}/u.test(v) },
        { label: 'Ada huruf kecil', ok: (v) => /\p{Ll}/u.test(v) },
        { label: 'Ada angka', ok: (v) => /\p{N}/u.test(v) },
    ],
    warga: [
        { label: 'Minimal 8 karakter', ok: (v) => [...v].length >= 8 },
        { label: 'Ada huruf', ok: (v) => /\p{L}/u.test(v) },
        { label: 'Ada angka', ok: (v) => /\p{N}/u.test(v) },
    ],
};

export function sandiMemenuhi(value: string, tingkat: TingkatSandi): boolean {
    return SYARAT[tingkat].every((s) => s.ok(value));
}

export function SyaratSandi({
    value,
    tingkat,
    konfirmasi,
    id,
    className,
}: {
    value: string;
    tingkat: TingkatSandi;
    /** Isi kolom konfirmasi; bila diberikan, ditambah syarat "Konfirmasi sama". */
    konfirmasi?: string;
    id?: string;
    className?: string;
}) {
    const mulai = value.length > 0;
    const daftar = [...SYARAT[tingkat].map((s) => ({ label: s.label, ok: s.ok(value) }))];
    if (konfirmasi !== undefined) {
        daftar.push({ label: 'Konfirmasi sama', ok: konfirmasi.length > 0 && konfirmasi === value });
    }
    const konfirmasiMulai = konfirmasi !== undefined && konfirmasi.length > 0;

    return (
        <ul id={id} aria-live="polite" className={cn('grid gap-x-4 gap-y-1 text-[13px] sm:grid-cols-2', className)}>
            {daftar.map((s, i) => {
                const aktif = i === SYARAT[tingkat].length ? konfirmasiMulai : mulai;
                const status = !aktif ? 'netral' : s.ok ? 'ok' : 'kurang';
                return (
                    <li
                        key={s.label}
                        className={cn(
                            'flex items-center gap-1.5',
                            status === 'ok' && 'text-emerald-700',
                            status === 'kurang' && 'text-rose-600',
                            status === 'netral' && 'text-gray-500',
                        )}
                    >
                        {status === 'ok' ? (
                            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden />
                        ) : status === 'kurang' ? (
                            <X className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden />
                        ) : (
                            <Circle className="h-3 w-3 shrink-0" aria-hidden />
                        )}
                        <span>
                            {s.label}
                            <span className="sr-only">{status === 'ok' ? ': terpenuhi' : status === 'kurang' ? ': belum terpenuhi' : ''}</span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
