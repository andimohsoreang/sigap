/**
 * Suara dan pemberitahuan browser untuk petugas (rapat 16 Des 2026, poin 12).
 *
 * - Suara dibuat dengan Web Audio (tanpa berkas audio, aman untuk CSP).
 * - Pemberitahuan browser muncul langsung di browser (mis. pojok layar Chrome), baik saat
 *   tab Contact Center sedang dilihat maupun tidak, selama izinnya diberikan.
 * - Pilihan disimpan per perangkat (localStorage).
 * - Bila beberapa tab panel terbuka, hanya satu tab yang berbunyi untuk kejadian yang sama.
 */

import { pushAktifDiPerangkat } from '@/lib/web-push';

const KEY_SUARA = 'cc.peringatan.suara';
const KEY_BROWSER = 'cc.peringatan.browser';
const KEY_TERAKHIR = 'cc.peringatan.terakhir';

/** Jeda minimum antarbunyi supaya tidak berisik saat banyak kejadian beruntun. */
const JEDA_MS = 4000;

export type JenisPeringatan = 'chat' | 'tiket' | 'penting';

export interface Peringatan {
    jenis: JenisPeringatan;
    judul: string;
    isi?: string;
    url?: string | null;
    /** Kunci unik kejadian; tab lain yang menerima kunci sama tidak ikut berbunyi. */
    kunci: string;
}

type Navigasi = (url: string) => void;

let ctx: AudioContext | null = null;
let siapSuara = false;
let navigasi: Navigasi | null = null;

function baca(key: string, bawaan: boolean): boolean {
    try {
        const v = window.localStorage.getItem(key);
        return v === null ? bawaan : v === '1';
    } catch {
        return bawaan;
    }
}

function tulis(key: string, nilai: boolean): void {
    try {
        window.localStorage.setItem(key, nilai ? '1' : '0');
    } catch {
        /* penyimpanan diblokir: pilihan hanya berlaku sampai halaman dimuat ulang */
    }
}

export const suaraAktif = (): boolean => baca(KEY_SUARA, true);
export const setSuaraAktif = (v: boolean): void => tulis(KEY_SUARA, v);

export function browserDidukung(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
}

export function izinBrowser(): NotificationPermission | 'tidak-didukung' {
    return browserDidukung() ? Notification.permission : 'tidak-didukung';
}

export const browserAktif = (): boolean => baca(KEY_BROWSER, true) && izinBrowser() === 'granted';
export const setBrowserAktif = (v: boolean): void => tulis(KEY_BROWSER, v);

const KEY_TAWARAN = 'cc.peringatan.tawaran-ditutup';

/** Tawaran mengaktifkan pemberitahuan tampil bila izin belum pernah ditanyakan dan belum ditutup. */
export const perluTawarkanIzin = (): boolean => izinBrowser() === 'default' && !baca(KEY_TAWARAN, false);
export const tutupTawaranIzin = (): void => tulis(KEY_TAWARAN, true);

/** Minta izin pemberitahuan. Wajib dipanggil dari klik pengguna. */
export async function mintaIzinBrowser(): Promise<NotificationPermission | 'tidak-didukung'> {
    if (!browserDidukung()) return 'tidak-didukung';
    const hasil = await Notification.requestPermission();
    if (hasil === 'granted') setBrowserAktif(true);
    return hasil;
}

/**
 * Browser hanya mengizinkan suara setelah ada interaksi pengguna. Pasang sekali
 * di layout admin; klik/ketik pertama di halaman menyiapkan audio.
 */
export function pasangPeringatan(nav: Navigasi): () => void {
    navigasi = nav;
    const siapkan = () => {
        siapSuara = true;
        try {
            ctx ??= new AudioContext();
            void ctx.resume();
        } catch {
            ctx = null;
        }
    };
    window.addEventListener('pointerdown', siapkan, { once: true });
    window.addEventListener('keydown', siapkan, { once: true });

    return () => {
        window.removeEventListener('pointerdown', siapkan);
        window.removeEventListener('keydown', siapkan);
        if (navigasi === nav) navigasi = null;
    };
}

/** Nada per jenis: chat = dua nada naik, tiket = satu nada, penting = tiga nada. */
const NADA: Record<JenisPeringatan, number[]> = {
    chat: [660, 880],
    tiket: [740],
    penting: [880, 660, 880],
};

export function bunyikan(jenis: JenisPeringatan): void {
    if (!siapSuara) return;
    try {
        ctx ??= new AudioContext();
        const c = ctx;
        void c.resume();
        const mulai = c.currentTime + 0.02;
        NADA[jenis].forEach((frek, i) => {
            const osc = c.createOscillator();
            const gain = c.createGain();
            const t = mulai + i * 0.16;
            osc.type = 'sine';
            osc.frequency.value = frek;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
            osc.connect(gain).connect(c.destination);
            osc.start(t);
            osc.stop(t + 0.3);
        });
    } catch {
        /* perangkat tanpa audio: abaikan */
    }
}

/** Hanya satu tab yang memproses kejadian yang sama; kejadian beruntun dijeda. */
function klaim(kunci: string): { boleh: boolean; bunyi: boolean } {
    try {
        const raw = window.localStorage.getItem(KEY_TERAKHIR);
        const lalu = raw ? (JSON.parse(raw) as { kunci: string; waktu: number }) : null;
        const kini = Date.now();
        if (lalu && lalu.kunci === kunci && kini - lalu.waktu < 10000) return { boleh: false, bunyi: false };
        window.localStorage.setItem(KEY_TERAKHIR, JSON.stringify({ kunci, waktu: kini }));
        return { boleh: true, bunyi: !lalu || kini - lalu.waktu >= JEDA_MS };
    } catch {
        return { boleh: true, bunyi: true };
    }
}

export function peringatkan(p: Peringatan): void {
    if (typeof window === 'undefined') return;
    const { boleh, bunyi } = klaim(p.kunci);
    if (!boleh) return;

    if (bunyi && suaraAktif()) bunyikan(p.jenis);

    // Perangkat yang berlangganan Web Push menerima pemberitahuan dari server; jangan dobel.
    if (browserAktif() && !pushAktifDiPerangkat()) {
        try {
            const n = new Notification(p.judul, {
                body: p.isi ?? '',
                icon: '/images/brand/logo-kementrans.png',
                tag: p.kunci,
            });
            n.onclick = () => {
                window.focus();
                if (p.url && navigasi) navigasi(p.url);
                n.close();
            };
        } catch {
            /* sebagian browser seluler hanya mengizinkan lewat service worker */
        }
    }
}

/** Kejadian lonceng yang pantas dibunyikan sebagai "penting". */
const EVENT_PENTING = new Set(['krisis', 'ews', 'ews_segera', 'disposisi_eskalasi', 'tinjau_ulang', 'rujukan']);
const EVENT_CHAT = new Set(['chat_diteruskan', 'chat_dibagikan', 'chat_diambil_kembali', 'warga_membalas']);

export function jenisDariEvent(event: string): JenisPeringatan {
    if (EVENT_PENTING.has(event)) return 'penting';
    if (EVENT_CHAT.has(event)) return 'chat';
    return 'tiket';
}
