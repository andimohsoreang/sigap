import { useCallback, useSyncExternalStore } from 'react';

import { EN } from '@/lib/i18n-en';

/**
 * Bahasa halaman publik (ID/EN). Kunci terjemahan = teks Indonesia aslinya,
 * jadi teks yang belum diterjemahkan tetap tampil dalam bahasa Indonesia.
 * Pilihan disimpan di localStorage `cc-lang` (pola sama dengan `cc-theme`).
 * Panel admin, isi artikel, dan pesan dari server tetap bahasa Indonesia.
 */
export type Lang = 'id' | 'en';

export const LANG_KEY = 'cc-lang';

const listeners = new Set<() => void>();

/** Panel admin & portal warga selalu bahasa Indonesia. */
const SELALU_ID = /^\/(admin|portal-warga)(\/|$)/;

function read(): Lang {
    try {
        if (SELALU_ID.test(window.location.pathname)) return 'id';
        return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'id';
    } catch {
        return 'id';
    }
}

export function setLang(lang: Lang): void {
    try {
        localStorage.setItem(LANG_KEY, lang);
    } catch {
        // Mode privat: pilihan berlaku sampai halaman ditutup.
    }
    document.documentElement.lang = lang;
    listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => e.key === LANG_KEY && cb();
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
    };
}

/** Ganti `{nama}` dengan nilai. */
function fill(text: string, vars?: Record<string, string | number>): string {
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Terjemahkan teks Indonesia ke bahasa aktif (tanpa hook, untuk pemakaian di luar komponen). */
export function translate(lang: Lang, id: string, vars?: Record<string, string | number>): string {
    return fill(lang === 'en' ? (EN[id] ?? id) : id, vars);
}

export function useLang() {
    // Render server selalu ID; setelah hidrasi berpindah ke pilihan pengguna.
    const lang = useSyncExternalStore(subscribe, read, () => 'id' as Lang);
    const t = useCallback((id: string, vars?: Record<string, string | number>) => translate(lang, id, vars), [lang]);

    return { lang, setLang, t };
}

/** Format angka sesuai bahasa aktif (1.234 vs 1,234). */
export function numberLocale(lang: Lang): string {
    return lang === 'en' ? 'en-US' : 'id-ID';
}
