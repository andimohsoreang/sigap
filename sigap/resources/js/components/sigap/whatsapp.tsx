import { ReporterDataList, type ReporterSummary } from '@/components/sigap/data-pelapor';
import { PanduanEksporWa } from '@/components/sigap/panduan-ekspor-wa';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateTime } from '@/lib/admin-format';
import { cn } from '@/lib/utils';
import { WHATSAPP_MANUAL_AKTIF, WHATSAPP_NONAKTIF_TEKS } from '@/lib/whatsapp-manual';
import { router, useForm } from '@inertiajs/react';
import { AlertTriangle, Check, Copy, ExternalLink, FileUp, Link2, LoaderCircle, MessageCircle, Paperclip, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

/** Tombol "langkah berikutnya" di Pesan Masuk memicu pendaftaran lewat event ini. */
export const WA_DAFTAR_EVENT = 'cc:wa-daftar';

/** Token XSRF dari cookie Laravel. */
function xsrf(): string {
    const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[2]) : '';
}

export interface ImportInfo {
    pada: string | null;
    oleh: string | null;
    ditambahkan: number;
    dilewati: number;
    warga?: string | null;
    dibetulkan_at?: string | null;
}

/** Data kanal WhatsApp percakapan di Pesan Masuk. */
export interface ConversationWhatsApp {
    nomor: string;
    nomor_tersamar: string;
    buka_chat: string;
    nomor_cc: string | null;
    impor_terakhir: ImportInfo | null;
    /** Nama pengirim di impor terakhir (untuk "Tukar warga dan petugas"). */
    impor_pengirim: string[];
    impor_bisa_tukar: boolean;
    jumlah_impor: number;
    perlu_impor: boolean;
    terverifikasi_at: string | null;
    pendaftaran: ReporterSummary['pendaftaran'];
    data_pelapor: ReporterSummary['data_pelapor'];
}

/** Kartu WhatsApp di detail tiket. */
export interface TicketWhatsApp {
    kanal: 'whatsapp' | 'web';
    percakapan_id: number | null;
    kode: string | null;
    nama: string;
    nomor: string;
    nomor_tersamar: string;
    nomor_cc: string | null;
    unit: string | null;
    buka_chat: string;
    pesan_serah: string;
    pesan_update: string;
    impor_terakhir: ImportInfo | null;
    perlu_impor: boolean;
    terverifikasi: boolean;
}

export function CopyButton({ text, label = 'Salin pesan', className }: { text: string; label?: string; className?: string }) {
    const [done, setDone] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const area = document.createElement('textarea');
            area.value = text;
            document.body.appendChild(area);
            area.select();
            document.execCommand('copy');
            area.remove();
        }
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
    };
    return (
        <Button type="button" variant="outline" size="sm" onClick={copy} className={className}>
            {done ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            {done ? 'Tersalin' : label}
        </Button>
    );
}

/** Tombol hijau "Buka chat di WhatsApp" (membuka WhatsApp Web/Desktop di tab baru). */
export function OpenWhatsAppButton({
    href,
    children = 'Buka chat di WhatsApp',
    size = 'sm',
}: {
    href: string;
    children?: ReactNode;
    size?: 'sm' | 'default';
}) {
    if (!WHATSAPP_MANUAL_AKTIF) {
        return (
            <Button type="button" size={size} variant="outline" disabled title={WHATSAPP_NONAKTIF_TEKS}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {children}
            </Button>
        );
    }
    return (
        <Button asChild size={size} className="bg-[#1f8f4e] text-white hover:bg-[#187a42]">
            <a href={href} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {children}
                <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </a>
        </Button>
    );
}

function MessageBox({ text }: { text: string }) {
    return (
        <p className="rounded-lg border border-[#cfe9d8] bg-[#f1faf4] px-3 py-2.5 text-[13px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line text-[var(--adm-text)]">
            {text}
        </p>
    );
}

/**
 * Pengaman terakhir bila impor salah memilih warga: tukar peran dua nama di
 * impor terakhir. Dua langkah (tampilkan akibatnya, lalu konfirmasi).
 */
