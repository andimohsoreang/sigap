import { QuickReplyManager, fillQuickReply, introMessage, type QuickReply } from '@/components/sigap/balasan-cepat';
import {
    Avatar,
    MessageItem,
    TypingItem,
    WaitingCitizenBar,
    formatMinutes,
    type ThreadMessage,
    type WaitingCitizen,
} from '@/components/sigap/chat-thread';
import { ReporterDataList, type ReporterSummary } from '@/components/sigap/data-pelapor';
import { TransferChatDialog, type Colleague } from '@/components/sigap/serah-terima';
import { VerificationPanel, type ReferralPortal, type TicketOptions, type UnitOption } from '@/components/sigap/verifikasi-panel';
import {
    ConversationWhatsAppPanel,
    ImportChatDialog,
    NewWhatsAppDialog,
    OpenWhatsAppButton,
    WA_DAFTAR_EVENT,
    type ConversationWhatsApp,
} from '@/components/sigap/whatsapp';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useChatTyping } from '@/hooks/use-chat-typing';
import { useKehadiran } from '@/hooks/use-kehadiran';
import { useLive } from '@/hooks/use-live';
import AdminLayout from '@/layouts/admin-layout';
import { useFeature } from '@/lib/fitur';
import { cn } from '@/lib/utils';
import type { SharedData } from '@/types';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRightLeft,
    BadgeCheck,
    Bot,
    Check,
    CheckCircle2,
    ChevronDown,
    ClipboardCheck,
    Clock,
    Eye,
    Hand,
    Inbox,
    KeyRound,
    Link2,
    Lock,
    Maximize2,
    MessageCircle,
    MessageCircleQuestion,
    MessagesSquare,
    Minimize2,
    PanelRight,
    Phone,
    Search,
    SendHorizontal,
    ShieldAlert,
    ShieldCheck,
    Siren,
    Ticket,
    Upload,
    UserPlus,
    UserRound,
    X,
    Zap,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Tab = 'menunggu' | 'dibalas' | 'tiket' | 'ai' | 'selesai' | 'semua';
type RowStatus = Exclude<Tab, 'semua'>;

/**
 * Warna punya arti yang sama di tab, daftar, banner, dan panel:
 * merah/oranye = warga menunggu petugas, ungu = asisten, biru = ditangani petugas,
 * emas = sudah jadi tiket, hijau = selesai.
 */
type Tone = 'red' | 'orange' | 'violet' | 'sky' | 'amber' | 'green' | 'gray';

const TONE: Record<Tone, { soft: string; text: string; ring: string; solid: string; icon: string }> = {
    red: { soft: 'bg-red-50', text: 'text-red-800', ring: 'ring-red-200', solid: 'bg-red-700 hover:bg-red-800', icon: 'bg-red-100 text-red-800' },
    orange: {
        soft: 'bg-orange-50',
        text: 'text-orange-800',
        ring: 'ring-orange-200',
        solid: 'bg-orange-700 hover:bg-orange-800',
        icon: 'bg-orange-100 text-orange-800',
    },
    violet: {
        soft: 'bg-violet-50',
        text: 'text-violet-800',
        ring: 'ring-violet-200',
        solid: 'bg-violet-700 hover:bg-violet-800',
        icon: 'bg-violet-100 text-violet-800',
    },
    sky: { soft: 'bg-sky-50', text: 'text-sky-900', ring: 'ring-sky-200', solid: 'bg-primary hover:bg-primary/90', icon: 'bg-sky-100 text-sky-900' },
    amber: {
        soft: 'bg-amber-50',
        text: 'text-amber-900',
        ring: 'ring-amber-200',
        solid: 'bg-primary hover:bg-primary/90',
        icon: 'bg-amber-100 text-amber-900',
    },
    green: {
        soft: 'bg-emerald-50',
        text: 'text-emerald-800',
        ring: 'ring-emerald-200',
        solid: 'bg-primary hover:bg-primary/90',
        icon: 'bg-emerald-100 text-emerald-800',
    },
    gray: {
        soft: 'bg-gray-50',
        text: 'text-gray-800',
        ring: 'ring-gray-200',
        solid: 'bg-primary hover:bg-primary/90',
        icon: 'bg-gray-100 text-gray-700',
    },
};

/** Lewat batas ini, waktu tunggu warga berubah dari oranye ke merah. */
const WAIT_ALERT_MINUTES = 10;

