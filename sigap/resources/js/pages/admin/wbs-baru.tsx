import { galatBerkas, pilahBerkas } from '@/components/sigap/wbs-berkas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { Link, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    AtSign,
    Check,
    Circle,
    FileText,
    Forward,
    Inbox,
    LoaderCircle,
    Mail,
    Paperclip,
    Phone,
    Upload,
    Users,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

interface Opsi {
    value: string;
    label: string;
}

interface Props {
    jenis: Opsi[];
    /** Nama unit aktif, ditambah pilihan "Lainnya / tidak tahu". */
    units: string[];
    provinsi: string[];
    status_pelapor: Opsi[];
    maks_berkas: number;
    maks_mb: number;
    /** Cara laporan diterima petugas (tanpa formulir web). */
    sumber: Opsi[];
}

const SUMBER_ICON: Record<string, LucideIcon> = {
    surat: Mail,
    tatap_muka: Users,
    telepon: Phone,
    email: AtSign,
    limpahan: Forward,
};

const BERLANGSUNG: Opsi[] = [
    { value: 'ya', label: 'Ya' },
    { value: 'tidak', label: 'Tidak' },
    { value: 'tidak_tahu', label: 'Tidak tahu' },
];

const CARA_LAPOR = [
    {
        anonim: false,
        label: 'Dengan identitas',
        desc: 'Pelapor menyebutkan namanya. Identitas hanya terlihat oleh petugas dengan akses Kelola.',
    },
    {
        anonim: true,
        label: 'Tanpa identitas (anonim)',
        desc: 'Nama, NIK, dan nomor telepon tidak dicatat.',
    },
];

/** Batas isian mengikuti aturan server (docs/SPEC-WBS.md §5). */
const MIN_JUDUL = 10;
const MIN_URAIAN = 50;

const hariIni = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ukuran = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const toggleClass = (on: boolean) =>
    cn(
        'flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-[13.5px] font-medium transition-colors',
        on
            ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]'
            : 'border-[var(--adm-border)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)] hover:text-[var(--adm-text)]',
    );

/**
 * Petugas Inspektorat mencatat laporan WBS yang diterima di luar formulir web
 * (surat, tatap muka, telepon, email, limpahan). Isian dan urutannya sama
 * dengan formulir publik, ditambah sumber laporan.
 */
