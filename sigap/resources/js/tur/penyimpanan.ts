import { bersihkanProgres, type PetaProgres, type ProgresTur } from './logika';

/**
 * Penyimpanan mesin tur di peramban dan kiriman progres ke server.
 * Semua akses storage dibungkus: mode privat atau storage diblokir tidak boleh menjatuhkan halaman.
 */

/** Progres tamu (bentuk sama dengan shared prop `tur`). Mengikuti pola `cc-theme` dan `cc-a11y`. */
export const KUNCI_PROGRES = 'cc-tur';
/** Tur yang sedang berjalan, agar lanjut setelah pindah halaman atau muat ulang (per tab). */
export const KUNCI_AKTIF = 'cc-tur-aktif';
/** Tur yang tawarannya ditunda ("Nanti") sampai sesi berikutnya. */
export const KUNCI_NANTI = 'cc-tur-nanti';

export type TurAktifTersimpan = { kode: string; asal: number };

function ambil(gudang: 'localStorage' | 'sessionStorage', kunci: string): unknown {
    try {
        const teks = window[gudang].getItem(kunci);
        return teks ? JSON.parse(teks) : null;
    } catch {
        return null;
    }
}

function taruh(gudang: 'localStorage' | 'sessionStorage', kunci: string, nilai: unknown): void {
    try {
        if (nilai === null) window[gudang].removeItem(kunci);
        else window[gudang].setItem(kunci, JSON.stringify(nilai));
    } catch {
        /* storage diblokir: berlaku sampai halaman ditutup */
    }
}

export function bacaProgresLokal(): PetaProgres {
    return bersihkanProgres(ambil('localStorage', KUNCI_PROGRES));
}

export function tulisProgresLokal(peta: PetaProgres): void {
    taruh('localStorage', KUNCI_PROGRES, Object.keys(peta).length > 0 ? peta : null);
}

export function bacaAktif(): TurAktifTersimpan | null {
    const v = ambil('sessionStorage', KUNCI_AKTIF) as Partial<TurAktifTersimpan> | null;
    if (!v || typeof v.kode !== 'string') return null;
    const asal = Number(v.asal);
    return { kode: v.kode, asal: Number.isFinite(asal) && asal > 0 ? Math.floor(asal) : 0 };
}

export function tulisAktif(aktif: TurAktifTersimpan | null): void {
    taruh('sessionStorage', KUNCI_AKTIF, aktif);
}

export function bacaNanti(): string[] {
    const v = ambil('sessionStorage', KUNCI_NANTI);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
}

export function tambahNanti(kode: string): void {
    const daftar = bacaNanti();
    if (!daftar.includes(kode)) taruh('sessionStorage', KUNCI_NANTI, [...daftar, kode]);
}

function tokenXsrf(): string {
    const cocok = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
    return cocok ? decodeURIComponent(cocok[2]) : '';
}

/** Bentuk kode yang diterima server (routes/web.php). */
export const POLA_KODE = /^[A-Z]-[A-Z0-9-]{2,36}$/;

/**
 * Simpan progres pengguna yang masuk di latar (tanpa kunjungan Inertia).
 * Gagal kirim diabaikan: progres hanya kenyamanan, tur tetap berjalan.
 */
export function kirimProgres(kode: string, progres: ProgresTur): void {
    if (!POLA_KODE.test(kode)) return;
    try {
        void fetch(`/tur/${encodeURIComponent(kode)}`, {
            method: 'POST',
            credentials: 'same-origin',
            keepalive: true,
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': tokenXsrf() },
            body: JSON.stringify(progres),
        }).catch(() => undefined);
    } catch {
        /* fetch tidak tersedia */
    }
}

export type BarisLaporan = {
    kode: string;
    selesai: number;
    dilewati: number;
    berjalan: number;
    berhenti_di: { langkah: number; jumlah: number } | null;
};

/** Laporan pemakaian panduan (hanya Super Admin; server menolak yang lain). */
export async function muatLaporan(): Promise<BarisLaporan[]> {
    const jawaban = await fetch('/admin/tur/laporan', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!jawaban.ok) throw new Error(`Laporan gagal dimuat (${jawaban.status})`);
    const data = (await jawaban.json()) as { tur?: BarisLaporan[] };
    return Array.isArray(data.tur) ? data.tur : [];
}
