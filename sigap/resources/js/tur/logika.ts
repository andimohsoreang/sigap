import { allows } from '@/lib/fitur';
import type { FeatureLevel } from '@/types';

import type { KonteksTur, Langkah, PeranTur, Tur } from './types';

/**
 * Logika murni mesin tur (tanpa DOM, tanpa React), supaya bisa diuji sendiri:
 * konteks pengguna, tur mana yang berlaku, urutan langkah, dan status progres.
 * Rancangan: docs/tur-interaktif/SPEC-TUR.md.
 */

export type StatusTur = 'berjalan' | 'selesai' | 'dilewati';

export type ProgresTur = {
    status: StatusTur;
    /** Versi tur saat progres dicatat. */
    versi: number;
    /** Indeks langkah terakhir yang dilihat, menurut urutan di berkas isi (mulai 0). */
    langkah: number;
};

export type PetaProgres = Record<string, ProgresTur>;

/** Di bawah lebar ini (px) layar dianggap HP: popover menjadi lembar bawah. */
export const BATAS_HP = 640;

/** Bagian shared props yang dibaca mesin tur (HandleInertiaRequests). */
export type PropsBersama = {
    auth?: {
        user?: {
            id?: number;
            role?: string | null;
            is_admin?: boolean;
            fitur?: Record<string, FeatureLevel> | null;
            cakupan_tiket?: unknown;
        } | null;
    } | null;
    assistant?: { enabled?: boolean } | null;
    tur?: unknown;
    [key: string]: unknown;
};

/** Jalankan fungsi dari berkas isi tanpa membiarkan galatnya menjatuhkan halaman. */
export function aman<T>(fn: () => T, cadangan: T): T {
    try {
        return fn();
    } catch {
        return cadangan;
    }
}

export function buatKonteks(props: PropsBersama | null | undefined, lebarLayar: number): KonteksTur {
    const user = props?.auth?.user ?? null;
    const admin = Boolean(user?.is_admin);
    let peran: PeranTur = 'tamu';
    if (user) peran = !admin ? 'warga' : user.role === 'super_admin' ? 'super_admin' : 'admin';
    const fitur = admin ? (user?.fitur ?? {}) : null;
    const cakupan = admin ? user?.cakupan_tiket : null;

    return {
        peran,
        fitur,
        cakupanTiket: cakupan === 'unit' || cakupan === 'semua' ? cakupan : null,
        aiAktif: Boolean(props?.assistant?.enabled),
        layar: lebarLayar < BATAS_HP ? 'hp' : 'desktop',
        boleh: (key, level = 'lihat') => admin && allows(fitur, key, level),
    };
}

