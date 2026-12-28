import type { SharedData } from '@/types';
import { Link, router, usePage } from '@inertiajs/react';
import { Siren } from 'lucide-react';
import { useEffect } from 'react';

const POLL_MS = 15000;

function sejak(value: string | null): string {
    if (!value) return '';
    const menit = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
    return menit < 1 ? 'baru saja' : menit < 60 ? `${menit} menit lalu` : `${Math.floor(menit / 60)} jam lalu`;
}

/**
 * Banner ALERT KRISIS di panel petugas layanan: percakapan yang menyebut
 * bencana alam, kejahatan, atau ancaman nyawa dan belum ditangani petugas.
 * Bunyi dan pemberitahuan browser datang dari lonceng (event `krisis`).
 */
export function AlertKrisis() {
    const { krisis = [], auth } = usePage<SharedData>().props;
    const pantau = Boolean(auth?.user?.is_admin) && auth?.user?.cakupan_tiket !== 'unit';

    useEffect(() => {
        if (!pantau) return;
        const t = window.setInterval(() => {
            if (document.visibilityState === 'visible') router.reload({ only: ['krisis'] });
        }, POLL_MS);
        return () => window.clearInterval(t);
    }, [pantau]);

    if (krisis.length === 0) return null;

    return (
        <div role="alert" className="mb-5 overflow-hidden rounded-xl border-2 border-[#d92d20] bg-[#fef3f2] text-[#7a271a]">
            <div className="flex items-center gap-2.5 bg-[#d92d20] px-4 py-2 text-sm font-extrabold tracking-wide text-white uppercase">
                <Siren className="h-5 w-5 motion-safe:animate-pulse" aria-hidden="true" />
                Alert krisis: {krisis.length} percakapan perlu ditangani segera
            </div>
            <ul className="divide-y divide-[#fecdca]">
                {krisis.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm">
                        <span className="rounded bg-[#d92d20] px-1.5 py-0.5 text-[11px] font-bold text-white uppercase">{k.jenis}</span>
                        <span className="min-w-0 flex-1 font-semibold">
                            {k.nama} <span className="font-normal text-[#912018]">· {sejak(k.sejak)}</span>
                        </span>
                        <Link href={k.url} className="rounded-lg bg-[#b42318] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#912018]">
                            Tangani sekarang
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
