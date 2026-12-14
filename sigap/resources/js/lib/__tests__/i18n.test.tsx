import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANG_KEY, setLang, translate, useLang } from '@/lib/i18n';
import { EN } from '@/lib/i18n-en';

/** Node 25 punya localStorage bawaan yang tidak lengkap; pakai tiruan di memori. */
function memoryStorage(): Storage {
    const data = new Map<string, string>();
    return {
        get length() {
            return data.size;
        },
        clear: () => data.clear(),
        getItem: (k: string) => data.get(k) ?? null,
        key: (i: number) => [...data.keys()][i] ?? null,
        removeItem: (k: string) => void data.delete(k),
        setItem: (k: string, v: string) => void data.set(k, String(v)),
    };
}

/** Semua sumber frontend sebagai teks, untuk memeriksa kunci t('…'). */
const SUMBER = import.meta.glob(['/resources/js/**/*.{ts,tsx}', '!/resources/js/**/__tests__/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
}) as Record<string, string>;

function Contoh() {
    const { t } = useLang();
    return <p>{t('Lacak Tiket')}</p>;
}

describe('i18n halaman publik', () => {
    beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
    afterEach(() => {
        act(() => setLang('id'));
        window.history.replaceState(null, '', '/');
        vi.unstubAllGlobals();
    });

    it('menerjemahkan, mengisi variabel, dan jatuh ke teks Indonesia bila belum ada terjemahan', () => {
        expect(translate('en', 'Lacak Tiket')).toBe('Track Ticket');
        expect(translate('id', 'Lacak Tiket')).toBe('Lacak Tiket');
        expect(translate('en', 'Buka {nama}', { nama: 'PPID' })).toBe('Open PPID');
        expect(translate('en', 'Teks yang belum diterjemahkan')).toBe('Teks yang belum diterjemahkan');
    });

    it('mengganti bahasa tanpa memuat ulang dan mengingat pilihan', () => {
        render(<Contoh />);
        expect(screen.getByText('Lacak Tiket')).toBeTruthy();

        act(() => setLang('en'));
        expect(screen.getByText('Track Ticket')).toBeTruthy();
        expect(localStorage.getItem(LANG_KEY)).toBe('en');
        expect(document.documentElement.lang).toBe('en');

        act(() => setLang('id'));
        expect(screen.getByText('Lacak Tiket')).toBeTruthy();
    });

    it('panel admin dan portal warga tetap bahasa Indonesia', () => {
        localStorage.setItem(LANG_KEY, 'en');
        window.history.replaceState(null, '', '/admin/tiket');
        render(<Contoh />);
        expect(screen.getByText('Lacak Tiket')).toBeTruthy();
    });

    it("setiap t('…') di halaman publik punya terjemahan", () => {
        expect(Object.keys(SUMBER).length).toBeGreaterThan(50);
        const missing: string[] = [];
        let diperiksa = 0;
        for (const [file, src] of Object.entries(SUMBER)) {
            if (!src.includes("from '@/lib/i18n'")) continue;
            for (const m of src.matchAll(/\b(?:t|tr)\(\s*'((?:[^'\\]|\\.)*)'/g)) {
                const key = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
                diperiksa++;
                if (!(key in EN)) missing.push(`${file}: ${key}`);
            }
        }
        expect(diperiksa).toBeGreaterThan(200);
        expect(missing).toEqual([]);
    });
});
