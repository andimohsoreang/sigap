import { PlatformIcon } from '@/components/sigap/platform-icon';
import { useLive } from '@/hooks/use-live';
import AdminLayout from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, Image as ImageIcon, Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Row {
    id: number;
    platform: string;
    platform_label: string;
    akun: string;
    tautan: string | null;
    waktu_posting: string;
    judul: string;
    isi: string;
    kategori: string | null;
    wilayah: string | null;
    tindak: 'tiket' | 'rujuk' | 'dijawab';
    tindak_label: string;
    tiket: { nomor: string; status: string | null } | null;
    portal: string | null;
    catatan: string | null;
    tangkapan: string | null;
    petugas: string | null;
}

interface Props {
    reports: { data: Row[]; current_page: number; last_page: number; total: number; prev_page_url: string | null; next_page_url: string | null };
    filters: { platform: string | null; tindak: string | null; bulan: string | null; q: string };
    platforms: { value: string; label: string }[];
    actions: { value: string; label: string }[];
    stats: { total: number; per_platform: Record<string, number>; per_tindak: Record<string, number> };
    bisa_kelola: boolean;
}

const TINDAK_STYLE: Record<Row['tindak'], string> = {
    tiket: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
    rujuk: 'bg-amber-50 text-amber-800',
    dijawab: 'bg-emerald-50 text-emerald-800',
};

