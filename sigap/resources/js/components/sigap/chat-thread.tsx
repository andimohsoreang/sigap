import { GambarPratinjau } from '@/components/sigap/gambar-pratinjau';
import { cn } from '@/lib/utils';
import { Link, useForm } from '@inertiajs/react';
import {
    ArrowRightLeft,
    BellRing,
    BookOpen,
    Check,
    CheckCheck,
    CheckCircle2,
    ClipboardCheck,
    Clock,
    ExternalLink,
    FileText,
    Hourglass,
    Info,
    KeyRound,
    Sparkles,
    Star,
    Ticket,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

export interface ThreadMessage {
    id: number;
    body: string;
    sender_type: string;
    penulis: string;
    pada: string | null;
    dibaca?: boolean;
    jenis?: string | null;
    /** Pesan hasil impor chat WhatsApp. */
    wa?: boolean;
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
    /** Kartu "Isi data pelapor" yang dikirim petugas (statusnya saja). */
    formulir?: { status: 'menunggu' | 'diisi' | 'diganti' | 'dibatalkan' | 'kedaluwarsa'; berlaku_sampai: string | null } | null;
    /** Kartu rujukan: data yang diminta portal dan jawaban warga. */
    isian?: { jenis: string | null; status: string; jawaban: { label: string; nilai: string }[] } | null;
    portal?: string | null;
    /** Kartu kepuasan chat: jawaban warga, null = belum dijawab. */
    kepuasan?: { nilai: number | null; label: string | null } | null;
}

/** Pesan petugas yang belum dibalas warga; null = tidak sedang menunggu. */
export interface WaitingCitizen {
    sejak: string;
    /** Sudah melewati batas menit di Pengaturan. */
    lewat: boolean;
    diingatkan: string | null;
    batas_menit: number;
    /** Terisi = data sudah lengkap, tinggal ditunggu melapor di portal ini. */
    portal?: string | null;
}

/**
 * Warga belum membalas: berapa lama, ingatkan, atau tutup dengan catatan.
 * Dipakai Pesan Masuk dan panel chat di detail tiket.
 */
export function WaitingCitizenBar({
    conversationId,
    waiting,
    nudgeText,
    canClose,
    ticket,
}: {
    conversationId: number;
    waiting: WaitingCitizen;
    nudgeText: string;
    canClose: boolean;
    /** Nomor tiket berjalan yang ikut selesai bila ditutup. */
    ticket?: string | null;
}) {
    const [mode, setMode] = useState<'ingatkan' | 'tutup' | null>(null);
    const nudge = useForm({ pesan: nudgeText });
    const close = useForm({ catatan: '' });
    const minutes = useMinutesSince(waiting.sejak);
    const overdue = waiting.lewat || minutes >= waiting.batas_menit;

    const sendNudge = (e: FormEvent) => {
        e.preventDefault();
        nudge.post(`/admin/chat/${conversationId}/ingatkan`, { preserveScroll: true, onSuccess: () => setMode(null) });
    };
    const sendClose = (e: FormEvent) => {
        e.preventDefault();
        close.post(`/admin/chat/${conversationId}/tutup-tanpa-balasan`, {
            preserveScroll: true,
            onSuccess: () => {
                setMode(null);
                close.reset();
            },
        });
    };
    const fieldClass =
        'focus:border-primary w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm text-gray-900 outline-none';

    return (
        <div
            data-tour="pesan.tunggu-warga"
            className={cn('rounded-lg border px-3 py-2.5 text-sm', overdue ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-gray-50')}
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className={cn('flex min-w-[12rem] flex-1 items-center gap-2', overdue ? 'font-medium text-amber-950' : 'text-gray-700')}>
                    <Hourglass className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                        {waiting.portal ? `Menunggu warga melapor di ${waiting.portal}` : 'Menunggu balasan warga'} · {formatMinutes(minutes)}
                        {waiting.diingatkan && <span className="font-normal"> · diingatkan {formatTime(waiting.diingatkan)}</span>}
                    </span>
                </p>
                <span className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        data-tour="pesan.ingatkan"
                        aria-expanded={mode === 'ingatkan'}
                        onClick={() => setMode((m) => (m === 'ingatkan' ? null : 'ingatkan'))}
                        className="hover:border-primary hover:text-primary flex min-h-9 items-center gap-1.5 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-[13px] font-medium text-gray-800"
                    >
                        <BellRing className="h-4 w-4" aria-hidden="true" /> Ingatkan warga
                    </button>
                    {canClose && (
                        <button
                            type="button"
                            data-tour="pesan.tutup-tanpa-balasan"
                            aria-expanded={mode === 'tutup'}
                            onClick={() => setMode((m) => (m === 'tutup' ? null : 'tutup'))}
                            className="min-h-9 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-[13px] font-medium text-gray-800 hover:border-rose-400 hover:text-rose-700"
                        >
                            Tutup, warga tidak membalas
                        </button>
                    )}
                </span>
            </div>

            {mode === 'ingatkan' && (
                <form onSubmit={sendNudge} className="mt-3 space-y-2">
                    <label htmlFor="pesan-pengingat" className="block text-xs font-semibold text-gray-700">
                        Pesan pengingat ke chat warga
                    </label>
                    <textarea
                        id="pesan-pengingat"
                        rows={3}
                        maxLength={500}
                        value={nudge.data.pesan}
                        onChange={(e) => nudge.setData('pesan', e.target.value)}
                        className={fieldClass}
                    />
                    <FormButtons
                        onCancel={() => setMode(null)}
                        busy={nudge.processing}
                        disabled={nudge.data.pesan.trim() === ''}
                        label="Kirim pengingat"
                    />
                </form>
            )}
            {mode === 'tutup' && (
                <form onSubmit={sendClose} className="mt-3 space-y-2">
                    <label htmlFor="catatan-tutup" className="block text-xs font-semibold text-gray-700">
                        Catatan penutupan (wajib, ikut terlihat oleh warga)
                    </label>
                    <textarea
                        id="catatan-tutup"
                        rows={3}
                        maxLength={1000}
                        value={close.data.catatan}
                        onChange={(e) => close.setData('catatan', e.target.value)}
                        placeholder="Mis. sudah diingatkan 2 kali sejak kemarin, data lokasi belum dikirim."
                        className={fieldClass}
                    />
                    {close.errors.catatan && <p className="text-xs font-semibold text-rose-600">{close.errors.catatan}</p>}
                    <p className="text-xs text-gray-600">
                        {ticket ? `Tiket ${ticket} ikut selesai dengan catatan ini.` : 'Percakapan selesai dengan catatan ini.'} Warga tetap bisa
                        menulis lagi kapan saja.
                    </p>
                    <FormButtons
                        onCancel={() => setMode(null)}
                        busy={close.processing}
                        disabled={close.data.catatan.trim().length < 5}
                        label="Tutup percakapan"
                    />
                </form>
            )}
        </div>
    );
}

function FormButtons({ onCancel, busy, disabled, label }: { onCancel: () => void; busy: boolean; disabled: boolean; label: string }) {
    return (
        <div className="flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                Batal
            </button>
            <button
                type="submit"
                disabled={busy || disabled}
                className="bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
                {label}
            </button>
        </div>
    );
}

/** Menit berjalan sejak waktu itu; angka bergerak sendiri. */
function useMinutesSince(value: string): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        setNow(Date.now());
        const t = window.setInterval(() => setNow(Date.now()), 20_000);
        return () => window.clearInterval(t);
    }, [value]);
    return Math.max(0, Math.floor((now - new Date(value).getTime()) / 60_000));
}

