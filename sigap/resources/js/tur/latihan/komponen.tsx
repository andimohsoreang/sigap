import { Button } from '@/components/ui/button';
import { Pill } from '@/layouts/admin-layout';
import { formatDateTime } from '@/lib/sigap';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, CircleAlert, CircleCheck, CircleX, ExternalLink, Minus, Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';

import { areaDari, peranDari } from './area';
import { hitung, persen, type HasilUji, type Hitungan, type PetaHasil } from './logika';
import type { SebabGagal, Skenario, UseCase } from './types';

/**
 * Tampilan use case latihan di halaman Tour: kartu use case yang bisa dibuka,
 * blok skenario (berhasil atau gagal), dan tanda hasil uji tiap skenario.
 */

export const LABEL_SEBAB: Record<SebabGagal, string> = {
    isian: 'Isian tidak sah',
    akses: 'Hak akses',
    keadaan: 'Keadaan data',
    batas: 'Batas terlampaui',
    sesi: 'Sesi atau tautan',
    sistem: 'Layanan pendukung',
};

export type SimpanHasil = (kode: string, hasil: 'lulus' | 'gagal' | null, catatan?: string) => void;

/** Batang kemajuan uji: hijau sesuai, merah tidak sesuai, sisanya belum diuji. */
export function BatangUji({ h, className }: { h: Hitungan; className?: string }) {
    const lulus = persen(h.lulus, h.skenario);
    const gagal = persen(h.tidakLulus, h.skenario);
    return (
        <div
            className={cn('flex h-1.5 overflow-hidden rounded-full bg-[var(--acd-muted,#eef1f4)]', className)}
            role="img"
            aria-label={`${h.lulus} sesuai, ${h.tidakLulus} tidak sesuai, ${h.belum} belum diuji dari ${h.skenario} skenario`}
        >
            <span className="bg-[var(--adm-success)]" style={{ width: `${lulus}%` }} />
            <span className="bg-[var(--adm-danger)]" style={{ width: `${gagal}%` }} />
        </div>
    );
}

export function RingkasUji({ h }: { h: Hitungan }) {
    if (h.lulus + h.tidakLulus === 0) return <span className="text-xs text-[var(--adm-text-3)]">Belum diuji</span>;
    return (
        <span className="flex items-center gap-2 text-xs text-[var(--adm-text-2)] tabular-nums">
            <span className="flex items-center gap-1 text-[var(--adm-success)]">
                <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {h.lulus}
                <span className="sr-only"> sesuai</span>
            </span>
            {h.tidakLulus > 0 && (
                <span className="flex items-center gap-1 text-[var(--adm-danger)]">
                    <CircleX className="h-3.5 w-3.5" aria-hidden="true" />
                    {h.tidakLulus}
                    <span className="sr-only"> tidak sesuai</span>
                </span>
            )}
            <span className="text-[var(--adm-text-3)]">dari {h.skenario}</span>
        </span>
    );
}

function Butir({ judul, isi, urut }: { judul: string; isi?: string[]; urut?: boolean }) {
    if (!isi || isi.length === 0) return null;
    const Daftar = urut ? 'ol' : 'ul';
    return (
        <div>
            <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">{judul}</p>
            <Daftar className={cn('mt-1.5 space-y-1 pl-5 text-sm leading-relaxed text-[var(--adm-text)]', urut ? 'list-decimal' : 'list-disc')}>
                {isi.map((b, i) => (
                    <li key={i} className="marker:text-[var(--adm-text-3)]">
                        {b}
                    </li>
                ))}
            </Daftar>
        </div>
    );
}

/**
 * Tanda hasil uji satu skenario. Di layar disebut "Sesuai" dan "Tidak sesuai" (disimpan sebagai
 * lulus/gagal) supaya tidak tertukar dengan jenis skenario: skenario gagal yang ditolak sistem
 * persis seperti tertulis berarti hasil ujinya sesuai.
 */
