import { cn } from '@/lib/utils';
import { useForm } from '@inertiajs/react';
import { BellRing, BookOpen, Bot, FileText, Hourglass } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

export interface ThreadMessage {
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
                <p className={cn('flex min-w-0 flex-1 items-center gap-2', overdue ? 'font-medium text-amber-950' : 'text-gray-700')}>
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

/** Satu pesan di utas petugas (Pesan Masuk dan detail tiket). */
export function MessageItem({ message: m, participant, initial }: { message: ThreadMessage; participant: string; initial: string }) {
    if (m.sender_type === 'system') {
        return (
            <li className="flex justify-center">
                <span className="max-w-full rounded-lg bg-amber-50 px-3 py-1.5 text-center text-xs whitespace-pre-line text-amber-900">
                    {m.body}
                    {m.isian && (m.isian.status === 'menunggu' || m.isian.status === 'terisi') && (
                        <span className="mt-0.5 block font-semibold">
                            {m.isian.status === 'terisi'
                                ? `Warga sudah melengkapi ${m.isian.jawaban.length} data.`
                                : 'Menunggu warga melengkapi data.'}
                        </span>
                    )}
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

export function formatTime(value: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
