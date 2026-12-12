import { router } from '@inertiajs/react';
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';

import type { PropsBersama } from './logika';
import type { Tur } from './types';

/**
 * Pintu masuk tur interaktif (docs/tur-interaktif/SPEC-TUR.md). Dipasang sekali
 * di app.tsx, di luar halaman Inertia, supaya tur bertahan saat pindah halaman.
 *
 * Berkas ini sengaja kecil: mesin (sorotan, popover, Pusat Panduan) dan isi tur
 * dimuat belakangan saat peramban senggang, jadi tidak membebani muatan pertama.
 * Saat diam, satu-satunya pendengar adalah `navigate` milik Inertia.
 */

export type HalamanTur = { url: string; props: PropsBersama };

export type PerintahTur = { id: number; jenis: 'pusat' } | { id: number; jenis: 'mulai'; kode: string };

export type PropsMesin = {
    daftar: Tur[];
    halaman: HalamanTur;
    perintah: PerintahTur | null;
};

type NilaiTur = {
    /** Buka Pusat Panduan. */
    bukaPusat: () => void;
    /** Mulai tur dengan kode ini (pindah halaman dulu bila perlu). */
    mulai: (kode: string) => void;
};

const KonteksTurReact = createContext<NilaiTur>({ bukaPusat: () => undefined, mulai: () => undefined });

/** Dipakai tombol "Panduan" di layout. Aman dipanggil tanpa provider (tidak melakukan apa-apa). */
export function useTur(): NilaiTur {
    return useContext(KonteksTurReact);
}

type Muatan = { Mesin: ComponentType<PropsMesin>; daftar: Tur[] };

let janjiMuatan: Promise<Muatan> | null = null;

function muatMesin(): Promise<Muatan> {
    janjiMuatan ??= Promise.all([import('./mesin'), import('./daftar')]).then(([mesin, isi]) => ({
        Mesin: mesin.default,
        daftar: Array.isArray(isi.SEMUA_TUR) ? isi.SEMUA_TUR : [],
    }));
    janjiMuatan.catch(() => {
        janjiMuatan = null;
    });
    return janjiMuatan;
}

/** Galat di mesin tur tidak boleh menjatuhkan halaman: lapisan tur ditutup, halaman tetap jalan. */
class BatasGalat extends Component<{ children: ReactNode; kunci: string; onGalat: () => void }, { galat: boolean }> {
    state = { galat: false };

    static getDerivedStateFromError() {
        return { galat: true };
    }

    componentDidCatch(galat: unknown) {
        console.warn('[Contact Center] Panduan interaktif ditutup karena galat:', galat);
        // Tur yang rusak tidak boleh dilanjutkan lagi di halaman berikutnya.
        try {
            window.sessionStorage.removeItem('cc-tur-aktif');
        } catch {
            /* abaikan */
        }
        this.props.onGalat();
    }

    componentDidUpdate(sebelum: { kunci: string }) {
        // Halaman berikutnya mencoba lagi dari keadaan bersih.
        if (this.state.galat && sebelum.kunci !== this.props.kunci) this.setState({ galat: false });
    }

    render() {
        return this.state.galat ? null : this.props.children;
    }
}

export function TurProvider({ initialPage, children }: { initialPage: { url: string; props: unknown }; children: ReactNode }) {
    const [halaman, setHalaman] = useState<HalamanTur>(() => ({ url: initialPage?.url ?? '/', props: (initialPage?.props ?? {}) as PropsBersama }));
    const [muatan, setMuatan] = useState<Muatan | null>(null);
    const [perintah, setPerintah] = useState<PerintahTur | null>(null);
    const nomor = useRef(0);

    useEffect(
        () =>
            router.on('navigate', (e) => {
                const page = e.detail.page;
                setHalaman({ url: page.url, props: page.props as PropsBersama });
            }),
        [],
    );

    const muat = useCallback(() => {
        void muatMesin()
            .then(setMuatan)
            .catch((galat) => console.warn('[Contact Center] Panduan interaktif gagal dimuat:', galat));
    }, []);

    // Muat mesin saat peramban senggang (sekali per muatan halaman penuh).
    useEffect(() => {
        const w = window as Window & {
            requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
            cancelIdleCallback?: (id: number) => void;
        };
        if (typeof w.requestIdleCallback === 'function') {
            const id = w.requestIdleCallback(muat, { timeout: 3000 });
            return () => w.cancelIdleCallback?.(id);
        }
        const id = window.setTimeout(muat, 800);
        return () => window.clearTimeout(id);
    }, [muat]);

    const nilai = useMemo<NilaiTur>(
        () => ({
            bukaPusat: () => {
                setPerintah({ id: ++nomor.current, jenis: 'pusat' });
                muat();
            },
            mulai: (kode: string) => {
                setPerintah({ id: ++nomor.current, jenis: 'mulai', kode });
                muat();
            },
        }),
        [muat],
    );

    return (
        <KonteksTurReact.Provider value={nilai}>
            {children}
            {muatan && (
                <BatasGalat kunci={halaman.url} onGalat={() => setPerintah(null)}>
                    <muatan.Mesin daftar={muatan.daftar} halaman={halaman} perintah={perintah} />
                </BatasGalat>
            )}
        </KonteksTurReact.Provider>
    );
}
