import { describe, expect, it } from 'vitest';

import {
    alamatMulai,
    bagianPusat,
    bersihkanProgres,
    buatKonteks,
    cariTur,
    cocokHalaman,
    ditawarkan,
    gabungProgres,
    keadaanTur,
    labelKeadaan,
    langkahDiSini,
    namaJalur,
    pilihOtomatis,
    pilihTawaran,
    pilihTips,
    posisiMulai,
    posisiUntukAsal,
    samaAlamat,
    susunLangkah,
    turDiHalaman,
    turSah,
    turUntuk,
    type PropsBersama,
} from '../logika';
import type { KonteksTur, Langkah, Tur } from '../types';

const DESKTOP = 1280;

const props = (user: NonNullable<NonNullable<PropsBersama['auth']>['user']> | null, ai = true): PropsBersama => ({
    auth: { user },
    assistant: { enabled: ai },
});

const tamu = buatKonteks(props(null), DESKTOP);
const warga = buatKonteks(props({ id: 5, role: 'warga', is_admin: false, fitur: null }), DESKTOP);
const superAdmin = buatKonteks(
    props({ id: 1, role: 'super_admin', is_admin: true, fitur: { tiket: 'kelola', pesan_masuk: 'kelola', wbs: 'kelola' }, cakupan_tiket: 'semua' }),
    DESKTOP,
);
const petugasLayanan = buatKonteks(
    props({ id: 2, role: 'admin_kawasan', is_admin: true, fitur: { tiket: 'kelola', disposisi: 'kelola' }, cakupan_tiket: 'semua' }),
    DESKTOP,
);
const petugasUnit = buatKonteks(props({ id: 3, role: 'admin_kawasan', is_admin: true, fitur: { tiket: 'lihat' }, cakupan_tiket: 'unit' }), DESKTOP);

function langkah(judul: string, ubah: Partial<Langkah> = {}): Langkah {
    return { judul, teks: `Penjelasan ${judul}.`, ...ubah };
}

function tur(kode: string, ubah: Partial<Tur> = {}): Tur {
    return {
        kode,
        jenis: 'fitur',
        judul: `Tur ${kode}`,
        ringkas: 'Ringkasan.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Umum',
        untuk: () => true,
        halaman: '/lacak',
        langkah: [langkah('A', { sorot: 'x.a' }), langkah('B', { sorot: 'x.b' })],
        ...ubah,
    };
}

describe('buatKonteks', () => {
    it('tamu: tanpa hak apa pun', () => {
        expect(tamu.peran).toBe('tamu');
        expect(tamu.fitur).toBeNull();
        expect(tamu.cakupanTiket).toBeNull();
        expect(tamu.boleh('tiket')).toBe(false);
        expect(tamu.layar).toBe('desktop');
    });

    it('warga bukan admin walau punya akun', () => {
        expect(warga.peran).toBe('warga');
        expect(warga.fitur).toBeNull();
        expect(warga.boleh('tiket', 'lihat')).toBe(false);
    });

    it('super admin dan admin lain dibedakan dari peran', () => {
        expect(superAdmin.peran).toBe('super_admin');
        expect(petugasLayanan.peran).toBe('admin');
        expect(petugasUnit.peran).toBe('admin');
    });

    it('boleh() mengikuti checklist: Kelola mencakup Lihat', () => {
        expect(petugasLayanan.boleh('tiket')).toBe(true);
        expect(petugasLayanan.boleh('tiket', 'kelola')).toBe(true);
        expect(petugasLayanan.boleh('wbs')).toBe(false);
        expect(petugasUnit.boleh('tiket', 'lihat')).toBe(true);
        expect(petugasUnit.boleh('tiket', 'kelola')).toBe(false);
    });

    it('cakupan tiket hanya untuk admin', () => {
        expect(petugasUnit.cakupanTiket).toBe('unit');
        expect(petugasLayanan.cakupanTiket).toBe('semua');
        expect(buatKonteks(props({ id: 9, role: 'warga', is_admin: false, cakupan_tiket: 'unit' }), DESKTOP).cakupanTiket).toBeNull();
    });

    it('layar di bawah 640px dianggap HP; status AI ikut shared props', () => {
        expect(buatKonteks(props(null), 390).layar).toBe('hp');
        expect(buatKonteks(props(null), 639).layar).toBe('hp');
        expect(buatKonteks(props(null), 640).layar).toBe('desktop');
        expect(buatKonteks(props(null, false), DESKTOP).aiAktif).toBe(false);
        expect(tamu.aiAktif).toBe(true);
    });

    it('props kosong tidak menjatuhkan apa pun', () => {
        expect(buatKonteks(undefined, DESKTOP).peran).toBe('tamu');
        expect(buatKonteks({}, DESKTOP).aiAktif).toBe(false);
    });
});