/** Alamat tanpa query dan hash, tanpa garis miring penutup ('/admin/tiket/' → '/admin/tiket'). */
export function namaJalur(url: string): string {
    const jalur = (url || '/').split(/[?#]/)[0] || '/';
    return jalur.length > 1 ? jalur.replace(/\/+$/, '') || '/' : jalur;
}

/** `halaman` berupa teks = alamat persis; pola = dicocokkan ke alamat (tanpa query). */
export function cocokHalaman(halaman: string | RegExp, jalur: string): boolean {
    const j = namaJalur(jalur);
    if (typeof halaman === 'string') return namaJalur(halaman) === j;
    if (!(halaman instanceof RegExp)) return false;
    halaman.lastIndex = 0;
    return halaman.test(j);
}

/**
 * Apakah `urlSekarang` sudah berada di alamat `target`. Yang dibandingkan hanya
 * jalurnya: `halaman` yang sama di beberapa langkah berurutan, atau query yang
 * berbeda di jalur yang sama, tidak memicu pindah halaman.
 */
export function samaAlamat(target: string, urlSekarang: string): boolean {
    return namaJalur(target) === namaJalur(urlSekarang);
}

/** Bentuk minimal sebuah tur; isi yang rusak dibuang supaya tidak pernah sampai ke layar. */
export function turSah(tur: unknown): tur is Tur {
    const t = tur as Partial<Tur> | null;
    return Boolean(
        t &&
            typeof t.kode === 'string' &&
            typeof t.judul === 'string' &&
            typeof t.untuk === 'function' &&
            (typeof t.halaman === 'string' || t.halaman instanceof RegExp) &&
            Array.isArray(t.langkah) &&
            t.langkah.length > 0 &&
            t.langkah.every((l) => l && typeof l.judul === 'string' && typeof l.teks === 'string'),
    );
}

/** Tur yang boleh dilihat konteks ini (`untuk`), urut seperti di daftar. */
export function turUntuk(daftar: readonly Tur[], ctx: KonteksTur): Tur[] {
    return daftar.filter((t) => turSah(t) && aman(() => t.untuk(ctx) === true, false));
}

/** Tur yang berlaku untuk konteks ini di halaman ini. */
export function turDiHalaman(daftar: readonly Tur[], ctx: KonteksTur, url: string): Tur[] {
    return turUntuk(daftar, ctx).filter((t) => cocokHalaman(t.halaman, url));
}

/**
 * Apakah tur ditawarkan lewat kartu. Bawaan: ya untuk tur fitur. Tur sambutan
 * `otomatis` tidak pernah berjalan sendiri untuk tamu, jadi untuk tamu ditawarkan lewat kartu.
 */
export function ditawarkan(tur: Tur, ctx: KonteksTur): boolean {
    if (tur.jenis === 'tips') return false;
    if (typeof tur.tawarkan === 'boolean') return tur.tawarkan;
    return tur.jenis === 'fitur' || (tur.jenis === 'sambutan' && tur.otomatis === true && ctx.peran === 'tamu');
}

/** Alamat yang dibuka untuk memulai tur dari halaman lain; null = hanya bisa dari halamannya sendiri. */
export function alamatMulai(tur: Tur): string | null {
    if (typeof tur.mulai === 'string' && tur.mulai) return tur.mulai;
    if (tur.mulai === null) return null;
    return typeof tur.halaman === 'string' ? tur.halaman : null;
}

export type LangkahSiap = {
    /** Indeks langkah di `tur.langkah` (dipakai untuk menyimpan progres). */
    asal: number;
    langkah: Langkah;
    /** Penanda yang disorot di layar ini (sudah memperhitungkan `hp`). */
    sorot?: string;
    /** Alamat statis tempat langkah ini tampil; null = halaman tur itu sendiri. */
    halaman: string | null;
};

export type OpsiSusun = {
    /** Alamat sekarang; bersama `terlihat` dipakai menyaring langkah `opsional`. */
    url?: string;
    /** Apakah elemen dengan penanda ini sedang terlihat di halaman sekarang. */
    terlihat?: (sorot: string) => boolean;
};

/** Apakah langkah ini tampil di alamat sekarang. */
export function langkahDiSini(tur: Tur, langkah: Pick<LangkahSiap, 'halaman'>, url: string): boolean {
    return langkah.halaman === null ? cocokHalaman(tur.halaman, url) : samaAlamat(langkah.halaman, url);
}

/**
 * Susun langkah untuk satu konteks: buang yang `syarat`-nya tidak terpenuhi,
 * terapkan aturan `hp`, dan (bila ada pemeriksa elemen) buang langkah `opsional`
 * di halaman ini yang elemennya tidak terlihat. `halaman` sebuah langkah berlaku
 * juga untuk langkah sesudahnya sampai ada `halaman` berikutnya.
 */
export function susunLangkah(tur: Tur, ctx: KonteksTur, opsi: OpsiSusun = {}): LangkahSiap[] {
    const hasil: LangkahSiap[] = [];
    let halaman: string | null = null;

    (tur.langkah ?? []).forEach((langkah, asal) => {
        if (!langkah) return;
        if (typeof langkah.halaman === 'string' && langkah.halaman) halaman = langkah.halaman;

        const syarat = langkah.syarat;
        if (typeof syarat === 'function' && !aman(() => syarat(ctx) === true, false)) return;

        let sorot = langkah.sorot || undefined;
        if (ctx.layar === 'hp') {
            if (langkah.hp === 'lewati') return;
            if (langkah.hp && typeof langkah.hp === 'object' && langkah.hp.sorot) sorot = langkah.hp.sorot;
        }

        const siap: LangkahSiap = { asal, langkah, sorot, halaman };
        if (langkah.opsional && sorot && opsi.terlihat && opsi.url !== undefined && langkahDiSini(tur, siap, opsi.url) && !opsi.terlihat(sorot)) {
            return;
        }
        hasil.push(siap);
    });

    return hasil;
}

/** Posisi di daftar siap untuk indeks asal tertentu (langkah itu atau yang terdekat sesudahnya). */
export function posisiUntukAsal(langkah: readonly LangkahSiap[], asal: number): number {
    if (langkah.length === 0) return 0;
    const i = langkah.findIndex((l) => l.asal >= asal);
    return i === -1 ? langkah.length - 1 : i;
}

/** Dari posisi mana tur dimulai: lanjut bila sedang berjalan di versi yang sama, selain itu dari awal. */
export function posisiMulai(tur: Tur, langkah: readonly LangkahSiap[], progres: ProgresTur | undefined): number {
    if (!progres || progres.status !== 'berjalan' || progres.versi !== tur.versi) return 0;
    return posisiUntukAsal(langkah, progres.langkah);
}

const STATUS: readonly StatusTur[] = ['berjalan', 'selesai', 'dilewati'];

/** Saring data progres dari server atau peramban; bentuk yang tidak dikenal dibuang. */
export function bersihkanProgres(mentah: unknown): PetaProgres {
    const hasil: PetaProgres = {};
    if (!mentah || typeof mentah !== 'object' || Array.isArray(mentah)) return hasil;
    for (const [kode, nilai] of Object.entries(mentah as Record<string, unknown>)) {
        const n = nilai as Partial<ProgresTur> | null;
        if (!n || typeof n !== 'object' || !STATUS.includes(n.status as StatusTur)) continue;
        const versi = Number(n.versi);
        const langkah = Number(n.langkah);
        hasil[kode] = {
            status: n.status as StatusTur,
            versi: Number.isFinite(versi) && versi > 0 ? Math.floor(versi) : 1,
            langkah: Number.isFinite(langkah) && langkah > 0 ? Math.floor(langkah) : 0,
        };
    }
    return hasil;
}

/** Progres dari server ditimpa catatan lokal sesi ini (yang lokal selalu lebih baru). */
export function gabungProgres(server: PetaProgres | null | undefined, lokal: PetaProgres | null | undefined): PetaProgres {
    return { ...(server ?? {}), ...(lokal ?? {}) };
}

export type KeadaanTur = {
    status: 'belum' | StatusTur;
    /** Isi tur berubah sejak terakhir dikerjakan (versi tersimpan lebih rendah). */
    diperbarui: boolean;
    /** Indeks asal langkah terakhir (hanya berarti saat 'berjalan'). */
    langkah: number;
};

export function keadaanTur(tur: Tur, progres: ProgresTur | undefined): KeadaanTur {
    if (!progres) return { status: 'belum', diperbarui: false, langkah: 0 };
    return { status: progres.status, diperbarui: progres.versi < tur.versi, langkah: progres.langkah };
}

/** Teks status di Pusat Panduan. `posisi` = urutan langkah (mulai 1) untuk status berjalan. */
export function labelKeadaan(k: KeadaanTur, posisi?: number): string {
    if (k.status === 'belum') return 'Belum';
    if (k.diperbarui) return 'Diperbarui';
    if (k.status === 'selesai') return 'Selesai';
    if (k.status === 'dilewati') return 'Dilewati';
    return posisi ? `Berjalan, langkah ${posisi}` : 'Berjalan';
}

/**
 * Tur sambutan yang langsung berjalan: hanya untuk pengguna yang masuk, hanya
 * sekali (belum ada catatan progres sama sekali, versi berapa pun).
 */
export function pilihOtomatis(diHalaman: readonly Tur[], ctx: KonteksTur, progres: PetaProgres): Tur | null {
    if (ctx.peran === 'tamu') return null;
    return diHalaman.find((t) => t.jenis === 'sambutan' && t.otomatis === true && !progres[t.kode]) ?? null;
}

/**
 * Tur yang ditawarkan lewat kartu di halaman ini: belum selesai atau dilewati,
 * dan belum ditunda ("Nanti") di sesi ini. Satu saja per tampilan halaman.
 */
export function pilihTawaran(diHalaman: readonly Tur[], ctx: KonteksTur, progres: PetaProgres, nanti: readonly string[]): Tur | null {
    return (
        diHalaman.find((t) => {
            if (!ditawarkan(t, ctx) || nanti.includes(t.kode)) return false;
            const status = progres[t.kode]?.status;
            return status !== 'selesai' && status !== 'dilewati';
        }) ?? null
    );
}

/** Tips yang belum pernah tampil dan elemennya sedang terlihat. */
export function pilihTips(diHalaman: readonly Tur[], progres: PetaProgres, terlihat: (sorot: string) => boolean, ctx: KonteksTur): Tur | null {
    return (
        diHalaman.find((t) => {
            if (t.jenis !== 'tips' || progres[t.kode]) return false;
            const sorot = susunLangkah(t, ctx)[0]?.sorot;
            return Boolean(sorot) && terlihat(sorot as string);
        }) ?? null
    );
}

export type BagianPusat = { kunci: string; judul: string; tur: Tur[] };

/** Susunan Pusat Panduan untuk konteks dan halaman ini (tips tidak ikut). */
export function bagianPusat(daftar: readonly Tur[], ctx: KonteksTur, url: string): BagianPusat[] {
    // Tur yang semua langkahnya gugur untuk konteks ini (syarat, layar) tidak ditampilkan.
    const semua = turUntuk(daftar, ctx).filter((t) => t.jenis !== 'tips' && susunLangkah(t, ctx).length > 0);
    const bagian: BagianPusat[] = [];
    const tambah = (kunci: string, judul: string, tur: Tur[]) => {
        if (tur.length > 0) bagian.push({ kunci, judul, tur });
    };

    tambah(
        'sambutan',
        'Mulai di sini',
        semua.filter((t) => t.jenis === 'sambutan'),
    );
    tambah(
        'halaman',
        'Halaman ini',
        semua.filter((t) => t.jenis !== 'sambutan' && cocokHalaman(t.halaman, url)),
    );

    const fitur = semua.filter((t) => t.jenis === 'fitur');
    const kelompok: string[] = [];
    for (const t of fitur) {
        const nama = t.kelompok || 'Lainnya';
        if (!kelompok.includes(nama)) kelompok.push(nama);
    }
    for (const nama of kelompok) {
        tambah(
            `kelompok:${nama}`,
            nama,
            fitur.filter((t) => (t.kelompok || 'Lainnya') === nama),
        );
    }

    tambah(
        'kasus',
        'Contoh kasus',
        semua.filter((t) => t.jenis === 'kasus'),
    );

    return bagian;
}

/** Pencarian sederhana di Pusat Panduan: judul, ringkasan, dan nama kelompok. */
export function cariTur(daftar: readonly Tur[], kata: string): Tur[] {
    const k = kata.trim().toLowerCase();
    if (!k) return [...daftar];
    return daftar.filter((t) => `${t.judul} ${t.ringkas} ${t.kelompok}`.toLowerCase().includes(k));
}
