import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

import { ATRIBUT_LAPISAN, cariSorot, daftarFokus, elemenIsian, gulirKe, kotakElemen, kotakSama, terlihat, tungguSorot, type Kotak } from './dom';
import { kotakLubang, letakPopover, sisiLembar, type Letak } from './letak';
import { BATAS_HP, type LangkahSiap } from './logika';

/**
 * Lapisan tur yang sedang berjalan: layar diredupkan dengan lubang di sekitar
 * elemen yang disorot, dan popover berisi penjelasan langkah. Semua pendengar,
 * pengamat, dan pewaktu di berkas ini hanya hidup selama tur tampil.
 */

/** Batas tunggu elemen yang belum ada (data bisa dimuat belakangan). */
const TUNGGU_MS = 3000;
/** Langkah opsional tidak ditunggu lama: bila elemennya tidak ada, langsung dilewati. */
const TUNGGU_OPSIONAL_MS = 600;
/** Sebelum ini popover belum ditampilkan di tengah, supaya tidak berkedip saat elemen hampir muncul. */
const TENGGANG_MS = 250;

/** Kelas bersama popover tur, kartu tawaran, dan tips: mengikuti ukuran teks dan huruf pilihan pengunjung. */
export const KELAS_A11Y =
    "a11y-panel [html.a11y-text-1:has(.transi-page)_&]:[zoom:1.15] [html.a11y-text-2:has(.transi-page)_&]:[zoom:1.3] [html.a11y-dyslexia:has(.transi-page)_&]:[font-family:'Atkinson_Hyperlegible',sans-serif]";

const TOMBOL_UTAMA =
    'inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-5 text-sm font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,var(--t-navy))]';
const TOMBOL_KEDUA =
    'inline-flex min-h-10 items-center justify-center rounded-full border border-[var(--tcd-border-strong,#cdd6df)] px-4 text-sm font-semibold text-[var(--tcd-text,#0f2233)] hover:bg-[var(--tcd-muted,#f2f5f8)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,var(--t-navy))]';
const TOMBOL_TEKS =
    'inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-[var(--tcd-text-2,#4a5868)] underline underline-offset-4 hover:text-[var(--tcd-text,#0f2233)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,var(--t-navy))]';

export { TOMBOL_KEDUA, TOMBOL_TEKS, TOMBOL_UTAMA };

function ukuranLayar() {
    return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * Ikuti posisi elemen di layar selama elemen itu disorot: gulir, ubah ukuran
 * jendela, dan perubahan tata letak (ResizeObserver), diukur paling banyak sekali per frame.
 */
export function useKotak(el: HTMLElement | null, onHilang?: () => void): Kotak | null {
    const [kotak, setKotak] = useState<Kotak | null>(null);
    const hilang = useRef(onHilang);
    hilang.current = onHilang;

    useLayoutEffect(() => {
        if (!el) {
            setKotak(null);
            return;
        }
        let frame = 0;
        let sisaFrame = 45;
        const ukur = () => {
            frame = 0;
            if (!terlihat(el)) {
                hilang.current?.();
                return;
            }
            const k = kotakElemen(el);
            setKotak((lama) => (kotakSama(lama, k) ? lama : k));
            // Beberapa frame pertama diukur terus: mengikuti gulir halus dan transisi tata letak.
            if (sisaFrame > 0) {
                sisaFrame -= 1;
                frame = window.requestAnimationFrame(ukur);
            }
        };
        const jadwal = () => {
            if (!frame) frame = window.requestAnimationFrame(ukur);
        };
        ukur();
        window.addEventListener('scroll', jadwal, { capture: true, passive: true });
        window.addEventListener('resize', jadwal);
        const pengamat = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(jadwal) : null;
        pengamat?.observe(el);
        pengamat?.observe(document.body);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('scroll', jadwal, { capture: true });
            window.removeEventListener('resize', jadwal);
            pengamat?.disconnect();
        };
    }, [el]);

    return el ? kotak : null;
}

