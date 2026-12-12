import { describe, expect, it } from 'vitest';

import { SEMUA_TUR } from '../daftar';
import { alamatMulai, turSah } from '../logika';
import { POLA_KODE } from '../penyimpanan';
import type { JenisTur, Langkah, Tur } from '../types';

/**
 * Penjaga isi tur (SPEC-TUR §3, §4, §6). Tiap pelanggaran dicetak satu baris:
 * `KODE langkah N (judul): masalahnya`, supaya mudah dicari di tur/daftar/*.ts.
 */

const AWALAN: Record<JenisTur, string> = { sambutan: 'S-', fitur: 'F-', kasus: 'K-', tips: 'T-' };
/** Jumlah langkah per jenis, dihitung dari butir yang ditulis di berkas isi. */
const JUMLAH_LANGKAH: Record<JenisTur, [number, number]> = { sambutan: [5, 8], fitur: [4, 9], kasus: [4, 10], tips: [1, 1] };
const MAKS_JUDUL = 48;
const MAKS_TEKS = 220;

/** Gagal dengan daftar lengkap, bukan hanya pelanggaran pertama. */
function harusKosong(masalah: string[]): void {
    if (masalah.length > 0) {
        throw new Error(`${masalah.length} masalah:\n${masalah.map((m) => `  - ${m}`).join('\n')}`);
    }
    expect(masalah).toEqual([]);
}

const namaLangkah = (tur: Tur, i: number) => `${tur.kode} langkah ${i + 1} (${tur.langkah[i]?.judul ?? '?'})`;

