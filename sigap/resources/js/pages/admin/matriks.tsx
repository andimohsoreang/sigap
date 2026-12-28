import { useLive } from '@/hooks/use-live';
import { useFeature, type FeatureKey } from '@/lib/fitur';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    AtSign,
    BarChart3,
    Building2,
    CalendarCheck,
    CalendarDays,
    ChevronRight,
    CircleCheck,
    CircleX,
    Clock,
    Database,
    Download,
    ExternalLink,
    Eye,
    FilePenLine,
    Globe,
    HandHeart,
    Hourglass,
    Inbox,
    Info,
    Landmark,
    LoaderCircle,
    Lock,
    Mail,
    MapPin,
    MessageCircle,
    MousePointerClick,
    PauseCircle,
    Phone,
    Printer,
    RadioTower,
    Route,
    ShieldCheck,
    Siren,
    Sparkles,
    Sprout,
    Table2,
    Tag,
    Ticket,
    UserRound,
    Users,
    UserX,
    Workflow,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';

import { ColumnChart, DonutChart, FunnelChart, GaugeChart, PieChart, StackedBarChart, TrendChart, type TrendPoint } from '@/components/sigap/charts';
import { DataTable, type DataTableColumn } from '@/components/sigap/data-table';
import ProvinceMap, { TooltipRow } from '@/components/sigap/province-map';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AdminLayout, { AdminStat, ImpactBadge, StatusBadge } from '@/layouts/admin-layout';
import { formatDate } from '@/lib/admin-format';
import { PROVINCE_OPTIONS } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import type { SharedData } from '@/types';

interface TicketRow {
    nomor: string;
    judul: string;
    pelapor: string | null;
    status: string;
    status_label: string;
    impact: string | null;
    impact_label: string | null;
    kategori: string | null;
    kawasan: string | null;
    is_internal: boolean;
    created_at: string | null;
    tenggat_sla: string | null;
    overdue: boolean;
}

type StatusKey = 'baru' | 'verifikasi' | 'diproses' | 'ditunda' | 'selesai' | 'ditolak';
type Sumbu = 'kategori' | 'kawasan' | 'kanal' | 'petugas';

interface Metrics {
    counts: Record<StatusKey, number>;
    total: number;
    /** Jumlah pelapor berbeda (akun, NIK, surel, atau telepon). */
    pelapor: number;
    ews: number;
    selesai_sla: number;
    tepat: number;
    sla_pct: number | null;
}

interface MatrixRow extends Metrics {
    key: string;
    label: string;
    ikon: string | null;
    param: Record<string, string> | null;
}

interface OverdueItem {
    nomor: string;
    judul: string;
    kategori: string | null;
    kawasan: string | null;
    impact: string | null;
    impact_label: string | null;
    status: string | null;
    status_label: string | null;
    petugas: string | null;
    lewat_menit: number;
}

interface IkmTahunan {
    tahun: { tahun: number; indeks: number | null; mutu: { huruf: string; mutu: string } | null; responden: number }[];
    unsur_tahun: number | null;
    unsur: { kode: string; aspek: string; rata: number | null }[];
}

interface Rekap {
    total: number;
    pelapor: number;
    ikm_tahunan: IkmTahunan;
    alur: {
        pintu: { key: string; label: string; total: number }[];
        tahap: Record<StatusKey, { jumlah: number; ews: number; tepat_waktu?: number }>;
        tanpa_tiket: { dijawab_tara: number; rujukan: number; rujukan_berhasil: number; ppid: number };
    };
    kpi: {
        berjalan: number;
        ews: number;
        ews_luar_periode: number;
        sla_pct: number | null;
        sla_tepat: number;
        sla_selesai: number;
        respons_jam: number | null;
        penyelesaian_hari: number | null;
    };
    matriks: { sumbu: Sumbu; rows: MatrixRow[]; total: Metrics };
    dampak: {
        value: string;
        label: string;
        target: string;
        respons_jam: number;
        selesai_hari: number;
        tiket: number;
        berjalan: number;
        lewat: number;
        tepat: number;
        selesai: number;
    }[];
    kanal: { key: string; label: string; total: number }[];
    /** Pelapor per jenis kelamin dan usia (per orang), diturunkan dari NIK yang diisi pelapor. */
    demografi: {
        jenis_kelamin: { key: string; label: string; total: number }[];
        usia: { key: string; label: string; total: number }[];
        dari_nik: number;
        total: number;
    };
    /** Sebaran per provinsi asal pengaduan (nama kunci lama). */
    kawasan: { provinsi: string | null; label: string; total: number; ews: number }[];
    provinsi: ProvinceRow[];
    kategori: { key: string; label: string; total: number }[];
    tren: { satuan: 'hari' | 'bulan'; titik: TrendPoint[] };
    /** IKM 25–100 dari 9 unsur SKM resmi; `lama` = survei versi lama (tidak dihitung); `chat` = kepuasan chat tanpa tiket. */
    survei: {
        indeks: number | null;
        mutu: { huruf: string; mutu: string } | null;
        responden: number;
        lama: number;
        selesai: number;
        chat: { responden: number; puas: number; persen: number | null; rata: number | null };
        aspek: { kode: string; aspek: string; rata: number | null }[];
    };
    perlu_tindakan: { total: number; items: OverdueItem[] };
    layanan: {
        percakapan: number;
        tahap: { key: string; label: string; total: number }[];
        hasil_petugas: { key: string; label: string; total: number }[];
    };
    petugas: StaffRow[];
}

interface StaffRow {
    key: string;
    label: string;
    total: number;
    nilai: Record<'selesai_tepat' | 'selesai_lambat' | 'selesai_tanpa_tenggat' | 'berjalan' | 'lewat' | 'ditolak', number>;
    sla_pct: number | null;
    respons_jam: number | null;
}

interface ProvinceRow {
    provinsi: string;
    total: number;
    counts: Record<StatusKey, number>;
    ews: number;
    sla_pct: number | null;
    /** Lokasi teratas yang ditulis pelapor (kabupaten/kawasan/desa). */
    kawasan: { nama: string; total: number }[];
}

interface Options {
    categories: { id: number; name: string }[];
    months: { value: string; label: string }[];
}

interface Props {
    tickets: { data: TicketRow[]; meta: PaginationMeta };
    rekap: Rekap;
    periode: { value: string; label: string; bulan_berjalan: boolean };
    filters: Record<string, string>;
    chips: { key: string; label: string }[];
    options: Options;
    /** Punya fitur Manajemen Tiket; tanpa itu semua angka tiket kosong. */
    akses_tiket: boolean;
}

type PaginationMeta = { total: number; current_page: number; last_page: number; per_page: number; from: number | null; to: number | null };

/* ------------------------------ Konstanta ------------------------------ */

/** Warna tahap (desain Admin v2): Menunggu emas, Diverifikasi biru, Diproses navy. */
const TONE: Record<StatusKey, string> = {
    baru: 'var(--adm-warning)',
    verifikasi: 'var(--adm-info)',
    diproses: 'var(--acd-link, var(--adm-primary))',
    ditunda: 'var(--adm-muted, #64748b)',
    selesai: 'var(--adm-success)',
    ditolak: 'var(--adm-danger)',
};

const STATUS_LABEL: Record<StatusKey, string> = {
    baru: 'Menunggu',
    verifikasi: 'Diverifikasi',
    diproses: 'Diproses',
    ditunda: 'Ditunda',
    selesai: 'Selesai',
    ditolak: 'Ditolak',
};

const STATUSES: StatusKey[] = ['baru', 'verifikasi', 'diproses', 'ditunda', 'selesai', 'ditolak'];

const OPEN_STAGES: { key: StatusKey; desc: string; icon: LucideIcon }[] = [
    { key: 'baru', desc: 'Belum diverifikasi', icon: Hourglass },
    { key: 'verifikasi', desc: 'Data & lokasi dicek', icon: ShieldCheck },
    { key: 'diproses', desc: 'Didisposisikan ke petugas', icon: LoaderCircle },
    { key: 'ditunda', desc: 'Menunggu pihak lain, SLA berhenti', icon: PauseCircle },
];

const SUMBU: { key: Sumbu; label: string; title: string; column: string }[] = [
    { key: 'kanal', label: 'Kanal layanan', title: 'Rekap per kanal layanan', column: 'Kanal layanan' },
    { key: 'kategori', label: 'Kategori', title: 'Rekap per kategori', column: 'Kategori' },
    { key: 'kawasan', label: 'Provinsi', title: 'Rekap per provinsi asal', column: 'Provinsi' },
    { key: 'petugas', label: 'Petugas', title: 'Rekap per petugas', column: 'Petugas' },
];

/** Saringan yang bisa dipasang dengan klik dan berlaku untuk seluruh dashboard. */
const DRILL_KEYS = ['kanal', 'category_id', 'provinsi', 'petugas', 'jk', 'usia'] as const;

/** Ikon baris matriks: slug kategori, kunci kanal, atau jenis baris. */
const ROW_ICON: Record<string, LucideIcon> = {
    'infrastruktur-dasar': Route,
    'tata-kelola-lahan': Sprout,
    'bantuan-sosial': HandHeart,
    'layanan-data-tik': Database,
    kawasan: MapPin,
    web: Globe,
    chat: MessageCircle,
    medsos: AtSign,
    call_center: Phone,
    tatap_muka: Users,
    surat: Mail,
    lapor: Landmark,
    internal: Building2,
    kanal: RadioTower,
    lainnya: Tag,
    petugas: UserRound,
    belum: UserX,
};

const PINTU_ICON: Record<string, LucideIcon> = { web: Globe, manual: FilePenLine, chat: MessageCircle };

/* ------------------------------- Pembantu ------------------------------ */

const nf = (n: number) => n.toLocaleString('id-ID');
const dec = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

/** Query string tanpa nilai kosong. */
function qs(params: Record<string, string | undefined | null>): string {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') search.set(k, v);
    });
    const out = search.toString();
    return out ? `?${out}` : '';
}

/** "2 hari 4 jam", "19 jam", "35 menit". */
function durasi(menit: number): string {
    const hari = Math.floor(menit / 1440);
    const jam = Math.floor((menit % 1440) / 60);
    if (hari > 0) return jam > 0 ? `${hari} hari ${jam} jam` : `${hari} hari`;
    if (jam > 0) return `${jam} jam`;
    return `${Math.max(menit, 1)} menit`;
}

/** Tautan ke Manajemen Tiket (null = admin tidak punya fitur Manajemen Tiket). */
type TicketUrl = (param: Record<string, string> | null, status?: StatusKey) => string | null;

