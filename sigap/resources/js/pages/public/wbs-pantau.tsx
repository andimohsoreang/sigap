import { Link, router, useForm } from '@inertiajs/react';
import { Check, LogOut, Paperclip, Search, Send } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import {
    cardClass,
    Field,
    fieldA11y,
    inputClass,
    outlineButtonClass,
    primaryButtonClass,
    SubmitButton,
    textareaClass,
} from '@/components/sigap/tara-form';
import TaraPage from '@/components/sigap/tara-shell';
import { BerkasPicker, galatBerkas } from '@/components/sigap/wbs-berkas';
import { type WbsLaporanAkun, WbsLaporanAkunList } from '@/components/sigap/wbs-laporan-akun';
import { formatDateTime } from '@/lib/sigap';
import { cn } from '@/lib/utils';

interface Riwayat {
    id: number;
    waktu: string;
    jenis: 'dibuat' | 'status' | 'pesan_petugas' | 'pesan_pelapor';
    judul: string;
    isi: string | null;
    /** Nama berkas saja; pelapor tidak dapat mengunduh lampiran dari halaman ini. */
    berkas: { nama: string }[];
}

interface Laporan {
    nomor: string;
    judul: string;
    /** Label jenis pelanggaran. */
    jenis: string;
    status: { value: string; label: string };
    dibuat: string;
    diperbarui: string;
    langkah: { label: string; selesai: boolean; aktif: boolean }[];
    riwayat: Riwayat[];
    /** False bila status akhir (selesai atau tidak dapat ditindaklanjuti). */
    boleh_kirim: boolean;
}

interface Props {
    laporan: Laporan | null;
    /** Laporan milik akun yang sedang masuk; dapat dibuka tanpa kode akses. */
    laporan_akun?: WbsLaporanAkun[];
}

type Galat = Partial<Record<string, string>>;

/** Batas lampiran pesan pelapor (spesifikasi WBS: 0-3 berkas, aturan berkas sama dengan formulir). */
const MAKS_BERKAS_PESAN = 3;
const MAKS_MB = 5;

const PILL: Record<string, string> = {
    diterima: 'bg-[var(--tcd-info-soft,#e8f1fa)] text-[var(--tcd-info,#0b5fa5)]',
    ditelaah: 'bg-[var(--tcd-info-soft,#e8f0f7)] text-[var(--tcd-link,#003d68)]',
    ditindaklanjuti: 'bg-[var(--tcd-warning-soft,#fdf3e1)] text-[var(--tcd-warning,#9a5b00)]',
    selesai: 'bg-[var(--tcd-success-soft,#e7f4ef)] text-[var(--tcd-success,#0d7a5f)]',
    tidak_ditindaklanjuti: 'bg-[var(--tcd-muted-2,#e3e8ee)] text-[var(--tcd-text,#22313f)]',
};

/** Pantau laporan WBS dengan nomor laporan dan kode akses. */
export default function WbsPantau({ laporan, laporan_akun: laporanAkun = [] }: Props) {
    return (
        <TaraPage
            launcher={false}
            title="Pantau Laporan WBS"
            description="Pantau status laporan WBS Anda dengan nomor laporan dan kode akses."
            active="katalog"
            breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Lapor Pelanggaran (WBS)', href: '/wbs' }, { label: 'Pantau laporan' }]}
            eyebrow="Whistleblowing System (WBS)"
            heading="Pantau Laporan"
            subtitle={
                laporan
                    ? 'Status, riwayat, dan pesan dari Inspektorat untuk laporan Anda.'
                    : 'Masukkan nomor laporan dan kode akses yang Anda terima setelah laporan terkirim.'
            }
            compact
        >
            {laporan ? <Detail laporan={laporan} /> : <Masuk laporanAkun={laporanAkun} />}
        </TaraPage>
    );
}

