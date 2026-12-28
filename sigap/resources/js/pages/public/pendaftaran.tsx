import {
    cardClass,
    ErrorSummary,
    Field,
    fieldA11y,
    inputClass,
    outlineButtonClass,
    primaryButtonClass,
    RequiredNote,
    triggerClass,
} from '@/components/sigap/tara-form';
import TaraPage from '@/components/sigap/tara-shell';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PROVINCES } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import { useForm } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Copy, LoaderCircle, Lock, MessageCircle, ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';

/**
 * Formulir data pelapor. Dibuka dari link sekali pakai yang dikirim petugas:
 * lewat kartu di chat web, atau lewat WhatsApp. Warga WhatsApp lalu mengirim
 * kode konfirmasi dari nomor yang sama; warga chat web langsung kembali ke chat.
 */

interface Props {
    status: 'aktif' | 'kedaluwarsa' | 'dipakai' | 'tidak_dikenal';
    token: string;
    kanal?: 'web' | 'whatsapp';
    awal?: {
        nama?: string | null;
        surel?: string | null;
        telepon?: string | null;
        tanggal_lahir?: string | null;
        jenis_kelamin?: string | null;
        pendidikan?: string | null;
        pekerjaan?: string | null;
    };
    pendidikan?: { value: string; label: string }[];
    pekerjaan?: string[];
    /** Chat web: 'dibuat' = akun warga baru dibuat dan sudah masuk; 'sudah_ada' = NIK sudah punya akun. */
    akun?: 'dibuat' | 'sudah_ada' | null;
    kode?: string | null;
    petugas?: string | null;
    berlaku_sampai?: string | null;
    nomor_tersamar?: string | null;
    wa_cc: string | null;
    hubungan?: { value: string; label: string }[];
    konfirmasi?: { pesan: string; url: string | null } | null;
}

const HUBUNGAN_DESC: Record<string, string> = {
    transmigran: 'Tinggal di kawasan atau UPT yang masih dibina Kementerian',
    eks_transmigran: 'Kawasan sudah diserahkan ke pemerintah daerah',
    penduduk_setempat: 'Warga asli di sekitar kawasan transmigrasi',
    calon_transmigran: 'Sedang atau ingin mendaftar program transmigrasi',
    umum: 'Tidak termasuk pilihan di atas',
};

const STEPS = ['Data diri', 'Alamat', 'Periksa'];