/** Layar di bawah 640px: popover menjadi lembar. Hanya dipantau selama komponen pemakainya tampil. */
export function useLayarHp(): boolean {
    const [hp, setHp] = useState(() => window.innerWidth < BATAS_HP);
    useEffect(() => {
        const cek = () => setHp(window.innerWidth < BATAS_HP);
        window.addEventListener('resize', cek);
        return () => window.removeEventListener('resize', cek);
    }, []);
    return hp;
}

/** Cincin di tepi lubang: kuning terang berlapis biru gelap, tetap terbaca di mode kontras tinggi dan abu-abu. */
const CINCIN = '0 0 0 3px #ffbf00, 0 0 0 6px #022b4a';
const REDUP = 'rgba(1, 14, 26, 0.62)';

function Sorotan({ lubang, interaktif }: { lubang: Kotak | null; interaktif: boolean }) {
    const penghalang: CSSProperties = { position: 'fixed', pointerEvents: 'auto' };

    if (!lubang) {
        return <div aria-hidden="true" className="fixed inset-0 z-[310]" style={{ background: REDUP, pointerEvents: 'auto' }} />;
    }

    const kanan = lubang.left + lubang.width;
    const bawah = lubang.top + lubang.height;
    return (
        <div aria-hidden="true" className="fixed inset-0 z-[310]" style={{ pointerEvents: 'none' }}>
            {/* Empat penghalang klik di sekeliling lubang; lubangnya sendiri ditutup kecuali langkah interaktif. */}
            <div style={{ ...penghalang, left: 0, top: 0, right: 0, height: Math.max(0, lubang.top) }} />
            <div style={{ ...penghalang, left: 0, top: lubang.top, width: Math.max(0, lubang.left), height: lubang.height }} />
            <div style={{ ...penghalang, left: kanan, top: lubang.top, right: 0, height: lubang.height }} />
            <div style={{ ...penghalang, left: 0, top: bawah, right: 0, bottom: 0 }} />
            {!interaktif && <div style={{ ...penghalang, left: lubang.left, top: lubang.top, width: lubang.width, height: lubang.height }} />}
            <div
                data-tur-lubang=""
                style={{
                    position: 'fixed',
                    left: lubang.left,
                    top: lubang.top,
                    width: lubang.width,
                    height: lubang.height,
                    borderRadius: 10,
                    boxShadow: `${CINCIN}, 0 0 0 200vmax ${REDUP}`,
                    pointerEvents: 'none',
                }}
            />
        </div>
    );
}

export type PropsLapisanTur = {
    judulTur: string;
    langkah: LangkahSiap[];
    posisi: number;
    /** Teks tombol utama: "Lanjut", "Selesai", atau "Buka halaman". */
    labelLanjut: string;
    onLanjut: () => void;
    onKembali: () => void;
    onTutup: () => void;
    /** Langkah opsional yang elemennya tidak ada: lewati searah perjalanan. */
    onLewati: () => void;
};