interface Conversation {
    id: number;
    nama: string;
    inisial: string;
    tipe: 'warga' | 'tamu';
    /** Kanal masuk: chat web atau WhatsApp. */
    kanal?: 'web' | 'whatsapp';
    /** Posisi percakapan, aturannya sama dengan tab. */
    status?: RowStatus;
    subjek: string | null;
    cuplikan: string | null;
    /** Alert krisis: bencana alam, kejahatan, atau ancaman nyawa. */
    krisis?: { jenis: string | null; aktif: boolean } | null;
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
    krisis?: { jenis: string | null; aktif: boolean; sejak: string } | null;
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
    /** Catatan serah terima terakhir (diteruskan dari petugas lain). */
    serah_terima?: { catatan: string | null; oleh: string | null; pada: string } | null;
    /** Penanggung jawab sedang istirahat. */
    petugas_istirahat?: boolean;
    /** Kanal percakapan: chat web atau WhatsApp (dicatat & diimpor petugas). */
    kanal?: 'web' | 'whatsapp';
    /** Kode rujukan pendek (CC-XXXX). */
    kode?: string | null;
    whatsapp?: ConversationWhatsApp | null;
    /** Chat web: formulir data pelapor yang diisi warga sendiri. */
    pelapor?: ReporterSummary | null;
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

/** Warga yang paling lama menunggu dibalas. */
interface NextUp {
    id: number;
    nama: string;
    sejak: string | null;
    alasan: string | null;
    petugas_id: number | null;
    petugas: string | null;
}

interface Props {
    conversations: Conversation[];
    active: Active | null;
    tab?: Tab;
    tab_counts?: Record<Tab, number>;
    berikutnya?: NextUp | null;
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
    balasan_cepat?: QuickReply[];
    /** Petugas layanan untuk Teruskan (status + beban kerja). */
    petugas_layanan?: Colleague[];
}

/** `pendek`: label di kartu tab yang sempit; label lengkap tetap untuk pembaca layar dan tooltip. */
const TABS: { value: Tab; label: string; pendek: string; icon: LucideIcon; hint: string; tone: Tone }[] = [
    {
        value: 'menunggu',
        label: 'Perlu dibalas',
        pendek: 'Perlu dibalas',
        icon: Clock,
        hint: 'Pesan terakhir warga belum dibalas petugas. Yang paling lama menunggu di atas.',
        tone: 'red',
    },
    {
        value: 'dibalas',
        label: 'Sudah dibalas',
        pendek: 'Dibalas',
        icon: MessagesSquare,
        hint: 'Sudah dibalas petugas, menunggu jawaban warga.',
        tone: 'sky',
    },
    { value: 'tiket', label: 'Tiket berjalan', pendek: 'Tiket', icon: Ticket, hint: 'Sudah jadi tiket dan dikawal sampai selesai.', tone: 'amber' },
    {
        value: 'ai',
        label: 'Dijawab asisten',
        pendek: 'Asisten',
        icon: Bot,
        hint: 'Sedang dijawab asisten. Ambil bila perlu campur tangan.',
        tone: 'violet',
    },
    {
        value: 'selesai',
        label: 'Selesai',
        pendek: 'Selesai',
        icon: CheckCircle2,
        hint: 'Ditutup dengan hasil: terjawab, tiket, atau dirujuk.',
        tone: 'green',
    },
    { value: 'semua', label: 'Semua', pendek: 'Semua', icon: Inbox, hint: 'Seluruh percakapan, terbaru di atas.', tone: 'gray' },
];

export default function Chat({
    conversations,
    active,
    tab = 'semua',
    tab_counts: tabCounts,
    berikutnya: nextUp = null,
    cari = '',
    ai_enabled: aiEnabled = false,
    kpi,
    portal_rujukan: referralPortals = [],
    ticket_options: ticketOptions,
    unit_options: unitOptions = [],
    pengingat_teks: nudgeText = '',
    balasan_cepat: quickReplies = [],
    petugas_layanan: staff = [],
}: Props) {
    // Pesan, daftar, dan jumlah per tab masuk sendiri.
    useLive({ topics: ['chat', 'tiket', 'rujukan'], only: ['active', 'conversations', 'tab_counts', 'berikutnya', 'kpi'] });

    const [search, setSearch] = useState(cari);
    // Konfirmasi sebelum mengambil alih percakapan yang dipegang petugas lain.
    const [confirmTake, setConfirmTake] = useState(false);
    const [transferOpen, setTransferOpen] = useState(false);
    const [waNewOpen, setWaNewOpen] = useState(false);
    const [waImportOpen, setWaImportOpen] = useState(false);
    // Mode fokus: percakapan dibuka sebagai jendela besar di tengah layar.
    const [focus, setFocus] = useState(false);
    const wide = useMinWidth(1280);
    // Isian yang sedang terbuka di bawah banner (satu per waktu).
    const [form, setForm] = useState<null | 'tiket'>(null);
    const [accountMode, setAccountMode] = useState<AccountMode>(null);
    const [quickOpen, setQuickOpen] = useState(false);
    // Panel detail menempel di layar lebar; di layar lebih kecil tampil sebagai laci.
    const [detailsOpen, setDetailsOpen] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth >= 1280));
    // Di layar kecil daftar dan percakapan tampil bergantian.
    const [mobileThread, setMobileThread] = useState(() =>
        typeof window === 'undefined' ? false : new URLSearchParams(window.location.search).has('conversation'),
    );
    const reply = useForm({ body: '' });
    const bottomRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const replyRef = useRef<HTMLTextAreaElement>(null);
    // Waktu tunggu di daftar ikut bergerak tanpa memuat ulang.
    const [, setTick] = useState(0);
    useEffect(() => {
        const t = window.setInterval(() => setTick((n) => n + 1), 30_000);
        return () => window.clearInterval(t);
    }, []);

    const activeId = active?.id;
    // Warga yang sedang mengetik (daftar dan utas yang dibuka).
    const { isTyping, clear: clearTyping } = useChatTyping();
    const activeTyping = isTyping(activeId) && !active?.ditutup_at;
    // Tab "Dijawab asisten" hanya tampil bila asisten aktif atau masih ada isinya.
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

    // Isian dan konfirmasi ambil alih tertutup lagi saat pindah percakapan.
    useEffect(() => {
        setAccountMode(null);
        setConfirmTake(false);
        setForm(null);
    }, [activeId]);

    // Pesan warga sudah masuk: tanda mengetiknya tidak perlu lagi.
    useEffect(() => {
        if (activeId) clearTyping(activeId);
    }, [activeId, active?.messages.length, clearTyping]);

    // Gulir ke pesan terbaru saat utas berganti, pesan bertambah, atau warga mulai mengetik.
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ block: 'end' });
    }, [activeId, active?.messages.length, activeTyping]);

    // Kerangka (skeleton) saat berpindah percakapan atau tab. Muncul setelah jeda
    // singkat supaya respons yang cepat tidak berkedip.
    const [loading, setLoading] = useState<null | 'thread' | 'list'>(null);
    const loadingTimer = useRef<number | undefined>(undefined);
    const loadingHooks = (kind: 'thread' | 'list') => ({
        onStart: () => {
            window.clearTimeout(loadingTimer.current);
            loadingTimer.current = window.setTimeout(() => setLoading(kind), 120);
        },
        onFinish: () => {
            window.clearTimeout(loadingTimer.current);
            setLoading(null);
        },
    });
    useEffect(() => () => window.clearTimeout(loadingTimer.current), []);

    const open = (id: number) => {
        setMobileThread(true);
        if (id === activeId) return;
        router.get(
            '/admin/chat',
            { tab, ...searchParam, conversation: id },
            { preserveState: true, preserveScroll: true, ...loadingHooks('thread') },
        );
    };
    const switchTab = (value: Tab) => router.get('/admin/chat', { tab: value, ...searchParam }, { preserveScroll: true, ...loadingHooks('list') });

    const submit = (e?: FormEvent) => {
        e?.preventDefault();
        if (!active || reply.data.body.trim() === '') return;
        reply.post(`/admin/chat/${active.id}/balas`, { preserveScroll: true, onSuccess: () => reply.reset('body') });
    };

    // Akses Lihat saja: boleh membaca, tanpa membalas/mengambil/menutup/merujuk.
    const can = useFeature();
    const canAct = can('pesan_masuk', 'kelola');
    // Kanal WhatsApp manual aktif hanya bila nomor WhatsApp Contact Center sudah diatur di Pengaturan.
    const { whatsapp: waProp, auth: authProp } = usePage<SharedData>().props;
    const waAktif = Boolean(waProp);
    // Identitas petugas untuk tombol Perkenalan dan placeholder {petugas}.
    const saya = {
        nama: authProp?.user?.name ?? '',
        unit: authProp?.user?.unit ?? null,
        unitScope: authProp?.user?.cakupan_tiket === 'unit',
    };
    // Penanda tabrakan: rekan lain yang sedang membuka percakapan yang sama.
    const others = useKehadiran({ enabled: true, conversationId: active?.id ?? null, intervalMs: 15_000 });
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
    // Rekan yang sedang istirahat tidak perlu dikonfirmasi: ambil alih langsung.
    const askTake = () => (active?.petugas && !active.petugas_istirahat ? setConfirmTake(true) : take());
    // "Tangani berikutnya": ambil warga yang paling lama menunggu lalu buka percakapannya.
    const takeNext = () => {
        if (!nextUp) return;
        if (nextUp.petugas_id) return open(nextUp.id);
        router.post(`/admin/chat/${nextUp.id}/ambil`, { dari: null }, { preserveScroll: true, onSuccess: () => open(nextUp.id) });
    };
    const sendReporterForm = () => active && router.post(`/admin/chat/${active.id}/data-pelapor`, {}, { preserveScroll: true });
    const close = (hasil: string) => active && router.post(`/admin/chat/${active.id}/tutup`, { hasil }, { preserveScroll: true });
    const running = active?.tiket?.berjalan ? active.tiket : null;
    const canDispose = can('disposisi', 'kelola');
    const toggleForm = (f: 'tiket') => setForm((cur) => (cur === f ? null : f));

    useEffect(() => {
        if (!focus) return;
        const onKey = (e: KeyboardEvent) => {
            // Dialog lain (mis. Teruskan) menutup dirinya sendiri lebih dulu.
            if (e.key === 'Escape' && !document.querySelector('[role="dialog"]:not([data-fokus])')) setFocus(false);
        };
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKey);
        replyRef.current?.focus();
        return () => {
            document.body.style.overflow = overflow;
            window.removeEventListener('keydown', onKey);
        };
    }, [focus]);
    // Tanpa percakapan aktif, mode fokus tidak ada artinya.
    useEffect(() => {
        if (!active) setFocus(false);
    }, [active]);

    // Pintasan papan ketik: J/K pindah percakapan, A ambil, / ke pencarian.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const el = e.target as HTMLElement | null;
            if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
            if (document.querySelector('[role="dialog"]')) return;
            if (e.key === '/') {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (e.key === 'j' || e.key === 'k') {
                if (conversations.length === 0) return;
                const i = conversations.findIndex((c) => c.id === activeId);
                const next = i === -1 ? 0 : Math.min(conversations.length - 1, Math.max(0, i + (e.key === 'j' ? 1 : -1)));
                if (conversations[next]) open(conversations[next].id);
                return;
            }
            if (e.key === 'a' && active && canAct && !closed && !active.milik_saya) askTake();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const dataState = active ? confirmState(active) : 'none';
    const step = active ? nextStep(active, { closed, canAct, canIssue, running, dataState }) : null;
    const runAction = (a: ActionKey) => {
        if (a === 'ambil') askTake();
        else if (a === 'tiket') {
            // Isian tampil di tampilan biasa, jadi mode fokus ditutup dulu.
            setFocus(false);
            toggleForm(a);
        } else if (a === 'data') sendReporterForm();
        else if (a === 'terjawab') close('terjawab_petugas');
        else if (a === 'wbs') close('wbs');
        else if (a === 'teruskan') setTransferOpen(true);
        else if (a === 'impor') setWaImportOpen(true);
        else if (a === 'daftar') {
            // Panel Detail memuat bagian pendaftaran; buka dulu lalu picu aksinya.
            setDetailsOpen(true);
            window.setTimeout(() => window.dispatchEvent(new Event(WA_DAFTAR_EVENT)), 80);
        }
    };
    // Panel Detail menempel di samping (layar ≥ 1280 px): langkah & tindakan pindah ke sana.
    const docked = wide && detailsOpen && !focus;
    const stepProps: StepProps | null =
        active && step ? { step, active, closed, canAct, canIssue, running, dataState, form, onAction: runAction } : null;

    return (
        <AdminLayout
            title={aiEnabled ? 'Pesan Masuk' : 'Pesan Masuk (Live Chat)'}
            badge={aiEnabled ? 'Asisten AI aktif' : undefined}
            subtitle={aiEnabled ? 'Percakapan yang diteruskan asisten dan live chat warga.' : 'Percakapan langsung dengan warga.'}
        >
            <div className={cn('grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]', detailsOpen && active && 'xl:grid-cols-[320px_minmax(0,1fr)_300px]')}>
                {/* Antrean */}
                <section
                    aria-label="Daftar percakapan"
                    className={cn(
                        'flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] lg:h-[calc(100vh-11.5rem)] lg:min-h-[600px]',
                        mobileThread && active ? 'hidden lg:flex' : 'flex',
                    )}
                >
                    <div className="space-y-3 border-b border-gray-200 p-3">
                        {tabCounts && (
                            <div data-tour="pesan.tabs" className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Status percakapan">
                                {visibleTabs.map((t) => {
                                    const on = tab === t.value;
                                    const n = tabCounts[t.value] ?? 0;
                                    const tone = TONE[t.tone];
                                    return (
                                        <button
                                            key={t.value}
                                            type="button"
                                            role="tab"
                                            aria-selected={on}
                                            onClick={() => switchTab(t.value)}
                                            aria-label={`${t.label}: ${n}`}
                                            title={`${t.label}. ${t.hint}`}
                                            className={cn(
                                                'flex min-w-0 flex-col items-start gap-1 rounded-lg px-2.5 py-2 text-left ring-1 transition-colors ring-inset',
                                                on ? cn(tone.soft, tone.ring) : 'ring-gray-200 hover:bg-gray-50',
                                            )}
                                        >
                                            <span className="flex w-full items-center justify-between gap-1">
                                                <span
                                                    className={cn(
                                                        'text-lg leading-none font-bold tabular-nums',
                                                        n > 0 || on ? tone.text : 'text-gray-400',
                                                    )}
                                                >
                                                    {n}
                                                </span>
                                                <t.icon className={cn('h-3.5 w-3.5 shrink-0', on ? tone.text : 'text-gray-400')} aria-hidden="true" />
                                            </span>
                                            <span className={cn('max-w-full truncate text-xs font-medium', on ? tone.text : 'text-gray-600')}>
                                                {t.pendek}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        <div data-tour="pesan.cari" className="relative">
                            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                            <label htmlFor="cari-percakapan" className="sr-only">
                                Cari percakapan
                            </label>
                            <input
                                id="cari-percakapan"
                                ref={searchRef}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                maxLength={100}
                                placeholder="Cari nama, isi pesan, atau REF-…"
                                className="focus:border-primary focus:ring-primary/20 h-10 w-full rounded-lg border border-gray-300 pr-9 pl-9 text-sm outline-none focus:ring-2"
                            />
                            <kbd className="absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-gray-200 px-1.5 text-[11px] text-gray-500 lg:block">
                                /
                            </kbd>
                        </div>
                        {canAct && waAktif && (
                            <button
                                type="button"
                                data-tour="pesan.catat-wa"
                                onClick={() => setWaNewOpen(true)}
                                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#1f8f4e]/30 bg-[#f1faf4] text-sm font-semibold text-[#176b3b] hover:bg-[#e3f4e9]"
                            >
                                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Catat chat WhatsApp
                            </button>
                        )}
                        {nextUp && canAct && tab !== 'menunggu' && nextUp.id !== activeId && <NextUpCard next={nextUp} onTake={takeNext} />}
                    </div>

                    <ul data-tour="pesan.daftar" aria-busy={loading === 'list'} className="flex-1 divide-y divide-gray-100 overflow-y-auto">
                        {loading === 'list' ? (
                            <ListSkeleton />
                        ) : conversations.length === 0 ? (
                            <li className="p-8 text-center text-sm text-gray-500">
                                {cari ? `Tidak ada percakapan yang cocok dengan "${cari}" di tab ini.` : 'Tidak ada percakapan di sini.'}
                            </li>
                        ) : (
                            conversations.map((c, i) => (
                                <li key={c.id} data-tour={i === 0 ? 'pesan.baris-pertama' : undefined}>
                                    <ConversationRow
                                        c={c}
                                        selected={active?.id === c.id}
                                        typing={isTyping(c.id) && !c.hasil}
                                        onOpen={() => open(c.id)}
                                    />
                                </li>
                            ))
                        )}
                    </ul>

                    {kpi && (
                        <dl
                            data-tour="pesan.kpi"
                            className="grid grid-cols-3 gap-2 border-t border-gray-200 px-3 py-2.5 text-xs"
                            title="Angka 30 hari terakhir"
                        >
                            <Kpi label="Tanpa petugas" value={kpi.selesai_tanpa_petugas === null ? '—' : `${kpi.selesai_tanpa_petugas}%`} />
                            <Kpi label="Tunggu petugas" value={kpi.tunggu_median_menit === null ? '—' : `${kpi.tunggu_median_menit} mnt`} />
                            <Kpi label="Chat 30 hari" value={String(kpi.percakapan)} />
                        </dl>
                    )}
                </section>

                {/* Percakapan. Mode fokus memakai elemen yang sama (isian & posisi gulir tetap). */}
                {focus && (
                    <button
                        type="button"
                        aria-label="Tutup mode fokus"
                        tabIndex={-1}
                        onClick={() => setFocus(false)}
                        className="fixed inset-0 z-[45] cursor-default bg-gray-950/45"
                    />
                )}
                <section
                    aria-label={focus && active ? `Percakapan dengan ${active.nama}` : 'Percakapan'}
                    role={focus ? 'dialog' : undefined}
                    aria-modal={focus || undefined}
                    data-fokus={focus || undefined}
                    className={cn(
                        'min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)]',
                        focus
                            ? 'fixed inset-x-4 inset-y-4 z-[46] mx-auto flex max-w-5xl shadow-2xl md:inset-y-6'
                            : cn(
                                  'lg:flex lg:h-[calc(100vh-11.5rem)] lg:min-h-[600px]',
                                  mobileThread && (active || loading === 'thread') ? 'flex' : 'hidden lg:flex',
                              ),
                    )}
                    aria-busy={loading === 'thread'}
                >
                    {loading === 'thread' ? (
                        <ThreadSkeleton />
                    ) : !active || !step ? (
                        <EmptyState counts={tabCounts} tabs={visibleTabs} onPick={switchTab} />
                    ) : (
                        <>
                            {/* Kepala: siapa penanya dan siapa yang menangani, satu baris. */}
                            <div data-tour="pesan.kepala" className="flex shrink-0 items-center gap-3 border-b border-gray-200 px-4 py-3">
                                <button
                                    type="button"
                                    onClick={() => setMobileThread(false)}
                                    className="-ml-1 rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 lg:hidden"
                                    aria-label="Kembali ke daftar"
                                >
                                    <ArrowLeft className="h-5 w-5" />
                                </button>
                                <Avatar label={active.inisial} tone={active.mode === 'ai' && !closed ? 'ai' : 'person'} />
                                <div className="min-w-0 flex-1">
                                    <h2 className="flex items-center gap-1.5 text-base leading-tight font-semibold text-gray-900">
                                        <span className="truncate">{active.nama}</span>
                                        {active.tipe === 'warga' && (
                                            <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Warga terdaftar" />
                                        )}
                                        {active.krisis && (
                                            <span className="shrink-0 rounded bg-[#d92d20] px-1.5 py-0.5 text-[11px] font-bold text-white uppercase">
                                                Kritis
                                            </span>
                                        )}
                                    </h2>
                                    <p className="truncate text-[13px] text-gray-600">
                                        {active.tipe === 'warga' ? 'Warga terdaftar' : active.kanal === 'whatsapp' ? 'WhatsApp' : 'Tamu'}
                                        {active.referensi ? ` · ${active.referensi}` : ''}
                                        {' · '}
                                        <span className={cn('font-medium', handlerTone(active, closed))}>{handlerLabel(active, closed)}</span>
                                    </p>
                                </div>
                                {canAct && !closed && !active.milik_saya && (
                                    <button
                                        type="button"
                                        data-tour="pesan.ambil"
                                        onClick={askTake}
                                        aria-expanded={active.petugas ? confirmTake : undefined}
                                        aria-keyshortcuts="A"
                                        className="hover:border-primary hover:text-primary flex h-9 shrink-0 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-800"
                                    >
                                        <Hand className="h-4 w-4" aria-hidden="true" />
                                        <span className="hidden sm:inline">{active.petugas ? 'Ambil alih' : 'Ambil'}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    data-tour="pesan.tombol-fokus"
                                    onClick={() => setFocus((v) => !v)}
                                    aria-pressed={focus}
                                    title={focus ? 'Kembali ke tampilan biasa (Esc)' : 'Buka percakapan dalam jendela besar'}
                                    className={cn(
                                        'hidden h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium lg:flex',
                                        focus ? 'border-primary/40 bg-brand-soft text-primary' : 'border-gray-300 text-gray-800 hover:bg-gray-50',
                                    )}
                                >
                                    {focus ? (
                                        <Minimize2 className="h-4 w-4" aria-hidden="true" />
                                    ) : (
                                        <Maximize2 className="h-4 w-4" aria-hidden="true" />
                                    )}
                                    <span className={cn(!focus && detailsOpen && 'sr-only 2xl:not-sr-only')}>{focus ? 'Kecilkan' : 'Perbesar'}</span>
                                </button>
                                {!focus && (
                                    <button
                                        type="button"
                                        data-tour="pesan.tombol-detail"
                                        onClick={() => setDetailsOpen((v) => !v)}
                                        aria-expanded={detailsOpen}
                                        aria-controls="detail-percakapan"
                                        className={cn(
                                            'flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium',
                                            detailsOpen
                                                ? 'border-primary/40 bg-brand-soft text-primary'
                                                : 'border-gray-300 text-gray-800 hover:bg-gray-50',
                                        )}
                                    >
                                        <PanelRight className="h-4 w-4" aria-hidden="true" />
                                        <span className="hidden sm:inline">Detail</span>
                                    </button>
                                )}
                                {focus && (
                                    <button
                                        type="button"
                                        onClick={() => setFocus(false)}
                                        aria-label="Tutup jendela percakapan"
                                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100"
                                    >
                                        <X className="h-5 w-5" />
                                    </button>
                                )}
                            </div>

                            {active.krisis && (
                                <div
                                    role={active.krisis.aktif ? 'alert' : 'status'}
                                    className={cn(
                                        'flex shrink-0 flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm',
                                        active.krisis.aktif
                                            ? 'border-[#fecdca] bg-[#fef3f2] text-[#7a271a]'
                                            : 'border-gray-200 bg-gray-50 text-gray-700',
                                    )}
                                >
                                    <Siren className={cn('h-5 w-5 shrink-0', active.krisis.aktif && 'text-[#d92d20]')} aria-hidden="true" />
                                    <span className="min-w-0 flex-1">
                                        <b>Kritis: {active.krisis.jenis}.</b>{' '}
                                        {active.krisis.aktif
                                            ? 'TARA berhenti menjawab dan semua petugas layanan menerima alert. Balas atau ambil percakapan ini untuk menanganinya.'
                                            : 'Alert sudah ditangani. Prioritaskan laporan ini; tiket yang terbit otomatis berdampak Kritis.'}
                                    </span>
                                    {canAct && (
                                        <span className="flex gap-2">
                                            {active.krisis.aktif && (
                                                <button
                                                    type="button"
                                                    onClick={() => router.post(`/admin/chat/${active.id}/krisis`, {}, { preserveScroll: true })}
                                                    className="rounded-lg bg-[#b42318] px-3 py-1.5 font-semibold text-white hover:bg-[#912018]"
                                                >
                                                    Sudah ditangani
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.post(`/admin/chat/${active.id}/krisis`, { bukan: true }, { preserveScroll: true })
                                                }
                                                className="rounded-lg border border-current px-3 py-1.5 font-semibold hover:bg-white/60"
                                            >
                                                Bukan krisis
                                            </button>
                                        </span>
                                    )}
                                </div>
                            )}

                            {canAct && !closed && confirmTake && active.petugas && !active.milik_saya && (
                                <div
                                    role="alert"
                                    className="flex shrink-0 flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
                                >
                                    <span className="min-w-0 flex-1">
                                        Percakapan ini sedang ditangani <b>{active.petugas}</b>. Bila Anda ambil alih, Anda yang menjadi penanggung
                                        jawab.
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

                            {others.length > 0 && !closed && (
                                <p
                                    role="status"
                                    data-tour="pesan.juga-membuka"
                                    className="flex shrink-0 items-center gap-2 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-950"
                                >
                                    <Eye className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                                    <span>
                                        <b>{others.map((o) => o.nama).join(', ')}</b> juga sedang membuka percakapan ini.
                                        {canAct && !active.milik_saya ? ' Koordinasikan dulu sebelum mengambil alih.' : ''}
                                    </span>
                                </p>
                            )}

                            {focus && canAct && (
                                <div className={cn('flex shrink-0 items-center gap-3 border-b border-gray-200 px-4 py-2', TONE[step.tone].soft)}>
                                    <step.icon className={cn('h-4 w-4 shrink-0', TONE[step.tone].text)} aria-hidden="true" />
                                    <p className={cn('min-w-0 flex-1 truncate text-sm font-semibold', TONE[step.tone].text)}>{step.title}</p>
                                    {step.primary?.action && (
                                        <button
                                            type="button"
                                            onClick={() => step.primary?.action && runAction(step.primary.action)}
                                            className={cn(
                                                'flex h-8 shrink-0 items-center rounded-md px-3 text-[13px] font-semibold text-white',
                                                TONE[step.tone].solid,
                                            )}
                                        >
                                            {step.primary.label}
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Langkah berikutnya: satu kalimat, satu tombol utama, dan alur tiga langkah.
                                Isian yang dibuka tampil di bawahnya dan bisa digulir. */}
                            <div
                                className={cn(
                                    'shrink-0 overflow-y-auto border-b border-gray-200 empty:hidden',
                                    // Mode fokus: hanya chat; langkah & tindakan kembali saat dikecilkan.
                                    focus && 'hidden',
                                    form || accountMode ? 'max-h-[62%]' : 'max-h-[45%]',
                                )}
                            >
                                {!docked && stepProps && <NextStepStrip {...stepProps} />}
                                {canAct && !closed && active.serah_terima && active.milik_saya && (
                                    <div
                                        data-tour="pesan.serah-terima"
                                        className="border-t border-gray-100 bg-[var(--acd-surface,#fff)] px-4 py-3 text-sm"
                                    >
                                        <p className="flex items-center gap-1.5 font-semibold text-gray-900">
                                            <ArrowRightLeft className="h-4 w-4 text-sky-700" aria-hidden="true" />
                                            Diteruskan {active.serah_terima.oleh ? `oleh ${active.serah_terima.oleh}` : ''} ·{' '}
                                            <span className="font-normal text-gray-600">{formatRelative(active.serah_terima.pada)}</span>
                                        </p>
                                        {active.serah_terima.catatan && <p className="mt-1 text-gray-700">{active.serah_terima.catatan}</p>}
                                    </div>
                                )}
                                {canIssue && !running && form === 'tiket' && ticketOptions && (
                                    <div className="border-t border-gray-200 bg-[var(--acd-surface,#fff)] px-4 py-4">
                                        <VerificationPanel
                                            key={active.id}
                                            conversationId={active.id}
                                            options={ticketOptions}
                                            portals={referralPortals}
                                            suggestedPortal={active.portal_saran ?? null}
                                            units={unitOptions}
                                            canDispose={canDispose}
                                            onCancel={() => setForm(null)}
                                        />
                                    </div>
                                )}
                                {canAct && accountMode !== null && (
                                    <AccountStrip
                                        key={`f-${active.id}`}
                                        conversationId={active.id}
                                        guest={active.tipe === 'tamu'}
                                        account={active.akun ?? null}
                                        defaultName={active.nama}
                                        defaultContact={active.kontak ?? null}
                                        mode={accountMode}
                                        onMode={setAccountMode}
                                    />
                                )}
                                {canAct && !closed && active.tunggu_warga && (
                                    <div className="border-t border-gray-100 px-4 py-3">
                                        <WaitingCitizenBar
                                            key={`t-${active.id}`}
                                            conversationId={active.id}
                                            waiting={active.tunggu_warga}
                                            nudgeText={nudgeText}
                                            canClose={running === null || running.boleh_tutup}
                                            ticket={running?.nomor}
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Pesan */}
                            <div data-tour="pesan.utas" className="min-h-[360px] flex-1 overflow-y-auto bg-gray-50/60 px-4 py-5 md:px-6 lg:min-h-0">
                                {active.mode === 'ai' && !closed && (
                                    <p
                                        data-tour="pesan.catatan-ai"
                                        className="mx-auto mb-5 flex max-w-3xl items-center gap-2 rounded-lg bg-violet-50 px-4 py-2.5 text-sm text-violet-900"
                                    >
                                        <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        Sedang dijawab asisten. Membalas atau mengambil percakapan akan menghentikan asisten.
                                    </p>
                                )}
                                <ol className="mx-auto max-w-3xl space-y-6">
                                    {active.messages.map((m) => (
                                        <MessageItem key={m.id} message={m} participant={active.nama} initial={active.inisial} />
                                    ))}
                                    {activeTyping && <TypingItem participant={active.nama} initial={active.inisial} />}
                                </ol>
                                <div ref={bottomRef} />
                            </div>

                            {/* Kolom tulis */}
                            {closed && !(running && canAct) ? (
                                <p className="shrink-0 border-t border-gray-200 px-4 py-3 text-center text-sm text-gray-600">
                                    Percakapan ditutup. Akan terbuka lagi bila warga menulis pesan baru.
                                </p>
                            ) : canAct && active.kanal === 'whatsapp' && active.whatsapp ? (
                                <div
                                    data-tour="pesan.balas-wa"
                                    className="flex shrink-0 items-center gap-2.5 border-t border-gray-200 bg-[#f1faf4] px-4 py-2.5 text-[13px] text-gray-700"
                                >
                                    <MessageCircle className="h-4 w-4 shrink-0 text-[#1f8f4e]" aria-hidden="true" />
                                    <span className="min-w-0 flex-1 leading-snug">
                                        Balas dari <b>WhatsApp Contact Center</b>, lalu impor chatnya.
                                    </span>
                                    <OpenWhatsAppButton href={active.whatsapp.buka_chat}>Buka chat</OpenWhatsAppButton>
                                    <button
                                        type="button"
                                        onClick={() => setWaImportOpen(true)}
                                        className="h-8 shrink-0 rounded-lg border border-gray-300 bg-white px-3 text-[13px] font-semibold text-gray-800 hover:bg-gray-50"
                                    >
                                        Impor
                                    </button>
                                </div>
                            ) : canAct && !closed && !running && active.mode !== 'ai' && active.petugas && !active.milik_saya ? (
                                <div
                                    data-tour="pesan.balas-terkunci"
                                    className="flex shrink-0 flex-wrap items-center gap-3 border-t border-gray-200 px-4 py-3 text-sm text-gray-700"
                                >
                                    <Lock className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
                                    <span className="min-w-0 flex-1">
                                        Sedang ditangani <b>{active.petugas}</b>
                                        {active.petugas_istirahat ? ' (istirahat)' : ''}. Ambil alih dulu supaya warga tidak menerima dua jawaban.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={askTake}
                                        className="bg-primary hover:bg-primary/90 h-9 shrink-0 rounded-lg px-3.5 text-sm font-semibold text-white"
                                    >
                                        Ambil alih
                                    </button>
                                </div>
                            ) : !canAct ? (
                                <p
                                    data-tour="pesan.balas-lihat"
                                    className="shrink-0 border-t border-gray-200 px-4 py-3 text-center text-sm text-gray-600"
                                >
                                    Akses Anda hanya Lihat, jadi tidak dapat membalas percakapan ini.
                                </p>
                            ) : (
                                <form data-tour="pesan.balas" onSubmit={submit} className="shrink-0 border-t border-gray-200 px-4 pt-2.5 pb-3">
                                    <div className="mb-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
                                        <span className="flex shrink-0 items-center gap-1 text-xs text-gray-500">
                                            <Zap className="h-3.5 w-3.5" aria-hidden="true" /> Balasan cepat
                                        </span>
                                        <button
                                            type="button"
                                            data-tour="pesan.perkenalan"
                                            title="Perkenalkan diri Anda dengan nama dan peran"
                                            onClick={() => {
                                                reply.setData('body', introMessage(active.nama, saya));
                                                replyRef.current?.focus();
                                            }}
                                            className="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold"
                                        >
                                            <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Perkenalan
                                        </button>
                                        {quickReplies.map((q) => (
                                            <button
                                                key={q.id}
                                                type="button"
                                                title={q.body}
                                                onClick={() => {
                                                    reply.setData('body', fillQuickReply(q.body, active.nama, saya.nama));
                                                    replyRef.current?.focus();
                                                }}
                                                className="hover:border-primary hover:text-primary shrink-0 rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-gray-700"
                                            >
                                                {q.label}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => setQuickOpen(true)}
                                            className="text-primary shrink-0 rounded-md px-2 py-1 text-xs font-semibold hover:underline"
                                        >
                                            {quickReplies.length ? 'Atur' : 'Tambah balasan cepat'}
                                        </button>
                                    </div>
                                    <div className="flex items-end gap-2">
                                        <label htmlFor="balasan" className="sr-only">
                                            Balasan untuk warga
                                        </label>
                                        <textarea
                                            id="balasan"
                                            ref={replyRef}
                                            rows={2}
                                            value={reply.data.body}
                                            onChange={(e) => reply.setData('body', e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                                    e.preventDefault();
                                                    submit();
                                                }
                                            }}
                                            placeholder={`Tulis balasan untuk ${active.nama}…`}
                                            autoComplete="off"
                                            className="focus:border-primary focus:ring-primary/20 max-h-40 min-h-12 min-w-0 flex-1 resize-y rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3.5 py-2.5 text-[15px] outline-none focus:ring-2"
                                        />
                                        <button
                                            type="submit"
                                            disabled={reply.processing || reply.data.body.trim() === ''}
                                            aria-label="Kirim balasan"
                                            className="bg-primary hover:bg-primary/90 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-white disabled:opacity-50"
                                        >
                                            <SendHorizontal className="h-5 w-5" />
                                        </button>
                                    </div>
                                    <p className="mt-1.5 text-xs text-gray-500">
                                        {!active.milik_saya && !active.petugas
                                            ? 'Mengirim balasan otomatis menjadikan Anda penanggung jawab percakapan ini. '
                                            : ''}
                                        Enter untuk kirim, Shift+Enter untuk baris baru.
                                    </p>
                                </form>
                            )}
                        </>
                    )}
                </section>

                {/* Detail: menempel di layar lebar, laci di layar lebih kecil. */}
                {active && detailsOpen && !focus && loading !== 'thread' && (
                    <>
                        <button
                            type="button"
                            aria-label="Tutup detail"
                            onClick={() => setDetailsOpen(false)}
                            className="fixed inset-0 z-40 bg-black/30 xl:hidden"
                        />
                        <aside
                            id="detail-percakapan"
                            data-tour="pesan.detail"
                            aria-label="Detail percakapan"
                            className="fixed inset-y-0 right-0 z-50 w-[min(340px,92vw)] overflow-y-auto border-l border-gray-200 bg-[var(--acd-surface,#fff)] shadow-xl xl:static xl:z-auto xl:h-[calc(100vh-11.5rem)] xl:min-h-[600px] xl:w-auto xl:rounded-xl xl:border xl:shadow-none"
                        >
                            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
                                <h2 className="text-sm font-semibold text-gray-900">Detail percakapan</h2>
                                <button
                                    type="button"
                                    onClick={() => setDetailsOpen(false)}
                                    className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100"
                                    aria-label="Tutup detail"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            {docked && stepProps && <NextStepPanel {...stepProps} />}
                            <DetailPanel
                                active={active}
                                aiEnabled={aiEnabled}
                                canAct={canAct}
                                closed={closed}
                                dataState={dataState}
                                onSendData={sendReporterForm}
                                account={
                                    canAct ? (
                                        <AccountStrip
                                            key={active.id}
                                            conversationId={active.id}
                                            guest={active.tipe === 'tamu'}
                                            account={active.akun ?? null}
                                            defaultName={active.nama}
                                            defaultContact={active.kontak ?? null}
                                            mode={null}
                                            onMode={setAccountMode}
                                        />
                                    ) : null
                                }
                            />
                        </aside>
                    </>
                )}
            </div>
            {canAct && <QuickReplyManager open={quickOpen} onOpenChange={setQuickOpen} replies={quickReplies} />}
            {canAct && waAktif && <NewWhatsAppDialog open={waNewOpen} onOpenChange={setWaNewOpen} />}
            {canAct && active?.kanal === 'whatsapp' && (
                <ImportChatDialog key={active.id} conversationId={active.id} open={waImportOpen} onOpenChange={setWaImportOpen} />
            )}
            {canAct && active && (
                <TransferChatDialog
                    open={transferOpen}
                    onOpenChange={setTransferOpen}
                    conversationId={active.id}
                    holderId={active.petugas_id ?? null}
                    colleagues={staff}
                />
            )}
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

/* ------------------------------------------------------------------ */
/* Langkah berikutnya                                                  */
/* ------------------------------------------------------------------ */

type ActionKey = 'ambil' | 'tiket' | 'data' | 'terjawab' | 'wbs' | 'teruskan' | 'impor' | 'daftar';
type DataState = 'none' | 'menunggu' | 'benar';

interface Step {
    tone: Tone;
    icon: LucideIcon;
    title: string;
    text: string;
    /** Tombol utama: tindakan di halaman ini, atau tautan. */
    primary?: { action?: ActionKey; href?: string; label: string };
    /** Penanda tur untuk kotak banner pada keadaan ini. */
    tour: string;
}

/** Status data pelapor chat web: formulir belum dikirim, menunggu diisi, atau sudah diisi. */
function confirmState(active: Active): DataState {
    if (active.data_diverifikasi_at) return 'benar';
    if (active.pelapor?.pendaftaran?.status === 'aktif') return 'menunggu';
    return 'none';
}

/** Menit sejak pesan warga terakhir (atau sejak diteruskan asisten). */
function citizenWaitMinutes(active: Active): number {
    const last = [...active.messages].reverse().find((m) => m.sender_type === 'user' || m.sender_type === 'guest');
    return minutesSince(last?.pada ?? active.diteruskan_at ?? null);
}

function nextStep(
    active: Active,
    ctx: { closed: boolean; canAct: boolean; canIssue: boolean; running: Active['tiket']; dataState: DataState },
): Step {
    const first = firstName(active.nama) || 'Warga';
    if (ctx.closed) {
        return {
            tone: 'green',
            icon: CheckCircle2,
            title: `Selesai: ${active.hasil ?? 'ditutup'}`,
            text: active.catatan_tutup ? `Catatan: ${active.catatan_tutup}` : 'Percakapan terbuka lagi bila warga menulis pesan baru.',
            primary: active.tiket ? { href: active.tiket.url, label: `Buka ${active.tiket.nomor}` } : undefined,
            tour: 'pesan.ditutup',
        };
    }
    if (!ctx.canAct) {
        return {
            tone: 'gray',
            icon: MessageCircleQuestion,
            title: 'Akses Lihat',
            text: 'Anda hanya dapat membaca percakapan. Membalas dan menindaklanjuti butuh akses Kelola dari Super Admin.',
            tour: 'pesan.hanya-lihat',
        };
    }
    if (ctx.running) {
        const t = ctx.running;
        return {
            tone: 'amber',
            icon: Ticket,
            title: `Tiket ${t.nomor} · ${t.status_label ?? 'berjalan'}`,
            text: `${t.unit ? `Unit: ${t.unit}` : 'Belum didisposisikan ke unit'} · ${t.petugas ? `Petugas: ${t.petugas}` : 'belum diterima petugas unit'}. Percakapan ditutup otomatis saat tiket selesai.`,
            primary: t.boleh_buka ? { href: t.url, label: 'Buka tiket' } : undefined,
            tour: 'pesan.tiket-berjalan',
        };
    }
    if (active.mode === 'ai') {
        return {
            tone: 'violet',
            icon: Bot,
            title: 'Asisten sedang menjawab',
            text: 'Cukup dipantau. Ambil alih bila jawabannya kurang tepat atau warga butuh petugas.',
            primary: { action: 'ambil', label: 'Ambil alih' },
            tour: 'pesan.aksi',
        };
    }
    if (!active.petugas) {
        const min = citizenWaitMinutes(active);
        return {
            tone: min >= WAIT_ALERT_MINUTES ? 'red' : 'orange',
            icon: Hand,
            title: 'Ambil percakapan ini',
            text: `${first} menunggu ${formatMinutes(min)}.${active.alasan ? ` Alasan diteruskan: ${active.alasan}.` : ''}`,
            primary: { action: 'ambil', label: 'Ambil percakapan' },
            tour: 'pesan.aksi',
        };
    }
    if (!active.milik_saya) {
        return {
            tone: 'sky',
            icon: UserRound,
            title: `Sedang ditangani ${active.petugas}`,
            text: active.petugas_istirahat
                ? `${active.petugas} sedang istirahat. Ambil alih supaya warga tidak menunggu.`
                : 'Ambil alih hanya bila perlu, misalnya rekan sedang istirahat.',
            primary: { action: 'ambil', label: 'Ambil alih' },
            tour: 'pesan.aksi',
        };
    }
    if (active.kanal === 'whatsapp' && active.whatsapp) {
        const wa = active.whatsapp;
        if (!wa.impor_terakhir) {
            return {
                tone: 'green',
                icon: MessageCircle,
                title: 'Balas di WhatsApp, lalu impor chatnya',
                text: `Balas ${first} dari WhatsApp Contact Center di perangkat tertaut. Setelah itu ekspor chat dari HP dan impor ke sini supaya tercatat.`,
                primary: { action: 'impor', label: 'Impor chat' },
                tour: 'pesan.aksi',
            };
        }
        if (!wa.data_pelapor && wa.pendaftaran?.status === 'aktif') {
            return {
                tone: 'sky',
                icon: Link2,
                title: 'Menunggu warga mengisi data pelapor',
                text: `Link berlaku sampai ${wa.pendaftaran.berlaku_sampai ? formatDateTime(wa.pendaftaran.berlaku_sampai) : '—'}. Pastikan pesannya sudah terkirim ke WhatsApp warga. Setelah warga mengisi, halaman ini berganti sendiri.`,
                tour: 'pesan.aksi',
            };
        }
        if (!wa.data_pelapor) {
            return {
                tone: 'sky',
                icon: Link2,
                title: 'Minta warga mengisi data pelapor',
                text: 'Buat link pendaftaran dan kirim ke WhatsApp warga. Nama, NIK, dan alamat diisi warga sendiri di halaman Contact Center.',
                primary: { action: 'daftar', label: 'Buat link pendaftaran' },
                tour: 'pesan.aksi',
            };
        }
        if (!wa.terverifikasi_at) {
            return {
                tone: 'orange',
                icon: ShieldCheck,
                title: 'Cocokkan kode konfirmasi warga',
                text: 'Warga sudah mengisi data. Ketik kode dari pesan konfirmasi yang dikirim warga lewat WhatsApp untuk memastikan nomornya.',
                primary: { action: 'daftar', label: 'Cocokkan kode' },
                tour: 'pesan.aksi',
            };
        }
        return {
            tone: 'amber',
            icon: Ticket,
            title: 'Data lengkap, lanjutkan ke tiket',
            text: 'Terbitkan tiket dan disposisikan ke unit. Unit membalas warga dari nomor WhatsApp yang sama memakai kartu WhatsApp di tiket.',
            primary: ctx.canIssue ? { action: 'tiket', label: 'Verifikasi & disposisi' } : { action: 'terjawab', label: 'Sudah terjawab' },
            tour: 'pesan.aksi',
        };
    }
    switch (ctx.dataState) {
        case 'menunggu': {
            const until = active.pelapor?.pendaftaran?.berlaku_sampai;
            return {
                tone: 'orange',
                icon: Clock,
                title: 'Menunggu warga mengisi data pelapor',
                text: `Formulir sudah dikirim ke chat${until ? ` dan berlaku sampai ${formatDateTime(until)}` : ''}. Setelah warga mengisi, langkah ini selesai sendiri.`,
                tour: 'pesan.aksi',
            };
        }
        case 'benar':
            return {
                tone: 'amber',
                icon: Ticket,
                title: 'Data pelapor lengkap, lanjutkan ke tiket',
                text: 'Terbitkan tiket dan disposisikan ke unit yang menangani. Bila cukup dijawab di chat, tandai sudah terjawab.',
                primary: ctx.canIssue ? { action: 'tiket', label: 'Verifikasi & disposisi' } : { action: 'terjawab', label: 'Sudah terjawab' },
                tour: 'pesan.aksi',
            };
        default:
            return {
                tone: 'sky',
                icon: ClipboardCheck,
                title: 'Minta warga mengisi data pelapor',
                text: 'Kirim formulir ke chat; warga mengisi nama, NIK, dan alamatnya sendiri. Bila cukup dijawab di chat, tandai sudah terjawab.',
                primary: { action: 'data', label: 'Kirim formulir data pelapor' },
                tour: 'pesan.aksi',
            };
    }
}

const ACTIONS: Record<Exclude<ActionKey, 'ambil'>, { icon: LucideIcon; tone: Tone; tour: string }> = {
    tiket: { icon: Ticket, tone: 'amber', tour: 'pesan.aksi-tiket' },
    data: { icon: ClipboardCheck, tone: 'orange', tour: 'pesan.data-pelapor' },
    terjawab: { icon: CheckCircle2, tone: 'green', tour: 'pesan.aksi-terjawab' },
    wbs: { icon: ShieldAlert, tone: 'red', tour: 'pesan.aksi-inspektorat' },
    teruskan: { icon: ArrowRightLeft, tone: 'sky', tour: 'pesan.aksi-teruskan' },
    impor: { icon: Upload, tone: 'green', tour: 'pesan.impor-wa' },
    daftar: { icon: Link2, tone: 'sky', tour: 'pesan.pendaftaran' },
};

type StepProps = {
    step: Step;
    active: Active;
    closed: boolean;
    canAct: boolean;
    canIssue: boolean;
    running: Active['tiket'];
    dataState: DataState;
    form: null | 'tiket';
    onAction: (a: ActionKey) => void;
};

/** Tindakan selain tombol utama langkah berikutnya. */
function secondaryActions({
    step,
    active,
    closed,
    canAct,
    canIssue,
    running,
    dataState,
}: StepProps): { key: Exclude<ActionKey, 'ambil'>; label: string }[] {
    if (!canAct || closed || running) return [];
    return [
        ...(canIssue ? [{ key: 'tiket' as const, label: 'Verifikasi & disposisi' }] : []),
        // Chat web: formulir dikirim ke chat. WhatsApp: link pendaftaran di panel WhatsApp.
        ...(active.kanal === 'whatsapp'
            ? [{ key: 'impor' as const, label: 'Impor chat' }]
            : dataState === 'benar'
              ? []
              : [{ key: 'data' as const, label: dataState === 'none' ? 'Kirim formulir data pelapor' : 'Kirim ulang formulir' }]),
        { key: 'terjawab' as const, label: 'Sudah terjawab' },
        { key: 'teruskan' as const, label: 'Teruskan ke petugas lain' },
        { key: 'wbs' as const, label: 'Rujuk ke Inspektorat' },
    ].filter((a) => a.key !== step.primary?.action);
}

function PrimaryAction({ step, form, onAction, className }: Pick<StepProps, 'step' | 'form' | 'onAction'> & { className: string }) {
    const p = step.primary;
    if (!p) return null;
    const cls = cn(
        'flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap text-white transition-colors',
        TONE[step.tone].solid,
        className,
    );
    const Icon = p.action && p.action !== 'ambil' ? ACTIONS[p.action].icon : p.action === 'ambil' ? Hand : Ticket;
    if (p.href) {
        return (
            <Link href={p.href} className={cls}>
                <Ticket className="h-4 w-4" aria-hidden="true" />
                {p.label}
            </Link>
        );
    }
    return (
        <button
            type="button"
            onClick={() => p.action && onAction(p.action)}
            data-tour={p.action && p.action !== 'ambil' ? ACTIONS[p.action].tour : undefined}
            aria-expanded={p.action === 'tiket' ? form === p.action : undefined}
            className={cls}
        >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {p.label}
        </button>
    );
}

/**
 * Layar sempit atau panel Detail tertutup: langkah berikutnya cukup satu
 * baris, tindakan lain di menu "Lainnya", supaya chat mendapat ruang.
 */
function NextStepStrip(props: StepProps) {
    const { step, active, closed, canAct, running, dataState, form, onAction } = props;
    const tone = TONE[step.tone];
    const secondary = secondaryActions(props);
    return (
        <div data-tour={step.tour} className={cn('flex items-center gap-3 px-4 py-2.5', tone.soft)}>
            <div className="min-w-0 flex-1">
                <p className={cn('line-clamp-2 text-[13.5px] leading-snug font-semibold', tone.text)} title={step.text}>
                    {step.title}
                </p>
                {canAct ? (
                    <FlowTrack active={active} closed={closed} running={running} dataState={dataState} compact />
                ) : (
                    <p className="truncate text-xs text-gray-600">{step.text}</p>
                )}
            </div>
            <PrimaryAction step={step} form={form} onAction={onAction} className="h-8 px-3 text-[13px]" />
            {secondary.length > 0 && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            data-tour="pesan.aksi-lainnya"
                            className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-2.5 text-[13px] font-medium text-gray-800 hover:bg-gray-50"
                        >
                            Lainnya
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                        {secondary.map((a) => {
                            const meta = ACTIONS[a.key];
                            return (
                                <DropdownMenuItem
                                    key={a.key}
                                    data-tour={meta.tour}
                                    onSelect={() => onAction(a.key)}
                                    className={cn('gap-2.5 py-2', a.key === 'wbs' && 'text-red-700 focus:text-red-800')}
                                >
                                    <meta.icon className={cn('h-4 w-4', TONE[meta.tone].text)} aria-hidden="true" />
                                    {a.label}
                                </DropdownMenuItem>
                            );
                        })}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}

/**
 * Layar lebar dengan panel Detail terbuka: langkah berikutnya dan semua
 * tindakan tampil di bagian atas panel, kolom tengah hanya untuk chat.
 */
function NextStepPanel(props: StepProps) {
    const { step, active, closed, canAct, running, dataState, form, onAction } = props;
    const tone = TONE[step.tone];
    const secondary = secondaryActions(props);
    return (
        <section aria-label="Langkah berikutnya" className="border-b border-gray-200 px-4 pt-3.5 pb-3">
            <h3 className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">Langkah berikutnya</h3>
            <div data-tour={step.tour} className={cn('mt-2 rounded-lg p-3 ring-1', tone.soft, tone.ring)}>
                <p className={cn('text-sm leading-snug font-semibold', tone.text)}>{step.title}</p>
                <p className="mt-1 text-[13px] text-gray-700">{step.text}</p>
                {step.primary && <PrimaryAction step={step} form={form} onAction={onAction} className="mt-3 h-9 w-full px-3 text-sm" />}
            </div>
            {canAct && <FlowTrack active={active} closed={closed} running={running} dataState={dataState} compact />}

            {secondary.length > 0 && (
                <>
                    <h3 className="mt-4 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">Tindakan</h3>
                    <ul className="-mx-1.5 mt-1">
                        {secondary.map((a) => {
                            const meta = ACTIONS[a.key];
                            const on = form === a.key;
                            return (
                                <li key={a.key}>
                                    <button
                                        type="button"
                                        data-tour={meta.tour}
                                        onClick={() => onAction(a.key)}
                                        aria-expanded={a.key === 'tiket' ? on : undefined}
                                        className={cn(
                                            'flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left text-[13px] font-medium transition-colors',
                                            on ? 'bg-gray-100 text-gray-900' : 'text-gray-800 hover:bg-gray-100',
                                            a.key === 'wbs' && 'text-red-700',
                                        )}
                                    >
                                        <meta.icon className={cn('h-4 w-4 shrink-0', TONE[meta.tone].text)} aria-hidden="true" />
                                        {a.label}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </section>
    );
}

/** Alur tiga langkah: Tangani, Data pelapor, Tiket atau tutup. */
function FlowTrack({
    active,
    closed,
    running,
    dataState,
    compact = false,
}: {
    active: Active;
    closed: boolean;
    running: Active['tiket'];
    dataState: DataState;
    compact?: boolean;
}) {
    const finished = closed || Boolean(running);
    const taken = Boolean(active.petugas) || finished;
    // Chat WhatsApp: data dianggap terkonfirmasi setelah kode dari warga dicocokkan.
    const dataDone = (active.kanal === 'whatsapp' ? Boolean(active.whatsapp?.terverifikasi_at) : dataState === 'benar') || finished;
    const steps: { label: string; state: 'done' | 'now' | 'todo' }[] = [
        { label: 'Tangani', state: taken ? 'done' : 'now' },
        { label: 'Data pelapor', state: dataDone ? 'done' : taken ? 'now' : 'todo' },
        { label: 'Tiket atau tutup', state: finished ? 'done' : taken && dataDone ? 'now' : 'todo' },
    ];
    if (compact) {
        const now = steps.findIndex((s) => s.state === 'now');
        return (
            <div className="mt-1.5 flex items-center gap-2 text-xs text-gray-600">
                <ol className="flex items-center gap-1" aria-hidden="true">
                    {steps.map((s, i) => (
                        <li key={s.label} className="flex items-center gap-1">
                            {i > 0 && <span className={cn('h-px w-2.5', s.state === 'todo' ? 'bg-gray-300' : 'bg-emerald-500')} />}
                            <span
                                className={cn(
                                    'flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-bold',
                                    s.state === 'done' && 'bg-emerald-600 text-white',
                                    s.state === 'now' && 'bg-primary text-white',
                                    s.state === 'todo' && 'bg-[var(--acd-surface,#fff)] text-gray-500 ring-1 ring-gray-300',
                                )}
                            >
                                {s.state === 'done' ? <Check className="h-2.5 w-2.5" /> : i + 1}
                            </span>
                        </li>
                    ))}
                </ol>
                <span className="truncate">{now >= 0 ? `Langkah ${now + 1}/3 · ${steps[now].label}` : 'Semua langkah selesai'}</span>
            </div>
        );
    }
    return (
        <ol className="mt-3 flex items-center gap-2" aria-label="Alur penanganan">
            {steps.map((s, i) => (
                <li key={s.label} className="flex min-w-0 items-center gap-2" aria-current={s.state === 'now' ? 'step' : undefined}>
                    {i > 0 && (
                        <span className={cn('h-px w-4 shrink-0 sm:w-8', s.state === 'todo' ? 'bg-gray-300' : 'bg-emerald-500')} aria-hidden="true" />
                    )}
                    <span
                        className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                            s.state === 'done' && 'bg-emerald-600 text-white',
                            s.state === 'now' && 'bg-primary text-white',
                            s.state === 'todo' && 'bg-[var(--acd-surface,#fff)] text-gray-500 ring-1 ring-gray-300',
                        )}
                        aria-hidden="true"
                    >
                        {s.state === 'done' ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    <span
                        className={cn(
                            'truncate text-xs',
                            s.state === 'now' ? 'font-semibold text-gray-900' : 'text-gray-600',
                            s.state !== 'now' && 'hidden md:inline',
                        )}
                    >
                        {s.label}
                        <span className="sr-only">{s.state === 'done' ? ' (selesai)' : s.state === 'now' ? ' (sekarang)' : ''}</span>
                    </span>
                </li>
            ))}
        </ol>
    );
}

function useMinWidth(px: number): boolean {
    const query = `(min-width: ${px}px)`;
    const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
    useEffect(() => {
        const mql = window.matchMedia(query);
        const on = () => setMatch(mql.matches);
        on();
        mql.addEventListener('change', on);
        return () => mql.removeEventListener('change', on);
    }, [query]);
    return match;
}

/* ------------------------------------------------------------------ */
/* Daftar                                                              */
/* ------------------------------------------------------------------ */

function rowStatus(c: Conversation): RowStatus {
    if (c.status) return c.status;
    if (c.hasil) return 'selesai';
    if (c.tiket) return 'tiket';
    if (c.mode === 'ai') return 'ai';
    return 'menunggu';
}

function ConversationRow({ c, selected, typing, onOpen }: { c: Conversation; selected: boolean; typing: boolean; onOpen: () => void }) {
    const status = rowStatus(c);
    const wait = status === 'menunggu' ? minutesSince(c.last_message_at) : 0;
    const tone: Tone =
        status === 'menunggu'
            ? wait >= WAIT_ALERT_MINUTES
                ? 'red'
                : 'orange'
            : ({ dibalas: 'sky', tiket: 'amber', ai: 'violet', selesai: 'green' } as const)[status];
    const label =
        status === 'menunggu'
            ? 'Perlu dibalas'
            : status === 'dibalas'
              ? 'Sudah dibalas'
              : status === 'tiket'
                ? (c.tiket ?? 'Tiket')
                : status === 'ai'
                  ? 'Dijawab asisten'
                  : (c.hasil ?? 'Selesai');

    return (
        <button
            type="button"
            onClick={onOpen}
            aria-current={selected ? 'true' : undefined}
            className={cn('flex w-full gap-3 px-3.5 py-3 text-left transition-colors', selected ? 'bg-brand-soft' : 'hover:bg-gray-50')}
        >
            <Avatar label={c.inisial} tone={status === 'ai' ? 'ai' : 'person'} />
            <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1 font-semibold text-gray-900">
                        <span className="truncate">{c.nama}</span>
                        {c.tipe === 'warga' && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Warga terdaftar" />}
                    </span>
                    {status === 'menunggu' ? (
                        <span className={cn('shrink-0 text-xs font-semibold tabular-nums', TONE[tone].text)} title="Lama menunggu dibalas">
                            {formatMinutes(wait)}
                        </span>
                    ) : (
                        <span className="shrink-0 text-xs text-gray-500">{formatRelative(c.last_message_at)}</span>
                    )}
                </span>
                {typing ? (
                    <span className="text-primary mt-0.5 block text-sm font-medium">Sedang mengetik…</span>
                ) : (
                    <span className="mt-0.5 line-clamp-2 text-sm text-gray-600">{c.cuplikan ?? c.subjek ?? '—'}</span>
                )}
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {c.krisis && (
                        <span
                            className={cn(
                                'rounded px-1.5 py-0.5 text-[11px] font-bold uppercase',
                                c.krisis.aktif ? 'bg-[#d92d20] text-white' : 'border border-[#d92d20] text-[#b42318]',
                            )}
                        >
                            Kritis · {c.krisis.jenis}
                        </span>
                    )}
                    <Tag tone={tone}>{label}</Tag>
                    {c.kanal === 'whatsapp' && <Tag tone="gray">WhatsApp</Tag>}
                    {c.alasan && status === 'menunggu' && <Tag tone="gray">{c.alasan}</Tag>}
                    {c.butuh_dihubungi && <Tag tone="gray">Minta dihubungi</Tag>}
                    {c.tunggu_warga?.lewat && <WaitingTag waiting={c.tunggu_warga} />}
                    {c.petugas && status !== 'selesai' && <span className="text-xs text-gray-500">Ditangani {c.petugas}</span>}
                    {c.unread > 0 && (
                        <span className="ml-auto rounded-full bg-red-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                            {c.unread}
                            <span className="sr-only"> pesan belum dibaca</span>
                        </span>
                    )}
                </span>
            </span>
        </button>
    );
}

function NextUpCard({ next, onTake }: { next: NextUp; onTake: () => void }) {
    const min = minutesSince(next.sejak);
    const tone = TONE[min >= WAIT_ALERT_MINUTES ? 'red' : 'orange'];
    return (
        <div className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ring-inset', tone.soft, tone.ring)}>
            <span className="min-w-0 flex-1">
                <span className={cn('block text-xs font-medium', tone.text)}>Paling lama menunggu</span>
                <span className="block truncate text-sm font-semibold text-gray-900">
                    {next.nama} · <span className={cn('tabular-nums', tone.text)}>{formatMinutes(min)}</span>
                </span>
                {next.alasan && <span className="block truncate text-xs text-gray-600">{next.alasan}</span>}
            </span>
            <button
                type="button"
                onClick={onTake}
                className={cn('h-8 shrink-0 rounded-md px-3 text-[13px] font-semibold text-white', tone.solid)}
                title={next.petugas ? `Sedang ditangani ${next.petugas}` : 'Ambil dan buka percakapan ini'}
            >
                {next.petugas ? 'Buka' : 'Tangani'}
            </button>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Panel detail                                                        */
/* ------------------------------------------------------------------ */

function DetailPanel({
    active,
    aiEnabled,
    canAct,
    closed,
    dataState,
    onSendData,
    account,
}: {
    active: Active;
    aiEnabled: boolean;
    canAct: boolean;
    closed: boolean;
    dataState: DataState;
    onSendData: () => void;
    account: ReactNode;
}) {
    return (
        <div className="divide-y divide-gray-100">
            <DetailSection tone="sky" icon={UserRound} title="Warga">
                <p className="font-medium text-gray-900">{active.nama}</p>
                <p className="text-gray-600">
                    {active.tipe === 'warga'
                        ? `Warga terdaftar${active.username ? ` · ${active.username}` : ''}`
                        : active.kanal === 'whatsapp'
                          ? 'Warga lewat WhatsApp'
                          : 'Tamu · nama diisi sendiri'}
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-gray-700">
                    <Phone className="h-3.5 w-3.5 text-gray-500" aria-hidden="true" />
                    {active.whatsapp ? (
                        <span className="font-mono">{active.whatsapp.nomor} · WhatsApp</span>
                    ) : (
                        (active.kontak ?? <span className="text-gray-500">Kontak tidak ada</span>)
                    )}
                </p>
                {active.referensi && <p className="mt-1 font-mono text-xs text-gray-600">{active.referensi}</p>}
                {active.kode && <p className="mt-1 font-mono text-xs text-gray-600">Kode {active.kode}</p>}
            </DetailSection>

            {active.whatsapp && (
                <DetailSection tone="green" icon={MessageCircle} title="WhatsApp">
                    <ConversationWhatsAppPanel
                        key={active.id}
                        conversationId={active.id}
                        kode={active.kode ?? null}
                        data={active.whatsapp}
                        canHandle={canAct}
                    />
                </DetailSection>
            )}

            {(aiEnabled || active.ringkasan) && (
                <DetailSection tone="violet" icon={Bot} title="Ringkasan asisten">
                    <p className="text-gray-800">{active.ringkasan ?? 'Belum ada. Ringkasan dibuat saat asisten meneruskan percakapan.'}</p>
                    {active.alasan && (
                        <p className="mt-2 text-gray-600">
                            Alasan diteruskan: <span className="font-medium text-gray-900">{active.alasan}</span>
                            {active.diteruskan_at ? ` · ${formatDateTime(active.diteruskan_at)}` : ''}
                        </p>
                    )}
                </DetailSection>
            )}

            {active.kanal !== 'whatsapp' && (
                <DetailSection tone="orange" icon={ClipboardCheck} title="Data pelapor">
                    {dataState === 'benar' ? (
                        <StatusLine tone="green" icon={CheckCircle2}>
                            Diisi warga{active.data_diverifikasi_at ? ` · ${formatDateTime(active.data_diverifikasi_at)}` : ''}
                        </StatusLine>
                    ) : dataState === 'menunggu' ? (
                        <StatusLine tone="orange" icon={Clock}>
                            Formulir dikirim, menunggu warga mengisi
                        </StatusLine>
                    ) : (
                        <StatusLine tone="gray" icon={ClipboardCheck}>
                            {active.pelapor?.data_pelapor
                                ? 'Data dari sesi sebelumnya, belum diperbarui'
                                : active.pelapor?.pendaftaran?.status === 'kedaluwarsa'
                                  ? 'Formulir sebelumnya kedaluwarsa'
                                  : 'Belum diminta'}
                        </StatusLine>
                    )}
                    {active.pelapor?.data_pelapor && (
                        <div className="mt-2">
                            <ReporterDataList data={active.pelapor.data_pelapor} />
                        </div>
                    )}
                    {canAct && !closed && dataState !== 'benar' && (
                        <button type="button" onClick={onSendData} className="text-primary mt-2 text-sm font-semibold hover:underline">
                            {dataState === 'none' ? 'Kirim formulir data pelapor' : 'Kirim ulang formulir'}
                        </button>
                    )}
                </DetailSection>
            )}

            <DetailSection tone="amber" icon={Ticket} title="Tiket & rujukan">
                {active.riwayat_tiket && active.riwayat_tiket.length > 0 ? (
                    <ul className="space-y-1.5">
                        {active.riwayat_tiket.map((t) => (
                            <li key={t.nomor}>
                                <Link href={t.url} className="text-primary font-mono text-[13px] font-semibold hover:underline">
                                    {t.nomor}
                                </Link>
                                <span className="block truncate text-gray-600" title={t.judul}>
                                    {t.judul} · {t.status}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-gray-500">{active.tipe === 'tamu' ? 'Tamu belum dapat dikenali.' : 'Belum ada tiket.'}</p>
                )}
                {active.rujukan && active.rujukan.length > 0 && (
                    <ul className="mt-2 space-y-1">
                        {active.rujukan.map((r) => (
                            <li key={r.kode}>
                                <Link href={r.url} className="text-primary font-medium hover:underline">
                                    Rujukan {r.portal}
                                </Link>{' '}
                                <span className="text-gray-500">· {r.status}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </DetailSection>

            {account && active.kanal !== 'whatsapp' && (active.tipe === 'tamu' || active.akun) && (
                <section className="text-sm">
                    <h3 className="flex items-center gap-2 px-4 pt-3.5 text-[13px] font-semibold text-gray-900">
                        <span className={cn('flex h-6 w-6 items-center justify-center rounded-md', TONE.green.icon)}>
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        Akun warga
                    </h3>
                    <div className="[&>*]:border-t-0">{account}</div>
                </section>
            )}
        </div>
    );
}

function DetailSection({ tone, icon: Icon, title, children }: { tone: Tone; icon: LucideIcon; title: string; children: ReactNode }) {
    return (
        <section className="px-4 py-3.5 text-sm">
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-gray-900">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-md', TONE[tone].icon)}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                {title}
            </h3>
            {children}
        </section>
    );
}

function StatusLine({ tone, icon: Icon, children }: { tone: Tone; icon: LucideIcon; children: ReactNode }) {
    return (
        <p className={cn('flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] font-medium', TONE[tone].soft, TONE[tone].text)}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{children}</span>
        </p>
    );
}

function EmptyState({
    counts,
    tabs,
    onPick,
}: {
    counts?: Record<Tab, number>;
    tabs: { value: Tab; label: string; icon: LucideIcon; hint: string; tone: Tone }[];
    onPick: (t: Tab) => void;
}) {
    return (
        <div data-tour="pesan.pilih" className="flex flex-1 flex-col justify-center gap-5 p-6">
            <p className="flex items-center justify-center gap-2 text-center text-sm text-gray-600">
                <MessageCircleQuestion className="h-5 w-5 text-gray-400" aria-hidden="true" />
                Pilih percakapan di daftar untuk membaca dan membalas. Tekan J atau K untuk berpindah.
            </p>
            {counts && (
                <div className="mx-auto grid w-full max-w-3xl gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {tabs.map((t) => {
                        const tone = TONE[t.tone];
                        return (
                            <button
                                key={t.value}
                                type="button"
                                onClick={() => onPick(t.value)}
                                className="hover:border-primary flex items-start gap-3 rounded-xl border border-gray-200 p-4 text-left transition-colors"
                            >
                                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', tone.icon)}>
                                    <t.icon className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0">
                                    <span className="flex items-baseline gap-2">
                                        <span className="font-semibold text-gray-900">{t.label}</span>
                                        <span className={cn('text-lg font-bold tabular-nums', tone.text)}>{counts[t.value] ?? 0}</span>
                                    </span>
                                    <span className="mt-0.5 block text-[13px] text-gray-600">{t.hint}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/** Siapa yang menangani, untuk kepala percakapan. */
function handlerLabel(active: Active, closed: boolean): string {
    if (closed) return active.petugas ? `Selesai · ditangani ${active.petugas}` : 'Selesai';
    if (active.milik_saya) return 'Ditangani Anda';
    if (active.petugas) return `Ditangani ${active.petugas}${active.petugas_istirahat ? ' (istirahat)' : ''}`;
    return active.mode === 'ai' ? 'Dijawab asisten' : 'Belum ada petugas';
}

function handlerTone(active: Active, closed: boolean): string {
    if (closed) return 'text-emerald-700';
    if (active.milik_saya) return 'text-sky-800';
    if (active.petugas) return active.petugas_istirahat ? 'text-orange-700' : 'text-gray-700';
    return active.mode === 'ai' ? 'text-violet-700' : 'text-orange-700';
}

function WaitingTag({ waiting }: { waiting: WaitingCitizen }) {
    return <Tag tone="gray">Menunggu warga · {formatMinutes(minutesSince(waiting.sejak))}</Tag>;
}

function Kpi({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="truncate text-gray-500">{label}</dt>
            <dd className="text-sm font-semibold text-gray-900 tabular-nums">{value}</dd>
        </div>
    );
}

/** Kerangka daftar percakapan saat tab dimuat. */
function ListSkeleton() {
    return (
        <>
            <li className="sr-only">Memuat percakapan…</li>
            {[0, 1, 2, 3, 4, 5].map((i) => (
                <li key={i} className="flex gap-3 px-3.5 py-3" aria-hidden="true">
                    <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                    <span className="flex-1 space-y-2 pt-0.5">
                        <span className="flex justify-between gap-4">
                            <Skeleton className="h-3.5 w-2/5" />
                            <Skeleton className="h-3 w-10" />
                        </span>
                        <Skeleton className="h-3 w-11/12" />
                        <Skeleton className="h-5 w-24 rounded-md" />
                    </span>
                </li>
            ))}
        </>
    );
}

/** Kerangka utas saat percakapan lain sedang dimuat. */
function ThreadSkeleton() {
    return (
        <>
            <p className="sr-only" role="status">
                Memuat percakapan…
            </p>
            <div className="flex shrink-0 items-center gap-3 border-b border-gray-200 px-4 py-3" aria-hidden="true">
                <Skeleton className="h-9 w-9 rounded-full" />
                <span className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-64" />
                </span>
                <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
            <div className="shrink-0 space-y-2.5 border-b border-gray-200 px-4 py-4" aria-hidden="true">
                <div className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-lg" />
                    <span className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-56" />
                        <Skeleton className="h-3 w-4/5" />
                    </span>
                    <Skeleton className="h-10 w-36 rounded-lg" />
                </div>
                <Skeleton className="h-4 w-72" />
            </div>
            <div className="min-h-[360px] flex-1 space-y-6 px-4 py-5 md:px-6 lg:min-h-0" aria-hidden="true">
                {['w-3/5', 'w-2/5', 'w-4/6', 'w-1/3'].map((w, i) => (
                    <div key={i} className="flex gap-3">
                        <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                        <span className="flex-1 space-y-2">
                            <Skeleton className="h-3 w-28" />
                            <Skeleton className={cn('h-14 rounded-2xl', w)} />
                        </span>
                    </div>
                ))}
            </div>
            <div className="shrink-0 border-t border-gray-200 px-4 py-3" aria-hidden="true">
                <Skeleton className="h-[72px] rounded-lg" />
            </div>
        </>
    );
}

function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
    const t = TONE[tone];
    return <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', t.soft, t.text, t.ring)}>{children}</span>;
}

function minutesSince(value: string | null | undefined): number {
    if (!value) return 0;
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 60000));
}

function firstName(nama: string): string {
    return nama === 'Tamu' ? '' : (nama.trim().split(/\s+/)[0] ?? '');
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
