import { Link, useForm } from '@inertiajs/react';
import { ArrowRight, Info, LogIn, Send, ShieldCheck, UserPlus } from 'lucide-react';
import { type FormEvent } from 'react';

import { RecaptchaNotice } from '@/components/sigap/recaptcha-notice';
import {
    cardClass,
    ErrorSummary,
    ErrorText,
    Field,
    fieldA11y,
    inputClass,
    outlineButtonClass,
    primaryButtonClass,
    Req,
    RequiredNote,
    FormSection as Section,
    SubmitButton,
    textareaClass,
    triggerClass,
} from '@/components/sigap/tara-form';
import TaraPage from '@/components/sigap/tara-shell';
import { BerkasPicker, galatBerkas } from '@/components/sigap/wbs-berkas';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRecaptcha } from '@/hooks/use-recaptcha';
import { cn } from '@/lib/utils';

/** Nomor Indonesia (angka saja): 0 + 9–12 digit, atau 62 + 9–12 digit. */
const TELEPON = /^(0|62)[1-9]\d{8,11}$/;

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
    /** Belum bisa melapor: tamu harus daftar/masuk dulu; petugas mencatat dari panel admin. */
    perlu_akun?: 'tamu' | 'petugas';
    /** Data akun warga yang sedang masuk, untuk mengisi identitas pelapor. */
    akun?: { nama: string; email: string | null; telepon: string | null };
}

type Galat = Partial<Record<string, string>>;

const BERLANGSUNG: Opsi[] = [
    { value: 'ya', label: 'Ya' },
    { value: 'tidak', label: 'Tidak' },
    { value: 'tidak_tahu', label: 'Tidak tahu' },
];

const CARA_LAPOR = [
    {
        anonim: false,
        label: 'Laporkan dengan identitas',
        desc: 'Inspektorat dapat menghubungi Anda bila memerlukan keterangan tambahan.',
    },
    {
        anonim: true,
        label: 'Laporkan tanpa identitas (anonim)',
        desc: 'Nama, NIK, dan nomor telepon tidak disimpan di laporan. Penelaah tidak melihat akun Anda.',
    },
];

const SETELAH_KIRIM = [
    {
        title: 'Nomor laporan dan kode akses tampil',
        desc: 'Kode akses hanya ditampilkan satu kali. Siapkan tempat untuk mencatatnya.',
    },
    { title: 'Inspektorat menelaah laporan', desc: 'Bila perlu, Anda diminta menambah informasi.' },
    {
        title: 'Anda memantau lewat Pantau Laporan',
        desc: 'Gunakan nomor laporan dan kode akses untuk melihat status dan membalas pesan.',
    },
];

/** Urutan kolom untuk ringkasan galat dan gulir ke galat pertama (sama dengan urutan formulir). */
const FIELD_ORDER: [string, string][] = [
    ['jenis_pelanggaran', 'Jenis pelanggaran'],
    ['judul', 'Judul laporan'],
    ['terlapor_nama', 'Nama pihak yang dilaporkan'],
    ['terlapor_jabatan', 'Jabatan pihak yang dilaporkan'],
    ['terlapor_unit', 'Unit kerja pihak yang dilaporkan'],
    ['pihak_lain', 'Pihak lain yang terlibat'],
    ['uraian', 'Uraian kejadian'],
    ['waktu_kejadian', 'Tanggal kejadian'],
    ['waktu_keterangan', 'Keterangan waktu'],
    ['provinsi', 'Provinsi'],
    ['lokasi', 'Lokasi kejadian'],
    ['masih_berlangsung', 'Masih berlangsung'],
    ['nilai_kerugian', 'Perkiraan nilai kerugian'],
    ['saksi', 'Saksi'],
    ['sudah_dilaporkan', 'Pernah dilaporkan ke tempat lain'],
    ['bukti', 'Berkas bukti'],
    ['keterangan_bukti', 'Keterangan bukti'],
    ['anonim', 'Cara melapor'],
    ['pelapor_nama', 'Nama pelapor'],
    ['pelapor_status', 'Status pelapor'],
    ['pelapor_nik', 'NIK pelapor'],
    ['pelapor_email', 'Email pelapor'],
    ['pelapor_telepon', 'Nomor telepon pelapor'],
    ['pernyataan', 'Pernyataan'],
];

