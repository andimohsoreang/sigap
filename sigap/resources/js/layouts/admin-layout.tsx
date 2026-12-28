import { ThemeToggle } from '@/components/sigap/accessibility';
import { AlertKrisis } from '@/components/sigap/alert-krisis';
import NotificationBell from '@/components/sigap/notification-bell';
import { ServingToggle } from '@/components/sigap/serah-terima';
import { TawaranPemberitahuan } from '@/components/sigap/tawaran-pemberitahuan';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useChatUnread } from '@/hooks/use-chat-unread';
import { useKehadiran } from '@/hooks/use-kehadiran';
import { useLive } from '@/hooks/use-live';
import { useFeature, type FeatureKey } from '@/lib/fitur';
import { browserAktif, pasangPeringatan } from '@/lib/peringatan';
import { cn } from '@/lib/utils';
import { langganPush } from '@/lib/web-push';
import { TombolPanduanAdmin } from '@/tur/tombol-panduan';
import { type FeatureLevel, type SharedData } from '@/types';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AtSign,
    BookOpen,
    Building2,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ClipboardCheck,
    FilePenLine,
    Globe,
    GraduationCap,
    Headset,
    Hourglass,
    LayoutGrid,
    Library,
    LogOut,
    Map,
    Menu,
    MessageCircle,
    MessagesSquare,
    Network,
    RadioTower,
    ScrollText,
    Settings,
    ShieldAlert,
    ShieldCheck,
    Ticket,
    UserCog,
    Users,
    Waypoints,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

interface AdminLayoutProps {
    children: ReactNode;
    title: string;
    subtitle?: string;
    actions?: ReactNode;
    /** Lencana kecil di samping judul halaman (mis. "Asisten AI aktif"). */
    badge?: string;
}

interface NavEntry {
    /** Kelompok menu di sidebar. */
    group: NavGroup;
    label: string;
    href: string;
    icon: LucideIcon;
    match: string;
    /** Fitur yang harus dimiliki agar menu tampil. */
    fitur?: FeatureKey;
    /** Tingkat minimal fitur itu (bawaan Lihat). */
    level?: FeatureLevel;
    /** Daftar Admin & Unit Kerja: khusus Super Admin, tidak dapat dicentang. */
    superAdminOnly?: boolean;
    /** Penanda tur interaktif (`data-tour`), ditulis sebagai teks tetap (SPEC-TUR §4). */
    tour: string;
}

/**
 * Menu panel admin (Admin v2). Urutan mengikuti desain; Rujukan, Basis
 * Pengetahuan, dan Katalog Portal disisipkan di dekat menu yang berkaitan.
 */
type NavGroup = 'kerja' | 'pengetahuan' | 'konfigurasi' | 'admin';

/** Urutan & judul kelompok: kerja harian di atas, pengaturan di bawah. */
const GROUPS: { key: NavGroup; label: string }[] = [
    { key: 'kerja', label: 'Kerja harian' },
    { key: 'pengetahuan', label: 'Pengetahuan & wilayah' },
    { key: 'konfigurasi', label: 'Konfigurasi' },
    { key: 'admin', label: 'Administrasi' },
];

