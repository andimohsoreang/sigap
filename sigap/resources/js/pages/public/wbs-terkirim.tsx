import { Link } from '@inertiajs/react';
import { ArrowRight, Check, Copy, KeyRound } from 'lucide-react';
import { useRef, useState } from 'react';

import { cardClass, outlineButtonClass, primaryButtonClass } from '@/components/sigap/tara-form';
import TaraPage from '@/components/sigap/tara-shell';
import { cn } from '@/lib/utils';

interface Props {
    nomor: string;
    /** Kode akses asli. Hanya dikirim server satu kali lewat flash sesi. */
    kode: string;
}

type Salinan = 'nomor' | 'kode' | 'keduanya';

const LANGKAH = [
    { label: 'Diterima', desc: 'Laporan Anda tercatat dan masuk ke Inspektorat.' },
    { label: 'Ditelaah', desc: 'Inspektorat memeriksa pokok laporan dan buktinya. Bila perlu, Anda diminta menambah informasi.' },
    { label: 'Ditindaklanjuti', desc: 'Laporan yang cukup dasar diproses lebih lanjut.' },
    { label: 'Selesai', desc: 'Laporan ditutup. Inspektorat dapat menyampaikan keterangan lewat pesan.' },
];

/** Halaman setelah laporan WBS terkirim: nomor dan kode akses, tampil sekali. */
export default function WbsTerkirim({ nomor, kode }: Props) {
    const [tersalin, setTersalin] = useState<Salinan | null>(null);
    const [gagal, setGagal] = useState(false);
    const timer = useRef<number | null>(null);

    // Nomor dan kode sengaja tidak disimpan di peramban (localStorage, URL); hanya disalin atas permintaan pelapor.
    const salin = async (apa: Salinan) => {
        const teks = apa === 'nomor' ? nomor : apa === 'kode' ? kode : `Nomor laporan WBS: ${nomor}\nKode akses: ${kode}`;
        try {
            await navigator.clipboard.writeText(teks);
            setGagal(false);
            setTersalin(apa);
            if (timer.current) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setTersalin(null), 2500);
        } catch {
            setTersalin(null);
            setGagal(true);
        }
    };

    return (
        <TaraPage
            launcher={false}
            title="Laporan WBS Terkirim"
            active="katalog"
            breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Lapor Pelanggaran (WBS)', href: '/wbs' }, { label: 'Laporan terkirim' }]}
            eyebrow="Whistleblowing System (WBS)"
            heading="Laporan Anda sudah diterima"
            subtitle="Simpan nomor laporan dan kode akses di bawah ini sebelum meninggalkan halaman."
            compact
        >
            <div className="mx-auto flex max-w-[860px] flex-col gap-6 px-4 py-10 sm:px-6 lg:py-14">
                <section
                    data-tour="wbsform.tanda-terima"
                    aria-labelledby="simpan"
                    className={cn(cardClass, 'flex flex-col gap-5 p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8')}
                >
                    <h2 id="simpan" className="font-heading text-xl leading-tight font-bold text-[var(--tcd-heading,var(--t-deep))]">
                        Nomor laporan dan kode akses
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Nilai
                            label="Nomor laporan"
                            value={nomor}
                            tersalin={tersalin === 'nomor'}
                            onSalin={() => salin('nomor')}
                            salinLabel="Salin nomor laporan"
                        />
                        <Nilai
                            label="Kode akses"
                            value={kode}
                            tersalin={tersalin === 'kode'}
                            onSalin={() => salin('kode')}
                            salinLabel="Salin kode akses"
                        />
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <button type="button" onClick={() => salin('keduanya')} className={cn(outlineButtonClass, 'w-full sm:w-fit')}>
                            {tersalin === 'keduanya' ? (
                                <Check className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : (
                                <Copy className="h-[18px] w-[18px]" aria-hidden="true" />
                            )}
                            {tersalin === 'keduanya' ? 'Keduanya tersalin' : 'Salin keduanya'}
                        </button>
                        <p role="status" className="text-sm text-[var(--tcd-text-2,#4a5868)]">
                            {gagal
                                ? 'Tidak dapat menyalin otomatis. Catat nomor dan kode secara manual.'
                                : tersalin
                                  ? 'Tersalin. Tempel dan simpan di tempat yang hanya Anda ketahui.'
                                  : ''}
                        </p>
                    </div>

                    <div
                        role="note"
                        className="flex gap-3 rounded-2xl border border-[var(--tcd-warning-border,#f1d9a8)] bg-[var(--tcd-warning-soft,#fdf3e1)] p-5"
                    >
                        <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tcd-warning,#9a5b00)]" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="font-semibold text-[var(--tcd-heading,var(--t-deep))]">Kode akses hanya ditampilkan satu kali</p>
                            <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                                Kode ini tidak dapat dikirim ulang atau dipulihkan, termasuk oleh petugas. Tanpa kode, Anda tidak dapat memantau
                                laporan atau membaca pesan dari Inspektorat. Halaman ini juga tidak dapat dibuka lagi setelah ditutup atau dimuat
                                ulang.
                            </p>
                        </div>
                    </div>
                </section>

                <section aria-labelledby="selanjutnya" className={cn(cardClass, 'p-6 sm:p-8')}>
                    <h2 id="selanjutnya" className="font-heading text-xl leading-tight font-bold text-[var(--tcd-heading,var(--t-deep))]">
                        Yang terjadi selanjutnya
                    </h2>
                    <ol className="mt-5 flex flex-col gap-4">
                        {LANGKAH.map((l, i) => (
                            <li key={l.label} className="flex gap-3">
                                <span className="font-heading flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--tcd-gold-soft,#f6ecd9)] text-sm font-bold text-[var(--tcd-bronze,#8b682b)]">
                                    {i + 1}
                                </span>
                                <span>
                                    <span className="block text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">{l.label}</span>
                                    <span className="block text-sm leading-snug text-[var(--tcd-text-2,#4a5868)]">{l.desc}</span>
                                </span>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-5 text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                        Status laporan, termasuk bila laporan tidak dapat ditindaklanjuti, tampil di halaman Pantau Laporan. Di sana Anda juga dapat
                        mengirim tambahan informasi.
                    </p>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                        <Link href="/wbs/pantau" className={primaryButtonClass}>
                            Pantau laporan <ArrowRight className="h-5 w-5" aria-hidden="true" />
                        </Link>
                        <Link href="/" className={cn(outlineButtonClass, 'h-[52px]')}>
                            Kembali ke beranda
                        </Link>
                    </div>
                </section>
            </div>
        </TaraPage>
    );
}

function Nilai({
    label,
    value,
    tersalin,
    onSalin,
    salinLabel,
}: {
    label: string;
    value: string;
    tersalin: boolean;
    onSalin: () => void;
    salinLabel: string;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-2 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] p-4 sm:p-5">
            <p className="text-xs font-semibold tracking-[0.1em] text-[var(--tcd-text-3,#6d7681)] uppercase">{label}</p>
            <p className="font-mono text-[22px] leading-tight font-semibold break-all text-[var(--tcd-heading,var(--t-deep))] select-all sm:text-[26px]">
                {value}
            </p>
            <button
                type="button"
                onClick={onSalin}
                aria-label={salinLabel}
                className="mt-1 flex h-11 w-fit items-center gap-2 rounded-full border border-[var(--tcd-border-strong,#d9dfe6)] bg-[var(--tcd-surface,#fff)] px-4 text-sm font-semibold text-[var(--tcd-link,var(--t-navy))] transition-colors hover:bg-[var(--tcd-muted-2,#e8edf2)] focus-visible:ring-4 focus-visible:ring-[#003d68]/15 focus-visible:outline-none"
            >
                {tersalin ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {tersalin ? 'Tersalin' : 'Salin'}
            </button>
        </div>
    );
}
