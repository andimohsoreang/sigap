import { Clock, Layers, PieChart, Tags } from 'lucide-react';
import type { ReactNode } from 'react';

/** Ringkasan publik dari `MatrixService::publicSummary()`. */
export interface PetaMatriks {
    total: number;
    pelapor: number;
    ews: number;
    status: { key: string; label: string; total: number }[];
    kanal: { key: string; label: string; total: number; pelapor: number }[];
    kategori: { key: string; label: string; total: number }[];
    kategori_jumlah: number;
    penyelesaian: Record<'semua' | 'tepat_waktu' | 'lewat_tenggat', { jam: number | null; jumlah: number }>;
}

const nf = (n: number) => n.toLocaleString('id-ID');

const STATUS_WARNA: Record<string, string> = {
    baru: '#c29642',
    verifikasi: '#0093b6',
    diproses: '#003d68',
    selesai: '#0d7a5f',
    ditolak: '#b4456c',
};

function Kartu({ ikon, judul, keterangan, children }: { ikon: ReactNode; judul: string; keterangan?: string; children: ReactNode }) {
    return (
        <section className="flex min-w-0 flex-col rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-5 sm:p-6">
            <h3 className="font-heading flex items-center gap-2 text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">
                <span className="text-[var(--tcd-bronze,#8b682b)]" aria-hidden="true">
                    {ikon}
                </span>
                {judul}
            </h3>
            {keterangan && <p className="mt-1 text-sm text-[var(--tcd-text-2,#5b6b7a)]">{keterangan}</p>}
            <div className="mt-4 flex-1">{children}</div>
        </section>
    );
}

function Kosong() {
    return <p className="py-6 text-center text-sm text-[var(--tcd-text-2,#5b6b7a)]">Belum ada data.</p>;
}

