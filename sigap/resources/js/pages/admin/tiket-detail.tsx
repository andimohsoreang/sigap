import { TicketChatPanel, type TicketChat } from '@/components/sigap/chat-tiket-panel';
import { TransferTicketDialog, type Colleague } from '@/components/sigap/serah-terima';
import { TicketWhatsAppCard, type TicketWhatsApp } from '@/components/sigap/whatsapp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useLive } from '@/hooks/use-live';
import AdminLayout, { ImpactBadge, StatusBadge } from '@/layouts/admin-layout';
import { formatDate, formatDateTime, OPEN_STATUSES, slaDeadline, SOURCE_LABEL } from '@/lib/admin-format';
import { cn } from '@/lib/utils';
import { Link, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Check,
    Copy,
    CopyCheck,
    Download,
    ExternalLink,
    Link2,
    Lock,
    MailWarning,
    MessageSquareText,
    Network,
    PauseCircle,
    RotateCcw,
    Undo2,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

interface Detail {
    nomor: string;
    judul: string;
    deskripsi: string;
    status: string;
    status_label: string;
    prioritas: string | null;
    impact: string | null;
    impact_label: string | null;
    kategori: string | null;
    kawasan: string | null;
    kanal: string | null;
    pelapor: string | null;
    nik: string | null;
    email: string | null;
    telepon: string | null;
    petugas: string | null;
    is_internal?: boolean;
    /** Identitas pelapor Anonim/Rahasia disamarkan (akses Lihat saja). */
    identitas_disamarkan?: boolean;
    /** Waktu surel terakhir ke pelapor gagal terkirim. */
    surel_pelapor_gagal?: string | null;
    /** Unit Kerja penangan hasil disposisi. */
    unit_penangan?: string | null;
    created_at: string | null;
    tenggat_sla: string | null;
    overdue: boolean;
    /** Tiket Ditunda: alasan, sejak, perkiraan dilanjutkan, sudah lewat perkiraan. */
    tunda?: { alasan: string | null; sejak: string | null; perkiraan: string | null; lewat: boolean } | null;
    has_attachment: boolean;
    /** Status tujuan yang diizinkan dari status saat ini (A-20). */
    transisi: string[];
    /** Kode akses pelacakan publik (diberikan kepada pelapor bila diminta). */
    kode_akses?: string | null;
    visibility?: string | null;
    nip?: string | null;
    unit?: string | null;
    lokasi?: string | null;
    sumber_laporan?: string | null;
    /** Nomor tracking LAPOR (aduan yang dicatat dari SP4N-LAPOR). */
    external_ref?: string | null;
    tautan?: string | null;
    admin_penerima?: string | null;
    riwayat: { dari: string | null; ke: string; catatan: string | null; oleh: string | null; pada: string | null }[];
    tanggapan: { id: number; penulis: string; body: string; is_public: boolean; pada: string | null }[];
}

interface DisposisiItem {
    id: number;
    unit: string | null;
    status: string;
    status_label: string;
    aktif: boolean;
    catatan: string | null;
    tenggat: string | null;
    /** Disposisi berjalan yang melewati tenggat unit. */
    lewat_tenggat?: boolean;
    oleh: string | null;
    pada: string | null;
    ditutup_oleh: string | null;
    ditutup_pada: string | null;
    alasan: string | null;
}

interface Disposisi {
    boleh_ubah: boolean;
    /** Petugas unit: tombol Terima (disposisi menunggu). */
    boleh_terima: boolean;
    /** Petugas unit: tombol Kembalikan (selama disposisi aktif). */
    boleh_kembalikan: boolean;
    /** Petugas unit belum menerima, jadi belum bisa menanggapi. */
    perlu_terima: boolean;
    diterima_oleh: string | null;
    unit_options: { id: number; name: string; depth: number }[];
    riwayat: DisposisiItem[];
}

interface Jawaban {
    nilai: number | null;
    jawaban: string | null;
}

/**
 * Hasil survei kepuasan: versi 1 = bintang 1–5 (lama), versi 2 = aspek buatan
 * sendiri (lama), versi 3 = 9 unsur SKM Permenpan RB 14/2017.
 */
type Survei =
    | { versi: 1; rating: number | null; komentar: string | null; dikirim: string | null }
    | {
          versi: 2 | 3;
          /** false = kuesioner lama, bukan 9 unsur resmi. */
          resmi: boolean;
          indeks: number | null;
          mutu: { huruf: string; mutu: string } | null;
          aspek: ({ kode: string | null; aspek: string } & Jawaban)[];
          keseluruhan: Jawaban;
          teratasi: string | null;
          kembali: Jawaban;
          baik: string | null;
          perbaikan: string | null;
          profil: Record<string, string>;
          dikirim: string | null;
      };

interface Tinjau {
    perlu: boolean;
    alasan: string | null;
    diminta: string;
    ditinjau: string | null;
    oleh: string | null;
}

interface TiketRingkas {
    nomor: string;
    judul: string;
    status: string;
    status_label: string;
    pelapor: string | null;
    kawasan: string | null;
    kategori: string | null;
    created_at: string | null;
}

interface Duplikat {
    /** Tiket induk bila tiket ini sudah ditautkan sebagai aduan duplikat. */
    induk: TiketRingkas | null;
    ditautkan_pada: string | null;
    /** Aduan duplikat yang ditautkan ke tiket ini. */
    turunan: TiketRingkas[];
    boleh_tautkan: boolean;
    boleh_lepas: boolean;
    /** Saran aduan serupa dari sistem (pelapor, kawasan, kategori, kemiripan isi). */
    kandidat: (TiketRingkas & { alasan: string[]; kemiripan: number })[];
}

interface Props {
    ticket: Detail;
    statuses: Record<string, string>;
    /** Boleh menanggapi & mengubah status (fitur tiket tingkat Kelola). */
    boleh_kelola: boolean;
    /** Boleh menulis catatan internal (termasuk petugas unit pada tiket unitnya yang sudah ditutup). */
    boleh_catat?: boolean;
    /** Boleh menangani tinjau ulang (tandai ditinjau atau buka kembali). */
    boleh_tinjau?: boolean;
    disposisi: Disposisi;
    survei: Survei | null;
    tinjau: Tinjau | null;
    duplikat?: Duplikat;
    /** Percakapan asal tiket; null bila bukan dari chat atau tidak boleh dilihat. */
    chat?: TicketChat | null;
    rujukan?: Rujukan[];
    /** Pindahkan ke rekan satu unit (null bila tidak berlaku). */
    pindah_petugas?: { rekan: Colleague[] } | null;
    /** Kartu WhatsApp warga (null bila tidak ada nomor WhatsApp). */
    whatsapp?: TicketWhatsApp | null;
}

interface Rujukan {
    kode: string;
    portal: string | null;
    jenis: string | null;
    status: string;
    status_label: string;
    bukti: string | null;
    bukti_label: string;
    ringkasan: string | null;
    url: string | null;
}

const VISIBILITY_LABEL: Record<string, string> = {
    publik: 'Publik',
    anonim: 'Anonim',
    rahasia: 'Rahasia',
};

/** Tautan sumber hanya dirender sebagai link bila skema http(s). */
function isHttpUrl(value: string): boolean {
    return /^https?:\/\//i.test(value);
}

/**
 * Detail tiket: ringkasan (status, dampak, tenggat, petugas) di atas; isi
 * laporan, tanggapan & riwayat di kiri; tindak lanjut dan pelapor di panel
 * kanan yang menempel saat digulir (layar lebar).
 */
export default function TiketDetail({
    ticket,
    statuses,
    boleh_kelola: bolehKelola,
    boleh_catat: bolehCatat = bolehKelola,
    boleh_tinjau: bolehTinjau = bolehKelola,
    disposisi,
    survei,
    tinjau,
    duplikat,
    chat = null,
    rujukan = [],
    pindah_petugas: transfer = null,
    whatsapp = null,
}: Props) {
    useLive({
        topics: ['tiket', 'chat', 'rujukan'],
        only: [
            'ticket',
            'boleh_kelola',
            'boleh_catat',
            'boleh_tinjau',
            'disposisi',
            'duplikat',
            'survei',
            'tinjau',
            'chat',
            'rujukan',
            'pindah_petugas',
            'whatsapp',
        ],
    });
    const transisi = ticket.transisi ?? [];
    const [transferOpen, setTransferOpen] = useState(false);
    // Petugas unit pada tiket tertutup: hanya buka kembali untuk tinjau ulang.
    const bolehStatus = bolehKelola || bolehTinjau;
    const statusForm = useForm({ status: '', note: '', pause_reason: '', resume_eta: '' });
    const replyForm = useForm({ body: '', is_public: bolehKelola });
    const menolak = statusForm.data.status === 'ditolak';
    const menunda = statusForm.data.status === 'ditunda';
    const hariIni = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const sla = slaDeadline(ticket.tenggat_sla, OPEN_STATUSES.includes(ticket.status), ticket.status === 'ditunda');

    const submitStatus = (e: FormEvent) => {
        e.preventDefault();
        statusForm.post(`/admin/tiket/${ticket.nomor}/status`, {
            preserveScroll: true,
            onSuccess: () => statusForm.reset('status', 'note', 'pause_reason', 'resume_eta'),
        });
    };

    const submitReply = (e: FormEvent) => {
        e.preventDefault();
        replyForm.post(`/admin/tiket/${ticket.nomor}/tanggapan`, { preserveScroll: true, onSuccess: () => replyForm.reset('body') });
    };

    const sumber = ticket.sumber_laporan ? (SOURCE_LABEL[ticket.sumber_laporan] ?? ticket.sumber_laporan) : null;
    const kontak = [ticket.telepon, ticket.email].filter(Boolean).join(' · ') || null;

    return (
        <AdminLayout
            title={`Tiket #${ticket.nomor}`}
            subtitle={ticket.judul}
            actions={
                <Button asChild variant="outline" className="h-10">
                    <Link href={ticket.is_internal ? '/admin/tiket-internal' : '/admin/tiket'} data-tour="tiketdetail.semua-tiket">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Semua tiket
                    </Link>
                </Button>
            }
        >
            {/* Ringkasan: empat hal yang paling sering dicek petugas. */}
            <dl
                data-tour="tiketdetail.ringkasan"
                className="mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] lg:grid-cols-4"
            >
                <Summary label="Status">
                    <StatusBadge value={ticket.status} label={ticket.status_label} />
                </Summary>
                <Summary label="Dampak">
                    <ImpactBadge value={ticket.impact} label={ticket.impact_label} />
                </Summary>
                <Summary label="Tenggat SLA" data-tour="tiketdetail.ringkasan-sla">
                    <span
                        className={cn(
                            'inline-flex items-center gap-1 font-semibold tabular-nums',
                            sla.tone === 'late' && 'text-[var(--adm-danger)]',
                            sla.tone === 'soon' && 'text-[var(--adm-warning)]',
                            sla.tone === 'ok' && 'text-[var(--adm-text)]',
                            sla.tone === 'none' && 'font-normal text-[var(--adm-text-3)]',
                        )}
                    >
                        {sla.tone === 'late' && <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                        {sla.tone === 'none' ? (ticket.tenggat_sla ? 'Tidak berlaku' : '—') : sla.text}
                    </span>
                    {ticket.tenggat_sla && (
                        <span className="mt-0.5 block text-xs text-[var(--adm-text-3)]">{formatDateTime(ticket.tenggat_sla)}</span>
                    )}
                </Summary>
                <Summary label="Petugas" data-tour="tiketdetail.ringkasan-petugas">
                    {ticket.petugas ? (
                        <span className="font-semibold text-[var(--adm-text)]">{ticket.petugas}</span>
                    ) : (
                        <span className="font-semibold text-[var(--adm-warning)]">Belum ditugaskan</span>
                    )}
                    {ticket.unit_penangan && <span className="mt-0.5 block text-xs text-[var(--adm-text-3)]">{ticket.unit_penangan}</span>}
                    {transfer && (
                        <button
                            type="button"
                            data-tour="tiketdetail.pindah-petugas"
                            onClick={() => setTransferOpen(true)}
                            className="text-primary mt-1 text-xs font-semibold hover:underline"
                        >
                            Pindahkan ke rekan
                        </button>
                    )}
                </Summary>
            </dl>

            {tinjau?.perlu && <TinjauBanner nomor={ticket.nomor} tinjau={tinjau} canEdit={bolehTinjau} />}
            {duplikat?.induk && <DuplikatBanner nomor={ticket.nomor} duplikat={duplikat} />}
            {ticket.tunda && (
                <div
                    data-tour="tiketdetail.tunda"
                    className={cn(
                        'mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
                        ticket.tunda.lewat
                            ? 'border-[var(--adm-warning)]/40 bg-[var(--adm-warning-soft)]'
                            : 'border-[var(--adm-border)] bg-[var(--adm-surface-2)]',
                    )}
                >
                    <PauseCircle
                        className={cn('mt-0.5 h-5 w-5 shrink-0', ticket.tunda.lewat ? 'text-[var(--adm-warning)]' : 'text-slate-500')}
                        aria-hidden="true"
                    />
                    <div className="min-w-0 text-[var(--adm-text)]">
                        <p className="font-semibold">
                            {ticket.tunda.lewat ? 'Ditunda, sudah lewat perkiraan dilanjutkan' : 'Penanganan ditunda'}
                            {ticket.tunda.sejak && (
                                <span className="font-normal text-[var(--adm-text-2)]"> sejak {formatDateTime(ticket.tunda.sejak)}</span>
                            )}
                        </p>
                        {ticket.tunda.alasan && <p className="mt-0.5 text-[var(--adm-text-2)]">Alasan: {ticket.tunda.alasan}</p>}
                        {ticket.tunda.perkiraan && (
                            <p className="mt-0.5 text-[var(--adm-text-2)]">
                                Perkiraan dilanjutkan {formatDate(ticket.tunda.perkiraan)}. Waktu selama ditunda tidak dihitung terlambat.
                            </p>
                        )}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
                {/* Kiri: isi laporan + tanggapan */}
                <div className="min-w-0 space-y-6">
                    <Panel title="Laporan" data-tour="tiketdetail.laporan">
                        <p className="text-[15px] leading-relaxed whitespace-pre-line text-[var(--adm-text)]">{ticket.deskripsi}</p>

                        {ticket.has_attachment && (
                            <Button asChild variant="outline" size="sm" className="mt-4">
                                <a href={`/admin/tiket/${ticket.nomor}/lampiran`} data-tour="tiketdetail.lampiran">
                                    <Download className="h-4 w-4" aria-hidden="true" /> Unduh lampiran
                                </a>
                            </Button>
                        )}

                        <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[var(--adm-border)] pt-4 sm:grid-cols-2">
                            <Item label="Kategori" value={ticket.kategori} />
                            <Item label="Wilayah asal" value={ticket.kawasan} />
                            {ticket.kanal && <Item label="Kanal" value={ticket.kanal} />}
                            {sumber && <Item label="Sumber laporan" value={sumber} data-tour="tiketdetail.sumber" />}
                            {ticket.external_ref && (
                                <Item label="Nomor tracking LAPOR" value={ticket.external_ref} mono data-tour="tiketdetail.tracking-lapor" />
                            )}
                            <Item label="Tanggal masuk" value={formatDateTime(ticket.created_at)} />
                            {ticket.admin_penerima && <Item label="Diterima oleh" value={ticket.admin_penerima} />}
                            {ticket.tautan && (
                                <Item label="Tautan sumber" wide>
                                    {isHttpUrl(ticket.tautan) ? (
                                        <a
                                            href={ticket.tautan}
                                            target="_blank"
                                            rel="noopener noreferrer nofollow"
                                            className="inline-flex items-center gap-1 break-all text-[var(--acd-link,var(--adm-primary))] hover:underline"
                                        >
                                            {ticket.tautan}
                                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            <span className="sr-only">(tab baru)</span>
                                        </a>
                                    ) : (
                                        <span className="break-all">{ticket.tautan}</span>
                                    )}
                                </Item>
                            )}
                        </dl>
                    </Panel>

                    {chat && (
                        <Panel title="Chat dengan warga" count={chat.messages.length} data-tour="tiketdetail.chat">
                            <TicketChatPanel key={chat.id} chat={chat} ticketNo={ticket.nomor} ticketOpen={OPEN_STATUSES.includes(ticket.status)} />
                        </Panel>
                    )}

                    {rujukan.length > 0 && (
                        <Panel title="Rujukan ke portal" data-tour="tiketdetail.rujukan">
                            <ul className="space-y-4">
                                {rujukan.map((r) => (
                                    <li key={r.kode} className="text-sm text-[var(--adm-text)]">
                                        <p className="font-semibold">
                                            {r.portal} <span className="font-normal text-[var(--adm-text-2)]">· {r.status_label}</span>
                                        </p>
                                        {r.jenis && <p className="text-[13px] text-[var(--adm-text-2)]">Jenis laporan: {r.jenis}</p>}
                                        {r.bukti && (
                                            <p className="mt-1">
                                                {r.bukti_label}: <b className="font-mono">{r.bukti}</b>
                                            </p>
                                        )}
                                        {r.ringkasan && <p className="mt-1 whitespace-pre-line">{r.ringkasan}</p>}
                                        {r.url && (
                                            <Link
                                                href={r.url}
                                                className="mt-1 inline-block font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline"
                                            >
                                                Buka rujukan {r.kode}
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}

                    {duplikat && !duplikat.induk && (duplikat.kandidat.length > 0 || duplikat.turunan.length > 0 || duplikat.boleh_tautkan) && (
                        <DuplikatPanel nomor={ticket.nomor} duplikat={duplikat} />
                    )}

                    <Panel title="Tanggapan" count={ticket.tanggapan.length} data-tour="tiketdetail.tanggapan">
                        {ticket.tanggapan.length === 0 ? (
                            <p className="text-sm text-[var(--adm-text-2)]">Belum ada tanggapan. Pelapor menunggu kabar dari petugas.</p>
                        ) : (
                            <ol className="space-y-3">
                                {ticket.tanggapan.map((r) => (
                                    <li
                                        key={r.id}
                                        className={cn(
                                            'rounded-lg border p-3.5 text-sm',
                                            r.is_public
                                                ? 'border-[var(--adm-border)] bg-[var(--adm-surface-2)]'
                                                : 'border-[var(--adm-border)] bg-[var(--adm-warning-soft)]',
                                        )}
                                    >
                                        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                            <span className="font-semibold text-[var(--adm-text)]">{r.penulis}</span>
                                            <span className="inline-flex items-center gap-1 text-[var(--adm-text-2)]">
                                                {r.is_public ? (
                                                    <>
                                                        <MessageSquareText className="h-3 w-3" aria-hidden="true" /> Ke pelapor
                                                    </>
                                                ) : (
                                                    <>
                                                        <Lock className="h-3 w-3" aria-hidden="true" /> Catatan internal
                                                    </>
                                                )}
                                            </span>
                                            <span className="text-[var(--adm-text-2)]">· {formatDateTime(r.pada)}</span>
                                        </div>
                                        <p className="whitespace-pre-line text-[var(--adm-text)]">{r.body}</p>
                                    </li>
                                ))}
                            </ol>
                        )}

                        {bolehCatat && (
                            <form
                                onSubmit={submitReply}
                                data-tour="tiketdetail.form-tanggapan"
                                className="mt-5 border-t border-[var(--adm-border)] pt-4"
                            >
                                <div
                                    className={cn('mb-2 inline-flex rounded-lg border border-[var(--adm-border)] p-0.5', !bolehKelola && 'hidden')}
                                    role="group"
                                    aria-label="Jenis tanggapan"
                                    data-tour="tiketdetail.jenis-tanggapan"
                                >
                                    {(
                                        [
                                            { publik: true, label: 'Balas ke pelapor', Icon: MessageSquareText },
                                            { publik: false, label: 'Catatan internal', Icon: Lock },
                                        ] as const
                                    ).map(({ publik, label, Icon }) => (
                                        <button
                                            key={label}
                                            type="button"
                                            aria-pressed={replyForm.data.is_public === publik}
                                            onClick={() => replyForm.setData('is_public', publik)}
                                            className={cn(
                                                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors',
                                                replyForm.data.is_public === publik
                                                    ? 'bg-[var(--adm-primary)] text-white'
                                                    : 'text-[var(--adm-text-2)] hover:text-[var(--adm-text)]',
                                            )}
                                        >
                                            <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                                        </button>
                                    ))}
                                </div>
                                <Label htmlFor="tanggapan-body" className="sr-only">
                                    Isi tanggapan
                                </Label>
                                <Textarea
                                    id="tanggapan-body"
                                    value={replyForm.data.body}
                                    onChange={(e) => replyForm.setData('body', e.target.value)}
                                    rows={4}
                                    placeholder={replyForm.data.is_public ? 'Tulis tanggapan untuk pelapor…' : 'Catatan untuk sesama petugas…'}
                                    aria-describedby="tanggapan-hint"
                                />
                                {replyForm.errors.body && (
                                    <p className="mt-1 text-xs font-semibold text-[var(--adm-danger)]">{replyForm.errors.body}</p>
                                )}
                                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <p id="tanggapan-hint" className="text-xs text-[var(--adm-text-2)]">
                                        {replyForm.data.is_public
                                            ? 'Pelapor menerima tanggapan ini lewat email bila alamatnya tersedia.'
                                            : bolehKelola
                                              ? 'Hanya terlihat oleh petugas. Tidak dikirim ke pelapor.'
                                              : 'Tiket sudah ditutup. Anda masih bisa menulis catatan internal untuk sesama petugas.'}
                                    </p>
                                    <Button
                                        type="submit"
                                        disabled={replyForm.processing || !replyForm.data.body.trim()}
                                        className="shrink-0"
                                        data-tour="tiketdetail.kirim-tanggapan"
                                    >
                                        {replyForm.data.is_public ? 'Kirim tanggapan' : 'Simpan catatan'}
                                    </Button>
                                </div>
                            </form>
                        )}
                    </Panel>
                    <Panel title="Riwayat status" data-tour="tiketdetail.riwayat">
                        <ol className="relative space-y-4 border-l border-[var(--adm-border)] pl-4">
                            {ticket.riwayat.map((h, i) => (
                                <li key={i} className="relative">
                                    <span
                                        className={cn(
                                            'absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-[var(--acd-surface,#fff)]',
                                            i === ticket.riwayat.length - 1 ? 'bg-[var(--adm-primary)]' : 'bg-[var(--adm-border-strong)]',
                                        )}
                                        aria-hidden="true"
                                    />
                                    <p className="text-sm font-semibold text-[var(--adm-text)]">
                                        {h.dari ? `${statuses[h.dari] ?? h.dari} → ` : ''}
                                        {statuses[h.ke] ?? h.ke}
                                    </p>
                                    {h.catatan && <p className="mt-0.5 text-[13px] text-[var(--adm-text-2)]">{h.catatan}</p>}
                                    <p className="mt-0.5 text-xs text-[var(--adm-text-3)]">
                                        {h.oleh ?? 'Sistem'} · {formatDateTime(h.pada)}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    </Panel>
                    {survei && <SurveiPanel survei={survei} tinjau={tinjau} />}
                </div>

                {/* Kanan: tindak lanjut & pelapor (menempel di layar lebar) */}
                <aside className="space-y-6 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-112px)] lg:overflow-y-auto lg:pr-1">
                    <DisposisiPanel
                        nomor={ticket.nomor}
                        terbuka={OPEN_STATUSES.includes(ticket.status)}
                        tenggatSla={ticket.tenggat_sla}
                        disposisi={disposisi}
                    />

                    {whatsapp && <TicketWhatsAppCard data={whatsapp} canHandle={bolehKelola} />}

                    <Panel title="Tindak lanjut" data-tour="tiketdetail.tindak-lanjut">
                        {!bolehStatus ? (
                            <p className="text-sm text-[var(--adm-text-2)]">
                                {disposisi.perlu_terima
                                    ? disposisi.boleh_terima
                                        ? 'Terima disposisi di atas dulu. Setelah diterima, Anda bisa menanggapi pelapor dan mengubah status.'
                                        : 'Disposisi ini belum diterima unit Anda. Minta rekan di unit Anda yang punya akses Kelola untuk menerimanya.'
                                    : bolehCatat
                                      ? 'Tiket sudah ditutup. Anda masih bisa menulis catatan internal di bagian Tanggapan.'
                                      : 'Anda hanya dapat melihat tiket ini. Menanggapi dan mengubah status butuh akses Kelola dari Super Admin.'}
                            </p>
                        ) : transisi.length === 0 ? (
                            <p className="text-sm text-[var(--adm-text-2)]">Tidak ada perubahan status yang diizinkan dari status saat ini.</p>
                        ) : (
                            <form onSubmit={submitStatus} className="space-y-4">
                                <div className="space-y-1.5" data-tour="tiketdetail.status-baru">
                                    <Label className="text-[13px] font-semibold text-[var(--adm-text)]">Status Baru</Label>
                                    <Select value={statusForm.data.status} onValueChange={(v) => statusForm.setData('status', v)}>
                                        <SelectTrigger aria-label="Status Baru" aria-invalid={Boolean(statusForm.errors.status)}>
                                            <SelectValue placeholder="Pilih status tujuan" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {transisi.map((value) => (
                                                <SelectItem key={value} value={value}>
                                                    {statuses[value] ?? value}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {statusForm.errors.status && (
                                        <p className="text-xs font-semibold text-[var(--adm-danger)]">{statusForm.errors.status}</p>
                                    )}
                                </div>
                                {menunda && (
                                    <div className="space-y-3 rounded-lg bg-[var(--adm-surface-2)] p-3" data-tour="tiketdetail.isian-tunda">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="alasan-tunda" className="text-[13px] font-semibold text-[var(--adm-text)]">
                                                Alasan ditunda<span className="text-[var(--adm-danger)]"> *</span>
                                            </Label>
                                            <Textarea
                                                id="alasan-tunda"
                                                value={statusForm.data.pause_reason}
                                                onChange={(e) => statusForm.setData('pause_reason', e.target.value)}
                                                rows={2}
                                                maxLength={500}
                                                required
                                                placeholder="Mis. menunggu data pengukuran dari pemerintah kabupaten."
                                                aria-invalid={Boolean(statusForm.errors.pause_reason)}
                                            />
                                            {statusForm.errors.pause_reason && (
                                                <p className="text-xs font-semibold text-[var(--adm-danger)]">{statusForm.errors.pause_reason}</p>
                                            )}
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="perkiraan-lanjut" className="text-[13px] font-semibold text-[var(--adm-text)]">
                                                Perkiraan dilanjutkan<span className="text-[var(--adm-danger)]"> *</span>
                                            </Label>
                                            <Input
                                                id="perkiraan-lanjut"
                                                type="date"
                                                min={hariIni}
                                                value={statusForm.data.resume_eta}
                                                onChange={(e) => statusForm.setData('resume_eta', e.target.value)}
                                                required
                                                aria-invalid={Boolean(statusForm.errors.resume_eta)}
                                            />
                                            {statusForm.errors.resume_eta ? (
                                                <p className="text-xs font-semibold text-[var(--adm-danger)]">{statusForm.errors.resume_eta}</p>
                                            ) : (
                                                <p className="text-xs text-[var(--adm-text-2)]">
                                                    Alasan dan perkiraan dikirim ke pelapor. Selama ditunda, tenggat SLA berhenti; tiket muncul lagi
                                                    di daftar tugas bila perkiraan terlewati.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}
                                <div className="space-y-1.5" data-tour="tiketdetail.catatan-status">
                                    <Label htmlFor="catatan-status" className="text-[13px] font-semibold text-[var(--adm-text)]">
                                        {menolak ? 'Alasan penolakan' : 'Catatan internal (opsional)'}
                                        {menolak && <span className="text-[var(--adm-danger)]"> *</span>}
                                    </Label>
                                    <Textarea
                                        id="catatan-status"
                                        name="note"
                                        value={statusForm.data.note}
                                        onChange={(e) => statusForm.setData('note', e.target.value)}
                                        rows={3}
                                        required={menolak}
                                        aria-invalid={Boolean(statusForm.errors.note)}
                                        aria-describedby="catatan-status-hint"
                                        placeholder={
                                            menolak
                                                ? 'Mis. laporan ini di luar kewenangan Kementerian; silakan hubungi pemerintah kabupaten.'
                                                : undefined
                                        }
                                    />
                                    {statusForm.errors.note ? (
                                        <p className="text-xs font-semibold text-[var(--adm-danger)]">{statusForm.errors.note}</p>
                                    ) : (
                                        <p id="catatan-status-hint" className="text-xs text-[var(--adm-text-2)]">
                                            {menolak
                                                ? 'Alasan ini dikirim ke pelapor sebagai tanggapan dan tampil di halaman Lacak.'
                                                : 'Hanya terlihat oleh petugas. Tidak dikirim ke pelapor.'}
                                        </p>
                                    )}
                                </div>
                                <Button
                                    type="submit"
                                    disabled={
                                        statusForm.processing ||
                                        !statusForm.data.status ||
                                        (menolak && !statusForm.data.note.trim()) ||
                                        (menunda && (!statusForm.data.pause_reason.trim() || !statusForm.data.resume_eta))
                                    }
                                    className="w-full"
                                    data-tour="tiketdetail.simpan-status"
                                >
                                    Simpan Status
                                </Button>
                            </form>
                        )}
                    </Panel>

                    <Panel title="Pelapor" data-tour="tiketdetail.pelapor">
                        {ticket.surel_pelapor_gagal && (
                            <p
                                data-tour="tiketdetail.email-gagal"
                                className="mb-3 flex items-start gap-2 rounded-lg bg-[var(--adm-warning-soft)] px-3 py-2 text-xs text-[var(--adm-text)]"
                            >
                                <MailWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />
                                <span>
                                    Email ke pelapor tidak terkirim ({formatDateTime(ticket.surel_pelapor_gagal)}). Kabari pelapor lewat telepon atau
                                    cara lain.
                                </span>
                            </p>
                        )}
                        {ticket.identitas_disamarkan && (
                            <p data-tour="tiketdetail.identitas-disamarkan" className="mb-3 text-xs text-[var(--adm-text-2)]">
                                Pelapor memilih {ticket.visibility === 'rahasia' ? 'Rahasia' : 'Anonim'}. Identitas lengkap hanya untuk petugas dengan
                                akses Kelola.
                            </p>
                        )}
                        <dl className="space-y-3">
                            <Item label="Nama" value={ticket.pelapor ?? 'Tanpa nama'} />
                            {ticket.nik && <Item label="NIK" value={ticket.nik} mono />}
                            {ticket.nip && <Item label="NIP" value={ticket.nip} mono />}
                            {ticket.unit && <Item label="Unit kerja" value={ticket.unit} />}
                            <Item label="Kontak" value={kontak} />
                            {ticket.visibility && <Item label="Visibilitas" value={VISIBILITY_LABEL[ticket.visibility] ?? ticket.visibility} />}
                            {ticket.kode_akses && (
                                <Item label="Kode akses lacak" data-tour="tiketdetail.kode-akses">
                                    <CopyValue value={ticket.kode_akses} />
                                </Item>
                            )}
                        </dl>
                    </Panel>
                </aside>
            </div>
            {transfer && <TransferTicketDialog open={transferOpen} onOpenChange={setTransferOpen} nomor={ticket.nomor} colleagues={transfer.rekan} />}
        </AdminLayout>
    );
}

/** Nilai awal input datetime-local (waktu lokal) dari ISO; kosong bila sudah lewat. */
function toLocalInput(iso: string | null): string {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Disposisi ke Unit Kerja (PRD-UNIT-KERJA F2). Satu langkah berikutnya:
 * belum didisposisi → formulir; sudah → unit aktif + Alihkan / Tarik.
 * Petugas layanan (fitur Disposisi tingkat Kelola) yang mengubah. Anggota unit
 * penerima menerima atau mengembalikan; peran lain melihat unitnya saja.
 */
function DisposisiPanel({
    nomor,
    terbuka,
    tenggatSla,
    disposisi,
}: {
    nomor: string;
    terbuka: boolean;
    tenggatSla: string | null;
    disposisi: Disposisi;
}) {
    const aktif = disposisi.riwayat.find((d) => d.aktif) ?? null;
    const lampau = disposisi.riwayat.filter((d) => !d.aktif);
    const [mode, setMode] = useState<'lihat' | 'alihkan' | 'tarik' | 'kembalikan'>('lihat');
    const form = useForm({ unit_id: '', catatan: '', tenggat: toLocalInput(tenggatSla) });
    const tarik = useForm({ alasan: '' });
    const terima = useForm({});
    const kembali = useForm({ alasan: '' });
    // Tiket kembali ke petugas layanan: tampilkan alasan unit agar bisa didisposisikan ulang.
    const terakhir = disposisi.riwayat[disposisi.riwayat.length - 1];
    const dikembalikan = aktif === null && terakhir?.status === 'dikembalikan' ? terakhir : null;

    const submitKembali = (e: FormEvent) => {
        e.preventDefault();
        kembali.post(`/admin/tiket/${nomor}/disposisi/kembalikan`, {
            preserveScroll: true,
            onSuccess: () => {
                kembali.reset();
                setMode('lihat');
            },
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({ ...d, unit_id: Number(d.unit_id), tenggat: d.tenggat ? new Date(d.tenggat).toISOString() : null }));
        form.post(`/admin/tiket/${nomor}/disposisi`, {
            preserveScroll: true,
            onSuccess: () => {
                form.reset('unit_id', 'catatan');
                setMode('lihat');
            },
        });
    };

    const submitTarik = (e: FormEvent) => {
        e.preventDefault();
        tarik.delete(`/admin/tiket/${nomor}/disposisi`, {
            preserveScroll: true,
            onSuccess: () => {
                tarik.reset();
                setMode('lihat');
            },
        });
    };

    const showForm = disposisi.boleh_ubah && terbuka && (aktif === null || mode === 'alihkan');

    return (
        <Panel title="Disposisi unit" data-tour="tiketdetail.disposisi">
            {aktif ? (
                <div className="space-y-2">
                    <div className="flex items-start gap-2.5" data-tour="tiketdetail.disposisi-aktif">
                        <Network className="mt-0.5 h-4 w-4 shrink-0 text-[var(--acd-link,var(--adm-primary))]" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="font-semibold text-[var(--adm-text)]">{aktif.unit}</p>
                            <p className="text-xs text-[var(--adm-text-2)]">
                                {aktif.status_label}
                                {aktif.tenggat && !aktif.lewat_tenggat && <> · tenggat {formatDateTime(aktif.tenggat)}</>}
                            </p>
                            {aktif.tenggat && aktif.lewat_tenggat && (
                                <p
                                    data-tour="tiketdetail.disposisi-lewat"
                                    className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--adm-danger)]"
                                >
                                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Lewat tenggat unit sejak{' '}
                                    {formatDateTime(aktif.tenggat)}
                                </p>
                            )}
                        </div>
                    </div>
                    {aktif.catatan && (
                        <p className="rounded-lg bg-[var(--adm-surface-2)] px-3 py-2 text-sm whitespace-pre-line text-[var(--adm-text)]">
                            {aktif.catatan}
                        </p>
                    )}
                    <p className="text-xs text-[var(--adm-text-3)]">
                        Oleh {aktif.oleh ?? '—'} · {formatDateTime(aktif.pada)}
                        {disposisi.diterima_oleh && <> · diterima {disposisi.diterima_oleh}</>}
                    </p>
                    {disposisi.boleh_kembalikan && terbuka && mode === 'lihat' && (
                        <div className="flex gap-2 pt-1">
                            {disposisi.boleh_terima && (
                                <Button
                                    type="button"
                                    size="sm"
                                    className="h-9 flex-1"
                                    disabled={terima.processing}
                                    data-tour="tiketdetail.terima"
                                    onClick={() => terima.post(`/admin/tiket/${nomor}/disposisi/terima`, { preserveScroll: true })}
                                >
                                    Terima
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 flex-1"
                                onClick={() => setMode('kembalikan')}
                                data-tour="tiketdetail.kembalikan"
                            >
                                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Kembalikan
                            </Button>
                        </div>
                    )}
                    {disposisi.boleh_ubah && terbuka && mode === 'lihat' && (
                        <div className="flex gap-2 pt-1" data-tour="tiketdetail.disposisi-ubah">
                            <Button type="button" variant="outline" size="sm" className="h-9 flex-1" onClick={() => setMode('alihkan')}>
                                Alihkan
                            </Button>
                            <Button type="button" variant="outline" size="sm" className="h-9 flex-1" onClick={() => setMode('tarik')}>
                                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Tarik
                            </Button>
                        </div>
                    )}
                </div>
            ) : (
                <>
                    {dikembalikan && terbuka && (
                        <div
                            data-tour="tiketdetail.dikembalikan"
                            className="mb-4 rounded-lg border border-[var(--adm-warning)]/40 bg-[var(--adm-warning)]/10 px-3 py-2 text-sm text-[var(--adm-text)]"
                        >
                            <p className="font-semibold">Dikembalikan {dikembalikan.unit}</p>
                            {dikembalikan.alasan && <p className="mt-0.5 whitespace-pre-line">{dikembalikan.alasan}</p>}
                            <p className="mt-1 text-xs text-[var(--adm-text-3)]">
                                {dikembalikan.ditutup_oleh ?? '—'} · {formatDateTime(dikembalikan.ditutup_pada)}
                            </p>
                        </div>
                    )}
                    {!showForm && (
                        <p className="text-sm text-[var(--adm-text-2)]">
                            {terbuka
                                ? 'Belum didisposisikan ke unit kerja.'
                                : lampau.length > 0
                                  ? 'Tiket sudah ditutup, disposisinya berakhir.'
                                  : 'Tiket tidak didisposisikan ke unit kerja.'}
                        </p>
                    )}
                </>
            )}

            {mode === 'kembalikan' && aktif && (
                <form onSubmit={submitKembali} className="mt-4 space-y-3 border-t border-[var(--adm-border)] pt-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="alasan-kembali" className="text-[13px] font-semibold text-[var(--adm-text)]">
                            Alasan mengembalikan
                        </Label>
                        <Textarea
                            id="alasan-kembali"
                            rows={3}
                            value={kembali.data.alasan}
                            onChange={(e) => kembali.setData('alasan', e.target.value)}
                            placeholder="Mis. bukan kewenangan unit kami; seharusnya ke Direktorat Penataan Persebaran"
                            aria-invalid={Boolean(kembali.errors.alasan)}
                        />
                        {kembali.errors.alasan ? (
                            <p className="text-xs font-semibold text-[var(--adm-danger)]">{kembali.errors.alasan}</p>
                        ) : (
                            <p className="text-xs text-[var(--adm-text-3)]">Tiket kembali ke antrean petugas layanan untuk didisposisikan ulang.</p>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" className="flex-1" onClick={() => setMode('lihat')}>
                            Batal
                        </Button>
                        <Button type="submit" className="flex-1" disabled={kembali.processing || kembali.data.alasan.trim() === ''}>
                            Kembalikan
                        </Button>
                    </div>
                </form>
            )}

            {mode === 'tarik' && aktif && (
                <form onSubmit={submitTarik} className="mt-4 space-y-3 border-t border-[var(--adm-border)] pt-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="alasan-tarik" className="text-[13px] font-semibold text-[var(--adm-text)]">
                            Alasan menarik (opsional)
                        </Label>
                        <Textarea id="alasan-tarik" rows={2} value={tarik.data.alasan} onChange={(e) => tarik.setData('alasan', e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" className="flex-1" onClick={() => setMode('lihat')}>
                            Batal
                        </Button>
                        <Button type="submit" className="flex-1" disabled={tarik.processing}>
                            Tarik disposisi
                        </Button>
                    </div>
                </form>
            )}

            {showForm && (
                <form onSubmit={submit} className={cn('space-y-4', aktif && 'mt-4 border-t border-[var(--adm-border)] pt-4')}>
                    {disposisi.unit_options.length === 0 ? (
                        <p className="text-sm text-[var(--adm-text-2)]">
                            Belum ada unit kerja aktif.{' '}
                            <Link href="/admin/unit-kerja" className="font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline">
                                Tambah unit
                            </Link>
                        </p>
                    ) : (
                        <>
                            <div className="space-y-1.5" data-tour="tiketdetail.disposisi-unit">
                                <Label className="text-[13px] font-semibold text-[var(--adm-text)]">{aktif ? 'Alihkan ke unit' : 'Unit kerja'}</Label>
                                <Select value={form.data.unit_id} onValueChange={(v) => form.setData('unit_id', v)}>
                                    <SelectTrigger aria-label="Unit kerja" aria-invalid={Boolean(form.errors.unit_id)}>
                                        <SelectValue placeholder="Pilih unit" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {disposisi.unit_options.map((u) => (
                                            <SelectItem key={u.id} value={String(u.id)}>
                                                {'\u00a0\u00a0'.repeat(u.depth)}
                                                {u.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {form.errors.unit_id && <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.unit_id}</p>}
                            </div>
                            <div className="space-y-1.5" data-tour="tiketdetail.disposisi-tenggat">
                                <Label htmlFor="tenggat-disposisi" className="text-[13px] font-semibold text-[var(--adm-text)]">
                                    Tenggat
                                </Label>
                                <Input
                                    id="tenggat-disposisi"
                                    type="datetime-local"
                                    value={form.data.tenggat}
                                    onChange={(e) => form.setData('tenggat', e.target.value)}
                                />
                                {form.errors.tenggat ? (
                                    <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.tenggat}</p>
                                ) : (
                                    <p className="text-xs text-[var(--adm-text-3)]">
                                        {toLocalInput(tenggatSla)
                                            ? 'Terisi tenggat SLA tiket. Boleh diubah atau dikosongkan.'
                                            : tenggatSla
                                              ? 'Tenggat SLA tiket sudah lewat. Isi tenggat baru untuk unit bila perlu.'
                                              : 'Opsional.'}
                                    </p>
                                )}
                            </div>
                            <div className="space-y-1.5" data-tour="tiketdetail.disposisi-instruksi">
                                <Label htmlFor="catatan-disposisi" className="text-[13px] font-semibold text-[var(--adm-text)]">
                                    Instruksi untuk unit (opsional)
                                </Label>
                                <Textarea
                                    id="catatan-disposisi"
                                    rows={3}
                                    value={form.data.catatan}
                                    onChange={(e) => form.setData('catatan', e.target.value)}
                                    placeholder="Mis. mohon dicek status sertifikat di lokasi SP 2"
                                />
                            </div>
                            <div className="flex gap-2">
                                {aktif && (
                                    <Button type="button" variant="outline" className="flex-1" onClick={() => setMode('lihat')}>
                                        Batal
                                    </Button>
                                )}
                                <Button
                                    type="submit"
                                    className="flex-1"
                                    disabled={form.processing || !form.data.unit_id}
                                    data-tour="tiketdetail.disposisi-kirim"
                                >
                                    {aktif ? 'Alihkan' : 'Disposisikan'}
                                </Button>
                            </div>
                        </>
                    )}
                </form>
            )}

            {lampau.length > 0 && (
                <details data-tour="tiketdetail.disposisi-riwayat" className="mt-4 border-t border-[var(--adm-border)] pt-3">
                    <summary className="cursor-pointer text-xs font-semibold text-[var(--adm-text-2)]">Riwayat disposisi ({lampau.length})</summary>
                    <ol className="mt-2 space-y-2">
                        {lampau.map((d) => (
                            <li key={d.id} className="text-xs text-[var(--adm-text-2)]">
                                <span className="font-semibold text-[var(--adm-text)]">{d.unit}</span> · {d.status_label}
                                <span className="block text-[var(--adm-text-3)]">
                                    {formatDateTime(d.pada)}
                                    {d.ditutup_pada && <> → {formatDateTime(d.ditutup_pada)}</>}
                                    {d.ditutup_oleh && <> oleh {d.ditutup_oleh}</>}
                                </span>
                                {d.alasan && <span className="block italic">“{d.alasan}”</span>}
                            </li>
                        ))}
                    </ol>
                </details>
            )}
        </Panel>
    );
}

/** Permintaan tinjau ulang dari survei: buka kembali lewat Tindak lanjut, atau tutup tanpa membuka. */
/** Tiket ini sudah ditautkan sebagai aduan duplikat dari tiket lain. */
function DuplikatBanner({ nomor, duplikat }: { nomor: string; duplikat: Duplikat }) {
    const form = useForm({});
    const induk = duplikat.induk!;

    const lepas = () => {
        if (!window.confirm('Lepas tautan duplikat? Tiket ini akan dibuka kembali dengan status Verifikasi.')) return;
        form.delete(`/admin/tiket/${nomor}/duplikat`, { preserveScroll: true });
    };

    return (
        <section
            role="status"
            data-tour="tiketdetail.duplikat-induk"
            className="mb-6 rounded-xl border border-[var(--adm-border-strong)] bg-[var(--adm-surface-2)] p-4 text-[var(--adm-text)] sm:p-5"
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                    <CopyCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--adm-primary)]" aria-hidden="true" />
                    <div className="min-w-0">
                        <p className="font-semibold">
                            Aduan duplikat dari{' '}
                            <Link href={`/admin/tiket/${induk.nomor}`} className="font-mono text-[var(--adm-primary)] hover:underline">
                                #{induk.nomor}
                            </Link>
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--adm-text-2)]">
                            {induk.judul} · {induk.status_label}. Tiket ini ditutup
                            {duplikat.ditautkan_pada ? ` pada ${formatDateTime(duplikat.ditautkan_pada)}` : ''} dan tindak lanjutnya mengikuti tiket
                            induk.
                        </p>
                    </div>
                </div>
                {duplikat.boleh_lepas && (
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9 shrink-0 bg-[var(--acd-surface,#fff)]"
                        disabled={form.processing}
                        onClick={lepas}
                        data-tour="tiketdetail.duplikat-lepas"
                    >
                        Lepas tautan
                    </Button>
                )}
            </div>
        </section>
    );
}

/**
 * Aduan serupa: saran sistem untuk petugas layanan, tautan manual lewat nomor tiket,
 * dan daftar aduan duplikat yang sudah ditautkan ke tiket ini.
 */
function DuplikatPanel({ nomor, duplikat }: { nomor: string; duplikat: Duplikat }) {
    const form = useForm({ induk: '', note: '' });
    const [manual, setManual] = useState(false);

    const tautkan = (induk: string) => {
        if (!window.confirm(`Tautkan tiket ini sebagai duplikat dari #${induk}? Tiket ini akan ditutup dan pelapor diberi tahu.`)) return;
        form.transform(() => ({ induk, note: form.data.note }));
        form.post(`/admin/tiket/${nomor}/duplikat`, { preserveScroll: true });
    };

    const submitManual = (e: FormEvent) => {
        e.preventDefault();
        if (form.data.induk.trim()) tautkan(form.data.induk.trim());
    };

    return (
        <Panel title="Aduan serupa" count={duplikat.kandidat.length + duplikat.turunan.length} data-tour="tiketdetail.duplikat">
            {duplikat.turunan.length > 0 && (
                <div className="mb-5">
                    <p className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">Ditautkan ke tiket ini</p>
                    <ul className="space-y-2">
                        {duplikat.turunan.map((t) => (
                            <li key={t.nomor}>
                                <TiketMini tiket={t} />
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {duplikat.boleh_tautkan && (
                <>
                    {duplikat.kandidat.length > 0 ? (
                        <>
                            <p className="mb-2 text-[13px] text-[var(--adm-text-2)]">
                                Sistem menemukan aduan yang mungkin sama. Periksa isinya. Bila memang sama, tautkan tiket ini ke aduan tersebut supaya
                                tidak diproses dua kali.
                            </p>
                            <ul className="space-y-2" data-tour="tiketdetail.duplikat-saran">
                                {duplikat.kandidat.map((k) => (
                                    <li key={k.nomor} className="rounded-lg border border-[var(--adm-border)] p-3">
                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                            <TiketMini tiket={k} bare />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="shrink-0"
                                                disabled={form.processing}
                                                onClick={() => tautkan(k.nomor)}
                                            >
                                                <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Tautkan ke tiket ini
                                            </Button>
                                        </div>
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                            {k.alasan.map((a) => (
                                                <span
                                                    key={a}
                                                    className="rounded-full bg-[var(--adm-surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--adm-text-2)]"
                                                >
                                                    {a}
                                                </span>
                                            ))}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className="text-[13px] text-[var(--adm-text-2)]">Sistem tidak menemukan aduan serupa dalam 90 hari terakhir.</p>
                    )}

                    {form.errors.induk && <p className="mt-2 text-xs font-semibold text-[var(--adm-danger)]">{form.errors.induk}</p>}

                    {manual ? (
                        <form
                            onSubmit={submitManual}
                            className="mt-4 flex flex-col gap-2 border-t border-[var(--adm-border)] pt-4 sm:flex-row sm:items-end"
                        >
                            <div className="flex-1">
                                <Label htmlFor="induk-duplikat" className="text-[13px] font-semibold">
                                    Nomor tiket induk
                                </Label>
                                <Input
                                    id="induk-duplikat"
                                    value={form.data.induk}
                                    onChange={(e) => form.setData('induk', e.target.value)}
                                    placeholder="Contoh: TKT-261215-ABC234"
                                    className="mt-1 font-mono"
                                />
                            </div>
                            <Button type="submit" disabled={form.processing || !form.data.induk.trim()}>
                                Tautkan
                            </Button>
                        </form>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setManual(true)}
                            className="mt-3 text-[13px] font-medium text-[var(--adm-primary)] hover:underline"
                        >
                            Tautkan ke tiket lain lewat nomor tiket
                        </button>
                    )}
                </>
            )}
        </Panel>
    );
}

function TiketMini({ tiket, bare = false }: { tiket: TiketRingkas; bare?: boolean }) {
    return (
        <div className={cn('min-w-0 text-sm', !bare && 'rounded-lg border border-[var(--adm-border)] p-3')}>
            <div className="flex flex-wrap items-center gap-2">
                <Link href={`/admin/tiket/${tiket.nomor}`} className="font-mono text-[13px] font-semibold text-[var(--adm-primary)] hover:underline">
                    #{tiket.nomor}
                </Link>
                <StatusBadge value={tiket.status} label={tiket.status_label} />
            </div>
            <p className="mt-1 font-medium text-[var(--adm-text)]">{tiket.judul}</p>
            <p className="mt-0.5 text-xs text-[var(--adm-text-3)]">
                {[tiket.pelapor, tiket.kawasan, tiket.kategori, formatDateTime(tiket.created_at)].filter(Boolean).join(' · ')}
            </p>
        </div>
    );
}

function TinjauBanner({ nomor, tinjau, canEdit }: { nomor: string; tinjau: Tinjau; canEdit: boolean }) {
    const [closing, setClosing] = useState(false);
    const form = useForm({ note: '' });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/tiket/${nomor}/tinjau-ulang`, { preserveScroll: true });
    };

    return (
        <section
            role="status"
            data-tour="tiketdetail.tinjau"
            className="mb-6 rounded-xl border border-[var(--adm-warning)]/40 bg-[var(--adm-warning-soft,#fdf3e1)] p-4 text-[var(--adm-text)] sm:p-5"
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                    <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />
                    <div>
                        <p className="font-semibold">Perlu tinjau ulang · {tinjau.alasan}</p>
                        <p className="mt-0.5 text-sm text-[var(--adm-text-2)]">
                            Ditandai {formatDateTime(tinjau.diminta)} dari survei kepuasan. Buka kembali tiket lewat Tindak lanjut → Diproses, atau
                            tutup tinjauan bila penanganan sudah tepat.
                        </p>
                    </div>
                </div>
                {canEdit && !closing && (
                    <Button
                        type="button"
                        variant="outline"
                        className="h-9 shrink-0 bg-[var(--acd-surface,#fff)]"
                        onClick={() => setClosing(true)}
                        data-tour="tiketdetail.tinjau-tandai"
                    >
                        Tandai sudah ditinjau
                    </Button>
                )}
            </div>
            {closing && (
                <form onSubmit={submit} className="mt-4 space-y-2 sm:pl-8">
                    <Label htmlFor="catatan-tinjau" className="text-[13px] font-semibold">
                        Catatan internal (opsional)
                    </Label>
                    <Textarea
                        id="catatan-tinjau"
                        value={form.data.note}
                        onChange={(e) => form.setData('note', e.target.value)}
                        placeholder="Mis. sudah dikonfirmasi ke pelapor lewat telepon, penanganan sesuai."
                        className="bg-[var(--acd-surface,#fff)]"
                    />
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" className="h-9" onClick={() => setClosing(false)}>
                            Batal
                        </Button>
                        <Button type="submit" className="h-9" disabled={form.processing}>
                            Tutup tinjauan
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
}

function SurveiPanel({ survei, tinjau }: { survei: Survei; tinjau: Tinjau | null }) {
    if (survei.versi === 1) {
        return (
            <Panel title="Survei kepuasan" data-tour="tiketdetail.survei">
                <p className="text-sm text-[var(--adm-text-2)]">Survei format lama (bintang 1–5), tidak dihitung dalam indeks SKM.</p>
                <p className="mt-2 text-[15px] font-semibold text-[var(--adm-text)]">{survei.rating ?? '—'} dari 5 bintang</p>
                {survei.komentar && <p className="mt-1 text-sm whitespace-pre-line text-[var(--adm-text)]">“{survei.komentar}”</p>}
                <p className="mt-2 text-xs text-[var(--adm-text-3)]">Dikirim {formatDateTime(survei.dikirim)}</p>
            </Panel>
        );
    }

    return (
        <Panel title="Survei kepuasan" data-tour="tiketdetail.survei">
            {!survei.resmi && (
                <p className="mb-3 text-sm text-[var(--adm-text-2)]">Kuesioner versi lama (sebelum 9 unsur SKM resmi), tidak dihitung dalam IKM.</p>
            )}
            <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div>
                    <p className="text-xs font-medium text-[var(--adm-text-3)]">
                        {survei.resmi ? 'IKM 9 unsur SKM (25–100)' : 'Indeks kuesioner lama (25–100)'}
                    </p>
                    <p className="text-2xl font-semibold text-[var(--adm-text)] tabular-nums">
                        {survei.indeks?.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? '—'}
                        {survei.mutu && (
                            <span className="ml-2 text-sm font-semibold text-[var(--adm-text-2)]">
                                {survei.mutu.huruf} · {survei.mutu.mutu}
                            </span>
                        )}
                    </p>
                </div>
                <dl className="flex flex-wrap gap-x-6 gap-y-2">
                    <Item label="Kepuasan keseluruhan">{survei.keseluruhan.jawaban ?? '—'}</Item>
                    <Item label="Masalah teratasi">{survei.teratasi ?? '—'}</Item>
                    <Item label="Menggunakan kembali">{survei.kembali.jawaban ?? '—'}</Item>
                </dl>
            </div>
            <table className="mt-5 w-full text-sm">
                <caption className="sr-only">Jawaban per unsur, skala 1 sampai 4</caption>
                <thead>
                    <tr className="border-b border-[var(--adm-border)] text-left text-xs text-[var(--adm-text-3)]">
                        <th className="py-2 font-medium">{survei.resmi ? 'Unsur' : 'Aspek'}</th>
                        <th className="py-2 font-medium">Jawaban</th>
                        <th className="py-2 text-right font-medium">Nilai</th>
                    </tr>
                </thead>
                <tbody>
                    {survei.aspek.map((a) => (
                        <tr key={a.aspek} className="border-b border-[var(--adm-border)] last:border-0">
                            <td className="py-2 pr-3 text-[var(--adm-text-2)]">
                                {a.kode && <span className="mr-1.5 font-semibold tabular-nums">{a.kode}</span>}
                                {a.aspek}
                            </td>
                            <td className="py-2 pr-3 text-[var(--adm-text)]">{a.jawaban ?? '—'}</td>
                            <td
                                className={cn(
                                    'py-2 text-right font-semibold tabular-nums',
                                    a.nilai !== null && a.nilai <= 2 ? 'text-[var(--adm-danger)]' : 'text-[var(--adm-text)]',
                                )}
                            >
                                {a.nilai ?? '—'}/4
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {(survei.baik || survei.perbaikan) && (
                <dl className="mt-5 space-y-3 text-sm">
                    {survei.baik && (
                        <div>
                            <dt className="text-xs font-medium text-[var(--adm-text-3)]">Yang sudah baik</dt>
                            <dd className="mt-0.5 whitespace-pre-line text-[var(--adm-text)]">{survei.baik}</dd>
                        </div>
                    )}
                    {survei.perbaikan && (
                        <div>
                            <dt className="text-xs font-medium text-[var(--adm-text-3)]">Yang perlu diperbaiki</dt>
                            <dd className="mt-0.5 whitespace-pre-line text-[var(--adm-text)]">{survei.perbaikan}</dd>
                        </div>
                    )}
                </dl>
            )}
            <p className="mt-4 text-xs text-[var(--adm-text-3)]">
                Dikirim {formatDateTime(survei.dikirim)}
                {Object.keys(survei.profil).length > 0 && ` · ${Object.values(survei.profil).join(' · ')}`}
                {tinjau &&
                    !tinjau.perlu &&
                    tinjau.ditinjau &&
                    ` · Tinjau ulang ditutup ${formatDateTime(tinjau.ditinjau)} oleh ${tinjau.oleh ?? 'petugas'}`}
            </p>
        </Panel>
    );
}

function Panel({ title, count, children, ...rest }: { title: string; count?: number; children: ReactNode; 'data-tour'?: string }) {
    return (
        <section {...rest} className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
            <h2 className="flex items-center gap-2 border-b border-[var(--adm-border)] px-5 py-3.5 text-[15px] font-semibold text-[var(--adm-text)]">
                {title}
                {count !== undefined && count > 0 && (
                    <span className="rounded-full bg-[var(--adm-surface-2)] px-1.5 text-xs font-semibold text-[var(--adm-text-2)] tabular-nums">
                        {count}
                    </span>
                )}
            </h2>
            <div className="p-5">{children}</div>
        </section>
    );
}

function Summary({ label, children, ...rest }: { label: string; children: ReactNode; 'data-tour'?: string }) {
    return (
        <div
            {...rest}
            className="border-[var(--adm-border)] px-5 py-4 lg:[&:not(:last-child)]:border-r [&:nth-child(-n+2)]:border-b lg:[&:nth-child(-n+2)]:border-b-0 [&:nth-child(odd)]:border-r"
        >
            <dt className="mb-1.5 text-xs font-medium text-[var(--adm-text-3)]">{label}</dt>
            <dd className="text-sm">{children}</dd>
        </div>
    );
}

function Item({
    label,
    value,
    mono,
    wide,
    children,
    ...rest
}: {
    label: string;
    value?: string | null;
    mono?: boolean;
    wide?: boolean;
    children?: ReactNode;
    'data-tour'?: string;
}) {
    return (
        <div {...rest} className={cn('min-w-0', wide && 'sm:col-span-2')}>
            <dt className="text-xs text-[var(--adm-text-3)]">{label}</dt>
            <dd className={cn('mt-0.5 text-sm break-words text-[var(--adm-text)]', mono && 'font-mono')}>{children ?? (value || '—')}</dd>
        </div>
    );
}

/** Nilai yang sering disalin petugas (kode akses lacak untuk pelapor). */
function CopyValue({ value }: { value: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <span className="flex items-center gap-2">
            <code className="truncate rounded bg-[var(--adm-surface-2)] px-1.5 py-0.5 font-mono text-[13px]">{value}</code>
            <button
                type="button"
                onClick={() => {
                    void navigator.clipboard?.writeText(value).then(() => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                    });
                }}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--acd-link,var(--adm-primary))] hover:bg-[var(--adm-surface-2)]"
                aria-label="Salin kode akses lacak"
            >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span aria-live="polite">{copied ? 'Tersalin' : 'Salin'}</span>
            </button>
        </span>
    );
}
