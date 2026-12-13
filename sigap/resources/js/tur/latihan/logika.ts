import { AREA } from './area';
import type { JenisSkenario, KunciArea, PeranLatihan, Roadmap, Skenario, TahapRoadmap, UseCase } from './types';

/** Hasil uji satu skenario, seperti dikirim server (prop `hasil` halaman Tour). */
export type HasilUji = { hasil: 'lulus' | 'gagal'; catatan: string | null; oleh: string; waktu: string | null };
export type PetaHasil = Record<string, HasilUji>;

export type StatusUji = 'semua' | 'belum' | 'lulus' | 'gagal';

export type Saringan = {
    cari: string;
    peran: PeranLatihan | 'semua';
    area: KunciArea | 'semua';
    jenis: JenisSkenario | 'semua';
    status: StatusUji;
    /** true = hanya skenario yang tidak membuat atau mengubah data. */
    tanpaUbahData: boolean;
};

export const SARINGAN_AWAL: Saringan = { cari: '', peran: 'semua', area: 'semua', jenis: 'semua', status: 'semua', tanpaUbahData: false };

export const saringanAktif = (s: Saringan): boolean =>
    s.cari.trim() !== '' || s.peran !== 'semua' || s.area !== 'semua' || s.jenis !== 'semua' || s.status !== 'semua' || s.tanpaUbahData;

export type Hitungan = { skenario: number; berhasil: number; gagal: number; lulus: number; tidakLulus: number; belum: number };

/** Jumlah skenario dan hasil ujinya. */
export function hitung(skenario: Skenario[], hasil: PetaHasil): Hitungan {
    const h: Hitungan = { skenario: skenario.length, berhasil: 0, gagal: 0, lulus: 0, tidakLulus: 0, belum: 0 };
    for (const s of skenario) {
        if (s.jenis === 'berhasil') h.berhasil++;
        else h.gagal++;
        const uji = hasil[s.kode]?.hasil;
        if (uji === 'lulus') h.lulus++;
        else if (uji === 'gagal') h.tidakLulus++;
        else h.belum++;
    }
    return h;
}

export const semuaSkenario = (daftar: UseCase[]): Skenario[] => daftar.flatMap((u) => u.skenario);

function cocokStatus(s: Skenario, status: StatusUji, hasil: PetaHasil): boolean {
    if (status === 'semua') return true;
    const uji = hasil[s.kode]?.hasil;
    return status === 'belum' ? uji === undefined : uji === status;
}

/** Skenario satu use case yang lolos saringan jenis, status uji, dan "tanpa mengubah data". */
export function skenarioTersaring(uc: UseCase, s: Saringan, hasil: PetaHasil): Skenario[] {
    return uc.skenario.filter(
        (k) => (s.jenis === 'semua' || k.jenis === s.jenis) && cocokStatus(k, s.status, hasil) && (!s.tanpaUbahData || !k.ubahData),
    );
}

const rapikan = (teks: string) => teks.toLowerCase().replace(/\s+/g, ' ').trim();

/** Teks satu use case yang ikut dicari: kode, judul, situasi, serta judul dan pesan tiap skenario. */
function teksCari(uc: UseCase): string {
    return rapikan([uc.kode, uc.judul, uc.situasi, ...uc.skenario.flatMap((k) => [k.kode, k.judul, ...(k.pesan ?? [])])].join(' '));
}

/**
 * Use case yang lolos saringan, tiap use case hanya membawa skenario yang cocok.
 * Use case tanpa skenario yang cocok tidak ikut. Urutan mengikuti area.ts lalu kode.
 */
export function saringUseCase(daftar: UseCase[], s: Saringan, hasil: PetaHasil): { uc: UseCase; skenario: Skenario[] }[] {
    const kata = rapikan(s.cari).split(' ').filter(Boolean);
    const urutArea = new Map(AREA.map((a, i) => [a.kunci, i]));
    return daftar
        .filter((uc) => (s.peran === 'semua' || uc.peran.includes(s.peran)) && (s.area === 'semua' || uc.area === s.area))
        .filter((uc) => {
            if (kata.length === 0) return true;
            const teks = teksCari(uc);
            return kata.every((k) => teks.includes(k));
        })
        .map((uc) => ({ uc, skenario: skenarioTersaring(uc, s, hasil) }))
        .filter((x) => x.skenario.length > 0)
        .sort((a, b) => (urutArea.get(a.uc.area) ?? 99) - (urutArea.get(b.uc.area) ?? 99) || a.uc.kode.localeCompare(b.uc.kode));
}

/** Kelompokkan hasil saringan per area, urut seperti area.ts. */
export function perArea<T extends { uc: UseCase }>(baris: T[]): { area: KunciArea; isi: T[] }[] {
    const grup = new Map<KunciArea, T[]>();
    for (const b of baris) grup.set(b.uc.area, [...(grup.get(b.uc.area) ?? []), b]);
    return AREA.filter((a) => grup.has(a.kunci)).map((a) => ({ area: a.kunci, isi: grup.get(a.kunci)! }));
}

/** Use case satu tahap roadmap, urut seperti ditulis; kode yang tidak dikenal dilewati. */
export function daftarUseCaseTahap(tahap: TahapRoadmap, daftar: UseCase[]): UseCase[] {
    const peta = new Map(daftar.map((u) => [u.kode, u]));
    return tahap.useCase.map((k) => peta.get(k)).filter((u): u is UseCase => u !== undefined);
}

/** Kemajuan satu tahap: skenario lulus dibanding seluruh skenario use case di tahap itu. */
export function kemajuanTahap(tahap: TahapRoadmap, daftar: UseCase[], hasil: PetaHasil): Hitungan {
    return hitung(semuaSkenario(daftarUseCaseTahap(tahap, daftar)), hasil);
}

export function kemajuanRoadmap(roadmap: Roadmap, daftar: UseCase[], hasil: PetaHasil): Hitungan {
    const kode = new Set(roadmap.tahap.flatMap((t) => t.useCase));
    return hitung(semuaSkenario(daftar.filter((u) => kode.has(u.kode))), hasil);
}

export const persen = (bagian: number, semua: number): number => (semua > 0 ? Math.round((bagian / semua) * 100) : 0);