function SwapCitizen({ conversationId, current, other, corrected }: { conversationId: number; current: string; other: string; corrected: boolean }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!other) return null;
    const swap = () => {
        setBusy(true);
        router.post(
            `/admin/chat/${conversationId}/whatsapp/tukar`,
            { warga: other },
            { preserveScroll: true, onFinish: () => setBusy(false), onSuccess: () => setConfirming(false) },
        );
    };

    if (!confirming) {
        return (
            <p className="text-xs text-[var(--adm-text-2)]">
                Warga di impor terakhir: <b className="text-[var(--adm-text)]">{current}</b>
                {corrected ? ' (sudah dibetulkan)' : ''}.{' '}
                <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="font-semibold text-[var(--adm-primary)] underline-offset-2 hover:underline"
                >
                    Keliru? Tukar warga dan petugas
                </button>
            </p>
        );
    }
    return (
        <div
            role="group"
            aria-label="Tukar warga dan petugas"
            className="space-y-2 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-3 text-xs"
        >
            <p className="text-[var(--adm-text)]">
                Pesan dari <b>{other}</b> akan dicatat sebagai <b>warga</b>, dan pesan dari <b>{current}</b> sebagai <b>petugas</b>. Ringkasan asisten
                dibuat ulang. Hanya impor terakhir yang diubah.
            </p>
            <div className="flex gap-2">
                <Button type="button" size="sm" onClick={swap} disabled={busy}>
                    {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Tukar sekarang
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
                    Batal
                </Button>
            </div>
        </div>
    );
}

function lastImportText(info: ImportInfo | null): string {
    if (!info) return 'Chat belum pernah diimpor.';
    return `Impor terakhir ${formatDateTime(info.pada)}${info.oleh ? ` oleh ${info.oleh}` : ''}.`;
}

/**
 * Kartu WhatsApp di detail tiket: siapa warganya, nomor WA yang dipakai,
 * pesan siap salin untuk unit, kabar status, dan impor chat terbaru.
 */
