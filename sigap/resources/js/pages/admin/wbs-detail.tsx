import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout, { Pill } from '@/layouts/admin-layout';
import { formatDate, formatDateTime } from '@/lib/admin-format';
import { cn } from '@/lib/utils';
import { Link, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Check,
    Copy,
    Download,
    EyeOff,
    FileText,
    KeyRound,
    Lock,
    MessageSquareText,
    Paperclip,
    UserRound,
    type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

type Opsi = { value: string; label: string };
type JenisRiwayat = 'dibuat' | 'status' | 'catatan_internal' | 'pesan_petugas' | 'pesan_pelapor' | 'penelaah';

interface Riwayat {
    id: number;
    waktu: string;
    jenis: JenisRiwayat;
    judul: string;
    isi: string | null;
    oleh: string | null;
    berkas: { id: number; nama: string; url: string }[];
}

interface Laporan {
    nomor: string;
    judul: string;
    jenis: Opsi;
    status: Opsi;
    hasil: Opsi | null;
    /** Label sumber laporan. */
    sumber: string;
    dibuat: string;
    diperbarui: string;
    ditutup: string | null;
    uraian: string;
    terlapor: { nama: string; jabatan: string | null; unit: string | null; pihak_lain: string | null };
    kejadian: {
        waktu: string | null;
        waktu_keterangan: string | null;
        provinsi: string | null;
        lokasi: string;
        /** Label (Ya / Tidak / Tidak tahu). */
        masih_berlangsung: string | null;
        nilai_kerugian: number | null;
        saksi: string | null;
        sudah_dilaporkan: string | null;
    };
    bukti: { id: number; nama: string; ukuran: number; url: string }[];
    keterangan_bukti: string | null;
    pelapor: {
        anonim: boolean;
        /** true untuk tingkat Lihat: identitas tidak dikirim server. */
        disamarkan: boolean;
        nama: string | null;
        status: string | null;
        nik: string | null;
        email: string | null;
        telepon: string | null;
    };
    penelaah: { id: number; name: string } | null;
    riwayat: Riwayat[];
}

interface Props {
    laporan: Laporan;
    can_kelola: boolean;
    /** Status tujuan yang diizinkan; kosong bila laporan sudah ditutup. */
    transisi: Opsi[];
    hasil_opsi: Opsi[];
    penelaah_opsi: { id: number; name: string }[];
    /** Kode akses pelapor, hanya ada tepat setelah laporan dicatat petugas. */
    kode_baru: string | null;
}

type Tone = 'danger' | 'warning' | 'info' | 'success' | 'neutral' | 'primary';

/** Warna tahap laporan WBS (sama dengan halaman daftar). */
const STATUS_TONE: Record<string, Tone> = {
    diterima: 'warning',
    ditelaah: 'info',
    ditindaklanjuti: 'primary',
    selesai: 'success',
    tidak_ditindaklanjuti: 'neutral',
};

/** Status akhir: wajib catatan, dan setelahnya laporan tidak bisa dibuka lagi. */
const STATUS_AKHIR = ['selesai', 'tidak_ditindaklanjuti'];

/** Panjang minimal pesan atau catatan (sama dengan aturan server). */
const MIN_PESAN = 5;

/** Tampilan tiap jenis riwayat: siapa yang bisa membacanya harus langsung terlihat. */
const RIWAYAT_GAYA: Record<JenisRiwayat, { dot: string; kotak?: string; tag?: string; Icon?: LucideIcon }> = {
    dibuat: { dot: 'bg-[var(--adm-border-strong)]' },
    status: { dot: 'bg-[var(--adm-primary)]' },
    penelaah: { dot: 'bg-[var(--adm-border-strong)]' },
    catatan_internal: {
        dot: 'bg-[var(--adm-warning)]',
        kotak: 'border-[var(--adm-warning)]/30 bg-[var(--adm-warning-soft)]',
        tag: 'Hanya Inspektorat',
        Icon: Lock,
    },
    pesan_petugas: {
        dot: 'bg-[var(--adm-info)]',
        kotak: 'border-[var(--adm-border)] bg-[var(--adm-surface-2)]',
        tag: 'Terkirim ke pelapor',
        Icon: MessageSquareText,
    },
    pesan_pelapor: {
        dot: 'bg-[var(--adm-success)]',
        kotak: 'border-[var(--adm-info)]/30 bg-[var(--adm-info-soft)]',
        tag: 'Dari pelapor',
        Icon: UserRound,
    },
};

const rupiah = (nilai: number) => `Rp ${nilai.toLocaleString('id-ID')}`;
const ukuran = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/**
 * Detail laporan WBS: ringkasan di atas; isi laporan, bukti, dan riwayat di
 * kiri; tindak lanjut, penelaah, dan pelapor di panel kanan yang menempel
 * saat digulir (layar lebar).
 */
export default function WbsDetail({
    laporan,
    can_kelola: canKelola,
    transisi,
    hasil_opsi: hasilOpsi,
    penelaah_opsi: penelaahOpsi,
    kode_baru: kodeBaru,
}: Props) {
    const base = `/admin/wbs/${laporan.nomor}`;
    const { kejadian, terlapor } = laporan;
    const waktu = [kejadian.waktu ? formatDate(kejadian.waktu) : null, kejadian.waktu_keterangan].filter(Boolean).join(' · ') || null;

    return (
        <AdminLayout
            title={`Laporan ${laporan.nomor}`}
            subtitle={laporan.judul}
            actions={
                <Button asChild variant="outline" className="h-10">
                    <Link href="/admin/wbs">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Semua laporan
                    </Link>
                </Button>
            }
        >
            {kodeBaru && <KodeBaru nomor={laporan.nomor} kode={kodeBaru} />}

            {/* Ringkasan: empat hal yang paling sering dicek petugas. */}
            <dl
                data-tour="wbsdetail.ringkasan"
                className="mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] lg:grid-cols-4"
            >
                <Summary label="Status">
                    <Pill tone={STATUS_TONE[laporan.status.value] ?? 'neutral'}>{laporan.status.label}</Pill>
                    {laporan.hasil && <span className="mt-1 block text-xs text-[var(--adm-text-2)]">Hasil: {laporan.hasil.label}</span>}
                </Summary>
                <Summary label="Jenis pelanggaran">
                    <span className="font-semibold text-[var(--adm-text)]">{laporan.jenis.label}</span>
                </Summary>
                <Summary label="Penelaah">
                    {laporan.penelaah ? (
                        <span className="font-semibold text-[var(--adm-text)]">{laporan.penelaah.name}</span>
                    ) : (
                        <span className="font-semibold text-[var(--adm-warning)]">Belum ada</span>
                    )}
                </Summary>
                <Summary label="Diterima">
                    <span className="font-semibold text-[var(--adm-text)] tabular-nums">{formatDateTime(laporan.dibuat)}</span>
                    <span className="mt-0.5 block text-xs text-[var(--adm-text-3)]">{laporan.sumber}</span>
                </Summary>
            </dl>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
                {/* Kiri: isi laporan, bukti, riwayat */}
                <div className="min-w-0 space-y-6">
                    <Panel title="Uraian" data-tour="wbsdetail.uraian">
                        <p className="text-[15px] leading-relaxed whitespace-pre-line text-[var(--adm-text)]">{laporan.uraian}</p>
                        <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[var(--adm-border)] pt-4 sm:grid-cols-2">
                            <Item label="Diperbarui" value={formatDateTime(laporan.diperbarui)} />
                            {laporan.ditutup && <Item label="Ditutup" value={formatDateTime(laporan.ditutup)} />}
                        </dl>
                    </Panel>

                    <Panel title="Terlapor">
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                            <Item label="Nama" value={terlapor.nama} />
                            <Item label="Jabatan" value={terlapor.jabatan} />
                            <Item label="Unit kerja" value={terlapor.unit} />
                            <Item label="Pihak lain yang terlibat" value={terlapor.pihak_lain} wide={Boolean(terlapor.pihak_lain)} pre />
                        </dl>
                    </Panel>

                    <Panel title="Kejadian">
                        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                            <Item label="Waktu kejadian" value={waktu} />
                            <Item label="Masih berlangsung" value={kejadian.masih_berlangsung} />
                            <Item label="Provinsi" value={kejadian.provinsi} />
                            <Item label="Lokasi" value={kejadian.lokasi} />
                            <Item
                                label="Perkiraan nilai kerugian"
                                value={kejadian.nilai_kerugian === null ? null : rupiah(kejadian.nilai_kerugian)}
                            />
                            <Item label="Saksi" value={kejadian.saksi} wide pre />
                            <Item label="Pernah dilaporkan ke tempat lain" value={kejadian.sudah_dilaporkan} wide pre />
                        </dl>
                    </Panel>

                    <Panel title="Bukti" count={laporan.bukti.length} data-tour="wbsdetail.bukti">
                        {laporan.bukti.length === 0 ? (
                            <p className="text-sm text-[var(--adm-text-2)]">Tidak ada berkas bukti yang dilampirkan saat laporan dibuat.</p>
                        ) : (
                            <>
                                <ul className="divide-y divide-[var(--adm-border)] rounded-lg border border-[var(--adm-border)]">
                                    {laporan.bukti.map((b) => (
                                        <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                                            <FileText className="h-4 w-4 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-[var(--adm-text)]" title={b.nama}>
                                                    {b.nama}
                                                </span>
                                                <span className="block text-xs text-[var(--adm-text-3)] tabular-nums">{ukuran(b.ukuran)}</span>
                                            </span>
                                            <Button asChild variant="outline" size="sm" className="h-8 shrink-0">
                                                <a href={b.url} aria-label={`Unduh ${b.nama}`}>
                                                    <Download className="h-4 w-4" aria-hidden="true" /> Unduh
                                                </a>
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-2 text-xs text-[var(--adm-text-3)]">Setiap unduhan tercatat di Log Aktivitas.</p>
                            </>
                        )}
                        {laporan.keterangan_bukti && (
                            <dl className="mt-4 border-t border-[var(--adm-border)] pt-4">
                                <Item label="Keterangan bukti" value={laporan.keterangan_bukti} pre />
                            </dl>
                        )}
                    </Panel>

                    <Panel title="Riwayat" count={laporan.riwayat.length} data-tour="wbsdetail.riwayat">
                        {laporan.riwayat.length === 0 ? (
                            <p className="text-sm text-[var(--adm-text-2)]">Belum ada riwayat.</p>
                        ) : (
                            <ol className="relative space-y-5 border-l border-[var(--adm-border)] pl-4">
                                {laporan.riwayat.map((r) => (
                                    <RiwayatItem key={r.id} item={r} />
                                ))}
                            </ol>
                        )}
                    </Panel>
                </div>

                {/* Kanan: tindak lanjut, penelaah, pelapor (menempel di layar lebar) */}
                <aside className="space-y-6 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-112px)] lg:overflow-y-auto lg:pr-1">
                    <Panel title={canKelola ? 'Ubah status' : 'Tindak lanjut'} data-tour="wbsdetail.status">
                        {!canKelola ? (
                            <p className="text-sm text-[var(--adm-text-2)]">
                                Anda hanya dapat melihat laporan ini. Menelaah, mengubah status, dan membalas pelapor butuh akses Kelola.
                            </p>
                        ) : transisi.length === 0 ? (
                            <p className="text-sm text-[var(--adm-text-2)]">
                                Laporan sudah ditutup dengan status {laporan.status.label}. Status tidak dapat diubah lagi.
                            </p>
                        ) : (
                            <StatusForm url={`${base}/status`} transisi={transisi} hasilOpsi={hasilOpsi} />
                        )}
                    </Panel>

                    {canKelola && (
                        <Panel title="Pesan dan catatan" data-tour="wbsdetail.pesan">
                            <PesanForm url={`${base}/pesan`} />
                        </Panel>
                    )}

                    <Panel title="Penelaah" data-tour="wbsdetail.penelaah">
                        {canKelola ? (
                            <PenelaahForm url={`${base}/penelaah`} penelaah={laporan.penelaah} opsi={penelaahOpsi} />
                        ) : laporan.penelaah ? (
                            <p className="text-sm font-semibold text-[var(--adm-text)]">{laporan.penelaah.name}</p>
                        ) : (
                            <p className="text-sm text-[var(--adm-text-2)]">Belum ada penelaah.</p>
                        )}
                    </Panel>

                    <Panel title="Pelapor" data-tour="wbsdetail.pelapor">
                        <Pelapor pelapor={laporan.pelapor} />
                    </Panel>
                </aside>
            </div>
        </AdminLayout>
    );
}

/** Kode akses pelapor untuk laporan yang dicatat petugas. Hanya tampil pada kunjungan ini. */
function KodeBaru({ nomor, kode }: { nomor: string; kode: string }) {
    return (
        <section
            role="status"
            data-tour="wbsdetail.kode-baru"
            className="mb-6 rounded-xl border border-[var(--adm-warning)]/40 bg-[var(--adm-warning-soft)] p-4 text-[var(--adm-text)] sm:p-5"
        >
            <div className="flex gap-3">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">Nomor laporan dan kode akses untuk pelapor</h2>
                    <p className="mt-0.5 text-sm text-[var(--adm-text-2)]">
                        Berikan nomor dan kode ini kepada pelapor. Kode hanya ditampilkan sekali.
                    </p>
                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] px-3.5 py-2.5">
                            <dt className="text-xs text-[var(--adm-text-3)]">Nomor laporan</dt>
                            <dd className="mt-1">
                                <CopyValue value={nomor} label="nomor laporan" large />
                            </dd>
                        </div>
                        <div className="rounded-lg border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] px-3.5 py-2.5">
                            <dt className="text-xs text-[var(--adm-text-3)]">Kode akses</dt>
                            <dd className="mt-1">
                                <CopyValue value={kode} label="kode akses" large />
                            </dd>
                        </div>
                    </dl>
                </div>
            </div>
        </section>
    );
}

function StatusForm({ url, transisi, hasilOpsi }: { url: string; transisi: Opsi[]; hasilOpsi: Opsi[] }) {
    const form = useForm({ status: '', catatan: '', hasil: '', sampaikan: false as boolean });
    const selesai = form.data.status === 'selesai';
    const akhir = STATUS_AKHIR.includes(form.data.status);
    const adaCatatan = form.data.catatan.trim() !== '';
    const siap = Boolean(form.data.status) && (!akhir || adaCatatan) && (!selesai || Boolean(form.data.hasil));

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({
            status: d.status,
            catatan: d.catatan.trim() === '' ? null : d.catatan,
            // Hasil hanya berlaku untuk status Selesai; "sampaikan" butuh catatan.
            hasil: d.status === 'selesai' ? d.hasil : null,
            sampaikan: d.sampaikan && d.catatan.trim() !== '',
        }));
        form.post(url, { preserveScroll: true, onSuccess: () => form.reset() });
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5" data-tour="wbsdetail.status-baru">
                <Label className="text-[13px] font-semibold text-[var(--adm-text)]">Status baru</Label>
                <Select value={form.data.status} onValueChange={(v) => form.setData('status', v)}>
                    <SelectTrigger aria-label="Status baru" aria-invalid={Boolean(form.errors.status)}>
                        <SelectValue placeholder="Pilih status tujuan" />
                    </SelectTrigger>
                    <SelectContent>
                        {transisi.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                                {t.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {form.errors.status && <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.status}</p>}
                {akhir && (
                    <p className="flex items-start gap-1.5 text-xs text-[var(--adm-text)]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />
                        Status ini menutup laporan. Setelah disimpan, status tidak dapat diubah lagi.
                    </p>
                )}
            </div>

            {selesai && (
                <div className="space-y-1.5">
                    <Label className="text-[13px] font-semibold text-[var(--adm-text)]">
                        Hasil <span className="text-[var(--adm-danger)]">*</span>
                    </Label>
                    <Select value={form.data.hasil} onValueChange={(v) => form.setData('hasil', v)}>
                        <SelectTrigger aria-label="Hasil" aria-invalid={Boolean(form.errors.hasil)}>
                            <SelectValue placeholder="Pilih hasil" />
                        </SelectTrigger>
                        <SelectContent>
                            {hasilOpsi.map((h) => (
                                <SelectItem key={h.value} value={h.value}>
                                    {h.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {form.errors.hasil ? (
                        <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.hasil}</p>
                    ) : (
                        <p className="text-xs text-[var(--adm-text-2)]">Hasil tidak tampil ke pelapor, kecuali Anda sampaikan lewat pesan.</p>
                    )}
                </div>
            )}

            <div className="space-y-1.5" data-tour="wbsdetail.catatan-status">
                <Label htmlFor="wbs-catatan-status" className="text-[13px] font-semibold text-[var(--adm-text)]">
                    {selesai ? 'Catatan hasil' : akhir ? 'Alasan' : 'Catatan (opsional)'}
                    {akhir && <span className="text-[var(--adm-danger)]"> *</span>}
                </Label>
                <Textarea
                    id="wbs-catatan-status"
                    value={form.data.catatan}
                    onChange={(e) => form.setData('catatan', e.target.value)}
                    rows={3}
                    required={akhir}
                    aria-invalid={Boolean(form.errors.catatan)}
                    aria-describedby="wbs-catatan-status-hint"
                />
                {form.errors.catatan && <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.catatan}</p>}
                <label
                    data-tour="wbsdetail.sampaikan"
                    className={cn('flex items-start gap-2 pt-1 text-sm text-[var(--adm-text)]', !adaCatatan && 'opacity-60')}
                >
                    <input
                        type="checkbox"
                        checked={form.data.sampaikan && adaCatatan}
                        disabled={!adaCatatan}
                        onChange={(e) => form.setData('sampaikan', e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--adm-primary)]"
                    />
                    Sampaikan catatan ini ke pelapor
                </label>
                <p id="wbs-catatan-status-hint" className="text-xs text-[var(--adm-text-2)]">
                    {form.data.sampaikan && adaCatatan
                        ? 'Pelapor akan membaca catatan ini di halaman Pantau Laporan.'
                        : 'Catatan hanya terlihat oleh Inspektorat. Pelapor tetap melihat status barunya.'}
                </p>
            </div>

            <Button type="submit" disabled={form.processing || !siap} className="w-full" data-tour="wbsdetail.simpan-status">
                Simpan status
            </Button>
        </form>
    );
}

function PesanForm({ url }: { url: string }) {
    // Bawaan catatan internal: pesan ke pelapor harus dipilih dengan sadar.
    const form = useForm({ isi: '', tujuan: 'internal' as 'pelapor' | 'internal' });
    const kePelapor = form.data.tujuan === 'pelapor';
    const panjang = form.data.isi.trim().length;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(url, { preserveScroll: true, onSuccess: () => form.reset('isi') });
    };

    return (
        <form onSubmit={submit}>
            <div
                className="grid grid-cols-2 rounded-lg border border-[var(--adm-border)] p-0.5"
                role="group"
                aria-label="Tujuan tulisan"
                data-tour="wbsdetail.tujuan"
            >
                {(
                    [
                        { tujuan: 'internal', label: 'Catatan internal', Icon: Lock },
                        { tujuan: 'pelapor', label: 'Pesan ke pelapor', Icon: MessageSquareText },
                    ] as const
                ).map(({ tujuan, label, Icon }) => (
                    <button
                        key={tujuan}
                        type="button"
                        aria-pressed={form.data.tujuan === tujuan}
                        onClick={() => form.setData('tujuan', tujuan)}
                        className={cn(
                            'inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-colors',
                            form.data.tujuan === tujuan
                                ? 'bg-[var(--adm-primary)] text-white'
                                : 'text-[var(--adm-text-2)] hover:text-[var(--adm-text)]',
                        )}
                    >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {label}
                    </button>
                ))}
            </div>
            {form.errors.tujuan && <p className="mt-1 text-xs font-semibold text-[var(--adm-danger)]">{form.errors.tujuan}</p>}

            <p
                id="wbs-pesan-hint"
                className={cn(
                    'mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs text-[var(--adm-text)]',
                    kePelapor ? 'bg-[var(--adm-warning-soft)]' : 'bg-[var(--adm-surface-2)]',
                )}
            >
                {kePelapor ? (
                    <>
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-warning)]" aria-hidden="true" />
                        <span>Pelapor akan membaca pesan ini di halaman Pantau Laporan. Periksa lagi sebelum mengirim.</span>
                    </>
                ) : (
                    <>
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                        <span>Hanya terlihat oleh Inspektorat. Tidak dikirim ke pelapor.</span>
                    </>
                )}
            </p>

            <Label htmlFor="wbs-pesan-isi" className="sr-only">
                {kePelapor ? 'Isi pesan untuk pelapor' : 'Isi catatan internal'}
            </Label>
            <Textarea
                id="wbs-pesan-isi"
                className="mt-3"
                value={form.data.isi}
                onChange={(e) => form.setData('isi', e.target.value)}
                rows={4}
                maxLength={5000}
                placeholder={kePelapor ? 'Tulis pesan untuk pelapor…' : 'Catatan untuk sesama petugas Inspektorat…'}
                aria-invalid={Boolean(form.errors.isi)}
                aria-describedby="wbs-pesan-hint"
            />
            {form.errors.isi && <p className="mt-1 text-xs font-semibold text-[var(--adm-danger)]">{form.errors.isi}</p>}

            <Button type="submit" disabled={form.processing || panjang < MIN_PESAN} className="mt-3 w-full" data-tour="wbsdetail.kirim-pesan">
                {kePelapor ? 'Kirim ke pelapor' : 'Simpan catatan'}
            </Button>
        </form>
    );
}

/** Nilai pilihan "tanpa penelaah" di Select (Radix tidak menerima string kosong). */
const TANPA_PENELAAH = 'none';

function PenelaahForm({ url, penelaah, opsi }: { url: string; penelaah: Laporan['penelaah']; opsi: { id: number; name: string }[] }) {
    const sekarang = penelaah ? String(penelaah.id) : TANPA_PENELAAH;
    const form = useForm({ user_id: sekarang });
    // Penelaah lama yang sudah tidak berhak tetap ditampilkan, tetapi tidak bisa dipilih ulang.
    const diDaftar = !penelaah || opsi.some((o) => o.id === penelaah.id);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({ user_id: d.user_id === TANPA_PENELAAH ? null : Number(d.user_id) }));
        form.post(url, { preserveScroll: true });
    };

    if (opsi.length === 0 && !penelaah) {
        return <p className="text-sm text-[var(--adm-text-2)]">Belum ada petugas aktif dengan akses Laporan WBS yang bisa ditetapkan.</p>;
    }

    return (
        <form onSubmit={submit} className="space-y-3">
            {penelaah && !diDaftar && (
                <p className="text-xs text-[var(--adm-text-2)]">
                    Penelaah saat ini, {penelaah.name}, sudah tidak aktif atau tidak lagi punya akses Laporan WBS. Pilih penelaah lain.
                </p>
            )}
            <div className="space-y-1.5">
                <Label className="text-[13px] font-semibold text-[var(--adm-text)]">Petugas penelaah</Label>
                <Select value={form.data.user_id} onValueChange={(v) => form.setData('user_id', v)}>
                    <SelectTrigger aria-label="Petugas penelaah" aria-invalid={Boolean(form.errors.user_id)}>
                        <SelectValue placeholder="Pilih penelaah" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={TANPA_PENELAAH}>Belum ada penelaah</SelectItem>
                        {penelaah && !diDaftar && (
                            <SelectItem value={String(penelaah.id)} disabled>
                                {penelaah.name}
                            </SelectItem>
                        )}
                        {opsi.map((o) => (
                            <SelectItem key={o.id} value={String(o.id)}>
                                {o.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {form.errors.user_id ? (
                    <p className="text-xs font-semibold text-[var(--adm-danger)]">{form.errors.user_id}</p>
                ) : (
                    <p className="text-xs text-[var(--adm-text-2)]">Hanya petugas aktif dengan akses Laporan WBS yang bisa dipilih.</p>
                )}
            </div>
            <Button type="submit" variant="outline" disabled={form.processing || form.data.user_id === sekarang} className="w-full">
                Tetapkan penelaah
            </Button>
        </form>
    );
}

function Pelapor({ pelapor }: { pelapor: Laporan['pelapor'] }) {
    const samar = pelapor.disamarkan && (
        <p className="flex items-start gap-2 rounded-lg bg-[var(--adm-surface-2)] px-3 py-2 text-xs text-[var(--adm-text)]">
            <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
            <span>Identitas disamarkan. Hanya petugas dengan akses Kelola yang dapat melihatnya.</span>
        </p>
    );

    if (pelapor.anonim) {
        return (
            <div className="space-y-3">
                <p className="text-sm font-semibold text-[var(--adm-text)]">Pelapor memilih tanpa identitas</p>
                {pelapor.email && (
                    <dl>
                        <Item label="Email untuk kabar pembaruan" value={pelapor.email} />
                    </dl>
                )}
                {samar}
            </div>
        );
    }

    if (pelapor.disamarkan) {
        return (
            <div className="space-y-3">
                {samar}
                {pelapor.status && (
                    <dl>
                        <Item label="Status pelapor" value={pelapor.status} />
                    </dl>
                )}
            </div>
        );
    }

    return (
        <dl className="space-y-3">
            <Item label="Nama" value={pelapor.nama} />
            <Item label="Status pelapor" value={pelapor.status} />
            {pelapor.nik && <Item label="NIK" value={pelapor.nik} mono />}
            <Item label="Email" value={pelapor.email} />
            <Item label="Telepon" value={pelapor.telepon} />
        </dl>
    );
}

function RiwayatItem({ item }: { item: Riwayat }) {
    const gaya = RIWAYAT_GAYA[item.jenis] ?? RIWAYAT_GAYA.dibuat;
    const Icon = gaya.Icon;
    const oleh = item.oleh ?? (item.jenis === 'pesan_pelapor' ? 'Pelapor' : null);

    return (
        <li className="relative">
            <span
                className={cn('absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-[var(--acd-surface,#fff)]', gaya.dot)}
                aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="text-sm font-semibold text-[var(--adm-text)]">{item.judul}</p>
                {gaya.tag && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--adm-border-strong)] px-2 py-px text-[11px] font-medium text-[var(--adm-text-2)]">
                        {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
                        {gaya.tag}
                    </span>
                )}
            </div>
            {item.isi &&
                (gaya.kotak ? (
                    <p className={cn('mt-1.5 rounded-lg border p-3 text-sm whitespace-pre-line text-[var(--adm-text)]', gaya.kotak)}>{item.isi}</p>
                ) : (
                    <p className="mt-0.5 text-[13px] whitespace-pre-line text-[var(--adm-text-2)]">{item.isi}</p>
                ))}
            {item.berkas.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Berkas terlampir">
                    {item.berkas.map((b) => (
                        <li key={b.id}>
                            <a
                                href={b.url}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--adm-border)] px-2 py-1 text-xs font-medium text-[var(--acd-link,var(--adm-primary))] hover:bg-[var(--adm-surface-2)]"
                            >
                                <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{b.nama}</span>
                                <span className="sr-only">(unduh)</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
            <p className="mt-1 text-xs text-[var(--adm-text-3)]">
                {oleh ? `${oleh} · ` : ''}
                {formatDateTime(item.waktu)}
            </p>
        </li>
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

function Summary({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="border-[var(--adm-border)] px-5 py-4 lg:[&:not(:last-child)]:border-r [&:nth-child(-n+2)]:border-b lg:[&:nth-child(-n+2)]:border-b-0 [&:nth-child(odd)]:border-r">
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
    pre,
}: {
    label: string;
    value?: string | null;
    mono?: boolean;
    wide?: boolean;
    /** Pertahankan baris baru pada isian panjang. */
    pre?: boolean;
}) {
    return (
        <div className={cn('min-w-0', wide && 'sm:col-span-2')}>
            <dt className="text-xs text-[var(--adm-text-3)]">{label}</dt>
            <dd className={cn('mt-0.5 text-sm break-words text-[var(--adm-text)]', mono && 'font-mono', pre && 'whitespace-pre-line')}>
                {value || '—'}
            </dd>
        </div>
    );
}

/** Nilai yang disalin petugas untuk diberikan ke pelapor. */
function CopyValue({ value, label, large }: { value: string; label: string; large?: boolean }) {
    const [copied, setCopied] = useState(false);
    return (
        <span className="flex items-center justify-between gap-2">
            <code className={cn('truncate font-mono font-semibold text-[var(--adm-text)]', large ? 'text-base tracking-wide' : 'text-[13px]')}>
                {value}
            </code>
            <button
                type="button"
                onClick={() => {
                    void navigator.clipboard?.writeText(value).then(() => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                    });
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--adm-border)] px-2.5 text-xs font-medium text-[var(--acd-link,var(--adm-primary))] hover:bg-[var(--adm-surface-2)]"
                aria-label={`Salin ${label}`}
            >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span aria-live="polite">{copied ? 'Tersalin' : 'Salin'}</span>
            </button>
        </span>
    );
}
