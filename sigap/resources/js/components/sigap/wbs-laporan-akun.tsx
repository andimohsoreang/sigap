import { router } from '@inertiajs/react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils';

export interface WbsLaporanAkun {
    nomor: string;
    judul: string;
    status: string;
    tanggal: string | null;
}

function tanggal(value: string | null): string {
    if (!value) return '';
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}

/**
 * Daftar laporan WBS milik akun warga. "Buka" membuka halaman Pantau tanpa
 * kode akses (hanya untuk laporan milik akun ini, diperiksa di server).
 */
export function WbsLaporanAkunList({ laporan, className }: { laporan: WbsLaporanAkun[]; className?: string }) {
    const [membuka, setMembuka] = useState<string | null>(null);

    if (laporan.length === 0) return null;

    return (
        <ul className={cn('divide-y divide-[var(--tcd-border,#e6ebf0)]', className)}>
            {laporan.map((r) => (
                <li key={r.nomor} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
                    <div className="min-w-0 flex-1 basis-56">
                        <p className="font-mono text-[13px] font-semibold tracking-wide text-[var(--tcd-link,var(--t-navy))]">{r.nomor}</p>
                        <p className="truncate text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">{r.judul}</p>
                        <p className="text-[13px] text-[var(--tcd-text-2,#4a5868)]">
                            {r.status}
                            {r.tanggal ? ` · ${tanggal(r.tanggal)}` : ''}
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={membuka !== null}
                        onClick={() => {
                            setMembuka(r.nomor);
                            router.post('/wbs/pantau/akun', { nomor: r.nomor }, { onFinish: () => setMembuka(null) });
                        }}
                        className="inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-[var(--tcd-link,var(--t-navy))] px-4 text-sm font-semibold text-[var(--tcd-link,var(--t-navy))] hover:bg-[var(--tcd-primary,var(--t-navy))] hover:text-white disabled:opacity-60"
                    >
                        {membuka === r.nomor ? 'Membuka…' : 'Buka laporan'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                </li>
            ))}
        </ul>
    );
}

/** Kartu Portal Saya: laporan WBS akun ini. */
export function WbsLaporanAkunCard({ laporan, className }: { laporan: WbsLaporanAkun[]; className?: string }) {
    if (laporan.length === 0) return null;

    return (
        <section
            aria-labelledby="laporan-wbs-saya"
            data-tour="portal.wbs"
            className={cn('rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 sm:p-7', className)}
        >
            <h2 id="laporan-wbs-saya" className="font-heading flex items-center gap-2.5 text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">
                <ShieldCheck className="h-5 w-5 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" /> Laporan WBS Saya
            </h2>
            <p className="mt-1 text-sm text-[var(--tcd-text-2,#4a5868)]">
                Hanya Anda yang melihat daftar ini. Buka laporan untuk melihat tahapan dan mengirim tambahan informasi.
            </p>
            <WbsLaporanAkunList laporan={laporan} className="mt-3" />
        </section>
    );
}
