import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AdminLayout, { AdminStat, Pill } from '@/layouts/admin-layout';
import { formatDate } from '@/lib/admin-format';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, CircleCheckBig, FilePenLine, Inbox, LoaderCircle, MessageSquareText, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';

type TabKey = 'diterima' | 'ditelaah' | 'ditindaklanjuti' | 'selesai' | 'semua';

interface Row {
    nomor: string;
    judul: string;
    /** Label jenis pelanggaran. */
    jenis: string;
    status: { value: string; label: string };
    terlapor: string;
    terlapor_unit: string | null;
    anonim: boolean;
    /** Label sumber laporan. */
    sumber: string;
    dibuat: string;
    penelaah: string | null;
    /** Ada pesan pelapor yang belum dibuka petugas. */
    pesan_baru: boolean;
}

interface Props {
    tab: string;
    q: string;
    jenis: string;
    tabs: { key: TabKey; label: string; count: number }[];
    jenis_opsi: { value: string; label: string }[];
    stats: { baru: number; berjalan: number; selesai_bulan_ini: number; pesan_belum_dibaca: number };
    rows: Row[];
    pagination: { current: number; last: number; total: number };
    can_kelola: boolean;
}

type Tone = 'danger' | 'warning' | 'info' | 'success' | 'neutral' | 'primary';

/** Warna tahap laporan WBS (sama dengan halaman detail). */
const STATUS_TONE: Record<string, Tone> = {
    diterima: 'warning',
    ditelaah: 'info',
    ditindaklanjuti: 'primary',
    selesai: 'success',
    tidak_ditindaklanjuti: 'neutral',
};

const EMPTY: Record<string, string> = {
    diterima: 'Tidak ada laporan baru yang menunggu ditelaah.',
    ditelaah: 'Tidak ada laporan yang sedang ditelaah.',
    ditindaklanjuti: 'Tidak ada laporan yang sedang ditindaklanjuti.',
    selesai: 'Belum ada laporan yang selesai atau ditutup.',
    semua: 'Belum ada laporan WBS.',
};

const URL = '/admin/wbs';

/**
 * Daftar laporan WBS untuk Inspektorat. Tab mengikuti tahap penanganan;
 * pencarian dan saringan jenis dijalankan di server.
 */
