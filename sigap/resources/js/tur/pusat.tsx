import * as Dialog from '@radix-ui/react-dialog';
import { Check, Clock, RefreshCw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { cn } from '@/lib/utils';

import { KELAS_A11Y, TOMBOL_KEDUA, TOMBOL_UTAMA } from './lapisan-tur';
import {
    alamatMulai,
    bagianPusat,
    cariTur,
    cocokHalaman,
    keadaanTur,
    labelKeadaan,
    posisiUntukAsal,
    susunLangkah,
    type KeadaanTur,
    type PetaProgres,
} from './logika';
import { muatLaporan, type BarisLaporan } from './penyimpanan';
import type { KonteksTur, Tur } from './types';

/**
 * Pusat Panduan: lembar samping berisi semua tur yang berlaku untuk pengguna
 * ini ("Mulai di sini", "Halaman ini", per kelompok, "Contoh kasus"), lengkap
 * dengan statusnya. Untuk Super Admin ada ringkasan pemakaian (angka saja).
 */

/** Di atas jumlah ini kolom cari ditampilkan. */
const BATAS_CARI = 12;

function LencanaStatus({ keadaan, posisi }: { keadaan: KeadaanTur; posisi?: number }) {
    const label = labelKeadaan(keadaan, posisi);
    const selesai = keadaan.status === 'selesai' && !keadaan.diperbarui;
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold',
                selesai
                    ? 'border-[var(--tcd-success-border,#b7dfd2)] bg-[var(--tcd-success-soft,#e7f4ef)] text-[var(--tcd-success,#0d6b54)]'
                    : keadaan.diperbarui || keadaan.status === 'berjalan'
                      ? 'border-[var(--tcd-info-border,#bcd6ee)] bg-[var(--tcd-info-soft,#e8f0f7)] text-[var(--tcd-info,#0b5589)]'
                      : 'border-[var(--tcd-border-strong,#cdd6df)] text-[var(--tcd-text-2,#4a5868)]',
            )}
        >
            {selesai && <Check className="h-3 w-3" aria-hidden="true" />}
            {keadaan.diperbarui && <RefreshCw className="h-3 w-3" aria-hidden="true" />}
            {label}
        </span>
    );
}