/** Admin bercakupan unit: kartu yang tidak terikat unit diberi label "Nasional". */
function useUnitScoped(): boolean {
    const { auth } = usePage<SharedData>().props;
    return (auth?.user as { cakupan_tiket?: string | null } | undefined)?.cakupan_tiket === 'unit';
}

function NasionalTag() {
    return (
        <span
            className="inline-flex items-center rounded-full bg-[var(--adm-info-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--adm-info)]"
            title="Angka seluruh Contact Center, tidak terbatas pada unit Anda"
        >
            Nasional
        </span>
    );
}

function slaColor(pct: number | null): string {
    if (pct === null) return 'var(--adm-border-strong)';
    if (pct >= 85) return 'var(--adm-success)';
    if (pct >= 60) return 'var(--adm-accent)';
    return 'var(--adm-danger)';
}

/* -------------------------------- Halaman ------------------------------ */

export default function Matriks({ tickets, rekap, periode, filters, chips, options, akses_tiket: aksesTiket }: Props) {
    useLive({ topics: ['tiket'], only: ['tickets', 'rekap'] });
    const isEmpty = rekap.total === 0;
    const periodeTiket = periode.value === 'semua' ? '' : periode.value;
    const can = useFeature();
    const canTiket = can('tiket');

    /** URL halaman ini dengan saringan aktif + perubahan (halaman tabel direset). */
    const matriksUrl = (changes: Record<string, string>, hash = '') => `/admin/matriks${qs({ ...filters, ...changes })}${hash}`;
    const visit = (changes: Record<string, string>) => router.get(matriksUrl(changes), {}, { preserveScroll: true, preserveState: true });

    /** Saringan klik yang aktif, dibawa ke Manajemen Tiket agar angkanya sama. */
    const drillParams = {
        region_id: filters.region_id,
        provinsi: filters.provinsi,
        kanal: filters.kanal,
        category_id: filters.category_id,
        petugas: filters.petugas,
        jk: filters.jk,
        usia: filters.usia,
        periode: periodeTiket,
    };

    /** Tautan sel matriks → Manajemen Tiket dengan saringan aktif + baris + status. */
    const ticketUrl: TicketUrl = (param, status) => (canTiket ? `/admin/tiket${qs({ ...drillParams, ...(param ?? {}), status })}` : null);

    // Wilayah = provinsi asal pengaduan (dipilih warga), bukan kawasan tugas admin.
    const regionName = filters.provinsi || 'Semua provinsi';

    const extraChips = chips.filter((c) => c.key === 'ews');
    const drillChips = chips.filter((c) => (DRILL_KEYS as readonly string[]).includes(c.key));

    /** Klik baris rekap: pasang saringan, klik lagi untuk melepas. */
    const isPicked = (param: Record<string, string> | null) => !!param && Object.entries(param).every(([k, v]) => filters[k] === v);
    const pick = (param: Record<string, string> | null) => {
        if (!param) return;
        const off = Object.fromEntries(Object.keys(param).map((k) => [k, '']));
        visit(isPicked(param) ? off : { ...param, ...(param.provinsi ? { region_id: '' } : {}) });
    };

    const columns: DataTableColumn<TicketRow>[] = [
        {
            id: 'no',
            header: 'No',
            meta: { label: 'No', disableToggle: true, disableSorting: true, className: 'w-[60px] text-gray-500' },
            cell: ({ row }) => (tickets.meta.from ?? 1) + row.index,
        },
        {
            accessorKey: 'nomor',
            header: 'ID & Judul Laporan',
            cell: ({ row }) => (
                <div>
                    <div className="text-brand-light font-bold">#{row.original.nomor}</div>
                    <div className="mt-0.5 max-w-[220px] truncate text-xs text-gray-500">{row.original.judul}</div>
                </div>
            ),
        },
        {
            accessorKey: 'created_at',
            header: 'Tgl Masuk',
            cell: ({ getValue }) => formatDate(getValue<string | null>()),
        },
        {
            accessorKey: 'kawasan',
            header: 'Wilayah',
            cell: ({ getValue }) => getValue<string | null>() ?? '—',
        },
        {
            accessorKey: 'kategori',
            header: 'Kategori',
            cell: ({ getValue }) => getValue<string | null>() ?? '—',
        },
        {
            accessorKey: 'impact',
            header: 'Tingkat Dampak',
            meta: { className: 'text-center', disableSorting: true },
            cell: ({ row }) => <ImpactBadge value={row.original.impact} label={row.original.impact_label} />,
        },
        {
            accessorKey: 'overdue',
            header: 'SLA / EWS',
            cell: ({ row }) =>
                row.original.overdue ? (
                    <span className="flex w-fit items-center gap-1.5 rounded bg-[var(--adm-danger-soft)] px-2 py-0.5 font-bold text-[var(--adm-danger)]">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> EWS
                    </span>
                ) : (
                    <span className="flex items-center gap-1.5 text-[var(--adm-text-2)]">
                        <Clock className="h-3.5 w-3.5 text-[var(--adm-success)]" aria-hidden="true" /> Aman
                    </span>
                ),
        },
        {
            accessorKey: 'status',
            header: 'Status',
            meta: { className: 'text-center', disableSorting: true },
            cell: ({ row }) => <StatusBadge value={row.original.status} label={row.original.status_label} />,
        },
        {
            id: 'aksi',
            header: 'Aksi',
            meta: { label: 'Aksi', disableToggle: true, disableSorting: true, className: 'text-center' },
            cell: ({ row }) =>
                canTiket ? (
                    <Button asChild size="sm" variant="outline" className="h-7 w-7 p-0">
                        <Link href={`/admin/tiket/${row.original.nomor}`} title="Lihat detail">
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                    </Button>
                ) : null,
        },
    ];

    return (
        <AdminLayout
            title="Matriks Rekapitulasi"
            subtitle="Rekap pengaduan per periode. Klik nama kanal, kategori, provinsi, atau petugas untuk menyaring seluruh halaman."
            actions={
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <Select value={periode.value} onValueChange={(v) => visit({ periode: v })}>
                        <SelectTrigger
                            data-tour="matriks.periode"
                            className="h-10 w-auto min-w-[168px] gap-2 bg-[var(--acd-surface,#fff)] font-medium"
                            aria-label={`Periode: ${periode.label}`}
                        >
                            <CalendarDays className="h-4 w-4 shrink-0 text-[var(--adm-text-2)]" aria-hidden="true" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {options.months.map((m) => (
                                <SelectItem key={m.value} value={m.value}>
                                    {m.label}
                                </SelectItem>
                            ))}
                            <SelectItem value="semua">Semua waktu</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={filters.provinsi || 'all'} onValueChange={(v) => visit({ provinsi: v === 'all' ? '' : v, region_id: '' })}>
                        <SelectTrigger
                            data-tour="matriks.provinsi"
                            className="h-10 w-auto min-w-[180px] gap-2 bg-[var(--acd-surface,#fff)] font-medium"
                            aria-label={`Provinsi: ${regionName}`}
                        >
                            <MapPin className="h-4 w-4 shrink-0 text-[var(--adm-text-2)]" aria-hidden="true" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua provinsi</SelectItem>
                            {PROVINCE_OPTIONS.map((p) => (
                                <SelectItem key={p} value={p}>
                                    {p}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button data-tour="matriks.unduh" asChild size="sm" variant="outline" className="h-10 px-4">
                        <a href={`/admin/matriks/rekap.xlsx${qs({ ...filters, sort: '', q: '', status: '', sumbu: '' })}`}>
                            <Download className="h-4 w-4" aria-hidden="true" /> Unduh Excel
                        </a>
                    </Button>
                    <Button asChild size="sm" variant="ghost" className="h-10 px-3">
                        <a href={`/admin/matriks/rekap.csv${qs({ ...filters, sort: '', q: '', status: '', sumbu: '' })}`}>CSV</a>
                    </Button>
                    <Button data-tour="matriks.cetak" size="sm" className="h-10 px-4" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" /> Print
                    </Button>
                </div>
            }
        >
            <div className="space-y-6 [print-color-adjust:exact]">
                <p className="hidden text-sm text-[var(--adm-text-2)] print:block">
                    Periode: <strong>{periode.label}</strong> · Provinsi: <strong>{regionName}</strong>
                    {drillChips.filter((c) => c.key !== 'provinsi').length > 0 && (
                        <>
                            {' '}
                            · Disaring:{' '}
                            <strong>
                                {drillChips
                                    .filter((c) => c.key !== 'provinsi')
                                    .map((c) => c.label)
                                    .join(', ')}
                            </strong>
                        </>
                    )}
                </p>

                {drillChips.length > 0 && (
                    <div
                        data-tour="matriks.saringan"
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface-2)] px-4 py-3 text-sm print:hidden"
                    >
                        <span className="font-semibold text-[var(--adm-text)]">Disaring:</span>
                        {drillChips.map((c) => (
                            <button
                                key={c.key}
                                type="button"
                                onClick={() => visit({ [c.key]: '', ...(c.key === 'provinsi' ? { region_id: '' } : {}) })}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--adm-border-strong)] bg-[var(--acd-surface,#fff)] px-3 py-1 text-xs font-medium hover:bg-[var(--adm-surface-2)]"
                            >
                                {c.label}
                                <X className="h-3.5 w-3.5" aria-label="Lepas saringan" />
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => visit({ kanal: '', category_id: '', provinsi: '', region_id: '', petugas: '', jk: '', usia: '' })}
                            className="ml-auto text-xs font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline"
                        >
                            Lepas semua
                        </button>
                    </div>
                )}

                {!aksesTiket && (
                    <>
                        <NoTicketAccess />
                        <LayananCard layanan={rekap.layanan} tanpa={rekap.alur.tanpa_tiket} periode={periode.label} canChat={can('pesan_masuk')} />
                    </>
                )}

                {aksesTiket && (
                    <>
                        <KpiRow
                            kpi={rekap.kpi}
                            total={rekap.total}
                            pelapor={rekap.pelapor}
                            counts={rekap.matriks.total.counts}
                            periodeSemua={periode.value === 'semua'}
                            disaring={drillChips.length > 0}
                        />

                        <MatrixCard
                            matriks={rekap.matriks}
                            isEmpty={isEmpty}
                            sumbuUrl={(s) => matriksUrl({ sumbu: s })}
                            ticketUrl={ticketUrl}
                            isPicked={isPicked}
                            onPick={pick}
                        />

                        <FlowCard
                            rekap={rekap}
                            periode={periode}
                            activeStatus={filters.status}
                            stageUrl={(s) => matriksUrl({ status: s }, '#daftar-tiket')}
                            canRujukan={can('rujukan')}
                        />

                        {!isEmpty && (
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr]">
                                <Card data-tour="matriks.tren" className="p-5 md:p-6 lg:col-span-2 xl:col-span-1">
                                    <CardHeading eyebrow="Tren" title={`Masuk dan selesai per ${rekap.tren.satuan}`} />
                                    <p className="mt-1 text-xs text-[var(--adm-text-3)]">
                                        Selesai dihitung dari tanggal selesai, termasuk tiket yang masuk sebelum periode ini. Tahap Selesai di atas
                                        hanya menghitung tiket yang masuk pada periode ini.
                                    </p>
                                    <div className="mt-4">
                                        <TrendChart points={rekap.tren.titik} unit={rekap.tren.satuan} />
                                    </div>
                                </Card>
                                <Card data-tour="matriks.komposisi" className="p-5 md:p-6">
                                    <CardHeading eyebrow="Status" title="Komposisi status" />
                                    <div className="mt-4">
                                        <DonutChart
                                            centerLabel="tiket"
                                            segments={STATUSES.map((st) => ({
                                                key: st,
                                                label: STATUS_LABEL[st],
                                                value: rekap.matriks.total.counts[st],
                                                color: TONE[st],
                                            }))}
                                            onSelect={(st) => router.get(matriksUrl({ status: st }, '#daftar-tiket'))}
                                        />
                                    </div>
                                </Card>
                                <DampakPieCard rows={rekap.dampak} />
                            </div>
                        )}

                        <ProvinceMapCard
                            rows={rekap.provinsi}
                            periode={periode.label}
                            selected={filters.provinsi || null}
                            onSelect={(p) => visit({ provinsi: p === filters.provinsi ? '' : p, region_id: '' })}
                            onReset={() => visit({ provinsi: '' })}
                        />

                        {!isEmpty && (
                            <DemografiCard
                                data={rekap.demografi}
                                periode={periode.label}
                                csvUrl={`/admin/matriks/data-pelapor.csv${qs({ ...filters, sort: '', q: '', status: '', sumbu: '' })}`}
                                jk={filters.jk ?? ''}
                                usia={filters.usia ?? ''}
                                onPick={(key, value) => pick({ [key]: value })}
                            />
                        )}

                        <KepuasanCard survei={rekap.survei} tahunan={rekap.ikm_tahunan} periode={periode.label} />

                        <div className={cn('grid grid-cols-1 items-start gap-6', !isEmpty && 'xl:grid-cols-2')}>
                            <LayananCard
                                layanan={rekap.layanan}
                                tanpa={rekap.alur.tanpa_tiket}
                                periode={periode.label}
                                canChat={can('pesan_masuk')}
                            />
                            {!isEmpty && <PetugasCard rows={rekap.petugas} ticketUrl={ticketUrl} />}
                        </div>

                        {isEmpty ? (
                            <EmptyPanel rekap={rekap} />
                        ) : (
                            <>
                                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                    <ImpactCard rows={rekap.dampak} />
                                    <SlaDampakCard rows={rekap.dampak} />
                                </div>
                                <OverdueCard
                                    data={rekap.perlu_tindakan}
                                    luarPeriode={rekap.kpi.ews_luar_periode}
                                    listUrl={canTiket ? `/admin/tiket${qs({ ...drillParams, ews: '1' })}` : null}
                                    canTiket={canTiket}
                                    semuaUrl={matriksUrl({ periode: 'semua' })}
                                />
                            </>
                        )}

                        {/* Daftar tiket (fitur lama): saringan, pencarian, paginasi & sorting server-side. */}
                        <section id="daftar-tiket" data-tour="matriks.daftar-tiket" className="scroll-mt-24 print:break-before-page">
                            {extraChips.length > 0 && (
                                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                                    <span className="text-[var(--adm-text-3)]">Saringan tambahan:</span>
                                    {extraChips.map((c) => (
                                        <Link
                                            key={c.key}
                                            href={matriksUrl({ [c.key]: '' }, '#daftar-tiket')}
                                            preserveScroll
                                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--adm-border-strong)] bg-[var(--acd-surface,#fff)] px-3 py-1 text-xs font-medium hover:bg-[var(--adm-surface-2)]"
                                        >
                                            {c.label}
                                            <X className="h-3.5 w-3.5" aria-label="Hapus saringan" />
                                        </Link>
                                    ))}
                                </div>
                            )}
                            <DataTable<TicketRow>
                                columns={columns}
                                data={tickets.data}
                                toolbarTitle={`Daftar tiket · ${periode.label}`}
                                searchPlaceholder="Cari ID / judul tiket..."
                                itemLabel="tiket"
                                emptyMessage="Tidak ada tiket yang cocok."
                                filters={[
                                    {
                                        columnId: 'provinsi',
                                        placeholder: 'Semua Provinsi',
                                        options: PROVINCE_OPTIONS.map((p) => ({ value: p, label: p })),
                                    },
                                    {
                                        columnId: 'category_id',
                                        placeholder: 'Semua Kategori',
                                        options: options.categories.map((c) => ({ value: String(c.id), label: c.name })),
                                    },
                                    {
                                        columnId: 'impact',
                                        placeholder: 'Semua Dampak',
                                        options: [
                                            { value: 'rendah', label: 'Rendah' },
                                            { value: 'sedang', label: 'Sedang' },
                                            { value: 'tinggi', label: 'Tinggi' },
                                            { value: 'kritis', label: 'Kritis' },
                                        ],
                                    },
                                    {
                                        columnId: 'status',
                                        placeholder: 'Semua Status',
                                        options: STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
                                    },
                                ]}
                                rowClassName={(row) => cn(row.overdue && 'bg-red-50/40 hover:bg-red-50/60')}
                                serverSide={{
                                    url: '/admin/matriks',
                                    meta: tickets.meta,
                                    currentValues: filters,
                                    preserveScroll: true,
                                }}
                            />
                        </section>
                    </>
                )}
            </div>
        </AdminLayout>
    );
}

/* ------------------------------ Komponen ------------------------------- */

/** Admin dengan Matriks tetapi tanpa Manajemen Tiket: jelaskan, jangan tampilkan angka nol. */
function NoTicketAccess() {
    return (
        <Card data-tour="matriks.tanpa-akses-tiket" className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start md:p-7">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]">
                <Lock className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
                <h2 className="text-lg font-bold text-[var(--adm-text)]">Anda belum punya akses tiket</h2>
                <p className="mt-1 max-w-[70ch] text-sm text-[var(--adm-text-2)]">
                    Rekap tiket hanya tampil untuk admin dengan akses Manajemen Tiket. Minta Super Admin menambahkan akses itu bila Anda perlu melihat
                    rekap pengaduan. Ringkasan layanan chat di bawah tetap bisa Anda lihat.
                </p>
            </div>
        </Card>
    );
}

function Card({ className, children, 'data-tour': tour }: { className?: string; children: ReactNode; 'data-tour'?: string }) {
    return (
        <section data-tour={tour} className={cn('rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]', className)}>
            {children}
        </section>
    );
}

function CardHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--adm-text-3)] uppercase">{eyebrow}</p>
                <h2 className="mt-1 text-lg leading-snug font-bold text-[var(--adm-text)]">{title}</h2>
            </div>
            {children}
        </div>
    );
}