export default function LaporanWbs({ tab, q, jenis, tabs, jenis_opsi: jenisOpsi, stats, rows, pagination, can_kelola: canKelola }: Props) {
    const [search, setSearch] = useState(q);

    /** Parameter kueri halaman ini; isian kosong tidak ikut dikirim. */
    const params = (overrides: Record<string, string> = {}) => {
        const all: Record<string, string> = { tab, q: search.trim(), jenis, ...overrides };
        return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== '' && v !== 'all'));
    };
    const visit = (overrides: Record<string, string> = {}, preserveScroll = true) =>
        router.get(URL, params(overrides), { preserveState: true, preserveScroll, replace: true });
    const href = (overrides: Record<string, string>) => {
        const query = new URLSearchParams(params(overrides)).toString();
        return query ? `${URL}?${query}` : URL;
    };

    // Pencarian di server setelah berhenti mengetik.
    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            if (search.trim() === q) return;
            visit();
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const disaring = q !== '' || jenis !== '';
    const clearFilters = () => {
        setSearch('');
        router.get(URL, { tab }, { preserveState: true, preserveScroll: true, replace: true });
    };
    const detailUrl = (nomor: string) => `${URL}/${nomor}`;
    /** Klik di mana saja pada baris membuka laporan; tautan di dalamnya tetap bekerja sendiri. */
    const openRow = (e: MouseEvent<HTMLElement>, nomor: string) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        router.visit(detailUrl(nomor));
    };

    return (
        <AdminLayout
            title="Laporan WBS"
            subtitle="Isi laporan WBS bersifat rahasia. Setiap pembukaan laporan tercatat di Log Aktivitas."
            actions={
                canKelola ? (
                    <Button asChild className="h-10">
                        <Link href={`${URL}/baru`} data-tour="wbs.catat">
                            <FilePenLine className="h-4 w-4" aria-hidden="true" /> Catat laporan
                        </Link>
                    </Button>
                ) : undefined
            }
        >
            <div data-tour="wbs.statistik" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <AdminStat
                    label="Baru"
                    value={stats.baru}
                    unit="laporan"
                    tone={stats.baru > 0 ? 'orange' : 'brand'}
                    icon={Inbox}
                    hint={stats.baru > 0 ? 'Menunggu ditelaah' : undefined}
                />
                <AdminStat label="Sedang berjalan" value={stats.berjalan} unit="laporan" icon={LoaderCircle} />
                <AdminStat label="Selesai bulan ini" value={stats.selesai_bulan_ini} unit="laporan" tone="green" icon={CircleCheckBig} />
                <AdminStat
                    label="Pesan pelapor belum dibaca"
                    value={stats.pesan_belum_dibaca}
                    unit="laporan"
                    tone={stats.pesan_belum_dibaca > 0 ? 'red' : 'brand'}
                    icon={MessageSquareText}
                />
            </div>

            <nav aria-label="Tahap laporan" data-tour="wbs.tabs" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
                {tabs.map((t) => {
                    const active = tab === t.key;
                    return (
                        <Link
                            key={t.key}
                            href={href({ tab: t.key })}
                            preserveScroll
                            aria-current={active ? 'page' : undefined}
                            data-tour={t.key === 'diterima' ? 'wbs.tab-diterima' : undefined}
                            className={cn(
                                'flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13.5px] font-medium transition-colors',
                                active
                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary)] text-white'
                                    : 'border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)] hover:text-[var(--adm-text)]',
                            )}
                        >
                            {t.label}
                            <span
                                className={cn(
                                    'rounded-full px-1.5 text-xs font-semibold tabular-nums',
                                    active
                                        ? 'bg-black/25 text-white'
                                        : t.key === 'diterima' && t.count > 0
                                          ? 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)]'
                                          : 'bg-[var(--adm-surface-2)] text-[var(--adm-text-3)]',
                                )}
                            >
                                {t.count}
                            </span>
                        </Link>
                    );
                })}
            </nav>

            <Card className="gap-0 overflow-hidden rounded-xl border-[var(--acd-border,#e3e8ee)] py-0 shadow-none">
                <div className="flex flex-col gap-2.5 border-b border-[var(--acd-border,#e3e8ee)] px-5 py-3.5 lg:flex-row lg:flex-wrap lg:items-center">
                    <div data-tour="wbs.cari" className="relative w-full lg:w-[280px]">
                        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--acd-text-3,#667382)]" aria-hidden="true" />
                        <Input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cari nomor, judul, atau terlapor…"
                            aria-label="Cari laporan"
                            className="h-9 pl-9"
                        />
                    </div>
                    <Select value={jenis || 'all'} onValueChange={(value) => visit({ jenis: value })}>
                        <SelectTrigger className="h-9 w-full gap-2 text-[13.5px] lg:w-auto" aria-label="Jenis pelanggaran" data-tour="wbs.jenis">
                            <SelectValue placeholder="Semua jenis" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua jenis</SelectItem>
                            {jenisOpsi.map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                    {o.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {disaring && (
                        <Button type="button" variant="ghost" size="sm" className="h-9 gap-1 self-start text-xs lg:self-auto" onClick={clearFilters}>
                            <X className="h-3.5 w-3.5" aria-hidden="true" /> Hapus saringan
                        </Button>
                    )}
                </div>

                {rows.length === 0 ? (
                    <p className="px-5 py-12 text-center text-sm text-[var(--acd-text-3,#667382)]">
                        {disaring ? 'Tidak ada laporan yang cocok dengan pencarian atau saringan ini.' : (EMPTY[tab] ?? EMPTY.semua)}
                    </p>
                ) : (
                    <>
                        {/* Ponsel: tiap laporan jadi kartu. */}
                        <ul className="divide-y divide-[var(--acd-border,#e3e8ee)] md:hidden">
                            {rows.map((r, i) => (
                                <li key={r.nomor} data-tour={i === 0 ? 'wbs.kartu-pertama' : undefined} className="flex flex-col gap-2.5 px-4 py-3.5">
                                    <Title row={r} href={detailUrl(r.nomor)} />
                                    <dl className="grid grid-cols-[minmax(84px,auto)_1fr] gap-x-3 gap-y-1.5 text-sm">
                                        <dt className="text-xs leading-6 text-[var(--acd-text-3,#667382)]">Terlapor</dt>
                                        <dd className="min-w-0 text-[var(--adm-text)]">
                                            {r.terlapor}
                                            {r.terlapor_unit && <span className="block text-xs text-[var(--adm-text-3)]">{r.terlapor_unit}</span>}
                                        </dd>
                                        <dt className="text-xs leading-6 text-[var(--acd-text-3,#667382)]">Status</dt>
                                        <dd>
                                            <Pill tone={STATUS_TONE[r.status.value] ?? 'neutral'}>{r.status.label}</Pill>
                                        </dd>
                                        <dt className="text-xs leading-6 text-[var(--acd-text-3,#667382)]">Sumber</dt>
                                        <dd className="text-[var(--adm-text)]">{r.sumber}</dd>
                                        <dt className="text-xs leading-6 text-[var(--acd-text-3,#667382)]">Penelaah</dt>
                                        <dd>
                                            <Penelaah nama={r.penelaah} />
                                        </dd>
                                        <dt className="text-xs leading-6 text-[var(--acd-text-3,#667382)]">Dibuat</dt>
                                        <dd className="text-[var(--adm-text)] tabular-nums">{formatDate(r.dibuat)}</dd>
                                    </dl>
                                </li>
                            ))}
                        </ul>

                        <Table className="hidden md:table">
                            <TableHeader className="bg-[var(--acd-muted,#f8fafc)]">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="w-[36%]">Laporan</TableHead>
                                    <TableHead className="w-[20%]">Terlapor</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Sumber</TableHead>
                                    <TableHead>Penelaah</TableHead>
                                    <TableHead>Dibuat</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((r, i) => (
                                    <TableRow
                                        key={r.nomor}
                                        data-tour={i === 0 ? 'wbs.baris-pertama' : undefined}
                                        onClick={(e) => openRow(e, r.nomor)}
                                        className={cn('cursor-pointer', r.pesan_baru && 'bg-[var(--adm-danger-soft)]/40')}
                                    >
                                        <TableCell className="max-w-0 whitespace-normal">
                                            <Title row={r} href={detailUrl(r.nomor)} />
                                        </TableCell>
                                        <TableCell className="max-w-0 whitespace-normal text-[var(--adm-text)]">
                                            <span className="block truncate" title={r.terlapor}>
                                                {r.terlapor}
                                            </span>
                                            {r.terlapor_unit && (
                                                <span className="block truncate text-xs text-[var(--adm-text-3)]" title={r.terlapor_unit}>
                                                    {r.terlapor_unit}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Pill tone={STATUS_TONE[r.status.value] ?? 'neutral'}>{r.status.label}</Pill>
                                        </TableCell>
                                        <TableCell className="text-[var(--adm-text-2)]">{r.sumber}</TableCell>
                                        <TableCell>
                                            <Penelaah nama={r.penelaah} />
                                        </TableCell>
                                        <TableCell className="text-[13px] text-[var(--adm-text-2)] tabular-nums">{formatDate(r.dibuat)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </>
                )}

                {pagination.total > 0 && (
                    <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--acd-border,#e3e8ee)] px-5 py-3.5 sm:flex-row">
                        <span className="text-[13px] text-[var(--acd-text-2,#4a5868)]">
                            {pagination.total} laporan
                            {pagination.last > 1 && ` · halaman ${pagination.current} dari ${pagination.last}`}
                        </span>
                        {pagination.last > 1 && (
                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1 rounded-lg px-2.5 text-[13px]"
                                    disabled={pagination.current <= 1}
                                    onClick={() => visit({ page: String(pagination.current - 1) }, false)}
                                >
                                    <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Sebelumnya
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1 rounded-lg px-2.5 text-[13px]"
                                    disabled={pagination.current >= pagination.last}
                                    onClick={() => visit({ page: String(pagination.current + 1) }, false)}
                                >
                                    Berikutnya <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </Card>
        </AdminLayout>
    );
}

/** Nomor, penanda, judul, dan jenis pelanggaran: blok judul baris. */
function Title({ row, href }: { row: Row; href: string }) {
    return (
        <Link href={href} className="group block min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-[12.5px] font-semibold text-[var(--acd-link,var(--adm-primary))] group-hover:underline">
                    {row.nomor}
                </span>
                {row.pesan_baru && <Pill tone="danger">Pesan baru</Pill>}
                {row.anonim && (
                    <span className="rounded border border-[var(--adm-border-strong)] px-1.5 py-px text-[11px] font-medium text-[var(--adm-text-2)]">
                        Anonim
                    </span>
                )}
            </span>
            <span className="mt-0.5 block truncate font-medium text-[var(--adm-text)]">{row.judul}</span>
            <span className="mt-0.5 block truncate text-xs text-[var(--adm-text-3)]">{row.jenis}</span>
        </Link>
    );
}

function Penelaah({ nama }: { nama: string | null }) {
    return nama ? (
        <span className="text-[var(--adm-text)]">{nama}</span>
    ) : (
        <span className="text-xs font-medium whitespace-nowrap text-[var(--adm-warning)]">Belum ada</span>
    );
}
