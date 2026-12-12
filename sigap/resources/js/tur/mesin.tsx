import { router } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { adaDialogTerbuka, adaPintuPanduan, cariSorot, chatMembawaPertanyaan, fokusDiIsian } from './dom';
import { KartuInfo, KartuJeda, KartuTawaran, Tips, TombolCadangan } from './kartu';
import LapisanTur from './lapisan-tur';
import {
    alamatMulai,
    bersihkanProgres,
    buatKonteks,
    cocokHalaman,
    gabungProgres,
    langkahDiSini,
    namaJalur,
    pilihOtomatis,
    pilihTawaran,
    pilihTips,
    posisiMulai,
    posisiUntukAsal,
    susunLangkah,
    turDiHalaman,
    turUntuk,
    type LangkahSiap,
    type PetaProgres,
    type ProgresTur,
    type StatusTur,
} from './logika';
import type { PropsMesin } from './penyedia';
import { bacaAktif, bacaNanti, bacaProgresLokal, kirimProgres, tambahNanti, tulisAktif, tulisProgresLokal } from './penyimpanan';
import PusatPanduan from './pusat';
import type { Tur } from './types';

/**
 * Mesin tur (dimuat belakangan oleh penyedia.tsx): memutuskan apa yang tampil
 * di tiap halaman (lanjutan tur, tur sambutan otomatis, kartu tawaran, tips),
 * menjalankan tur, dan mencatat progres. Saat tidak ada yang tampil, mesin diam:
 * tanpa pendengar, pengamat, atau pewaktu.
 */

/** Jeda setelah halaman tampil sebelum menawarkan sesuatu (halaman selesai menata diri dulu). */
const JEDA_TAWARAN_MS = 900;
/** Catatan "berjalan" per langkah digabung, dikirim setelah pengguna berhenti sebentar. */
const JEDA_KIRIM_MS = 1200;

type Aktif = { tur: Tur; langkah: LangkahSiap[]; posisi: number; arah: 1 | -1 };
type Jeda = { tur: Tur; asal: number };
type Pemilik = number | 'tamu';
type Lokal = { pemilik: Pemilik; peta: PetaProgres };

const lokalAwal = (pemilik: Pemilik): Lokal => ({ pemilik, peta: pemilik === 'tamu' ? bacaProgresLokal() : {} });
const adaSorot = (sorot: string) => cariSorot(sorot) !== null;