describe('pencocokan halaman', () => {
    it('namaJalur membuang query, hash, dan garis miring penutup', () => {
        expect(namaJalur('/admin/tiket?tab=baru#atas')).toBe('/admin/tiket');
        expect(namaJalur('/admin/tiket/')).toBe('/admin/tiket');
        expect(namaJalur('/')).toBe('/');
        expect(namaJalur('')).toBe('/');
        expect(namaJalur('/?q=1')).toBe('/');
    });

    it('teks = alamat persis, pola = diuji ke jalur', () => {
        expect(cocokHalaman('/lacak', '/lacak?nomor=1')).toBe(true);
        expect(cocokHalaman('/lacak', '/lacak/TKT-1')).toBe(false);
        expect(cocokHalaman(/^\/admin\/tiket\/[^/]+$/, '/admin/tiket/TKT-1?x=1')).toBe(true);
        expect(cocokHalaman(/^\/admin\/tiket\/[^/]+$/, '/admin/tiket')).toBe(false);
        expect(cocokHalaman(/^\/admin(\/|$)/, '/admin')).toBe(true);
        expect(cocokHalaman(/^\/admin(\/|$)/, '/admin/matriks')).toBe(true);
        expect(cocokHalaman(/^\/admin(\/|$)/, '/administrasi')).toBe(false);
    });

    it('pola berbendera g tetap stabil dipanggil berulang', () => {
        const pola = /^\/admin\//g;
        expect(cocokHalaman(pola, '/admin/tiket')).toBe(true);
        expect(cocokHalaman(pola, '/admin/tiket')).toBe(true);
    });

    it('samaAlamat hanya membandingkan jalur', () => {
        expect(samaAlamat('/admin/chat?tab=menunggu', '/admin/chat')).toBe(true);
        expect(samaAlamat('/admin/pengaturan#sla', '/admin/pengaturan?x=1')).toBe(true);
        expect(samaAlamat('/admin/chat', '/admin/rujukan')).toBe(false);
    });

    it('alamatMulai: mulai bila ada, halaman teks sebagai cadangan, null bila pola tanpa mulai', () => {
        expect(alamatMulai(tur('F-A'))).toBe('/lacak');
        expect(alamatMulai(tur('F-A', { mulai: '/admin/pengaturan#sla', halaman: '/admin/pengaturan' }))).toBe('/admin/pengaturan#sla');
        expect(alamatMulai(tur('F-A', { halaman: /^\/admin\// }))).toBeNull();
        expect(alamatMulai(tur('F-A', { halaman: /^\/admin\//, mulai: '/admin/matriks' }))).toBe('/admin/matriks');
        expect(alamatMulai(tur('F-A', { mulai: null }))).toBeNull();
    });
});

describe('pemilihan tur per konteks', () => {
    const daftar: Tur[] = [
        tur('F-LACAK-01', { halaman: '/lacak', untuk: (c) => c.peran === 'tamu' || c.peran === 'warga' }),
        tur('S-ADMIN-SUPER', { jenis: 'sambutan', otomatis: true, halaman: /^\/admin(\/|$)/, untuk: (c) => c.peran === 'super_admin' }),
        tur('S-ADMIN-LAYANAN', {
            jenis: 'sambutan',
            otomatis: true,
            halaman: /^\/admin(\/|$)/,
            untuk: (c) => c.peran === 'admin' && c.boleh('disposisi', 'kelola'),
        }),
        tur('F-TIKET-01', { halaman: '/admin/tiket', untuk: (c) => c.boleh('tiket') }),
        tur('K-TIKET-01', { jenis: 'kasus', halaman: '/admin/tiket', untuk: (c) => c.boleh('tiket', 'kelola') }),
        tur('T-TIKET-01', {
            jenis: 'tips',
            halaman: '/admin/tiket',
            untuk: (c) => c.boleh('tiket'),
            langkah: [langkah('Tip', { sorot: 'tiket.cari' })],
        }),
    ];
    const kode = (t: Tur[]) => t.map((x) => x.kode);

    it('tiap persona hanya melihat turnya sendiri', () => {
        expect(kode(turUntuk(daftar, tamu))).toEqual(['F-LACAK-01']);
        expect(kode(turUntuk(daftar, warga))).toEqual(['F-LACAK-01']);
        expect(kode(turUntuk(daftar, superAdmin))).toEqual(['S-ADMIN-SUPER', 'F-TIKET-01', 'K-TIKET-01', 'T-TIKET-01']);
        expect(kode(turUntuk(daftar, petugasLayanan))).toEqual(['S-ADMIN-LAYANAN', 'F-TIKET-01', 'K-TIKET-01', 'T-TIKET-01']);
        expect(kode(turUntuk(daftar, petugasUnit))).toEqual(['F-TIKET-01', 'T-TIKET-01']);
    });

    it('per halaman: hanya yang halamannya cocok', () => {
        expect(kode(turDiHalaman(daftar, petugasLayanan, '/admin/tiket?status=baru'))).toEqual([
            'S-ADMIN-LAYANAN',
            'F-TIKET-01',
            'K-TIKET-01',
            'T-TIKET-01',
        ]);
        expect(kode(turDiHalaman(daftar, petugasLayanan, '/admin/rujukan'))).toEqual(['S-ADMIN-LAYANAN']);
        expect(kode(turDiHalaman(daftar, petugasLayanan, '/lacak'))).toEqual([]);
    });

    it('tur rusak atau `untuk` yang melempar galat dibuang, tidak menjatuhkan', () => {
        const rusak = [
            null,
            {},
            { ...tur('F-X'), langkah: [] },
            { ...tur('F-Y'), langkah: [{ judul: 'tanpa teks' }] },
            tur('F-Z', {
                untuk: () => {
                    throw new Error('galat isi');
                },
            }),
            tur('F-OK'),
        ] as unknown as Tur[];
        expect(rusak.map((t) => turSah(t))).toEqual([false, false, false, false, true, true]);
        expect(kode(turUntuk(rusak, tamu))).toEqual(['F-OK']);
    });

    it('bawaan tawarkan: ya untuk fitur, tidak untuk lainnya; sambutan otomatis ditawarkan ke tamu', () => {
        expect(ditawarkan(tur('F-A'), tamu)).toBe(true);
        expect(ditawarkan(tur('F-A', { tawarkan: false }), tamu)).toBe(false);
        expect(ditawarkan(tur('K-A', { jenis: 'kasus' }), tamu)).toBe(false);
        expect(ditawarkan(tur('K-A', { jenis: 'kasus', tawarkan: true }), tamu)).toBe(true);
        expect(ditawarkan(tur('S-A', { jenis: 'sambutan' }), tamu)).toBe(false);
        expect(ditawarkan(tur('S-A', { jenis: 'sambutan', otomatis: true }), tamu)).toBe(true);
        expect(ditawarkan(tur('S-A', { jenis: 'sambutan', otomatis: true }), warga)).toBe(false);
        expect(ditawarkan(tur('T-A', { jenis: 'tips', tawarkan: true }), tamu)).toBe(false);
    });

    it('otomatis: hanya pengguna masuk, hanya sekali (versi berapa pun)', () => {
        const diHalaman = turDiHalaman(daftar, superAdmin, '/admin/matriks');
        expect(pilihOtomatis(diHalaman, superAdmin, {})?.kode).toBe('S-ADMIN-SUPER');
        expect(pilihOtomatis(diHalaman, superAdmin, { 'S-ADMIN-SUPER': { status: 'berjalan', versi: 1, langkah: 2 } })).toBeNull();
        expect(pilihOtomatis(diHalaman, superAdmin, { 'S-ADMIN-SUPER': { status: 'selesai', versi: 0, langkah: 2 } })).toBeNull();
        const sambutanTamu = [tur('S-TAMU', { jenis: 'sambutan', otomatis: true, halaman: '/' })];
        expect(pilihOtomatis(sambutanTamu, tamu, {})).toBeNull();
        expect(pilihTawaran(sambutanTamu, tamu, {}, [])?.kode).toBe('S-TAMU');
    });

    it('tawaran: satu tur, belum selesai atau dilewati, belum ditunda', () => {
        const diHalaman = turDiHalaman(daftar, petugasLayanan, '/admin/tiket');
        expect(pilihTawaran(diHalaman, petugasLayanan, {}, [])?.kode).toBe('F-TIKET-01');
        expect(pilihTawaran(diHalaman, petugasLayanan, { 'F-TIKET-01': { status: 'berjalan', versi: 1, langkah: 1 } }, [])?.kode).toBe('F-TIKET-01');
        expect(pilihTawaran(diHalaman, petugasLayanan, { 'F-TIKET-01': { status: 'selesai', versi: 1, langkah: 1 } }, [])).toBeNull();
        expect(pilihTawaran(diHalaman, petugasLayanan, { 'F-TIKET-01': { status: 'dilewati', versi: 1, langkah: 0 } }, [])).toBeNull();
        expect(pilihTawaran(diHalaman, petugasLayanan, {}, ['F-TIKET-01'])).toBeNull();
        // Versi naik tidak membuat tur selesai ditawarkan lagi.
        const naik = diHalaman.map((t) => (t.kode === 'F-TIKET-01' ? { ...t, versi: 3 } : t));
        expect(pilihTawaran(naik, petugasLayanan, { 'F-TIKET-01': { status: 'selesai', versi: 1, langkah: 1 } }, [])).toBeNull();
    });

    it('tips: sekali, hanya bila elemennya terlihat', () => {
        const diHalaman = turDiHalaman(daftar, petugasLayanan, '/admin/tiket');
        expect(pilihTips(diHalaman, {}, () => true, petugasLayanan)?.kode).toBe('T-TIKET-01');
        expect(pilihTips(diHalaman, {}, () => false, petugasLayanan)).toBeNull();
        expect(pilihTips(diHalaman, { 'T-TIKET-01': { status: 'berjalan', versi: 1, langkah: 0 } }, () => true, petugasLayanan)).toBeNull();
    });
});

describe('susunLangkah', () => {
    const hp = (c: KonteksTur): KonteksTur => ({ ...c, layar: 'hp' });
    const judul = (t: Tur, c: KonteksTur, opsi?: Parameters<typeof susunLangkah>[2]) => susunLangkah(t, c, opsi).map((l) => l.langkah.judul);

    it('membuang langkah yang syaratnya tidak terpenuhi dan menyimpan indeks asal', () => {
        const t = tur('F-A', {
            langkah: [
                langkah('Daftar', { sorot: 'tiket.tabel' }),
                langkah('Ubah status', { sorot: 'tiket.status', syarat: (c) => c.boleh('tiket', 'kelola') }),
                langkah('Hanya unit', { syarat: (c) => c.cakupanTiket === 'unit' }),
                langkah('Akhir'),
            ],
        });
        expect(judul(t, petugasLayanan)).toEqual(['Daftar', 'Ubah status', 'Akhir']);
        expect(judul(t, petugasUnit)).toEqual(['Daftar', 'Hanya unit', 'Akhir']);
        expect(susunLangkah(t, petugasUnit).map((l) => l.asal)).toEqual([0, 2, 3]);
    });

    it('syarat yang melempar galat dianggap tidak terpenuhi', () => {
        const t = tur('F-A', {
            langkah: [
                langkah('A'),
                langkah('B', {
                    syarat: () => {
                        throw new Error('galat');
                    },
                }),
            ],
        });
        expect(judul(t, tamu)).toEqual(['A']);
    });

    it('aturan hp: lewati, ganti sorot, atau sama', () => {
        const t = tur('F-A', {
            langkah: [
                langkah('Menu', { sorot: 'menu.tiket', hp: 'lewati' }),
                langkah('Tabel', { sorot: 'tiket.tabel', hp: { sorot: 'tiket.kartu' } }),
                langkah('Cari', { sorot: 'tiket.cari', hp: 'sama' }),
            ],
        });
        expect(susunLangkah(t, petugasLayanan).map((l) => l.sorot)).toEqual(['menu.tiket', 'tiket.tabel', 'tiket.cari']);
        expect(susunLangkah(t, hp(petugasLayanan)).map((l) => l.sorot)).toEqual(['tiket.kartu', 'tiket.cari']);
    });

    it('opsional: dibuang bila elemennya tidak terlihat di halaman ini', () => {
        const t = tur('F-A', {
            halaman: '/admin/tiket',
            langkah: [
                langkah('Tabel', { sorot: 'tiket.tabel' }),
                langkah('Baris', { sorot: 'tiket.baris-pertama', opsional: true }),
                langkah('Akhir'),
            ],
        });
        const ada = (s: string) => s !== 'tiket.baris-pertama';
        expect(judul(t, petugasLayanan, { url: '/admin/tiket', terlihat: ada })).toEqual(['Tabel', 'Akhir']);
        expect(judul(t, petugasLayanan, { url: '/admin/tiket', terlihat: () => true })).toEqual(['Tabel', 'Baris', 'Akhir']);
        // Tanpa pemeriksa elemen (mis. di Pusat Panduan) langkah opsional tetap dihitung.
        expect(judul(t, petugasLayanan)).toEqual(['Tabel', 'Baris', 'Akhir']);
        // Langkah wajib tetap ada walau elemennya tidak terlihat (tampil di tengah layar).
        expect(judul(t, petugasLayanan, { url: '/admin/tiket', terlihat: () => false })).toEqual(['Tabel', 'Akhir']);
    });

    it('opsional diperiksa terhadap sorot yang berlaku di layar ini (hp.sorot di HP)', () => {
        const t = tur('F-A', {
            halaman: '/admin/tiket',
            langkah: [langkah('Baris', { sorot: 'tiket.baris-pertama', hp: { sorot: 'tiket.kartu-pertama' }, opsional: true }), langkah('Akhir')],
        });
        const hanyaKartu = (s: string) => s === 'tiket.kartu-pertama';
        expect(judul(t, hp(petugasLayanan), { url: '/admin/tiket', terlihat: hanyaKartu })).toEqual(['Baris', 'Akhir']);
        expect(judul(t, petugasLayanan, { url: '/admin/tiket', terlihat: hanyaKartu })).toEqual(['Akhir']);
    });

    it('langkah pertama opsional yang tidak ada: tur mulai dari langkah berikutnya', () => {
        const t = tur('F-A', {
            halaman: '/admin/chat',
            langkah: [
                langkah('Pilih dulu', { sorot: 'pesan.kosong', opsional: true }),
                langkah('Daftar', { sorot: 'pesan.daftar' }),
                langkah('Akhir'),
            ],
        });
        const siap = susunLangkah(t, petugasLayanan, { url: '/admin/chat', terlihat: (s) => s !== 'pesan.kosong' });
        expect(siap.map((l) => l.asal)).toEqual([1, 2]);
        expect(posisiMulai(t, siap, undefined)).toBe(0);
    });

    it('semua langkah gugur menghasilkan daftar kosong, bukan galat', () => {
        const t = tur('F-A', { langkah: [langkah('A', { syarat: () => false }), langkah('B', { sorot: 'x.b', opsional: true })] });
        expect(susunLangkah(t, tamu, { url: '/lacak', terlihat: () => false })).toEqual([]);
    });

    it('halaman langkah berlaku sampai halaman berikutnya, juga bila ditulis berulang', () => {
        const t = tur('K-A', {
            jenis: 'kasus',
            halaman: '/admin/chat',
            langkah: [
                langkah('Mulai'),
                langkah('Rujuk', { halaman: '/admin/rujukan', sorot: 'rujukan.tabel' }),
                langkah('Masih di rujukan', { halaman: '/admin/rujukan' }),
                langkah('Tetap', { sorot: 'rujukan.baris-pertama', opsional: true }),
                langkah('Kembali', { halaman: '/admin/chat' }),
            ],
        });
        const siap = susunLangkah(t, petugasLayanan, { url: '/admin/chat', terlihat: () => false });
        expect(siap.map((l) => l.halaman)).toEqual([null, '/admin/rujukan', '/admin/rujukan', '/admin/rujukan', '/admin/chat']);
        // Langkah opsional di halaman lain belum bisa diperiksa, jadi tetap ada.
        expect(siap).toHaveLength(5);
        expect(langkahDiSini(t, siap[0], '/admin/chat?tab=menunggu')).toBe(true);
        expect(langkahDiSini(t, siap[1], '/admin/chat')).toBe(false);
        expect(langkahDiSini(t, siap[1], '/admin/rujukan')).toBe(true);
        expect(langkahDiSini(t, siap[2], '/admin/rujukan?status=baru')).toBe(true);
        expect(langkahDiSini(t, siap[0], '/admin/rujukan')).toBe(false);
    });

    it('halaman dari langkah yang gugur tetap diwarisi langkah sesudahnya', () => {
        const t = tur('K-A', {
            halaman: '/admin/chat',
            langkah: [langkah('Mulai'), langkah('Pindah', { halaman: '/admin/rujukan', syarat: () => false }), langkah('Di rujukan')],
        });
        expect(susunLangkah(t, petugasLayanan).map((l) => [l.langkah.judul, l.halaman])).toEqual([
            ['Mulai', null],
            ['Di rujukan', '/admin/rujukan'],
        ]);
    });
});

describe('progres', () => {
    const t = tur('F-A', { versi: 2, langkah: [langkah('A'), langkah('B', { syarat: () => false }), langkah('C'), langkah('D')] });
    const siap = susunLangkah(t, tamu);

    it('posisi untuk indeks asal: langkah itu atau yang terdekat sesudahnya', () => {
        expect(siap.map((l) => l.asal)).toEqual([0, 2, 3]);
        expect(posisiUntukAsal(siap, 0)).toBe(0);
        expect(posisiUntukAsal(siap, 1)).toBe(1);
        expect(posisiUntukAsal(siap, 3)).toBe(2);
        expect(posisiUntukAsal(siap, 99)).toBe(2);
        expect(posisiUntukAsal([], 3)).toBe(0);
    });

    it('mulai: lanjut hanya bila berjalan di versi yang sama', () => {
        expect(posisiMulai(t, siap, undefined)).toBe(0);
        expect(posisiMulai(t, siap, { status: 'berjalan', versi: 2, langkah: 2 })).toBe(1);
        expect(posisiMulai(t, siap, { status: 'berjalan', versi: 1, langkah: 2 })).toBe(0);
        expect(posisiMulai(t, siap, { status: 'selesai', versi: 2, langkah: 3 })).toBe(0);
    });

    it('catatan lokal menimpa data server; data rusak dibuang', () => {
        const server = bersihkanProgres({
            'F-A': { status: 'berjalan', versi: 1, langkah: 1 },
            'F-B': { status: 'selesai', versi: '2', langkah: '4' },
            'F-C': { status: 'tamat', versi: 1, langkah: 0 },
            'F-D': null,
            'F-E': { status: 'dilewati', versi: -3, langkah: -1 },
        });
        expect(server).toEqual({
            'F-A': { status: 'berjalan', versi: 1, langkah: 1 },
            'F-B': { status: 'selesai', versi: 2, langkah: 4 },
            'F-E': { status: 'dilewati', versi: 1, langkah: 0 },
        });
        expect(bersihkanProgres(null)).toEqual({});
        expect(bersihkanProgres([1, 2])).toEqual({});
        expect(bersihkanProgres('x')).toEqual({});

        const gabung = gabungProgres(server, { 'F-A': { status: 'selesai', versi: 1, langkah: 3 } });
        expect(gabung['F-A']).toEqual({ status: 'selesai', versi: 1, langkah: 3 });
        expect(gabung['F-B'].status).toBe('selesai');
        expect(gabungProgres(null, null)).toEqual({});
    });

    it('status dan tanda "Diperbarui" bila versi tersimpan lebih rendah', () => {
        expect(labelKeadaan(keadaanTur(t, undefined))).toBe('Belum');
        expect(labelKeadaan(keadaanTur(t, { status: 'selesai', versi: 2, langkah: 3 }))).toBe('Selesai');
        expect(labelKeadaan(keadaanTur(t, { status: 'dilewati', versi: 2, langkah: 0 }))).toBe('Dilewati');
        expect(labelKeadaan(keadaanTur(t, { status: 'berjalan', versi: 2, langkah: 2 }), 2)).toBe('Berjalan, langkah 2');
        expect(labelKeadaan(keadaanTur(t, { status: 'selesai', versi: 1, langkah: 3 }))).toBe('Diperbarui');
        expect(labelKeadaan(keadaanTur(t, { status: 'dilewati', versi: 1, langkah: 0 }))).toBe('Diperbarui');
        expect(keadaanTur(t, { status: 'selesai', versi: 3, langkah: 3 }).diperbarui).toBe(false);
    });
});

describe('Pusat Panduan', () => {
    const daftar: Tur[] = [
        tur('S-ADMIN', { jenis: 'sambutan', halaman: /^\/admin(\/|$)/, kelompok: 'Sambutan' }),
        tur('F-TIKET-01', { halaman: '/admin/tiket', kelompok: 'Manajemen Tiket' }),
        tur('F-TIKET-02', { halaman: /^\/admin\/tiket\/[^/]+$/, mulai: null, petunjukBuka: 'Buka salah satu tiket.', kelompok: 'Manajemen Tiket' }),
        tur('F-PESAN-01', { halaman: '/admin/chat', kelompok: 'Pesan Masuk' }),
        tur('K-TIKET-01', { jenis: 'kasus', halaman: '/admin/tiket', kelompok: 'Manajemen Tiket' }),
        tur('T-TIKET-01', { jenis: 'tips', halaman: '/admin/tiket', langkah: [langkah('Tip', { sorot: 'tiket.cari' })] }),
        tur('F-KOSONG', { halaman: '/admin/tiket', kelompok: 'Manajemen Tiket', langkah: [langkah('A', { syarat: () => false })] }),
        tur('F-WARGA', { halaman: '/portal-warga', untuk: (c) => c.peran === 'warga', kelompok: 'Portal Warga' }),
    ];

    it('urutan: Mulai di sini, Halaman ini, per kelompok, Contoh kasus; tips dan tur kosong tidak ikut', () => {
        const bagian = bagianPusat(daftar, petugasLayanan, '/admin/tiket');
        expect(bagian.map((b) => [b.judul, b.tur.map((t) => t.kode)])).toEqual([
            ['Mulai di sini', ['S-ADMIN']],
            ['Halaman ini', ['F-TIKET-01', 'K-TIKET-01']],
            ['Manajemen Tiket', ['F-TIKET-01', 'F-TIKET-02']],
            ['Pesan Masuk', ['F-PESAN-01']],
            ['Contoh kasus', ['K-TIKET-01']],
        ]);
    });

    it('bagian tanpa isi tidak ditampilkan; konteks lain mendapat daftarnya sendiri', () => {
        expect(bagianPusat(daftar, petugasLayanan, '/admin/rujukan').map((b) => b.judul)).toEqual([
            'Mulai di sini',
            'Manajemen Tiket',
            'Pesan Masuk',
            'Contoh kasus',
        ]);
        expect(
            bagianPusat(
                daftar.filter((t) => t.kode === 'F-WARGA'),
                tamu,
                '/',
            ),
        ).toEqual([]);
    });

    it('pencarian di judul, ringkasan, dan kelompok', () => {
        expect(cariTur(daftar, 'pesan').map((t) => t.kode)).toEqual(['F-PESAN-01']);
        expect(cariTur(daftar, '  ')).toHaveLength(daftar.length);
        expect(cariTur(daftar, 'tidak ada')).toEqual([]);
    });
});
