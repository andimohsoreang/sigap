import { type Lang, useLang } from '@/lib/i18n';
import { cn } from '@/lib/utils';

function BenderaID() {
    return (
        <svg viewBox="0 0 24 16" className="h-3.5 w-5 shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]" aria-hidden="true">
            <rect width="24" height="8" fill="#e70011" />
            <rect y="8" width="24" height="8" fill="#fff" />
        </svg>
    );
}

function BenderaEN() {
    return (
        <svg viewBox="0 0 24 16" className="h-3.5 w-5 shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]" aria-hidden="true">
            <rect width="24" height="16" fill="#fff" />
            {[0, 2, 4, 6, 8, 10, 12].map((i) => (
                <rect key={i} y={(i * 16) / 13} width="24" height={16 / 13} fill="#b22234" />
            ))}
            <rect width="10.5" height={(16 / 13) * 7} fill="#3c3b6e" />
        </svg>
    );
}

const PILIHAN: { lang: Lang; label: string; nama: string; bendera: () => React.JSX.Element }[] = [
    { lang: 'id', label: 'ID', nama: 'Bahasa Indonesia', bendera: BenderaID },
    { lang: 'en', label: 'EN', nama: 'English', bendera: BenderaEN },
];

/** Pemilih bahasa ID/EN untuk halaman publik. */
export default function LangToggle({ className }: { className?: string }) {
    const { lang, setLang, t } = useLang();

    return (
        <div
            role="group"
            aria-label={t('Pilih bahasa')}
            className={cn(
                'flex h-10 items-center gap-0.5 rounded-full border border-[var(--tcd-border-strong,#d5dee6)] bg-[var(--tcd-surface,#fff)] p-1',
                className,
            )}
        >
            {PILIHAN.map(({ lang: l, label, nama, bendera: Bendera }) => (
                <button
                    key={l}
                    type="button"
                    lang={l}
                    onClick={() => setLang(l)}
                    aria-pressed={lang === l}
                    aria-label={nama}
                    title={nama}
                    className={cn(
                        'flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition-colors',
                        lang === l
                            ? 'bg-[var(--tcd-primary,var(--t-navy))] text-white'
                            : 'text-[var(--tcd-text-2,#4a5a68)] hover:bg-[var(--tcd-muted,#f2f5f8)]',
                    )}
                >
                    <Bendera />
                    {label}
                </button>
            ))}
        </div>
    );
}