export default function Mesin({ daftar, halaman, perintah }: PropsMesin) {
    const url = halaman.url;
    const jalur = namaJalur(url);
    const admin = jalur === '/admin' || jalur.startsWith('/admin/');
    const pengguna = halaman.props.auth?.user ?? null;
    const pemilik: Pemilik = pengguna ? (pengguna.id ?? 0) : 'tamu';

    // eslint-disable-next-line react-hooks/exhaustive-deps -- lebar layar dibaca ulang di tiap halaman
    const ctx = useMemo(() => buatKonteks(halaman.props, window.innerWidth), [halaman.props, url]);

    // Progres: dari server (pengguna masuk) ditimpa catatan sesi ini; tamu dari peramban.
    const [lokal, setLokal] = useState<Lokal>(() => lokalAwal(pemilik));
    const lokalKini = lokal.pemilik === pemilik ? lokal : lokalAwal(pemilik);
    if (lokalKini !== lokal) setLokal(lokalKini);
    const propTur = halaman.props.tur;
    const progres = useMemo(
        () => (pemilik === 'tamu' ? lokalKini.peta : gabungProgres(bersihkanProgres(propTur), lokalKini.peta)),
        [pemilik, propTur, lokalKini],
    );

    const [aktif, setAktif] = useState<Aktif | null>(null);
    const [jeda, setJeda] = useState<Jeda | null>(null);
    const [tawaran, setTawaran] = useState<Tur | null>(null);
    const [tips, setTips] = useState<Tur | null>(null);
    const [pusat, setPusat] = useState(false);
    /** Pemberitahuan singkat, mis. tur yang diminta tidak punya langkah yang bisa ditampilkan. */
    const [info, setInfo] = useState<string | null>(null);
    /** Halaman ini tidak punya tombol Pusat Panduan sendiri: mesin menyediakan tombol kecil pengganti. */
    const [tanpaTombol, setTanpaTombol] = useState(false);
    /** Kode tur yang baru saja diminta pengguna (untuk memberi tahu bila ternyata tidak bisa tampil). */
    const diminta = useRef<string | null>(null);

    // Nilai terbaru untuk dipakai di dalam pewaktu dan pengendali tanpa memicu efek ulang.
    const kini = useRef({ ctx, url, jalur, progres, aktif, pusat, pemilik, lokal: lokalKini });
    kini.current = { ctx, url, jalur, progres, aktif, pusat, pemilik, lokal: lokalKini };

    const tertunda = useRef<{ kode: string; entri: ProgresTur; pewaktu: number } | null>(null);
    const siram = useCallback(() => {
        const t = tertunda.current;
        if (!t) return;
        window.clearTimeout(t.pewaktu);
        tertunda.current = null;
        kirimProgres(t.kode, t.entri);
    }, []);
    useEffect(() => siram, [siram]);

    /** Catat progres: langsung di layar, lalu ke peramban (tamu) atau server (pengguna masuk). */
    const catat = useCallback(
        (tur: Tur, status: StatusTur, asal: number, tunda = false) => {
            const { pemilik: milik, lokal: sekarang } = kini.current;
            const entri: ProgresTur = { status, versi: tur.versi, langkah: asal };
            const peta = { ...sekarang.peta, [tur.kode]: entri };
            kini.current.lokal = { pemilik: milik, peta };
            setLokal({ pemilik: milik, peta });
            if (milik === 'tamu') {
                tulisProgresLokal(peta);
                return;
            }
            if (tertunda.current && (tertunda.current.kode !== tur.kode || !tunda)) {
                if (tertunda.current.kode === tur.kode) {
                    window.clearTimeout(tertunda.current.pewaktu);
                    tertunda.current = null;
                } else {
                    siram();
                }
            }
            if (!tunda) {
                kirimProgres(tur.kode, entri);
                return;
            }
            if (tertunda.current) window.clearTimeout(tertunda.current.pewaktu);
            tertunda.current = { kode: tur.kode, entri, pewaktu: window.setTimeout(siram, JEDA_KIRIM_MS) };
        },
        [siram],
    );

    const kabariKosong = useCallback((tur: Tur) => {
        setInfo(`Panduan "${tur.judul}" belum bisa ditampilkan karena bagian yang dijelaskan belum ada di halaman ini.`);
    }, []);

    /**
     * Tampilkan tur mulai dari langkah `asal` (null = lanjut dari progres atau dari awal).
     * Bila langkah itu ada di halaman lain: pindah ke sana bila pengguna yang meminta
     * (`sengaja`), selain itu tawarkan lewat kartu "Lanjutkan panduan?".
     */
    const buka = useCallback(
        (tur: Tur, asal: number | null, sengaja: boolean) => {
            const s = kini.current;
            const langkah = susunLangkah(tur, s.ctx, { url: s.url, terlihat: adaSorot });
            const dimintaPengguna = sengaja || diminta.current === tur.kode;
            setInfo(null);
            if (langkah.length === 0) {
                // Semua langkah gugur (syarat, layar, atau elemen opsional tidak ada): tidak ada yang ditampilkan.
                diminta.current = null;
                tulisAktif(null);
                setAktif(null);
                setJeda(null);
                if (dimintaPengguna) {
                    setPusat(false);
                    kabariKosong(tur);
                }
                return;
            }
            const posisi = asal === null ? posisiMulai(tur, langkah, s.progres[tur.kode]) : posisiUntukAsal(langkah, asal);
            const siap = langkah[posisi];
            setTawaran(null);
            setTips(null);
            setPusat(false);
            tulisAktif({ kode: tur.kode, asal: siap.asal });

            if (langkahDiSini(tur, siap, s.url)) {
                diminta.current = null;
                setJeda(null);
                setAktif({ tur, langkah, posisi, arah: 1 });
                catat(tur, 'berjalan', siap.asal);
                return;
            }
            const tujuan = siap.halaman ?? alamatMulai(tur);
            setAktif(null);
            if (sengaja && tujuan) {
                diminta.current = tur.kode;
                setJeda(null);
                router.visit(tujuan);
            } else {
                diminta.current = null;
                setJeda({ tur, asal: siap.asal });
            }
        },
        [catat, kabariKosong],
    );

    const akhiri = useCallback(
        (status: 'berjalan' | 'selesai') => {
            const a = kini.current.aktif;
            if (!a) return;
            catat(a.tur, status, a.langkah[a.posisi].asal);
            // Tur yang ditutup di tengah jalan tidak ditawarkan lagi di sesi ini.
            if (status === 'berjalan') tambahNanti(a.tur.kode);
            tulisAktif(null);
            setAktif(null);
        },
        [catat],
    );

    const ke = useCallback(
        (posisi: number, arah: 1 | -1) => {
            const s = kini.current;
            const a = s.aktif;
            if (!a || posisi < 0) return;
            if (posisi >= a.langkah.length) {
                akhiri('selesai');
                return;
            }
            const siap = a.langkah[posisi];
            tulisAktif({ kode: a.tur.kode, asal: siap.asal });
            const tujuan = siap.halaman ?? alamatMulai(a.tur);
            if (langkahDiSini(a.tur, siap, s.url) || !tujuan) {
                catat(a.tur, 'berjalan', siap.asal, true);
                setAktif({ ...a, posisi, arah });
                return;
            }
            // Langkah berikutnya ada di halaman lain: simpan, pindah, lalu lanjut setelah halaman tampil.
            catat(a.tur, 'berjalan', siap.asal);
            setAktif(null);
            router.visit(tujuan);
        },
        [akhiri, catat],
    );

    /**
     * Langkah opsional yang elemennya ternyata tidak ada: dibuang dari daftar (nomor
     * langkah ikut menyesuaikan), lalu lanjut searah perjalanan. Bila tidak ada langkah
     * yang tersisa, tur ditutup tanpa popover kosong.
     */
    const lewati = useCallback(() => {
        const s = kini.current;
        const a = s.aktif;
        if (!a) return;
        const langkah = a.langkah.filter((_, i) => i !== a.posisi);
        if (langkah.length === 0) {
            tulisAktif(null);
            setAktif(null);
            kabariKosong(a.tur);
            return;
        }
        if (a.arah === 1 && a.posisi >= langkah.length) {
            // Yang gugur langkah terakhir: tur selesai di langkah sebelumnya.
            catat(a.tur, 'selesai', langkah[langkah.length - 1].asal);
            tulisAktif(null);
            setAktif(null);
            return;
        }
        // Maju: langkah berikutnya kini menempati posisi ini. Mundur: ke posisi sebelumnya,
        // atau (bila yang gugur langkah pertama) kembali ke langkah tempat pengguna tadi berada.
        const posisi = a.arah === 1 ? a.posisi : Math.max(0, a.posisi - 1);
        const siap = langkah[posisi];
        const berikut: Aktif = { ...a, langkah, posisi };
        tulisAktif({ kode: a.tur.kode, asal: siap.asal });
        const tujuan = siap.halaman ?? alamatMulai(a.tur);
        if (langkahDiSini(a.tur, siap, s.url) || !tujuan) {
            catat(a.tur, 'berjalan', siap.asal, true);
            setAktif(berikut);
            return;
        }
        // Langkah pengganti ada di halaman lain: tampilkan dulu di sini tanpa sorotan, tombolnya yang memindahkan.
        setAktif(berikut);
    }, [catat, kabariKosong]);

    /** Pengguna menekan "Mulai" (kartu tawaran, Pusat Panduan, atau perintah dari halaman). */
    const mulai = useCallback(
        (tur: Tur) => {
            const s = kini.current;
            if (s.aktif) return;
            const p = s.progres[tur.kode];
            const lanjut = p && p.status === 'berjalan' && p.versi === tur.versi;
            const asal = lanjut ? p.langkah : 0;
            // `mulai` boleh membawa #bagian (mis. tab Pengaturan). Bila sudah di halamannya,
            // hash dipasang dulu supaya halaman berpindah bagian, baru tur dimulai.
            const hash = typeof tur.mulai === 'string' && tur.mulai.includes('#') ? tur.mulai.slice(tur.mulai.indexOf('#')) : '';
            if (hash.length > 1 && cocokHalaman(tur.halaman, s.url) && window.location.hash !== hash) {
                window.location.hash = hash;
                window.setTimeout(() => buka(tur, asal, true), 150);
                return;
            }
            buka(tur, asal, true);
        },
        [buka],
    );

    // Tiap alamat baru: lanjutkan tur yang sedang berjalan (tersimpan per tab), atau jeda bila halamannya tidak cocok.
    useEffect(() => {
        const s = kini.current;
        const tersimpan = bacaAktif();
        setInfo(null);
        if (!tersimpan) {
            diminta.current = null;
            if (s.aktif) setAktif(null);
            setJeda(null);
            return;
        }
        const a = s.aktif;
        if (a && a.tur.kode === tersimpan.kode && langkahDiSini(a.tur, a.langkah[a.posisi], url)) return;
        const tur = turUntuk(daftar, s.ctx).find((t) => t.kode === tersimpan.kode);
        if (!tur) {
            tulisAktif(null);
            setAktif(null);
            setJeda(null);
            return;
        }
        buka(tur, tersimpan.asal, false);
    }, [url, pemilik, daftar, buka]);

    // Tiap halaman baru (bukan tiap perubahan query): paling banyak satu hal ditawarkan.
    useEffect(() => {
        setTawaran(null);
        setTips(null);
        setTanpaTombol(false);
        const pewaktu = window.setTimeout(() => {
            const s = kini.current;
            setTanpaTombol(!adaPintuPanduan() && turUntuk(daftar, s.ctx).some((t) => t.jenis !== 'tips'));
            if (s.aktif || s.pusat || bacaAktif()) return;
            if (adaDialogTerbuka() || fokusDiIsian() || chatMembawaPertanyaan(s.jalur)) return;
            const diHalaman = turDiHalaman(daftar, s.ctx, s.url);
            if (diHalaman.length === 0) return;

            const otomatis = pilihOtomatis(diHalaman, s.ctx, s.progres);
            if (otomatis) {
                buka(otomatis, 0, false);
                return;
            }
            const ditawarkan = pilihTawaran(diHalaman, s.ctx, s.progres, bacaNanti());
            if (ditawarkan) {
                setTawaran(ditawarkan);
                return;
            }
            const tip = pilihTips(diHalaman, s.progres, adaSorot, s.ctx);
            if (tip) {
                setTips(tip);
                // Tips tampil sekali: dicatat begitu tampil, selesai saat "Mengerti" ditekan.
                catat(tip, 'berjalan', 0);
            }
        }, JEDA_TAWARAN_MS);
        return () => window.clearTimeout(pewaktu);
    }, [jalur, pemilik, daftar, buka, catat]);

    // Perintah dari tombol "Panduan" di layout (penyedia.tsx).
    const perintahTerakhir = useRef(0);
    useEffect(() => {
        if (!perintah || perintah.id === perintahTerakhir.current) return;
        perintahTerakhir.current = perintah.id;
        const s = kini.current;
        if (s.aktif) return;
        if (perintah.jenis === 'pusat') {
            setTawaran(null);
            setTips(null);
            setInfo(null);
            setPusat(true);
            return;
        }
        const tur = turUntuk(daftar, s.ctx).find((t) => t.kode === perintah.kode);
        if (tur) mulai(tur);
    }, [perintah, daftar, mulai]);

    const tutupTips = useCallback(() => setTips(null), []);

    const tombolCadangan = tanpaTombol ? (
        <TombolCadangan
            onBuka={() => {
                setTawaran(null);
                setTips(null);
                setInfo(null);
                setPusat(true);
            }}
        />
    ) : null;

    if (aktif) {
        const berikut = aktif.langkah[aktif.posisi + 1];
        const labelLanjut = !berikut ? 'Selesai' : langkahDiSini(aktif.tur, berikut, url) ? 'Lanjut' : 'Buka halaman';
        return (
            <LapisanTur
                key={aktif.tur.kode}
                judulTur={aktif.tur.judul}
                langkah={aktif.langkah}
                posisi={aktif.posisi}
                labelLanjut={labelLanjut}
                onLanjut={() => ke(aktif.posisi + 1, 1)}
                onKembali={() => ke(aktif.posisi - 1, -1)}
                onTutup={() => akhiri('berjalan')}
                onLewati={lewati}
            />
        );
    }

    if (pusat) {
        return (
            <PusatPanduan
                daftar={daftar}
                ctx={ctx}
                url={url}
                progres={progres}
                onTutup={() => setPusat(false)}
                onMulai={(tur) => {
                    // Lembar ditutup dulu; tur dimulai setelah lembar benar-benar hilang dari halaman.
                    setPusat(false);
                    window.setTimeout(() => mulai(tur), 80);
                }}
            />
        );
    }

    if (info) {
        return (
            <>
                {tombolCadangan}
                <KartuInfo admin={admin} teks={info} onTutup={() => setInfo(null)} />
            </>
        );
    }

    if (jeda) {
        const langkah = susunLangkah(jeda.tur, ctx);
        const siap = langkah[posisiUntukAsal(langkah, jeda.asal)];
        const bisaLanjut = Boolean(siap) && (langkahDiSini(jeda.tur, siap, url) || (siap.halaman ?? alamatMulai(jeda.tur)) !== null);
        const tutupJeda = () => {
            catat(jeda.tur, 'berjalan', jeda.asal);
            tambahNanti(jeda.tur.kode);
            tulisAktif(null);
            setJeda(null);
        };
        return (
            <>
                {tombolCadangan}
                <KartuJeda
                    tur={jeda.tur}
                    admin={admin}
                    petunjuk={
                        bisaLanjut
                            ? null
                            : (jeda.tur.petunjukBuka ?? 'Buka kembali halaman tempat panduan ini berjalan, lalu lanjutkan dari tombol Panduan.')
                    }
                    onLanjut={() => buka(jeda.tur, jeda.asal, true)}
                    onTutup={tutupJeda}
                />
            </>
        );
    }

    if (tawaran) {
        const p = progres[tawaran.kode];
        return (
            <>
                {tombolCadangan}
                <KartuTawaran
                    tur={tawaran}
                    admin={admin}
                    berjalan={p?.status === 'berjalan' && p.versi === tawaran.versi}
                    onMulai={() => mulai(tawaran)}
                    onNanti={() => {
                        tambahNanti(tawaran.kode);
                        setTawaran(null);
                    }}
                    onJangan={() => {
                        catat(tawaran, 'dilewati', p?.langkah ?? 0);
                        setTawaran(null);
                    }}
                />
            </>
        );
    }

    if (tips) {
        const sorot = susunLangkah(tips, ctx)[0]?.sorot;
        if (!sorot) return tombolCadangan;
        return (
            <>
                {tombolCadangan}
                <Tips
                    key={tips.kode}
                    tur={tips}
                    sorot={sorot}
                    onHilang={tutupTips}
                    onMengerti={() => {
                        catat(tips, 'selesai', 0);
                        setTips(null);
                    }}
                />
            </>
        );
    }

    return tombolCadangan;
}