const NAV: NavEntry[] = [
    {
        group: 'kerja',
        label: 'Matriks Rekapan',
        href: '/admin/matriks',
        icon: LayoutGrid,
        match: '/admin/matriks',
        fitur: 'matriks',
        tour: 'menu.matriks',
    },
    { group: 'kerja', label: 'Manajemen Tiket', href: '/admin/tiket', icon: Ticket, match: '/admin/tiket', fitur: 'tiket', tour: 'menu.tiket' },
    {
        group: 'kerja',
        label: 'Pesan Masuk',
        href: '/admin/chat',
        icon: MessagesSquare,
        match: '/admin/chat',
        fitur: 'pesan_masuk',
        tour: 'menu.pesan_masuk',
    },
    { group: 'kerja', label: 'Rujukan', href: '/admin/rujukan', icon: Waypoints, match: '/admin/rujukan', fitur: 'rujukan', tour: 'menu.rujukan' },
    {
        group: 'kerja',
        label: 'Input Manual',
        href: '/admin/input-manual',
        icon: FilePenLine,
        match: '/admin/input-manual',
        fitur: 'input_manual',
        tour: 'menu.input_manual',
    },
    {
        group: 'kerja',
        label: 'Pengaduan Medsos',
        href: '/admin/medsos',
        icon: AtSign,
        match: '/admin/medsos',
        fitur: 'medsos',
        tour: 'menu.medsos',
    },
    {
        group: 'kerja',
        label: 'Tiket Internal',
        href: '/admin/tiket-internal',
        icon: Building2,
        match: '/admin/tiket-internal',
        fitur: 'tiket_internal',
        tour: 'menu.tiket_internal',
    },
    { group: 'kerja', label: 'Laporan WBS', href: '/admin/wbs', icon: ShieldAlert, match: '/admin/wbs', fitur: 'wbs', tour: 'menu.wbs' },
    {
        group: 'pengetahuan',
        label: 'Basis Pengetahuan',
        href: '/admin/pengetahuan',
        icon: Library,
        match: '/admin/pengetahuan',
        fitur: 'pengetahuan',
        tour: 'menu.pengetahuan',
    },
    {
        group: 'pengetahuan',
        label: 'Tinjau artikel',
        href: '/admin/pengetahuan/tinjau',
        icon: ClipboardCheck,
        match: '/admin/pengetahuan/tinjau',
        fitur: 'terbitkan_pengetahuan',
        level: 'kelola',
        tour: 'menu.terbitkan_pengetahuan',
    },
    {
        group: 'pengetahuan',
        label: 'Sebaran Wilayah',
        href: '/admin/kawasan',
        icon: Map,
        match: '/admin/kawasan',
        fitur: 'wilayah',
        tour: 'menu.wilayah',
    },
    { group: 'pengetahuan', label: 'Panduan Layanan', href: '/panduan', icon: BookOpen, match: '/panduan', tour: 'menu.panduan' },
    {
        group: 'konfigurasi',
        label: 'Manajemen Kanal',
        href: '/admin/kanal',
        icon: RadioTower,
        match: '/admin/kanal',
        fitur: 'kanal',
        tour: 'menu.kanal',
    },
    {
        group: 'konfigurasi',
        label: 'Katalog Portal',
        href: '/admin/portal',
        icon: Globe,
        match: '/admin/portal',
        fitur: 'portal',
        tour: 'menu.portal',
    },
    {
        group: 'konfigurasi',
        label: 'Pengaturan',
        href: '/admin/pengaturan',
        icon: Settings,
        match: '/admin/pengaturan',
        fitur: 'pengaturan',
        tour: 'menu.pengaturan',
    },
    {
        group: 'admin',
        label: 'Daftar Admin',
        href: '/admin/petugas',
        icon: Users,
        match: '/admin/petugas',
        superAdminOnly: true,
        tour: 'menu.petugas',
    },
    {
        group: 'admin',
        label: 'Unit Kerja',
        href: '/admin/unit-kerja',
        icon: Network,
        match: '/admin/unit-kerja',
        superAdminOnly: true,
        tour: 'menu.unit_kerja',
    },
    {
        group: 'admin',
        label: 'Tour',
        href: '/admin/tour',
        icon: GraduationCap,
        match: '/admin/tour',
        superAdminOnly: true,
        tour: 'menu.tour',
    },
    {
        group: 'admin',
        label: 'Kesehatan AI',
        href: '/admin/kesehatan-ai',
        icon: Activity,
        match: '/admin/kesehatan-ai',
        fitur: 'kesehatan_ai',
        tour: 'menu.kesehatan_ai',
    },
    {
        group: 'admin',
        label: 'Log Aktivitas',
        href: '/admin/log-aktivitas',
        icon: ScrollText,
        match: '/admin/log-aktivitas',
        fitur: 'log_aktivitas',
        tour: 'menu.log_aktivitas',
    },
];

