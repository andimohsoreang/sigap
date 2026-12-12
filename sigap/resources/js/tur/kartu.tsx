import { CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

import { ATRIBUT_LAPISAN, cariSorot } from './dom';
import { KELAS_A11Y, TOMBOL_KEDUA, TOMBOL_TEKS, TOMBOL_UTAMA, useKotak } from './lapisan-tur';
import { kotakLubang, letakPopover, type Letak } from './letak';
import type { Tur } from './types';

/**
 * Kartu kecil di pojok bawah (tawaran tur, "Lanjutkan panduan?") dan tips sekali tampil.
 * Tidak mengambil fokus dan tidak menghalangi halaman. Lapisannya sengaja di
 * bawah dialog aplikasi (z-50) supaya tidak menimpa dialog yang dibuka belakangan.
 */

const KARTU =
    'border border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)] font-sans text-[var(--tcd-text,#0f2233)] shadow-[0_16px_40px_-12px_rgba(1,14,26,0.4)]';

/**
 * Letak kartu. Panel admin: pojok kanan bawah. Halaman publik: di HP tepat di atas
 * tombol Aksesibilitas (kiri bawah) dan TARA (kanan bawah); di layar lebar pojok kiri
 * bawah, bergeser dari tab Aksesibilitas di tepi kiri (TARA tetap di kanan bawah).
 */
function kelasLetak(admin: boolean): string {
    return admin
        ? 'right-3 bottom-3 w-[min(360px,calc(100vw-24px))] sm:right-6 sm:bottom-6'
        : 'inset-x-3 bottom-[92px] sm:inset-x-auto sm:bottom-6 sm:left-14 sm:w-[360px]';
}

function BingkaiKartu({ admin, label, children }: { admin: boolean; label: string; children: ReactNode }) {
    return createPortal(
        <aside {...{ [ATRIBUT_LAPISAN]: '' }} aria-label={label} className={cn('fixed z-[45] print:hidden', kelasLetak(admin))}>
            <div className={cn(KELAS_A11Y, KARTU, 'rounded-[18px] p-3.5 sm:p-4')}>{children}</div>
        </aside>,
        document.body,
    );
}

export function KartuTawaran({
    tur,
    admin,
    berjalan,
    onMulai,
    onNanti,
    onJangan,
}: {
    tur: Tur;
    admin: boolean;
    /** Tur ini pernah dimulai dan belum selesai: tombol utama menjadi "Lanjutkan". */
    berjalan: boolean;
    onMulai: () => void;
    onNanti: () => void;
    onJangan: () => void;
}) {
    return (
        <BingkaiKartu admin={admin} label="Tawaran panduan">
            <p className="text-xs font-semibold tracking-[0.08em] text-[var(--tcd-text-3,#667382)] uppercase">
                Panduan{tur.durasi ? ` · ${tur.durasi}` : ''}
            </p>
            <p role="status" className="font-heading mt-1 text-base leading-snug font-bold text-[var(--tcd-heading,var(--t-deep))]">
                {tur.judul}
            </p>
            {/* Di HP kartu dibuat ringkas (tanpa ringkasan) supaya tidak menutupi isi halaman. */}
            {tur.ringkas && <p className="mt-1 hidden text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)] sm:block">{tur.ringkas}</p>}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 sm:mt-3">
                <button type="button" onClick={onMulai} className={TOMBOL_UTAMA}>
                    {berjalan ? 'Lanjutkan' : 'Mulai'}
                </button>
                <button type="button" onClick={onNanti} className={TOMBOL_KEDUA}>
                    Nanti
                </button>
                <button type="button" onClick={onJangan} className={TOMBOL_TEKS}>
                    Jangan tampilkan lagi
                </button>
            </div>
        </BingkaiKartu>
    );
}

export function KartuJeda({
    tur,
    admin,
    petunjuk,
    onLanjut,
    onTutup,
}: {
    tur: Tur;
    admin: boolean;
    /** Diisi bila tur tidak bisa dilanjutkan dari halaman ini dan tidak ada alamat untuk dibuka. */
    petunjuk: string | null;
    onLanjut: () => void;
    onTutup: () => void;
}) {
    return (
        <BingkaiKartu admin={admin} label="Lanjutkan panduan">
            <p role="status" className="font-heading text-base leading-snug font-bold text-[var(--tcd-heading,var(--t-deep))]">
                Lanjutkan panduan?
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">{petunjuk ?? `Panduan "${tur.judul}" belum selesai.`}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                {!petunjuk && (
                    <button type="button" onClick={onLanjut} className={TOMBOL_UTAMA}>
                        Lanjutkan
                    </button>
                )}
                <button type="button" onClick={onTutup} className={TOMBOL_KEDUA}>
                    Tutup panduan
                </button>
            </div>
        </BingkaiKartu>
    );
}

/**
 * Tombol kecil pembuka Pusat Panduan untuk halaman publik yang tidak punya tombol
 * sendiri (tanpa header atau footer bersama). Di HP di kanan atas, di bawah header,
 * supaya tidak menutupi kolom ketik atau tombol melayang di bawah; di layar lebar
 * berupa tab di tepi kanan, sejajar tab Aksesibilitas di tepi kiri.
 */