function StatusDonat({ rows, total }: { rows: PetaMatriks['status']; total: number }) {
    const R = 52;
    const C = 2 * Math.PI * R;
    let offset = 0;

    return (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
            <svg viewBox="0 0 140 140" className="h-[150px] w-[150px] shrink-0" role="img" aria-label={`Status laporan, total ${nf(total)}`}>
                <circle cx="70" cy="70" r={R} fill="none" stroke="var(--tcd-muted-2,#e6ebf0)" strokeWidth="18" />
                {total > 0 &&
                    rows.map((s) => {
                        const len = (s.total / total) * C;
                        const el = (
                            <circle
                                key={s.key}
                                cx="70"
                                cy="70"
                                r={R}
                                fill="none"
                                stroke={STATUS_WARNA[s.key] ?? '#6d7681'}
                                strokeWidth="18"
                                strokeDasharray={`${len} ${C - len}`}
                                strokeDashoffset={-offset}
                                transform="rotate(-90 70 70)"
                            />
                        );
                        offset += len;
                        return el;
                    })}
                <text x="70" y="68" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--tcd-heading,#022b4a)">
                    {nf(total)}
                </text>
                <text x="70" y="86" textAnchor="middle" fontSize="10" fill="var(--tcd-text-2,#5b6b7a)">
                    laporan
                </text>
            </svg>
            <ul className="w-full min-w-0 space-y-2 text-sm">
                {rows.map((s) => (
                    <li key={s.key} className="flex items-center gap-2">
                        <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: STATUS_WARNA[s.key] ?? '#6d7681' }}
                            aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 text-[var(--tcd-text,#1f2d3a)]">{s.label}</span>
                        <span className="font-semibold text-[var(--tcd-heading,var(--t-deep))] tabular-nums">{nf(s.total)}</span>
                        <span className="w-11 text-right text-xs text-[var(--tcd-text-2,#5b6b7a)] tabular-nums">
                            {total > 0 ? `${((s.total / total) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : '—'}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Batang({ nilai, max }: { nilai: number; max: number }) {
    return (
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--tcd-muted-2,#e6ebf0)]" aria-hidden="true">
            <span className="block h-full rounded-full bg-[var(--t-navy,#003d68)]" style={{ width: `${(nilai / Math.max(1, max)) * 100}%` }} />
        </span>
    );
}

function Durasi({ judul, data, utama }: { judul: string; data: { jam: number | null; jumlah: number }; utama?: boolean }) {
    const hari = data.jam === null ? null : data.jam / 24;
    return (
        <div
            className={
                utama
                    ? 'rounded-[18px] bg-[var(--t-deep,#022b4a)] p-4 text-white sm:p-5'
                    : 'rounded-[18px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-cream,#f7f3ee)] p-4 sm:p-5'
            }
        >
            <p className={utama ? 'text-sm font-semibold text-white/80' : 'text-sm font-semibold text-[var(--tcd-text-2,#5b6b7a)]'}>{judul}</p>
            <p className="font-heading mt-2 text-3xl font-bold tabular-nums">
                {hari === null ? '—' : hari.toLocaleString('id-ID', { maximumFractionDigits: 1 })}
                <span className="ml-1 text-base font-semibold">hari</span>
            </p>
            <p className={utama ? 'mt-1 text-sm text-white/80' : 'mt-1 text-sm text-[var(--tcd-text-2,#5b6b7a)]'}>
                {data.jam === null ? 'Belum ada laporan selesai' : `${nf(Math.round(data.jam))} jam · dari ${nf(data.jumlah)} laporan`}
            </p>
        </div>
    );
}

/** Data matriks publik di halaman Peta Wilayah, mengikuti provinsi yang dipilih. */
export default function PetaMatriksSection({ data, wilayah }: { data: PetaMatriks; wilayah: string }) {
    const maxKanal = Math.max(0, ...data.kanal.map((k) => k.total));
    const maxKategori = Math.max(0, ...data.kategori.map((k) => k.total));

    return (
        <section data-tour="peta.matriks" aria-labelledby="judul-matriks" className="flex flex-col gap-4">
            <div>
                <h2 id="judul-matriks" className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">
                    Data Laporan · {wilayah}
                </h2>
                <p className="mt-1 text-[var(--tcd-text-2,#5b6b7a)]">
                    {nf(data.total)} laporan dari {nf(data.pelapor)} pelapor. Angka dihitung dari seluruh tiket pengaduan masyarakat, tanpa data
                    pribadi.
                </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Kartu ikon={<PieChart className="h-5 w-5" />} judul="Persentase Status Laporan">
                    {data.total > 0 ? <StatusDonat rows={data.status} total={data.total} /> : <Kosong />}
                    {data.ews > 0 && (
                        <p className="mt-4 rounded-xl bg-[var(--tcd-cream,#f7f3ee)] px-3 py-2 text-sm text-[var(--tcd-text,#1f2d3a)]">
                            <strong className="tabular-nums">{nf(data.ews)}</strong> laporan sedang berjalan sudah melewati batas waktu penyelesaian.
                        </p>
                    )}
                </Kartu>

                <Kartu ikon={<Layers className="h-5 w-5" />} judul="Laporan dan Pelapor per Kanal">
                    {data.kanal.length > 0 ? (
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-xs text-[var(--tcd-text-2,#5b6b7a)]">
                                    <th className="pb-2 font-semibold">Kanal</th>
                                    <th className="pb-2 text-right font-semibold">Laporan</th>
                                    <th className="pb-2 text-right font-semibold">Pelapor</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.kanal.map((k) => (
                                    <tr key={k.key} className="border-t border-[var(--tcd-border,#e6ebf0)] align-top">
                                        <td className="py-2 pr-2 text-[var(--tcd-text,#1f2d3a)]">
                                            {k.label}
                                            <Batang nilai={k.total} max={maxKanal} />
                                        </td>
                                        <td className="py-2 text-right font-semibold tabular-nums">{nf(k.total)}</td>
                                        <td className="py-2 pl-3 text-right tabular-nums">{nf(k.pelapor)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <Kosong />
                    )}
                </Kartu>

                <Kartu
                    ikon={<Tags className="h-5 w-5" />}
                    judul="10 Kategori Laporan Terbanyak"
                    keterangan={data.kategori_jumlah > 10 ? `Dari ${nf(data.kategori_jumlah)} kategori.` : undefined}
                >
                    {data.kategori.length > 0 ? (
                        <ol className="space-y-2.5 text-sm">
                            {data.kategori.map((k, i) => (
                                <li key={k.key} className="flex gap-3">
                                    <span className="w-5 shrink-0 text-[var(--tcd-text-2,#5b6b7a)] tabular-nums">{i + 1}.</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex justify-between gap-3">
                                            <span className="text-[var(--tcd-text,#1f2d3a)]">{k.label}</span>
                                            <span className="font-semibold tabular-nums">{nf(k.total)}</span>
                                        </span>
                                        <Batang nilai={k.total} max={maxKategori} />
                                    </span>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <Kosong />
                    )}
                </Kartu>
            </div>

            <Kartu ikon={<Clock className="h-5 w-5" />} judul="Rata-rata Waktu Penyelesaian">
                <div className="grid gap-3 md:grid-cols-3">
                    <Durasi judul="Semua laporan selesai" data={data.penyelesaian.semua} utama />
                    <Durasi judul="Selesai tepat waktu" data={data.penyelesaian.tepat_waktu} />
                    <Durasi judul="Selesai melewati batas waktu (EWS)" data={data.penyelesaian.lewat_tenggat} />
                </div>
                <p className="mt-4 text-sm text-[var(--tcd-text-2,#5b6b7a)] italic">
                    EWS (peringatan dini): tanda untuk laporan yang melewati batas waktu penyelesaian. Batas waktu ditetapkan menurut tingkat dampak
                    dan kategori laporan. Waktu dihitung dari laporan masuk sampai dinyatakan selesai.
                </p>
            </Kartu>
        </section>
    );
}