function Masuk({ laporanAkun }: { laporanAkun: WbsLaporanAkun[] }) {
    const { data, setData, post, transform, processing, errors } = useForm({ nomor: '', kode: '' });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        transform((form) => ({ nomor: form.nomor.trim().toUpperCase(), kode: form.kode.trim() }));
        post('/wbs/pantau', {
            onError: (galat) => document.getElementById(galat.nomor ? 'nomor' : 'kode')?.focus(),
        });
    };

    return (
        <div className="mx-auto flex max-w-[560px] flex-col gap-5 px-4 py-10 sm:px-6 lg:py-14">
            {laporanAkun.length > 0 && (
                <section
                    data-tour="wbspantau.akun"
                    aria-labelledby="laporan-akun"
                    className={cn(cardClass, 'p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
                >
                    <h2 id="laporan-akun" className="font-heading text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">
                        Laporan dari akun Anda
                    </h2>
                    <p className="mt-1 text-sm text-[var(--tcd-text-2,#4a5868)]">Buka langsung tanpa kode akses.</p>
                    <WbsLaporanAkunList laporan={laporanAkun} className="mt-2" />
                </section>
            )}
            <form
                data-tour="wbspantau.masuk"
                onSubmit={submit}
                noValidate
                className={cn(cardClass, 'flex flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
            >
                <Field label="Nomor laporan" htmlFor="nomor" error={errors.nomor} hint="Diawali WBS, mis. WBS-261212-7KQ4MZ.">
                    <input
                        id="nomor"
                        name="nomor"
                        value={data.nomor}
                        onChange={(e) => setData('nomor', e.target.value)}
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={20}
                        required
                        className={cn(inputClass, 'font-mono tracking-wide uppercase')}
                        {...fieldA11y('nomor', errors.nomor, true)}
                    />
                </Field>
                <Field label="Kode akses" htmlFor="kode" error={errors.kode} hint="10 karakter. Tampil satu kali setelah laporan terkirim.">
                    <input
                        id="kode"
                        name="kode"
                        value={data.kode}
                        onChange={(e) => setData('kode', e.target.value)}
                        autoCapitalize="off"
                        autoCorrect="off"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={32}
                        required
                        className={cn(inputClass, 'font-mono tracking-wide')}
                        {...fieldA11y('kode', errors.kode, true)}
                    />
                </Field>
                <button
                    type="submit"
                    disabled={processing || !data.nomor.trim() || !data.kode.trim()}
                    className={cn(primaryButtonClass, 'w-full sm:w-fit')}
                >
                    <Search className="h-5 w-5" aria-hidden="true" />
                    {processing ? 'Memeriksa…' : 'Buka laporan'}
                </button>
            </form>

            <p data-tour="wbspantau.kode-hilang" className="text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                Kode akses tidak dapat dipulihkan. Bila kode hilang dan Anda memiliki informasi baru,{' '}
                <Link href="/wbs" className="font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2 hover:no-underline">
                    buat laporan baru
                </Link>{' '}
                dan sebutkan nomor laporan sebelumnya.
            </p>
        </div>
    );
}

function Detail({ laporan }: { laporan: Laporan }) {
    const [keluar, setKeluar] = useState(false);
    const riwayat = [...laporan.riwayat].sort((a, b) => Date.parse(b.waktu) - Date.parse(a.waktu) || b.id - a.id);
    const ditolak = laporan.status.value === 'tidak_ditindaklanjuti';

    const meta: [string, string][] = [
        ['Jenis', laporan.jenis],
        ['Dikirim', formatDateTime(laporan.dibuat)],
        ['Diperbarui', formatDateTime(laporan.diperbarui)],
    ];

    return (
        <div className="mx-auto grid max-w-[1312px] gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:px-16 lg:py-14">
            <section
                aria-labelledby="status-laporan"
                className={cn(cardClass, 'flex min-w-0 flex-col gap-6 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
            >
                <div data-tour="wbspantau.status" className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p id="status-laporan" className="text-sm text-[var(--tcd-text-2,#5b6b7a)]">
                            Status laporan Anda
                        </p>
                        <p className="mt-1 font-mono text-[22px] font-semibold break-all text-[var(--tcd-link,var(--t-navy))] sm:text-[26px]">
                            {laporan.nomor}
                        </p>
                    </div>
                    <span
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold',
                            PILL[laporan.status.value] ?? PILL.diterima,
                        )}
                    >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                        {laporan.status.label}
                    </span>
                </div>

                <ol
                    data-tour="wbspantau.tahapan"
                    className="flex flex-col gap-3 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center"
                    aria-label="Tahapan penanganan"
                >
                    {laporan.langkah.map((l, i) => {
                        const terakhir = i === laporan.langkah.length - 1;
                        return (
                            <li key={l.label} className="flex min-w-0 items-center gap-2.5 sm:flex-1" aria-current={l.aktif ? 'step' : undefined}>
                                <span
                                    className={cn(
                                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                                        l.selesai && 'border-[var(--tcd-success,#0d7a5f)] bg-[#0d7a5f] text-white',
                                        l.aktif && !l.selesai && 'border-[var(--t-gold)] bg-[var(--t-gold)]',
                                        !l.selesai && !l.aktif && 'border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)]',
                                    )}
                                >
                                    {l.selesai && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                    {l.aktif && !l.selesai && <span className="h-2 w-2 rounded-full bg-[var(--t-deep)]" />}
                                </span>
                                <span
                                    className={cn(
                                        'text-[15px]',
                                        l.selesai || l.aktif
                                            ? 'font-semibold text-[var(--tcd-heading,var(--t-deep))]'
                                            : 'text-[var(--tcd-text-3,#6d7681)]',
                                    )}
                                >
                                    {l.label}
                                    {l.selesai && <span className="sr-only"> (selesai)</span>}
                                    {l.aktif && !l.selesai && <span className="sr-only"> (tahap saat ini)</span>}
                                </span>
                                {!terakhir && (
                                    <span
                                        className={cn(
                                            'hidden h-0.5 flex-1 rounded sm:block',
                                            l.selesai ? 'bg-[#0d7a5f]' : 'bg-[var(--tcd-muted-2,#d8dee5)]',
                                        )}
                                        aria-hidden="true"
                                    />
                                )}
                            </li>
                        );
                    })}
                </ol>

                {ditolak && (
                    <p className="rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] p-5 text-[15px] leading-relaxed text-[var(--tcd-text,#22313f)]">
                        Laporan ini tidak dapat ditindaklanjuti. Bila Inspektorat menyampaikan alasannya, Anda dapat membacanya di riwayat.
                    </p>
                )}

                <div>
                    <h2 className="font-heading text-[22px] leading-tight font-bold break-words text-[var(--tcd-heading,var(--t-deep))]">
                        {laporan.judul}
                    </h2>
                </div>

                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-t border-[var(--tcd-border,#e6ebf0)] pt-5 sm:grid-cols-3">
                    {meta.map(([k, v]) => (
                        <div key={k} className="min-w-0">
                            <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--tcd-text-3,#6d7681)] uppercase">{k}</dt>
                            <dd className="mt-1 text-[15.5px] font-medium break-words text-[var(--tcd-heading,var(--t-deep))]">{v}</dd>
                        </div>
                    ))}
                </dl>

                <div
                    data-tour="wbspantau.keluar"
                    className="flex flex-col gap-3 border-t border-[var(--tcd-border,#e6ebf0)] pt-5 sm:flex-row sm:items-center sm:justify-between"
                >
                    <p className="text-sm text-[var(--tcd-text-2,#4a5868)]">
                        Selesai melihat? Tekan Keluar, terutama bila Anda memakai perangkat bersama.
                    </p>
                    <button
                        type="button"
                        disabled={keluar}
                        onClick={() => {
                            setKeluar(true);
                            router.post('/wbs/pantau/keluar', {}, { onFinish: () => setKeluar(false) });
                        }}
                        className={cn(outlineButtonClass, 'shrink-0')}
                    >
                        <LogOut className="h-[18px] w-[18px]" aria-hidden="true" /> Keluar
                    </button>
                </div>
            </section>

            <section
                data-tour="wbspantau.riwayat"
                aria-labelledby="riwayat"
                className={cn(cardClass, 'min-w-0 p-6 sm:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1')}
            >
                <h2 id="riwayat" className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                    Riwayat dan pesan
                </h2>
                {riwayat.length === 0 ? (
                    <p className="mt-3 text-sm text-[var(--tcd-text-2,#4a5868)]">Belum ada riwayat.</p>
                ) : (
                    <ol className="relative mt-5 flex flex-col gap-6 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-px before:bg-[var(--tcd-muted-2,#e3e8ee)]">
                        {riwayat.map((r, idx) => (
                            <ItemRiwayat key={r.id} item={r} terbaru={idx === 0} />
                        ))}
                    </ol>
                )}
            </section>

            {laporan.boleh_kirim ? (
                <KirimPesan />
            ) : (
                <section data-tour="wbspantau.ditutup" className={cn(cardClass, 'min-w-0 p-6 sm:p-8')}>
                    <h2 className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">Laporan sudah ditutup</h2>
                    <p className="mt-2 text-[15px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                        Tambahan informasi tidak dapat lagi dikirim untuk laporan ini. Bila Anda memiliki informasi baru,{' '}
                        <Link
                            href="/wbs"
                            className="font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2 hover:no-underline"
                        >
                            buat laporan baru
                        </Link>{' '}
                        dan sebutkan nomor laporan ini.
                    </p>
                </section>
            )}
        </div>
    );
}

function ItemRiwayat({ item, terbaru }: { item: Riwayat; terbaru: boolean }) {
    const dariPetugas = item.jenis === 'pesan_petugas';
    const dariPelapor = item.jenis === 'pesan_pelapor';
    const pesan = dariPetugas || dariPelapor;

    const lampiran = item.berkas.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-1.5" aria-label="Berkas terlampir">
            {item.berkas.map((b, i) => (
                <li key={`${b.nama}-${i}`} className="flex items-start gap-2 text-[13px] text-[var(--tcd-text-2,#4a5868)]">
                    <Paperclip className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-all">{b.nama}</span>
                </li>
            ))}
        </ul>
    );

    return (
        <li className="relative flex gap-4">
            <span
                className={cn(
                    'relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-[var(--tcd-surface,#fff)]',
                    terbaru ? 'border-[var(--t-gold)]' : 'border-[var(--tcd-success,#0d7a5f)]',
                )}
                aria-hidden="true"
            >
                <span className={cn('h-2 w-2 rounded-full', terbaru ? 'bg-[var(--t-deep)]' : 'bg-[#0d7a5f]')} />
            </span>
            <div className="min-w-0 flex-1">
                {pesan ? (
                    <div
                        className={cn(
                            'rounded-xl p-4',
                            dariPetugas
                                ? 'bg-[var(--tcd-cream,#f7f3ee)]'
                                : 'border border-[var(--tcd-info-border,#c9dcec)] bg-[var(--tcd-info-soft,#eef5fb)]',
                        )}
                    >
                        <p
                            className={cn(
                                'text-[13px] font-semibold',
                                dariPetugas ? 'text-[var(--tcd-bronze,#8b682b)]' : 'text-[var(--tcd-link,#003d68)]',
                            )}
                        >
                            {dariPetugas ? 'Pesan dari Inspektorat' : 'Tambahan informasi dari Anda'}
                        </p>
                        {item.isi && (
                            <p className="mt-1.5 text-[15px] leading-relaxed break-words whitespace-pre-line text-[var(--tcd-text,#22313f)]">
                                {item.isi}
                            </p>
                        )}
                        {lampiran}
                        <p className="mt-2 text-[13px] text-[var(--tcd-text-3,#6d7681)]">{formatDateTime(item.waktu)}</p>
                    </div>
                ) : (
                    <>
                        <p className="font-semibold text-[var(--tcd-heading,var(--t-deep))]">{item.judul}</p>
                        {item.isi && (
                            <p className="mt-1 text-[15px] leading-relaxed break-words whitespace-pre-line text-[var(--tcd-text-2,#4a5868)]">
                                {item.isi}
                            </p>
                        )}
                        {lampiran}
                        <p className="text-[13px] text-[var(--tcd-text-3,#6d7681)]">{formatDateTime(item.waktu)}</p>
                    </>
                )}
            </div>
        </li>
    );
}

function KirimPesan() {
    const { data, setData, post, processing, errors, progress, reset, clearErrors, setError } = useForm({ isi: '', bukti: [] as File[] });
    const [terkirim, setTerkirim] = useState(false);
    const err = errors as Galat;
    const galatBukti = galatBerkas(err);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTerkirim(false);
        if (data.isi.trim().length < 10) {
            setError('isi', 'Tulis tambahan informasi minimal 10 karakter.');
            document.getElementById('isi')?.focus();
            return;
        }
        clearErrors();
        post('/wbs/pantau/pesan', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setTerkirim(true);
            },
            onError: (galat) => document.getElementById(galat.isi ? 'isi' : 'bukti')?.focus(),
        });
    };

    return (
        <form
            onSubmit={submit}
            noValidate
            aria-labelledby="kirim-tambahan"
            data-tour="wbspantau.pesan"
            className={cn(cardClass, 'flex min-w-0 flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
        >
            <div>
                <h2 id="kirim-tambahan" className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                    Kirim tambahan informasi
                </h2>
                <p className="mt-1 text-sm text-[var(--tcd-text-2,#4a5868)]">
                    Gunakan untuk menjawab pertanyaan Inspektorat atau melengkapi laporan. Hanya Inspektorat yang dapat membacanya.
                </p>
            </div>

            <Field
                label="Tambahan informasi"
                htmlFor="isi"
                required
                error={err.isi}
                hint={`Minimal 10 karakter · ${data.isi.trim().length} karakter`}
            >
                <textarea
                    id="isi"
                    name="isi"
                    value={data.isi}
                    onChange={(e) => {
                        setTerkirim(false);
                        setData('isi', e.target.value);
                    }}
                    maxLength={5000}
                    rows={5}
                    required
                    className={textareaClass}
                    {...fieldA11y('isi', err.isi, true)}
                />
            </Field>

            <BerkasPicker
                id="bukti"
                label="Berkas tambahan"
                files={data.bukti}
                maks={MAKS_BERKAS_PESAN}
                maksMb={MAKS_MB}
                errors={galatBukti}
                progress={processing ? (progress?.percentage ?? null) : null}
                onChange={(files) => {
                    const keys = Object.keys(err).filter((k) => k === 'bukti' || k.startsWith('bukti.'));
                    if (keys.length > 0) clearErrors(...(keys as (keyof typeof data)[]));
                    setData('bukti', files);
                }}
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <SubmitButton busy={processing} icon={Send}>
                    Kirim
                </SubmitButton>
                <p role="status" className="text-sm font-semibold text-[var(--tcd-success,#0d7a5f)]">
                    {terkirim ? 'Tambahan informasi terkirim.' : ''}
                </p>
            </div>
        </form>
    );
}