const hariIni = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Bawa pelapor ke isian pertama yang bermasalah (menunggu React menampilkan galatnya dulu). */
function keGalatPertama(galat: Galat) {
    window.requestAnimationFrame(() => {
        const key = FIELD_ORDER.map(([k]) => k).find((k) => Boolean(galat[k]));
        const el = (key ? document.getElementById(key) : null) ?? document.getElementById('ringkasan-galat');
        if (!el) return;

        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
        el.focus({ preventScroll: true });
    });
}

const radioCardClass =
    'flex cursor-pointer gap-3 rounded-2xl border border-[var(--tcd-border-strong,#d9dfe6)] p-4 transition-colors hover:border-[var(--tcd-link,var(--t-navy))] has-[:checked]:border-[var(--tcd-link,var(--t-navy))] has-[:checked]:bg-[var(--tcd-info-soft,#eef5fb)] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#003d68]/15';

const linkClass = 'font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2 hover:no-underline';

/** Formulir laporan WBS (whistleblowing) untuk publik. Hanya ditangani Inspektorat. */
export default function WbsForm(props: Props) {
    if (props.perlu_akun) return <WbsPerluAkun peran={props.perlu_akun} />;
    return <WbsFormIsi {...props} />;
}

const PAGE = {
    title: 'Lapor Pelanggaran (WBS)',
    description:
        'Laporkan dugaan korupsi, pungutan liar, atau penyalahgunaan wewenang di Kementerian Transmigrasi. Laporan hanya ditangani Inspektorat.',
    active: 'katalog' as const,
    breadcrumb: [{ label: 'Beranda', href: '/' }, { label: 'Katalog Pelayanan', href: '/katalog' }, { label: 'Lapor Pelanggaran (WBS)' }],
    eyebrow: 'Whistleblowing System (WBS)',
    heading: 'Lapor Pelanggaran',
    subtitle:
        'Laporkan dugaan korupsi, pungutan liar, penyalahgunaan wewenang, atau pelanggaran lain oleh pegawai Kementerian Transmigrasi. Laporan ini hanya dibuka dan ditangani Inspektorat.',
};

function PantauLink() {
    return (
        <p data-tour="wbsform.pantau" className="text-[15px] text-[var(--tcd-warm,#4b3f30)]">
            Sudah pernah melapor?{' '}
            <Link href="/wbs/pantau" className={cn(linkClass, 'inline-flex items-center gap-1')}>
                Pantau laporan Anda <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
        </p>
    );
}

/** Tamu wajib daftar atau masuk dulu; petugas mencatat laporan dari panel admin. */
function WbsPerluAkun({ peran }: { peran: 'tamu' | 'petugas' }) {
    return (
        <TaraPage launcher={false} {...PAGE} heroChildren={<PantauLink />} compact>
            <div className="mx-auto max-w-[880px] px-4 py-10 sm:px-6 lg:py-14">
                <section data-tour="wbsform.akun" aria-labelledby="perlu-akun" className={cn(cardClass, 'flex flex-col gap-5 p-6 sm:p-8')}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--tcd-info-soft,#eef5fb)] text-[var(--tcd-link,var(--t-navy))]">
                        <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                    </span>
                    {peran === 'tamu' ? (
                        <>
                            <div>
                                <h2 id="perlu-akun" className="font-heading text-2xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                                    Daftar atau masuk untuk melapor
                                </h2>
                                <p className="mt-2 text-[15px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                                    Laporan WBS dikirim dari akun warga. Dengan akun, Anda bisa memantau tindak lanjut laporan kapan saja, dan
                                    Inspektorat dapat meminta keterangan tambahan bila perlu.
                                </p>
                            </div>
                            <ul className="ml-5 list-disc space-y-1.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                                <li>Laporan hanya dibaca petugas Inspektorat yang diberi akses.</li>
                                <li>Anda tetap bisa memilih melapor tanpa identitas. Penelaah tidak melihat akun Anda.</li>
                                <li>Setelah daftar atau masuk, Anda langsung kembali ke formulir ini.</li>
                            </ul>
                            <div className="flex flex-wrap gap-3">
                                <Link href="/daftar" className={primaryButtonClass}>
                                    <UserPlus className="h-5 w-5" aria-hidden="true" /> Daftar akun
                                </Link>
                                <Link href="/masuk" className={outlineButtonClass}>
                                    <LogIn className="h-5 w-5" aria-hidden="true" /> Sudah punya akun? Masuk
                                </Link>
                            </div>
                        </>
                    ) : (
                        <div>
                            <h2 id="perlu-akun" className="font-heading text-2xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                                Anda masuk sebagai petugas
                            </h2>
                            <p className="mt-2 text-[15px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                                Formulir ini untuk warga. Laporan WBS yang diterima petugas dicatat lewat menu Laporan WBS di panel admin.
                            </p>
                            <Link href="/admin/wbs/baru" className={cn(primaryButtonClass, 'mt-5')}>
                                Catat laporan WBS <ArrowRight className="h-5 w-5" aria-hidden="true" />
                            </Link>
                        </div>
                    )}
                </section>
            </div>
        </TaraPage>
    );
}