const COLLAPSE_KEY = 'sigap-admin-sidebar';

/** Jumlah antrean "Menunggu petugas" yang ditampilkan (server mengirim satu lebih untuk tanda "5+"). */
const WAITING_SHOWN = 5;

/** Data akun admin tambahan dari HandleInertiaRequests. */
type AdminUser = { cakupan_tiket?: 'semua' | 'unit' | null; unit?: string | null };

/**
 * Label peran di menu akun: Super Admin; petugas bercakupan unit memakai nama
 * unitnya; admin lain cukup "Admin" (kawasan tugas tidak membatasi tiket).
 */
function roleLabelFor(isSuper: boolean, user: AdminUser | undefined): string {
    if (isSuper) return 'Super Admin';
    if (user?.cakupan_tiket === 'unit') return user.unit ? `Petugas Unit ${user.unit}` : 'Petugas Unit';
    return 'Admin';
}

export default function AdminLayout({ children, title, subtitle, actions, badge }: AdminLayoutProps) {
    const { auth, flash, chat_waiting: waiting, rujukan_perlu: rujukanPerlu, wbs_baru: wbsBaru } = usePage<SharedData>().props;
    const url = usePage().url;
    const chatUnread = useChatUnread();
    // Angka di menu dan lonceng ikut data terbaru di semua halaman panel.
    useLive({ only: ['chat_unread', 'chat_waiting', 'rujukan_perlu', 'wbs_baru', 'notifikasi'] });
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    // Suara + pemberitahuan browser: siapkan audio pada interaksi pertama, klik pemberitahuan membuka halamannya.
    useEffect(() => pasangPeringatan((u) => router.visit(u)), []);
    // Web Push: perangkat yang sudah mengizinkan pemberitahuan didaftarkan sekali per sesi browser,
    // supaya notifikasi tetap muncul walau tab ditutup.
    const vapid = usePage<SharedData>().props.push_vapid;
    useEffect(() => {
        if (!vapid || !browserAktif()) return;
        try {
            if (window.sessionStorage.getItem('cc.push.terdaftar') === vapid) return;
            void langganPush(vapid).then((ok) => ok && window.sessionStorage.setItem('cc.push.terdaftar', vapid));
        } catch {
            /* penyimpanan diblokir: abaikan */
        }
    }, [vapid]);

    const isSuper = Boolean(auth?.user?.is_admin && auth?.user?.role === 'super_admin');
    const matches = (match: string) => url === match || url.startsWith(match + '/') || url.startsWith(match + '?');
    const can = useFeature();
    const nav = NAV.filter((n) => (n.superAdminOnly ? isSuper : !n.fitur || can(n.fitur, n.level)));
    // Petugas layanan yang membuka panel: dasar pembagian otomatis (Pesan Masuk mengirim detaknya sendiri).
    useKehadiran({ enabled: can('pesan_masuk', 'kelola') && !url.startsWith('/admin/chat'), intervalMs: 60_000 });
    // Menu paling spesifik yang cocok (mis. "Tinjau artikel" di dalam Basis Pengetahuan).
    const current = NAV.filter((n) => matches(n.match)).sort((a, b) => b.match.length - a.match.length)[0];
    const isActive = (match: string) => current?.match === match;
    const userName = auth?.user?.name ?? 'Admin';
    const adminUser = auth?.user as AdminUser | undefined;
    const roleLabel = roleLabelFor(isSuper, adminUser);
    // Akun bercakupan unit tanpa unit kerja tidak melihat tiket apa pun.
    const unitMissing = !isSuper && adminUser?.cakupan_tiket === 'unit' && !adminUser.unit;
    const waitingShown = waiting ? waiting.slice(0, WAITING_SHOWN) : [];
    const waitingMore = (waiting?.length ?? 0) > WAITING_SHOWN;
    const waitingCount = waitingMore ? `${WAITING_SHOWN}+` : String(waitingShown.length);

    useEffect(() => {
        try {
            setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1');
        } catch {
            /* penyimpanan lokal tidak tersedia */
        }
    }, []);

    const toggleCollapsed = () => {
        setCollapsed((v) => {
            try {
                window.localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
            } catch {
                /* abaikan */
            }
            return !v;
        });
    };

    const sidebar = (compact: boolean, onNavigate?: () => void) => (
        <div className="flex h-full flex-col bg-[var(--adm-primary-deep)] text-[#c9d6e2]">
            <div className={cn('flex items-center gap-3 px-5 pt-5 pb-4', compact && 'justify-center px-3')}>
                <Link href="/admin" className="flex min-w-0 items-center gap-3" onClick={onNavigate}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[var(--adm-accent)] text-[var(--acd-heading,var(--adm-primary-deep))]">
                        <Headset className="h-5 w-5" aria-hidden="true" />
                    </span>
                    {!compact && (
                        <span className="min-w-0">
                            <span className="block font-[family-name:var(--font-heading)] text-lg leading-tight font-bold text-white">
                                Contact Center
                            </span>
                            <span className="block truncate text-[11px] text-[#9fb2c3]">Panel Admin · Contact Center</span>
                        </span>
                    )}
                </Link>
            </div>

            <nav data-tour="admin.menu" className={cn('flex-1 overflow-y-auto pb-4', compact ? 'px-2.5' : 'px-3.5')} aria-label="Menu admin">
                {GROUPS.map((g) => {
                    const items = nav.filter((n) => n.group === g.key);
                    if (items.length === 0) return null;
                    return (
                        <div key={g.key} className={cn(g.key !== 'kerja' && (compact ? 'mt-3 border-t border-white/10 pt-3' : 'mt-5'))}>
                            {!compact && (
                                <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-[#7f97ab] uppercase">{g.label}</p>
                            )}
                            <ul className="space-y-0.5">
                                {items.map((item) => (
                                    <li key={item.href}>
                                        <NavLink
                                            item={item}
                                            active={isActive(item.match)}
                                            compact={compact}
                                            onNavigate={onNavigate}
                                            count={
                                                item.href === '/admin/chat'
                                                    ? chatUnread
                                                    : item.href === '/admin/rujukan'
                                                      ? (rujukanPerlu ?? 0)
                                                      : item.href === '/admin/wbs'
                                                        ? (wbsBaru ?? 0)
                                                        : 0
                                            }
                                        />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    );
                })}

                {/* Antrean chat: hanya untuk admin dengan Pesan Masuk (server mengirim null bila tidak). */}
                {waiting &&
                    (compact ? (
                        <div data-tour="admin.antrean" className="mt-3 border-t border-white/10 pt-3">
                            <Link
                                href="/admin/chat?tab=menunggu"
                                onClick={onNavigate}
                                title={`Menunggu petugas: ${waitingShown.length === 0 ? 'tidak ada antrean' : `${waitingCount} percakapan`}`}
                                className="relative flex h-[38px] items-center justify-center rounded-lg text-[#9fb2c3] hover:bg-white/[0.06] hover:text-white"
                            >
                                <Hourglass className="h-[18px] w-[18px]" aria-hidden="true" />
                                <span className="sr-only">Menunggu petugas</span>
                                {waitingShown.length > 0 && (
                                    <span
                                        className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--adm-accent)] px-1.5 text-[11px] leading-none font-bold text-[var(--acd-heading,var(--adm-primary-deep))]"
                                        aria-label={`${waitingCount} percakapan menunggu petugas`}
                                    >
                                        {waitingCount}
                                    </span>
                                )}
                            </Link>
                        </div>
                    ) : (
                        <div data-tour="admin.antrean" className="mt-6">
                            <p className="px-2.5 pb-2 text-[10.5px] font-semibold tracking-[0.12em] text-[#7f97ab] uppercase">Menunggu petugas</p>
                            {waitingShown.length > 0 ? (
                                <ul className="space-y-0.5">
                                    {waitingShown.map((w) => (
                                        <li key={w.id}>
                                            <Link
                                                href={`/admin/chat?tab=menunggu&conversation=${w.id}`}
                                                onClick={onNavigate}
                                                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-[#c9d6e2] hover:bg-white/[0.06] hover:text-white"
                                            >
                                                <MessageCircle className="h-4 w-4 shrink-0 text-[var(--adm-accent)]" aria-hidden="true" />
                                                <span className="min-w-0 flex-1 truncate">
                                                    {w.nama}
                                                    {w.cuplikan ? <span className="text-[#9fb2c3]"> · {w.cuplikan}</span> : null}
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                    {waitingMore && (
                                        <li>
                                            <Link
                                                href="/admin/chat?tab=menunggu"
                                                onClick={onNavigate}
                                                className="block rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--adm-accent)] hover:bg-white/[0.06]"
                                            >
                                                Lihat semua antrean
                                            </Link>
                                        </li>
                                    )}
                                </ul>
                            ) : (
                                <p className="px-2.5 text-[13px] text-[#7f97ab]">Tidak ada antrean.</p>
                            )}
                        </div>
                    ))}
            </nav>

            <div className={cn('flex items-center gap-1 border-t border-white/10 py-3', compact ? 'flex-col px-2.5' : 'px-3.5')}>
                <button
                    type="button"
                    onClick={() => router.post('/keluar')}
                    className={cn(
                        'flex flex-1 items-center gap-3 rounded-lg px-2.5 py-2.5 text-[13.5px] font-medium text-[#f5a49c] hover:bg-white/[0.06]',
                        compact && 'w-full justify-center px-0',
                    )}
                    title={compact ? 'Keluar' : undefined}
                >
                    <LogOut className="h-[18px] w-[18px] shrink-0 text-[#f08a80]" aria-hidden="true" />
                    {!compact && 'Keluar'}
                </button>
                {!compact && (
                    <button
                        type="button"
                        onClick={toggleCollapsed}
                        className="hidden h-9 w-9 items-center justify-center rounded-lg text-[#9fb2c3] hover:bg-white/10 hover:text-white md:flex"
                        aria-label="Ciutkan menu"
                        title="Ciutkan menu"
                        data-tour="admin.ciutkan"
                    >
                        <ChevronsLeft className="h-4 w-4" />
                    </button>
                )}
                {compact && (
                    <button
                        type="button"
                        onClick={toggleCollapsed}
                        className="hidden w-full items-center justify-center rounded-lg py-2.5 text-[#9fb2c3] hover:bg-white/10 hover:text-white md:flex"
                        aria-label="Lebarkan menu"
                        data-tour="admin.ciutkan"
                    >
                        <ChevronsRight className="h-4 w-4" />
                    </button>
                )}
            </div>
        </div>
    );

    return (
        <div className="absol-admin min-h-screen bg-[var(--adm-bg)]">
            <Head title={`${title} — Admin Contact Center`} />

            <div className="flex">
                {/* Sidebar tetap (fixed) + ruang pengganti selebar sidebar, agar sidebar
                    selalu setinggi layar walau isi halaman lebih tinggi dari wadahnya. */}
                <div
                    aria-hidden="true"
                    className={cn('hidden shrink-0 transition-[width] duration-200 md:block print:hidden', collapsed ? 'w-[76px]' : 'w-64')}
                />
                <aside
                    className={cn(
                        'fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 md:block print:hidden',
                        collapsed ? 'w-[76px]' : 'w-64',
                    )}
                >
                    {sidebar(collapsed)}
                </aside>

                {mobileOpen && (
                    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu admin">
                        <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
                        <div className="absolute inset-y-0 left-0 w-[85%] max-w-xs shadow-xl">
                            <button
                                type="button"
                                onClick={() => setMobileOpen(false)}
                                className="absolute top-5 right-3 z-10 rounded-lg p-1.5 text-[#9fb2c3] hover:bg-white/10"
                                aria-label="Tutup menu"
                            >
                                <X className="h-5 w-5" />
                            </button>
                            {sidebar(false, () => setMobileOpen(false))}
                        </div>
                    </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col">
                    {/* Topbar: remah roti + notifikasi + akun */}
                    <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] px-4 md:px-7 print:hidden">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            className="-ml-1 rounded-lg p-1.5 text-[var(--adm-text-2)] hover:bg-[var(--adm-surface-2)] md:hidden"
                            aria-label="Buka menu"
                        >
                            <Menu className="h-6 w-6" />
                        </button>
                        <nav aria-label="Remah roti" data-tour="admin.judul" className="flex min-w-0 items-center gap-2 text-[13.5px]">
                            <Link href="/admin" className="hidden text-[var(--adm-text-3)] hover:text-[var(--adm-text)] sm:inline">
                                Panel Admin
                            </Link>
                            <ChevronRight className="hidden h-4 w-4 shrink-0 text-[var(--adm-text-3)] sm:block" aria-hidden="true" />
                            <span className="truncate font-semibold text-[var(--adm-text)]" aria-current="page">
                                {current?.label ?? title}
                            </span>
                        </nav>

                        <div className="ml-auto flex items-center gap-2 md:gap-3">
                            {can('pesan_masuk', 'kelola') && <ServingToggle serving={auth?.user?.melayani !== false} />}
                            <TombolPanduanAdmin />
                            <div data-tour="admin.tema" className="flex shrink-0">
                                <ThemeToggle tone="admin" />
                            </div>
                            <div data-tour="admin.lonceng" className="flex shrink-0">
                                <NotificationBell buttonClassName="relative flex h-9 w-9 items-center justify-center rounded-lg text-[var(--adm-text-3)] hover:bg-[var(--adm-surface-2)] hover:text-[var(--adm-text)]" />
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    {/* Cukup inisial: nama unit yang panjang tidak memakan ruang kepala halaman. */}
                                    <button
                                        type="button"
                                        data-tour="admin.akun"
                                        title={`${userName} · ${roleLabel}`}
                                        aria-label={`Menu akun ${userName}, ${roleLabel}`}
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-2 ring-transparent transition-shadow hover:ring-[var(--adm-primary-soft)] focus-visible:ring-[var(--adm-primary)] data-[state=open]:ring-[var(--adm-primary-soft)]"
                                    >
                                        <span
                                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--adm-primary)] text-sm font-semibold text-white"
                                            aria-hidden="true"
                                        >
                                            {userName.trim().charAt(0).toUpperCase()}
                                        </span>
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-72 p-0">
                                    <div className="flex gap-3 px-4 py-3.5">
                                        <span
                                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary)] text-base font-semibold text-white"
                                            aria-hidden="true"
                                        >
                                            {userName.trim().charAt(0).toUpperCase()}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="text-sm leading-snug font-semibold break-words text-[var(--adm-text)]">{userName}</p>
                                            {auth?.user?.username && (
                                                <p className="truncate font-[family-name:var(--font-mono)] text-xs text-[var(--adm-text-3)]">
                                                    {auth.user.username}
                                                </p>
                                            )}
                                            <p className="mt-2 flex items-start gap-1.5 text-xs text-[var(--adm-text-2)]">
                                                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                                <span>
                                                    {isSuper ? 'Super Admin' : adminUser?.cakupan_tiket === 'unit' ? 'Petugas Unit' : 'Admin'}
                                                </span>
                                            </p>
                                            {adminUser?.unit && (
                                                <p className="mt-1 flex items-start gap-1.5 text-xs leading-snug text-[var(--adm-text-2)]">
                                                    <Building2 className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                                    <span>{adminUser.unit}</span>
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <DropdownMenuSeparator className="my-0" />
                                    <div className="p-1.5">
                                        <DropdownMenuItem asChild className="gap-2.5 py-2">
                                            <Link href="/admin/pengaturan#profil">
                                                <UserCog className="h-4 w-4 text-[var(--adm-text-3)]" /> Profil & kata sandi
                                            </Link>
                                        </DropdownMenuItem>
                                    </div>
                                    <DropdownMenuSeparator className="my-0" />
                                    <div className="p-1.5">
                                        <DropdownMenuItem onSelect={() => router.post('/keluar')} className="gap-2.5 py-2 text-[var(--adm-danger)]">
                                            <LogOut className="h-4 w-4" /> Keluar
                                        </DropdownMenuItem>
                                    </div>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </header>

                    <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8 print:p-0">
                        {/* Judul halaman */}
                        <div className="mb-6 flex flex-wrap items-start gap-x-4 gap-y-3">
                            {/* Ponsel: judul selebar layar, aksi turun ke baris berikutnya. */}
                            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h1 className="text-2xl font-bold text-[var(--adm-text)] md:text-[32px] md:leading-tight">{title}</h1>
                                    {badge && (
                                        <span className="rounded-full bg-[var(--adm-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--adm-success)]">
                                            {badge}
                                        </span>
                                    )}
                                </div>
                                {subtitle && <p className="mt-1 max-w-[72ch] text-sm text-[var(--adm-text-2)]">{subtitle}</p>}
                            </div>
                            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                        </div>

                        {unitMissing && (
                            <div
                                role="status"
                                data-tour="admin.peringatan-unit"
                                className="mb-5 rounded-xl border border-[var(--adm-warning)]/30 bg-[var(--adm-warning-soft)] px-4 py-3 text-sm text-[var(--adm-text)]"
                            >
                                Akun Anda belum terhubung ke unit kerja, jadi belum ada tiket yang bisa ditampilkan. Hubungi Super Admin.
                            </div>
                        )}

                        <AlertKrisis />
                        <TawaranPemberitahuan />

                        {(flash?.success || flash?.error) && (
                            <div
                                role={flash.error ? 'alert' : 'status'}
                                className={cn(
                                    'mb-5 rounded-xl border px-4 py-3 text-sm',
                                    flash.success
                                        ? 'border-[var(--adm-success)]/20 bg-[var(--adm-success-soft)] text-[var(--adm-success)]'
                                        : 'border-[var(--adm-danger)]/20 bg-[var(--adm-danger-soft)] text-[var(--adm-danger)]',
                                )}
                            >
                                {flash.success ?? flash.error}
                            </div>
                        )}
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
}

function NavLink({
    item,
    active,
    compact,
    onNavigate,
    count = 0,
}: {
    item: NavEntry;
    active: boolean;
    compact: boolean;
    onNavigate?: () => void;
    count?: number;
}) {
    const Icon = item.icon;
    return (
        <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            title={compact ? item.label : undefined}
            data-tour={item.tour}
            className={cn(
                'relative flex h-[38px] items-center gap-3 rounded-lg px-2.5 text-[13.5px] transition-colors',
                active ? 'bg-white/[0.09] font-semibold text-white' : 'font-medium text-[#c9d6e2] hover:bg-white/[0.06] hover:text-white',
                compact && 'justify-center px-0',
            )}
        >
            <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-[var(--adm-accent)]' : 'text-[#9fb2c3]')} aria-hidden="true" />
            {!compact && <span className="flex-1 truncate">{item.label}</span>}
            {count > 0 && (
                <span
                    className={cn(
                        'flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--adm-accent)] px-1.5 text-[11px] leading-none font-bold text-[var(--acd-heading,var(--adm-primary-deep))]',
                        compact && 'absolute -top-1 -right-1',
                    )}
                    aria-label={`${count} perlu ditindaklanjuti`}
                >
                    {count > 99 ? '99+' : count}
                </span>
            )}
        </Link>
    );
}

export function AdminStat({
    label,
    value,
    unit,
    hint,
    tone = 'brand',
    icon: Icon,
}: {
    label: string;
    value: ReactNode;
    /** Satuan kecil di samping angka, mis. "tiket". */
    unit?: string;
    hint?: string;
    tone?: 'brand' | 'red' | 'green' | 'orange' | 'indigo';
    icon?: LucideIcon;
}) {
    // Kartu peringatan (merah) diberi bingkai & angka berwarna seperti kartu EWS di desain.
    const alert = tone === 'red';
    const iconTones: Record<string, string> = {
        brand: 'text-[var(--adm-text-2)]',
        red: 'text-[var(--adm-danger)]',
        green: 'text-[var(--adm-success)]',
        orange: 'text-[var(--adm-warning)]',
        indigo: 'text-[var(--adm-info)]',
    };
    return (
        <div
            className={cn(
                'rounded-xl border bg-[var(--acd-surface,#fff)] p-5',
                alert ? 'border-[var(--acd-danger-border,#f4c7c2)]' : 'border-[var(--adm-border)]',
            )}
        >
            <p className="flex items-center gap-2 text-[13px] text-[var(--adm-text-2)]">
                {Icon && <Icon className={cn('h-4 w-4 shrink-0', iconTones[tone])} aria-hidden="true" />}
                {label}
            </p>
            <div className="mt-2 flex items-baseline gap-1.5">
                <span
                    className={cn(
                        'font-[family-name:var(--font-heading)] text-[28px] leading-none font-bold tabular-nums md:text-[32px]',
                        alert ? 'text-[var(--adm-danger)]' : 'text-[var(--adm-text)]',
                    )}
                >
                    {value}
                </span>
                {unit && <span className="text-sm text-[var(--adm-text-2)]">{unit}</span>}
            </div>
            {hint && <p className="mt-2 text-xs text-[var(--adm-text-3)]">{hint}</p>}
        </div>
    );
}

/** Pil berwarna lembut dengan titik di depan (badge Admin v2). */
export function Pill({ tone, children }: { tone: 'danger' | 'warning' | 'info' | 'success' | 'neutral' | 'primary'; children: ReactNode }) {
    const styles: Record<string, string> = {
        danger: 'bg-[var(--adm-danger-soft)] text-[var(--adm-danger)]',
        warning: 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)]',
        info: 'bg-[var(--adm-info-soft)] text-[var(--adm-info)]',
        success: 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]',
        neutral: 'bg-[var(--acd-muted,#eef1f4)] text-[var(--adm-text-2)]',
        primary: 'bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]',
    };
    return (
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', styles[tone])}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
            {children}
        </span>
    );
}

export function StatusBadge({ value, label }: { value?: string | null; label?: string | null }) {
    const tones: Record<string, 'danger' | 'warning' | 'info' | 'success' | 'neutral' | 'primary'> = {
        // Palet tahap mengikuti desain Admin v2 (Matriks Rekapitulasi).
        baru: 'warning',
        verifikasi: 'info',
        diproses: 'primary',
        ditunda: 'neutral',
        selesai: 'success',
        ditolak: 'danger',
    };
    return <Pill tone={tones[value ?? ''] ?? 'neutral'}>{label ?? value ?? '—'}</Pill>;
}

export function ImpactBadge({ value, label }: { value?: string | null; label?: string | null }) {
    const tones: Record<string, 'danger' | 'warning' | 'info' | 'success' | 'neutral' | 'primary'> = {
        rendah: 'neutral',
        sedang: 'info',
        tinggi: 'warning',
        kritis: 'danger',
    };
    return <Pill tone={tones[value ?? ''] ?? 'neutral'}>{label ?? value ?? '—'}</Pill>;
}