function formatUntil(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    return d.toLocaleString('id-ID', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
}

function groupNik(value: string): string {
    return value
        .replace(/\D/g, '')
        .slice(0, 16)
        .replace(/(\d{4})(?=\d)/g, '$1 ');
}

export default function Pendaftaran(props: Props) {
    if (props.status === 'dipakai' && props.kanal === 'web') return <DoneWeb akun={props.akun ?? null} />;
    if (props.status === 'dipakai' && props.konfirmasi) return <Done {...props} />;
    if (props.status !== 'aktif') return <Unavailable {...props} />;
    return <RegistrationForm {...props} />;
}

function Shell({ heading, subtitle, children }: { heading: string; subtitle?: string; children: React.ReactNode }) {
    return (
        <TaraPage title="Data pelapor" eyebrow="Data pelapor" heading={heading} subtitle={subtitle} compact launcher={false} flash={false}>
            <div className="mx-auto w-full max-w-[720px] px-5 pb-16 sm:px-8">{children}</div>
        </TaraPage>
    );
}

function RegistrationForm({
    token,
    kode,
    petugas,
    berlaku_sampai,
    nomor_tersamar,
    hubungan = [],
    pendidikan = [],
    pekerjaan = [],
    kanal = 'whatsapp',
    awal,
}: Props) {
    const web = kanal === 'web';
    const [step, setStep] = useState(0);
    const form = useForm({
        nama: awal?.nama ?? '',
        nik: '',
        telepon: awal?.telepon ?? '',
        surel: awal?.surel ?? '',
        tanggal_lahir: awal?.tanggal_lahir ?? '',
        jenis_kelamin: awal?.jenis_kelamin ?? '',
        pendidikan: awal?.pendidikan ?? '',
        pekerjaan: awal?.pekerjaan ?? '',
        provinsi: '',
        kabupaten: '',
        kecamatan: '',
        desa: '',
        alamat: '',
        hubungan: '',
        kawasan: '',
        tahun_penempatan: '',
        setuju: false as boolean,
    });
    const d = form.data;
    const e = form.errors as Partial<Record<string, string>>;
    const nikDigits = d.nik.replace(/\D/g, '');
    const needsKawasan = d.hubungan === 'transmigran' || d.hubungan === 'eks_transmigran';
    const asksKawasan = needsKawasan || d.hubungan === 'penduduk_setempat';

    const stepValid = [
        d.nama.trim().length >= 3 &&
            nikDigits.length === 16 &&
            d.tanggal_lahir !== '' &&
            d.jenis_kelamin !== '' &&
            d.pendidikan !== '' &&
            d.pekerjaan.trim() !== '',
        d.provinsi !== '' && d.kabupaten.trim() !== '' && d.hubungan !== '' && (!needsKawasan || d.kawasan.trim() !== ''),
        d.setuju,
    ];

    const next = () => {
        if (stepValid[step]) {
            setStep((s) => Math.min(2, s + 1));
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const submit = (ev: FormEvent) => {
        ev.preventDefault();
        if (step < 2) return next();
        form.transform((data) => ({ ...data, nik: nikDigits, tahun_penempatan: data.tahun_penempatan || null }));
        form.post(`/data-pelapor/${token}`, {
            preserveScroll: false,
            onError: (errs) => {
                const first = ['nama', 'nik', 'tanggal_lahir', 'jenis_kelamin', 'pendidikan', 'pekerjaan', 'telepon', 'surel'].some((k) => errs[k])
                    ? 0
                    : ['provinsi', 'kabupaten', 'hubungan', 'kawasan', 'tahun_penempatan'].some((k) => errs[k])
                      ? 1
                      : 2;
                setStep(first);
            },
        });
    };

    const hubunganLabel = hubungan.find((h) => h.value === d.hubungan)?.label;

    return (
        <Shell
            heading="Lengkapi data pelapor"
            subtitle={`Data ini dipakai petugas untuk memproses pengaduan Anda. Isinya langsung masuk ke sistem Contact Center, tidak lewat isi chat${web ? '' : ' WhatsApp'}.`}
        >
            <div className={cn(cardClass, 'mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm text-[var(--tcd-text-2,#4a5868)]')}>
                <span>
                    Kode pengaduan <strong className="font-mono text-[var(--tcd-heading,var(--t-deep))]">{kode}</strong>
                </span>
                {petugas && (
                    <span>
                        Petugas <strong className="text-[var(--tcd-heading,var(--t-deep))]">{petugas}</strong>
                    </span>
                )}
                <span className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4" aria-hidden="true" /> Berlaku sampai {formatUntil(berlaku_sampai)}
                </span>
            </div>

            <ol className="mb-5 grid grid-cols-3 gap-2" aria-label="Langkah pendaftaran">
                {STEPS.map((label, i) => (
                    <li key={label} aria-current={i === step ? 'step' : undefined} className="flex flex-col gap-1.5">
                        <span className={cn('h-1.5 rounded-full', i <= step ? 'bg-[var(--t-navy,#003d68)]' : 'bg-[var(--tcd-border,#e6ebf0)]')} />
                        <span
                            className={cn(
                                'text-[13px] font-semibold',
                                i === step ? 'text-[var(--tcd-heading,var(--t-deep))]' : 'text-[var(--tcd-text-3,#647280)]',
                            )}
                        >
                            {i + 1}. {label}
                        </span>
                    </li>
                ))}
            </ol>

            <ErrorSummary
                errors={e}
                order={[
                    ['nama', 'Nama lengkap'],
                    ['nik', 'NIK'],
                    ['tanggal_lahir', 'Tanggal lahir'],
                    ['jenis_kelamin', 'Jenis kelamin'],
                    ['pendidikan', 'Pendidikan terakhir'],
                    ['pekerjaan', 'Pekerjaan'],
                    ['telepon', 'Nomor HP'],
                    ['surel', 'Surel'],
                    ['provinsi', 'Provinsi'],
                    ['kabupaten', 'Kabupaten/kota'],
                    ['hubungan', 'Hubungan dengan transmigrasi'],
                    ['kawasan', 'Kawasan/UPT'],
                    ['tahun_penempatan', 'Tahun penempatan'],
                    ['setuju', 'Persetujuan'],
                ]}
            />

            <form
                onSubmit={submit}
                noValidate
                className={cn(cardClass, 'mt-5 flex flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
            >
                {step === 0 && (
                    <>
                        <RequiredNote />
                        <Field label="Nama lengkap" htmlFor="nama" required error={e.nama} hint="Sesuai KTP.">
                            <input
                                id="nama"
                                className={inputClass}
                                value={d.nama}
                                onChange={(ev) => form.setData('nama', ev.target.value)}
                                autoComplete="name"
                                {...fieldA11y('nama', e.nama, true)}
                            />
                        </Field>
                        <Field
                            label="NIK"
                            htmlFor="nik"
                            required
                            error={e.nik}
                            hint={nikDigits.length > 0 && nikDigits.length < 16 ? `${nikDigits.length} dari 16 angka` : '16 angka, tertera di KTP.'}
                        >
                            <input
                                id="nik"
                                inputMode="numeric"
                                className={cn(inputClass, 'font-mono tracking-wider')}
                                value={groupNik(d.nik)}
                                onChange={(ev) => form.setData('nik', ev.target.value.replace(/\D/g, '').slice(0, 16))}
                                autoComplete="off"
                                {...fieldA11y('nik', e.nik, true)}
                            />
                        </Field>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="Tanggal lahir" htmlFor="tanggal_lahir" required error={e.tanggal_lahir}>
                                <input
                                    id="tanggal_lahir"
                                    type="date"
                                    className={inputClass}
                                    value={d.tanggal_lahir}
                                    max={new Date().toISOString().slice(0, 10)}
                                    min="1900-01-02"
                                    onChange={(ev) => form.setData('tanggal_lahir', ev.target.value)}
                                    autoComplete="bday"
                                    {...fieldA11y('tanggal_lahir', e.tanggal_lahir)}
                                />
                            </Field>
                            <fieldset className="flex flex-col gap-2" aria-describedby={e.jenis_kelamin ? 'jenis_kelamin-error' : undefined}>
                                <legend className="mb-1.5 text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                    Jenis kelamin <span className="text-[var(--tcd-danger,#b42318)]">*</span>
                                </legend>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        ['L', 'Laki-laki'],
                                        ['P', 'Perempuan'],
                                    ].map(([v, label]) => (
                                        <label
                                            key={v}
                                            className={cn(
                                                'flex h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-[15px]',
                                                d.jenis_kelamin === v
                                                    ? 'border-[var(--t-navy,#003d68)] bg-[var(--tcd-info-soft,#eef4f9)] font-semibold'
                                                    : 'border-[var(--tcd-border-strong,#d5dee6)]',
                                            )}
                                        >
                                            <input
                                                type="radio"
                                                name="jenis_kelamin"
                                                value={v}
                                                checked={d.jenis_kelamin === v}
                                                onChange={() => form.setData('jenis_kelamin', v)}
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </div>
                                {e.jenis_kelamin && (
                                    <p id="jenis_kelamin-error" className="text-sm font-medium text-[var(--tcd-danger,#b42318)]">
                                        {e.jenis_kelamin}
                                    </p>
                                )}
                            </fieldset>
                            <Field label="Pendidikan terakhir" htmlFor="pendidikan" required error={e.pendidikan}>
                                <Select value={d.pendidikan} onValueChange={(v) => form.setData('pendidikan', v)}>
                                    <SelectTrigger id="pendidikan" className={triggerClass} {...fieldA11y('pendidikan', e.pendidikan)}>
                                        <SelectValue placeholder="Pilih pendidikan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {pendidikan.map((p) => (
                                            <SelectItem key={p.value} value={p.value}>
                                                {p.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Pekerjaan" htmlFor="pekerjaan" required error={e.pekerjaan} hint="Pilih dari daftar atau tulis sendiri.">
                                <input
                                    id="pekerjaan"
                                    list="daftar-pekerjaan"
                                    className={inputClass}
                                    value={d.pekerjaan}
                                    maxLength={80}
                                    onChange={(ev) => form.setData('pekerjaan', ev.target.value)}
                                    autoComplete="organization-title"
                                    {...fieldA11y('pekerjaan', e.pekerjaan, true)}
                                />
                                <datalist id="daftar-pekerjaan">
                                    {pekerjaan.map((p) => (
                                        <option key={p} value={p} />
                                    ))}
                                </datalist>
                            </Field>
                        </div>
                        {web ? (
                            <Field
                                label="Nomor HP atau WhatsApp (opsional)"
                                htmlFor="telepon"
                                error={e.telepon}
                                hint="Bila diisi, petugas bisa mengabari perkembangan pengaduan lewat nomor ini."
                            >
                                <input
                                    id="telepon"
                                    type="tel"
                                    inputMode="tel"
                                    className={cn(inputClass, 'font-mono')}
                                    value={d.telepon}
                                    onChange={(ev) => form.setData('telepon', ev.target.value.replace(/[^\d+ ()-]/g, '').slice(0, 20))}
                                    autoComplete="tel"
                                    placeholder="0812 3456 7890"
                                    {...fieldA11y('telepon', e.telepon, true)}
                                />
                            </Field>
                        ) : (
                            <Field
                                label="Nomor WhatsApp"
                                htmlFor="wa"
                                hint="Nomor yang Anda pakai untuk menghubungi kami. Tidak bisa diubah di sini."
                            >
                                <div className="relative">
                                    <input
                                        id="wa"
                                        className={cn(inputClass, 'pr-10 font-mono')}
                                        value={nomor_tersamar ?? ''}
                                        disabled
                                        aria-describedby="wa-hint"
                                    />
                                    <Lock
                                        className="absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-[var(--tcd-text-3,#647280)]"
                                        aria-hidden="true"
                                    />
                                </div>
                            </Field>
                        )}
                        <Field label="Surel (opsional)" htmlFor="surel" error={e.surel} hint="Untuk menerima salinan kabar pengaduan.">
                            <input
                                id="surel"
                                type="email"
                                className={inputClass}
                                value={d.surel}
                                onChange={(ev) => form.setData('surel', ev.target.value)}
                                autoComplete="email"
                                {...fieldA11y('surel', e.surel, true)}
                            />
                        </Field>
                    </>
                )}

                {step === 1 && (
                    <>
                        <RequiredNote />
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="Provinsi" htmlFor="provinsi" required error={e.provinsi}>
                                <Select value={d.provinsi} onValueChange={(v) => form.setData('provinsi', v)}>
                                    <SelectTrigger id="provinsi" className={triggerClass} {...fieldA11y('provinsi', e.provinsi)}>
                                        <SelectValue placeholder="Pilih provinsi" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PROVINCES.map((p) => (
                                            <SelectItem key={p} value={p}>
                                                {p}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Kabupaten/kota" htmlFor="kabupaten" required error={e.kabupaten}>
                                <input
                                    id="kabupaten"
                                    className={inputClass}
                                    value={d.kabupaten}
                                    onChange={(ev) => form.setData('kabupaten', ev.target.value)}
                                    {...fieldA11y('kabupaten', e.kabupaten)}
                                />
                            </Field>
                            <Field label="Kecamatan" htmlFor="kecamatan">
                                <input
                                    id="kecamatan"
                                    className={inputClass}
                                    value={d.kecamatan}
                                    onChange={(ev) => form.setData('kecamatan', ev.target.value)}
                                />
                            </Field>
                            <Field label="Desa/kelurahan" htmlFor="desa">
                                <input id="desa" className={inputClass} value={d.desa} onChange={(ev) => form.setData('desa', ev.target.value)} />
                            </Field>
                        </div>
                        <Field label="Alamat (opsional)" htmlFor="alamat" hint="Nama jalan, RT/RW, atau patokan.">
                            <input
                                id="alamat"
                                className={inputClass}
                                value={d.alamat}
                                onChange={(ev) => form.setData('alamat', ev.target.value)}
                                aria-describedby="alamat-hint"
                            />
                        </Field>

                        <fieldset className="flex flex-col gap-2.5" aria-describedby={e.hubungan ? 'hubungan-error' : undefined}>
                            <legend id="hubungan" className="mb-1 text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                Hubungan Anda dengan transmigrasi <span className="text-[var(--tcd-danger,#b42318)]">*</span>
                            </legend>
                            {hubungan.map((h) => (
                                <label
                                    key={h.value}
                                    className={cn(
                                        'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors',
                                        d.hubungan === h.value
                                            ? 'border-[var(--t-navy,#003d68)] bg-[var(--tcd-info-soft,#e8f0f7)]'
                                            : 'border-[var(--tcd-border-strong,#d9dfe6)] hover:bg-[var(--tcd-muted,#f6f8fa)]',
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name="hubungan"
                                        value={h.value}
                                        checked={d.hubungan === h.value}
                                        onChange={() => form.setData('hubungan', h.value)}
                                        className="mt-1"
                                    />
                                    <span>
                                        <span className="block text-[15px] font-semibold text-[var(--tcd-text,#0f2233)]">{h.label}</span>
                                        <span className="block text-[13px] text-[var(--tcd-text-2,#4a5868)]">{HUBUNGAN_DESC[h.value]}</span>
                                    </span>
                                </label>
                            ))}
                            {e.hubungan && (
                                <p id="hubungan-error" className="text-sm font-medium text-[var(--tcd-danger,#b42318)]">
                                    {e.hubungan}
                                </p>
                            )}
                        </fieldset>

                        {asksKawasan && (
                            <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
                                <Field
                                    label={
                                        d.hubungan === 'penduduk_setempat'
                                            ? 'Kawasan transmigrasi terdekat'
                                            : d.hubungan === 'eks_transmigran'
                                              ? 'Nama kawasan atau desa eks UPT'
                                              : 'Kawasan/UPT'
                                    }
                                    htmlFor="kawasan"
                                    required={needsKawasan}
                                    error={e.kawasan}
                                >
                                    <input
                                        id="kawasan"
                                        className={inputClass}
                                        value={d.kawasan}
                                        onChange={(ev) => form.setData('kawasan', ev.target.value)}
                                        {...fieldA11y('kawasan', e.kawasan)}
                                    />
                                </Field>
                                {needsKawasan && (
                                    <Field label="Tahun penempatan" htmlFor="tahun_penempatan" error={e.tahun_penempatan}>
                                        <input
                                            id="tahun_penempatan"
                                            inputMode="numeric"
                                            maxLength={4}
                                            className={cn(inputClass, 'font-mono')}
                                            value={d.tahun_penempatan}
                                            onChange={(ev) => form.setData('tahun_penempatan', ev.target.value.replace(/\D/g, '').slice(0, 4))}
                                            {...fieldA11y('tahun_penempatan', e.tahun_penempatan)}
                                        />
                                    </Field>
                                )}
                            </div>
                        )}
                    </>
                )}

                {step === 2 && (
                    <>
                        <Summary
                            title="Data diri"
                            onEdit={() => setStep(0)}
                            rows={[
                                ['Nama', d.nama],
                                ['NIK', nikDigits ? `${nikDigits.slice(0, 4)} •••• •••• ${nikDigits.slice(12)}` : ''],
                                [
                                    'Lahir',
                                    d.tanggal_lahir
                                        ? new Date(`${d.tanggal_lahir}T00:00:00`).toLocaleDateString('id-ID', {
                                              day: 'numeric',
                                              month: 'long',
                                              year: 'numeric',
                                          })
                                        : '',
                                ],
                                ['Jenis kelamin', d.jenis_kelamin === 'L' ? 'Laki-laki' : d.jenis_kelamin === 'P' ? 'Perempuan' : ''],
                                ['Pendidikan', pendidikan.find((p) => p.value === d.pendidikan)?.label ?? ''],
                                ['Pekerjaan', d.pekerjaan],
                                web ? ['Nomor HP', d.telepon || '—'] : ['WhatsApp', nomor_tersamar ?? ''],
                                ['Surel', d.surel || '—'],
                            ]}
                        />
                        <Summary
                            title="Alamat"
                            onEdit={() => setStep(1)}
                            rows={[
                                ['Wilayah', [d.desa, d.kecamatan, d.kabupaten, d.provinsi].filter(Boolean).join(', ')],
                                ['Alamat', d.alamat || '—'],
                                [
                                    'Hubungan',
                                    [hubunganLabel, d.kawasan, d.tahun_penempatan ? `penempatan ${d.tahun_penempatan}` : '']
                                        .filter(Boolean)
                                        .join(', '),
                                ],
                            ]}
                        />
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[var(--tcd-muted,#f6f8fa)] px-4 py-3.5 text-[14px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                            <input
                                type="checkbox"
                                checked={d.setuju}
                                onChange={(ev) => form.setData('setuju', ev.target.checked)}
                                className="mt-1"
                                id="setuju"
                            />
                            <span>
                                Saya menyatakan data ini benar dan setuju data dipakai Kementerian Transmigrasi untuk menangani pengaduan saya, sesuai{' '}
                                <a
                                    href="/kebijakan-privasi"
                                    target="_blank"
                                    className="font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2"
                                >
                                    Kebijakan Privasi
                                </a>
                                .
                            </span>
                        </label>
                    </>
                )}

                <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
                    {step > 0 ? (
                        <button type="button" className={outlineButtonClass} onClick={() => setStep((s) => s - 1)}>
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali
                        </button>
                    ) : (
                        <span />
                    )}
                    <button type="submit" className={primaryButtonClass} disabled={!stepValid[step] || form.processing}>
                        {form.processing ? (
                            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : step < 2 ? (
                            <ArrowRight className="h-5 w-5" aria-hidden="true" />
                        ) : (
                            <Check className="h-5 w-5" aria-hidden="true" />
                        )}
                        {form.processing ? 'Menyimpan…' : step < 2 ? 'Lanjut' : 'Kirim data'}
                    </button>
                </div>
            </form>

            <div className="mt-6 flex items-start gap-3 px-1 text-[13px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tcd-success,#0d7a5f)]" aria-hidden="true" />
                <p>
                    Kami tidak meminta foto KTP, swafoto, atau kata sandi. NIK ditampilkan tersamar ke petugas dan tidak dikirim ke asisten AI maupun
                    ke isi chat.
                </p>
            </div>
        </Shell>
    );
}

function Summary({ title, rows, onEdit }: { title: string; rows: [string, string][]; onEdit: () => void }) {
    return (
        <section className="rounded-xl border border-[var(--tcd-border,#e6ebf0)]">
            <div className="flex items-center justify-between border-b border-[var(--tcd-border,#e6ebf0)] px-4 py-2.5">
                <h2 className="text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">{title}</h2>
                <button type="button" onClick={onEdit} className="text-sm font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline">
                    Ubah
                </button>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-1.5 px-4 py-3 text-[14px]">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-[var(--tcd-text-2,#4a5868)]">{k}</dt>
                        <dd className="min-w-0 break-words text-[var(--tcd-text,#0f2233)]">{v}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function Done({ kode, konfirmasi }: Props) {
    const [copied, setCopied] = useState(false);
    if (!konfirmasi) return null;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(konfirmasi.pesan);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            /* abaikan */
        }
    };

    return (
        <Shell
            heading="Data Anda sudah kami terima"
            subtitle="Satu langkah lagi: kirim pesan konfirmasi ke WhatsApp Contact Center dari nomor yang sama."
        >
            <div className={cn(cardClass, 'flex flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}>
                <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--tcd-success,#0d7a5f)]" aria-hidden="true" />
                    <p className="text-[15px] text-[var(--tcd-text,#0f2233)]">
                        Data pelapor untuk pengaduan <strong className="font-mono">{kode}</strong> tersimpan. Pesan konfirmasi ini memastikan nomor
                        WhatsApp Anda benar.
                    </p>
                </div>
                <p className="rounded-xl border border-[#cfe9d8] bg-[#f1faf4] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line text-[var(--tcd-text,#0f2233)]">
                    {konfirmasi.pesan}
                </p>
                <div className="flex flex-col gap-3 sm:flex-row">
                    {konfirmasi.url && (
                        <a href={konfirmasi.url} className={cn(primaryButtonClass, 'bg-[#1f8f4e] hover:bg-[#187a42]')}>
                            <MessageCircle className="h-5 w-5" aria-hidden="true" /> Kirim konfirmasi ke WhatsApp
                        </a>
                    )}
                    <button type="button" onClick={copy} className={outlineButtonClass}>
                        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                        {copied ? 'Tersalin' : 'Salin pesan'}
                    </button>
                </div>
                <p className="text-[13px] text-[var(--tcd-text-2,#4a5868)]">
                    Bila tombol hijau tidak membuka WhatsApp, salin pesannya lalu kirim manual ke nomor Contact Center yang Anda hubungi sebelumnya.
                </p>
            </div>
        </Shell>
    );
}

/** Chat web: data langsung terkonfirmasi, warga kembali ke chat. */
function DoneWeb({ akun }: { akun: Props['akun'] }) {
    return (
        <Shell heading="Data Anda sudah kami terima" subtitle="Petugas sudah bisa melihat data pelapor Anda dan melanjutkan laporan di chat.">
            <div className={cn(cardClass, 'flex flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}>
                <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--tcd-success,#0d7a5f)]" aria-hidden="true" />
                    <p className="text-[15px] text-[var(--tcd-text,#0f2233)]">
                        Data pelapor tersimpan. NIK Anda tampil tersamar bagi petugas dan tidak dikirim ke asisten AI.
                    </p>
                </div>
                {akun === 'dibuat' && (
                    <div className="rounded-xl border border-[var(--tcd-success-border,#a7dcc4)] bg-[var(--tcd-success-soft,#ecf8f2)] px-4 py-3.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                        <strong>Akun Contact Center Anda sudah dibuat dan Anda sudah masuk di perangkat ini.</strong> Laporan berikutnya tidak perlu
                        mengisi formulir ini lagi. Untuk masuk dari perangkat lain, buat kata sandi lewat tombol &quot;Buat kata sandi&quot; di chat.
                    </div>
                )}
                {akun === 'sudah_ada' && (
                    <div className="rounded-xl border border-[var(--tcd-warning-border,#f3d9a4)] bg-[var(--tcd-warning-soft,#fdf6e7)] px-4 py-3.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                        NIK ini sudah terdaftar di Contact Center. Masuk dengan akun Anda supaya laporan dan riwayatnya tersimpan di satu tempat.{' '}
                        <a href="/masuk" className="font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2">
                            Masuk
                        </a>
                    </div>
                )}
                <a href="/chat" className={cn(primaryButtonClass, 'w-fit')}>
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Kembali ke chat
                </a>
            </div>
        </Shell>
    );
}

function Unavailable({ status, wa_cc, kanal }: Props) {
    const used = status === 'dipakai';
    if (kanal === 'web') {
        return (
            <Shell
                heading={used ? 'Formulir ini sudah diisi' : 'Formulir ini sudah tidak berlaku'}
                subtitle={
                    used
                        ? 'Data pelapor untuk laporan ini sudah tersimpan. Bila ada yang perlu diubah, sampaikan ke petugas di chat.'
                        : 'Formulir data pelapor hanya berlaku 24 jam dan sekali pakai. Petugas bisa mengirim formulir baru di chat.'
                }
            >
                <a href="/chat" className={cn(primaryButtonClass, 'w-fit')}>
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Kembali ke chat
                </a>
            </Shell>
        );
    }
    return (
        <Shell
            heading={used ? 'Link ini sudah dipakai' : 'Link ini sudah tidak berlaku'}
            subtitle={
                used
                    ? 'Data pelapor untuk pengaduan ini sudah diisi. Bila ingin mengubah data, hubungi petugas lewat WhatsApp.'
                    : 'Link pendaftaran hanya berlaku 24 jam dan sekali pakai. Minta link baru ke petugas lewat WhatsApp.'
            }
        >
            <div className={cn(cardClass, 'flex flex-col gap-4 p-6 sm:p-8')}>
                <p className="text-[15px] text-[var(--tcd-text,#0f2233)]">
                    Balas chat petugas di WhatsApp dengan pesan <strong>"Minta link pendaftaran baru"</strong>.
                </p>
                {wa_cc && (
                    <a
                        href={`https://wa.me/${wa_cc.replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent('Minta link pendaftaran baru')}`}
                        className={cn(primaryButtonClass, 'w-fit bg-[#1f8f4e] hover:bg-[#187a42]')}
                    >
                        <MessageCircle className="h-5 w-5" aria-hidden="true" /> Hubungi WhatsApp Contact Center
                    </a>
                )}
            </div>
        </Shell>
    );
}
