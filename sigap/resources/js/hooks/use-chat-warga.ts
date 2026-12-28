import { echo, echoIsConfigured } from '@laravel/echo-react';
import { useEffect, useState } from 'react';

export interface ChatWargaRingkas {
    ada_percakapan: boolean;
    belum_dibaca: number;
    terakhir: { id: number; dari: string; cuplikan: string } | null;
    /** Tiket selesai yang belum disurvei. */
    survei_tertunda: { nomor: string; judul: string; url: string }[];
    /** Kanal tanda pembaruan langsung percakapan warga (null bila belum ada percakapan). */
    kanal_live?: string | null;
}

const KOSONG: ChatWargaRingkas = { ada_percakapan: false, belum_dibaca: 0, terakhir: null, survei_tertunda: [] };
const INTERVAL_MS = 20000;

/** Satu pemeriksaan bersama untuk semua komponen di halaman (lencana, toast, tombol). */
let nilai: ChatWargaRingkas = KOSONG;
const pendengar = new Set<(v: ChatWargaRingkas) => void>();
let timer: number | null = null;
/** Kanal yang sedang didengar: balasan petugas langsung memicu pemeriksaan. */
let kanal: string | null = null;
let jeda: number | undefined;

function segera(): void {
    // Beberapa tanda beruntun (pesan + percakapan) cukup satu pemeriksaan.
    window.clearTimeout(jeda);
    jeda = window.setTimeout(() => void periksa(), 400);
}

function dengar(nama: string | null | undefined): void {
    if ((nama ?? null) === kanal || !echoIsConfigured()) return;
    try {
        if (kanal) {
            echo().channel(kanal).stopListening('.live.update', segera);
            echo().leaveChannel(kanal);
        }
        kanal = nama ?? null;
        if (kanal) echo().channel(kanal).listen('.live.update', segera);
    } catch {
        kanal = null; /* WebSocket tidak tersedia: pemeriksaan berkala tetap jalan */
    }
}

async function periksa(): Promise<void> {
    if (document.visibilityState !== 'visible') return;
    try {
        const res = await fetch('/chat/belum-dibaca', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        if (!res.ok) return;
        nilai = (await res.json()) as ChatWargaRingkas;
        dengar(nilai.kanal_live);
        pendengar.forEach((fn) => fn(nilai));
    } catch {
        /* jaringan putus: coba lagi di putaran berikutnya */
    }
}

function mulai(): void {
    if (timer !== null) return;
    void periksa();
    timer = window.setInterval(() => void periksa(), INTERVAL_MS);
    document.addEventListener('visibilitychange', periksa);
}

function berhenti(): void {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    dengar(null);
    document.removeEventListener('visibilitychange', periksa);
}

/**
 * Status chat warga di halaman publik (bukan halaman chat): balasan petugas
 * yang belum dibuka, untuk lencana di header, toast, dan tombol kembali ke chat.
 */
export function useChatWarga(enabled = true): ChatWargaRingkas {
    const [v, setV] = useState<ChatWargaRingkas>(nilai);

    useEffect(() => {
        if (!enabled) return;
        pendengar.add(setV);
        mulai();
        return () => {
            pendengar.delete(setV);
            if (pendengar.size === 0) berhenti();
        };
    }, [enabled]);

    return enabled ? v : KOSONG;
}