export function formatMinutes(minutes: number): string {
    if (minutes < 1) return 'kurang dari 1 menit';
    if (minutes < 60) return `${minutes} menit`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} jam`;
    return `${Math.floor(minutes / 1440)} hari`;
}

/* ------------------------------------------------------------------ */
/* Utas percakapan (Pesan Masuk dan detail tiket)                      */
/* ------------------------------------------------------------------ */

/** Pesan beruntun dari pengirim yang sama dalam rentang ini digabung jadi satu kelompok. */
const GROUP_GAP_MS = 10 * 60_000;

type ThreadEntry =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'event'; key: string; message: ThreadMessage }
    | { kind: 'group'; key: string; side: 'in' | 'out'; sender: 'warga' | 'ai' | 'admin'; name: string; wa: boolean; messages: ThreadMessage[] };

function senderOf(m: ThreadMessage): 'warga' | 'ai' | 'admin' {
    return m.sender_type === 'admin' ? 'admin' : m.sender_type === 'ai' ? 'ai' : 'warga';
}

function dayKey(value: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(value: string): string {
    const d = new Date(value);
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const sameDay = (x: Date, y: Date) => x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
    const long = d.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        ...(d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
    });
    if (sameDay(d, today)) return `Hari ini · ${long}`;
    if (sameDay(d, yesterday)) return `Kemarin · ${long}`;
    return long;
}

/** Susun pesan menjadi pemisah hari, kejadian sistem, dan kelompok gelembung per pengirim. */
export function buildThread(messages: ThreadMessage[], participant: string): ThreadEntry[] {
    const out: ThreadEntry[] = [];
    let lastDay = '';
    for (const m of messages) {
        const day = dayKey(m.pada);
        if (day && day !== lastDay) {
            out.push({ kind: 'day', key: `d-${day}`, label: dayLabel(m.pada!) });
            lastDay = day;
        }
        if (m.sender_type === 'system') {
            out.push({ kind: 'event', key: `e-${m.id}`, message: m });
            continue;
        }
        const sender = senderOf(m);
        const name = sender === 'warga' ? participant : m.penulis;
        const prev = out[out.length - 1];
        const prevLast = prev?.kind === 'group' ? prev.messages[prev.messages.length - 1] : null;
        const close =
            prevLast?.pada && m.pada
                ? Math.abs(new Date(m.pada).getTime() - new Date(prevLast.pada).getTime()) <= GROUP_GAP_MS
                : !prevLast?.pada && !m.pada;
        if (prev?.kind === 'group' && prev.sender === sender && prev.name === name && close) {
            prev.messages.push(m);
            prev.wa = prev.wa || Boolean(m.wa);
            continue;
        }
        out.push({ kind: 'group', key: `g-${m.id}`, side: sender === 'admin' ? 'out' : 'in', sender, name, wa: Boolean(m.wa), messages: [m] });
    }
    return out;
}

/**
 * Utas percakapan untuk petugas: pemisah hari, kejadian sistem sebagai baris
 * kejadian, dan gelembung yang dikelompokkan per pengirim (warga & asisten di
 * kiri, petugas di kanan).
 */
export function ThreadList({
    messages,
    participant,
    initial,
    typing = false,
    ticketHref = (nomor) => `/admin/tiket/${nomor}`,
    className,
}: {
    messages: ThreadMessage[];
    participant: string;
    initial: string;
    typing?: boolean;
    /** Tautan nomor tiket di kartu "tiket diterbitkan". */
    ticketHref?: (nomor: string) => string;
    className?: string;
}) {
    const entries = buildThread(messages, participant);
    return (
        <ol className={cn('space-y-4', className)}>
            {entries.map((e) =>
                e.kind === 'day' ? (
                    <li key={e.key} className="flex items-center gap-3 py-1 text-xs font-semibold text-gray-500" aria-label={e.label}>
                        <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
                        <span aria-hidden="true">{e.label}</span>
                        <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
                    </li>
                ) : e.kind === 'event' ? (
                    <EventItem key={e.key} message={e.message} ticketHref={ticketHref} />
                ) : (
                    <GroupItem key={e.key} group={e} initial={initial} />
                ),
            )}
            {typing && <TypingItem participant={participant} initial={initial} />}
        </ol>
    );
}

const EVENT_ICON: Record<string, LucideIcon> = {
    tiket_terbit: Ticket,
    status_tiket: Ticket,
    diteruskan: ArrowRightLeft,
    menunggu_petugas: Clock,
    ditutup: CheckCircle2,
    diakhiri: CheckCircle2,
    data_pelapor_diisi: ClipboardCheck,
    kontak_tersimpan: ClipboardCheck,
    pengingat: BellRing,
    nilai_layanan: Star,
    survei: Star,
    rujukan: ExternalLink,
    aktivasi: KeyRound,
};

const TICKET_NO = /TKT-\d{6}-[A-Z0-9]+/;

/** Kejadian sistem: satu baris berikon; tiket yang terbit tampil sebagai kartu kecil. */
function EventItem({ message: m, ticketHref }: { message: ThreadMessage; ticketHref: (nomor: string) => string }) {
    const Icon = (m.jenis && EVENT_ICON[m.jenis]) || Info;
    const ok = m.jenis === 'data_pelapor_diisi' || m.jenis === 'ditutup' || m.jenis === 'diakhiri' || m.jenis === 'kontak_tersimpan';
    const nomor = m.jenis === 'tiket_terbit' ? m.body.match(TICKET_NO)?.[0] : undefined;
    const extra = (
        <>
            {m.isian && (m.isian.status === 'menunggu' || m.isian.status === 'terisi') && (
                <span className="mt-0.5 block font-semibold text-gray-800">
                    {m.isian.status === 'terisi' ? `Warga sudah melengkapi ${m.isian.jawaban.length} data.` : 'Menunggu warga melengkapi data.'}
                </span>
            )}
            {m.kepuasan && (
                <span className="mt-0.5 block font-semibold text-gray-800">
                    {m.kepuasan.label ? `Warga menjawab: ${m.kepuasan.label} (${m.kepuasan.nilai}/4)` : 'Belum dijawab warga.'}
                </span>
            )}
        </>
    );

    if (nomor) {
        return (
            <li className="flex max-w-xl items-center gap-3 rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] px-3 py-2.5">
                <span className="bg-brand-soft text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-[13px] leading-snug whitespace-pre-line text-gray-700">
                    {m.body}
                    <span className="mt-0.5 block text-xs text-gray-500">{formatClock(m.pada)}</span>
                </span>
                <Link
                    href={ticketHref(nomor)}
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 px-2.5 text-[13px] font-semibold text-gray-800 hover:bg-gray-50"
                >
                    Buka tiket <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
            </li>
        );
    }

    return (
        <li className="flex items-start gap-2.5 text-[13px] text-gray-600">
            <span
                className={cn(
                    'mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                    ok ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600',
                )}
            >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 pt-0.5 leading-snug whitespace-pre-line">
                {m.body}
                {extra}
            </span>
            <span className="shrink-0 pt-0.5 text-xs text-gray-500 tabular-nums" title={formatTime(m.pada)}>
                {formatClock(m.pada)}
            </span>
        </li>
    );
}

function GroupItem({ group: g, initial }: { group: Extract<ThreadEntry, { kind: 'group' }>; initial: string }) {
    const out = g.side === 'out';
    const ai = g.sender === 'ai';
    return (
        <li className={cn('flex items-end gap-2.5', out && 'flex-row-reverse')}>
            {ai ? (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800" aria-hidden="true">
                    <Sparkles className="h-3.5 w-3.5" />
                </span>
            ) : (
                <span
                    className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                        out ? 'bg-primary text-white' : 'bg-brand-soft text-primary',
                    )}
                    aria-hidden="true"
                >
                    {out ? (g.name.charAt(0) || 'P').toUpperCase() : initial}
                </span>
            )}
            <div className={cn('flex max-w-[min(36rem,82%)] min-w-0 flex-col gap-1', out ? 'items-end' : 'items-start')}>
                <p className={cn('flex items-baseline gap-1.5 px-1 text-xs text-gray-500', out && 'flex-row-reverse')}>
                    <span className="font-semibold text-gray-700">{ai ? 'TARA' : g.name}</span>
                    {ai && <span>Asisten</span>}
                    {out && <span>Petugas</span>}
                    {g.wa && <span className="font-medium text-[#1f8f4e]">via WhatsApp</span>}
                </p>
                {g.messages.map((m, i) => (
                    <Bubble key={m.id} message={m} side={g.side} ai={ai} last={i === g.messages.length - 1} />
                ))}
            </div>
        </li>
    );
}

function Bubble({ message: m, side, ai, last }: { message: ThreadMessage; side: 'in' | 'out'; ai: boolean; last: boolean }) {
    const out = side === 'out';
    const hideBody = Boolean(m.lampiran && m.body.startsWith('📎'));
    return (
        <div className={cn('flex max-w-full flex-col', out ? 'items-end' : 'items-start')}>
            <div
                className={cn(
                    'max-w-full rounded-2xl px-3.5 pt-2 pb-1.5 text-[14.5px] leading-relaxed break-words',
                    out
                        ? 'bg-primary text-white'
                        : ai
                          ? 'border border-amber-200/70 bg-amber-50/70 text-gray-900'
                          : 'bg-[var(--acd-muted,#f1f4f8)] text-gray-900',
                    last && (out ? 'rounded-br-md' : 'rounded-bl-md'),
                )}
            >
                {m.formulir ? (
                    <span className="block">
                        {m.body}
                        <span className="mt-1.5 block text-xs font-semibold opacity-80">
                            Formulir data pelapor ·{' '}
                            {m.formulir.status === 'diisi'
                                ? 'sudah diisi warga'
                                : m.formulir.status === 'menunggu'
                                  ? 'menunggu warga mengisi'
                                  : 'tidak berlaku lagi'}
                        </span>
                    </span>
                ) : (
                    !hideBody && <span className="whitespace-pre-wrap">{m.body}</span>
                )}
                {m.lampiran &&
                    (m.lampiran.gambar ? (
                        <GambarPratinjau
                            src={m.lampiran.url}
                            nama={m.lampiran.nama}
                            className={cn('rounded-lg', !hideBody && 'mt-2')}
                            imgClassName="max-h-64 max-w-xs object-cover"
                        />
                    ) : (
                        <a
                            href={m.lampiran.url}
                            className={cn(
                                'flex w-fit items-center gap-2.5 rounded-lg border border-gray-200 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm text-gray-800 hover:bg-gray-50',
                                !hideBody && 'mt-2',
                            )}
                        >
                            <FileText className="h-5 w-5 text-gray-600" aria-hidden="true" />
                            <span>
                                <span className="block font-medium">{m.lampiran.nama}</span>
                                <span className="block text-xs text-gray-500">{Math.max(1, Math.round(m.lampiran.ukuran / 1024))} KB · unduh</span>
                            </span>
                        </a>
                    ))}
                {m.beda_sumber && (
                    <span className="mt-2 block rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                        Sumber resmi berbeda: semua versi ditampilkan ke warga. Pastikan ketentuan yang berlaku.
                    </span>
                )}
                {m.kebijakan && (
                    <span className="mt-2 block rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-900">
                        Pertanyaan kebijakan: warga diarahkan ke PPID untuk pernyataan resmi atau data kinerja.
                    </span>
                )}
                {(m.sumber?.length ?? 0) > 0 && (
                    <span className="mt-2.5 flex flex-col gap-1 border-t border-black/10 pt-2 text-xs text-gray-600">
                        {m.sumber!.map((s, i) => (
                            <span key={`${s.jenis ?? 'artikel'}-${s.id ?? s.kutipan_id ?? i}`} className="flex flex-col gap-0.5">
                                <span className="flex items-center gap-1.5">
                                    <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />[{s.no ?? i + 1}]{' '}
                                    {s.url ? (
                                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                            {s.jenis === 'kutipan' ? s.judul : (s.label ?? s.judul)}
                                        </a>
                                    ) : s.jenis === 'kutipan' ? (
                                        s.judul
                                    ) : (
                                        (s.label ?? s.judul)
                                    )}
                                    <span className="rounded bg-black/5 px-1.5 text-[10px] font-semibold text-gray-600">
                                        {s.jenis === 'kutipan' ? 'kutipan langsung' : 'artikel'}
                                    </span>
                                </span>
                                {s.jenis === 'kutipan' && s.label && <span className="pl-5 text-[11px] text-gray-500">{s.label}</span>}
                            </span>
                        ))}
                    </span>
                )}
                <span
                    className={cn(
                        'mt-0.5 flex items-center justify-end gap-1 text-[11px] tabular-nums',
                        out ? 'text-white/70' : ai ? 'text-amber-800/70' : 'text-gray-500',
                    )}
                    title={formatTime(m.pada)}
                >
                    {formatClock(m.pada)}
                    {out &&
                        (m.dibaca ? (
                            <>
                                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="sr-only">, dibaca warga</span>
                            </>
                        ) : (
                            <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="sr-only">, terkirim</span>
                            </>
                        ))}
                </span>
            </div>
            {ai && m.nilai ? <p className="mt-1 px-1 text-xs text-gray-500">Warga menilai: {m.nilai > 0 ? 'membantu' : 'tidak membantu'}</p> : null}
        </div>
    );
}

/** Satu pesan tunggal (tanpa pengelompokan). Dipertahankan untuk pemakai lama. */
export function MessageItem({ message: m, participant, initial }: { message: ThreadMessage; participant: string; initial: string }) {
    return <ThreadList messages={[m]} participant={participant} initial={initial} />;
}

/** Warga sedang mengetik (dari siaran `.chat.typing`). */
export function TypingItem({ participant, initial }: { participant: string; initial: string }) {
    return (
        <li className="flex items-end gap-2.5" role="status">
            <span
                className="bg-brand-soft text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                aria-hidden="true"
            >
                {initial}
            </span>
            <div className="flex flex-col items-start gap-1">
                <p className="px-1 text-xs text-gray-500">
                    <span className="font-semibold text-gray-700">{participant}</span> sedang mengetik
                </p>
                <span className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-[var(--acd-muted,#f1f4f8)] px-4 py-3" aria-hidden="true">
                    <span className="cc-typing-dot" />
                    <span className="cc-typing-dot" />
                    <span className="cc-typing-dot" />
                </span>
            </div>
        </li>
    );
}

export function Avatar({ label, tone }: { label: string; tone: 'person' | 'staff' | 'ai' }) {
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

/** Jam saja (22.51), untuk di dalam gelembung. */
export function formatClock(value: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function formatTime(value: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