function WbsFormIsi({ jenis, units, provinsi, status_pelapor: statusPelapor, maks_berkas: maksBerkas, maks_mb: maksMb, akun }: Props) {
    const { data, setData, post, transform, processing, errors, progress, setError, clearErrors } = useForm({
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
        // Sengaja tanpa pilihan bawaan: pelapor sendiri yang memutuskan.
        anonim: null as boolean | null,
        pelapor_nama: akun?.nama ?? '',
        pelapor_status: '',
        pelapor_nik: '',
        pelapor_email: akun?.email ?? '',
        pelapor_telepon: (akun?.telepon ?? '').replace(/\D/g, '').slice(0, 15),
        pernyataan: false as boolean,
        recaptcha_token: '',
    });
    const recaptcha = useRecaptcha('wbs');
    const err = errors as Galat;
    const galatBukti = galatBerkas(err);
    const busy = processing || recaptcha.verifying;

    /** Galat berkas dari server (`bukti`, `bukti.0`, ...) tidak berlaku lagi begitu daftar berkas berubah. */
    const hapusGalatBukti = () => {
        const keys = Object.keys(err).filter((k) => k === 'bukti' || k.startsWith('bukti.'));
        if (keys.length > 0) clearErrors(...(keys as (keyof typeof data)[]));
    };

    /** Aturan wajib dari spesifikasi, diperiksa dulu agar unggahan besar tidak sia-sia. */
    const periksa = (): Record<string, string> => {
        const g: Record<string, string> = {};
        if (!data.jenis_pelanggaran) g.jenis_pelanggaran = 'Pilih jenis pelanggaran.';
        if (data.judul.trim().length < 10) g.judul = 'Judul minimal 10 karakter.';
        if (!data.terlapor_nama.trim()) g.terlapor_nama = 'Isi nama pihak yang dilaporkan. Bila tidak tahu namanya, tulis jabatan atau cirinya.';
        if (data.uraian.trim().length < 50) g.uraian = 'Uraian minimal 50 karakter.';
        if (!data.waktu_kejadian && !data.waktu_keterangan.trim()) {
            g.waktu_kejadian = 'Isi tanggal kejadian atau keterangan waktunya.';
        } else if (data.waktu_kejadian && data.waktu_kejadian > hariIni()) {
            g.waktu_kejadian = 'Tanggal kejadian tidak boleh di masa depan.';
        }
        if (!data.lokasi.trim()) g.lokasi = 'Isi lokasi kejadian.';
        if (data.anonim === null) {
            g.anonim = 'Pilih salah satu cara melapor.';
        } else if (!data.anonim) {
            if (!data.pelapor_nama.trim()) g.pelapor_nama = 'Isi nama Anda, atau pilih melapor tanpa identitas.';
            if (data.pelapor_nik && data.pelapor_nik.length !== 16) g.pelapor_nik = 'NIK harus 16 digit.';
            if (data.pelapor_telepon && !TELEPON.test(data.pelapor_telepon)) {
                g.pelapor_telepon = 'Nomor telepon diawali 0 atau 62, berisi 10 sampai 13 digit.';
            }
        }
        if (!data.pernyataan) g.pernyataan = 'Centang pernyataan untuk mengirim laporan.';
        return g;
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        clearErrors();
        const galat = periksa();
        if (Object.keys(galat).length > 0) {
            setError(galat as Record<keyof typeof data, string>);
            keGalatPertama(galat);
            return;
        }

        void recaptcha.withToken((token) => {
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
                    recaptcha_token: token,
                };
            });
            post('/wbs', {
                forceFormData: true,
                onError: (galatServer) => {
                    const g: Galat = { ...galatServer };
                    if (galatBerkas(g).length > 0) g.bukti = galatBerkas(g)[0];
                    keGalatPertama(g);
                },
            });
        });
    };

    const kerugian = data.nilai_kerugian ? `Rp ${Number(data.nilai_kerugian).toLocaleString('id-ID')}` : null;

    return (
        <TaraPage launcher={false} {...PAGE} heroChildren={<PantauLink />} compact>
            <div className="mx-auto grid max-w-[1312px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 lg:px-16 lg:py-14">
                <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-6" aria-describedby="keterangan-wajib">
                    <section
                        data-tour="wbsform.sebelum"
                        aria-labelledby="sebelum-mengisi"
                        className="rounded-[24px] border border-[var(--tcd-info-border,#c9dcec)] bg-[var(--tcd-info-soft,#eef5fb)] p-5 sm:p-6"
                    >
                        <h2
                            id="sebelum-mengisi"
                            className="font-heading flex items-center gap-2.5 text-lg leading-tight font-bold text-[var(--tcd-heading,var(--t-deep))]"
                        >
                            <Info className="h-5 w-5 shrink-0 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                            Sebelum Anda mengisi
                        </h2>
                        <ul className="mt-3 ml-5 list-disc space-y-1.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                            <li>Laporan hanya dibaca petugas Inspektorat yang diberi akses. Petugas Contact Center lain tidak dapat membukanya.</li>
                            <li>Anda boleh melapor tanpa identitas. Pilihannya ada di bagian 5.</li>
                            <li>
                                Untuk keluhan layanan umum, misalnya lahan, bantuan, atau fasilitas kawasan, gunakan{' '}
                                <Link href="/pengaduan/baru" className={linkClass}>
                                    Formulir Pengaduan
                                </Link>
                                .
                            </li>
                        </ul>
                    </section>

                    <RequiredNote />
                    <ErrorSummary errors={galatBukti.length > 0 ? { ...err, bukti: galatBukti[0] } : err} order={FIELD_ORDER} />

                    <div data-tour="wbsform.apa">
                        <Section step={1} title="Apa yang dilaporkan" desc="Pilih jenis pelanggaran dan beri judul singkat.">
                            <Field label="Jenis pelanggaran" htmlFor="jenis_pelanggaran" required error={err.jenis_pelanggaran}>
                                <Select value={data.jenis_pelanggaran} onValueChange={(v) => setData('jenis_pelanggaran', v)}>
                                    <SelectTrigger
                                        id="jenis_pelanggaran"
                                        className={triggerClass}
                                        aria-required="true"
                                        {...fieldA11y('jenis_pelanggaran', err.jenis_pelanggaran)}
                                    >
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
                            <Field label="Judul laporan" htmlFor="judul" required error={err.judul} hint="Ringkas saja, 10 sampai 150 karakter.">
                                <input
                                    id="judul"
                                    name="judul"
                                    value={data.judul}
                                    onChange={(e) => setData('judul', e.target.value)}
                                    maxLength={150}
                                    required
                                    placeholder="Mis. Pungutan saat pengurusan sertifikat lahan"
                                    className={inputClass}
                                    {...fieldA11y('judul', err.judul, true)}
                                />
                            </Field>
                        </Section>
                    </div>

                    <div data-tour="wbsform.siapa">
                        <Section step={2} title="Siapa yang dilaporkan" desc="Isi sejauh yang Anda ketahui.">
                            <Field
                                label="Nama pihak yang dilaporkan"
                                htmlFor="terlapor_nama"
                                required
                                error={err.terlapor_nama}
                                hint="Bila nama tidak diketahui, tulis jabatan atau ciri yang Anda ketahui."
                            >
                                <input
                                    id="terlapor_nama"
                                    name="terlapor_nama"
                                    value={data.terlapor_nama}
                                    onChange={(e) => setData('terlapor_nama', e.target.value)}
                                    maxLength={150}
                                    required
                                    autoComplete="off"
                                    className={inputClass}
                                    {...fieldA11y('terlapor_nama', err.terlapor_nama, true)}
                                />
                            </Field>
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                <Field label="Jabatan" htmlFor="terlapor_jabatan" error={err.terlapor_jabatan}>
                                    <input
                                        id="terlapor_jabatan"
                                        name="terlapor_jabatan"
                                        value={data.terlapor_jabatan}
                                        onChange={(e) => setData('terlapor_jabatan', e.target.value)}
                                        maxLength={150}
                                        autoComplete="off"
                                        placeholder="Mis. Kepala seksi, petugas loket"
                                        className={inputClass}
                                        {...fieldA11y('terlapor_jabatan', err.terlapor_jabatan)}
                                    />
                                </Field>
                                <Field label="Unit kerja" htmlFor="terlapor_unit" error={err.terlapor_unit}>
                                    <Select value={data.terlapor_unit} onValueChange={(v) => setData('terlapor_unit', v)}>
                                        <SelectTrigger id="terlapor_unit" className={triggerClass} {...fieldA11y('terlapor_unit', err.terlapor_unit)}>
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
                            </div>
                            <Field
                                label="Pihak lain yang terlibat"
                                htmlFor="pihak_lain"
                                error={err.pihak_lain}
                                hint="Nama atau jabatan orang lain yang ikut terlibat, bila ada."
                            >
                                <textarea
                                    id="pihak_lain"
                                    name="pihak_lain"
                                    value={data.pihak_lain}
                                    onChange={(e) => setData('pihak_lain', e.target.value)}
                                    maxLength={500}
                                    rows={3}
                                    className={cn(textareaClass, 'min-h-[96px]')}
                                    {...fieldA11y('pihak_lain', err.pihak_lain, true)}
                                />
                            </Field>
                        </Section>
                    </div>

                    <Section step={3} title="Kejadian" desc="Semakin rinci, semakin mudah laporan ditelaah.">
                        <div data-tour="wbsform.uraian">
                            <Field
                                label="Uraian kejadian"
                                htmlFor="uraian"
                                required
                                error={err.uraian}
                                hint={`Tuliskan apa yang terjadi, siapa yang terlibat, kapan, di mana, dan bagaimana kejadiannya. Minimal 50 karakter · ${data.uraian.trim().length} karakter`}
                            >
                                <textarea
                                    id="uraian"
                                    name="uraian"
                                    value={data.uraian}
                                    onChange={(e) => setData('uraian', e.target.value)}
                                    maxLength={10000}
                                    rows={8}
                                    required
                                    className={cn(textareaClass, 'min-h-[200px]')}
                                    {...fieldA11y('uraian', err.uraian, true)}
                                />
                            </Field>
                        </div>

                        <fieldset data-tour="wbsform.waktu" className="flex min-w-0 flex-col gap-3" aria-describedby="waktu-hint">
                            <legend className="text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                Waktu kejadian <Req />
                            </legend>
                            <p id="waktu-hint" className="text-[13px] text-[var(--tcd-text-2,#4a5868)]">
                                Isi salah satu: tanggal bila Anda tahu pastinya, atau keterangan waktu bila hanya perkiraan.
                            </p>
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                <Field label="Tanggal kejadian" htmlFor="waktu_kejadian" error={err.waktu_kejadian}>
                                    <input
                                        id="waktu_kejadian"
                                        name="waktu_kejadian"
                                        type="date"
                                        value={data.waktu_kejadian}
                                        onChange={(e) => setData('waktu_kejadian', e.target.value)}
                                        max={hariIni()}
                                        className={cn(inputClass, 'block min-w-0')}
                                        {...fieldA11y('waktu_kejadian', err.waktu_kejadian)}
                                    />
                                </Field>
                                <Field label="Keterangan waktu" htmlFor="waktu_keterangan" error={err.waktu_keterangan}>
                                    <input
                                        id="waktu_keterangan"
                                        name="waktu_keterangan"
                                        value={data.waktu_keterangan}
                                        onChange={(e) => setData('waktu_keterangan', e.target.value)}
                                        maxLength={150}
                                        placeholder="Mis. sekitar awal Maret 2026"
                                        className={inputClass}
                                        {...fieldA11y('waktu_keterangan', err.waktu_keterangan)}
                                    />
                                </Field>
                            </div>
                        </fieldset>

                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <Field label="Provinsi" htmlFor="provinsi" error={err.provinsi}>
                                <Select value={data.provinsi} onValueChange={(v) => setData('provinsi', v)}>
                                    <SelectTrigger id="provinsi" className={triggerClass} {...fieldA11y('provinsi', err.provinsi)}>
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
                            <Field label="Lokasi kejadian" htmlFor="lokasi" required error={err.lokasi}>
                                <input
                                    id="lokasi"
                                    name="lokasi"
                                    value={data.lokasi}
                                    onChange={(e) => setData('lokasi', e.target.value)}
                                    maxLength={255}
                                    required
                                    placeholder="Mis. kantor, ruang layanan, atau nama kawasan"
                                    className={inputClass}
                                    {...fieldA11y('lokasi', err.lokasi)}
                                />
                            </Field>
                        </div>

                        <fieldset
                            id="masih_berlangsung"
                            tabIndex={-1}
                            className="min-w-0 outline-none"
                            aria-describedby={err.masih_berlangsung ? 'masih_berlangsung-error' : undefined}
                        >
                            <legend className="mb-2 text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                Apakah kejadian ini masih berlangsung?
                            </legend>
                            <div className="flex flex-wrap gap-2.5">
                                {BERLANGSUNG.map((o) => (
                                    <label key={o.value} className={cn(radioCardClass, 'min-h-12 items-center px-4 py-2.5')}>
                                        <input
                                            type="radio"
                                            name="masih_berlangsung"
                                            value={o.value}
                                            checked={data.masih_berlangsung === o.value}
                                            onChange={() => setData('masih_berlangsung', o.value)}
                                            className="h-4 w-4 shrink-0 accent-[var(--t-navy)]"
                                        />
                                        <span className="text-[15px] font-medium text-[var(--tcd-heading,var(--t-deep))]">{o.label}</span>
                                    </label>
                                ))}
                            </div>
                            {err.masih_berlangsung && <ErrorText id="masih_berlangsung-error">{err.masih_berlangsung}</ErrorText>}
                        </fieldset>

                        <Field
                            label="Perkiraan nilai kerugian (rupiah)"
                            htmlFor="nilai_kerugian"
                            error={err.nilai_kerugian}
                            hint={kerugian ? `Terbaca sebagai ${kerugian}.` : 'Angka saja tanpa titik, mis. 1500000. Kosongkan bila tidak tahu.'}
                        >
                            <input
                                id="nilai_kerugian"
                                name="nilai_kerugian"
                                value={data.nilai_kerugian}
                                onChange={(e) =>
                                    setData(
                                        'nilai_kerugian',
                                        e.target.value
                                            .replace(/\D/g, '')
                                            .replace(/^0+(?=\d)/, '')
                                            .slice(0, 15),
                                    )
                                }
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder="1500000"
                                className={cn(inputClass, 'font-mono')}
                                {...fieldA11y('nilai_kerugian', err.nilai_kerugian, true)}
                            />
                        </Field>

                        <Field label="Saksi" htmlFor="saksi" error={err.saksi} hint="Nama atau jabatan orang yang mengetahui kejadian ini, bila ada.">
                            <textarea
                                id="saksi"
                                name="saksi"
                                value={data.saksi}
                                onChange={(e) => setData('saksi', e.target.value)}
                                maxLength={1000}
                                rows={3}
                                className={cn(textareaClass, 'min-h-[96px]')}
                                {...fieldA11y('saksi', err.saksi, true)}
                            />
                        </Field>

                        <Field
                            label="Pernah dilaporkan ke tempat lain?"
                            htmlFor="sudah_dilaporkan"
                            error={err.sudah_dilaporkan}
                            hint="Bila pernah, sebutkan ke mana dan kapan. Mis. atasan langsung atau aparat penegak hukum."
                        >
                            <textarea
                                id="sudah_dilaporkan"
                                name="sudah_dilaporkan"
                                value={data.sudah_dilaporkan}
                                onChange={(e) => setData('sudah_dilaporkan', e.target.value)}
                                maxLength={500}
                                rows={2}
                                className={cn(textareaClass, 'min-h-[80px]')}
                                {...fieldA11y('sudah_dilaporkan', err.sudah_dilaporkan, true)}
                            />
                        </Field>
                    </Section>

                    <Section step={4} title="Bukti" desc="Tidak wajib, tetapi bukti sangat membantu penelaahan.">
                        <div data-tour="wbsform.bukti">
                            <BerkasPicker
                                id="bukti"
                                label="Berkas bukti"
                                hint="Foto, tangkapan layar, atau dokumen."
                                files={data.bukti}
                                maks={maksBerkas}
                                maksMb={maksMb}
                                errors={galatBukti}
                                onChange={(files) => {
                                    hapusGalatBukti();
                                    setData('bukti', files);
                                }}
                            />
                        </div>
                        <Field
                            label="Keterangan bukti"
                            htmlFor="keterangan_bukti"
                            error={err.keterangan_bukti}
                            hint="Jelaskan isi tiap berkas, atau sebutkan bukti lain yang belum bisa Anda lampirkan."
                        >
                            <textarea
                                id="keterangan_bukti"
                                name="keterangan_bukti"
                                value={data.keterangan_bukti}
                                onChange={(e) => setData('keterangan_bukti', e.target.value)}
                                maxLength={1000}
                                rows={3}
                                className={cn(textareaClass, 'min-h-[96px]')}
                                {...fieldA11y('keterangan_bukti', err.keterangan_bukti, true)}
                            />
                        </Field>
                    </Section>

                    <Section step={5} title="Identitas pelapor" desc="Anda boleh melapor dengan atau tanpa identitas.">
                        <fieldset
                            data-tour="wbsform.identitas"
                            id="anonim"
                            tabIndex={-1}
                            className="min-w-0 outline-none"
                            aria-describedby={err.anonim ? 'anonim-error' : undefined}
                        >
                            <legend className="mb-2 text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                Cara melapor <Req />
                            </legend>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {CARA_LAPOR.map((c) => (
                                    <label key={String(c.anonim)} className={radioCardClass}>
                                        <input
                                            type="radio"
                                            name="anonim"
                                            value={c.anonim ? '1' : '0'}
                                            checked={data.anonim === c.anonim}
                                            onChange={() => setData('anonim', c.anonim)}
                                            className="mt-1 h-4 w-4 shrink-0 accent-[var(--t-navy)]"
                                        />
                                        <span>
                                            <span className="block font-semibold text-[var(--tcd-heading,var(--t-deep))]">{c.label}</span>
                                            <span className="block text-[13px] leading-snug text-[var(--tcd-text-2,#4a5868)]">{c.desc}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                            {err.anonim && <ErrorText id="anonim-error">{err.anonim}</ErrorText>}
                        </fieldset>

                        {data.anonim === false && (
                            <>
                                <p className="flex items-start gap-2.5 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] p-4 text-sm leading-relaxed text-[var(--tcd-text,#0f2233)]">
                                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                                    Identitas Anda hanya terlihat oleh petugas Inspektorat yang menangani laporan ini.
                                </p>
                                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                    <Field label="Nama lengkap" htmlFor="pelapor_nama" required error={err.pelapor_nama}>
                                        <input
                                            id="pelapor_nama"
                                            name="pelapor_nama"
                                            value={data.pelapor_nama}
                                            onChange={(e) => setData('pelapor_nama', e.target.value)}
                                            maxLength={150}
                                            required
                                            autoComplete="name"
                                            className={inputClass}
                                            {...fieldA11y('pelapor_nama', err.pelapor_nama)}
                                        />
                                    </Field>
                                    <Field label="Status pelapor" htmlFor="pelapor_status" error={err.pelapor_status}>
                                        <Select value={data.pelapor_status} onValueChange={(v) => setData('pelapor_status', v)}>
                                            <SelectTrigger
                                                id="pelapor_status"
                                                className={triggerClass}
                                                {...fieldA11y('pelapor_status', err.pelapor_status)}
                                            >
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
                                    <Field label="NIK (KTP)" htmlFor="pelapor_nik" error={err.pelapor_nik} hint="16 digit angka. Boleh dikosongkan.">
                                        <input
                                            id="pelapor_nik"
                                            name="pelapor_nik"
                                            value={data.pelapor_nik}
                                            onChange={(e) => setData('pelapor_nik', e.target.value.replace(/\D/g, '').slice(0, 16))}
                                            inputMode="numeric"
                                            autoComplete="off"
                                            maxLength={16}
                                            className={cn(inputClass, 'font-mono tracking-wider')}
                                            {...fieldA11y('pelapor_nik', err.pelapor_nik, true)}
                                        />
                                    </Field>
                                    <Field
                                        label="No. telepon / WA"
                                        htmlFor="pelapor_telepon"
                                        error={err.pelapor_telepon}
                                        hint="Diawali 0 atau 62, 10 sampai 13 digit."
                                    >
                                        <input
                                            id="pelapor_telepon"
                                            name="pelapor_telepon"
                                            type="tel"
                                            value={data.pelapor_telepon}
                                            onChange={(e) => setData('pelapor_telepon', e.target.value.replace(/\D/g, '').slice(0, 15))}
                                            inputMode="numeric"
                                            autoComplete="tel"
                                            maxLength={15}
                                            placeholder="08xxxxxxxxxx"
                                            className={inputClass}
                                            {...fieldA11y('pelapor_telepon', err.pelapor_telepon, true)}
                                        />
                                    </Field>
                                </div>
                                <Field
                                    label="Email"
                                    htmlFor="pelapor_email"
                                    error={err.pelapor_email}
                                    hint="Untuk memberi kabar bila ada pembaruan. Isi laporan tidak pernah dikirim lewat email."
                                >
                                    <input
                                        id="pelapor_email"
                                        name="pelapor_email"
                                        type="email"
                                        value={data.pelapor_email}
                                        onChange={(e) => setData('pelapor_email', e.target.value)}
                                        autoComplete="email"
                                        placeholder="nama@contoh.com"
                                        className={inputClass}
                                        {...fieldA11y('pelapor_email', err.pelapor_email, true)}
                                    />
                                </Field>
                            </>
                        )}

                        {data.anonim === true && (
                            <>
                                <p className="flex items-start gap-2.5 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] p-4 text-sm leading-relaxed text-[var(--tcd-text,#0f2233)]">
                                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                                    Tanpa identitas, nama dan kontak Anda tidak disimpan di laporan. Anda tetap bisa memantaunya dari Portal Saya,
                                    atau dengan nomor laporan dan kode akses yang tampil setelah laporan terkirim.
                                </p>
                                <Field
                                    label="Email (boleh dikosongkan)"
                                    htmlFor="pelapor_email"
                                    error={err.pelapor_email}
                                    hint="Hanya untuk memberi kabar bila ada pembaruan. Kosongkan bila Anda tidak ingin dihubungi."
                                >
                                    <input
                                        id="pelapor_email"
                                        name="pelapor_email"
                                        type="email"
                                        value={data.pelapor_email}
                                        onChange={(e) => setData('pelapor_email', e.target.value)}
                                        autoComplete="off"
                                        placeholder="nama@contoh.com"
                                        className={inputClass}
                                        {...fieldA11y('pelapor_email', err.pelapor_email, true)}
                                    />
                                </Field>
                            </>
                        )}
                    </Section>

                    <section
                        id="pernyataan"
                        tabIndex={-1}
                        className="flex flex-col gap-5 rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-cream,#f7f3ee)] p-6 outline-none sm:p-8"
                    >
                        <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                            <input
                                type="checkbox"
                                name="pernyataan"
                                checked={data.pernyataan}
                                onChange={(e) => setData('pernyataan', e.target.checked)}
                                aria-describedby={err.pernyataan ? 'pernyataan-error' : undefined}
                                aria-invalid={err.pernyataan ? true : undefined}
                                className="mt-1 h-5 w-5 shrink-0 rounded accent-[var(--t-navy)]"
                            />
                            <span>
                                Saya menyatakan laporan ini dibuat dengan itikad baik dan sesuai dengan yang saya ketahui. <Req />
                            </span>
                        </label>
                        {err.pernyataan && <ErrorText id="pernyataan-error">{err.pernyataan}</ErrorText>}

                        <RecaptchaNotice enabled={recaptcha.enabled} error={recaptcha.error ?? err.recaptcha_token} />

                        <div data-tour="wbsform.kirim" className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <SubmitButton busy={busy} disabled={!data.pernyataan} icon={Send}>
                                Kirim laporan
                            </SubmitButton>
                            <p className="text-sm text-[var(--tcd-text-2,#4a5868)]" aria-live="polite">
                                {processing && progress?.percentage != null
                                    ? `Mengunggah ${progress.percentage}%. Jangan tutup halaman ini.`
                                    : !data.pernyataan
                                      ? 'Centang pernyataan di atas untuk mengirim.'
                                      : ''}
                            </p>
                        </div>
                    </section>
                </form>

                <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start" aria-label="Informasi laporan WBS">
                    <section data-tour="wbsform.setelah-kirim" className={cn(cardClass, 'p-6')}>
                        <h2 className="font-heading text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">Setelah Anda mengirim</h2>
                        <ol className="mt-4 flex flex-col gap-4">
                            {SETELAH_KIRIM.map((s, i) => (
                                <li key={s.title} className="flex gap-3">
                                    <span className="font-heading flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--tcd-gold-soft,#f6ecd9)] text-sm font-bold text-[var(--tcd-bronze,#8b682b)]">
                                        {i + 1}
                                    </span>
                                    <span>
                                        <span className="block text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">{s.title}</span>
                                        <span className="block text-sm leading-snug text-[var(--tcd-text-2,#4a5868)]">{s.desc}</span>
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </section>

                    <section className={cn(cardClass, 'p-6')}>
                        <h2 className="font-heading flex items-center gap-2.5 text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">
                            <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                            Menjaga kerahasiaan Anda
                        </h2>
                        <ul className="mt-3 ml-5 list-disc space-y-2 text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                            <li>Identitas pelapor disimpan terenkripsi.</li>
                            <li>Pemberitahuan lewat email hanya menyebut ada pembaruan, tanpa isi laporan.</li>
                            <li>
                                Bila melapor tanpa identitas, periksa uraian, nama berkas, dan isi lampiran agar tidak memuat hal yang menunjukkan
                                siapa Anda.
                            </li>
                        </ul>
                    </section>
                </aside>
            </div>
        </TaraPage>
    );
}
