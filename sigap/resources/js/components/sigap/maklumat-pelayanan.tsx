import { ClipboardList, Expand, Gauge, TicketCheck, type LucideIcon } from 'lucide-react';
import { useState, type CSSProperties } from 'react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useLang } from '@/lib/i18n';

/**
 * Maklumat Pelayanan di beranda, tepat sebelum bagian "Cepat, tapi tetap
 * bertanggung jawab". Kiri: gambar naskah maklumat. Kanan: cara warga menilai
 * layanan (survei kepuasan pasca-penanganan, lihat SurveyQuestionnaire).
 *
 * GAMBAR saat ini berkas CONTOH. Ganti dengan pindaian maklumat resmi yang
 * sudah ditandatangani (taruh di public/images/maklumat/ lalu ubah path dan
 * ukurannya di sini).
 */

// ?v= dinaikkan setiap gambar diganti: Cloudflare menyimpan berkas statis 7 hari.
const GAMBAR = { src: '/images/maklumat/maklumat-pelayanan.svg?v=2', width: 1262, height: 994 };

const NILAI: { icon: LucideIcon; title: string; desc: string }[] = [
    {
        icon: TicketCheck,
        title: 'Tiket selesai, survei dibuka',
        desc: 'Saat laporan Anda dinyatakan selesai, survei kepuasan dapat diisi dari halaman Lacak Tiket. Bila Anda mengisi email, tautannya juga kami kirim. Pengisiannya kurang dari 2 menit.',
    },
    {
        icon: ClipboardList,
        title: 'Nilai 9 unsur pelayanan',
        desc: 'Unsur U1 sampai U9: persyaratan, prosedur, waktu penyelesaian, biaya, produk layanan, kompetensi dan perilaku petugas, penanganan pengaduan, serta sarana dan prasarana. Skala 1 sampai 4.',
    },
    {
        icon: Gauge,
        title: 'Diolah menjadi indeks kepuasan',
        desc: 'Jawaban dihitung menjadi indeks 25 sampai 100 sesuai Permenpan RB Nomor 14 Tahun 2017. Bila masalah Anda belum teratasi, tiket ditinjau ulang petugas.',
    },
];

const delay = (s: number) => ({ '--d': `${s}s` }) as CSSProperties;

/** Ringkasan IKM dari SurveyQuestionnaire::publicSummary(). */
export interface IkmPublik {
    tahun: { tahun: number; indeks: number | null; mutu: { huruf: string; mutu: string } | null; responden: number }[];
    unsur_tahun: number | null;
    unsur: { kode: string; aspek: string; rata: number | null }[];
}

