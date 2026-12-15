import { describe, expect, it } from 'vitest';

import { daftarUseCaseTahap, hitung, kemajuanTahap, perArea, persen, SARINGAN_AWAL, saringanAktif, saringUseCase, type PetaHasil } from '../logika';
import type { Skenario, TahapRoadmap, UseCase } from '../types';

const sk = (kode: string, ubah: Partial<Skenario> = {}): Skenario => ({
    kode,
    jenis: kode.includes('-B') ? 'berhasil' : 'gagal',
    judul: `Skenario ${kode}`,
    langkah: ['Buka halaman.'],
    hasil: ['Halaman tampil.'],
    ubahData: false,
    ...ubah,
});

const uc = (kode: string, area: UseCase['area'], peran: UseCase['peran'], skenario: Skenario[], ubah: Partial<UseCase> = {}): UseCase => ({
    kode,
    area,
    judul: `Use case ${kode}`,
    situasi: 'Situasi contoh.',
    peran,
    tingkat: 'dasar',
    durasi: '5 menit',
    halaman: '/admin/tiket',
    prasyarat: ['Akun admin.'],
    skenario,
    ...ubah,
});

const DAFTAR: UseCase[] = [
    uc(
        'UC-TIKET-02',
        'tiket',
        ['layanan'],
        [sk('UC-TIKET-02-B1', { ubahData: true }), sk('UC-TIKET-02-G1', { pesan: ['Tenggat harus setelah saat ini.'] })],
    ),
    uc('UC-LACAK-01', 'lacak', ['pengunjung', 'warga'], [sk('UC-LACAK-01-B1'), sk('UC-LACAK-01-G1'), sk('UC-LACAK-01-G2')], {
        judul: 'Melacak laporan',
    }),
    uc('UC-TIKET-01', 'tiket', ['layanan', 'pemantau'], [sk('UC-TIKET-01-B1'), sk('UC-TIKET-01-G1')]),
];

const HASIL: PetaHasil = {
    'UC-LACAK-01-B1': { hasil: 'lulus', catatan: null, oleh: 'A', waktu: null },
    'UC-LACAK-01-G1': { hasil: 'gagal', catatan: 'Pesan tidak tampil', oleh: 'A', waktu: null },
};

describe('logika latihan', () => {
    it('menghitung skenario dan hasil uji', () => {
        expect(hitung(DAFTAR[1].skenario, HASIL)).toEqual({ skenario: 3, berhasil: 1, gagal: 2, lulus: 1, tidakLulus: 1, belum: 1 });
        expect(persen(1, 3)).toBe(33);
        expect(persen(0, 0)).toBe(0);
    });

    it('tanpa saringan mengembalikan semua use case, urut area lalu kode', () => {
        const hasil = saringUseCase(DAFTAR, SARINGAN_AWAL, {});
        expect(hasil.map((x) => x.uc.kode)).toEqual(['UC-LACAK-01', 'UC-TIKET-01', 'UC-TIKET-02']);
        expect(saringanAktif(SARINGAN_AWAL)).toBe(false);
    });

    it('menyaring menurut peran, area, dan kata cari (termasuk isi pesan)', () => {
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, peran: 'pemantau' }, {}).map((x) => x.uc.kode)).toEqual(['UC-TIKET-01']);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, area: 'tiket' }, {})).toHaveLength(2);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, cari: '  MELACAK  laporan ' }, {}).map((x) => x.uc.kode)).toEqual(['UC-LACAK-01']);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, cari: 'tenggat setelah' }, {}).map((x) => x.uc.kode)).toEqual(['UC-TIKET-02']);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, cari: 'tidak-ada' }, {})).toEqual([]);
    });

    it('menyaring skenario menurut jenis, status uji, dan perubahan data', () => {
        const gagal = saringUseCase(DAFTAR, { ...SARINGAN_AWAL, jenis: 'gagal' }, {});
        expect(gagal.flatMap((x) => x.skenario.map((s) => s.jenis))).toEqual(['gagal', 'gagal', 'gagal', 'gagal']);

        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, status: 'lulus' }, HASIL).map((x) => x.skenario.map((s) => s.kode))).toEqual([
            ['UC-LACAK-01-B1'],
        ]);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, status: 'gagal' }, HASIL).map((x) => x.uc.kode)).toEqual(['UC-LACAK-01']);
        expect(saringUseCase(DAFTAR, { ...SARINGAN_AWAL, status: 'belum', area: 'lacak' }, HASIL)[0].skenario.map((s) => s.kode)).toEqual([
            'UC-LACAK-01-G2',
        ]);

        const aman = saringUseCase(DAFTAR, { ...SARINGAN_AWAL, tanpaUbahData: true, area: 'tiket' }, {});
        expect(aman.find((x) => x.uc.kode === 'UC-TIKET-02')?.skenario.map((s) => s.kode)).toEqual(['UC-TIKET-02-G1']);
        expect(saringanAktif({ ...SARINGAN_AWAL, tanpaUbahData: true })).toBe(true);
    });

    it('mengelompokkan per area sesuai urutan area.ts', () => {
        const grup = perArea(saringUseCase(DAFTAR, SARINGAN_AWAL, {}));
        expect(grup.map((g) => [g.area, g.isi.length])).toEqual([
            ['lacak', 1],
            ['tiket', 2],
        ]);
    });

    it('menghitung kemajuan tahap roadmap dan melewati kode yang tidak dikenal', () => {
        const tahap: TahapRoadmap = {
            kode: 'RM-PENGUNJUNG-1',
            judul: 'Melacak',
            tujuan: 'Bisa melacak laporan.',
            waktu: '15 menit',
            tur: [],
            useCase: ['UC-LACAK-01', 'UC-TIDAK-99'],
            lulus: ['Bisa membuka status laporan.'],
        };
        expect(daftarUseCaseTahap(tahap, DAFTAR).map((u) => u.kode)).toEqual(['UC-LACAK-01']);
        expect(kemajuanTahap(tahap, DAFTAR, HASIL)).toMatchObject({ skenario: 3, lulus: 1, tidakLulus: 1, belum: 1 });
    });
});