export default function LapisanTur({ judulTur, langkah, posisi, labelLanjut, onLanjut, onKembali, onTutup, onLewati }: PropsLapisanTur) {
    const siap = langkah[posisi];
    const sorot = siap.sorot;
    const opsional = Boolean(siap.langkah.opsional);
    const interaktif = Boolean(siap.langkah.interaktif);

    const [el, setEl] = useState<HTMLElement | null>(null);
    const [tampil, setTampil] = useState(false);
    const [letak, setLetak] = useState<Letak | null>(null);
    const [lembar, setLembar] = useState<'bawah' | 'atas'>('bawah');
    const hp = useLayarHp();
    const popover = useRef<HTMLDivElement>(null);
    const bingkai = useRef<HTMLDivElement>(null);
    const fokusAwal = useRef<Element | null>(null);
    const idJudul = useId();
    const idTeks = useId();

    const aksi = useRef({ onLanjut, onKembali, onTutup, onLewati });
    aksi.current = { onLanjut, onKembali, onTutup, onLewati };

    // Cari elemen langkah ini; bila belum ada, tunggu sebentar (data bisa datang belakangan).
    // `putaran` naik saat elemen yang sedang disorot hilang (mis. halaman memuat ulang datanya
    // setelah pengguna mengetik di langkah interaktif): elemen dicari lagi tanpa mengulang langkah.
    const asal = siap.asal;
    const [putaran, setPutaran] = useState(0);
    const sudahTampil = useRef<number | null>(null);
    useEffect(() => {
        const ulang = sudahTampil.current === asal;
        const tampilkan = () => {
            sudahTampil.current = asal;
            setTampil(true);
        };
        setEl(null);
        if (!ulang) setTampil(false);
        if (!sorot) {
            tampilkan();
            return;
        }
        const pakai = (ketemu: HTMLElement) => {
            if (!ulang) gulirKe(ketemu, 72, window.innerWidth < BATAS_HP ? 300 : 16);
            setEl(ketemu);
            tampilkan();
        };
        const langsung = cariSorot(sorot);
        if (langsung) {
            pakai(langsung);
            return;
        }
        const tenggang = window.setTimeout(() => {
            if (!opsional) tampilkan();
        }, TENGGANG_MS);
        const batal = tungguSorot(sorot, opsional && !ulang ? TUNGGU_OPSIONAL_MS : TUNGGU_MS, pakai, () => {
            if (opsional && !ulang) aksi.current.onLewati();
            else tampilkan();
        });
        return () => {
            window.clearTimeout(tenggang);
            batal();
        };
    }, [sorot, opsional, asal, putaran]);

    const cariUlang = useCallback(() => setPutaran((n) => n + 1), []);
    const kotak = useKotak(el, cariUlang);
    const lubang = kotak ? kotakLubang(kotak, ukuranLayar()) : null;

    // Letak popover dihitung dari ukuran aslinya, sebelum layar digambar (tanpa kedip).
    useLayoutEffect(() => {
        const p = bingkai.current;
        if (!p || !tampil) return;
        // Bingkai luar yang diukur: ukurannya sudah termasuk pembesaran teks (zoom) di dalamnya.
        const sisi = p.getBoundingClientRect();
        const ukuran = { width: sisi.width, height: sisi.height };
        const layar = ukuranLayar();
        if (hp) {
            setLembar(sisiLembar(lubang, ukuran.height, layar.height));
            return;
        }
        const baru = letakPopover(lubang, ukuran, layar);
        setLetak((lama) => (lama && lama.left === baru.left && lama.top === baru.top && lama.sisi === baru.sisi ? lama : baru));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `lubang` objek baru tiap render; yang dipantau nilainya
    }, [tampil, hp, asal, lubang?.left, lubang?.top, lubang?.width, lubang?.height]);

    // Fokus pindah ke popover di setiap langkah; pembaca layar membacakan judul dan isinya.
    useEffect(() => {
        if (tampil) popover.current?.focus({ preventScroll: true });
    }, [tampil, asal]);

    // Kembalikan fokus ke tempat semula saat tur ditutup.
    useEffect(() => {
        fokusAwal.current = document.activeElement;
        return () => {
            const asal = fokusAwal.current;
            if (asal instanceof HTMLElement && asal.isConnected) asal.focus({ preventScroll: true });
        };
    }, []);

    // Papan ketik: Esc menutup, panah kiri/kanan pindah langkah, Tab berputar di dalam popover.
    useEffect(() => {
        const dalamTur = (simpul: EventTarget | null) =>
            simpul instanceof Node && (Boolean(popover.current?.contains(simpul)) || (interaktif && Boolean(el?.contains(simpul))));

        const onKey = (e: KeyboardEvent) => {
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                aksi.current.onTutup();
                return;
            }
            if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !elemenIsian(document.activeElement)) {
                e.preventDefault();
                if (e.key === 'ArrowRight') aksi.current.onLanjut();
                else aksi.current.onKembali();
                return;
            }
            if (e.key !== 'Tab') return;
            const urutan = [...daftarFokus(popover.current), ...(interaktif ? daftarFokus(el, true) : [])];
            if (urutan.length === 0) {
                e.preventDefault();
                popover.current?.focus({ preventScroll: true });
                return;
            }
            const kini = urutan.indexOf(document.activeElement as HTMLElement);
            const berikut = e.shiftKey ? (kini <= 0 ? urutan.length - 1 : kini - 1) : kini === -1 || kini === urutan.length - 1 ? 0 : kini + 1;
            e.preventDefault();
            urutan[berikut].focus({ preventScroll: true });
        };
        // Fokus yang lolos ke halaman di balik lapisan ditarik kembali ke popover.
        const onFocus = (e: FocusEvent) => {
            if (!dalamTur(e.target)) popover.current?.focus({ preventScroll: true });
        };
        document.addEventListener('keydown', onKey, true);
        document.addEventListener('focusin', onFocus);
        return () => {
            document.removeEventListener('keydown', onKey, true);
            document.removeEventListener('focusin', onFocus);
        };
    }, [el, interaktif]);

    const pertama = posisi === 0;

    return createPortal(
        <div {...{ [ATRIBUT_LAPISAN]: '' }}>
            <Sorotan lubang={lubang} interaktif={interaktif} />
            {tampil && (
                <div
                    ref={bingkai}
                    className={cn(
                        'fixed z-[320]',
                        hp ? cn('inset-x-0', lembar === 'bawah' ? 'bottom-0' : 'top-0') : 'w-[min(380px,calc(100vw-24px))]',
                        // Belum terukur: tersembunyi tetapi tetap bisa menerima fokus.
                        !hp && !letak && 'opacity-0',
                    )}
                    style={hp ? undefined : { left: letak?.left ?? 0, top: letak?.top ?? 0 }}
                >
                    <div
                        ref={popover}
                        role="dialog"
                        aria-modal={!interaktif}
                        aria-labelledby={idJudul}
                        aria-describedby={idTeks}
                        tabIndex={-1}
                        className={cn(
                            KELAS_A11Y,
                            'flex max-h-[min(70dvh,calc(100dvh-24px))] flex-col overflow-y-auto border border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)] font-sans text-[var(--tcd-text,#0f2233)] shadow-[0_24px_60px_-12px_rgba(1,14,26,0.55)] outline-none',
                            hp
                                ? lembar === 'bawah'
                                    ? 'rounded-t-[20px] border-x-0 border-b-0 px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]'
                                    : 'rounded-b-[20px] border-x-0 border-t-0 px-5 pt-[max(16px,env(safe-area-inset-top))] pb-4'
                                : 'rounded-[18px] p-5',
                        )}
                    >
                        <div className="flex items-baseline justify-between gap-3">
                            <p className="min-w-0 truncate text-xs font-semibold tracking-[0.08em] text-[var(--tcd-text-3,#667382)] uppercase">
                                {judulTur}
                            </p>
                            <p aria-live="polite" aria-atomic="true" className="shrink-0 text-xs font-medium text-[var(--tcd-text-2,#4a5868)]">
                                Langkah {posisi + 1} dari {langkah.length}
                            </p>
                        </div>
                        <h2 id={idJudul} className="font-heading mt-2 text-lg leading-snug font-bold text-[var(--tcd-heading,var(--t-deep))]">
                            {siap.langkah.judul}
                        </h2>
                        <p id={idTeks} className="mt-1.5 text-[15px] leading-relaxed text-[var(--tcd-text,#0f2233)]">
                            {siap.langkah.teks}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                            <button type="button" onClick={onTutup} className={cn(TOMBOL_TEKS, '-ml-2')}>
                                Tutup panduan
                            </button>
                            <div className="ml-auto flex items-center gap-2">
                                {!pertama && (
                                    <button type="button" onClick={onKembali} className={TOMBOL_KEDUA}>
                                        Kembali
                                    </button>
                                )}
                                <button type="button" onClick={onLanjut} className={TOMBOL_UTAMA}>
                                    {labelLanjut}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>,
        document.body,
    );
}
