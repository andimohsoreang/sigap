import { describe, expect, it } from 'vitest';

import { SEMUA_TUR } from '../../daftar';
import { AREA, PERAN } from '../area';
import { SEMUA_USE_CASE } from '../daftar';
import { ROADMAP } from '../roadmap';
import type { Skenario, UseCase } from '../types';

/**
 * Penjaga isi latihan. Tiap pelanggaran dicetak satu baris berawalan kode use case
 * atau skenario, supaya mudah dicari di tur/latihan/daftar/*.ts.
 */

const MAKS = { judul: 90, situasi: 420, butir: 240, pesan: 160 };
const POLA_UC = /^UC-[A-Z]{3,16}-\d{2}$/;
const SEBAB = ['isian', 'akses', 'keadaan', 'batas', 'sesi', 'sistem'];
/** Tanda pisah panjang, emoji, tanda seru beruntun, dan nama lama aplikasi. */
const TERLARANG: [RegExp, string][] = [
    [/[—–]/, 'tanda pisah panjang'],
    [/\p{Extended_Pictographic}/u, 'emoji'],
    [/!{2,}/, 'tanda seru beruntun'],
    [/\bsigap\b/i, 'nama lama aplikasi'],
];

function harusKosong(masalah: string[]): void {
    if (masalah.length > 0) throw new Error(`${masalah.length} masalah:\n${masalah.map((m) => `  - ${m}`).join('\n')}`);
    expect(masalah).toEqual([]);
}

const rapat = (teks: string) => teks.replace(/\s+/g, ' ');

/**
 * Isi kode sumber tempat teks layar berasal: PHP, tampilan, dan halaman React. Isi tur,
 * isi latihan, dan berkas tes tidak ikut, supaya sebuah pesan tidak "terbukti" oleh dirinya sendiri.
 */
function kodeSumber(): string {
    const berkas = import.meta.glob(
        [
            '/app/**/*.php',
            '/bootstrap/app.php',
            '/resources/views/**/*.php',
            '/lang/**/*.{php,json}',
            '/routes/**/*.php',
            '/config/**/*.php',
            '/database/seeders/**/*.php',
            '/resources/js/**/*.{ts,tsx}',
            '!/resources/js/tur/**',
            '!/resources/js/**/__tests__/**',
            '!/resources/js/**/*.test.{ts,tsx}',
        ],
        { query: '?raw', import: 'default', eager: true },
    ) as Record<string, string>;
    return rapat(Object.values(berkas).join('\n'));
}

function semuaTeks(uc: UseCase): [string, string][] {
    const t: [string, string][] = [
        [`${uc.kode} judul`, uc.judul],
        [`${uc.kode} situasi`, uc.situasi],
        [`${uc.kode} akses`, uc.akses ?? ''],
        [`${uc.kode} durasi`, uc.durasi],
    ];
    const daftar = (nama: string, isi?: string[]) => (isi ?? []).forEach((v, i) => t.push([`${nama} butir ${i + 1}`, v]));
    daftar(`${uc.kode} prasyarat`, uc.prasyarat);
    daftar(`${uc.kode} dataContoh`, uc.dataContoh);
    daftar(`${uc.kode} dibelakang`, uc.dibelakang);
    for (const s of uc.skenario) {
        t.push([`${s.kode} judul`, s.judul]);
        daftar(`${s.kode} langkah`, s.langkah);
        daftar(`${s.kode} hasil`, s.hasil);
        daftar(`${s.kode} pemulihan`, s.pemulihan);
    }
    return t;
}