export default function WbsBaru({ jenis, units, provinsi, status_pelapor: statusPelapor, maks_berkas: maksBerkas, maks_mb: maksMb, sumber }: Props) {
    const { auth } = usePage<SharedData>().props;
    const { data, setData, post, transform, processing, errors, progress } = useForm({
        sumber: '',
        jenis_pelanggaran: '',
        judul: '',
        terlapor_nama: '',
        terlapor_jabatan: '',
        terlapor_unit: '',
        pihak_lain: '',
        uraian: '',
        waktu_kejadian: '',
        waktu_keterangan: '',
        provinsi: '',
        lokasi: '',
        masih_berlangsung: '',
        nilai_kerugian: '',
        saksi: '',
        sudah_dilaporkan: '',
        bukti: [] as File[],
        keterangan_bukti: '',
        // Sengaja tanpa pilihan bawaan: petugas menanyakan dulu ke pelapor.
        anonim: null as boolean | null,
        pelapor_nama: '',
        pelapor_status: '',
        pelapor_nik: '',
        pelapor_email: '',
        pelapor_telepon: '',
    });
    const err = errors as Partial<Record<string, string>>;
    const galatBukti = galatBerkas(err);
    const [buktiDitolak, setBuktiDitolak] = useState<string[]>([]);
    const pesanBukti = [...new Set([...buktiDitolak, ...galatBukti])];
    const buktiPenuh = data.bukti.length >= maksBerkas;

    const tambahBukti = (list: FileList | null) => {
        if (!list || list.length === 0) return;
        const hasil = pilahBerkas(data.bukti, Array.from(list), maksBerkas, maksMb);
        setBuktiDitolak(hasil.ditolak);
        setData('bukti', hasil.berkas);
    };
    const hapusBukti = (index: number) => {
        setBuktiDitolak([]);
        setData(
            'bukti',
            data.bukti.filter((_, i) => i !== index),
        );
    };

    const judulLen = data.judul.trim().length;
    const uraianLen = data.uraian.trim().length;
    const kerugian = data.nilai_kerugian ? `Rp ${Number(data.nilai_kerugian).toLocaleString('id-ID')}` : null;
    const checklist: { label: string; done: boolean }[] = [
        { label: 'Sumber laporan', done: Boolean(data.sumber) },
        { label: 'Jenis pelanggaran', done: Boolean(data.jenis_pelanggaran) },
        { label: 'Judul laporan', done: judulLen >= MIN_JUDUL },
        { label: 'Pihak yang dilaporkan', done: data.terlapor_nama.trim() !== '' },
        { label: 'Uraian kejadian', done: uraianLen >= MIN_URAIAN },
        { label: 'Waktu kejadian', done: Boolean(data.waktu_kejadian) || data.waktu_keterangan.trim() !== '' },
        { label: 'Lokasi kejadian', done: data.lokasi.trim() !== '' },
        { label: 'Identitas pelapor', done: data.anonim === true || (data.anonim === false && data.pelapor_nama.trim() !== '') },
    ];
    const missing = checklist.filter((c) => !c.done).length;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        transform((form) => {
            const anonim = form.anonim === true;
            return {
                ...form,
                anonim,
                // Isian yang disembunyikan saat anonim tidak ikut terkirim.
                pelapor_nama: anonim ? '' : form.pelapor_nama,
                pelapor_status: anonim ? '' : form.pelapor_status,
                pelapor_nik: anonim ? '' : form.pelapor_nik,
                pelapor_telepon: anonim ? '' : form.pelapor_telepon,
            };
        });
        post('/admin/wbs', { forceFormData: true, preserveScroll: true });
    };

    return (
        <AdminLayout
            title="Catat Laporan WBS"
            subtitle="Untuk laporan yang diterima lewat surat, tatap muka, telepon, email, atau limpahan instansi lain. Isi sesuai keterangan pelapor."
            actions={
                <Button asChild variant="outline" className="h-10">
                    <Link href="/admin/wbs">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Semua laporan
                    </Link>
                </Button>
            }
        >
            <form onSubmit={submit} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0 space-y-6">
                    <Step no={1} title="Sumber laporan" hint="Lewat apa laporan ini diterima?" data-tour="wbsbaru.sumber">
                        <fieldset className="@container">
                            <legend className="sr-only">Sumber laporan</legend>
                            <div className="grid grid-cols-2 gap-2 @xl:grid-cols-3">
                                {sumber.map((s) => {
                                    const Icon = SUMBER_ICON[s.value] ?? Inbox;
                                    const on = data.sumber === s.value;
                                    return (
                                        <button
                                            key={s.value}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => setData('sumber', s.value)}
                                            className={toggleClass(on)}
                                        >
                                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            <span className="truncate">{s.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                        <FieldError message={err.sumber} />
                    </Step>

                    <Step no={2} title="Apa yang dilaporkan" hint="Jenis pelanggaran dan judul singkat." data-tour="wbsbaru.apa">
                        <div className="grid grid-cols-1 gap-4">
                            <Field label="Jenis pelanggaran" required error={err.jenis_pelanggaran}>
                                <Select value={data.jenis_pelanggaran} onValueChange={(v) => setData('jenis_pelanggaran', v)}>
                                    <SelectTrigger aria-label="Jenis pelanggaran" aria-invalid={Boolean(err.jenis_pelanggaran)}>
                                        <SelectValue placeholder="Pilih jenis pelanggaran" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {jenis.map((j) => (
                                            <SelectItem key={j.value} value={j.value}>
                                                {j.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label="Judul laporan"
                                required
                                error={err.judul}
                                hint={`Ringkas saja, ${MIN_JUDUL} sampai 150 karakter · ${judulLen} karakter`}
                            >
                                <Input
                                    value={data.judul}
                                    onChange={(e) => setData('judul', e.target.value)}
                                    maxLength={150}
                                    placeholder="Mis. Pungutan saat pengurusan sertifikat lahan"
                                />
                            </Field>
                        </div>
                    </Step>

                    <Step no={3} title="Siapa yang dilaporkan" hint="Isi sejauh yang diketahui pelapor." data-tour="wbsbaru.terlapor">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field
                                label="Nama pihak yang dilaporkan"
                                required
                                error={err.terlapor_nama}
                                hint="Bila nama tidak diketahui, tulis jabatan atau ciri yang diketahui."
                                className="sm:col-span-2"
                            >
                                <Input value={data.terlapor_nama} onChange={(e) => setData('terlapor_nama', e.target.value)} maxLength={150} />
                            </Field>
                            <Field label="Jabatan" error={err.terlapor_jabatan}>
                                <Input
                                    value={data.terlapor_jabatan}
                                    onChange={(e) => setData('terlapor_jabatan', e.target.value)}
                                    maxLength={150}
                                    placeholder="Mis. Kepala seksi, petugas loket"
                                />
                            </Field>
                            <Field label="Unit kerja" error={err.terlapor_unit}>
                                <Select value={data.terlapor_unit} onValueChange={(v) => setData('terlapor_unit', v)}>
                                    <SelectTrigger aria-label="Unit kerja" aria-invalid={Boolean(err.terlapor_unit)}>
                                        <SelectValue placeholder="Pilih unit kerja" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {units.map((u) => (
                                            <SelectItem key={u} value={u}>
                                                {u}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label="Pihak lain yang terlibat"
                                error={err.pihak_lain}
                                hint="Nama atau jabatan orang lain yang ikut terlibat, bila ada."
                                className="sm:col-span-2"
                            >
                                <Textarea value={data.pihak_lain} onChange={(e) => setData('pihak_lain', e.target.value)} rows={2} maxLength={500} />
                            </Field>
                        </div>
                    </Step>

                    <Step no={4} title="Kejadian" hint="Semakin rinci, semakin mudah laporan ditelaah." data-tour="wbsbaru.kejadian">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field
                                label="Uraian kejadian"
                                required
                                error={err.uraian}
                                hint={`Apa yang terjadi, siapa yang terlibat, kapan, di mana, dan bagaimana. Minimal ${MIN_URAIAN} karakter · ${uraianLen} karakter`}
                                className="sm:col-span-2"
                            >
                                <Textarea value={data.uraian} onChange={(e) => setData('uraian', e.target.value)} rows={7} maxLength={10000} />
                            </Field>

                            <fieldset className="min-w-0 sm:col-span-2">
                                <legend className="text-[13px] font-semibold text-[var(--adm-text)]">
                                    Waktu kejadian <span className="text-[var(--adm-danger)]">*</span>
                                </legend>
                                <p className="mt-0.5 mb-2 text-xs text-[var(--adm-text-2)]">
                                    Isi salah satu: tanggal bila diketahui pasti, atau keterangan waktu bila hanya perkiraan.
                                </p>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field label="Tanggal kejadian" error={err.waktu_kejadian}>
                                        <Input
                                            type="date"
                                            value={data.waktu_kejadian}
                                            max={hariIni()}
                                            onChange={(e) => setData('waktu_kejadian', e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Keterangan waktu" error={err.waktu_keterangan}>
                                        <Input
                                            value={data.waktu_keterangan}
                                            onChange={(e) => setData('waktu_keterangan', e.target.value)}
                                            maxLength={150}
                                            placeholder="Mis. sekitar awal Maret 2026"
                                        />
                                    </Field>
                                </div>
                            </fieldset>

                            <Field label="Provinsi" error={err.provinsi}>
                                <Select value={data.provinsi} onValueChange={(v) => setData('provinsi', v)}>
                                    <SelectTrigger aria-label="Provinsi" aria-invalid={Boolean(err.provinsi)}>
                                        <SelectValue placeholder="Pilih provinsi" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {provinsi.map((p) => (
                                            <SelectItem key={p} value={p}>
                                                {p}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Lokasi kejadian" required error={err.lokasi}>
                                <Input
                                    value={data.lokasi}
                                    onChange={(e) => setData('lokasi', e.target.value)}
                                    maxLength={255}
                                    placeholder="Mis. kantor, ruang layanan, atau nama kawasan"
                                />
                            </Field>

                            <fieldset className="min-w-0 sm:col-span-2">
                                <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                                    Apakah kejadian ini masih berlangsung?
                                </legend>
                                <div className="flex flex-wrap gap-2">
                                    {BERLANGSUNG.map((o) => {
                                        const on = data.masih_berlangsung === o.value;
                                        return (
                                            <button
                                                key={o.value}
                                                type="button"
                                                aria-pressed={on}
                                                // Klik lagi untuk mengosongkan: isian ini tidak wajib.
                                                onClick={() => setData('masih_berlangsung', on ? '' : o.value)}
                                                className={cn(toggleClass(on), 'h-10 px-4')}
                                            >
                                                {o.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <FieldError message={err.masih_berlangsung} />
                            </fieldset>

                            <Field
                                label="Perkiraan nilai kerugian (rupiah)"
                                error={err.nilai_kerugian}
                                hint={kerugian ? `Terbaca sebagai ${kerugian}.` : 'Angka saja tanpa titik, mis. 1500000. Kosongkan bila tidak tahu.'}
                            >
                                <Input
                                    value={data.nilai_kerugian}
                                    onChange={(e) => setData('nilai_kerugian', e.target.value.replace(/\D/g, '').slice(0, 15))}
                                    inputMode="numeric"
                                    placeholder="1500000"
                                />
                            </Field>
                            <Field label="Saksi" error={err.saksi} hint="Nama atau jabatan orang yang mengetahui kejadian ini, bila ada.">
                                <Textarea value={data.saksi} onChange={(e) => setData('saksi', e.target.value)} rows={2} maxLength={1000} />
                            </Field>
                            <Field
                                label="Pernah dilaporkan ke tempat lain?"
                                error={err.sudah_dilaporkan}
                                hint="Bila pernah, sebutkan ke mana dan kapan."
                                className="sm:col-span-2"
                            >
                                <Textarea
                                    value={data.sudah_dilaporkan}
                                    onChange={(e) => setData('sudah_dilaporkan', e.target.value)}
                                    rows={2}
                                    maxLength={500}
                                />
                            </Field>
                        </div>
                    </Step>

                    <Step no={5} title="Bukti" hint="Tidak wajib. Pindai atau foto dokumen yang diserahkan pelapor." data-tour="wbsbaru.bukti">
                        <p id="wbs-bukti-label" className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                            Berkas bukti
                        </p>
                        {data.bukti.length > 0 && (
                            <ul
                                className="mb-2 divide-y divide-[var(--adm-border)] rounded-lg border border-[var(--adm-border)]"
                                aria-label="Berkas terpilih"
                            >
                                {data.bukti.map((file, i) => (
                                    <li key={`${file.name}-${file.size}-${file.lastModified}`} className="flex items-center gap-3 px-3 py-2">
                                        {file.type === 'application/pdf' ? (
                                            <FileText className="h-4 w-4 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                        ) : (
                                            <Paperclip className="h-4 w-4 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                        )}
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-[var(--adm-text)]">{file.name}</span>
                                            <span className="block text-xs text-[var(--adm-text-3)] tabular-nums">{ukuran(file.size)}</span>
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 shrink-0 text-[var(--adm-text-2)] hover:text-[var(--adm-danger)]"
                                            onClick={() => hapusBukti(i)}
                                            aria-label={`Hapus berkas ${file.name}`}
                                        >
                                            <X className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {!buktiPenuh && (
                            <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-[var(--adm-border-strong)] bg-[var(--adm-surface-2)] px-4 py-4 transition-colors focus-within:border-[var(--adm-primary)] hover:border-[var(--adm-primary)]">
                                <Upload className="h-5 w-5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                                <span className="min-w-0 flex-1 text-sm font-medium text-[var(--adm-text)]">
                                    {data.bukti.length > 0 ? 'Tambah berkas lain' : 'Pilih berkas foto atau PDF'}
                                </span>
                                <input
                                    type="file"
                                    multiple
                                    accept=".jpg,.jpeg,.png,.pdf"
                                    className="sr-only"
                                    aria-labelledby="wbs-bukti-label"
                                    aria-describedby="wbs-bukti-hint"
                                    onChange={(e) => {
                                        tambahBukti(e.target.files);
                                        // Kosongkan agar berkas yang sama bisa dipilih lagi setelah dihapus.
                                        e.target.value = '';
                                    }}
                                />
                            </label>
                        )}
                        <p id="wbs-bukti-hint" className="mt-2 text-xs text-[var(--adm-text-2)]">
                            JPG, PNG, atau PDF. Paling banyak {maksBerkas} berkas, masing-masing maksimal {maksMb} MB, total 10 MB sekali kirim.
                            {data.bukti.length > 0 && ` Terpilih ${data.bukti.length} dari ${maksBerkas}.`}
                        </p>
                        {progress && <p className="mt-1 text-xs text-[var(--acd-link,var(--adm-primary))]">Mengunggah… {progress.percentage}%</p>}
                        {pesanBukti.length > 0 && (
                            <div role="alert">
                                {pesanBukti.map((p) => (
                                    <FieldError key={p} message={p} />
                                ))}
                            </div>
                        )}

                        <Field
                            label="Keterangan bukti"
                            error={err.keterangan_bukti}
                            hint="Isi tiap berkas, atau bukti lain yang belum bisa dilampirkan."
                            className="mt-5"
                        >
                            <Textarea
                                value={data.keterangan_bukti}
                                onChange={(e) => setData('keterangan_bukti', e.target.value)}
                                rows={3}
                                maxLength={1000}
                            />
                        </Field>
                    </Step>

                    <Step
                        no={6}
                        title="Identitas pelapor"
                        hint="Tanyakan dulu: pelapor boleh melapor dengan atau tanpa identitas."
                        data-tour="wbsbaru.identitas"
                    >
                        <fieldset>
                            <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                                Cara melapor <span className="text-[var(--adm-danger)]">*</span>
                            </legend>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {CARA_LAPOR.map((c) => (
                                    <label
                                        key={String(c.anonim)}
                                        className={cn(
                                            'flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors',
                                            'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--adm-primary)]/40',
                                            data.anonim === c.anonim
                                                ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                                : 'border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]',
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="anonim"
                                            value={c.anonim ? '1' : '0'}
                                            checked={data.anonim === c.anonim}
                                            onChange={() => setData('anonim', c.anonim)}
                                            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--adm-primary)]"
                                        />
                                        <span>
                                            <span className="block font-semibold text-[var(--adm-text)]">{c.label}</span>
                                            <span className="mt-0.5 block text-xs text-[var(--adm-text-2)]">{c.desc}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                            <FieldError message={err.anonim} />
                        </fieldset>

                        {data.anonim === false && (
                            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <Field label="Nama lengkap" required error={err.pelapor_nama}>
                                    <Input
                                        value={data.pelapor_nama}
                                        onChange={(e) => setData('pelapor_nama', e.target.value)}
                                        maxLength={150}
                                        autoComplete="off"
                                    />
                                </Field>
                                <Field label="Status pelapor" error={err.pelapor_status}>
                                    <Select value={data.pelapor_status} onValueChange={(v) => setData('pelapor_status', v)}>
                                        <SelectTrigger aria-label="Status pelapor" aria-invalid={Boolean(err.pelapor_status)}>
                                            <SelectValue placeholder="Pilih status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {statusPelapor.map((s) => (
                                                <SelectItem key={s.value} value={s.value}>
                                                    {s.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </Field>
                                <Field label="NIK (KTP)" error={err.pelapor_nik} hint="Opsional, 16 digit.">
                                    <Input
                                        value={data.pelapor_nik}
                                        onChange={(e) => setData('pelapor_nik', e.target.value.replace(/\D/g, ''))}
                                        maxLength={16}
                                        inputMode="numeric"
                                        autoComplete="off"
                                    />
                                </Field>
                                <Field label="No. telepon / WA" error={err.pelapor_telepon} hint="Opsional. Angka saja, 8 sampai 20 digit.">
                                    <Input
                                        value={data.pelapor_telepon}
                                        onChange={(e) => setData('pelapor_telepon', e.target.value.replace(/\D/g, ''))}
                                        maxLength={20}
                                        inputMode="tel"
                                        autoComplete="off"
                                        placeholder="08…"
                                    />
                                </Field>
                            </div>
                        )}

                        {data.anonim !== null && (
                            <Field
                                label="Email"
                                error={err.pelapor_email}
                                hint={
                                    data.anonim
                                        ? 'Opsional. Hanya untuk memberi kabar bila ada pembaruan; kosongkan bila pelapor tidak ingin dihubungi.'
                                        : 'Opsional. Untuk memberi kabar bila ada pembaruan. Isi laporan tidak pernah dikirim lewat email.'
                                }
                                className="mt-4"
                            >
                                <Input
                                    type="email"
                                    value={data.pelapor_email}
                                    onChange={(e) => setData('pelapor_email', e.target.value)}
                                    inputMode="email"
                                    autoComplete="off"
                                    maxLength={150}
                                    placeholder="nama@contoh.com"
                                />
                            </Field>
                        )}
                    </Step>
                </div>

                {/* Kelengkapan & simpan: menempel di layar lebar. */}
                <aside
                    data-tour="wbsbaru.kelengkapan"
                    className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-5 lg:sticky lg:top-[88px]"
                >
                    <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">Kelengkapan</h2>
                    <ul className="mt-3 space-y-1.5 text-sm">
                        {checklist.map((c) => (
                            <li
                                key={c.label}
                                className={cn('flex items-center gap-2', c.done ? 'text-[var(--adm-text)]' : 'text-[var(--adm-text-2)]')}
                            >
                                {c.done ? (
                                    <Check className="h-4 w-4 shrink-0 text-[var(--adm-success)]" aria-hidden="true" />
                                ) : (
                                    <Circle className="h-4 w-4 shrink-0 text-[var(--adm-border-strong)]" aria-hidden="true" />
                                )}
                                {c.label}
                                <span className="sr-only">{c.done ? '(sudah diisi)' : '(belum diisi)'}</span>
                            </li>
                        ))}
                    </ul>

                    <dl className="mt-4 space-y-2 border-t border-[var(--adm-border)] pt-4 text-[13px]">
                        <div>
                            <dt className="text-xs text-[var(--adm-text-3)]">Dicatat oleh</dt>
                            <dd className="font-medium text-[var(--adm-text)]">{auth?.user?.name ?? '—'}</dd>
                        </div>
                    </dl>
                    <p className="mt-3 text-xs text-[var(--adm-text-2)]">
                        Setelah disimpan, nomor laporan dan kode akses tampil satu kali untuk Anda berikan kepada pelapor.
                    </p>

                    <Button
                        type="submit"
                        disabled={processing || missing > 0}
                        aria-describedby="wbs-kelengkapan-status"
                        className="mt-5 h-11 w-full"
                        data-tour="wbsbaru.simpan"
                    >
                        {processing ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                            <Check className="h-4 w-4" aria-hidden="true" />
                        )}
                        Simpan laporan
                    </Button>
                    <p id="wbs-kelengkapan-status" className="mt-2 text-center text-xs text-[var(--adm-text-2)]" aria-live="polite">
                        {Object.keys(errors).length > 0
                            ? 'Ada isian yang perlu diperbaiki. Periksa pesan merah di formulir.'
                            : missing > 0
                              ? `${missing} isian wajib belum diisi`
                              : 'Semua isian wajib lengkap'}
                    </p>
                </aside>
            </form>
        </AdminLayout>
    );
}

function Step({ no, title, hint, children, ...rest }: { no: number; title: string; hint: string; children: ReactNode; 'data-tour'?: string }) {
    return (
        <section {...rest} className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
            <header className="flex items-start gap-3 border-b border-[var(--adm-border)] px-5 py-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary)] text-sm font-semibold text-white">
                    {no}
                </span>
                <div>
                    <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">{title}</h2>
                    <p className="text-[13px] text-[var(--adm-text-2)]">{hint}</p>
                </div>
            </header>
            <div className="p-5">{children}</div>
        </section>
    );
}

function Field({
    label,
    required,
    error,
    hint,
    className,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    hint?: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        // <label> pembungkus: label tertaut ke isian di dalamnya.
        <label className={cn('block space-y-1.5', className)}>
            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">
                {label} {required && <span className="text-[var(--adm-danger)]">*</span>}
            </span>
            {children}
            {hint && !error && <span className="block text-xs text-[var(--adm-text-2)]">{hint}</span>}
            {error && <span className="block text-xs font-semibold text-[var(--adm-danger)]">{error}</span>}
        </label>
    );
}

function FieldError({ message }: { message?: string }) {
    return message ? <p className="mt-2 text-xs font-semibold text-[var(--adm-danger)]">{message}</p> : null;
}