function TandaUji({ skenario, uji, onSimpan }: { skenario: Skenario; uji?: HasilUji; onSimpan: SimpanHasil }) {
    const id = useId();
    const [menulis, setMenulis] = useState(false);
    const [catatan, setCatatan] = useState(uji?.catatan ?? '');

    useEffect(() => {
        setCatatan(uji?.catatan ?? '');
    }, [uji?.catatan]);

    const tandai = (hasil: 'lulus' | 'gagal') => {
        // Menandai gagal membuka catatan: penguji biasanya perlu menulis apa yang tidak sesuai.
        if (hasil === 'gagal' && uji?.hasil !== 'gagal') setMenulis(true);
        onSimpan(skenario.kode, hasil, catatan);
    };

    const simpanCatatan = () => {
        if (!uji) return;
        onSimpan(skenario.kode, uji.hasil, catatan);
        setMenulis(false);
    };

    return (
        <div className="mt-4 border-t border-dashed border-[var(--adm-border)] pt-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-semibold text-[var(--adm-text-2)]">Hasil uji</span>
                <Button
                    type="button"
                    size="sm"
                    variant={uji?.hasil === 'lulus' ? 'default' : 'outline'}
                    className={cn(
                        'h-8 gap-1.5 px-3 text-[13px]',
                        uji?.hasil === 'lulus' && 'bg-[var(--adm-success)] text-white hover:bg-[var(--adm-success)]/90',
                    )}
                    aria-pressed={uji?.hasil === 'lulus'}
                    onClick={() => tandai('lulus')}
                >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Sesuai
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant={uji?.hasil === 'gagal' ? 'default' : 'outline'}
                    className={cn(
                        'h-8 gap-1.5 px-3 text-[13px]',
                        uji?.hasil === 'gagal' && 'bg-[var(--adm-danger)] text-white hover:bg-[var(--adm-danger)]/90',
                    )}
                    aria-pressed={uji?.hasil === 'gagal'}
                    onClick={() => tandai('gagal')}
                >
                    <CircleX className="h-3.5 w-3.5" aria-hidden="true" /> Tidak sesuai
                </Button>
                {uji && (
                    <>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 gap-1.5 px-2.5 text-[13px]"
                            onClick={() => setMenulis((v) => !v)}
                        >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {uji.catatan ? 'Ubah catatan' : 'Catatan'}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 gap-1.5 px-2.5 text-[13px] text-[var(--adm-text-2)]"
                            onClick={() => {
                                setMenulis(false);
                                onSimpan(skenario.kode, null);
                            }}
                        >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Hapus tanda
                        </Button>
                    </>
                )}
            </div>
            {uji && !menulis && (
                <p className="mt-2 text-xs text-[var(--adm-text-3)]">
                    Ditandai {uji.oleh}
                    {uji.waktu ? `, ${formatDateTime(uji.waktu)}` : ''}
                    {uji.catatan ? (
                        <>
                            . Catatan: <span className="text-[var(--adm-text-2)]">{uji.catatan}</span>
                        </>
                    ) : (
                        '.'
                    )}
                </p>
            )}
            {uji && menulis && (
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                        <label htmlFor={id} className="sr-only">
                            Catatan hasil uji {skenario.kode}
                        </label>
                        <textarea
                            id={id}
                            value={catatan}
                            maxLength={500}
                            rows={2}
                            onChange={(e) => setCatatan(e.target.value)}
                            placeholder="Tulis yang tidak sesuai: apa yang tampil, apa yang seharusnya."
                            className="w-full rounded-lg border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm text-[var(--adm-text)] outline-none placeholder:text-[var(--adm-text-3)] focus-visible:border-[var(--adm-primary)] focus-visible:ring-2 focus-visible:ring-[var(--adm-primary)]/25"
                        />
                    </div>
                    <Button type="button" size="sm" className="h-9 px-3.5" onClick={simpanCatatan}>
                        Simpan catatan
                    </Button>
                </div>
            )}
        </div>
    );
}

