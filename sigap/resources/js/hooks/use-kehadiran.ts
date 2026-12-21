import { useEffect, useRef, useState } from 'react';

/** Token XSRF dari cookie Laravel (tanpa memuat komponen chat publik). */
function xsrf(): string {
    const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[2]) : '';
}

export interface Viewer {
    id: number;
    nama: string;
}

function beat(body: { percakapan?: number | null; tinggalkan?: number | null }): Promise<Viewer[]> {
    return fetch('/admin/kehadiran', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': xsrf() },
        body: JSON.stringify(body),
    })
        .then((r) => (r.ok ? r.json() : { lain: [] }))
        .then((d: { lain?: Viewer[] }) => d.lain ?? [])
        .catch(() => []);
}

/**
 * Detak petugas di panel. Tanpa percakapan: hanya menandai "ada di panel"
 * (dasar pembagian otomatis). Dengan percakapan: juga mengembalikan rekan lain
 * yang sedang membuka percakapan yang sama. Berhenti saat tab disembunyikan.
 */
export function useKehadiran({
    enabled,
    conversationId = null,
    intervalMs,
}: {
    enabled: boolean;
    conversationId?: number | null;
    intervalMs: number;
}) {
    const [others, setOthers] = useState<Viewer[]>([]);
    const previous = useRef<number | null>(null);

    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        const leaving = previous.current !== null && previous.current !== conversationId ? previous.current : null;
        previous.current = conversationId;
        setOthers([]);

        const tick = (leave: number | null = null) => {
            if (document.visibilityState === 'hidden') return;
            beat({ percakapan: conversationId, tinggalkan: leave }).then((lain) => alive && setOthers(lain));
        };
        tick(leaving);
        const t = window.setInterval(() => tick(), intervalMs);
        const onVisible = () => document.visibilityState === 'visible' && tick();
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            alive = false;
            window.clearInterval(t);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [enabled, conversationId, intervalMs]);

    return others;
}