function waktu(iso: string): string {
    return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function Medsos({ reports, filters, platforms, actions, stats, bisa_kelola }: Props) {
    useLive({ topics: ['medsos', 'tiket'], only: ['reports', 'stats'] });
    const [q, setQ] = useState(filters.q);

    const go = (next: Partial<Props['filters']>) => {
        const merged = { ...filters, ...next };
        const params: Record<string, string> = {};
        Object.entries(merged).forEach(([k, v]) => {
            if (v) params[k] = String(v);
        });
        router.get('/admin/medsos', params, { preserveScroll: true, preserveState: true });
    };

    const cari = (e: FormEvent) => {
        e.preventDefault();
        go({ q });
    };

    const unduh = (() => {
        const p = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v) p.set(k, String(v));
        });
        const s = p.toString();
        return '/admin/medsos/unduh' + (s ? `?${s}` : '');
    })();

    return (
        <AdminLayout
            title="Pengaduan Media Sosial"
            subtitle="Aduan yang masuk lewat akun media sosial Kementerian. Catat setiap postingan beserta tindak lanjutnya, lalu unduh rekapnya."
        >
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
                <a
                    href={unduh}
                    data-tour="medsos.unduh"
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] px-3 text-sm font-medium text-[var(--adm-text)] hover:bg-[var(--adm-surface-2)]"
                >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Unduh rekap (CSV)
                </a>
                {bisa_kelola && (
                    <Link
                        href="/admin/medsos/baru"
                        data-tour="medsos.catat"
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--adm-primary)] px-3 text-sm font-semibold text-white hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Catat aduan medsos
                    </Link>
                )}
            </div>

            <div data-tour="medsos.rekap" className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <section className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-4">
                    <h2 className="text-sm font-semibold text-[var(--adm-text)]">Per platform</h2>
                    <p className="text-xs text-[var(--adm-text-2)]">Tekan salah satu untuk menyaring daftar.</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <button
                            type="button"
                            onClick={() => go({ platform: null })}
                            aria-pressed={!filters.platform}
                            className={cn(
                                'rounded-lg border px-3 py-2 text-left',
                                !filters.platform ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]' : 'border-[var(--adm-border)]',
                            )}
                        >
                            <span className="block text-xs text-[var(--adm-text-2)]">Semua</span>
                            <span className="text-lg font-semibold text-[var(--adm-text)] tabular-nums">{stats.total}</span>
                        </button>
                        {platforms.map((p) => (
                            <button
                                key={p.value}
                                type="button"
                                onClick={() => go({ platform: filters.platform === p.value ? null : p.value })}
                                aria-pressed={filters.platform === p.value}
                                className={cn(
                                    'rounded-lg border px-3 py-2 text-left',
                                    filters.platform === p.value
                                        ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                        : 'border-[var(--adm-border)]',
                                )}
                            >
                                <span className="flex items-center gap-1.5 text-xs text-[var(--adm-text-2)]">
                                    <PlatformIcon platform={p.value} className="h-3.5 w-3.5" />
                                    {p.label}
                                </span>
                                <span className="text-lg font-semibold text-[var(--adm-text)] tabular-nums">{stats.per_platform[p.value] ?? 0}</span>
                            </button>
                        ))}
                    </div>
                </section>
                <section className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-4">
                    <h2 className="text-sm font-semibold text-[var(--adm-text)]">Tindak lanjut</h2>
                    <p className="text-xs text-[var(--adm-text-2)]">Apa yang dilakukan petugas untuk tiap aduan.</p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        {actions.map((a) => (
                            <button
                                key={a.value}
                                type="button"
                                onClick={() => go({ tindak: filters.tindak === a.value ? null : a.value })}
                                aria-pressed={filters.tindak === a.value}
                                className={cn(
                                    'rounded-lg border px-3 py-2 text-left',
                                    filters.tindak === a.value
                                        ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                        : 'border-[var(--adm-border)]',
                                )}
                            >
                                <span className="block text-xs text-[var(--adm-text-2)]">{a.label}</span>
                                <span className="text-lg font-semibold text-[var(--adm-text)] tabular-nums">{stats.per_tindak[a.value] ?? 0}</span>
                            </button>
                        ))}
                    </div>
                </section>
            </div>

            <section className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
                <div data-tour="medsos.saring" className="flex flex-wrap items-center gap-2 border-b border-[var(--adm-border)] p-4">
                    <form onSubmit={cari} className="relative min-w-[220px] flex-1">
                        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--adm-text-2)]" aria-hidden="true" />
                        <label htmlFor="cari-medsos" className="sr-only">
                            Cari akun, judul, atau isi
                        </label>
                        <input
                            id="cari-medsos"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Cari akun, judul, atau isi…"
                            className="h-9 w-full rounded-lg border border-[var(--adm-border)] pr-3 pl-9 text-sm"
                        />
                    </form>
                    <label className="flex items-center gap-2 text-sm text-[var(--adm-text-2)]">
                        Bulan
                        <input
                            type="month"
                            value={filters.bulan ?? ''}
                            onChange={(e) => go({ bulan: e.target.value || null })}
                            className="h-9 rounded-lg border border-[var(--adm-border)] px-2 text-sm text-[var(--adm-text)]"
                        />
                    </label>
                </div>

                {reports.data.length === 0 ? (
                    <div className="px-6 py-14 text-center">
                        <p className="text-sm font-semibold text-[var(--adm-text)]">Belum ada aduan media sosial di sini.</p>
                        <p className="mt-1 text-sm text-[var(--adm-text-2)]">
                            {bisa_kelola
                                ? 'Tekan Catat aduan medsos untuk mencatat postingan pertama.'
                                : 'Aduan yang dicatat petugas akan tampil di sini.'}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table data-tour="medsos.daftar" className="w-full text-sm">
                            <thead className="bg-[var(--adm-surface-2)] text-left text-xs text-[var(--adm-text-2)]">
                                <tr>
                                    <th className="px-4 py-2.5 font-medium">Postingan</th>
                                    <th className="px-4 py-2.5 font-medium">Aduan</th>
                                    <th className="px-4 py-2.5 font-medium">Tindak lanjut</th>
                                    <th className="px-4 py-2.5 font-medium">Bukti</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--adm-border)]">
                                {reports.data.map((r) => (
                                    <tr key={r.id} className="align-top">
                                        <td className="w-[220px] px-4 py-3">
                                            <p className="flex items-center gap-1.5 font-semibold text-[var(--adm-text)]">
                                                <PlatformIcon platform={r.platform} className="h-4 w-4 shrink-0" />
                                                <span className="truncate">{r.akun}</span>
                                            </p>
                                            <p className="mt-0.5 text-xs text-[var(--adm-text-2)]">
                                                {r.platform_label} · {waktu(r.waktu_posting)}
                                            </p>
                                            {r.petugas && <p className="mt-0.5 text-xs text-[var(--adm-text-2)]">Dicatat {r.petugas}</p>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium text-[var(--adm-text)]">{r.judul}</p>
                                            <p className="mt-0.5 line-clamp-2 text-xs text-[var(--adm-text-2)]">{r.isi}</p>
                                            <p className="mt-1 text-xs text-[var(--adm-text-2)]">
                                                {[r.kategori, r.wilayah].filter(Boolean).join(' · ')}
                                            </p>
                                        </td>
                                        <td className="w-[230px] px-4 py-3">
                                            <span
                                                className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold', TINDAK_STYLE[r.tindak])}
                                            >
                                                {r.tindak_label}
                                            </span>
                                            {r.tiket && (
                                                <Link
                                                    href={`/admin/tiket/${r.tiket.nomor}`}
                                                    className="mt-1 block font-mono text-xs font-semibold text-[var(--adm-primary)] hover:underline"
                                                >
                                                    {r.tiket.nomor}
                                                    {r.tiket.status ? ` · ${r.tiket.status}` : ''}
                                                </Link>
                                            )}
                                            {r.portal && <p className="mt-1 text-xs text-[var(--adm-text)]">{r.portal}</p>}
                                            {r.catatan && <p className="mt-1 line-clamp-2 text-xs text-[var(--adm-text-2)]">{r.catatan}</p>}
                                        </td>
                                        <td className="w-[120px] px-4 py-3">
                                            <div className="flex flex-col gap-1 text-xs">
                                                {r.tautan && (
                                                    <a
                                                        href={r.tautan}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[var(--adm-primary)] hover:underline"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                                        Postingan
                                                    </a>
                                                )}
                                                {r.tangkapan && (
                                                    <a
                                                        href={r.tangkapan}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[var(--adm-primary)] hover:underline"
                                                    >
                                                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                                        Tangkapan layar
                                                    </a>
                                                )}
                                                {!r.tautan && !r.tangkapan && <span className="text-[var(--adm-text-2)]">—</span>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {reports.last_page > 1 && (
                    <nav aria-label="Halaman" className="flex items-center justify-between border-t border-[var(--adm-border)] px-4 py-3 text-sm">
                        <span className="text-[var(--adm-text-2)]">
                            Halaman {reports.current_page} dari {reports.last_page} · {reports.total} aduan
                        </span>
                        <span className="flex gap-2">
                            {reports.prev_page_url && (
                                <Link
                                    href={reports.prev_page_url}
                                    preserveScroll
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--adm-border)] px-2.5 py-1.5"
                                >
                                    <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Sebelumnya
                                </Link>
                            )}
                            {reports.next_page_url && (
                                <Link
                                    href={reports.next_page_url}
                                    preserveScroll
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--adm-border)] px-2.5 py-1.5"
                                >
                                    Berikutnya <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            )}
                        </span>
                    </nav>
                )}
            </section>
        </AdminLayout>
    );
}
