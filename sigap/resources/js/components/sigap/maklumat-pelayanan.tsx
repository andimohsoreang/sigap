import { ClipboardList, Expand, Gauge, TicketCheck, type LucideIcon } from 'lucide-react';
import { type CSSProperties } from 'react';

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
        title: 'Tiket selesai, survei dikirim',
        desc: 'Saat laporan Anda dinyatakan selesai, kami kirimkan tautan survei kepuasan. Pengisiannya kurang dari 2 menit.',
    },
    {
        icon: ClipboardList,
        title: 'Nilai 9 aspek layanan',
        desc: 'Mulai dari kemudahan melapor, kecepatan tanggapan, sampai kejelasan informasi, dengan skala 1 sampai 4.',
    },
    {
        icon: Gauge,
        title: 'Diolah menjadi indeks kepuasan',
        desc: 'Jawaban dihitung menjadi indeks 0–100 sesuai Permenpan RB Nomor 14 Tahun 2017. Bila masalah Anda belum teratasi, tiket ditinjau ulang petugas.',
    },
];

const delay = (s: number) => ({ '--d': `${s}s` }) as CSSProperties;

export default function MaklumatPelayanan() {
    return (
        <section aria-labelledby="maklumat-pelayanan" className="bg-[var(--tcd-surface,#fff)] py-14 sm:py-24">
            <div className="mx-auto grid max-w-[1312px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:px-16">
                <figure data-reveal className="mx-auto w-full max-w-[640px] lg:max-w-none">
                    <a
                        href={GAMBAR.src}
                        target="_blank"
                        rel="noopener"
                        className="group relative block overflow-hidden rounded-[20px] border border-[var(--tcd-border,#dfe6ec)] bg-white shadow-[0_24px_60px_-28px_rgba(2,43,74,0.35)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--tcd-link,var(--t-navy))]"
                    >
                        <img
                            src={GAMBAR.src}
                            alt="Naskah Maklumat Pelayanan Contact Center Kementerian Transmigrasi"
                            width={GAMBAR.width}
                            height={GAMBAR.height}
                            loading="lazy"
                            decoding="async"
                            className="block h-auto w-full"
                        />
                        <span className="absolute right-3 bottom-5 flex items-center gap-1.5 rounded-full bg-[var(--t-deep)]/85 px-3 py-1.5 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                            <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                            Lihat ukuran penuh
                        </span>
                    </a>
                </figure>

                <div className="flex flex-col gap-8">
                    <div className="flex flex-col gap-4">
                        <p data-reveal className="text-xs font-semibold tracking-[0.12em] text-[var(--tcd-bronze,#8b682b)] uppercase sm:text-[13px]">
                            Maklumat pelayanan
                        </p>
                        <h2
                            id="maklumat-pelayanan"
                            data-reveal
                            style={delay(0.08)}
                            className="font-heading text-[30px] leading-[1.15] font-bold tracking-[-0.015em] text-balance text-[var(--tcd-heading,var(--t-deep))] sm:text-[40px]"
                        >
                            Maklumat Pelayanan dan <span className="text-[var(--tcd-info,#0d6b8a)]">Penilaian</span>
                        </h2>
                        <p
                            data-reveal
                            style={delay(0.16)}
                            className="max-w-[560px] text-base leading-[1.6] text-[var(--tcd-text-2,#4a5a68)] sm:text-[17px]"
                        >
                            Komitmen kami dalam memberikan pelayanan publik dan internal yang transparan, cepat, serta profesional. Berikut penilaian
                            langsung dari para pengguna layanan Contact Center Kementerian Transmigrasi.
                        </p>
                    </div>

                    <ol className="flex flex-col gap-6">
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
                                        {n.title}
                                    </h3>
                                    <p className="text-[15px] leading-[1.6] text-[var(--tcd-text-2,#4a5a68)]">{n.desc}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}