describe('use case latihan (tur/latihan/daftar)', () => {
    it('kode unik, sesuai area, dan skenario bernomor urut', () => {
        const masalah: string[] = [];
        const terlihat = new Set<string>();
        for (const uc of SEMUA_USE_CASE) {
            if (terlihat.has(uc.kode)) masalah.push(`${uc.kode}: kode dipakai lebih dari sekali`);
            terlihat.add(uc.kode);
            if (!POLA_UC.test(uc.kode)) masalah.push(`${uc.kode}: bentuk kode harus UC-<AWALAN>-<NN>`);
            const area = AREA.find((a) => a.kunci === uc.area);
            if (!area) masalah.push(`${uc.kode}: area "${String(uc.area)}" tidak ada di area.ts`);
            else if (!uc.kode.startsWith(`UC-${area.awalan}-`)) masalah.push(`${uc.kode}: area ${uc.area} harus berawalan UC-${area.awalan}-`);
            let b = 0;
            let g = 0;
            for (const s of uc.skenario) {
                const harap = s.jenis === 'berhasil' ? `${uc.kode}-B${++b}` : `${uc.kode}-G${++g}`;
                if (s.kode !== harap) masalah.push(`${s.kode}: seharusnya ${harap}`);
            }
        }
        harusKosong(masalah);
    });

    it('tiap use case punya skenario berhasil lebih dulu, lalu minimal dua skenario gagal', () => {
        const masalah: string[] = [];
        for (const uc of SEMUA_USE_CASE) {
            const jenis = uc.skenario.map((s) => s.jenis);
            const berhasil = jenis.filter((j) => j === 'berhasil').length;
            const gagal = jenis.length - berhasil;
            if (berhasil < 1) masalah.push(`${uc.kode}: belum ada skenario berhasil`);
            if (gagal < 2) masalah.push(`${uc.kode}: skenario gagal baru ${gagal} (minimal 2)`);
            if (jenis.length > 8) masalah.push(`${uc.kode}: ${jenis.length} skenario (maksimal 8, pecah jadi dua use case)`);
            if (jenis.indexOf('gagal') !== -1 && jenis.lastIndexOf('berhasil') > jenis.indexOf('gagal')) {
                masalah.push(`${uc.kode}: skenario berhasil harus ditulis sebelum skenario gagal`);
            }
        }
        harusKosong(masalah);
    });

    it('bentuk tiap use case dan skenario lengkap', () => {
        const masalah: string[] = [];
        const kunciPeran = new Set(PERAN.map((p) => p.kunci));
        const cekSkenario = (s: Skenario) => {
            if (s.langkah.length < 1 || s.langkah.length > 9) masalah.push(`${s.kode}: ${s.langkah.length} langkah (1 sampai 9)`);
            if (s.hasil.length < 1 || s.hasil.length > 6) masalah.push(`${s.kode}: ${s.hasil.length} butir hasil (1 sampai 6)`);
            if (typeof s.ubahData !== 'boolean') masalah.push(`${s.kode}: ubahData wajib true atau false`);
            if (s.jenis === 'gagal') {
                if (!s.sebab || !SEBAB.includes(s.sebab)) masalah.push(`${s.kode}: sebab wajib diisi (${SEBAB.join(', ')})`);
                if (!s.pemulihan || s.pemulihan.length < 1) masalah.push(`${s.kode}: pemulihan wajib diisi untuk skenario gagal`);
            } else {
                if (s.sebab) masalah.push(`${s.kode}: sebab hanya untuk skenario gagal`);
                if (s.pemulihan) masalah.push(`${s.kode}: pemulihan hanya untuk skenario gagal`);
            }
        };
        for (const uc of SEMUA_USE_CASE) {
            if (!uc.judul.trim() || !uc.situasi.trim() || !uc.durasi.trim()) masalah.push(`${uc.kode}: judul, situasi, dan durasi wajib diisi`);
            if (!['dasar', 'lanjut'].includes(uc.tingkat)) masalah.push(`${uc.kode}: tingkat harus dasar atau lanjut`);
            if (!uc.halaman.startsWith('/') || /\s/.test(uc.halaman)) masalah.push(`${uc.kode}: halaman harus alamat yang diawali "/"`);
            if (uc.peran.length < 1) masalah.push(`${uc.kode}: peran kosong`);
            for (const p of uc.peran) if (!kunciPeran.has(p)) masalah.push(`${uc.kode}: peran "${String(p)}" tidak ada di area.ts`);
            if (uc.prasyarat.length < 1) masalah.push(`${uc.kode}: prasyarat kosong`);
            uc.skenario.forEach(cekSkenario);
        }
        harusKosong(masalah);
    });

    it('teks tidak terlalu panjang dan bebas gaya terlarang', () => {
        const masalah: string[] = [];
        for (const uc of SEMUA_USE_CASE) {
            if (uc.judul.length > MAKS.judul) masalah.push(`${uc.kode}: judul ${uc.judul.length} karakter (maks ${MAKS.judul})`);
            if (uc.situasi.length > MAKS.situasi) masalah.push(`${uc.kode}: situasi ${uc.situasi.length} karakter (maks ${MAKS.situasi})`);
            for (const s of uc.skenario)
                if (s.judul.length > MAKS.judul) masalah.push(`${s.kode}: judul ${s.judul.length} karakter (maks ${MAKS.judul})`);
            for (const [nama, teks] of semuaTeks(uc)) {
                if (/ butir \d+$/.test(nama) && teks.length > MAKS.butir) masalah.push(`${nama}: ${teks.length} karakter (maks ${MAKS.butir})`);
                for (const [pola, sebutan] of TERLARANG) if (pola.test(teks)) masalah.push(`${nama}: memuat ${sebutan}`);
            }
        }
        harusKosong(masalah);
    });

    it('setiap potongan `pesan` benar-benar ada di kode sumber', () => {
        const sumber = kodeSumber();
        // Penjaga untuk penjaganya: sumber harus memuat teks PHP dan TSX yang pasti ada.
        expect(sumber).toContain('belum punya akses Rujukan');
        expect(sumber).toContain('Hapus saringan');
        expect(sumber).not.toContain('teks yang pasti tidak ada di kode sumber mana pun');
        const masalah: string[] = [];
        for (const uc of SEMUA_USE_CASE) {
            for (const s of uc.skenario) {
                for (const p of s.pesan ?? []) {
                    if (p.trim().length < 8) masalah.push(`${s.kode}: pesan "${p}" terlalu pendek untuk diperiksa (minimal 8 karakter)`);
                    else if (p.length > MAKS.pesan) masalah.push(`${s.kode}: pesan ${p.length} karakter (maks ${MAKS.pesan})`);
                    else if (!sumber.includes(rapat(p))) masalah.push(`${s.kode}: pesan tidak ditemukan di kode: "${p}"`);
                }
            }
        }
        harusKosong(masalah);
    });

    it('skenario gagal karena isian, akses, atau keadaan menyebut pesan yang tampil', () => {
        const masalah: string[] = [];
        for (const uc of SEMUA_USE_CASE) {
            const gagal = uc.skenario.filter((s) => s.jenis === 'gagal');
            const berpesan = gagal.filter((s) => (s.pesan ?? []).length > 0).length;
            if (gagal.length > 0 && berpesan === 0) masalah.push(`${uc.kode}: tidak satu pun skenario gagal menyebut pesan yang tampil di layar`);
        }
        harusKosong(masalah);
    });

    it('tur terkait ada di tur/daftar', () => {
        const kodeTur = new Set(SEMUA_TUR.map((t) => t.kode));
        const masalah: string[] = [];
        for (const uc of SEMUA_USE_CASE) for (const k of uc.tur ?? []) if (!kodeTur.has(k)) masalah.push(`${uc.kode}: tur ${k} tidak ada`);
        harusKosong(masalah);
    });

    it('semua area dan semua peran punya use case', () => {
        const masalah: string[] = [];
        for (const a of AREA) {
            const n = SEMUA_USE_CASE.filter((u) => u.area === a.kunci).length;
            if (n < 2) masalah.push(`area ${a.kunci}: baru ${n} use case (minimal 2)`);
        }
        for (const p of PERAN) {
            const n = SEMUA_USE_CASE.filter((u) => u.peran.includes(p.kunci)).length;
            if (n < 3) masalah.push(`peran ${p.kunci}: baru ${n} use case (minimal 3)`);
        }
        harusKosong(masalah);
    });
});