function FlowCard({
    rekap,
    periode,
    activeStatus,
    stageUrl,
    canRujukan,
}: {
    rekap: Rekap;
    periode: Props['periode'];
    activeStatus?: string;
    stageUrl: (status: StatusKey) => string;
    canRujukan: boolean;
}) {
    const { pintu, tahap, tanpa_tiket: tanpa } = rekap.alur;
    const unitScoped = useUnitScoped();
    const rujukan = (
        <>
            <ExternalLink className="h-4 w-4 text-[var(--adm-accent)]" aria-hidden="true" />
            Dirujuk ke portal:{' '}
            <strong className="text-[var(--adm-text)]">
                {nf(tanpa.rujukan)} · {nf(tanpa.rujukan_berhasil)} berhasil
            </strong>
        </>
    );
    const frasa = periode.value === 'semua' ? 'sepanjang waktu' : periode.bulan_berjalan ? 'bulan ini' : `pada ${periode.label}`;
    const title =
        rekap.total > 0
            ? `${nf(rekap.total)} tiket ${frasa}`
            : periode.value === 'semua'
              ? 'Belum ada tiket tercatat'
              : `Belum ada tiket pada ${periode.label}`;

    // Panah antartahap hanya di layar lebar, saat semua tahap muat dalam satu baris.
    const chevron = <ChevronRight className="hidden h-5 w-5 shrink-0 self-center text-[var(--adm-border-strong)] 2xl:block" aria-hidden="true" />;

    return (
        <Card className="p-5 md:p-6">
            <CardHeading eyebrow="Alur penanganan tiket" title={title}>
                <span className="flex items-center gap-1.5 rounded-md bg-[var(--adm-surface-2)] px-2.5 py-1.5 text-xs text-[var(--adm-text-2)] print:hidden">
                    <Info className="h-3.5 w-3.5" aria-hidden="true" /> Klik tahap untuk menyaring tabel di bawah
                </span>
            </CardHeading>

            {/* Ponsel: bertumpuk. Tablet-laptop: pintu masuk dan hasil akhir selebar kartu,
                empat tahap berjajar di tengah. Layar lebar: satu baris dengan panah. */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 2xl:flex 2xl:flex-row 2xl:items-stretch">
                {/* Pintu masuk */}
                <div
                    data-tour="matriks.pintu-masuk"
                    className="rounded-xl bg-[var(--adm-primary-soft)] p-4 sm:col-span-2 md:col-span-4 2xl:w-[220px] 2xl:shrink-0"
                >
                    <p className="flex items-center gap-2 text-sm font-semibold text-[var(--acd-link,var(--adm-primary))]">
                        <Inbox className="h-4 w-4" aria-hidden="true" /> Pintu masuk
                    </p>
                    <ul className="mt-3 grid gap-2.5 md:grid-cols-3 md:gap-x-8 2xl:grid-cols-1">
                        {pintu.map((p) => {
                            const Icon = PINTU_ICON[p.key] ?? Globe;
                            return (
                                <li key={p.key} className="flex items-center gap-2 text-[13px] text-[var(--adm-text-2)]">
                                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span className="flex-1">{p.label}</span>
                                    <span className="font-[family-name:var(--font-mono)] font-semibold text-[var(--adm-text)] tabular-nums">
                                        {nf(p.total)}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </div>

                {OPEN_STAGES.map((stage) => {
                    const data = tahap[stage.key];
                    const Icon = stage.icon;
                    const active = activeStatus === stage.key;
                    return (
                        <div key={stage.key} className="contents">
                            {chevron}
                            <Link
                                href={stageUrl(stage.key)}
                                data-tour={stage.key === 'baru' ? 'matriks.tahap' : undefined}
                                className={cn(
                                    'group flex min-w-0 flex-col rounded-xl border-[1.5px] bg-[var(--acd-surface,#fff)] p-4 transition-shadow hover:shadow-md 2xl:flex-1',
                                    active && 'ring-2 ring-offset-2',
                                )}
                                style={{ borderColor: TONE[stage.key], '--tw-ring-color': TONE[stage.key] } as CSSProperties}
                            >
                                <span className="flex min-w-0 items-center gap-2 text-sm leading-tight font-semibold text-[var(--adm-text)]">
                                    <span
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                                        style={{
                                            backgroundColor: `color-mix(in srgb, ${TONE[stage.key]} 12%, var(--acd-surface, white))`,
                                            color: TONE[stage.key],
                                        }}
                                    >
                                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                    <span className="min-w-0 break-words">{STATUS_LABEL[stage.key]}</span>
                                </span>
                                <span className="mt-2 font-[family-name:var(--font-heading)] text-[32px] leading-none font-bold text-[var(--adm-text)] tabular-nums">
                                    {nf(data.jumlah)}
                                </span>
                                <span className="mt-2 text-xs text-[var(--adm-text-2)]">{stage.desc}</span>
                                {data.ews > 0 && (
                                    <span className="mt-2 inline-flex w-fit items-center gap-1 rounded bg-[var(--adm-danger-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--adm-danger)]">
                                        <Siren className="h-3 w-3" aria-hidden="true" /> {nf(data.ews)} lewat tenggat
                                    </span>
                                )}
                                <span className="sr-only">, saring daftar tiket</span>
                            </Link>
                        </div>
                    );
                })}

                {chevron}
                <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 md:col-span-4 2xl:flex 2xl:w-[220px] 2xl:shrink-0 2xl:flex-col 2xl:justify-center">
                    <TerminalStage
                        href={stageUrl('selesai')}
                        active={activeStatus === 'selesai'}
                        status="selesai"
                        icon={CircleCheck}
                        jumlah={tahap.selesai.jumlah}
                        note={tahap.selesai.jumlah > 0 ? `${nf(tahap.selesai.tepat_waktu ?? 0)} selesai sebelum tenggat SLA` : '—'}
                    />
                    <TerminalStage
                        href={stageUrl('ditolak')}
                        active={activeStatus === 'ditolak'}
                        status="ditolak"
                        icon={CircleX}
                        jumlah={tahap.ditolak.jumlah}
                        note="Di luar kewenangan"
                    />
                </div>
            </div>

            {/* Ditangani tanpa tiket (percakapan & rujukan tidak terikat unit kerja). */}
            <div
                data-tour="matriks.tanpa-tiket"
                className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-[var(--adm-surface-2)] px-4 py-3 text-[13px] text-[var(--adm-text-2)]"
            >
                <span className="flex items-center gap-2 font-semibold text-[var(--adm-text)]">
                    Ditangani tanpa tiket {unitScoped && <NasionalTag />}
                </span>
                <span className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[var(--adm-accent)]" aria-hidden="true" />
                    Dijawab TARA (sumber resmi): <strong className="text-[var(--adm-text)]">{nf(tanpa.dijawab_tara)} percakapan</strong>
                </span>
                {canRujukan ? (
                    <Link href="/admin/rujukan" className="flex items-center gap-1.5 hover:underline">
                        {rujukan}
                    </Link>
                ) : (
                    <span className="flex items-center gap-1.5">{rujukan}</span>
                )}
                <span className="flex items-center gap-1.5">
                    <Landmark className="h-4 w-4 text-[var(--adm-accent)]" aria-hidden="true" />
                    Diarahkan ke PPID: <strong className="text-[var(--adm-text)]">{nf(tanpa.ppid)} percakapan</strong>
                </span>
            </div>
        </Card>
    );
}

function TerminalStage({
    href,
    active,
    status,
    icon: Icon,
    jumlah,
    note,
}: {
    href: string;
    active: boolean;
    status: 'selesai' | 'ditolak';
    icon: LucideIcon;
    jumlah: number;
    note: string;
}) {
    const tone = TONE[status];
    return (
        <Link
            href={href}
            className={cn(
                'flex flex-1 items-center gap-3 rounded-xl px-4 py-3 transition-shadow hover:shadow-md 2xl:flex-none',
                active && 'ring-2 ring-offset-2',
            )}
            style={{ backgroundColor: `color-mix(in srgb, ${tone} 10%, var(--acd-surface, white))`, '--tw-ring-color': tone } as CSSProperties}
        >
            <Icon className="h-5 w-5 shrink-0" style={{ color: tone }} aria-hidden="true" />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold" style={{ color: tone }}>
                    {STATUS_LABEL[status]}
                </span>
                <span className="block text-xs leading-snug text-[var(--adm-text-2)]">{note}</span>
            </span>
            <span className="font-[family-name:var(--font-heading)] text-[26px] leading-none font-bold tabular-nums" style={{ color: tone }}>
                {nf(jumlah)}
            </span>
            <span className="sr-only">, saring daftar tiket</span>
        </Link>
    );
}

function KpiRow({
    kpi,
    total,
    pelapor,
    counts,
    periodeSemua,
    disaring,
}: {
    kpi: Rekap['kpi'];
    total: number;
    pelapor: number;
    counts: Record<StatusKey, number>;
    periodeSemua: boolean;
    disaring: boolean;
}) {
    const ewsHint =
        kpi.ews_luar_periode > 0 && !periodeSemua
            ? `Belum selesai dan lewat tenggat. +${nf(kpi.ews_luar_periode)} dari periode lain`
            : 'Belum selesai dan lewat tenggat';

    return (
        <div data-tour="matriks.kpi" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
            <AdminStat label="Laporan masuk" value={nf(total)} unit="tiket" hint={disaring ? 'Sesuai saringan' : 'Dari semua kanal'} icon={Inbox} />
            <AdminStat label="Jumlah pelapor" value={nf(pelapor)} unit="orang" hint="Satu orang dihitung sekali" icon={Users} />
            <AdminStat
                label="Tiket berjalan"
                value={nf(kpi.berjalan)}
                unit="tiket"
                hint={`Menunggu ${nf(counts.baru)} · Diverifikasi ${nf(counts.verifikasi)} · Diproses ${nf(counts.diproses)} · Ditunda ${nf(counts.ditunda)}`}
                icon={Ticket}
            />
            <AdminStat label="Lewat tenggat" value={nf(kpi.ews)} unit="tiket" hint={ewsHint} tone="red" icon={Siren} />
            <AdminStat
                label="Selesai tepat waktu"
                value={kpi.sla_pct === null ? '—' : `${dec(kpi.sla_pct)}%`}
                unit={kpi.sla_pct === null ? 'belum ada yang selesai' : `${nf(kpi.sla_tepat)} dari ${nf(kpi.sla_selesai)}`}
                hint="Dari tiket selesai yang punya tenggat SLA"
                tone="green"
                icon={CircleCheck}
            />
            <AdminStat
                label="Lama penyelesaian"
                value={kpi.penyelesaian_hari === null ? '—' : dec(kpi.penyelesaian_hari)}
                unit="hari"
                hint={`Rata-rata hari kalender (target SLA memakai hari kerja)${kpi.respons_jam === null ? '' : `. Respons pertama ${dec(kpi.respons_jam)} jam`}`}
                icon={CalendarCheck}
            />
        </div>
    );
}

function MatrixCard({
    matriks,
    isEmpty,
    sumbuUrl,
    ticketUrl,
    isPicked,
    onPick,
}: {
    matriks: Rekap['matriks'];
    isEmpty: boolean;
    sumbuUrl: (s: Sumbu) => string;
    ticketUrl: TicketUrl;
    isPicked: (param: Record<string, string> | null) => boolean;
    onPick: (param: Record<string, string> | null) => void;
}) {
    const sumbu = SUMBU.find((s) => s.key === matriks.sumbu) ?? SUMBU[0];
    // Intensitas warna sel relatif terhadap jumlah terbesar pada kolom tahap yang sama.
    const max = Object.fromEntries(STATUSES.map((s) => [s, Math.max(0, ...matriks.rows.map((r) => r.counts[s]))])) as Record<StatusKey, number>;
    const total = matriks.total;
    const [view, setView] = useState<'tabel' | 'grafik'>('tabel');

    return (
        <Card data-tour="matriks.rekap" className="overflow-hidden">
            <div className="p-5 md:px-6">
                <CardHeading eyebrow="Matriks rekapitulasi" title={sumbu.title}>
                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        <div
                            data-tour="matriks.tampilan"
                            className="flex rounded-lg border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-1"
                            role="group"
                            aria-label="Tampilan matriks"
                        >
                            {(
                                [
                                    { key: 'tabel', label: 'Tabel', Icon: Table2 },
                                    { key: 'grafik', label: 'Grafik', Icon: BarChart3 },
                                ] as const
                            ).map(({ key, label, Icon }) => (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={view === key}
                                    onClick={() => setView(key)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--adm-text-2)] transition-colors hover:text-[var(--adm-text)]',
                                        view === key &&
                                            'bg-[var(--acd-surface,#fff)] font-semibold text-[var(--acd-link,var(--adm-primary))] shadow-sm',
                                    )}
                                >
                                    <Icon className="h-4 w-4" aria-hidden="true" /> {label}
                                </button>
                            ))}
                        </div>
                        <nav
                            data-tour="matriks.sumbu"
                            className="flex rounded-lg border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-1 print:hidden"
                            aria-label="Sumbu baris matriks"
                        >
                            {SUMBU.map((s) => (
                                <Link
                                    key={s.key}
                                    href={sumbuUrl(s.key)}
                                    preserveScroll
                                    preserveState
                                    aria-current={s.key === matriks.sumbu ? 'true' : undefined}
                                    className={cn(
                                        'rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--adm-text-2)] transition-colors hover:text-[var(--adm-text)]',
                                        s.key === matriks.sumbu &&
                                            'bg-[var(--acd-surface,#fff)] font-semibold text-[var(--acd-link,var(--adm-primary))] shadow-sm',
                                    )}
                                >
                                    {s.label}
                                </Link>
                            ))}
                        </nav>
                    </div>
                </CardHeading>
            </div>

            {view === 'grafik' && (
                <div className="border-t border-[var(--adm-border)] p-5 md:px-6 print:hidden">
                    <StackedBarChart
                        label={sumbu.title}
                        series={STATUSES.map((st) => ({ key: st, label: STATUS_LABEL[st], color: TONE[st] }))}
                        rows={matriks.rows.map((r) => ({
                            key: r.key || 'kosong',
                            label: r.label,
                            values: r.counts,
                            href: r.param ? ticketUrl(r.param) : null,
                        }))}
                    />
                </div>
            )}

            <div data-tour="matriks.rekap-tabel" className={cn('overflow-x-auto', view === 'grafik' && 'hidden print:block')}>
                <table className="w-full min-w-[980px] border-t border-[var(--adm-border)] text-sm">
                    <thead className="bg-[var(--adm-surface-2)] text-[11px] font-semibold tracking-[0.06em] text-[var(--adm-text-3)] uppercase">
                        <tr>
                            <th scope="col" className="px-6 py-3 text-left font-semibold">
                                {sumbu.column}
                            </th>
                            <th scope="col" className="px-2 py-3 text-center font-semibold">
                                Pelapor
                            </th>
                            <th scope="col" className="px-2 py-3 text-center font-semibold">
                                Laporan
                            </th>
                            {STATUSES.map((s) => (
                                <th key={s} scope="col" className="px-2 py-3 text-center font-semibold">
                                    {STATUS_LABEL[s]}
                                </th>
                            ))}
                            <th scope="col" className="px-2 py-3 text-center font-semibold">
                                Lewat tenggat
                            </th>
                            <th scope="col" className="px-6 py-3 text-center font-semibold">
                                SLA
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--adm-border)]">
                        {matriks.rows.length === 0 && (
                            <tr>
                                <td colSpan={10} className="px-6 py-8 text-center text-sm text-[var(--adm-text-3)]">
                                    Belum ada tiket pada periode ini.
                                </td>
                            </tr>
                        )}
                        {matriks.rows.map((row, i) => {
                            const Icon = ROW_ICON[row.ikon ?? ''] ?? Tag;
                            const picked = isPicked(row.param);
                            const name = (
                                <>
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]">
                                        <Icon className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                    <span className="truncate">{row.label}</span>
                                </>
                            );
                            return (
                                <tr
                                    key={row.key || 'kosong'}
                                    data-tour={i === 0 ? 'matriks.baris-pertama' : undefined}
                                    className={cn(picked && 'bg-[var(--adm-primary-soft)]')}
                                >
                                    <th scope="row" className="px-6 py-2.5 text-left font-semibold text-[var(--adm-text)]">
                                        {row.param ? (
                                            <button
                                                type="button"
                                                onClick={() => onPick(row.param)}
                                                aria-pressed={picked}
                                                title={picked ? 'Lepas saringan' : `Saring dashboard: ${row.label}`}
                                                className="flex max-w-full items-center gap-3 rounded-md text-left hover:text-[var(--acd-link,var(--adm-primary))] hover:underline"
                                            >
                                                {name}
                                                {picked && <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                                            </button>
                                        ) : (
                                            <span className="flex items-center gap-3">{name}</span>
                                        )}
                                    </th>
                                    <td className="px-2 py-2.5 text-center font-semibold tabular-nums">{nf(row.pelapor)}</td>
                                    <td className="px-2 py-2.5 text-center font-[family-name:var(--font-heading)] text-base font-bold tabular-nums">
                                        {nf(row.total)}
                                    </td>
                                    {STATUSES.map((s) => (
                                        <td key={s} className="px-2 py-2.5 text-center">
                                            <MatrixCell
                                                value={row.counts[s]}
                                                max={max[s]}
                                                status={s}
                                                href={row.param ? ticketUrl(row.param, s) : null}
                                                label={`${row.counts[s]} tiket ${row.label} berstatus ${STATUS_LABEL[s]}`}
                                            />
                                        </td>
                                    ))}
                                    <td className="px-2 py-2.5 text-center">
                                        {row.ews > 0 ? (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--adm-danger-soft)] px-2 py-1 text-xs font-bold text-[var(--adm-danger)]">
                                                <Siren className="h-3.5 w-3.5" aria-hidden="true" /> {nf(row.ews)}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--adm-text-3)]">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-2.5">
                                        <SlaBar pct={row.sla_pct} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot className="border-t border-[var(--adm-border)] bg-[var(--adm-surface-2)] font-semibold">
                        <tr>
                            <th scope="row" className="px-6 py-3 text-left text-[var(--adm-text)]">
                                Total
                            </th>
                            <td className="px-2 py-3 text-center tabular-nums">{nf(total.pelapor)}</td>
                            <td className="px-2 py-3 text-center font-[family-name:var(--font-heading)] text-base font-bold tabular-nums">
                                {nf(total.total)}
                            </td>
                            {STATUSES.map((s) => (
                                <td
                                    key={s}
                                    className="px-2 py-3 text-center font-[family-name:var(--font-mono)] tabular-nums"
                                    style={{ color: total.counts[s] > 0 ? TONE[s] : 'var(--adm-text-3)' }}
                                >
                                    {nf(total.counts[s])}
                                </td>
                            ))}
                            <td
                                className="px-2 py-3 text-center font-[family-name:var(--font-mono)] tabular-nums"
                                style={{ color: total.ews > 0 ? 'var(--adm-danger)' : 'var(--adm-text-3)' }}
                            >
                                {nf(total.ews)}
                            </td>
                            <td className="px-6 py-3 text-center font-[family-name:var(--font-mono)] tabular-nums">
                                {total.sla_pct === null ? '—' : `${dec(total.sla_pct)}%`}
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            {!isEmpty && (
                <p className="flex items-center gap-2 border-t border-[var(--adm-border)] px-6 py-3 text-xs text-[var(--adm-text-3)]">
                    <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {view === 'grafik'
                        ? `Klik nama ${sumbu.label.toLowerCase()} untuk membuka tiketnya.`
                        : `Klik nama ${sumbu.label.toLowerCase()} untuk menyaring seluruh halaman. Klik angka untuk membuka daftar tiketnya. SLA: selesai sebelum tenggat.`}
                </p>
            )}
        </Card>
    );
}

function MatrixCell({ value, max, status, href, label }: { value: number; max: number; status: StatusKey; href: string | null; label: string }) {
    const base =
        'inline-flex h-8 w-[52px] items-center justify-center rounded-md font-[family-name:var(--font-mono)] text-[13px] font-semibold tabular-nums';

    if (value === 0) {
        return <span className={cn(base, 'bg-[var(--acd-muted,#f1f4f7)] font-medium text-[var(--adm-text-3)]')}>0</span>;
    }

    const mix = 10 + Math.round((max > 0 ? value / max : 0) * 22);
    const style: CSSProperties = { backgroundColor: `color-mix(in srgb, ${TONE[status]} ${mix}%, var(--acd-surface, white))`, color: TONE[status] };

    return href ? (
        <Link
            href={href}
            className={cn(base, 'transition-shadow hover:shadow-[0_0_0_2px_currentColor]')}
            style={style}
            aria-label={label}
            title={label}
        >
            {nf(value)}
        </Link>
    ) : (
        <span className={base} style={style} title={label}>
            {nf(value)}
        </span>
    );
}

function SlaBar({ pct }: { pct: number | null }) {
    return (
        <span className="flex items-center justify-center gap-2">
            <span className="h-1.5 w-[70px] overflow-hidden rounded-full bg-[var(--acd-muted-2,#e6ebf0)]">
                <span className="block h-full rounded-full" style={{ width: `${pct ?? 0}%`, backgroundColor: slaColor(pct) }} />
            </span>
            <span className="w-11 font-[family-name:var(--font-mono)] text-xs tabular-nums">{pct === null ? '—' : `${dec(pct)}%`}</span>
        </span>
    );
}

function ImpactCard({ rows }: { rows: Rekap['dampak'] }) {
    return (
        <Card data-tour="matriks.target-sla" className="flex flex-col p-5 md:p-6">
            <CardHeading eyebrow="Tingkat dampak" title="Target SLA per tingkat dampak" />
            <div className="-mx-1 mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel target SLA per dampak">
                <table className="w-full min-w-[480px] text-sm">
                    <thead className="bg-[var(--adm-surface-2)] text-[11px] font-semibold tracking-[0.06em] text-[var(--adm-text-3)] uppercase">
                        <tr>
                            <th className="px-2 py-2.5 text-left font-semibold">Dampak</th>
                            <th className="px-2 py-2.5 text-left font-semibold">Target</th>
                            <th className="px-2 py-2.5 text-center font-semibold">Tiket</th>
                            <th className="px-2 py-2.5 text-center font-semibold">Berjalan</th>
                            <th className="px-2 py-2.5 text-center font-semibold">Lewat</th>
                            <th className="px-2 py-2.5 text-center font-semibold">Tepat waktu</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--adm-border)]">
                        {rows.map((r) => (
                            <tr key={r.value}>
                                <td className="px-2 py-3">
                                    <ImpactBadge value={r.value} label={r.label} />
                                </td>
                                <td className="px-2 py-3 text-xs text-[var(--adm-text-2)]">{r.target}</td>
                                <td className="px-2 py-3 text-center font-semibold tabular-nums">{nf(r.tiket)}</td>
                                <td className="px-2 py-3 text-center tabular-nums">{nf(r.berjalan)}</td>
                                <td className="px-2 py-3 text-center font-semibold tabular-nums">
                                    {r.lewat > 0 ? (
                                        <span className="text-[var(--adm-danger)]">{nf(r.lewat)}</span>
                                    ) : (
                                        <span className="text-[var(--adm-text-3)]">—</span>
                                    )}
                                </td>
                                <td className="px-2 py-3 text-center font-[family-name:var(--font-mono)] font-semibold tabular-nums">
                                    {r.selesai > 0 ? (
                                        <span style={{ color: r.tepat === r.selesai ? 'var(--adm-success)' : 'var(--adm-warning)' }}>
                                            {r.tepat}/{r.selesai}
                                        </span>
                                    ) : (
                                        <span className="text-[var(--adm-text-3)]">—</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="mt-auto flex gap-2 pt-4 text-xs text-[var(--adm-text-3)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Tenggat dihitung dalam hari kerja (Sabtu–Minggu dilewati); kategori dengan SLA khusus memakai yang lebih ketat.
            </p>
        </Card>
    );
}

/** Warna dampak mengikuti ImpactBadge (kritis merah, tinggi kuning, sedang biru, rendah netral). */
const IMPACT_COLOR: Record<string, string> = {
    kritis: 'var(--adm-danger)',
    tinggi: 'var(--adm-warning)',
    sedang: 'var(--adm-info)',
    rendah: 'var(--adm-text-3)',
};

function DampakPieCard({ rows }: { rows: Rekap['dampak'] }) {
    return (
        <Card className="p-5 md:p-6">
            <CardHeading eyebrow="Dampak" title="Tingkat dampak aduan" />
            <div className="mt-4">
                <PieChart
                    label="Tiket per tingkat dampak"
                    slices={rows.map((r) => ({ key: r.value, label: r.label, value: r.tiket, color: IMPACT_COLOR[r.value] ?? 'var(--adm-text-3)' }))}
                />
            </div>
        </Card>
    );
}

const GENDER_COLOR: Record<string, string> = {
    L: 'var(--chart-3)',
    P: 'var(--chart-2)',
    '-': 'var(--adm-text-3)',
};

/** Data pelapor per jenis kelamin dan kelompok usia, dihitung per orang. */
function DemografiCard({
    data,
    periode,
    jk,
    usia,
    onPick,
    csvUrl,
}: {
    data: Rekap['demografi'];
    periode: string;
    csvUrl: string;
    jk: string;
    usia: string;
    onPick: (key: 'jk' | 'usia', value: string) => void;
}) {
    const maxUsia = Math.max(1, ...data.usia.map((u) => u.total));
    const pct = (n: number) => (data.total > 0 ? Math.round((n / data.total) * 100) : 0);
    return (
        <Card data-tour="matriks.demografi" className="p-5 md:p-6 print:break-inside-avoid">
            <CardHeading eyebrow="Data pelapor" title="Pelapor per jenis kelamin dan usia">
                <a
                    href={csvUrl}
                    data-tour="matriks.demografi-unduh"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--adm-border-strong)] bg-[var(--acd-surface,#fff)] px-3 text-[13px] font-semibold text-[var(--adm-text)] hover:bg-[var(--adm-surface-2)] print:hidden"
                >
                    <Download className="h-4 w-4" aria-hidden="true" /> Unduh CSV
                </a>
            </CardHeading>
            <p className="mt-1 text-xs text-[var(--adm-text-3)]">
                {periode} · {nf(data.total)} pelapor, dihitung per orang. Jenis kelamin dan usia dibaca dari NIK yang diisi pelapor (usia saat
                melapor); {nf(data.dari_nik)} pelapor punya NIK yang terbaca. NIK tidak dicek ke Dukcapil.
                <span className="print:hidden"> Klik jenis kelamin atau kelompok usia untuk menyaring seluruh halaman, klik lagi untuk melepas.</span>
            </p>
            <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-2 print:grid-cols-2">
                <section aria-labelledby="demografi-jk">
                    <h3 id="demografi-jk" className="text-sm font-semibold text-[var(--adm-text)]">
                        Jenis kelamin
                    </h3>
                    <div className="mt-3">
                        <PieChart
                            label="Pelapor per jenis kelamin"
                            slices={data.jenis_kelamin.map((g) => ({ key: g.key, label: g.label, value: g.total, color: GENDER_COLOR[g.key] }))}
                            onSelect={(key) => onPick('jk', key)}
                        />
                    </div>
                    {jk && (
                        <button
                            type="button"
                            onClick={() => onPick('jk', jk)}
                            className="mt-3 text-xs font-medium text-[var(--acd-link,var(--adm-primary))] underline-offset-2 hover:underline print:hidden"
                        >
                            Lepas saringan jenis kelamin
                        </button>
                    )}
                </section>
                <section aria-labelledby="demografi-usia">
                    <h3 id="demografi-usia" className="text-sm font-semibold text-[var(--adm-text)]">
                        Kelompok usia
                    </h3>
                    <ul className="mt-2 space-y-0.5">
                        {data.usia.map((u) => (
                            <li key={u.key}>
                                <button
                                    type="button"
                                    aria-pressed={usia === u.key}
                                    disabled={u.total === 0 && usia !== u.key}
                                    onClick={() => onPick('usia', u.key)}
                                    title={usia === u.key ? 'Klik lagi untuk melepas saringan' : `Saring tiket pelapor usia ${u.label}`}
                                    className={cn(
                                        'grid w-full grid-cols-[7.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 rounded-lg px-2 py-1 text-left text-sm',
                                        'hover:bg-[var(--adm-surface-2)] disabled:cursor-default disabled:hover:bg-transparent',
                                        usia === u.key && 'bg-[var(--adm-surface-2)] ring-1 ring-[var(--adm-border-strong)]',
                                    )}
                                >
                                    <span className={cn('text-[var(--adm-text-2)]', u.key === '-' && 'text-[var(--adm-text-3)]')}>{u.label}</span>
                                    <span className="h-2.5 overflow-hidden rounded-full bg-[var(--adm-surface-2)]" aria-hidden="true">
                                        <span
                                            className="block h-full rounded-full"
                                            style={{
                                                width: `${(u.total / maxUsia) * 100}%`,
                                                background: u.key === '-' ? 'var(--adm-text-3)' : 'var(--chart-1)',
                                            }}
                                        />
                                    </span>
                                    <span className="text-right text-[var(--adm-text)] tabular-nums">
                                        {nf(u.total)} <span className="text-xs text-[var(--adm-text-3)]">· {pct(u.total)}%</span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </Card>
    );
}

/** Rentang mutu pelayanan Permenpan RB 14/2017. */
const MUTU = [
    { huruf: 'A', label: 'Sangat baik', rentang: '88,31–100' },
    { huruf: 'B', label: 'Baik', rentang: '76,61–88,30' },
    { huruf: 'C', label: 'Kurang baik', rentang: '65,00–76,60' },
    { huruf: 'D', label: 'Tidak baik', rentang: '25,00–64,99' },
];

/**
 * Survei kepuasan masyarakat (9 unsur SKM, Permenpan RB 14/2017): IKM periode
 * terpilih, IKM per tahun, nilai per unsur, dan kepuasan chat tanpa tiket.
 */
function KepuasanCard({ survei, tahunan, periode }: { survei: Rekap['survei']; tahunan: IkmTahunan; periode: string }) {
    const unitScoped = useUnitScoped();
    return (
        <Card data-tour="matriks.ikm" className="p-5 md:p-6">
            <CardHeading eyebrow="Survei kepuasan masyarakat" title="Indeks Kepuasan Masyarakat (IKM)" />
            <p className="mt-1 text-[13px] text-[var(--adm-text-3)]">9 unsur SKM sesuai Permenpan RB No. 14 Tahun 2017, skala 1 sampai 4.</p>
            <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-8">
                <div className="flex flex-col gap-4">
                    <GaugeChart
                        value={survei.indeks}
                        display={survei.indeks === null ? '—' : dec(survei.indeks)}
                        label={`IKM ${periode}`}
                        caption={
                            survei.indeks === null || survei.mutu === null
                                ? 'Belum ada survei'
                                : `Mutu ${survei.mutu.huruf} (${survei.mutu.mutu}) · ${nf(survei.responden)} dari ${nf(survei.selesai)} tiket selesai`
                        }
                        good={88.31}
                        warn={76.61}
                    />
                    {tahunan.tahun.length > 0 && (
                        <dl data-tour="matriks.ikm-tahunan" className="space-y-2 border-t border-[var(--adm-border)] pt-3 text-[13px]">
                            {unitScoped && (
                                <div className="flex items-center gap-2 text-xs text-[var(--adm-text-3)]">
                                    <NasionalTag /> IKM per tahun seluruh Contact Center
                                </div>
                            )}
                            {tahunan.tahun.map((y) => (
                                <div key={y.tahun} className="flex items-baseline justify-between gap-3">
                                    <dt className="text-[var(--adm-text-2)]">IKM tahun {y.tahun}</dt>
                                    <dd className="text-right tabular-nums">
                                        {y.indeks === null ? (
                                            <span className="text-[var(--adm-text-3)]">Belum ada survei</span>
                                        ) : (
                                            <>
                                                <span className="font-semibold text-[var(--adm-text)]">
                                                    {dec(y.indeks)}
                                                    {y.mutu ? ` · ${y.mutu.huruf}` : ''}
                                                </span>
                                                <span className="ml-1.5 text-xs text-[var(--adm-text-3)]">{nf(y.responden)} responden</span>
                                            </>
                                        )}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    )}
                    <div className="border-t border-[var(--adm-border)] pt-3">
                        <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--adm-text-3)] uppercase">Mutu pelayanan</p>
                        <dl className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                            {MUTU.map((m) => {
                                const on = survei.mutu?.huruf === m.huruf;
                                return (
                                    <div
                                        key={m.huruf}
                                        className={cn(
                                            'flex items-center gap-2 rounded-md px-2 py-1.5',
                                            on ? 'bg-[var(--adm-primary-soft)] ring-1 ring-[var(--adm-primary)]/30' : 'bg-[var(--adm-surface-2)]',
                                        )}
                                    >
                                        <dt className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--acd-surface,#fff)] text-[11px] font-bold text-[var(--adm-text)] ring-1 ring-[var(--adm-border)]">
                                            {m.huruf}
                                        </dt>
                                        <dd className="min-w-0 leading-tight">
                                            <span className="block font-medium text-[var(--adm-text)]">{m.label}</span>
                                            <span className="block text-[var(--adm-text-3)] tabular-nums">{m.rentang}</span>
                                        </dd>
                                    </div>
                                );
                            })}
                        </dl>
                    </div>
                </div>
                <div data-tour="matriks.ikm-unsur" className="min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-[13px] font-semibold text-[var(--adm-text)]">Nilai per unsur · {periode}</p>
                        <p className="text-xs text-[var(--adm-text-3)]">Rata-rata skala 1 sampai 4 · merah bila di bawah 2,6</p>
                    </div>
                    {survei.responden === 0 && (
                        <p className="mt-3 rounded-lg bg-[var(--adm-surface-2)] px-3 py-2.5 text-[13px] text-[var(--adm-text-2)]">
                            Belum ada survei pada periode ini. Warga mengisi survei setelah tiketnya selesai, lalu nilainya muncul di sini.
                        </p>
                    )}
                    <ol
                        className={cn('mt-3 grid gap-x-8 gap-y-3 xl:grid-cols-2', survei.responden === 0 && 'opacity-60')}
                        aria-label="Rata-rata per unsur SKM, skala 1 sampai 4"
                    >
                        {survei.aspek.map((a) => {
                            const low = a.rata !== null && a.rata < 2.6;
                            return (
                                <li key={a.kode} className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.75rem] items-center gap-3 text-[13px]">
                                    <span className="font-semibold text-[var(--adm-text-3)] tabular-nums">{a.kode}</span>
                                    <span className="min-w-0">
                                        <span className="block truncate text-[var(--adm-text)]" title={a.aspek}>
                                            {a.aspek}
                                        </span>
                                        <span
                                            className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--acd-muted-2,#e6ebf0)]"
                                            aria-hidden="true"
                                        >
                                            <span
                                                className="block h-full rounded-full"
                                                style={{
                                                    width: `${a.rata === null ? 0 : (a.rata / 4) * 100}%`,
                                                    backgroundColor: low ? 'var(--adm-danger)' : 'var(--adm-info)',
                                                }}
                                            />
                                        </span>
                                    </span>
                                    <span
                                        className={cn(
                                            'text-right font-semibold tabular-nums',
                                            low
                                                ? 'text-[var(--adm-danger)]'
                                                : a.rata === null
                                                  ? 'text-[var(--adm-text-3)]'
                                                  : 'text-[var(--adm-text)]',
                                        )}
                                    >
                                        {a.rata === null ? '—' : dec(a.rata)}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                    {(survei.chat.responden > 0 || survei.lama > 0) && (
                        <div className="mt-4 space-y-1 border-t border-[var(--adm-border)] pt-3 text-[13px]">
                            {survei.chat.responden > 0 && (
                                <p className="flex items-center justify-between gap-3">
                                    <span className="flex items-center gap-2 text-[var(--adm-text-2)]">
                                        Kepuasan chat tanpa tiket (di luar IKM) {unitScoped && <NasionalTag />}
                                    </span>
                                    <span className="font-semibold text-[var(--adm-text)] tabular-nums">
                                        {survei.chat.persen === null ? '—' : `${dec(survei.chat.persen)}% puas`}
                                        <span className="ml-1 font-normal text-[var(--adm-text-3)]">({nf(survei.chat.responden)})</span>
                                    </span>
                                </p>
                            )}
                            {survei.lama > 0 && (
                                <p className="text-xs text-[var(--adm-text-3)]">
                                    {nf(survei.lama)} survei dengan kuesioner lama tidak ikut dihitung.
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </Card>
    );
}

function SlaDampakCard({ rows }: { rows: Rekap['dampak'] }) {
    return (
        <Card data-tour="matriks.sla-dampak" className="p-5 md:p-6">
            <CardHeading eyebrow="SLA per dampak" title="Ketepatan waktu tiap tingkat dampak" />
            <div className="mt-4">
                <ColumnChart
                    label="Ketepatan SLA per tingkat dampak"
                    series={[
                        { key: 'tepat', label: 'Selesai tepat waktu', color: 'var(--adm-success)' },
                        { key: 'telat', label: 'Selesai terlambat', color: 'var(--adm-warning)' },
                        { key: 'aman', label: 'Berjalan, masih aman', color: 'var(--adm-info)' },
                        { key: 'lewat', label: 'Berjalan, lewat SLA', color: 'var(--adm-danger)' },
                    ]}
                    groups={rows.map((r) => ({
                        key: r.value,
                        label: r.label,
                        values: {
                            tepat: r.tepat,
                            telat: Math.max(0, r.selesai - r.tepat),
                            aman: Math.max(0, r.berjalan - r.lewat),
                            lewat: r.lewat,
                        },
                    }))}
                />
            </div>
        </Card>
    );
}

/** Warna corong layanan (terang & gelap): TARA hijau, petugas biru, hasil petugas dari palet grafik. */
const LAYANAN_COLOR: Record<string, string> = {
    tara: 'var(--adm-success)',
    petugas: 'var(--acd-link, var(--adm-primary))',
    tanpa_jawaban: 'var(--adm-text-3)',
    tiket: 'var(--chart-violet, #6f4fb3)',
    rujuk_portal: 'var(--adm-info)',
    diarahkan: 'var(--chart-rose, #b4456c)',
    terjawab_petugas: 'var(--chart-teal, #1f7f7f)',
    berjalan: 'var(--adm-warning)',
    lainnya: 'var(--adm-text-3)',
};

function LayananCard({
    layanan,
    tanpa,
    periode,
    canChat,
}: {
    layanan: Rekap['layanan'];
    tanpa: Rekap['alur']['tanpa_tiket'];
    periode: string;
    canChat: boolean;
}) {
    const color = (key: string) => LAYANAN_COLOR[key] ?? 'var(--adm-text-3)';
    const unitScoped = useUnitScoped();

    return (
        <Card data-tour="matriks.layanan" className="p-5 md:p-6">
            <CardHeading eyebrow="Layanan Contact Center" title="Layanan chat TARA">
                <div className="flex items-center gap-3">
                    {unitScoped && <NasionalTag />}
                    {canChat && (
                        <Link
                            href="/admin/chat"
                            className="text-[13px] font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline print:hidden"
                        >
                            Buka Pesan Masuk
                        </Link>
                    )}
                </div>
            </CardHeading>
            <p className="mt-1 text-[13px] text-[var(--adm-text-2)]">
                Hasil akhir percakapan warga · {periode}. {unitScoped ? 'Seluruh Contact Center, tidak terbatas pada unit Anda. ' : ''}Tidak ikut
                saringan di atas.
            </p>
            <div className="mt-5">
                <FunnelChart
                    total={layanan.percakapan}
                    totalLabel="Semua percakapan"
                    stages={layanan.tahap.map((t) => ({ key: t.key, label: t.label, value: t.total, color: color(t.key) }))}
                    drill={{
                        from: 'petugas',
                        label: 'Hasil percakapan yang ditangani petugas',
                        segments: layanan.hasil_petugas.map((h) => ({ key: h.key, label: h.label, value: h.total, color: color(h.key) })),
                    }}
                />
            </div>
            {layanan.percakapan > 0 && (tanpa.ppid > 0 || tanpa.rujukan > 0) && (
                <p className="mt-4 border-t border-[var(--adm-border)] pt-3 text-xs text-[var(--adm-text-2)]">
                    {tanpa.ppid > 0 && <>TARA mengarahkan {nf(tanpa.ppid)} pertanyaan kebijakan ke PPID. </>}
                    {tanpa.rujukan > 0 && (
                        <>
                            Rujukan portal: {nf(tanpa.rujukan)} dibuat, {nf(tanpa.rujukan_berhasil)} berhasil.
                        </>
                    )}
                </p>
            )}
        </Card>
    );
}

const PETUGAS_TOP = 8;

const PETUGAS_SERIES = [
    { key: 'selesai_tepat', label: 'Selesai tepat waktu', color: 'var(--adm-success)' },
    { key: 'selesai_lambat', label: 'Selesai terlambat', color: 'var(--adm-warning)' },
    { key: 'selesai_tanpa_tenggat', label: 'Selesai tanpa tenggat', color: 'var(--chart-teal, #1f7f7f)' },
    { key: 'berjalan', label: 'Berjalan', color: 'var(--acd-link, var(--adm-primary))' },
    { key: 'lewat', label: 'Lewat tenggat', color: 'var(--adm-danger)' },
    { key: 'ditolak', label: 'Ditolak', color: 'var(--adm-text-3)' },
];

function PetugasCard({ rows, ticketUrl }: { rows: StaffRow[]; ticketUrl: TicketUrl }) {
    const [all, setAll] = useState(false);
    const shown = all ? rows : rows.slice(0, PETUGAS_TOP);

    return (
        <Card data-tour="matriks.petugas" className="p-5 md:p-6">
            <CardHeading eyebrow="Kinerja petugas" title="Tiket per petugas" />
            <p className="mt-1 text-[13px] text-[var(--adm-text-2)]">
                Status tiket yang ditangani tiap petugas.{ticketUrl(null) ? ' Klik nama untuk membuka tiketnya.' : ''} Tepat waktu berarti selesai
                sebelum tenggat SLA, sama dengan kartu di atas; tiket tanpa tenggat dihitung terpisah.
            </p>
            <div className="mt-5">
                <StackedBarChart
                    label="Tiket per petugas"
                    series={PETUGAS_SERIES}
                    rows={shown.map((r) => ({ key: r.key, label: r.label, values: r.nilai, href: ticketUrl({ petugas: r.key }) }))}
                />
            </div>
            {shown.length > 0 && (
                <div
                    data-tour="matriks.petugas-tabel"
                    className="-mx-1 mt-5 overflow-x-auto"
                    tabIndex={0}
                    role="region"
                    aria-label="Ringkasan kinerja petugas"
                >
                    <table className="w-full min-w-[460px] text-[13px]">
                        <thead className="text-[11px] font-semibold tracking-[0.06em] text-[var(--adm-text-3)] uppercase">
                            <tr className="border-b border-[var(--adm-border)]">
                                <th scope="col" className="px-1 py-2 text-left font-semibold">
                                    Petugas
                                </th>
                                <th scope="col" className="px-1 py-2 text-right font-semibold">
                                    Tiket
                                </th>
                                <th scope="col" className="px-1 py-2 text-right font-semibold">
                                    Selesai tepat SLA
                                </th>
                                <th scope="col" className="px-1 py-2 text-right font-semibold">
                                    Rata-rata respons
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((r) => (
                                <tr key={r.key} className="border-b border-[var(--adm-border)] last:border-b-0">
                                    <td className="max-w-[200px] truncate px-1 py-2 text-[var(--adm-text)]">{r.label}</td>
                                    <td className="px-1 py-2 text-right font-semibold text-[var(--adm-text)] tabular-nums">{nf(r.total)}</td>
                                    <td className="px-1 py-2 text-right text-[var(--adm-text-2)] tabular-nums">
                                        {r.sla_pct === null ? '—' : `${r.sla_pct.toLocaleString('id-ID')}%`}
                                    </td>
                                    <td className="px-1 py-2 text-right text-[var(--adm-text-2)] tabular-nums">
                                        {r.respons_jam === null ? '—' : `${r.respons_jam.toLocaleString('id-ID')} jam`}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {rows.length > PETUGAS_TOP && (
                <button
                    type="button"
                    onClick={() => setAll((v) => !v)}
                    className="mt-4 text-[13px] font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline print:hidden"
                >
                    {all ? `Tampilkan ${PETUGAS_TOP} teratas` : `Tampilkan semua ${rows.length} petugas`}
                </button>
            )}
        </Card>
    );
}

/** Peta sebaran pengaduan per provinsi; klik provinsi menyaring seluruh dashboard. */
function ProvinceMapCard({
    rows,
    periode,
    selected,
    onSelect,
    onReset,
}: {
    rows: ProvinceRow[];
    periode: string;
    selected: string | null;
    onSelect?: (provinsi: string) => void;
    onReset: () => void;
}) {
    const mapped = rows.filter((r) => r.provinsi !== 'Tanpa provinsi');

    return (
        <Card data-tour="matriks.peta" className="p-5 md:p-6">
            <CardHeading eyebrow="Peta wilayah" title="Sebaran per provinsi">
                <p className="text-xs text-[var(--adm-text-2)]">{periode}</p>
            </CardHeading>
            <p className="mt-1 text-sm text-[var(--adm-text-2)]">
                {onSelect ? 'Klik provinsi untuk menyaring halaman.' : 'Sebaran pengaduan per provinsi asal.'}
            </p>
            <div className="mt-4 mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                <MapPin className="h-4 w-4 text-[var(--adm-accent)]" aria-hidden="true" />
                {selected ?? 'Seluruh Wilayah (Nasional)'}
                {selected && onSelect && (
                    <button
                        type="button"
                        onClick={onReset}
                        className="ml-1 inline-flex items-center gap-1 rounded-full border border-[var(--adm-border-strong)] px-2.5 py-0.5 text-xs font-medium hover:bg-[var(--adm-surface-2)]"
                    >
                        <X className="h-3 w-3" aria-hidden="true" /> Nasional
                    </button>
                )}
            </div>
            <ProvinceMap
                data={mapped}
                selected={selected}
                onSelect={onSelect}
                hint={onSelect ? (selected ? 'Klik lagi untuk kembali ke nasional' : 'Klik untuk menyaring wilayah ini') : undefined}
                tooltip={(_, row) =>
                    row ? (
                        <>
                            <TooltipRow label="Total pengaduan" value={nf(row.total)} />
                            <TooltipRow
                                label="Sedang berjalan"
                                value={nf(row.counts.baru + row.counts.verifikasi + row.counts.diproses + row.counts.ditunda)}
                            />
                            <TooltipRow label="Selesai" value={nf(row.counts.selesai)} tone="text-[#5fd0b5]" />
                            <TooltipRow label="Lewat tenggat SLA" value={nf(row.ews)} tone={row.ews > 0 ? 'text-[#f6c453]' : undefined} />
                            <TooltipRow label="Selesai tepat SLA" value={row.sla_pct === null ? '—' : `${dec(row.sla_pct)}%`} />
                            <div className="mt-2 border-t border-white/15 pt-2">
                                <p className="text-white/70">Lokasi teratas:</p>
                                <ul className="mt-1 space-y-0.5">
                                    {row.kawasan.length === 0 && <li className="text-white/60">Pelapor belum menulis lokasi.</li>}
                                    {row.kawasan.slice(0, 4).map((k) => (
                                        <li key={k.nama} className="flex justify-between gap-3">
                                            <span className="truncate">• {k.nama}</span>
                                            <span className="tabular-nums">{nf(k.total)}</span>
                                        </li>
                                    ))}
                                    {row.kawasan.length > 4 && <li className="text-white/60">+{row.kawasan.length - 4} lokasi lain</li>}
                                </ul>
                            </div>
                        </>
                    ) : (
                        <p className="text-white/70">Belum ada pengaduan pada periode ini.</p>
                    )
                }
            />
        </Card>
    );
}

function OverdueCard({
    data,
    luarPeriode,
    listUrl,
    semuaUrl,
    canTiket,
}: {
    data: Rekap['perlu_tindakan'];
    luarPeriode: number;
    listUrl: string | null;
    semuaUrl: string;
    canTiket: boolean;
}) {
    if (data.total === 0) {
        return luarPeriode > 0 ? (
            <p
                data-tour="matriks.lewat-luar-periode"
                className="flex items-center gap-2 rounded-xl border border-[var(--acd-danger-border,#f4c7c2)] bg-[var(--adm-danger-soft)] px-5 py-3 text-sm text-[var(--adm-danger)]"
            >
                <Siren className="h-4 w-4 shrink-0" aria-hidden="true" />
                Tidak ada tiket lewat tenggat pada periode ini, tetapi {nf(luarPeriode)} tiket dari periode lain masih melewati tenggat.
                <Link href={semuaUrl} className="ml-auto font-semibold underline">
                    Lihat semua waktu
                </Link>
            </p>
        ) : null;
    }

    return (
        <Card data-tour="matriks.perlu-tindakan" className="overflow-hidden border-[var(--acd-danger-border,#f4c7c2)]">
            <div className="flex flex-wrap items-center gap-3 bg-[var(--adm-danger-soft)] px-5 py-4 md:px-6">
                <Siren className="h-5 w-5 shrink-0 text-[var(--adm-danger)]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-[var(--adm-danger)]">Perlu tindakan: {nf(data.total)} tiket melewati tenggat SLA</h2>
                    <p className="text-xs text-[var(--adm-text-2)]">
                        Peringatan EWS juga dikirim ke petugas & koordinator. Urut dari keterlambatan terlama
                        {data.total > data.items.length ? ` · menampilkan ${data.items.length} teratas` : ''}
                        {luarPeriode > 0 ? ` · +${nf(luarPeriode)} dari periode lain` : ''}.
                    </p>
                </div>
                {listUrl && (
                    <Link
                        href={listUrl}
                        data-tour="matriks.buka-tiket"
                        className="flex items-center gap-1.5 text-sm font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline print:hidden"
                    >
                        Buka di Manajemen Tiket <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                )}
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                    <thead className="bg-[var(--adm-surface-2)] text-[11px] font-semibold tracking-[0.06em] text-[var(--adm-text-3)] uppercase">
                        <tr>
                            <th className="px-6 py-3 text-left font-semibold">Tiket</th>
                            <th className="px-3 py-3 text-left font-semibold">Kategori · Wilayah</th>
                            <th className="px-3 py-3 text-left font-semibold">Dampak</th>
                            <th className="px-3 py-3 text-left font-semibold">Tahap</th>
                            <th className="px-3 py-3 text-left font-semibold">Petugas</th>
                            <th className="px-6 py-3 text-left font-semibold">Lewat tenggat</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--adm-border)]">
                        {data.items.map((t, i) => (
                            <tr key={t.nomor} data-tour={i === 0 ? 'matriks.perlu-tindakan-pertama' : undefined}>
                                <td className="px-6 py-3">
                                    {canTiket ? (
                                        <Link
                                            href={`/admin/tiket/${t.nomor}`}
                                            className="font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline"
                                        >
                                            #{t.nomor}
                                        </Link>
                                    ) : (
                                        <span className="font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--adm-text)]">
                                            #{t.nomor}
                                        </span>
                                    )}
                                    <div className="mt-0.5 max-w-[300px] truncate text-[13px] text-[var(--adm-text-2)]">{t.judul}</div>
                                </td>
                                <td className="px-3 py-3 text-[13px] text-[var(--adm-text-2)]">
                                    {t.kategori ?? '—'} · {t.kawasan ?? '—'}
                                </td>
                                <td className="px-3 py-3">
                                    <ImpactBadge value={t.impact} label={t.impact_label} />
                                </td>
                                <td className="px-3 py-3">
                                    <StatusBadge value={t.status} label={t.status_label} />
                                </td>
                                <td className="px-3 py-3 text-[13px]">
                                    {t.petugas ? (
                                        <span className="flex items-center gap-1.5">
                                            <UserRound className="h-4 w-4 text-[var(--adm-text-3)]" aria-hidden="true" /> {t.petugas}
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1.5 text-[var(--adm-warning)]">
                                            <UserX className="h-4 w-4" aria-hidden="true" /> Belum ditugaskan
                                        </span>
                                    )}
                                </td>
                                <td className="px-6 py-3">
                                    <span className="flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--adm-danger)]">
                                        <Clock className="h-4 w-4" aria-hidden="true" /> {durasi(t.lewat_menit)}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}

function EmptyPanel({ rekap }: { rekap: Rekap }) {
    const { dijawab_tara: tara, rujukan } = rekap.alur.tanpa_tiket;
    const target = rekap.dampak;
    const days = (v: string) => target.find((d) => d.value === v)?.selesai_hari ?? '—';

    const can = useFeature();
    const entries: { icon: LucideIcon; title: string; text: string; cta: string; href: string; external?: boolean; fitur?: FeatureKey }[] = [
        {
            icon: Globe,
            title: 'Formulir web publik',
            text: 'Warga mengisi formulir pengaduan di portal; tiket langsung terbit dengan nomor TKT-… untuk dilacak.',
            cta: 'Buka formulir',
            href: '/pengaduan/baru',
            external: true,
        },
        {
            icon: FilePenLine,
            title: 'Input manual petugas',
            text: 'Petugas mencatat aduan dari tatap muka, call center, surat, media sosial, atau live chat.',
            cta: 'Input aduan',
            href: '/admin/input-manual',
            fitur: 'input_manual',
        },
        {
            icon: MessageCircle,
            title: 'Chat TARA → petugas',
            text: 'Aduan di chat diringkas TARA, diteruskan ke petugas, lalu dijadikan tiket dari Pesan Masuk.',
            cta: 'Buka Pesan Masuk',
            href: '/admin/chat',
            fitur: 'pesan_masuk',
        },
    ];

    return (
        <Card data-tour="matriks.kosong" className="p-5 md:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]">
                    <Inbox className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                    <h2 className="text-lg font-bold text-[var(--adm-text)]">Belum ada tiket pada periode ini</h2>
                    <p className="mt-1 text-sm text-[var(--adm-text-2)]">
                        {tara > 0 || rujukan > 0
                            ? `Belum ada aduan yang dijadikan tiket. TARA sudah melayani ${nf(tara)} percakapan dan ${nf(rujukan)} rujukan ke portal instansi. Angka itu ada di Pesan Masuk dan Rujukan.`
                            : 'Belum ada tiket, percakapan TARA, atau rujukan pada periode ini.'}
                    </p>
                </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                {entries.map((e) => {
                    const Icon = e.icon;
                    const cta = (
                        <>
                            {e.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                    );
                    const ctaClass =
                        'mt-auto flex items-center gap-1.5 pt-4 text-sm font-semibold text-[var(--acd-link,var(--adm-primary))] hover:underline';
                    return (
                        <div key={e.title} className="flex flex-col rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-5">
                            <p className="flex items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                                <Icon className="h-4 w-4" aria-hidden="true" /> {e.title}
                            </p>
                            <p className="mt-2 text-[13px] text-[var(--adm-text-2)]">{e.text}</p>
                            {e.external ? (
                                <a href={e.href} target="_blank" rel="noopener" className={ctaClass}>
                                    {cta}
                                </a>
                            ) : !e.fitur || can(e.fitur) ? (
                                <Link href={e.href} className={ctaClass}>
                                    {cta}
                                </Link>
                            ) : null}
                        </div>
                    );
                })}
            </div>

            <p className="mt-5 flex items-start gap-2 rounded-lg bg-[var(--adm-accent-soft)] px-4 py-3 text-[13px] text-[var(--adm-text-2)]">
                <Workflow className="mt-0.5 h-4 w-4 shrink-0 text-[var(--adm-accent)]" aria-hidden="true" />
                Setiap tiket melewati: Menunggu → Diverifikasi → Diproses → Selesai / Ditolak. Tenggat SLA dihitung dari tingkat dampak (Kritis{' '}
                {days('kritis')} · Tinggi {days('tinggi')} · Sedang/Rendah {days('sedang')} hari kerja).
            </p>
        </Card>
    );
}