const dec = (n: number) => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Hasil IKM tahun berjalan (dan tahun lalu bila ada), wajib diumumkan ke publik. */
function HasilIkm({ ikm }: { ikm: IkmPublik }) {
    const { t } = useLang();

    const [now, ...prev] = ikm.tahun;
    if (!now) return null;

    return (
        <div
            data-reveal
            style={delay(0.36)}
            aria-labelledby="hasil-ikm"
            role="group"
            data-tour="beranda.ikm"
            className="rounded-2xl border border-[var(--tcd-border,#dfe6ec)] bg-[var(--tcd-muted,#f2f5f8)] p-5"
        >
            <p id="hasil-ikm" className="text-sm font-semibold text-[var(--tcd-text-2,#4a5a68)]">
                {t('Indeks Kepuasan Masyarakat')} {now.tahun}
            </p>
            {now.indeks === null ? (
                <p className="mt-1.5 text-[15px] text-[var(--tcd-text-2,#4a5a68)]">{t('Belum ada survei yang masuk tahun ini.')}</p>
            ) : (
                <>
                    <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-heading text-4xl font-bold text-[var(--tcd-heading,var(--t-deep))] tabular-nums">
                            {dec(now.indeks)}
                        </span>
                        {now.mutu && (
                            <span className="text-base font-semibold text-[var(--tcd-success,#0d7a5f)]">
                                {t('Mutu')} {now.mutu.huruf}, {t(now.mutu.mutu).toLowerCase()}
                            </span>
                        )}
                    </p>
                    <p className="mt-1 text-sm text-[var(--tcd-text-2,#4a5a68)]">
                        {t('Dari')} {now.responden.toLocaleString('id-ID')} {t('responden, skala 25 sampai 100.')}
                    </p>
                </>
            )}
            {prev.map((y) => (
                <p key={y.tahun} className="mt-3 border-t border-[var(--tcd-border,#dfe6ec)] pt-3 text-sm text-[var(--tcd-text-2,#4a5a68)]">
                    {t('Tahun')} {y.tahun}:{' '}
                    <strong className="text-[var(--tcd-heading,var(--t-deep))] tabular-nums">{y.indeks === null ? '-' : dec(y.indeks)}</strong>
                    {y.mutu && (
                        <>
                            {t(', mutu')} {y.mutu.huruf}
                        </>
                    )}{' '}
                    ({y.responden.toLocaleString('id-ID')} {t('responden)')}
                </p>
            ))}
        </div>
    );
}

export default function MaklumatPelayanan({ ikm }: { ikm?: IkmPublik }) {
    const { t } = useLang();

    const [open, setOpen] = useState(false);

    return (
        <section aria-labelledby="maklumat-pelayanan" className="bg-[var(--tcd-surface,#fff)] py-14 sm:py-24">
            <div className="mx-auto grid max-w-[1312px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:px-16">
                <figure data-tour="beranda.maklumat" data-reveal className="mx-auto w-full max-w-[640px] lg:max-w-none">
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-haspopup="dialog"
                        aria-label={t('Lihat Maklumat Pelayanan ukuran penuh')}
                        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-[20px] border border-[var(--tcd-border,#dfe6ec)] bg-white shadow-[0_24px_60px_-28px_rgba(2,43,74,0.35)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--tcd-link,var(--t-navy))]"
                    >
                        <img
                            src={GAMBAR.src}
                            alt={t('Naskah Maklumat Pelayanan Contact Center Kementerian Transmigrasi')}
                            width={GAMBAR.width}
                            height={GAMBAR.height}
                            loading="lazy"
                            decoding="async"
                            className="block h-auto w-full"
                        />
                        <span className="absolute right-3 bottom-5 flex items-center gap-1.5 rounded-full bg-[var(--t-deep)]/85 px-3 py-1.5 text-xs font-semibold text-white transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
                            <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('Lihat ukuran penuh')}
                        </span>
                    </button>
                </figure>

                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent className="transi-page z-[120] w-[calc(100vw-32px)] max-w-[calc(100vw-32px)] gap-0 overflow-hidden rounded-[20px] border-0 bg-white p-0 sm:w-[min(1100px,calc(100vw-64px))] sm:max-w-[min(1100px,calc(100%-64px))] [&>button:last-child]:top-3 [&>button:last-child]:right-3 [&>button:last-child]:rounded-full [&>button:last-child]:bg-[var(--t-deep)] [&>button:last-child]:p-2 [&>button:last-child]:text-white [&>button:last-child]:opacity-100 [&>button:last-child]:hover:bg-[var(--t-navy)]">
                        <DialogTitle className="sr-only">{t('Maklumat Pelayanan')}</DialogTitle>
                        <DialogDescription className="sr-only">
                            {t('Naskah Maklumat Pelayanan Contact Center Kementerian Transmigrasi.')}
                        </DialogDescription>
                        <img
                            src={GAMBAR.src}
                            alt={t('Naskah Maklumat Pelayanan Contact Center Kementerian Transmigrasi')}
                            width={GAMBAR.width}
                            height={GAMBAR.height}
                            className="block h-auto max-h-[calc(100dvh-64px)] w-full object-contain"
                        />
                    </DialogContent>
                </Dialog>

                <div className="flex flex-col gap-8">
                    <div className="flex flex-col gap-4">
                        <p data-reveal className="text-xs font-semibold tracking-[0.12em] text-[var(--tcd-bronze,#8b682b)] uppercase sm:text-[13px]">
                            {t('Maklumat pelayanan')}
                        </p>
                        <h2
                            id="maklumat-pelayanan"
                            data-reveal
                            style={delay(0.08)}
                            className="font-heading text-[30px] leading-[1.15] font-bold tracking-[-0.015em] text-balance text-[var(--tcd-heading,var(--t-deep))] sm:text-[40px]"
                        >
                            {t('Maklumat Pelayanan dan')} <span className="text-[var(--tcd-info,#0d6b8a)]">{t('Penilaian')}</span>
                        </h2>
                        <p
                            data-reveal
                            style={delay(0.16)}
                            className="max-w-[560px] text-base leading-[1.6] text-[var(--tcd-text-2,#4a5a68)] sm:text-[17px]"
                        >
                            {t(
                                'Komitmen kami dalam memberikan pelayanan publik dan internal yang transparan, cepat, serta profesional. Berikut penilaian langsung dari para pengguna layanan Contact Center Kementerian Transmigrasi.',
                            )}
                        </p>
                    </div>

                    <ol data-tour="beranda.penilaian" className="flex flex-col gap-6">
                        {NILAI.map((n, i) => (
                            <li
                                key={n.title}
                                data-reveal
                                style={delay(0.12 + i * 0.08)}
                                className="flex gap-4 border-t border-[var(--tcd-border,#dfe6ec)] pt-5"
                            >
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tcd-muted,#f2f5f8)] text-[var(--tcd-link,var(--t-navy))]">
                                    <n.icon className="h-[22px] w-[22px]" aria-hidden="true" />
                                </span>
                                <div className="flex min-w-0 flex-col gap-1.5">
                                    <h3 className="font-heading text-lg leading-[1.3] font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                        {t(n.title)}
                                    </h3>
                                    <p className="text-[15px] leading-[1.6] text-[var(--tcd-text-2,#4a5a68)]">{t(n.desc)}</p>
                                </div>
                            </li>
                        ))}
                    </ol>

                    {ikm && <HasilIkm ikm={ikm} />}
                </div>
            </div>
        </section>
    );
}
