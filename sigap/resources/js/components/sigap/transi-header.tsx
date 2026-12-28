import { Link } from '@inertiajs/react';
import { Menu, MessageCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { AccessibilityMenu, AccessibilityMenuRow, ThemeMenuRow, ThemeToggle } from '@/components/sigap/accessibility';
import LangToggle from '@/components/sigap/lang-toggle';
import { PopupSurvei } from '@/components/sigap/popup-survei';
import { ToastPesanWarga } from '@/components/sigap/toast-pesan-warga';
import { useChatWarga } from '@/hooks/use-chat-warga';
import { useLang } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { BarisPanduanMenu, TombolPanduanPublik } from '@/tur/tombol-panduan';

/** Header beranda baru & halaman Chat TARA (desain pen.dev). */

export type TaraNav = 'beranda' | 'chat' | 'lacak' | 'katalog' | 'peta' | 'panduan';

const NAV: { key: TaraNav; label: string; href: string }[] = [
    { key: 'beranda', label: 'Beranda', href: '/' },
    { key: 'lacak', label: 'Lacak Tiket', href: '/lacak' },
    { key: 'katalog', label: 'Katalog Pelayanan', href: '/katalog' },
    { key: 'peta', label: 'Peta Wilayah', href: '/peta' },
];

export default function TransiHeader({
    loggedIn,
    isAdmin,
    onChat,
    active = 'beranda',
    className,
}: {
    loggedIn: boolean;
    isAdmin: boolean;
    onChat: () => void;
    /** Menu yang disorot; null = tidak ada (mis. halaman Masuk). */
    active?: TaraNav | null;
    className?: string;
}) {
    const { t } = useLang();
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    // Di luar halaman chat: lencana balasan petugas yang belum dibuka + toast.
    const pantauChat = active !== 'chat' && !isAdmin;
    const { belum_dibaca: belumDibaca } = useChatWarga(pantauChat);
    const lencana =
        belumDibaca > 0 ? (
            <span className="pointer-events-none absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#d92d20] opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d92d20] px-1 text-[11px] font-bold text-white ring-2 ring-[var(--tcd-surface,#fff)]">
                    {belumDibaca > 9 ? '9+' : belumDibaca}
                </span>
            </span>
        ) : null;
    const labelBelum = belumDibaca > 0 ? `, ${belumDibaca} pesan baru dari petugas` : '';

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 8);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const account = loggedIn
        ? { label: t(isAdmin ? 'Panel Admin' : 'Portal Saya'), href: isAdmin ? '/admin' : '/portal-warga' }
        : { label: t('Masuk'), href: '/masuk' };

    return (
        <header
            className={cn(
                'sticky top-0 z-50 border-b bg-[var(--tcd-surface,#fff)]/90 backdrop-blur-md transition-[box-shadow,border-color] duration-300',
                className,
                scrolled ? 'border-transparent shadow-[0_6px_24px_rgba(2,43,74,0.08)]' : 'border-[var(--tcd-border,#e8edf2)]',
            )}
        >
            <div className="mx-auto flex h-16 max-w-[1312px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-[76px] lg:px-16">
                <Link href="/" aria-label={t('Contact Center Kementerian Transmigrasi')} className="flex min-w-0 shrink-0 items-center gap-3">
                    <img
                        src="/images/brand/logo-kementrans.png"
                        alt=""
                        width={44}
                        height={44}
                        className="h-10 w-10 shrink-0 rounded-full lg:h-11 lg:w-11"
                    />
                    {/* 1024–1279 px: lambang saja agar menu tidak bertumpuk. */}
                    <span className="min-w-0 lg:hidden xl:block">
                        <span className="font-heading block text-base leading-tight font-bold tracking-[0.01em] whitespace-nowrap text-[var(--tcd-link,var(--t-navy))] uppercase sm:text-lg xl:text-xl">
                            Contact Center
                        </span>{' '}
                        <span className="block truncate text-xs text-[var(--tcd-text-2,#5b6b7a)]">{t('Kementerian Transmigrasi')}</span>
                    </span>
                </Link>

                <nav aria-label={t('Navigasi utama')} data-tour="publik.menu" className="hidden items-center gap-5 lg:flex xl:gap-8">
                    {NAV.map((n) => (
                        <Link
                            key={n.href}
                            href={n.href}
                            aria-current={n.key === active ? 'page' : undefined}
                            className={cn(
                                'relative text-[15px] whitespace-nowrap transition-colors after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-full after:origin-left after:scale-x-0 after:bg-[var(--t-gold)] after:transition-transform after:duration-300 hover:text-[var(--tcd-link,var(--t-navy))] hover:after:scale-x-100',
                                // Aktif: garis emas pendek di tengah (desain Wonder); lainnya garis penuh saat hover.
                                n.key === active
                                    ? 'font-semibold text-[var(--tcd-link,var(--t-navy))] after:left-1/2 after:w-5 after:-translate-x-1/2 after:scale-x-100 after:rounded-full'
                                    : 'font-medium text-[var(--tcd-text-2,#4a5a68)]',
                            )}
                        >
                            {t(n.label)}
                        </Link>
                    ))}
                </nav>

                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <LangToggle className="hidden md:flex" />
                    <ThemeToggle className="hidden sm:flex" />
                    <TombolPanduanPublik className="hidden sm:flex" />
                    <button
                        type="button"
                        onClick={onChat}
                        aria-label={`Chat TARA${labelBelum}`}
                        className="transi-lift relative hidden h-10 items-center gap-2 rounded-full border-[1.5px] border-[var(--tcd-link,var(--t-navy))] px-4 text-[15px] font-semibold text-[var(--tcd-link,var(--t-navy))] hover:bg-[var(--tcd-primary,var(--t-navy))] hover:text-white lg:flex"
                    >
                        <MessageCircle className="h-[18px] w-[18px]" aria-hidden="true" /> Chat TARA
                        {lencana}
                    </button>
                    <Link
                        href={account.href}
                        data-tour="publik.masuk"
                        aria-label={loggedIn && belumDibaca > 0 ? `${account.label}${labelBelum}` : undefined}
                        className="transi-lift relative flex h-10 items-center rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-3.5 text-[15px] font-semibold whitespace-nowrap text-white hover:bg-[var(--tcd-primary-hover,#00508a)] sm:px-[18px]"
                    >
                        {account.label}
                        {loggedIn && <span className="lg:hidden">{lencana}</span>}
                    </Link>
                    <button
                        type="button"
                        onClick={() => setOpen((v) => !v)}
                        aria-expanded={open}
                        aria-controls="menu-ponsel"
                        aria-label={t(open ? 'Tutup menu' : 'Buka menu')}
                        data-tour="publik.menu-hp"
                        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tcd-border-strong,#d5dee6)] text-[var(--tcd-link,var(--t-navy))] transition-colors hover:bg-[var(--tcd-muted,#f2f5f8)] lg:hidden"
                    >
                        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                        {!loggedIn && lencana}
                    </button>
                </div>
            </div>

            <div
                id="menu-ponsel"
                className={cn('transi-accordion border-t border-[var(--tcd-border,#e8edf2)] lg:hidden', !open && 'border-transparent')}
                data-open={open}
                inert={!open}
            >
                <div>
                    <nav aria-label={t('Menu ponsel')} className="flex flex-col gap-1 px-4 py-4 sm:px-6">
                        {NAV.map((n) => (
                            <Link
                                key={n.href}
                                href={n.href}
                                className="rounded-lg px-3 py-3 text-base text-[var(--tcd-text,#22313f)] hover:bg-[var(--tcd-muted,#f2f5f8)]"
                            >
                                {t(n.label)}
                            </Link>
                        ))}
                        <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 md:hidden">
                            <span className="text-base text-[var(--tcd-text,#22313f)]">{t('Bahasa')}</span>
                            <LangToggle />
                        </div>
                        <ThemeMenuRow />
                        <AccessibilityMenuRow onOpen={() => setOpen(false)} />
                        <BarisPanduanMenu onOpen={() => setOpen(false)} />
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                onChat();
                            }}
                            className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--t-gold)] font-semibold text-[var(--t-deep)]"
                        >
                            <MessageCircle className="h-5 w-5" aria-hidden="true" /> {t('Chat dengan TARA')}
                            {belumDibaca > 0 && (
                                <span className="rounded-full bg-[#d92d20] px-2 py-0.5 text-xs font-bold text-white">
                                    {belumDibaca > 9 ? '9+' : belumDibaca} {t('baru')}
                                </span>
                            )}
                        </button>
                    </nav>
                </div>
            </div>
            <AccessibilityMenu />
            {pantauChat && (
                <>
                    <ToastPesanWarga />
                    <PopupSurvei />
                </>
            )}
        </header>
    );
}