export function TombolCadangan({ onBuka }: { onBuka: () => void }) {
    return createPortal(
        <button
            {...{ [ATRIBUT_LAPISAN]: '' }}
            type="button"
            onClick={onBuka}
            aria-label="Pusat Panduan"
            title="Pusat Panduan"
            className="fixed top-[76px] right-3 z-[45] flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)] text-[var(--tcd-link,var(--t-navy))] shadow-[0_6px_18px_rgba(2,43,74,0.18)] hover:bg-[var(--tcd-muted,#f2f5f8)] sm:top-[38%] sm:right-0 sm:h-12 sm:w-11 sm:rounded-none sm:rounded-l-2xl sm:border-r-0 print:hidden"
        >
            <CircleHelp className="h-5 w-5" aria-hidden="true" />
        </button>,
        document.body,
    );
}

/** Pemberitahuan singkat dari mesin tur, mis. panduan yang diminta belum bisa ditampilkan. */
export function KartuInfo({ admin, teks, onTutup }: { admin: boolean; teks: string; onTutup: () => void }) {
    return (
        <BingkaiKartu admin={admin} label="Pemberitahuan panduan">
            <p role="status" className="text-sm leading-relaxed text-[var(--tcd-text,#0f2233)]">
                {teks}
            </p>
            <div className="mt-3 flex justify-end">
                <button type="button" onClick={onTutup} className={TOMBOL_KEDUA}>
                    Tutup
                </button>
            </div>
        </BingkaiKartu>
    );
}

/** Tips sekali tampil: popover kecil menempel di elemennya, satu tombol "Mengerti". */
export function Tips({ tur, sorot, onMengerti, onHilang }: { tur: Tur; sorot: string; onMengerti: () => void; onHilang: () => void }) {
    const [el, setEl] = useState<HTMLElement | null>(() => cariSorot(sorot));
    const [letak, setLetak] = useState<Letak | null>(null);
    const bingkai = useRef<HTMLDivElement>(null);
    const idJudul = useId();
    const idTeks = useId();
    const langkah = tur.langkah[0];

    const cariUlang = useCallback(() => setEl(cariSorot(sorot)), [sorot]);
    const kotak = useKotak(el, cariUlang);

    useEffect(() => {
        if (!el) onHilang();
    }, [el, onHilang]);

    const layar = { width: window.innerWidth, height: window.innerHeight };
    const lubang = kotak ? kotakLubang(kotak, layar, 4) : null;
    // Elemen tergulir keluar layar: tips disembunyikan dulu, bukan mengambang tanpa sasaran.
    const diLayar = Boolean(
        kotak && kotak.top + kotak.height > 0 && kotak.top < layar.height && kotak.left + kotak.width > 0 && kotak.left < layar.width,
    );

    useLayoutEffect(() => {
        const b = bingkai.current;
        if (!b || !lubang) return;
        const sisi = b.getBoundingClientRect();
        const baru = letakPopover(lubang, { width: sisi.width, height: sisi.height }, { width: window.innerWidth, height: window.innerHeight }, 10);
        setLetak((lama) => (lama && lama.left === baru.left && lama.top === baru.top ? lama : baru));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `lubang` objek baru tiap render; yang dipantau nilainya
    }, [lubang?.left, lubang?.top, lubang?.width, lubang?.height]);

    // Esc menutup tips hanya saat fokus berada di dalamnya (tidak merebut Esc milik halaman).
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            onMengerti();
        }
    };

    if (!lubang || !langkah) return null;

    return createPortal(
        <div {...{ [ATRIBUT_LAPISAN]: '' }} className={cn('print:hidden', !diLayar && 'hidden')}>
            <div
                aria-hidden="true"
                className="pointer-events-none fixed z-[45] rounded-[10px]"
                style={{
                    left: lubang.left,
                    top: lubang.top,
                    width: lubang.width,
                    height: lubang.height,
                    boxShadow: '0 0 0 3px #ffbf00, 0 0 0 5px #022b4a',
                }}
            />
            <div
                ref={bingkai}
                className={cn('fixed z-[45] w-[min(300px,calc(100vw-24px))]', !letak && 'opacity-0')}
                style={{ left: letak?.left ?? 0, top: letak?.top ?? 0 }}
            >
                <div
                    role="group"
                    aria-labelledby={idJudul}
                    aria-describedby={idTeks}
                    onKeyDown={onKeyDown}
                    className={cn(KELAS_A11Y, KARTU, 'rounded-[14px] p-3.5')}
                >
                    <p role="status" id={idJudul} className="font-heading text-[15px] leading-snug font-bold text-[var(--tcd-heading,var(--t-deep))]">
                        {langkah.judul}
                    </p>
                    <p id={idTeks} className="mt-1 text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                        {langkah.teks}
                    </p>
                    <div className="mt-2.5 flex justify-end">
                        <button type="button" onClick={onMengerti} className={cn(TOMBOL_UTAMA, 'min-h-9 px-4')}>
                            Mengerti
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