export function BlokSkenario({ skenario, uji, onSimpan }: { skenario: Skenario; uji?: HasilUji; onSimpan: SimpanHasil }) {
    const berhasil = skenario.jenis === 'berhasil';
    return (
        <section
            aria-label={`${skenario.kode}: ${skenario.judul}`}
            className={cn(
                'rounded-xl border bg-[var(--acd-surface,#fff)] p-4 print:break-inside-avoid',
                berhasil ? 'border-[var(--adm-border)]' : 'border-[var(--acd-danger-border,#f4c7c2)]',
            )}
        >
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <span
                    className={cn(
                        'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                        berhasil ? 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]' : 'bg-[var(--adm-danger-soft)] text-[var(--adm-danger)]',
                    )}
                    aria-hidden="true"
                >
                    {berhasil ? <Check className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">
                        {berhasil ? 'Skenario berhasil' : 'Skenario gagal'} <span className="font-mono normal-case">{skenario.kode}</span>
                    </p>
                    <h4 className="mt-0.5 text-[15px] leading-snug font-semibold text-[var(--adm-text)]">{skenario.judul}</h4>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    {skenario.sebab && <Pill tone="warning">{LABEL_SEBAB[skenario.sebab]}</Pill>}
                    <Pill tone={skenario.ubahData ? 'info' : 'neutral'}>{skenario.ubahData ? 'Mengubah data' : 'Tidak mengubah data'}</Pill>
                </div>
            </div>

            <div className="mt-3.5 grid gap-4 lg:grid-cols-2">
                <Butir judul="Langkah" isi={skenario.langkah} urut />
                <div className="space-y-4">
                    <Butir judul={berhasil ? 'Hasil yang diharapkan' : 'Yang terjadi'} isi={skenario.hasil} />
                    {skenario.pesan && skenario.pesan.length > 0 && (
                        <div>
                            <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">Teks yang tampil di layar</p>
                            <ul className="mt-1.5 space-y-1.5">
                                {skenario.pesan.map((p, i) => (
                                    <li
                                        key={i}
                                        className={cn(
                                            'rounded-lg border-l-2 px-3 py-1.5 text-[13px] leading-relaxed',
                                            berhasil
                                                ? 'border-[var(--adm-success)] bg-[var(--adm-success-soft)] text-[var(--adm-text)]'
                                                : 'border-[var(--adm-danger)] bg-[var(--adm-danger-soft)] text-[var(--adm-text)]',
                                        )}
                                    >
                                        {p}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <Butir judul="Cara memperbaiki" isi={skenario.pemulihan} />
                </div>
            </div>

            <TandaUji skenario={skenario} uji={uji} onSimpan={onSimpan} />
            {uji && (
                <p className="mt-3 hidden text-xs text-[var(--adm-text-2)] print:block">
                    Hasil uji: {uji.hasil === 'lulus' ? 'sesuai' : 'tidak sesuai'} ({uji.oleh}){uji.catatan ? `. ${uji.catatan}` : ''}
                </p>
            )}
        </section>
    );
}

function Rincian({ judul, children }: { judul: string; children: ReactNode }) {
    return (
        <div>
            <dt className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">{judul}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-[var(--adm-text)]">{children}</dd>
        </div>
    );
}

export function KartuUseCase({
    uc,
    skenario,
    hasil,
    terbuka,
    onBuka,
    onSimpan,
    judulTur,
    penanda,
}: {
    uc: UseCase;
    /** Skenario yang ditampilkan (sudah disaring); bisa lebih sedikit dari uc.skenario. */
    skenario: Skenario[];
    hasil: PetaHasil;
    terbuka: boolean;
    onBuka: (kode: string) => void;
    onSimpan: SimpanHasil;
    /** Judul tur per kode, untuk bagian "Tonton dulu". */
    judulTur: Record<string, string>;
    /** Penanda tur interaktif untuk kartu pertama. */
    penanda?: string;
}) {
    const idIsi = useId();
    const h = hitung(uc.skenario, hasil);
    const tersaring = skenario.length !== uc.skenario.length;

    return (
        <article
            id={uc.kode}
            data-tour={penanda}
            className="scroll-mt-24 overflow-hidden rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] print:break-inside-avoid-page"
        >
            <h3>
                <button
                    type="button"
                    aria-expanded={terbuka}
                    aria-controls={idIsi}
                    onClick={() => onBuka(uc.kode)}
                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none hover:bg-[var(--acd-muted,#f8fafc)] focus-visible:ring-2 focus-visible:ring-[var(--adm-primary)]/40 focus-visible:ring-inset sm:px-5"
                >
                    <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className="font-mono text-xs font-semibold text-[var(--adm-text-3)]">{uc.kode}</span>
                            <span className="text-xs text-[var(--adm-text-3)]">
                                {uc.tingkat === 'dasar' ? 'Dasar' : 'Lanjut'} · {uc.durasi}
                            </span>
                        </span>
                        <span className="mt-1 block text-[15px] leading-snug font-semibold text-[var(--adm-text)]">{uc.judul}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--adm-text-2)]">
                            <span>{uc.peran.map((p) => peranDari(p).label).join(', ')}</span>
                            <span className="text-[var(--adm-text-3)]">
                                {h.berhasil} berhasil, {h.gagal} gagal
                            </span>
                        </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-2 pt-0.5">
                        <RingkasUji h={h} />
                        <BatangUji h={h} className="w-20" />
                    </span>
                    <ChevronDown
                        className={cn('mt-1 h-4 w-4 shrink-0 text-[var(--adm-text-3)] transition-transform print:hidden', terbuka && 'rotate-180')}
                        aria-hidden="true"
                    />
                </button>
            </h3>

            {terbuka && (
                <div id={idIsi} className="border-t border-[var(--adm-border)] bg-[var(--acd-muted,#f8fafc)] px-4 py-4 sm:px-5">
                    <p className="max-w-[75ch] text-sm leading-relaxed text-[var(--adm-text)]">{uc.situasi}</p>

                    <dl className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
                        <Rincian judul="Mulai dari">
                            <a
                                href={uc.halaman}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 font-mono text-[13px] text-[var(--acd-link,var(--adm-primary))] underline-offset-2 hover:underline"
                            >
                                {uc.halaman}
                                <ExternalLink className="h-3.5 w-3.5 print:hidden" aria-hidden="true" />
                                <span className="sr-only">(tab baru)</span>
                            </a>
                            <span className="block text-xs text-[var(--adm-text-3)]">{areaDari(uc.area).label}</span>
                        </Rincian>
                        {uc.akses && <Rincian judul="Hak akses">{uc.akses}</Rincian>}
                    </dl>

                    <div className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
                        <Butir judul="Siapkan dulu" isi={uc.prasyarat} />
                        <Butir judul="Isian contoh" isi={uc.dataContoh} />
                        <Butir judul="Yang terjadi di belakang layar" isi={uc.dibelakang} />
                        <Butir judul="Tonton dulu di Pusat Panduan" isi={(uc.tur ?? []).map((k) => judulTur[k] ?? k)} />
                    </div>

                    {tersaring && (
                        <p className="mt-4 flex items-center gap-2 text-xs text-[var(--adm-text-2)] print:hidden">
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            Menampilkan {skenario.length} dari {uc.skenario.length} skenario sesuai saringan.
                        </p>
                    )}

                    <div className="mt-4 space-y-3">
                        {skenario.map((s) => (
                            <BlokSkenario key={s.kode} skenario={s} uji={hasil[s.kode]} onSimpan={onSimpan} />
                        ))}
                    </div>
                </div>
            )}
        </article>
    );
}