export function TicketWhatsAppCard({ data, canHandle }: { data: TicketWhatsApp; canHandle: boolean }) {
    const [importOpen, setImportOpen] = useState(false);
    const [tab, setTab] = useState<'serah' | 'update'>(data.kanal === 'whatsapp' ? 'serah' : 'update');
    const text = tab === 'serah' ? data.pesan_serah : data.pesan_update;
    const link = `${data.buka_chat}?text=${encodeURIComponent(text)}`;

    return (
        <section data-tour="tiketdetail.whatsapp" className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
            <h2 className="flex items-center gap-2 border-b border-[var(--adm-border)] px-5 py-3.5 text-[15px] font-semibold text-[var(--adm-text)]">
                <MessageCircle className="h-4 w-4 text-[#1f8f4e]" aria-hidden="true" />
                WhatsApp warga
            </h2>
            <div className="space-y-4 p-5">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-[var(--adm-text-2)]">Warga</dt>
                    <dd className="font-semibold text-[var(--adm-text)]">{data.nama}</dd>
                    <dt className="text-[var(--adm-text-2)]">Nomor warga</dt>
                    <dd className="font-mono font-semibold text-[var(--adm-text)]">
                        {data.nomor}
                        {data.terverifikasi && (
                            <span className="ml-2 inline-flex items-center gap-1 align-middle font-sans text-xs font-semibold text-emerald-700">
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> terverifikasi
                            </span>
                        )}
                    </dd>
                    {data.kode && (
                        <>
                            <dt className="text-[var(--adm-text-2)]">Kode rujukan</dt>
                            <dd className="font-mono font-semibold text-[var(--adm-text)]">{data.kode}</dd>
                        </>
                    )}
                    <dt className="text-[var(--adm-text-2)]">Balas dari</dt>
                    <dd className="text-[var(--adm-text)]">
                        {data.nomor_cc ? (
                            <>
                                WhatsApp Contact Center <span className="font-mono">{data.nomor_cc}</span>
                            </>
                        ) : (
                            'Nomor WhatsApp Contact Center belum diatur di Pengaturan'
                        )}
                    </dd>
                </dl>

                {data.kanal === 'whatsapp' && (
                    <div
                        className={cn(
                            'flex items-start gap-2 rounded-lg px-3 py-2 text-xs',
                            data.perlu_impor
                                ? 'bg-[var(--adm-warning-soft)] text-[var(--adm-text)]'
                                : 'bg-[var(--adm-surface-2)] text-[var(--adm-text-2)]',
                        )}
                    >
                        {data.perlu_impor && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />}
                        <span>
                            {data.perlu_impor && <strong className="font-semibold">Perlu impor chat. </strong>}
                            {lastImportText(data.impor_terakhir)}
                            {data.perlu_impor && ' Tiket WhatsApp baru bisa diselesaikan setelah chat terbaru diimpor.'}
                        </span>
                    </div>
                )}

                <div className="space-y-2">
                    <div className="flex gap-1 rounded-lg bg-[var(--adm-surface-2)] p-1 text-[13px] font-semibold" role="tablist">
                        {(
                            [
                                ['serah', 'Pesan pembuka unit'],
                                ['update', 'Kabar status'],
                            ] as const
                        ).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={tab === key}
                                onClick={() => setTab(key)}
                                className={cn(
                                    'flex-1 rounded-md px-2 py-1.5 transition-colors',
                                    tab === key ? 'bg-[var(--acd-surface,#fff)] text-[var(--adm-text)] shadow-sm' : 'text-[var(--adm-text-2)]',
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <MessageBox text={text} />
                    <div className="flex flex-wrap gap-2">
                        <OpenWhatsAppButton href={link}>Buka chat di WhatsApp</OpenWhatsAppButton>
                        <CopyButton text={text} />
                    </div>
                    <p className="text-xs text-[var(--adm-text-2)]">
                        Tombol hijau membuka chat warga di WhatsApp dengan pesan sudah terisi. Periksa lalu tekan kirim dari nomor Contact Center.
                    </p>
                </div>

                {data.kanal === 'whatsapp' && data.percakapan_id && canHandle && (
                    <>
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={() => setImportOpen(true)}
                            disabled={!WHATSAPP_MANUAL_AKTIF}
                            title={WHATSAPP_MANUAL_AKTIF ? undefined : WHATSAPP_NONAKTIF_TEKS}
                            data-tour="tiketdetail.impor-wa"
                        >
                            <Upload className="h-4 w-4" aria-hidden="true" /> Impor chat terbaru
                        </Button>
                        <ImportChatDialog conversationId={data.percakapan_id} open={importOpen} onOpenChange={setImportOpen} />
                    </>
                )}
            </div>
        </section>
    );
}

interface Preview {
    peserta: { nama: string; jumlah: number }[];
    warga_saran: string | null;
    warga_alasan: string | null;
    /** Sistem yakin siapa warganya: tidak ada pilihan untuk petugas. */
    warga_terkunci: boolean;
    /** Nama akun WhatsApp Contact Center di berkas ini (tidak bisa dipilih sebagai warga). */
    akun_cc: string | null;
    lampiran: number;
    lampiran_hilang: number;
    lampiran_lain: number;
    total: number;
    baru: number;
    sudah_ada: number;
    dari: string;
    sampai: string;
    kode: string[];
    kode_cocok: boolean;
    contoh: { pada: string; pengirim: string; isi: string }[];
}

/**
 * Impor berkas "Ekspor chat" WhatsApp: pilih berkas, lihat pratinjau, pilih
 * nama warga di chat, lalu simpan. Pesan yang sudah pernah diimpor dilewati.
 */
export function ImportChatDialog({
    conversationId,
    open,
    onOpenChange,
}: {
    conversationId: number;
    open: boolean;
    onOpenChange: (v: boolean) => void;
}) {
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [warga, setWarga] = useState('');
    const [saving, setSaving] = useState(false);

    const reset = () => {
        setFile(null);
        setPreview(null);
        setError(null);
        setWarga('');
    };

    const pick = async (f: File | null) => {
        reset();
        if (!f) return;
        setFile(f);
        setLoading(true);
        const body = new FormData();
        body.append('berkas', f);
        try {
            const res = await fetch(`/admin/chat/${conversationId}/whatsapp/pratinjau`, {
                method: 'POST',
                body,
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf() },
            });
            const json = await res.json();
            if (!res.ok) {
                setError(json?.errors?.berkas?.[0] ?? json?.message ?? 'Berkas tidak bisa dibaca.');
                return;
            }
            const p = json as Preview;
            setPreview(p);
            // Tebakan server (impor sebelumnya, nomor, atau nama warga). Bila ragu, petugas memilih sendiri.
            setWarga(p.warga_saran ?? '');
        } catch {
            setError('Gagal mengirim berkas. Periksa koneksi lalu coba lagi.');
        } finally {
            setLoading(false);
        }
    };

    // Berkas yang semua pesannya dari akun Contact Center tidak punya warga.
    const onlyStaff = Boolean(preview?.warga_terkunci && !preview.warga_saran);
    const others = preview ? preview.peserta.filter((p) => p.nama !== warga) : [];

    const save = (e: FormEvent) => {
        e.preventDefault();
        if (!file || (!warga && !onlyStaff)) return;
        setSaving(true);
        router.post(
            `/admin/chat/${conversationId}/whatsapp/impor`,
            { berkas: file, warga },
            {
                forceFormData: true,
                preserveScroll: true,
                onError: (errs) => setError(errs.berkas ?? errs.warga ?? 'Impor gagal.'),
                onSuccess: () => {
                    reset();
                    onOpenChange(false);
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                if (!v) reset();
                onOpenChange(v);
            }}
        >
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Impor chat WhatsApp</DialogTitle>
                    <DialogDescription>
                        Ekspor chat warga dari HP, lalu unggah berkas .txt atau .zip-nya di sini. Pilih <strong>Sertakan media</strong> bila warga
                        mengirim foto. Impor boleh diulang; pesan yang sudah ada tidak digandakan.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={save} className="space-y-4">
                    {!preview && <PanduanEksporWa />}
                    <label
                        className={cn(
                            'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors',
                            file ? 'border-[#1f8f4e]/40 bg-[#f1faf4]' : 'border-[var(--adm-border)] hover:bg-[var(--adm-surface-2)]',
                        )}
                    >
                        {loading ? (
                            <LoaderCircle className="h-6 w-6 animate-spin text-[var(--adm-text-2)]" aria-hidden="true" />
                        ) : (
                            <FileUp className="h-6 w-6 text-[var(--adm-text-2)]" aria-hidden="true" />
                        )}
                        <span className="text-sm font-semibold text-[var(--adm-text)]">{file ? file.name : 'Pilih berkas ekspor chat'}</span>
                        <span className="text-xs text-[var(--adm-text-2)]">.txt atau .zip, maksimal 50 MB</span>
                        <input
                            type="file"
                            accept=".txt,.zip,text/plain,application/zip"
                            className="sr-only"
                            onChange={(e) => pick(e.target.files?.[0] ?? null)}
                            data-tour="pesan.impor-berkas"
                        />
                    </label>

                    {error && (
                        <p
                            role="alert"
                            className="flex items-start gap-2 rounded-lg bg-[var(--adm-danger-soft)] px-3 py-2 text-sm text-[var(--adm-danger)]"
                        >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
                        </p>
                    )}

                    {preview && (
                        <>
                            <div className="grid grid-cols-3 gap-2 text-center">
                                {[
                                    ['Pesan di berkas', preview.total],
                                    ['Pesan baru', preview.baru],
                                    ['Sudah ada', preview.sudah_ada],
                                ].map(([label, n]) => (
                                    <div key={label as string} className="rounded-lg bg-[var(--adm-surface-2)] px-2 py-2.5">
                                        <p className="text-xl font-bold text-[var(--adm-text)] tabular-nums">{n}</p>
                                        <p className="text-xs text-[var(--adm-text-2)]">{label}</p>
                                    </div>
                                ))}
                            </div>
                            <p className="text-xs text-[var(--adm-text-2)]">
                                Chat {formatDateTime(preview.dari)} sampai {formatDateTime(preview.sampai)}.
                                {preview.kode_cocok
                                    ? ' Kode rujukan percakapan ini disebut di chat.'
                                    : preview.kode.length > 0
                                      ? ` Chat menyebut kode ${preview.kode.join(', ')}, berbeda dengan percakapan ini. Pastikan berkasnya benar.`
                                      : ''}
                            </p>

                            {(preview.lampiran > 0 || preview.lampiran_hilang > 0 || preview.lampiran_lain > 0) && (
                                <ul className="space-y-1.5 text-xs">
                                    {preview.lampiran > 0 && (
                                        <li className="flex items-start gap-2 text-[#1f6f42]">
                                            <Paperclip className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                            {preview.lampiran} foto/dokumen ikut tersimpan sebagai lampiran.
                                        </li>
                                    )}
                                    {preview.lampiran_hilang > 0 && (
                                        <li className="flex items-start gap-2 rounded-md bg-[var(--adm-warning-soft,#fff7e6)] px-2.5 py-1.5 text-[var(--adm-warning,#9a5b00)]">
                                            <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                            <span>
                                                {preview.lampiran_hilang} lampiran tidak ada di berkas ini. Bila fotonya dibutuhkan, ekspor ulang
                                                dengan
                                                <strong> Sertakan media</strong>; pesan yang sudah diimpor akan dilengkapi fotonya.
                                            </span>
                                        </li>
                                    )}
                                    {preview.lampiran_lain > 0 && (
                                        <li className="flex items-start gap-2 text-[var(--adm-text-2)]">
                                            <Paperclip className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                            {preview.lampiran_lain} video, pesan suara, atau berkas lain tidak disimpan. Hanya foto dan PDF yang
                                            disimpan.
                                        </li>
                                    )}
                                </ul>
                            )}

                            {preview.warga_terkunci ? (
                                <div className="space-y-2" data-tour="pesan.impor-warga">
                                    <p className="text-[13px] font-semibold text-[var(--adm-text)]">Pengirim di berkas ini</p>
                                    <dl className="divide-y divide-[var(--adm-border)] rounded-lg border border-[var(--adm-border)] text-sm">
                                        {preview.warga_saran && (
                                            <div className="flex items-center gap-3 px-3 py-2">
                                                <dt className="w-24 shrink-0 text-xs text-[var(--adm-text-2)]">Warga pelapor</dt>
                                                <dd className="min-w-0 flex-1 truncate font-semibold text-[var(--adm-text)]">
                                                    {preview.warga_saran}
                                                </dd>
                                                <span className="text-xs text-[var(--adm-text-2)] tabular-nums">
                                                    {preview.peserta.find((p) => p.nama === preview.warga_saran)?.jumlah ?? 0} pesan
                                                </span>
                                            </div>
                                        )}
                                        {others.map((p) => (
                                            <div key={p.nama} className="flex items-center gap-3 px-3 py-2">
                                                <dt className="w-24 shrink-0 text-xs text-[var(--adm-text-2)]">Petugas</dt>
                                                <dd className="min-w-0 flex-1 truncate font-semibold text-[#1f6f42]">
                                                    {p.nama}
                                                    <span className="ml-1.5 text-xs font-normal text-[var(--adm-text-2)]">
                                                        akun WhatsApp Contact Center
                                                    </span>
                                                </dd>
                                                <span className="text-xs text-[var(--adm-text-2)] tabular-nums">{p.jumlah} pesan</span>
                                            </div>
                                        ))}
                                    </dl>
                                    <p className="flex items-start gap-1.5 text-xs text-[var(--adm-text-2)]">
                                        <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-[#1f6f42]" aria-hidden="true" />
                                        <span>
                                            Ditentukan sistem. {preview.warga_alasan} Bila ternyata keliru, impor tetap bisa dibetulkan lewat
                                            &quot;Tukar warga dan petugas&quot; di panel WhatsApp.
                                        </span>
                                    </p>
                                </div>
                            ) : (
                                <fieldset className="space-y-2" data-tour="pesan.impor-warga">
                                    <legend className="mb-1 text-[13px] font-semibold text-[var(--adm-text)]">Yang mana warga pelapor?</legend>
                                    <p className="-mt-0.5 text-xs text-[var(--adm-text-2)]">
                                        {preview.warga_saran && warga === preview.warga_saran
                                            ? `Saran sistem: ${preview.warga_alasan ?? ''} Periksa dulu, ganti bila keliru.`
                                            : 'Sistem belum yakin. Pilih nama warga sesuai yang tertulis di berkas ekspor.'}
                                    </p>
                                    {preview.peserta.map((p) => {
                                        const isCc = p.nama === preview.akun_cc;
                                        const isWarga = warga === p.nama;
                                        return (
                                            <label
                                                key={p.nama}
                                                className={cn(
                                                    'flex items-center gap-3 rounded-lg border px-3 py-2 text-sm',
                                                    isCc ? 'cursor-not-allowed bg-[var(--adm-surface-2)]' : 'cursor-pointer',
                                                    isWarga
                                                        ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft,#eef6f9)]'
                                                        : 'border-[var(--adm-border)]',
                                                )}
                                            >
                                                <input
                                                    type="radio"
                                                    name="warga"
                                                    value={p.nama}
                                                    checked={isWarga}
                                                    disabled={isCc}
                                                    onChange={() => setWarga(p.nama)}
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate font-semibold text-[var(--adm-text)]">{p.nama}</span>
                                                    <span
                                                        className={cn(
                                                            'block text-xs',
                                                            isWarga ? 'text-[var(--adm-primary)]' : 'text-[var(--adm-text-2)]',
                                                        )}
                                                    >
                                                        {isCc
                                                            ? 'Akun WhatsApp Contact Center, tidak bisa dipilih'
                                                            : isWarga
                                                              ? 'Warga pelapor'
                                                              : warga
                                                                ? 'Dicatat sebagai petugas'
                                                                : 'Warga atau petugas?'}
                                                    </span>
                                                </span>
                                                <span className="text-xs text-[var(--adm-text-2)] tabular-nums">{p.jumlah} pesan</span>
                                            </label>
                                        );
                                    })}
                                    <p className="text-xs text-[var(--adm-text-2)]">
                                        Ekspor WhatsApp tidak mencatat petugas mana yang mengetik, jadi pesan selain warga dicatat sebagai balasan
                                        petugas Contact Center.
                                    </p>
                                </fieldset>
                            )}

                            <div className="space-y-1.5">
                                <p className="text-[13px] font-semibold text-[var(--adm-text)]">Pesan terakhir di berkas</p>
                                <ul className="space-y-1 rounded-lg border border-[var(--adm-border)] p-2.5 text-[13px]">
                                    {preview.contoh.map((m, i) => (
                                        <li key={i} className="flex gap-2">
                                            <span
                                                className={cn(
                                                    'shrink-0 font-semibold',
                                                    m.pengirim === warga ? 'text-[var(--adm-text)]' : 'text-[#1f8f4e]',
                                                )}
                                            >
                                                {m.pengirim}:
                                            </span>
                                            <span className="min-w-0 text-[var(--adm-text-2)]">{m.isi}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </>
                    )}

                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            disabled={!preview || (!warga && !onlyStaff) || saving || (preview.baru === 0 && preview.lampiran === 0)}
                        >
                            {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                            {!preview || preview.baru > 0
                                ? `Impor ${preview?.baru ?? ''} pesan`
                                : preview.lampiran > 0
                                  ? 'Lengkapi lampiran'
                                  : 'Tidak ada pesan baru'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Panel WhatsApp di Pesan Masuk: nomor warga, impor chat, link pendaftaran
 * data pelapor, dan verifikasi kode konfirmasi.
 */
export function ConversationWhatsAppPanel({
    conversationId,
    kode,
    data,
    canHandle,
}: {
    conversationId: number;
    kode: string | null;
    data: ConversationWhatsApp;
    canHandle: boolean;
}) {
    const [importOpen, setImportOpen] = useState(false);
    const [link, setLink] = useState<{ url: string; pesan: string; berlaku_sampai: string } | null>(null);
    const [linkError, setLinkError] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const verify = useForm({ kode: '' });
    const reg = data.pendaftaran;

    const createLink = async () => {
        setCreating(true);
        setLinkError(null);
        try {
            const res = await fetch(`/admin/chat/${conversationId}/pendaftaran`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf() },
            });
            if (!res.ok) throw new Error();
            setLink(await res.json());
            router.reload({ only: ['active'] });
        } catch {
            setLinkError('Link gagal dibuat. Coba lagi.');
        } finally {
            setCreating(false);
        }
    };

    // Banner langkah berikutnya: buat link (belum ada data) atau fokus ke kolom kode.
    const createRef = useRef(createLink);
    createRef.current = createLink;
    useEffect(() => {
        const onDaftar = () => {
            const input = document.getElementById(`kode-${conversationId}`);
            if (input) {
                input.scrollIntoView({ block: 'center', behavior: 'smooth' });
                input.focus({ preventScroll: true });
            } else if (!data.data_pelapor) {
                document.querySelector('[data-tour="pesan.pendaftaran"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                void createRef.current();
            }
        };
        window.addEventListener(WA_DAFTAR_EVENT, onDaftar);
        return () => window.removeEventListener(WA_DAFTAR_EVENT, onDaftar);
    }, [conversationId, data.data_pelapor]);

    const submitVerify = (e: FormEvent) => {
        e.preventDefault();
        verify.post(`/admin/chat/${conversationId}/pendaftaran/verifikasi`, { preserveScroll: true, onSuccess: () => verify.reset() });
    };

    return (
        <div className="space-y-4" data-tour="pesan.whatsapp">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
                <dt className="text-[var(--adm-text-2)]">Nomor warga</dt>
                <dd className="font-mono font-semibold text-[var(--adm-text)]">{data.nomor}</dd>
                {kode && (
                    <>
                        <dt className="text-[var(--adm-text-2)]">Kode</dt>
                        <dd className="font-mono font-semibold text-[var(--adm-text)]">{kode}</dd>
                    </>
                )}
                <dt className="text-[var(--adm-text-2)]">Status nomor</dt>
                <dd className={data.terverifikasi_at ? 'font-semibold text-emerald-700' : 'text-[var(--adm-text-2)]'}>
                    {data.terverifikasi_at ? `Terverifikasi ${formatDateTime(data.terverifikasi_at)}` : 'Belum diverifikasi'}
                </dd>
            </dl>

            <div className="flex flex-wrap gap-2">
                <OpenWhatsAppButton href={data.buka_chat} />
                {canHandle && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setImportOpen(true)}
                        disabled={!WHATSAPP_MANUAL_AKTIF}
                        title={WHATSAPP_MANUAL_AKTIF ? undefined : WHATSAPP_NONAKTIF_TEKS}
                        data-tour="pesan.impor-wa"
                    >
                        <Upload className="h-4 w-4" aria-hidden="true" /> Impor chat
                    </Button>
                )}
            </div>
            {!WHATSAPP_MANUAL_AKTIF && <p className="text-xs font-semibold text-[var(--adm-text-2)]">{WHATSAPP_NONAKTIF_TEKS}</p>}
            <p
                className={cn(
                    'text-xs',
                    data.perlu_impor && WHATSAPP_MANUAL_AKTIF ? 'font-semibold text-[var(--adm-warning)]' : 'text-[var(--adm-text-2)]',
                )}
            >
                {data.perlu_impor && WHATSAPP_MANUAL_AKTIF ? 'Perlu impor chat terbaru. ' : ''}
                {lastImportText(data.impor_terakhir)}
            </p>
            {canHandle && data.impor_terakhir?.warga && data.impor_bisa_tukar && (
                <SwapCitizen
                    conversationId={conversationId}
                    current={data.impor_terakhir.warga}
                    other={data.impor_pengirim.find((n) => n !== data.impor_terakhir?.warga) ?? ''}
                    corrected={Boolean(data.impor_terakhir.dibetulkan_at)}
                />
            )}

            {/* Pendaftaran data pelapor */}
            <div className="space-y-2.5 border-t border-[var(--adm-border)] pt-4" data-tour="pesan.pendaftaran">
                <p className="text-[13px] font-semibold text-[var(--adm-text)]">Data pelapor</p>

                {data.data_pelapor ? (
                    <ReporterDataList data={data.data_pelapor} />
                ) : (
                    <p className="text-xs text-[var(--adm-text-2)]">
                        {reg?.status === 'aktif'
                            ? `Link dikirim, menunggu warga mengisi. Berlaku sampai ${formatDateTime(reg.berlaku_sampai)}.`
                            : reg?.status === 'kedaluwarsa'
                              ? 'Link sebelumnya sudah kedaluwarsa. Buat link baru bila warga belum sempat mengisi.'
                              : 'Kirim link pendaftaran agar warga mengisi nama, NIK, dan alamatnya sendiri. Data tidak lewat chat WhatsApp.'}
                    </p>
                )}

                {canHandle && !data.data_pelapor && (
                    <Button type="button" variant="outline" size="sm" onClick={createLink} disabled={creating}>
                        {creating ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                            <Link2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        {reg?.status === 'aktif' ? 'Buat link baru' : 'Buat link pendaftaran'}
                    </Button>
                )}
                {linkError && <p className="text-xs font-semibold text-[var(--adm-danger)]">{linkError}</p>}

                {link && (
                    <div className="space-y-2">
                        <MessageBox text={link.pesan} />
                        <div className="flex flex-wrap gap-2">
                            <OpenWhatsAppButton href={`${data.buka_chat}?text=${encodeURIComponent(link.pesan)}`}>
                                Kirim di WhatsApp
                            </OpenWhatsAppButton>
                            <CopyButton text={link.pesan} />
                        </div>
                    </div>
                )}

                {canHandle && data.data_pelapor && !data.terverifikasi_at && (
                    <form onSubmit={submitVerify} className="space-y-1.5">
                        <Label htmlFor={`kode-${conversationId}`} className="text-[13px] font-semibold text-[var(--adm-text)]">
                            Kode konfirmasi dari WhatsApp warga
                        </Label>
                        <div className="flex gap-2">
                            <Input
                                id={`kode-${conversationId}`}
                                value={verify.data.kode}
                                onChange={(e) => verify.setData('kode', e.target.value.toUpperCase())}
                                placeholder="mis. K9M2"
                                className="font-mono uppercase"
                                maxLength={40}
                                autoComplete="off"
                                aria-invalid={Boolean(verify.errors.kode)}
                            />
                            <Button type="submit" size="sm" className="h-9" disabled={verify.processing || verify.data.kode.trim().length < 4}>
                                Cocokkan
                            </Button>
                        </div>
                        {verify.errors.kode ? (
                            <p className="text-xs font-semibold text-[var(--adm-danger)]">{verify.errors.kode}</p>
                        ) : (
                            <p className="text-xs text-[var(--adm-text-2)]">
                                Warga mengirim pesan berisi "Kode konfirmasi: {kode ?? 'CC-…'} · XXXX". Ketik 4 karakter terakhirnya.
                            </p>
                        )}
                    </form>
                )}
            </div>

            <ImportChatDialog conversationId={conversationId} open={importOpen} onOpenChange={setImportOpen} />
        </div>
    );
}

/** Formulir "Catat chat WhatsApp" di Pesan Masuk. */
export function NewWhatsAppDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
    const form = useForm({ nama: '', nomor: '' });
    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/admin/chat/whatsapp', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                onOpenChange(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Catat chat WhatsApp</DialogTitle>
                    <DialogDescription>
                        Untuk warga yang menghubungi nomor WhatsApp Contact Center. Balas warga di WhatsApp seperti biasa, lalu impor chatnya ke
                        percakapan ini.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="wa-nama">Nama warga</Label>
                        <Input
                            id="wa-nama"
                            value={form.data.nama}
                            onChange={(e) => form.setData('nama', e.target.value)}
                            placeholder="Seperti tertulis di WhatsApp"
                        />
                        {form.errors.nama && <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.nama}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="wa-nomor">Nomor WhatsApp warga</Label>
                        <Input
                            id="wa-nomor"
                            inputMode="tel"
                            value={form.data.nomor}
                            onChange={(e) => form.setData('nomor', e.target.value)}
                            placeholder="0812-3456-7890"
                            className="font-mono"
                        />
                        {form.errors.nomor && <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.nomor}</p>}
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.processing || !form.data.nama.trim() || !form.data.nomor.trim()}>
                            Catat percakapan
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
