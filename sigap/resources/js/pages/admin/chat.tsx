import { Avatar, MessageItem, WaitingCitizenBar, formatMinutes, type ThreadMessage, type WaitingCitizen } from '@/components/sigap/chat-thread';
import { VerificationPanel, type ReferralPortal, type TicketOptions, type UnitOption } from '@/components/sigap/verifikasi-panel';
import { useLive } from '@/hooks/use-live';
import AdminLayout from '@/layouts/admin-layout';
import { useFeature } from '@/lib/fitur';
import { cn } from '@/lib/utils';
import { Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    BadgeCheck,
    Bot,
    CheckCircle2,
    ChevronUp,
    ClipboardCheck,
    Clock,
    Hand,
    Inbox,
    KeyRound,
    MessageCircleQuestion,
    MessagesSquare,
    Phone,
    Search,
    SendHorizontal,
    ShieldAlert,
    Ticket,
    UserPlus,
    UserRound,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Tab = 'menunggu' | 'dibalas' | 'tiket' | 'ai' | 'selesai' | 'semua';

interface Conversation {
    id: number;
    nama: string;
    inisial: string;
    tipe: 'warga' | 'tamu';
    subjek: string | null;
    cuplikan: string | null;
    unread: number;
    last_message_at: string | null;
    mode?: 'ai' | 'petugas';
    alasan?: string | null;
    diteruskan_at?: string | null;
    hasil?: string | null;
    referensi?: string | null;
    butuh_dihubungi?: boolean;
    petugas?: string | null;
    /** Nomor tiket yang masih berjalan. */
    tiket?: string | null;
    tunggu_warga?: WaitingCitizen | null;
}

interface Active {
    id: number;
    nama: string;
    inisial: string;
    tipe: 'warga' | 'tamu';
    username: string | null;
    jumlah_tiket: number | null;
    riwayat_tiket?: { nomor: string; judul: string; status: string | null; url: string }[];
    mulai: string | null;
    mode?: 'ai' | 'petugas';
    ringkasan?: string | null;
    alasan?: string | null;
    diteruskan_at?: string | null;
    referensi?: string | null;
    kontak?: string | null;
    petugas?: string | null;
    petugas_id?: number | null;
    milik_saya?: boolean;
    hasil?: string | null;
    ditutup_at?: string | null;
    catatan_tutup?: string | null;
    tiket?: {
        nomor: string;
        url: string;
        status: string | null;
        status_label: string | null;
        /** Tiket masih terbuka: percakapan dikawal sampai tiketnya selesai. */
        berjalan: boolean;
        unit: string | null;
        petugas: string | null;
        boleh_tutup: boolean;
        boleh_buka: boolean;
    } | null;
    /** Portal yang disarankan asisten; keputusan di petugas. */
    portal_saran?: string | null;
    tunggu_warga?: WaitingCitizen | null;
    rujukan?: { kode: string; portal: string | null; status: string; url: string }[];
    akun?: AccountInfo | null;
    data_diverifikasi_at?: string | null;
    messages: ThreadMessage[];
}

/** Akun warga yang didaftarkan / dipulihkan petugas dari percakapan ini. */
interface AccountInfo {
    nama: string;
    nik: string | null;
    /** aktivasi = akun baru; pemulihan = lupa kata sandi. */
    jenis: 'aktivasi' | 'pemulihan';
    status: 'aktif' | 'menunggu' | 'kedaluwarsa';
    didaftarkan_oleh: string | null;
    berlaku_sampai: string | null;
}

interface Props {
    conversations: Conversation[];
    active: Active | null;
    tab?: Tab;
    tab_counts?: Record<Tab, number>;
    /** Kata pencarian yang sedang berlaku (dicari di server). */
    cari?: string;
    ai_enabled?: boolean;
    kpi?: { percakapan: number; selesai_tanpa_petugas: number | null; tunggu_median_menit: number | null } | null;
    /** Label hasil dari server (tombol memakai label ringkas sendiri). */
    outcomes?: Record<string, string>;
    /** Portal tujuan rujukan yang dilacak sampai warga berhasil. */
    portal_rujukan?: ReferralPortal[];
    ticket_options?: TicketOptions;
    unit_options?: UnitOption[];
    pengingat_teks?: string;
}

/** `pendek`: label di deretan tab antrean yang sempit; label lengkap tetap untuk pembaca layar dan tooltip. */
const TABS: { value: Tab; label: string; pendek: string; icon: LucideIcon; hint: string }[] = [
    { value: 'menunggu', label: 'Menunggu dibalas', pendek: 'Menunggu', icon: Clock, hint: 'Pesan terakhir warga belum dibalas petugas.' },
    { value: 'dibalas', label: 'Sedang dibalas', pendek: 'Dibalas', icon: MessagesSquare, hint: 'Sudah dibalas petugas, menunggu jawaban warga.' },
    { value: 'tiket', label: 'Tiket berjalan', pendek: 'Tiket', icon: Ticket, hint: 'Sudah jadi tiket dan dikawal sampai selesai.' },
    { value: 'ai', label: 'Dijawab AI', pendek: 'AI', icon: Bot, hint: 'Sedang dijawab asisten. Ambil bila perlu campur tangan.' },
    { value: 'selesai', label: 'Selesai', pendek: 'Selesai', icon: CheckCircle2, hint: 'Ditutup dengan hasil: terjawab, tiket, atau dirujuk.' },
    { value: 'semua', label: 'Semua', pendek: 'Semua', icon: Inbox, hint: 'Seluruh percakapan, terbaru di atas.' },
];

export default function Chat({
    conversations,
    active,
    tab = 'semua',
    tab_counts: tabCounts,
    cari = '',
    ai_enabled: aiEnabled = false,
    kpi,
    portal_rujukan: referralPortals = [],
    ticket_options: ticketOptions,
    unit_options: unitOptions = [],
    pengingat_teks: nudgeText = '',
}: Props) {
    // Pesan, daftar, dan jumlah per tab masuk sendiri.
    useLive({ topics: ['chat', 'tiket', 'rujukan'], only: ['active', 'conversations', 'tab_counts', 'kpi'] });

    const [search, setSearch] = useState(cari);
    // Konfirmasi sebelum mengambil alih percakapan yang dipegang petugas lain.
    const [confirmTake, setConfirmTake] = useState(false);
    // Panel aksi yang sedang terbuka di bawah tombol hasil (satu per waktu).
    const [panelOpen, setPanelOpen] = useState(false);
    const [accountMode, setAccountMode] = useState<AccountMode>(null);
    // Detail konteks terbuka di layar lebar; di HP ditutup agar pesan langsung terlihat.
    const [detailsOpen, setDetailsOpen] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth >= 1024));
    // Di layar kecil daftar dan percakapan tampil bergantian.
    const [mobileThread, setMobileThread] = useState(() =>
        typeof window === 'undefined' ? false : new URLSearchParams(window.location.search).has('conversation'),
    );
    const reply = useForm({ body: '' });
    const bottomRef = useRef<HTMLDivElement>(null);

    const activeId = active?.id;
    // Tab "Dijawab AI" hanya tampil bila asisten aktif atau masih ada isinya.
    const visibleTabs = TABS.filter((t) => t.value !== 'ai' || aiEnabled || (tabCounts?.ai ?? 0) > 0);
    const searchParam = cari ? { q: cari } : {};

    // Pencarian dijalankan di server (semua percakapan, bukan hanya yang termuat).
    useEffect(() => {
        const q = search.trim();
        if (q === cari) return;
        const t = window.setTimeout(() => {
            router.get(
                '/admin/chat',
                { tab, ...(q ? { q } : {}), ...(activeId ? { conversation: activeId } : {}) },
                { preserveState: true, preserveScroll: true, replace: true, only: ['conversations', 'tab_counts', 'cari'] },
            );
        }, 350);
        return () => window.clearTimeout(t);
    }, [search, cari, tab, activeId]);
    const closed = Boolean(active?.ditutup_at);

    // Pastikan URL memuat ?conversation=… agar reload berikutnya tetap di utas yang sama.
    // Cukup ganti URL di sisi klien. Saat muat pertama router Inertia belum menulis
    // riwayatnya (memanggilnya langsung melempar galat), jadi tunggu sampai siap.
    useEffect(() => {
        if (!activeId) return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('conversation') === String(activeId)) return;
        params.set('tab', tab);
        params.set('conversation', String(activeId));
        let t = 0;
        let tries = 0;
        const sync = () => {
            if (!window.history.state?.page) {
                if (++tries < 40) t = window.setTimeout(sync, 25);
                return;
            }
            router.replace({ url: `/admin/chat?${params}`, preserveState: true, preserveScroll: true });
        };
        t = window.setTimeout(sync, 0);
        return () => window.clearTimeout(t);
    }, [activeId, tab]);

    // Formulir akun dan konfirmasi ambil alih tertutup lagi saat pindah percakapan.
    useEffect(() => {
        setAccountMode(null);
        setConfirmTake(false);
        setPanelOpen(false);
    }, [activeId]);

    // Gulir ke pesan terbaru saat utas berganti atau pesan bertambah.
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ block: 'end' });
    }, [activeId, active?.messages.length]);

    const open = (id: number) => {
        setMobileThread(true);
        router.get('/admin/chat', { tab, ...searchParam, conversation: id }, { preserveState: true, preserveScroll: true });
    };
    const switchTab = (value: Tab) => router.get('/admin/chat', { tab: value, ...searchParam }, { preserveScroll: true });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!active || reply.data.body.trim() === '') return;
        reply.post(`/admin/chat/${active.id}/balas`, { preserveScroll: true, onSuccess: () => reply.reset('body') });
    };

    // Akses Lihat saja: boleh membaca, tanpa membalas/mengambil/menutup/merujuk.
    const can = useFeature();
    const canAct = can('pesan_masuk', 'kelola');
    // Menerbitkan tiket dari chat memakai formulir Input Manual.
    const canIssue = can('input_manual', 'kelola');
    // `dari`: petugas yang terlihat sekarang; server menolak bila sudah diambil orang lain sejak itu.
    const take = () =>
        active &&
        router.post(
            `/admin/chat/${active.id}/ambil`,
            { dari: active.petugas_id ?? null },
            { preserveScroll: true, onFinish: () => setConfirmTake(false) },
        );
    const close = (hasil: string) => active && router.post(`/admin/chat/${active.id}/tutup`, { hasil }, { preserveScroll: true });
    const running = active?.tiket?.berjalan ? active.tiket : null;
    const canDispose = can('disposisi', 'kelola');

    return (
        <AdminLayout
            title={aiEnabled ? 'Pesan Masuk' : 'Pesan Masuk (Live Chat)'}
            badge={aiEnabled ? 'Asisten AI aktif' : undefined}
            subtitle={aiEnabled ? 'Percakapan yang diteruskan asisten dan live chat warga.' : 'Percakapan langsung dengan warga.'}
        >
            {kpi && (
                <div
                    data-tour="pesan.kpi"
                    className={cn(
                        'mb-4 grid-cols-3 divide-x divide-gray-200 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)]',
                        mobileThread && active ? 'hidden lg:grid' : 'grid',
                    )}
                >
                    <Kpi label="Selesai tanpa petugas" value={kpi.selesai_tanpa_petugas === null ? '—' : `${kpi.selesai_tanpa_petugas}%`} />
                    <Kpi label="Waktu tunggu petugas" value={kpi.tunggu_median_menit === null ? '—' : `${kpi.tunggu_median_menit} mnt`} />
                    <Kpi label="Percakapan 30 hari" value={String(kpi.percakapan)} />
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
                {/* Antrean */}
                <section
                    aria-label="Daftar percakapan"
                    className={cn(
                        'flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] lg:h-[calc(100vh-15rem)] lg:min-h-[560px]',
                        mobileThread && active ? 'hidden lg:flex' : 'flex',
                    )}
                >
                    <div className="space-y-3 border-b border-gray-200 p-4">
                        {tabCounts && (
                            <div
                                data-tour="pesan.tabs"
                                className="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1"
                                role="tablist"
                                aria-label="Status percakapan"
                            >
                                {visibleTabs.map((t) => (
                                    <button
                                        key={t.value}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === t.value}
                                        onClick={() => switchTab(t.value)}
                                        aria-label={`${t.label}: ${tabCounts[t.value] ?? 0}`}
                                        title={`${t.label}. ${t.hint}`}
                                        className={cn(
                                            'flex min-w-0 flex-auto flex-col items-center gap-0.5 rounded-md px-1.5 py-2 text-center text-xs leading-none font-medium whitespace-nowrap transition-colors',
                                            tab === t.value
                                                ? 'text-primary bg-[var(--acd-surface,#fff)] shadow-sm'
                                                : 'text-gray-600 hover:text-gray-900',
                                        )}
                                    >
                                        <span className="text-base leading-none font-semibold tabular-nums">{tabCounts[t.value] ?? 0}</span>
                                        <span className="max-w-full truncate">{t.pendek}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <div data-tour="pesan.cari" className="relative">
                            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                            <label htmlFor="cari-percakapan" className="sr-only">
                                Cari percakapan
                            </label>
                            <input
                                id="cari-percakapan"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                maxLength={100}
                                placeholder="Cari nama, isi pesan, atau REF-…"
                                className="focus:border-primary focus:ring-primary/20 h-10 w-full rounded-lg border border-gray-300 pr-3 pl-9 text-sm outline-none focus:ring-2"
                            />
                        </div>
                    </div>

                    <ul data-tour="pesan.daftar" className="flex-1 divide-y divide-gray-100 overflow-y-auto">
                        {conversations.length === 0 ? (
                            <li className="p-8 text-center text-sm text-gray-500">
                                {cari ? `Tidak ada percakapan yang cocok dengan "${cari}" di tab ini.` : 'Tidak ada percakapan di sini.'}
                            </li>
                        ) : (
                            conversations.map((c, i) => (
                                <li key={c.id} data-tour={i === 0 ? 'pesan.baris-pertama' : undefined}>
                                    <button
                                        type="button"
                                        onClick={() => open(c.id)}
                                        aria-current={active?.id === c.id ? 'true' : undefined}
                                        className={cn(
                                            'flex w-full gap-3 px-4 py-3.5 text-left transition-colors',
                                            active?.id === c.id ? 'bg-brand-soft' : 'hover:bg-gray-50',
                                        )}
                                    >
                                        <Avatar label={c.inisial} tone={c.mode === 'ai' && !c.hasil ? 'ai' : 'person'} />
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-baseline justify-between gap-2">
                                                <span className="flex min-w-0 items-center gap-1 font-semibold text-gray-900">
                                                    <span className="truncate">{c.nama}</span>
                                                    {c.tipe === 'warga' && (
                                                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Warga terdaftar" />
                                                    )}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'shrink-0 text-xs',
                                                        c.diteruskan_at && !c.hasil ? 'font-semibold text-amber-800' : 'text-gray-500',
                                                    )}
                                                >
                                                    {formatRelative(c.diteruskan_at && !c.hasil ? c.diteruskan_at : c.last_message_at)}
                                                </span>
                                            </span>
                                            <span className="mt-0.5 line-clamp-2 text-sm text-gray-600">{c.cuplikan ?? c.subjek ?? '—'}</span>
                                            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                                {c.mode === 'ai' && !c.hasil && <Tag tone="violet">Dijawab AI</Tag>}
                                                {c.alasan && !c.hasil && !c.tiket && <Tag tone="amber">{c.alasan}</Tag>}
                                                {c.butuh_dihubungi && <Tag tone="sky">Minta dihubungi</Tag>}
                                                {c.tiket && <Tag tone="sky">{c.tiket}</Tag>}
                                                {c.tunggu_warga?.lewat && <WaitingTag waiting={c.tunggu_warga} />}
                                                {c.hasil && <Tag tone="green">{c.hasil}</Tag>}
                                                {c.petugas && <span className="text-xs text-gray-500">Ditangani: {c.petugas}</span>}
                                                {c.unread > 0 && (
                                                    <span className="ml-auto rounded-full bg-[oklch(0.577_0.245_27.325)] px-2 py-0.5 text-[11px] font-semibold text-white">
                                                        {c.unread}
                                                    </span>
                                                )}
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            ))
                        )}
                    </ul>
                </section>

                {/* Percakapan */}
                <section
                    aria-label="Percakapan"
                    className={cn(
                        'min-w-0 flex-col gap-4 lg:flex lg:h-[calc(100vh-15rem)] lg:min-h-[560px]',
                        mobileThread && active ? 'flex' : 'hidden lg:flex',
                    )}
                >
                    {!active ? (
                        <EmptyState counts={tabCounts} tabs={visibleTabs} onPick={switchTab} />
                    ) : (
                        <>
                            {/* Kartu konteks: di layar lebar dibatasi setengah tinggi panel dan bisa digulir,
                                supaya utas pesan dan kolom balasan tetap di dalam panel. Lebih tinggi saat isian tiket terbuka. */}
                            <div
                                className={cn(
                                    'shrink-0 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] lg:overflow-y-auto',
                                    panelOpen ? 'lg:max-h-[72%]' : 'lg:max-h-[50%]',
                                )}
                            >
                                <div data-tour="pesan.kepala" className="flex items-center gap-3 p-4">
                                    <button
                                        type="button"
                                        onClick={() => setMobileThread(false)}
                                        className="-ml-1 rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 lg:hidden"
                                        aria-label="Kembali ke daftar"
                                    >
                                        <ArrowLeft className="h-5 w-5" />
                                    </button>
                                    <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-600 sm:flex">
                                        <UserRound className="h-5 w-5" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <h2 className="flex items-center gap-1.5 text-base font-semibold text-gray-900">
                                            <span className="truncate">{active.nama}</span>
                                            {active.tipe === 'warga' && (
                                                <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Warga terdaftar" />
                                            )}
                                        </h2>
                                        <p className="truncate text-sm text-gray-600">
                                            {active.tipe === 'warga'
                                                ? `Warga terdaftar${active.username ? ` · ${active.username}` : ''}`
                                                : 'Tamu · nama diisi sendiri'}
                                            {active.referensi ? ` · ${active.referensi}` : ''}
                                        </p>
                                        <p className="truncate text-xs text-gray-500">{handlerLabel(active, closed)}</p>
                                    </div>
                                    {canAct && !closed && !active.milik_saya && (
                                        <button
                                            type="button"
                                            data-tour="pesan.ambil"
                                            onClick={() => (active.petugas ? setConfirmTake(true) : take())}
                                            aria-expanded={active.petugas ? confirmTake : undefined}
                                            className="hover:border-primary hover:text-primary flex h-10 shrink-0 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-800"
                                        >
                                            <Hand className="h-4 w-4" aria-hidden="true" />
                                            <span className="hidden sm:inline">
                                                {active.petugas ? `Ambil alih dari ${active.petugas}` : 'Ambil percakapan'}
                                            </span>
                                            <span className="sm:hidden">{active.petugas ? 'Ambil alih' : 'Ambil'}</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        data-tour="pesan.tombol-detail"
                                        onClick={() => setDetailsOpen((v) => !v)}
                                        aria-expanded={detailsOpen}
                                        aria-label={detailsOpen ? 'Sembunyikan detail' : 'Tampilkan detail'}
                                        className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                                    >
                                        <ChevronUp className={cn('h-5 w-5 transition-transform', !detailsOpen && 'rotate-180')} />
                                    </button>
                                </div>

                                {canAct && !closed && confirmTake && active.petugas && !active.milik_saya && (
                                    <div
                                        role="alert"
                                        className="flex flex-wrap items-center gap-3 border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
                                    >
                                        <span className="min-w-0 flex-1">
                                            Percakapan ini sedang ditangani <b>{active.petugas}</b>. Bila Anda ambil alih, Anda yang menjadi
                                            penanggung jawab.
                                        </span>
                                        <span className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setConfirmTake(false)}
                                                className="rounded-lg px-3 py-1.5 text-gray-700 hover:bg-amber-100"
                                            >
                                                Batal
                                            </button>
                                            <button
                                                type="button"
                                                onClick={take}
                                                className="bg-primary hover:bg-primary/90 rounded-lg px-3 py-1.5 font-medium text-white"
                                            >
                                                Ya, ambil alih
                                            </button>
                                        </span>
                                    </div>
                                )}

                                {/* Aksi paling atas: selalu terlihat tanpa menggulir kartu, di luar blok detail yang bisa diciutkan. */}
                                <div data-tour="pesan.aksi" className="space-y-3 border-t border-gray-100 p-4">
                                    {closed ? (
                                        <div
                                            data-tour="pesan.ditutup"
                                            className="flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
                                        >
                                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                            <span>
                                                Ditutup: <b>{active.hasil}</b>
                                                {active.catatan_tutup && <span className="mt-0.5 block">Catatan: {active.catatan_tutup}</span>}
                                            </span>
                                            {active.tiket && (
                                                <Link href={active.tiket.url} className="text-primary ml-auto font-semibold hover:underline">
                                                    Buka {active.tiket.nomor}
                                                </Link>
                                            )}
                                        </div>
                                    ) : !canAct ? (
                                        <p data-tour="pesan.hanya-lihat" className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
                                            Anda hanya dapat membaca percakapan. Membalas dan menindaklanjuti butuh akses Kelola dari Super Admin.
                                        </p>
                                    ) : (
                                        <>
                                            {running ? (
                                                <TicketStrip ticket={running} />
                                            ) : (
                                                <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
                                                    {canIssue && (
                                                        <ActionButton
                                                            data-tour="pesan.aksi-tiket"
                                                            icon={ClipboardCheck}
                                                            onClick={() => setPanelOpen((v) => !v)}
                                                            expanded={panelOpen}
                                                            primary
                                                            className="col-span-2 2xl:col-span-1"
                                                        >
                                                            Verifikasi & disposisi
                                                        </ActionButton>
                                                    )}
                                                    <ActionButton
                                                        data-tour="pesan.aksi-terjawab"
                                                        icon={CheckCircle2}
                                                        onClick={() => close('terjawab_petugas')}
                                                    >
                                                        Sudah terjawab
                                                    </ActionButton>
                                                    <ActionButton data-tour="pesan.aksi-inspektorat" icon={ShieldAlert} onClick={() => close('wbs')}>
                                                        Rujuk ke Inspektorat
                                                    </ActionButton>
                                                </div>
                                            )}
                                            {canIssue && !running && panelOpen && ticketOptions && (
                                                <VerificationPanel
                                                    key={active.id}
                                                    conversationId={active.id}
                                                    options={ticketOptions}
                                                    portals={referralPortals}
                                                    suggestedPortal={active.portal_saran ?? null}
                                                    units={unitOptions}
                                                    canDispose={canDispose}
                                                    onCancel={() => setPanelOpen(false)}
                                                />
                                            )}
                                            {active.tunggu_warga && (
                                                <WaitingCitizenBar
                                                    key={`t-${active.id}`}
                                                    conversationId={active.id}
                                                    waiting={active.tunggu_warga}
                                                    nudgeText={nudgeText}
                                                    canClose={running === null || running.boleh_tutup}
                                                    ticket={running?.nomor}
                                                />
                                            )}
                                        </>
                                    )}
                                </div>

                                {canAct && (
                                    <AccountStrip
                                        key={active.id}
                                        conversationId={active.id}
                                        guest={active.tipe === 'tamu'}
                                        account={active.akun ?? null}
                                        defaultName={active.nama}
                                        defaultContact={active.kontak ?? null}
                                        mode={accountMode}
                                        onMode={setAccountMode}
                                    />
                                )}

                                {canAct && !closed && (
                                    <DataConfirmStrip
                                        key={`k-${active.id}`}
                                        conversationId={active.id}
                                        defaultName={active.nama}
                                        verifiedAt={active.data_diverifikasi_at ?? null}
                                    />
                                )}

                                {detailsOpen && (
                                    <div data-tour="pesan.detail" className="border-t border-gray-100 p-4">
                                        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1.2fr]">
                                            {(aiEnabled || active.ringkasan) && (
                                                <div className="sm:col-span-2 xl:col-span-1">
                                                    <dt className="text-xs text-gray-500">Ringkasan asisten</dt>
                                                    <dd className="mt-0.5 text-gray-800">
                                                        {active.ringkasan ?? 'Belum ada ringkasan; percakapan belum diteruskan asisten.'}
                                                    </dd>
                                                </div>
                                            )}
                                            <div>
                                                <dt className="text-xs text-gray-500">Kontak</dt>
                                                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-gray-900">
                                                    {active.kontak ? (
                                                        <>
                                                            <Phone className="h-3.5 w-3.5 text-gray-500" aria-hidden="true" /> {active.kontak}
                                                        </>
                                                    ) : (
                                                        <span className="font-normal text-gray-500">Tidak ada</span>
                                                    )}
                                                </dd>
                                                {active.alasan && (
                                                    <>
                                                        <dt className="mt-3 text-xs text-gray-500">Alasan diteruskan</dt>
                                                        <dd className="mt-0.5 font-medium text-gray-900">
                                                            {active.alasan}
                                                            {active.diteruskan_at ? (
                                                                <span className="font-normal text-gray-500">
                                                                    {' '}
                                                                    · {formatDateTime(active.diteruskan_at)}
                                                                </span>
                                                            ) : null}
                                                        </dd>
                                                    </>
                                                )}
                                            </div>
                                            <div>
                                                <dt className="text-xs text-gray-500">Riwayat tiket</dt>
                                                <dd className="mt-0.5">
                                                    {active.riwayat_tiket && active.riwayat_tiket.length > 0 ? (
                                                        <ul className="space-y-1">
                                                            {active.riwayat_tiket.map((t) => (
                                                                <li key={t.nomor}>
                                                                    <Link href={t.url} className="text-primary font-medium hover:underline">
                                                                        {t.nomor}
                                                                    </Link>{' '}
                                                                    <span className="text-gray-500">· {t.status}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    ) : (
                                                        <span className="text-gray-500">
                                                            {active.tipe === 'tamu' ? 'Tamu belum dapat dikenali' : 'Belum ada tiket'}
                                                        </span>
                                                    )}
                                                </dd>
                                                {active.rujukan && active.rujukan.length > 0 && (
                                                    <>
                                                        <dt className="mt-3 text-xs text-gray-500">Rujukan</dt>
                                                        <dd className="mt-0.5">
                                                            <ul className="space-y-1">
                                                                {active.rujukan.map((r) => (
                                                                    <li key={r.kode}>
                                                                        <Link href={r.url} className="text-primary font-medium hover:underline">
                                                                            {r.portal}
                                                                        </Link>{' '}
                                                                        <span className="text-gray-500">· {r.status}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </dd>
                                                    </>
                                                )}
                                            </div>
                                        </dl>
                                    </div>
                                )}
                            </div>

                            {/* Pesan */}
                            <div
                                data-tour="pesan.utas"
                                className="min-h-[360px] flex-1 overflow-y-auto rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] p-4 md:p-6 lg:min-h-0"
                            >
                                {active.mode === 'ai' && !closed && (
                                    <p data-tour="pesan.catatan-ai" className="mb-5 rounded-lg bg-violet-50 px-4 py-2.5 text-sm text-violet-900">
                                        Sedang dijawab asisten AI. Membalas atau mengambil percakapan akan menghentikan AI.
                                    </p>
                                )}
                                <ol className="space-y-6">
                                    {active.messages.map((m) => (
                                        <MessageItem key={m.id} message={m} participant={active.nama} initial={active.inisial} />
                                    ))}
                                </ol>
                                <div ref={bottomRef} />
                            </div>

                            {/* Kolom tulis */}
                            {closed && !(running && canAct) ? (
                                <p className="shrink-0 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] px-4 py-3 text-center text-sm text-gray-600">
                                    Percakapan ditutup. Akan terbuka lagi bila warga menulis pesan baru.
                                </p>
                            ) : !canAct ? (
                                <p
                                    data-tour="pesan.balas-lihat"
                                    className="shrink-0 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] px-4 py-3 text-center text-sm text-gray-600"
                                >
                                    Akses Anda hanya Lihat, jadi tidak dapat membalas percakapan ini.
                                </p>
                            ) : (
                                <form data-tour="pesan.balas" onSubmit={submit} className="flex shrink-0 items-center gap-3">
                                    <label htmlFor="balasan" className="sr-only">
                                        Balasan untuk warga
                                    </label>
                                    <input
                                        id="balasan"
                                        value={reply.data.body}
                                        onChange={(e) => reply.setData('body', e.target.value)}
                                        placeholder={`Tulis balasan untuk ${active.nama}…`}
                                        autoComplete="off"
                                        className="focus:border-primary focus:ring-primary/20 h-12 min-w-0 flex-1 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-4 text-[15px] outline-none focus:ring-2"
                                    />
                                    <button
                                        type="submit"
                                        disabled={reply.processing || reply.data.body.trim() === ''}
                                        aria-label="Kirim balasan"
                                        className="bg-primary hover:bg-primary/90 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-white disabled:opacity-50"
                                    >
                                        <SendHorizontal className="h-5 w-5" />
                                    </button>
                                </form>
                            )}
                        </>
                    )}
                </section>
            </div>
        </AdminLayout>
    );
}

type AccountMode = 'daftar' | 'pulihkan' | null;

/**
 * Akun warga dari percakapan. Masalah warga dijawab dulu, lalu petugas
 * membantu administrasinya lewat chat:
 * - Daftarkan akun: cukup NIK, nama, dan nomor HP.
 * - Pulihkan akun (lupa kata sandi): cocokkan NIK + nomor HP terdaftar.
 * Tautan "buat kata sandi" dikirim ke chat warga; tanpa surel.
 */
function AccountStrip({
    conversationId,
    guest,
    account,
    defaultName,
    defaultContact,
    mode,
    onMode,
}: {
    conversationId: number;
    guest: boolean;
    account: AccountInfo | null;
    defaultName: string;
    defaultContact: string | null;
    mode: AccountMode;
    onMode: (mode: AccountMode) => void;
}) {
    const isPhone = defaultContact !== null && /^[\d\s.+-]+$/.test(defaultContact);
    const form = useForm({
        nik: '',
        nama: defaultName === 'Tamu' ? '' : defaultName,
        telepon: isPhone ? defaultContact : '',
        email: defaultContact !== null && defaultContact.includes('@') ? defaultContact : '',
        konfirmasi: false as boolean,
    });
    const resend = () => router.post(`/admin/chat/${conversationId}/akun/kirim-ulang`, {}, { preserveScroll: true });
    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/chat/${conversationId}/akun`, { preserveScroll: true, onSuccess: () => onMode(null) });
    };
    const inputClass = 'focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none';

    if (account) {
        const recovery = account.jenis === 'pemulihan';
        if (account.status === 'aktif') {
            if (recovery) {
                return (
                    <p className="flex items-center gap-2 border-t border-gray-100 px-4 py-2.5 text-sm text-gray-600">
                        <BadgeCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                        Kata sandi baru sudah dibuat warga
                    </p>
                );
            }
            return account.didaftarkan_oleh ? (
                <p className="flex items-center gap-2 border-t border-gray-100 px-4 py-2.5 text-sm text-gray-600">
                    <BadgeCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Akun aktif · didaftarkan {account.didaftarkan_oleh}
                </p>
            ) : null;
        }

        const expired = account.status === 'kedaluwarsa';
        return (
            <div
                data-tour="pesan.akun-tautan"
                className="flex flex-wrap items-center gap-3 border-t border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
                <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    {recovery ? 'Pemulihan akun' : 'Akun'} <b>{account.nama}</b>
                    {account.nik ? <span className="font-mono"> · {account.nik}</span> : null}
                    {recovery ? ': tautan kata sandi baru sudah dikirim.' : ' sudah dibuat.'}{' '}
                    {expired
                        ? 'Tautannya sudah kedaluwarsa.'
                        : `Menunggu warga membuat kata sandi${recovery ? ' baru' : ''} (tautan berlaku sampai ${account.berlaku_sampai ? formatDateTime(account.berlaku_sampai) : '—'}).`}
                </span>
                <button
                    type="button"
                    onClick={resend}
                    className="h-9 shrink-0 rounded-lg border border-amber-300 bg-[var(--acd-surface,#fff)] px-3 text-sm font-medium text-amber-900 hover:border-amber-500"
                >
                    {expired ? 'Kirim tautan baru' : 'Kirim ulang tautan'}
                </button>
            </div>
        );
    }

    if (!guest) return null;

    return (
        <div data-tour="pesan.akun" className="border-t border-gray-100">
            {mode === null ? (
                <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm text-gray-600">
                    <span className="min-w-0 flex-1 basis-60">
                        Belum masuk dengan akun. Setelah masalahnya terjawab, bantu daftarkan akun atau pulihkan akun yang lupa kata sandinya.
                    </span>
                    <button
                        type="button"
                        onClick={() => onMode('pulihkan')}
                        className="hover:border-primary hover:text-primary flex h-9 shrink-0 items-center gap-2 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 font-medium text-gray-800"
                    >
                        <KeyRound className="h-4 w-4" aria-hidden="true" /> Lupa kata sandi
                    </button>
                    <button
                        type="button"
                        onClick={() => onMode('daftar')}
                        className="hover:border-primary hover:text-primary flex h-9 shrink-0 items-center gap-2 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 font-medium text-gray-800"
                    >
                        <UserPlus className="h-4 w-4" aria-hidden="true" /> Daftarkan akun
                    </button>
                </div>
            ) : mode === 'pulihkan' ? (
                <RecoverForm conversationId={conversationId} defaultContact={isPhone ? defaultContact : ''} onDone={() => onMode(null)} />
            ) : (
                <form onSubmit={submit} className="space-y-3 bg-gray-50 p-4">
                    <p className="text-sm text-gray-700">
                        Tanyakan NIK dan nama sesuai KTP lewat chat. Warga akan menerima tombol untuk membuat kata sandinya sendiri, tanpa perlu
                        surel.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="akun-nik" className="mb-1 block text-xs font-semibold text-gray-700">
                                NIK (16 digit)
                            </label>
                            <input
                                id="akun-nik"
                                inputMode="numeric"
                                maxLength={16}
                                value={form.data.nik}
                                onChange={(e) => form.setData('nik', e.target.value.replace(/\D/g, ''))}
                                className={cn(inputClass, 'font-mono')}
                                autoComplete="off"
                            />
                            {form.errors.nik && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.nik}</p>}
                        </div>
                        <div>
                            <label htmlFor="akun-nama" className="mb-1 block text-xs font-semibold text-gray-700">
                                Nama sesuai KTP
                            </label>
                            <input
                                id="akun-nama"
                                value={form.data.nama}
                                onChange={(e) => form.setData('nama', e.target.value)}
                                className={inputClass}
                                autoComplete="off"
                            />
                            {form.errors.nama && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.nama}</p>}
                        </div>
                        <div>
                            <label htmlFor="akun-telepon" className="mb-1 block text-xs font-semibold text-gray-700">
                                Nomor HP / WhatsApp <span className="font-normal text-gray-500">(opsional)</span>
                            </label>
                            <input
                                id="akun-telepon"
                                inputMode="tel"
                                value={form.data.telepon}
                                onChange={(e) => form.setData('telepon', e.target.value)}
                                placeholder="08…"
                                className={inputClass}
                                autoComplete="off"
                            />
                            {form.errors.telepon && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.telepon}</p>}
                        </div>
                        <div>
                            <label htmlFor="akun-email" className="mb-1 block text-xs font-semibold text-gray-700">
                                Surel <span className="font-normal text-gray-500">(opsional)</span>
                            </label>
                            <input
                                id="akun-email"
                                type="email"
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className={inputClass}
                                autoComplete="off"
                            />
                            {form.errors.email && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.email}</p>}
                        </div>
                    </div>
                    <label className="flex items-start gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={form.data.konfirmasi}
                            onChange={(e) => form.setData('konfirmasi', e.target.checked)}
                            className="accent-primary mt-0.5 h-4 w-4"
                        />
                        <span>Saya sudah mencocokkan identitas warga, dan warga setuju datanya disimpan untuk layanan pengaduan (UU PDP).</span>
                    </label>
                    {form.errors.konfirmasi && <p className="text-xs font-semibold text-rose-600">{form.errors.konfirmasi}</p>}
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => onMode(null)} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing || form.data.nik.length !== 16 || form.data.nama.trim() === '' || !form.data.konfirmasi}
                            className="bg-primary hover:bg-primary/90 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                        >
                            <UserPlus className="h-4 w-4" aria-hidden="true" /> Buat akun &amp; kirim tautan
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}

/**
 * Lupa kata sandi lewat chat. Petugas menanyakan NIK dan nomor HP yang
 * terdaftar; sistem yang mencocokkan (nomor terdaftar tidak pernah
 * ditampilkan). Akun tanpa nomor HP memerlukan catatan cara verifikasi.
 */
function RecoverForm({ conversationId, defaultContact, onDone }: { conversationId: number; defaultContact: string; onDone: () => void }) {
    const form = useForm({ nik: '', telepon: defaultContact, catatan: '', konfirmasi: false as boolean });
    const needsNote = Boolean(form.errors.catatan) || form.data.catatan !== '';
    const inputClass = 'focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none';
    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/chat/${conversationId}/akun/pulihkan`, { preserveScroll: true, onSuccess: onDone });
    };

    return (
        <form onSubmit={submit} className="space-y-3 bg-gray-50 p-4">
            <p className="text-sm text-gray-700">
                Tanyakan NIK dan nomor HP yang dulu didaftarkan warga. Bila cocok, warga menerima tombol untuk membuat kata sandi baru di chat ini.
                Jangan pernah menyebutkan nomor HP yang terdaftar kepada penanya.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
                <div>
                    <label htmlFor="pulih-nik" className="mb-1 block text-xs font-semibold text-gray-700">
                        NIK (16 digit)
                    </label>
                    <input
                        id="pulih-nik"
                        inputMode="numeric"
                        maxLength={16}
                        value={form.data.nik}
                        onChange={(e) => form.setData('nik', e.target.value.replace(/\D/g, ''))}
                        className={cn(inputClass, 'font-mono')}
                        autoComplete="off"
                    />
                    {form.errors.nik && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.nik}</p>}
                </div>
                <div>
                    <label htmlFor="pulih-telepon" className="mb-1 block text-xs font-semibold text-gray-700">
                        Nomor HP terdaftar (menurut warga)
                    </label>
                    <input
                        id="pulih-telepon"
                        inputMode="tel"
                        value={form.data.telepon}
                        onChange={(e) => form.setData('telepon', e.target.value)}
                        placeholder="08…"
                        className={inputClass}
                        autoComplete="off"
                    />
                    {form.errors.telepon && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.telepon}</p>}
                </div>
            </div>
            {needsNote && (
                <div>
                    <label htmlFor="pulih-catatan" className="mb-1 block text-xs font-semibold text-gray-700">
                        Cara Anda mencocokkan identitas
                    </label>
                    <textarea
                        id="pulih-catatan"
                        rows={2}
                        value={form.data.catatan}
                        onChange={(e) => form.setData('catatan', e.target.value)}
                        placeholder="Mis. warga datang ke kantor kawasan membawa KTP asli"
                        className="focus:border-primary w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm outline-none"
                    />
                    <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.catatan}</p>
                </div>
            )}
            <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                    type="checkbox"
                    checked={form.data.konfirmasi}
                    onChange={(e) => form.setData('konfirmasi', e.target.checked)}
                    className="accent-primary mt-0.5 h-4 w-4"
                />
                <span>Saya sudah mencocokkan identitas penanya dengan pemilik akun.</span>
            </label>
            {form.errors.konfirmasi && <p className="text-xs font-semibold text-rose-600">{form.errors.konfirmasi}</p>}
            <div className="flex justify-end gap-2">
                <button type="button" onClick={onDone} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={form.processing || form.data.nik.length !== 16 || !form.data.konfirmasi}
                    className="bg-primary hover:bg-primary/90 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                    <KeyRound className="h-4 w-4" aria-hidden="true" /> Cocokkan &amp; kirim tautan
                </button>
            </div>
        </form>
    );
}

/**
 * Kartu konfirmasi data: petugas mengirim ringkasan data laporan ke chat;
 * warga menjawab "Data sudah benar" atau "Ubah data". NIK tampil tersamar.
 */
function DataConfirmStrip({ conversationId, defaultName, verifiedAt }: { conversationId: number; defaultName: string; verifiedAt: string | null }) {
    const [open, setOpen] = useState(false);
    const form = useForm({ nama: defaultName === 'Tamu' ? '' : defaultName, nik: '', lokasi: '', kategori: '', pengantar: '' });
    const inputClass = 'focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none';
    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/chat/${conversationId}/konfirmasi-data`, { preserveScroll: true, onSuccess: () => setOpen(false) });
    };

    if (!open) {
        return (
            <div
                data-tour="pesan.konfirmasi-data"
                className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-2.5 text-sm text-gray-600"
            >
                <span className="min-w-0 flex-1 basis-60">
                    {verifiedAt ? (
                        <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Data laporan sudah dikonfirmasi warga ·{' '}
                            {formatDateTime(verifiedAt)}
                        </span>
                    ) : (
                        'Pastikan data laporan benar sebelum tiket terbit: kirim kartu konfirmasi ke warga.'
                    )}
                </span>
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="hover:border-primary hover:text-primary flex h-9 shrink-0 items-center gap-2 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 font-medium text-gray-800"
                >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> {verifiedAt ? 'Kirim ulang konfirmasi' : 'Minta konfirmasi data'}
                </button>
            </div>
        );
    }

    return (
        <form data-tour="pesan.konfirmasi-data" onSubmit={submit} className="space-y-3 border-t border-gray-100 bg-gray-50 p-4">
            <p className="text-sm text-gray-700">
                Warga menerima kartu berisi data ini dengan tombol "Data sudah benar" dan "Ubah data". NIK tampil tersamar.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
                {(
                    [
                        ['konf-nama', 'nama', 'Nama', 'Nama sesuai KTP'],
                        ['konf-nik', 'nik', 'NIK (opsional)', '16 digit, tampil tersamar'],
                        ['konf-lokasi', 'lokasi', 'Lokasi (opsional)', 'Mis. UPT Mahalona SP2, Luwu Timur'],
                        ['konf-kategori', 'kategori', 'Kategori (opsional)', 'Mis. Pertanahan · Sertifikat'],
                    ] as const
                ).map(([id, key, label, ph]) => (
                    <div key={id}>
                        <label htmlFor={id} className="mb-1 block text-xs font-semibold text-gray-700">
                            {label}
                        </label>
                        <input
                            id={id}
                            value={form.data[key]}
                            onChange={(e) => form.setData(key, key === 'nik' ? e.target.value.replace(/\D/g, '').slice(0, 16) : e.target.value)}
                            placeholder={ph}
                            inputMode={key === 'nik' ? 'numeric' : undefined}
                            className={cn(inputClass, key === 'nik' && 'font-mono')}
                            autoComplete="off"
                        />
                        {form.errors[key] && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors[key]}</p>}
                    </div>
                ))}
            </div>
            <div>
                <label htmlFor="konf-pengantar" className="mb-1 block text-xs font-semibold text-gray-700">
                    Kalimat pembuka (opsional)
                </label>
                <input
                    id="konf-pengantar"
                    value={form.data.pengantar}
                    onChange={(e) => form.setData('pengantar', e.target.value)}
                    placeholder="Mohon konfirmasi data berikut agar laporan Anda bisa kami teruskan:"
                    className={inputClass}
                />
            </div>
            <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={form.processing || form.data.nama.trim() === ''}
                    className="bg-primary hover:bg-primary/90 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Kirim kartu konfirmasi
                </button>
            </div>
        </form>
    );
}

function EmptyState({
    counts,
    tabs,
    onPick,
}: {
    counts?: Record<Tab, number>;
    tabs: { value: Tab; label: string; icon: LucideIcon; hint: string }[];
    onPick: (t: Tab) => void;
}) {
    return (
        <div data-tour="pesan.pilih" className="flex flex-1 flex-col justify-center gap-4">
            <p className="flex items-center justify-center gap-2 text-center text-sm text-gray-600">
                <MessageCircleQuestion className="h-5 w-5 text-gray-400" aria-hidden="true" />
                Pilih percakapan di daftar untuk membaca dan membalas.
            </p>
            {counts && (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {tabs.map((t) => (
                        <button
                            key={t.value}
                            type="button"
                            onClick={() => onPick(t.value)}
                            className="hover:border-primary flex flex-col items-center rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] p-6 text-center transition-colors"
                        >
                            <span className="text-primary mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-gray-200">
                                <t.icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="text-lg font-semibold text-gray-900">{t.label}</span>
                            <span className="text-primary my-1 text-2xl font-semibold tabular-nums">{counts[t.value] ?? 0}</span>
                            <span className="text-sm text-gray-600">{t.hint}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** "Ditangani: …" di kepala percakapan. */
function handlerLabel(active: Active, closed: boolean): string {
    if (active.petugas) return `Ditangani: ${active.petugas}${active.milik_saya ? ' (Anda)' : ''}`;
    if (closed) return '';
    return active.mode === 'ai' ? 'Ditangani: asisten AI' : 'Belum ada petugas yang menangani';
}

/** Tiket dari percakapan ini yang masih berjalan. */
function TicketStrip({ ticket: t }: { ticket: NonNullable<Active['tiket']> }) {
    return (
        <div
            data-tour="pesan.tiket-berjalan"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950"
        >
            <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-1">
                <b className="font-mono">{t.nomor}</b> · {t.status_label}
                <span className="block text-xs text-sky-900">
                    {t.unit ? `Unit: ${t.unit}` : 'Belum didisposisikan ke unit'} ·{' '}
                    {t.petugas ? `Petugas: ${t.petugas}` : 'belum diterima petugas unit'}. Percakapan ditutup otomatis saat tiket selesai.
                </span>
            </p>
            {t.boleh_buka && (
                <Link href={t.url} className="text-primary font-semibold hover:underline">
                    Buka tiket
                </Link>
            )}
        </div>
    );
}

function WaitingTag({ waiting }: { waiting: WaitingCitizen }) {
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(waiting.sejak).getTime()) / 60000));
    return <Tag tone="amber">Menunggu warga · {formatMinutes(minutes)}</Tag>;
}

function ActionButton({
    icon: Icon,
    children,
    onClick,
    href,
    primary = false,
    expanded,
    className: extra,
    'data-tour': tur,
}: {
    icon: LucideIcon;
    children: ReactNode;
    onClick?: () => void;
    href?: string;
    primary?: boolean;
    expanded?: boolean;
    className?: string;
    /** Penanda tur interaktif; diteruskan ke elemen tombol. */
    'data-tour'?: string;
}) {
    const className = cn(
        'flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[13px] leading-tight font-medium transition-colors sm:gap-2 sm:px-3 sm:text-sm',
        primary
            ? 'bg-primary border-primary hover:bg-primary/90 text-white'
            : 'hover:border-primary hover:text-primary border-gray-300 bg-[var(--acd-surface,#fff)] text-gray-800',
        extra,
    );
    const content = (
        <>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-left">{children}</span>
        </>
    );
    return href ? (
        <Link href={href} className={className} data-tour={tur}>
            {content}
        </Link>
    ) : (
        <button type="button" onClick={onClick} aria-expanded={expanded} className={className} data-tour={tur}>
            {content}
        </button>
    );
}

function Kpi({ label, value }: { label: string; value: string }) {
    return (
        <div className="px-4 py-3">
            <p className="text-xs text-gray-600 sm:text-sm">{label}</p>
            <p className="text-lg font-semibold text-gray-900 tabular-nums sm:text-xl">{value}</p>
        </div>
    );
}

function Tag({ tone, children }: { tone: 'violet' | 'amber' | 'sky' | 'green'; children: ReactNode }) {
    const tones = {
        violet: 'bg-violet-50 text-violet-800 ring-violet-200',
        amber: 'bg-amber-50 text-amber-900 ring-amber-200',
        sky: 'bg-sky-50 text-sky-900 ring-sky-200',
        green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    };
    return <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone])}>{children}</span>;
}

function formatRelative(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
    if (diffMin < 1) return 'Baru saja';
    if (diffMin < 60) return `${diffMin} mnt`;
    if (diffMin < 1440) return `${Math.round(diffMin / 60)} jam`;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function formatDateTime(value: string): string {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