/** Hitung kalimat: titik, tanda seru, atau tanda tanya yang diikuti kalimat baru. Singkatan umum tidak dihitung. */
export function jumlahKalimat(teks: string): number {
    const bersih = teks
        .replace(/\b(mis|dll|dsb|dst|yth|no|hlm|tgl|s\.d|a\.n)\./gi, '$1')
        .replace(/\.{2,}/g, '…')
        .trim();
    return bersih.split(/(?<=[.!?]["”')\]]?)\s+(?=["“'([]?[A-ZÀ-Ý0-9])/).filter((k) => k.trim().length > 0).length;
}

/** Semua teks yang tampil ke pengguna dari satu tur, dengan nama tempatnya. */
function semuaTeks(tur: Tur): [string, string][] {
    const hasil: [string, string][] = [
        [`${tur.kode} judul`, tur.judul],
        [`${tur.kode} ringkas`, tur.ringkas],
        [`${tur.kode} kelompok`, tur.kelompok],
        [`${tur.kode} durasi`, tur.durasi],
        [`${tur.kode} petunjukBuka`, tur.petunjukBuka ?? ''],
    ];
    tur.langkah.forEach((l, i) => {
        hasil.push([`${namaLangkah(tur, i)} judul`, l.judul], [`${namaLangkah(tur, i)} teks`, l.teks]);
    });
    return hasil;
}

/** Penanda yang dipakai satu langkah (termasuk pengganti di HP). */
function sorotLangkah(l: Langkah): string[] {
    const hasil: string[] = [];
    if (l.sorot) hasil.push(l.sorot);
    if (l.hp && typeof l.hp === 'object' && l.hp.sorot) hasil.push(l.hp.sorot);
    return hasil;
}

/**
 * Isi semua berkas .tsx di resources/js, kecuali isi tur dan berkas tes. Penanda dianggap
 * ada bila teks persisnya ('x' atau "x") muncul di salah satu berkas: `data-tour="x"`,
 * `data-tour={syarat ? 'x' : undefined}`, `tour: 'x'`, atau prop yang meneruskannya.
 */
function sumberTsx(): string {
    const berkas = import.meta.glob(['../../**/*.tsx', '!../daftar/**', '!../../**/__tests__/**', '!../../**/*.test.tsx'], {
        query: '?raw',
        import: 'default',
        eager: true,
    }) as Record<string, string>;
    return Object.values(berkas).join('\n');
}

describe('isi tur (tur/daftar)', () => {
    it('punya isi dan setiap tur berbentuk sah', () => {
        expect(Array.isArray(SEMUA_TUR)).toBe(true);
        const masalah: string[] = [];
        SEMUA_TUR.forEach((t, i) => {
            const nama = (t as Tur | undefined)?.kode ?? `tur ke-${i + 1}`;
            if (!turSah(t)) {
                masalah.push(`${nama}: bentuk tidak sah (kode, judul, untuk, halaman, dan langkah berisi judul serta teks wajib ada)`);
                return;
            }
            if (!Number.isInteger(t.versi) || t.versi < 1) masalah.push(`${nama}: versi harus bilangan bulat mulai 1`);
            if (!AWALAN[t.jenis]) masalah.push(`${nama}: jenis "${String(t.jenis)}" tidak dikenal`);
            for (const kunci of ['ringkas', 'durasi', 'kelompok'] as const) {
                if (typeof t[kunci] !== 'string' || !t[kunci].trim()) masalah.push(`${nama}: ${kunci} kosong`);
            }
            if (typeof t.mulai === 'string' && !t.mulai.startsWith('/')) masalah.push(`${nama}: mulai harus alamat yang diawali "/"`);
            if (typeof t.halaman === 'string' && (!t.halaman.startsWith('/') || /[?#]/.test(t.halaman))) {
                masalah.push(`${nama}: halaman harus alamat persis tanpa query (diawali "/")`);
            }
            t.langkah.forEach((l, j) => {
                if (l.halaman !== undefined && (typeof l.halaman !== 'string' || !l.halaman.startsWith('/'))) {
                    masalah.push(`${namaLangkah(t, j)}: halaman langkah harus alamat statis yang diawali "/"`);
                }
            });
        });
        harusKosong(masalah);
    });

    it('kode unik, berawalan sesuai jenis, dan berbentuk yang diterima server', () => {
        const masalah: string[] = [];
        const terlihat = new Map<string, number>();
        for (const t of SEMUA_TUR) terlihat.set(t.kode, (terlihat.get(t.kode) ?? 0) + 1);
        for (const [kode, n] of terlihat) if (n > 1) masalah.push(`${kode}: dipakai ${n} kali`);
        for (const t of SEMUA_TUR) {
            const awalan = AWALAN[t.jenis];
            if (awalan && !t.kode.startsWith(awalan)) masalah.push(`${t.kode}: jenis "${t.jenis}" harus berawalan ${awalan}`);
            if (!POLA_KODE.test(t.kode))
                masalah.push(`${t.kode}: bentuk kode ditolak server (huruf besar, angka, tanda hubung; 4 sampai 38 karakter)`);
        }
        harusKosong(masalah);
    });

    it('judul paling banyak 48 karakter dan teks paling banyak 220 karakter', () => {
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            if (t.judul.length > MAKS_JUDUL) masalah.push(`${t.kode}: judul tur ${t.judul.length} karakter (maks ${MAKS_JUDUL})`);
            t.langkah.forEach((l, i) => {
                if (l.judul.length > MAKS_JUDUL) masalah.push(`${namaLangkah(t, i)}: judul ${l.judul.length} karakter (maks ${MAKS_JUDUL})`);
                if (l.teks.length > MAKS_TEKS) masalah.push(`${namaLangkah(t, i)}: teks ${l.teks.length} karakter (maks ${MAKS_TEKS})`);
                if (!l.judul.trim() || !l.teks.trim()) masalah.push(`${namaLangkah(t, i)}: judul atau teks kosong`);
            });
        }
        harusKosong(masalah);
    });

    it('teks langkah paling banyak 2 kalimat', () => {
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            t.langkah.forEach((l, i) => {
                const n = jumlahKalimat(l.teks);
                if (n > 2) masalah.push(`${namaLangkah(t, i)}: ${n} kalimat (maks 2)`);
            });
        }
        harusKosong(masalah);
    });

    it('nada tulisan: tanpa tanda pisah panjang, emoji, "Mari", "Yuk", atau nama "SIGAP"', () => {
        const larangan: [RegExp, string][] = [
            [/—/, 'tanda pisah panjang (—)'],
            [/\p{Extended_Pictographic}/u, 'emoji'],
            [/\bmari\b/i, 'kata "Mari"'],
            [/\byuk\b/i, 'kata "Yuk"'],
            [/sigap/i, 'nama "SIGAP" (nama aplikasi: Contact Center)'],
        ];
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            for (const [tempat, teks] of semuaTeks(t)) {
                for (const [pola, nama] of larangan) {
                    if (pola.test(teks)) masalah.push(`${tempat}: memuat ${nama}`);
                }
            }
        }
        harusKosong(masalah);
    });

    it('jumlah langkah sesuai jenis (sambutan 5-8, fitur 4-9, contoh kasus 4-10, tips 1)', () => {
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            const batas = JUMLAH_LANGKAH[t.jenis];
            if (!batas) continue;
            const n = t.langkah.length;
            if (n < batas[0] || n > batas[1]) {
                masalah.push(`${t.kode}: ${n} langkah (jenis ${t.jenis}: ${batas[0] === batas[1] ? batas[0] : `${batas[0]} sampai ${batas[1]}`})`);
            }
            if (t.jenis === 'tips' && !t.langkah[0]?.sorot) masalah.push(`${t.kode}: tips wajib punya sorot`);
        }
        harusKosong(masalah);
    });

    it('tur berhalaman pola tanpa alamat mulai punya petunjukBuka', () => {
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            if (t.jenis === 'tips' || !(t.halaman instanceof RegExp)) continue;
            if (alamatMulai(t) === null && !t.petunjukBuka?.trim()) {
                masalah.push(`${t.kode}: halaman berupa pola dan mulai kosong, tetapi petunjukBuka tidak diisi`);
            }
        }
        harusKosong(masalah);
    });

    it('alamat mulai cocok dengan halaman tur', () => {
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            const mulai = alamatMulai(t);
            if (!mulai) continue;
            const jalur = mulai.split(/[?#]/)[0];
            const cocok =
                typeof t.halaman === 'string' ? t.halaman === jalur : new RegExp(t.halaman.source, t.halaman.flags.replace('g', '')).test(jalur);
            if (!cocok) masalah.push(`${t.kode}: mulai "${mulai}" tidak cocok dengan halaman ${String(t.halaman)}`);
        }
        harusKosong(masalah);
    });

    it('setiap sorot punya penanda dengan teks yang sama di resources/js', () => {
        const sumber = sumberTsx();
        expect(sumber.length, 'berkas .tsx tidak terbaca').toBeGreaterThan(10000);
        const ada = new Map<string, boolean>();
        const cek = (sorot: string) => {
            if (!ada.has(sorot)) ada.set(sorot, sumber.includes(`'${sorot}'`) || sumber.includes(`"${sorot}"`));
            return ada.get(sorot) as boolean;
        };
        const masalah: string[] = [];
        for (const t of SEMUA_TUR) {
            t.langkah.forEach((l, i) => {
                for (const sorot of sorotLangkah(l)) {
                    if (!/^[a-z0-9]+\.[a-z0-9_-]+$/.test(sorot)) masalah.push(`${namaLangkah(t, i)}: penanda "${sorot}" bukan bentuk awalan.elemen`);
                    else if (!cek(sorot)) masalah.push(`${namaLangkah(t, i)}: penanda "${sorot}" tidak ditemukan di berkas .tsx mana pun`);
                }
            });
        }
        harusKosong(masalah);
    });
});

describe('jumlahKalimat', () => {
    it('menghitung kalimat tanpa terkecoh singkatan, elipsis, dan angka', () => {
        expect(jumlahKalimat('Satu kalimat saja.')).toBe(1);
        expect(jumlahKalimat('Tekan "Kirim". Lalu tunggu balasan.')).toBe(2);
        expect(jumlahKalimat('Pertama. Kedua! Ketiga?')).toBe(3);
        expect(jumlahKalimat('Isi data, mis. nama dan nomor. Lalu simpan.')).toBe(2);
        expect(jumlahKalimat('Tombol "Memuat..." tampil sebentar. Tunggu sampai selesai.')).toBe(2);
        expect(jumlahKalimat('Nilai 4.5 dari 5 berarti baik.')).toBe(1);
        expect(jumlahKalimat('Tenggat dihitung 3 x 24 jam. 5 hari kerja untuk aduan berat.')).toBe(2);
    });
});
