import { CHAT_UNREAD_EVENT, type ChatUnreadPayload } from '@/hooks/use-chat-unread';
import AdminLayout from '@/layouts/admin-layout';
import { useFeature } from '@/lib/fitur';
import { PROVINCE_OPTIONS } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import { Link, router, useForm } from '@inertiajs/react';
import { echo, echoIsConfigured } from '@laravel/echo-react';
import {
    ArrowLeft,
    BadgeCheck,
    BookOpen,
    Bot,
    CheckCircle2,
    ChevronUp,
    ClipboardCheck,
    Clock,
    FileText,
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
    Waypoints,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Tab = 'menunggu' | 'dibalas' | 'ai' | 'selesai' | 'semua';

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
}

interface Message {
    id: number;
    body: string;
    sender_type: string;
    penulis: string;
    pada: string | null;
    dibaca?: boolean;
    jenis?: string | null;
    sumber?: {
        no?: number;
        jenis?: 'artikel' | 'kutipan';
        id?: number;
        kutipan_id?: number;
        judul: string;
        label: string | null;
        url?: string | null;
        kutipan?: string;
    }[];
    beda_sumber?: boolean;
    kebijakan?: boolean;
    nilai?: number | null;
    lampiran?: { nama: string; mime: string; ukuran: number; gambar: boolean; url: string } | null;
    konfirmasi?: {
        id: number;
        pengantar: string;
        data: { label: string; nilai: string }[];
        status: 'menunggu' | 'benar' | 'ubah';
        koreksi: string | null;
        perbaikan?: { label: string; lama: string | null; baru: string }[];
    } | null;
    /** Kartu kepuasan chat: jawaban warga, null = belum dijawab. */
    kepuasan?: { nilai: number | null; label: string | null } | null;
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
    tiket?: { nomor: string; url: string } | null;
    rujukan?: { kode: string; portal: string | null; status: string; url: string }[];
    akun?: AccountInfo | null;
    data_diverifikasi_at?: string | null;
    messages: Message[];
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

interface ReferralPortal {
    kode: string;
    nama: string;
    kegunaan: string;
    url: string;
    /** Hasil cek terakhir; hanya keterangan, portal tetap dapat dipilih. */
    tersedia: boolean | null;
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
}

interface TicketOptions {
    kategori: { id: number; name: string }[];
    dampak: { value: string; label: string; hari: number }[];
}

interface TicketSuggestion {
    judul: string;
    uraian: string;
    category_id: number | null;
    impact: string;
    alasan: string | null;
    sumber: 'ai' | 'kata_kunci';
    nama: string;
    telepon: string;
    /** Dari kartu Kenalan warga. */
    provinsi: string | null;
    lokasi: string | null;
}

/** `pendek`: label di deretan tab antrean yang sempit; label lengkap tetap untuk pembaca layar dan tooltip. */
const TABS: { value: Tab; label: string; pendek: string; icon: LucideIcon; hint: string }[] = [
    { value: 'menunggu', label: 'Menunggu dibalas', pendek: 'Menunggu', icon: Clock, hint: 'Pesan terakhir warga belum dibalas petugas.' },
    { value: 'dibalas', label: 'Sedang dibalas', pendek: 'Dibalas', icon: MessagesSquare, hint: 'Sudah dibalas petugas, menunggu jawaban warga.' },
    { value: 'ai', label: 'Dijawab AI', pendek: 'AI', icon: Bot, hint: 'Sedang dijawab asisten. Ambil bila perlu campur tangan.' },
    { value: 'selesai', label: 'Selesai', pendek: 'Selesai', icon: CheckCircle2, hint: 'Ditutup dengan hasil: terjawab, tiket, atau dirujuk.' },
    { value: 'semua', label: 'Semua', pendek: 'Semua', icon: Inbox, hint: 'Seluruh percakapan, terbaru di atas.' },
];

/** Muat ulang daftar (dan utas aktif) tanpa kehilangan posisi gulir. */
function refresh(includeActive: boolean) {
    router.reload({
        only: includeActive
            ? ['active', 'conversations', 'chat_unread', 'chat_waiting', 'tab_counts']
            : ['conversations', 'chat_unread', 'chat_waiting', 'tab_counts'],
    });
}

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
}: Props) {
    const [search, setSearch] = useState(cari);
    // Konfirmasi sebelum mengambil alih percakapan yang dipegang petugas lain.
    const [confirmTake, setConfirmTake] = useState(false);
    // Panel aksi yang sedang terbuka di bawah tombol hasil (satu per waktu).
    const [panel, setPanel] = useState<'tiket' | 'rujuk' | null>(null);
    const [accountMode, setAccountMode] = useState<AccountMode>(null);
    const referOpen = panel === 'rujuk';
    const setReferOpen = (open: boolean | ((v: boolean) => boolean)) =>
        setPanel((p) => ((typeof open === 'function' ? open(p === 'rujuk') : open) ? 'rujuk' : null));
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
    const pending = useRef(false);
    const refreshWhenVisible = (includeActive: boolean) => {
        if (document.visibilityState === 'visible') refresh(includeActive);
        else pending.current = true;
    };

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
    }, [activeId]);

    // Gulir ke pesan terbaru saat utas berganti atau pesan bertambah.
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ block: 'end' });
    }, [activeId, active?.messages.length]);

    // Pesan baru di utas aktif via kanal chat.{id}.
    useEffect(() => {
        const instance = echoInstance();
        if (!instance || !activeId) return;
        const channel = instance.private(`chat.${activeId}`);
        channel.listen('.chat.message', () => refreshWhenVisible(true));
        return () => instance.leave(`chat.${activeId}`);
    }, [activeId]);

    // Pesan masuk di percakapan mana pun (event dari layout, kanal admin.chat).
    useEffect(() => {
        const onUnread = (e: Event) => {
            const detail = (e as CustomEvent<ChatUnreadPayload>).detail;
            refreshWhenVisible(detail?.conversation_id === activeId);
        };
        const onVisible = () => {
            if (pending.current && document.visibilityState === 'visible') {
                pending.current = false;
                refresh(true);
            }
        };
        window.addEventListener(CHAT_UNREAD_EVENT, onUnread);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener(CHAT_UNREAD_EVENT, onUnread);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [activeId]);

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
    const refer = (portal: string) =>
        active && router.post(`/admin/chat/${active.id}/rujuk`, { portal }, { preserveScroll: true, onSuccess: () => setReferOpen(false) });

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
                                className="flex gap-1 rounded-lg bg-gray-100 p-1"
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
                                                {c.alasan && !c.hasil && <Tag tone="amber">{c.alasan}</Tag>}
                                                {c.butuh_dihubungi && <Tag tone="sky">Minta dihubungi</Tag>}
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
                                supaya utas pesan dan kolom balasan tetap di dalam panel. */}
                            <div className="shrink-0 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] lg:max-h-[50%] lg:overflow-y-auto">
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
                                            Ditutup: <b>{active.hasil}</b>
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
                                        <div className="grid grid-cols-2 gap-2 2xl:grid-cols-4">
                                            {canIssue &&
                                                (ticketOptions ? (
                                                    <ActionButton
                                                        data-tour="pesan.aksi-tiket"
                                                        icon={Ticket}
                                                        onClick={() => setPanel((p) => (p === 'tiket' ? null : 'tiket'))}
                                                        primary
                                                    >
                                                        Terbitkan tiket
                                                    </ActionButton>
                                                ) : (
                                                    <ActionButton
                                                        data-tour="pesan.aksi-tiket"
                                                        icon={Ticket}
                                                        href={`/admin/input-manual?percakapan=${active.id}`}
                                                        primary
                                                    >
                                                        Terbitkan tiket
                                                    </ActionButton>
                                                ))}
                                            <ActionButton
                                                data-tour="pesan.aksi-terjawab"
                                                icon={CheckCircle2}
                                                onClick={() => close('terjawab_petugas')}
                                            >
                                                Sudah terjawab
                                            </ActionButton>
                                            {referralPortals.length > 0 ? (
                                                <ActionButton data-tour="pesan.aksi-rujuk" icon={Waypoints} onClick={() => setReferOpen((v) => !v)}>
                                                    Rujuk ke portal
                                                </ActionButton>
                                            ) : (
                                                <ActionButton icon={SendHorizontal} onClick={() => close('lapor')}>
                                                    Rujuk ke LAPOR!
                                                </ActionButton>
                                            )}
                                            <ActionButton data-tour="pesan.aksi-inspektorat" icon={ShieldAlert} onClick={() => close('wbs')}>
                                                Rujuk ke Inspektorat
                                            </ActionButton>
                                        </div>
                                    )}
                                    {canAct && canIssue && !closed && panel === 'tiket' && ticketOptions && (
                                        <TicketPanel
                                            key={active.id}
                                            conversationId={active.id}
                                            options={ticketOptions}
                                            onCancel={() => setPanel(null)}
                                        />
                                    )}
                                    {canAct && !closed && referOpen && (
                                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                                            <p className="mb-2 text-xs text-gray-600">
                                                Warga menerima pengantar berisi langkah dan ringkasan. Anda menjadi penanggung jawab sampai warga
                                                mengirim bukti dari portal tujuan.
                                            </p>
                                            <div className="grid gap-2 sm:grid-cols-2">
                                                {referralPortals.map((p) => (
                                                    <button
                                                        key={p.kode}
                                                        type="button"
                                                        onClick={() => refer(p.kode)}
                                                        className="hover:border-primary rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] p-3 text-left"
                                                    >
                                                        <span className="text-primary block text-sm font-semibold">{p.nama}</span>
                                                        <span className="line-clamp-2 text-xs text-gray-600">{p.kegunaan}</span>
                                                        <span className="mt-1 block truncate text-xs text-gray-500">{p.url}</span>
                                                        {p.tersedia === false && (
                                                            <span className="mt-0.5 block text-[11px] text-gray-500">
                                                                Status: tidak terjangkau saat dicek
                                                            </span>
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {canAct && !closed && (
                                        <button
                                            type="button"
                                            data-tour="pesan.aksi-tidak-selesai"
                                            onClick={() => close('tidak_selesai')}
                                            className="text-xs text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline"
                                        >
                                            Tandai tidak selesai (warga tidak membalas)
                                        </button>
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
                            {closed ? (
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

/**
 * Terbitkan tiket tanpa meninggalkan Kotak Masuk. Isian disarankan asisten
 * (kategori, dampak, judul, uraian; provinsi & lokasi dari kartu Kenalan warga); petugas memeriksa lalu
 * menerbitkan. Nomor tiket otomatis dikirim ke chat warga.
 */
function TicketPanel({ conversationId, options, onCancel }: { conversationId: number; options: TicketOptions; onCancel: () => void }) {
    const [loading, setLoading] = useState(true);
    const [suggestion, setSuggestion] = useState<TicketSuggestion | null>(null);
    const [showText, setShowText] = useState(false);
    const form = useForm({
        sumber_laporan: 'live_chat',
        percakapan_id: conversationId,
        nama: '',
        telepon: '',
        judul: '',
        uraian: '',
        provinsi: '',
        lokasi: '',
        category_id: '',
        impact: 'sedang',
    });

    useEffect(() => {
        let alive = true;
        fetch(`/admin/chat/${conversationId}/saran-tiket`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
            .then((r) => (r.ok ? (r.json() as Promise<TicketSuggestion>) : null))
            .then((s) => {
                if (!alive || !s) return;
                setSuggestion(s);
                form.setData((d) => ({
                    ...d,
                    nama: s.nama,
                    telepon: s.telepon,
                    judul: s.judul,
                    uraian: s.uraian,
                    provinsi: s.provinsi ?? '',
                    lokasi: s.lokasi ?? '',
                    category_id: s.category_id ? String(s.category_id) : '',
                    impact: s.impact,
                }));
            })
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversationId]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/admin/input-manual', { preserveScroll: true, onSuccess: onCancel });
    };

    const suggested = (field: 'category_id', id: string) =>
        suggestion && id !== '' && String(suggestion[field] ?? '') === id ? (
            <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Saran</span>
        ) : null;
    const selectClass = 'focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none';

    if (loading) {
        return <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">Asisten menyiapkan isian tiket…</div>;
    }

    return (
        <form onSubmit={submit} className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
            <p className="text-sm text-gray-700">
                Periksa isian di bawah, lalu terbitkan. Nomor tiket otomatis dikirim ke chat warga.
                {suggestion?.alasan && <span className="mt-1 block text-xs text-gray-500">Alasan saran: {suggestion.alasan}</span>}
            </p>

            <div>
                <label htmlFor="tiket-judul" className="mb-1 block text-xs font-semibold text-gray-700">
                    Judul
                </label>
                <input id="tiket-judul" value={form.data.judul} onChange={(e) => form.setData('judul', e.target.value)} className={selectClass} />
                {form.errors.judul && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.judul}</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                <div>
                    <label htmlFor="tiket-provinsi" className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                        Provinsi asal
                        {suggestion?.provinsi && form.data.provinsi === suggestion.provinsi && (
                            <span className="ml-1.5 rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">Dari warga</span>
                        )}
                    </label>
                    <select
                        id="tiket-provinsi"
                        value={form.data.provinsi}
                        onChange={(e) => form.setData('provinsi', e.target.value)}
                        className={cn(selectClass, form.data.provinsi === '' && 'border-amber-400')}
                    >
                        <option value="">Pilih provinsi…</option>
                        {PROVINCE_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                                {p}
                            </option>
                        ))}
                    </select>
                    {form.errors.provinsi && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.provinsi}</p>}
                    <input
                        aria-label="Kabupaten / kawasan / desa"
                        value={form.data.lokasi}
                        onChange={(e) => form.setData('lokasi', e.target.value)}
                        maxLength={150}
                        placeholder="Kabupaten / kawasan / desa (opsional)"
                        className={cn(selectClass, 'mt-2')}
                    />
                </div>
                <div>
                    <label htmlFor="tiket-kategori" className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                        Kategori {suggested('category_id', form.data.category_id)}
                    </label>
                    <select
                        id="tiket-kategori"
                        value={form.data.category_id}
                        onChange={(e) => form.setData('category_id', e.target.value)}
                        className={cn(selectClass, form.data.category_id === '' && 'border-amber-400')}
                    >
                        <option value="">Pilih kategori…</option>
                        {options.kategori.map((k) => (
                            <option key={k.id} value={k.id}>
                                {k.name}
                            </option>
                        ))}
                    </select>
                    {form.errors.category_id && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.category_id}</p>}
                </div>
            </div>

            <fieldset>
                <legend className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                    Dampak{' '}
                    {suggestion && form.data.impact === suggestion.impact && (
                        <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Saran</span>
                    )}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {options.dampak.map((d) => (
                        <button
                            key={d.value}
                            type="button"
                            aria-pressed={form.data.impact === d.value}
                            onClick={() => form.setData('impact', d.value)}
                            className={cn(
                                'rounded-lg border px-2 py-1.5 text-left text-sm',
                                form.data.impact === d.value
                                    ? 'border-primary bg-primary/5 text-primary'
                                    : 'border-gray-300 bg-[var(--acd-surface,#fff)] text-gray-700 hover:border-gray-400',
                            )}
                        >
                            <span className="block font-medium">{d.label}</span>
                            <span className="text-xs text-gray-500">selesai {d.hari} hari kerja</span>
                        </button>
                    ))}
                </div>
            </fieldset>

            <div>
                <button
                    type="button"
                    onClick={() => setShowText((v) => !v)}
                    aria-expanded={showText}
                    className="text-primary text-xs font-medium hover:underline"
                >
                    {showText ? 'Sembunyikan uraian' : 'Lihat / ubah uraian'}
                </button>
                {showText && (
                    <textarea
                        aria-label="Uraian"
                        rows={6}
                        value={form.data.uraian}
                        onChange={(e) => form.setData('uraian', e.target.value)}
                        className="focus:border-primary mt-2 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm outline-none"
                    />
                )}
                {form.errors.uraian && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.uraian}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/input-manual?percakapan=${conversationId}`} className="text-xs text-gray-500 hover:text-gray-800 hover:underline">
                    Perlu lampiran atau NIK? Buka formulir lengkap
                </Link>
                <div className="flex gap-2">
                    <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={form.processing || form.data.provinsi === '' || form.data.category_id === '' || form.data.judul.trim() === ''}
                        className="bg-primary hover:bg-primary/90 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                    >
                        <Ticket className="h-4 w-4" aria-hidden="true" /> Terbitkan tiket
                    </button>
                </div>
            </div>
        </form>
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

function MessageItem({ message: m, participant, initial }: { message: Message; participant: string; initial: string }) {
    if (m.sender_type === 'system') {
        return (
            <li className="flex justify-center">
                <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-center text-xs text-amber-900">
                    {m.body}
                    {m.kepuasan && (
                        <span className="mt-0.5 block font-semibold">
                            {m.kepuasan.label ? `Warga menjawab: ${m.kepuasan.label} (${m.kepuasan.nilai}/4)` : 'Belum dijawab warga.'}
                        </span>
                    )}
                </span>
            </li>
        );
    }

    const fromStaff = m.sender_type === 'admin';
    const fromAi = m.sender_type === 'ai';
    const name = fromStaff || fromAi ? m.penulis : participant;

    return (
        <li className="flex gap-3">
            {fromAi ? (
                <span className="border-primary/20 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-[var(--acd-surface,#fff)]">
                    <Bot className="h-5 w-5" aria-hidden="true" />
                </span>
            ) : (
                <Avatar label={fromStaff ? (m.penulis.charAt(0) || 'P').toUpperCase() : initial} tone={fromStaff ? 'staff' : 'person'} />
            )}
            <div className="min-w-0 flex-1">
                <p className="mb-1.5 flex items-baseline gap-2 text-sm">
                    <span className="font-semibold text-gray-900">{name}</span>
                    {fromStaff && <span className="text-xs text-gray-500">Petugas</span>}
                    <span className="text-xs text-gray-500">{formatTime(m.pada)}</span>
                </p>
                <div
                    className={cn(
                        'rounded-xl px-4 py-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap',
                        fromStaff ? 'bg-primary text-white' : 'border border-gray-200 bg-[var(--acd-surface,#fff)] text-gray-800',
                        fromAi && 'bg-gray-50',
                    )}
                >
                    {m.konfirmasi ? (
                        <span className="block whitespace-normal">
                            <span className="block">{m.konfirmasi.pengantar}</span>
                            <span className="mt-2 grid gap-1 rounded-lg bg-[var(--acd-surface,#fff)]/10 p-2.5 text-sm">
                                {m.konfirmasi.data.map((d) => {
                                    const baru = m.konfirmasi?.perbaikan?.find((p) => p.label === d.label)?.baru;
                                    return (
                                        <span key={d.label}>
                                            <span className="opacity-75">{d.label}:</span>{' '}
                                            {baru ? (
                                                <>
                                                    <s className="opacity-60">{d.nilai}</s> → <b>{baru}</b>
                                                </>
                                            ) : (
                                                d.nilai
                                            )}
                                        </span>
                                    );
                                })}
                                {m.konfirmasi.perbaikan
                                    ?.filter((p) => !m.konfirmasi?.data.some((d) => d.label === p.label))
                                    .map((p) => (
                                        <span key={p.label}>
                                            <span className="opacity-75">{p.label}:</span> <b>{p.baru}</b>
                                        </span>
                                    ))}
                            </span>
                            <span
                                className={cn(
                                    'mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                                    m.konfirmasi.status === 'benar'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : m.konfirmasi.status === 'ubah'
                                          ? 'bg-amber-100 text-amber-900'
                                          : 'bg-[var(--acd-surface,#fff)]/20 text-white',
                                )}
                            >
                                {m.konfirmasi.status === 'benar'
                                    ? 'Dikonfirmasi warga'
                                    : m.konfirmasi.status === 'ubah'
                                      ? 'Warga minta perbaikan'
                                      : 'Menunggu jawaban warga'}
                            </span>
                        </span>
                    ) : (
                        !(m.lampiran && m.body.startsWith('📎')) && m.body
                    )}
                    {m.lampiran &&
                        (m.lampiran.gambar ? (
                            <a href={m.lampiran.url} target="_blank" rel="noopener noreferrer" className="mt-2 block overflow-hidden rounded-lg">
                                <img
                                    src={m.lampiran.url}
                                    alt={`Lampiran: ${m.lampiran.nama}`}
                                    loading="lazy"
                                    className="max-h-64 max-w-xs object-cover"
                                />
                            </a>
                        ) : (
                            <a
                                href={m.lampiran.url}
                                className="mt-2 flex w-fit items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                            >
                                <FileText className="h-5 w-5 text-gray-600" aria-hidden="true" />
                                <span>
                                    <span className="block font-medium">{m.lampiran.nama}</span>
                                    <span className="block text-xs text-gray-500">
                                        {Math.max(1, Math.round(m.lampiran.ukuran / 1024))} KB · unduh
                                    </span>
                                </span>
                            </a>
                        ))}
                    {m.beda_sumber && (
                        <span className="mt-3 block rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                            Sumber resmi berbeda: semua versi ditampilkan ke warga. Pastikan ketentuan yang berlaku.
                        </span>
                    )}
                    {m.kebijakan && (
                        <span className="mt-3 block rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-900">
                            Pertanyaan kebijakan: warga diarahkan ke PPID untuk pernyataan resmi atau data kinerja.
                        </span>
                    )}
                    {(m.sumber?.length ?? 0) > 0 && (
                        <span className="mt-3 flex flex-col gap-1 border-t border-gray-200 pt-2.5 text-xs text-gray-600">
                            {m.sumber!.map((s, i) => (
                                <span key={`${s.jenis ?? 'artikel'}-${s.id ?? s.kutipan_id ?? i}`} className="flex flex-col gap-0.5">
                                    <span className="flex items-center gap-1.5">
                                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />[{s.no ?? i + 1}]{' '}
                                        {s.url ? (
                                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                                {s.jenis === 'kutipan' ? s.judul : (s.label ?? s.judul)}
                                            </a>
                                        ) : s.jenis === 'kutipan' ? (
                                            s.judul
                                        ) : (
                                            (s.label ?? s.judul)
                                        )}
                                        <span className="rounded bg-gray-100 px-1.5 text-[10px] font-semibold text-gray-600">
                                            {s.jenis === 'kutipan' ? 'kutipan langsung' : 'artikel'}
                                        </span>
                                    </span>
                                    {s.jenis === 'kutipan' && s.label && <span className="pl-5 text-[11px] text-gray-500">{s.label}</span>}
                                </span>
                            ))}
                        </span>
                    )}
                </div>
                {fromAi && m.nilai ? (
                    <p className="mt-1.5 text-xs text-gray-500">Warga menilai: {m.nilai > 0 ? 'membantu' : 'tidak membantu'}</p>
                ) : null}
            </div>
        </li>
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

function ActionButton({
    icon: Icon,
    children,
    onClick,
    href,
    primary = false,
    'data-tour': tur,
}: {
    icon: LucideIcon;
    children: ReactNode;
    onClick?: () => void;
    href?: string;
    primary?: boolean;
    /** Penanda tur interaktif; diteruskan ke elemen tombol. */
    'data-tour'?: string;
}) {
    const className = cn(
        'flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[13px] leading-tight font-medium transition-colors sm:gap-2 sm:px-3 sm:text-sm',
        primary
            ? 'bg-primary border-primary hover:bg-primary/90 text-white'
            : 'hover:border-primary hover:text-primary border-gray-300 bg-[var(--acd-surface,#fff)] text-gray-800',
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
        <button type="button" onClick={onClick} className={className} data-tour={tur}>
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

function Avatar({ label, tone }: { label: string; tone: 'person' | 'staff' | 'ai' }) {
    return (
        <span
            className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                tone === 'staff' && 'bg-primary text-white',
                tone === 'person' && 'bg-brand-soft text-primary',
                tone === 'ai' && 'bg-violet-100 text-violet-800',
            )}
            aria-hidden="true"
        >
            {label}
        </span>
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

function formatTime(value: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(value: string): string {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Ambil instance Echo global bila broadcasting sudah dikonfigurasi. */
function echoInstance() {
    try {
        return echoIsConfigured() ? echo() : null;
    } catch {
        return null;
    }
}
