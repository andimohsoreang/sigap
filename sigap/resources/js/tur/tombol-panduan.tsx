import { CircleHelp } from 'lucide-react';

import { cn } from '@/lib/utils';

import { useLang } from '@/lib/i18n';
import { useTur } from './penyedia';

/**
 * Tombol pembuka Pusat Panduan untuk layout. Penanda `data-tour` ditulis sebagai
 * teks tetap di tiap varian (SPEC-TUR §4); penanda yang sama boleh ada lebih dari
 * sekali di halaman, mesin tur memakai yang sedang terlihat.
 */

/** Header panel admin, di samping tombol tema dan lonceng. */
export function TombolPanduanAdmin({ className }: { className?: string }) {
    const { bukaPusat } = useTur();
    return (
        <button
            type="button"
            data-tour="admin.panduan"
            onClick={bukaPusat}
            title="Pusat Panduan"
            className={cn(
                'flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-[var(--adm-text-3)] hover:bg-[var(--adm-surface-2)] hover:text-[var(--adm-text)]',
                className,
            )}
        >
            <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Panduan</span>
        </button>
    );
}

/** Header halaman publik (layar lebar): tombol bulat seperti tombol tema. */
export function TombolPanduanPublik({ className }: { className?: string }) {
    const { bukaPusat } = useTur();
    const { t } = useLang();
    return (
        <button
            type="button"
            data-tour="publik.panduan"
            onClick={bukaPusat}
            aria-label={t('Pusat Panduan')}
            title={t('Pusat Panduan')}
            className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--tcd-border-strong,#d5dee6)] text-[var(--tcd-link,var(--t-navy))] transition-colors hover:bg-[var(--tcd-muted,#f2f5f8)]',
                className,
            )}
        >
            <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
    );
}

/** Baris "Pusat Panduan" di menu ponsel halaman publik. */
export function BarisPanduanMenu({ onOpen }: { onOpen?: () => void }) {
    const { bukaPusat } = useTur();
    const { t } = useLang();
    return (
        <button
            type="button"
            data-tour="publik.panduan"
            onClick={() => {
                onOpen?.();
                bukaPusat();
            }}
            className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-left text-base text-[var(--tcd-text,#22313f)] hover:bg-[var(--tcd-muted,#f2f5f8)]"
        >
            <CircleHelp className="h-5 w-5" aria-hidden="true" /> {t('Pusat Panduan')}
        </button>
    );
}

/** Tautan "Pusat Panduan" di footer halaman publik. */
export function TautanPanduanFooter({ className }: { className?: string }) {
    const { bukaPusat } = useTur();
    const { t } = useLang();
    return (
        <button type="button" data-tour="publik.panduan" onClick={bukaPusat} className={className}>
            {t('Pusat Panduan')}
        </button>
    );
}