function BarisTur({
    tur,
    ctx,
    url,
    progres,
    onMulai,
}: {
    tur: Tur;
    ctx: KonteksTur;
    url: string;
    progres: PetaProgres;
    onMulai: (tur: Tur) => void;
}) {
    const keadaan = keadaanTur(tur, progres[tur.kode]);
    const langkah = susunLangkah(tur, ctx);
    const posisi = keadaan.status === 'berjalan' && !keadaan.diperbarui ? posisiUntukAsal(langkah, keadaan.langkah) + 1 : undefined;
    const bisaMulai = langkah.length > 0 && (cocokHalaman(tur.halaman, url) || alamatMulai(tur) !== null);
    const labelTombol = posisi ? 'Lanjutkan' : keadaan.status === 'belum' || keadaan.diperbarui ? 'Mulai' : 'Ulangi';

    return (
        <li className="rounded-[14px] border border-[var(--tcd-border,#e3e8ee)] p-3.5">
            <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-[15px] leading-snug font-semibold text-[var(--tcd-heading,var(--t-deep))]">{tur.judul}</p>
                <LencanaStatus keadaan={keadaan} posisi={posisi} />
            </div>
            {tur.ringkas && <p className="mt-1 text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">{tur.ringkas}</p>}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs text-[var(--tcd-text-3,#667382)]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {[tur.durasi, `${langkah.length} langkah`].filter(Boolean).join(' · ')}
                </p>
                {bisaMulai ? (
                    <button
                        type="button"
                        onClick={() => onMulai(tur)}
                        aria-label={`${labelTombol} panduan ${tur.judul}`}
                        className={cn(keadaan.status === 'selesai' && !keadaan.diperbarui ? TOMBOL_KEDUA : TOMBOL_UTAMA, 'min-h-9 px-4')}
                    >
                        {labelTombol}
                    </button>
                ) : (
                    <p className="basis-full text-sm text-[var(--tcd-text-2,#4a5868)]">
                        {tur.petunjukBuka ?? 'Buka halaman yang dijelaskan panduan ini, lalu tekan tombol Panduan.'}
                    </p>
                )}
            </div>
        </li>
    );
}

function Laporan({ daftar }: { daftar: Tur[] }) {
    const [baris, setBaris] = useState<BarisLaporan[] | null>(null);
    const [galat, setGalat] = useState(false);
    const [memuat, setMemuat] = useState(false);
    const perKode = useMemo(() => new Map(daftar.map((t) => [t.kode, t])), [daftar]);

    const muat = () => {
        if (baris || memuat) return;
        setMemuat(true);
        setGalat(false);
        muatLaporan()
            .then(setBaris)
            .catch(() => setGalat(true))
            .finally(() => setMemuat(false));
    };

    return (
        <details
            className="rounded-[14px] border border-[var(--tcd-border,#e3e8ee)]"
            onToggle={(e) => {
                if ((e.currentTarget as HTMLDetailsElement).open) muat();
            }}
        >
            <summary className="cursor-pointer px-3.5 py-3 text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                Pemakaian panduan
            </summary>
            <div className="border-t border-[var(--tcd-border,#e3e8ee)] px-3.5 py-3">
                <p className="text-sm text-[var(--tcd-text-2,#4a5868)]">Jumlah pengguna per panduan. Hanya angka gabungan, tanpa nama.</p>
                {memuat && (
                    <p role="status" className="mt-3 text-sm text-[var(--tcd-text-2,#4a5868)]">
                        Memuat...
                    </p>
                )}
                {galat && (
                    <p role="alert" className="mt-3 text-sm text-[var(--tcd-danger,#b42318)]">
                        Laporan belum bisa dimuat.{' '}
                        <button type="button" onClick={muat} className="font-semibold underline underline-offset-4">
                            Coba lagi
                        </button>
                    </p>
                )}
                {baris && baris.length === 0 && <p className="mt-3 text-sm text-[var(--tcd-text-2,#4a5868)]">Belum ada panduan yang dipakai.</p>}
                {baris && baris.length > 0 && (
                    <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[340px] text-left text-sm">
                            <thead className="text-xs text-[var(--tcd-text-3,#667382)]">
                                <tr>
                                    <th scope="col" className="py-1.5 pr-2 font-semibold">
                                        Panduan
                                    </th>
                                    <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                                        Selesai
                                    </th>
                                    <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                                        Dilewati
                                    </th>
                                    <th scope="col" className="py-1.5 pl-2 text-right font-semibold">
                                        Berjalan
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {baris.map((b) => {
                                    const tur = perKode.get(b.kode);
                                    const berhenti = b.berhenti_di;
                                    const judulLangkah = berhenti ? tur?.langkah[berhenti.langkah]?.judul : undefined;
                                    return (
                                        <tr key={b.kode} className="border-t border-[var(--tcd-border,#e3e8ee)] align-top">
                                            <th scope="row" className="py-2 pr-2 font-normal">
                                                <span className="block font-medium text-[var(--tcd-text,#0f2233)]">{tur?.judul ?? b.kode}</span>
                                                {berhenti && (
                                                    <span className="block text-xs text-[var(--tcd-text-3,#667382)]">
                                                        Paling sering berhenti di langkah {berhenti.langkah + 1}
                                                        {judulLangkah ? ` (${judulLangkah})` : ''}: {berhenti.jumlah} orang
                                                    </span>
                                                )}
                                            </th>
                                            <td className="px-2 py-2 text-right tabular-nums">{b.selesai}</td>
                                            <td className="px-2 py-2 text-right tabular-nums">{b.dilewati}</td>
                                            <td className="py-2 pl-2 text-right tabular-nums">{b.berjalan}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </details>
    );
}

export default function PusatPanduan({
    daftar,
    ctx,
    url,
    progres,
    onMulai,
    onTutup,
}: {
    daftar: Tur[];
    ctx: KonteksTur;
    url: string;
    progres: PetaProgres;
    onMulai: (tur: Tur) => void;
    onTutup: () => void;
}) {
    const [kata, setKata] = useState('');
    const bagian = useMemo(() => bagianPusat(daftar, ctx, url), [daftar, ctx, url]);
    const semua = useMemo(() => {
        const unik = new Map<string, Tur>();
        for (const b of bagian) for (const t of b.tur) unik.set(t.kode, t);
        return [...unik.values()];
    }, [bagian]);
    const hasilCari = kata.trim() ? cariTur(semua, kata) : null;

    const daftarTur = (kunci: string, tur: Tur[]) => (
        <ul className="flex flex-col gap-2.5">
            {tur.map((t) => (
                <BarisTur key={`${kunci}:${t.kode}`} tur={t} ctx={ctx} url={url} progres={progres} onMulai={onMulai} />
            ))}
        </ul>
    );

    return (
        <Dialog.Root
            open
            onOpenChange={(buka) => {
                if (!buka) onTutup();
            }}
        >
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[300] bg-[rgba(1,14,26,0.55)]" />
                <Dialog.Content
                    className={cn(
                        'fixed inset-y-0 right-0 z-[301] flex w-full max-w-[460px] flex-col border-l border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)] font-sans text-[var(--tcd-text,#0f2233)] shadow-[0_0_60px_-10px_rgba(1,14,26,0.5)] outline-none',
                    )}
                >
                    <div className={cn(KELAS_A11Y, 'flex min-h-0 flex-1 flex-col')}>
                        <div className="flex items-start justify-between gap-3 border-b border-[var(--tcd-border,#e3e8ee)] px-5 py-4">
                            <div className="min-w-0">
                                <Dialog.Title className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                                    Pusat Panduan
                                </Dialog.Title>
                                <Dialog.Description className="mt-0.5 text-sm text-[var(--tcd-text-2,#4a5868)]">
                                    Panduan langkah demi langkah di layar, sesuai halaman dan hak akses Anda.
                                </Dialog.Description>
                            </div>
                            <Dialog.Close
                                aria-label="Tutup Pusat Panduan"
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--tcd-text-2,#4a5868)] hover:bg-[var(--tcd-muted,#f2f5f8)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,var(--t-navy))]"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </Dialog.Close>
                        </div>

                        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
                            {semua.length > BATAS_CARI && (
                                <label className="relative block">
                                    <span className="sr-only">Cari panduan</span>
                                    <Search
                                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--tcd-text-3,#667382)]"
                                        aria-hidden="true"
                                    />
                                    <input
                                        type="search"
                                        value={kata}
                                        onChange={(e) => setKata(e.target.value)}
                                        placeholder="Cari panduan"
                                        className="h-11 w-full rounded-full border border-[var(--tcd-border-strong,#cdd6df)] bg-transparent pr-4 pl-10 text-[15px] text-[var(--tcd-text,#0f2233)] placeholder:text-[var(--tcd-text-3,#667382)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,var(--t-navy))]"
                                    />
                                </label>
                            )}

                            {semua.length === 0 && (
                                <p className="text-[15px] text-[var(--tcd-text-2,#4a5868)]">Belum ada panduan untuk halaman dan akun ini.</p>
                            )}

                            {hasilCari ? (
                                <section aria-label="Hasil pencarian">
                                    <p role="status" className="mb-2.5 text-sm text-[var(--tcd-text-2,#4a5868)]">
                                        {hasilCari.length > 0 ? `${hasilCari.length} panduan ditemukan` : 'Tidak ada panduan yang cocok.'}
                                    </p>
                                    {daftarTur('cari', hasilCari)}
                                </section>
                            ) : (
                                bagian.map((b) => (
                                    <section key={b.kunci} aria-label={b.judul}>
                                        <h3 className="mb-2.5 text-xs font-semibold tracking-[0.1em] text-[var(--tcd-text-3,#667382)] uppercase">
                                            {b.judul}
                                        </h3>
                                        {daftarTur(b.kunci, b.tur)}
                                    </section>
                                ))
                            )}

                            {ctx.peran === 'super_admin' && <Laporan daftar={daftar} />}
                        </div>
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
