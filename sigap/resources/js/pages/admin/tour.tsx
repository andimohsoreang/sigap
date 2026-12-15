import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import AdminLayout, { AdminStat, Pill } from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';
import { SEMUA_TUR } from '@/tur/daftar';
import { AREA, areaDari, LABEL_KELOMPOK, PERAN, peranDari } from '@/tur/latihan/area';
import { SEMUA_USE_CASE } from '@/tur/latihan/daftar';
import { BatangUji, KartuUseCase, RingkasUji, type SimpanHasil } from '@/tur/latihan/komponen';
import {
    daftarUseCaseTahap,
    hitung,
    kemajuanRoadmap,
    kemajuanTahap,
    perArea,
    persen,
    SARINGAN_AWAL,
    saringanAktif,
    saringUseCase,
    semuaSkenario,
    type PetaHasil,
    type Saringan,
} from '@/tur/latihan/logika';
import { ROADMAP } from '@/tur/latihan/roadmap';
import type { InfoArea, PeranLatihan } from '@/tur/latihan/types';
import { router } from '@inertiajs/react';
import { ClipboardCheck, Clock, ListChecks, PlayCircle, Printer, Search, Target, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface BarisPemakaian {
    kode: string;
    selesai: number;
    dilewati: number;
    berjalan: number;
    berhenti_di: { langkah: number; jumlah: number } | null;
}

interface Props {
    hasil: PetaHasil;
    pemakaian: BarisPemakaian[];
}

type Tab = 'roadmap' | 'use-case' | 'pemakaian';

const TAB: { kunci: Tab; label: string }[] = [
    { kunci: 'roadmap', label: 'Roadmap latihan' },
    { kunci: 'use-case', label: 'Use case' },
    { kunci: 'pemakaian', label: 'Pemakaian tur' },
];

const KELOMPOK_AREA = (Object.keys(LABEL_KELOMPOK) as InfoArea['kelompok'][]).map((k) => ({
    kunci: k,
    label: LABEL_KELOMPOK[k],
    area: AREA.filter((a) => a.kelompok === k),
}));

const JUDUL_TUR: Record<string, string> = Object.fromEntries(SEMUA_TUR.map((t) => [t.kode, `${t.judul} (${t.durasi})`]));
const TUR_PER_KODE = new Map(SEMUA_TUR.map((t) => [t.kode, t]));

const tabDariAlamat = (): Tab => {
    if (typeof window === 'undefined') return 'roadmap';
    const h = window.location.hash.replace('#', '');
    if (h.startsWith('UC-')) return 'use-case';
    return TAB.some((t) => t.kunci === h) ? (h as Tab) : 'roadmap';
};

export default function Tour({ hasil, pemakaian }: Props) {
    const [tab, setTab] = useState<Tab>(tabDariAlamat);
    const [peran, setPeran] = useState<PeranLatihan>('layanan');
    const [saringan, setSaringan] = useState<Saringan>(SARINGAN_AWAL);
    const [terbuka, setTerbuka] = useState<Set<string>>(() => {
        const h = typeof window === 'undefined' ? '' : window.location.hash.replace('#', '');
        return new Set(h.startsWith('UC-') ? [h] : []);
    });
    // Saat mencetak, semua use case yang tampil dibuka supaya ikut tercetak.
    const [mencetak, setMencetak] = useState(false);

    useEffect(() => {
        const selesai = () => setMencetak(false);
        window.addEventListener('afterprint', selesai);
        return () => window.removeEventListener('afterprint', selesai);
    }, []);

    useEffect(() => {
        if (!mencetak) return;
        const t = window.setTimeout(() => window.print(), 60);
        return () => window.clearTimeout(t);
    }, [mencetak]);

    const pilihTab = (t: Tab) => {
        setTab(t);
        window.history.replaceState(null, '', `#${t}`);
    };

    const bukaTutup = (kode: string) =>
        setTerbuka((lama) => {
            const baru = new Set(lama);
            if (baru.has(kode)) baru.delete(kode);
            else baru.add(kode);
            return baru;
        });

    /** Dari roadmap: pindah ke tab Use case, saring ke kode itu, dan buka kartunya. */
    const bukaUseCase = (kode: string) => {
        setSaringan({ ...SARINGAN_AWAL, cari: kode });
        setTerbuka(new Set([kode]));
        setTab('use-case');
        window.history.replaceState(null, '', `#${kode}`);
    };

    const simpan: SimpanHasil = (kode, nilai, catatan) => {
        router.put(
            `/admin/tour/hasil/${kode}`,
            { hasil: nilai, catatan: nilai ? (catatan ?? '') : null },
            { preserveScroll: true, preserveState: true, only: ['hasil', 'errors', 'flash'] },
        );
    };

    const total = useMemo(() => hitung(semuaSkenario(SEMUA_USE_CASE), hasil), [hasil]);
    const tersaring = useMemo(() => saringUseCase(SEMUA_USE_CASE, saringan, hasil), [saringan, hasil]);
    const grup = useMemo(() => perArea(tersaring), [tersaring]);
    const roadmap = ROADMAP.find((r) => r.peran === peran);
    const infoPeran = peranDari(peran);
    const turDitonton = pemakaian.reduce((n, b) => n + b.selesai, 0);

    const ubah = (bagian: Partial<Saringan>) => setSaringan((s) => ({ ...s, ...bagian }));

    return (
        <AdminLayout
            title="Tour"
            subtitle="Roadmap latihan per peran, use case per fitur dari skenario berhasil sampai gagal, dan pemakaian tur."
            actions={
                <Button data-tour="tour.cetak" variant="outline" size="sm" className="h-10 gap-2 px-4 print:hidden" onClick={() => setMencetak(true)}>
                    <Printer className="h-4 w-4" aria-hidden="true" /> Cetak
                </Button>
            }
        >
            <div data-tour="tour.statistik" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4 print:hidden">
                <AdminStat
                    label="Use case"
                    value={SEMUA_USE_CASE.length}
                    unit="kasus"
                    hint={`${AREA.length} fitur, ${PERAN.length} peran`}
                    icon={ListChecks}
                />
                <AdminStat
                    label="Skenario"
                    value={total.skenario}
                    hint={`${total.berhasil} berhasil, ${total.gagal} gagal`}
                    icon={Target}
                    tone="indigo"
                />
                <AdminStat
                    label="Sudah diuji"
                    value={`${persen(total.lulus + total.tidakLulus, total.skenario)}%`}
                    hint={`${total.lulus} sesuai, ${total.tidakLulus} tidak sesuai, ${total.belum} belum`}
                    icon={ClipboardCheck}
                    tone={total.tidakLulus > 0 ? 'red' : 'green'}
                />
                <AdminStat label="Tur selesai ditonton" value={turDitonton} unit="kali" hint={`${SEMUA_TUR.length} tur tersedia`} icon={PlayCircle} />
            </div>

            <div
                role="tablist"
                aria-label="Bagian halaman Tour"
                data-tour="tour.tab"
                className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 pb-1 print:hidden"
            >
                {TAB.map((t) => (
                    <button
                        key={t.kunci}
                        type="button"
                        role="tab"
                        id={`tab-${t.kunci}`}
                        aria-selected={tab === t.kunci}
                        aria-controls={`panel-${t.kunci}`}
                        onClick={() => pilihTab(t.kunci)}
                        className={cn(
                            'h-10 shrink-0 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-[var(--adm-primary)]/40',
                            tab === t.kunci
                                ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]'
                                : 'border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] text-[var(--adm-text-2)] hover:text-[var(--adm-text)]',
                        )}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {tab === 'roadmap' && (
                <section
                    id="panel-roadmap"
                    role="tabpanel"
                    aria-labelledby="tab-roadmap"
                    className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]"
                >
                    <nav aria-label="Pilih peran" data-tour="tour.peran" className="min-w-0 print:hidden">
                        {(['publik', 'admin'] as const).map((sisi) => (
                            <div key={sisi} className="mb-4">
                                <p className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">
                                    {sisi === 'publik' ? 'Masyarakat' : 'Panel admin'}
                                </p>
                                <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
                                    {PERAN.filter((p) => p.sisi === sisi).map((p) => {
                                        const r = ROADMAP.find((x) => x.peran === p.kunci);
                                        const h = r ? kemajuanRoadmap(r, SEMUA_USE_CASE, hasil) : null;
                                        const aktif = p.kunci === peran;
                                        return (
                                            <li key={p.kunci} className="shrink-0">
                                                <button
                                                    type="button"
                                                    aria-current={aktif ? 'true' : undefined}
                                                    onClick={() => setPeran(p.kunci)}
                                                    className={cn(
                                                        'flex w-full min-w-[168px] items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--adm-primary)]/40',
                                                        aktif
                                                            ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] font-semibold text-[var(--adm-text)]'
                                                            : 'border-transparent text-[var(--adm-text-2)] hover:bg-[var(--acd-muted,#f1f4f7)] hover:text-[var(--adm-text)]',
                                                    )}
                                                >
                                                    <span className="min-w-0 truncate">{p.label}</span>
                                                    {h && h.skenario > 0 && (
                                                        <span className="shrink-0 text-xs font-normal text-[var(--adm-text-3)] tabular-nums">
                                                            {persen(h.lulus, h.skenario)}%
                                                        </span>
                                                    )}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </nav>

                    <div className="min-w-0">
                        <header className="mb-5">
                            <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">Roadmap latihan</p>
                            <h2 className="mt-1 font-[family-name:var(--font-heading)] text-xl font-bold text-[var(--adm-text)]">
                                {infoPeran.label}
                            </h2>
                            <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-[var(--adm-text-2)]">{infoPeran.ringkas}</p>
                        </header>

                        {!roadmap ? (
                            <p className="rounded-xl border border-dashed border-[var(--adm-border)] px-5 py-10 text-center text-sm text-[var(--adm-text-3)]">
                                Roadmap untuk peran ini belum ditulis.
                            </p>
                        ) : (
                            <>
                                {roadmap.persiapan.length > 0 && (
                                    <div className="mb-5 rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-4 sm:p-5">
                                        <p className="text-sm font-semibold text-[var(--adm-text)]">Siapkan sebelum latihan</p>
                                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--adm-text)]">
                                            {roadmap.persiapan.map((b, i) => (
                                                <li key={i} className="marker:text-[var(--adm-text-3)]">
                                                    {b}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                <ol className="space-y-4">
                                    {roadmap.tahap.map((t, i) => {
                                        const h = kemajuanTahap(t, SEMUA_USE_CASE, hasil);
                                        const daftar = daftarUseCaseTahap(t, SEMUA_USE_CASE);
                                        const tuntas = h.skenario > 0 && h.lulus === h.skenario;
                                        return (
                                            <li
                                                key={t.kode}
                                                data-tour={i === 0 ? 'tour.tahap' : undefined}
                                                className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-4 sm:p-5 print:break-inside-avoid"
                                            >
                                                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                                                    <span
                                                        className={cn(
                                                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                                                            tuntas
                                                                ? 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]'
                                                                : 'bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]',
                                                        )}
                                                        aria-hidden="true"
                                                    >
                                                        {i + 1}
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <h3 className="text-base leading-snug font-semibold text-[var(--adm-text)]">
                                                            <span className="sr-only">Tahap {i + 1}: </span>
                                                            {t.judul}
                                                        </h3>
                                                        <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-[var(--adm-text-2)]">
                                                            {t.tujuan}
                                                        </p>
                                                    </div>
                                                    <div className="flex shrink-0 flex-col items-end gap-2">
                                                        <span className="flex items-center gap-1.5 text-xs text-[var(--adm-text-2)]">
                                                            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {t.waktu}
                                                        </span>
                                                        <RingkasUji h={h} />
                                                        <BatangUji h={h} className="w-28" />
                                                    </div>
                                                </div>

                                                {t.tur.length > 0 && (
                                                    <div className="mt-4">
                                                        <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">
                                                            1. Tonton tur di Pusat Panduan
                                                        </p>
                                                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                                                            {t.tur.map((k) => (
                                                                <li
                                                                    key={k}
                                                                    className="rounded-full border border-[var(--adm-border)] px-2.5 py-1 text-xs text-[var(--adm-text)]"
                                                                >
                                                                    {JUDUL_TUR[k] ?? k}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                )}

                                                <div className="mt-4">
                                                    <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">
                                                        {t.tur.length > 0 ? '2. ' : ''}Latih use case
                                                    </p>
                                                    <ul className="mt-1.5 divide-y divide-[var(--adm-border)] rounded-lg border border-[var(--adm-border)]">
                                                        {daftar.map((uc) => {
                                                            const hu = hitung(uc.skenario, hasil);
                                                            return (
                                                                <li key={uc.kode}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => bukaUseCase(uc.kode)}
                                                                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none hover:bg-[var(--acd-muted,#f8fafc)] focus-visible:ring-2 focus-visible:ring-[var(--adm-primary)]/40 focus-visible:ring-inset"
                                                                    >
                                                                        <span className="min-w-0 flex-1">
                                                                            <span className="block text-sm leading-snug font-medium text-[var(--adm-text)]">
                                                                                {uc.judul}
                                                                            </span>
                                                                            <span className="mt-0.5 block text-xs text-[var(--adm-text-3)]">
                                                                                <span className="font-mono">{uc.kode}</span> ·{' '}
                                                                                {areaDari(uc.area).label} · {hu.berhasil} berhasil, {hu.gagal} gagal
                                                                            </span>
                                                                        </span>
                                                                        <RingkasUji h={hu} />
                                                                    </button>
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
                                                </div>

                                                <div className="mt-4">
                                                    <p className="text-xs font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">
                                                        Tahap ini lulus bila
                                                    </p>
                                                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--adm-text)]">
                                                        {t.lulus.map((b, j) => (
                                                            <li key={j} className="marker:text-[var(--adm-text-3)]">
                                                                {b}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ol>
                            </>
                        )}
                    </div>
                </section>
            )}

            {tab === 'use-case' && (
                <section id="panel-use-case" role="tabpanel" aria-labelledby="tab-use-case">
                    <div
                        data-tour="tour.saringan"
                        className="mb-4 flex flex-col gap-2.5 rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-3.5 lg:flex-row lg:flex-wrap lg:items-center print:hidden"
                    >
                        <div className="relative w-full lg:w-[260px]">
                            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--adm-text-3)]" aria-hidden="true" />
                            <Input
                                type="search"
                                value={saringan.cari}
                                onChange={(e) => ubah({ cari: e.target.value })}
                                placeholder="Cari kode, judul, atau pesan"
                                aria-label="Cari use case"
                                className="h-9 pl-9"
                            />
                        </div>
                        <Select value={saringan.peran} onValueChange={(v) => ubah({ peran: v as Saringan['peran'] })}>
                            <SelectTrigger className="h-9 w-full gap-2 text-[13.5px] lg:w-auto" aria-label="Peran">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="semua">Semua peran</SelectItem>
                                {PERAN.map((p) => (
                                    <SelectItem key={p.kunci} value={p.kunci}>
                                        {p.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={saringan.area} onValueChange={(v) => ubah({ area: v as Saringan['area'] })}>
                            <SelectTrigger className="h-9 w-full gap-2 text-[13.5px] lg:w-auto" aria-label="Fitur">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="semua">Semua fitur</SelectItem>
                                {KELOMPOK_AREA.map((k) => (
                                    <SelectGroup key={k.kunci}>
                                        <SelectLabel>{k.label}</SelectLabel>
                                        {k.area.map((a) => (
                                            <SelectItem key={a.kunci} value={a.kunci}>
                                                {a.label}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={saringan.jenis} onValueChange={(v) => ubah({ jenis: v as Saringan['jenis'] })}>
                            <SelectTrigger className="h-9 w-full gap-2 text-[13.5px] lg:w-auto" aria-label="Jenis skenario">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="semua">Berhasil dan gagal</SelectItem>
                                <SelectItem value="berhasil">Skenario berhasil</SelectItem>
                                <SelectItem value="gagal">Skenario gagal</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={saringan.status} onValueChange={(v) => ubah({ status: v as Saringan['status'] })}>
                            <SelectTrigger className="h-9 w-full gap-2 text-[13.5px] lg:w-auto" aria-label="Hasil uji">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="semua">Semua hasil uji</SelectItem>
                                <SelectItem value="belum">Belum diuji</SelectItem>
                                <SelectItem value="lulus">Sesuai</SelectItem>
                                <SelectItem value="gagal">Tidak sesuai</SelectItem>
                            </SelectContent>
                        </Select>
                        <label className="flex h-9 cursor-pointer items-center gap-2 px-1 text-[13.5px] text-[var(--adm-text)]">
                            <input
                                type="checkbox"
                                checked={saringan.tanpaUbahData}
                                onChange={(e) => ubah({ tanpaUbahData: e.target.checked })}
                                className="h-4 w-4 rounded border-[var(--adm-border)] accent-[var(--adm-primary)]"
                            />
                            Hanya yang tidak mengubah data
                        </label>
                        {saringanAktif(saringan) && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-9 gap-1 self-start text-xs lg:self-auto"
                                onClick={() => setSaringan(SARINGAN_AWAL)}
                            >
                                <X className="h-3.5 w-3.5" aria-hidden="true" /> Hapus saringan
                            </Button>
                        )}
                    </div>

                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[13px] text-[var(--adm-text-2)]" aria-live="polite">
                            {tersaring.length} use case, {tersaring.reduce((n, x) => n + x.skenario.length, 0)} skenario
                        </p>
                        {tersaring.length > 0 && (
                            <div className="flex gap-1 print:hidden">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => setTerbuka(new Set(tersaring.map((x) => x.uc.kode)))}
                                >
                                    Buka semua
                                </Button>
                                <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setTerbuka(new Set())}>
                                    Tutup semua
                                </Button>
                            </div>
                        )}
                    </div>

                    {tersaring.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[var(--adm-border)] px-5 py-12 text-center text-sm text-[var(--adm-text-3)]">
                            Tidak ada use case yang cocok. Ubah kata cari atau hapus saringan.
                        </p>
                    ) : (
                        <div className="space-y-7">
                            {grup.map((g, gi) => {
                                const info = areaDari(g.area);
                                return (
                                    <section key={g.area} aria-labelledby={`area-${g.area}`}>
                                        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                                            <h2
                                                id={`area-${g.area}`}
                                                className="font-[family-name:var(--font-heading)] text-base font-bold text-[var(--adm-text)]"
                                            >
                                                {info.label}
                                            </h2>
                                            <span className="text-xs text-[var(--adm-text-3)]">
                                                {LABEL_KELOMPOK[info.kelompok]} · {g.isi.length} use case
                                            </span>
                                        </div>
                                        <div className="space-y-2.5">
                                            {g.isi.map((x, i) => (
                                                <KartuUseCase
                                                    key={x.uc.kode}
                                                    uc={x.uc}
                                                    skenario={x.skenario}
                                                    hasil={hasil}
                                                    terbuka={mencetak || terbuka.has(x.uc.kode)}
                                                    onBuka={bukaTutup}
                                                    onSimpan={simpan}
                                                    judulTur={JUDUL_TUR}
                                                    penanda={gi === 0 && i === 0 ? 'tour.use-case' : undefined}
                                                />
                                            ))}
                                        </div>
                                    </section>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {tab === 'pemakaian' && (
                <section id="panel-pemakaian" role="tabpanel" aria-labelledby="tab-pemakaian">
                    <p className="mb-4 max-w-[75ch] text-sm leading-relaxed text-[var(--adm-text-2)]">
                        Angka gabungan dari pengguna yang masuk (admin dan warga berakun), tanpa nama. Tur yang sering ditinggalkan di langkah yang
                        sama biasanya perlu dipersingkat atau diperjelas.
                    </p>
                    {pemakaian.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[var(--adm-border)] px-5 py-12 text-center text-sm text-[var(--adm-text-3)]">
                            Belum ada tur yang dibuka pengguna.
                        </p>
                    ) : (
                        <div className="overflow-x-auto rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
                            <table className="w-full min-w-[640px] text-sm">
                                <thead className="bg-[var(--acd-muted,#f8fafc)] text-left text-xs font-semibold text-[var(--adm-text-2)]">
                                    <tr>
                                        <th scope="col" className="px-4 py-2.5">
                                            Tur
                                        </th>
                                        <th scope="col" className="px-4 py-2.5 text-right">
                                            Selesai
                                        </th>
                                        <th scope="col" className="px-4 py-2.5 text-right">
                                            Dilewati
                                        </th>
                                        <th scope="col" className="px-4 py-2.5 text-right">
                                            Belum tuntas
                                        </th>
                                        <th scope="col" className="px-4 py-2.5">
                                            Paling sering berhenti
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--adm-border)]">
                                    {[...pemakaian]
                                        .sort(
                                            (a, b) =>
                                                b.selesai + b.dilewati + b.berjalan - (a.selesai + a.dilewati + a.berjalan) ||
                                                a.kode.localeCompare(b.kode),
                                        )
                                        .map((b) => {
                                            const tur = TUR_PER_KODE.get(b.kode);
                                            return (
                                                <tr key={b.kode}>
                                                    <th scope="row" className="px-4 py-2.5 text-left font-normal">
                                                        <span className="block font-medium text-[var(--adm-text)]">{tur?.judul ?? b.kode}</span>
                                                        <span className="block text-xs text-[var(--adm-text-3)]">
                                                            <span className="font-mono">{b.kode}</span>
                                                            {tur ? ` · ${tur.kelompok}` : ' · tur ini sudah tidak ada'}
                                                        </span>
                                                    </th>
                                                    <td className="px-4 py-2.5 text-right text-[var(--adm-text)] tabular-nums">{b.selesai}</td>
                                                    <td className="px-4 py-2.5 text-right text-[var(--adm-text)] tabular-nums">{b.dilewati}</td>
                                                    <td className="px-4 py-2.5 text-right text-[var(--adm-text)] tabular-nums">{b.berjalan}</td>
                                                    <td className="px-4 py-2.5 text-[var(--adm-text-2)]">
                                                        {b.berhenti_di ? (
                                                            <Pill tone="warning">
                                                                Langkah {b.berhenti_di.langkah + 1}
                                                                {tur?.langkah[b.berhenti_di.langkah]
                                                                    ? `: ${tur.langkah[b.berhenti_di.langkah].judul}`
                                                                    : ''}{' '}
                                                                ({b.berhenti_di.jumlah} orang)
                                                            </Pill>
                                                        ) : (
                                                            <span className="text-[var(--adm-text-3)]">Tidak ada</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <p className="mt-3 text-xs text-[var(--adm-text-3)]">
                        {pemakaian.length} dari {SEMUA_TUR.length} tur sudah pernah dibuka.
                    </p>
                </section>
            )}

            <p className="mt-8 hidden text-xs text-[var(--adm-text-2)] print:block">
                Contact Center Kementerian Transmigrasi. {tab === 'roadmap' ? `Roadmap latihan ${infoPeran.label}.` : 'Use case latihan.'}
            </p>
        </AdminLayout>
    );
}