describe('roadmap latihan (tur/latihan/roadmap)', () => {
    it('tiap peran punya satu roadmap dengan tahap yang sah', () => {
        const masalah: string[] = [];
        const kodeTur = new Set(SEMUA_TUR.map((t) => t.kode));
        const peta = new Map(SEMUA_USE_CASE.map((u) => [u.kode, u]));
        const kodeTahap = new Set<string>();
        for (const p of PERAN) {
            const milik = ROADMAP.filter((r) => r.peran === p.kunci);
            if (milik.length !== 1) masalah.push(`peran ${p.kunci}: ${milik.length} roadmap (harus 1)`);
        }
        for (const r of ROADMAP) {
            if (r.tahap.length < 2) masalah.push(`roadmap ${r.peran}: baru ${r.tahap.length} tahap (minimal 2)`);
            r.tahap.forEach((t, i) => {
                const harap = `RM-${r.peran.toUpperCase().replace(/_/g, '')}-${i + 1}`;
                if (t.kode !== harap) masalah.push(`${t.kode}: seharusnya ${harap}`);
                if (kodeTahap.has(t.kode)) masalah.push(`${t.kode}: kode tahap dipakai lebih dari sekali`);
                kodeTahap.add(t.kode);
                if (t.useCase.length < 1) masalah.push(`${t.kode}: belum ada use case`);
                if (t.lulus.length < 1) masalah.push(`${t.kode}: kriteria lulus kosong`);
                for (const k of t.tur) if (!kodeTur.has(k)) masalah.push(`${t.kode}: tur ${k} tidak ada`);
                for (const k of t.useCase) {
                    const uc = peta.get(k);
                    if (!uc) masalah.push(`${t.kode}: use case ${k} tidak ada`);
                    else if (!uc.peran.includes(r.peran)) masalah.push(`${t.kode}: use case ${k} bukan untuk peran ${r.peran}`);
                }
                for (const teks of [t.judul, t.tujuan, t.waktu, ...t.lulus, ...r.persiapan]) {
                    for (const [pola, sebutan] of TERLARANG) if (pola.test(teks)) masalah.push(`${t.kode}: memuat ${sebutan}`);
                }
            });
        }
        harusKosong(masalah);
    });
});
