import { PENDING_KEY } from '@/lib/chat-transition';

/**
 * Pembantu DOM mesin tur: mencari elemen bertanda `data-tour`, memeriksa
 * apakah terlihat, dan penjaga "jangan mengganggu" (dialog terbuka, sedang mengetik).
 */

/** Atribut di lapisan milik mesin tur sendiri, agar tidak dihitung sebagai dialog halaman. */
export const ATRIBUT_LAPISAN = 'data-tur-lapisan';

/** Elemen dianggap terlihat: punya ukuran, tidak disembunyikan, dan tidak di dalam wadah tertutup. */
export function terlihat(el: Element | null | undefined): el is HTMLElement {
    if (!el || !(el instanceof HTMLElement) || !el.isConnected) return false;
    const kotak = el.getBoundingClientRect();
    if (kotak.width <= 0 || kotak.height <= 0) return false;
    if (el.closest('[inert], [aria-hidden="true"]')) return false;
    const gaya = window.getComputedStyle(el);
    return gaya.visibility !== 'hidden' && gaya.display !== 'none';
}

/**
 * Ada jalan masuk ke Pusat Panduan yang bisa dijangkau: tombolnya terlihat, atau header/footer
 * tempatnya terlihat (baris di menu HP baru tampak setelah menu dibuka). Halaman yang
 * menyembunyikan header di HP (mis. /chat) dianggap tidak punya jalan masuk.
 */
export function adaPintuPanduan(): boolean {
    const penanda = document.querySelectorAll('[data-tour="publik.panduan"], [data-tour="admin.panduan"]');
    for (const el of Array.from(penanda)) {
        if (terlihat(el) || terlihat(el.closest('header, footer'))) return true;
    }
    return false;
}

/**
 * Elemen pertama yang terlihat dengan penanda ini. Penanda yang sama boleh ada
 * lebih dari satu kali (mis. menu samping lebar dan ciut); yang terlihat yang dipakai.
 */
export function cariSorot(sorot: string | undefined | null): HTMLElement | null {
    if (!sorot) return null;
    let calon: NodeListOf<Element>;
    try {
        calon = document.querySelectorAll(`[data-tour="${sorot.replace(/["\\]/g, '\\$&')}"]`);
    } catch {
        return null;
    }
    for (const el of calon) {
        if (terlihat(el)) return el;
    }
    return null;
}

/** Pengguna meminta tanpa gerakan: preferensi sistem atau "Hentikan animasi" (cc-a11y.motion). */
export function gerakDikurangi(): boolean {
    try {
        return document.documentElement.classList.contains('a11y-motion') || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    } catch {
        return true;
    }
}

/** Ada dialog, lembar samping, atau panel lain yang sedang terbuka (di luar lapisan tur). */
export function adaDialogTerbuka(): boolean {
    for (const el of document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) {
        if (el.closest(`[${ATRIBUT_LAPISAN}]`)) continue;
        if (el.getAttribute('data-state') === 'open') return true;
        if (el.getAttribute('data-state') === 'closed') continue;
        if (el instanceof HTMLElement && el.isConnected && window.getComputedStyle(el).display !== 'none' && !el.closest('[inert]')) return true;
    }
    return false;
}

export function elemenIsian(el: Element | null): boolean {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false;
    const jenis = (el as HTMLInputElement).type;
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'image', 'color'].includes(jenis);
}

/** Fokus sedang di kolom isian (pengguna mungkin sedang mengetik). */
export function fokusDiIsian(): boolean {
    return elemenIsian(document.activeElement);
}

/** Di `/chat`, pengunjung datang membawa pertanyaan dari Beranda: jangan ditawari apa pun. */
export function chatMembawaPertanyaan(jalur: string): boolean {
    if (jalur !== '/chat') return false;
    try {
        return Boolean(window.sessionStorage.getItem(PENDING_KEY));
    } catch {
        return false;
    }
}

const BISA_FOKUS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/** Elemen yang bisa difokus di dalam wadah (termasuk wadahnya), urut dokumen. */
export function daftarFokus(wadah: HTMLElement | null, sertakanWadah = false): HTMLElement[] {
    if (!wadah) return [];
    const hasil: HTMLElement[] = [];
    if (sertakanWadah && wadah.matches(BISA_FOKUS) && wadah.tabIndex >= 0) hasil.push(wadah);
    for (const el of wadah.querySelectorAll<HTMLElement>(BISA_FOKUS)) {
        if (el.tabIndex < 0 || el.closest('[inert]')) continue;
        hasil.push(el);
    }
    return hasil;
}

/**
 * Tunggu elemen bertanda muncul (data bisa dimuat belakangan). Memanggil
 * `ketemu` sekali saat ada, atau `habis` setelah batas waktu. Mengembalikan pembatal.
 */
export function tungguSorot(sorot: string, batasMs: number, ketemu: (el: HTMLElement) => void, habis: () => void): () => void {
    let selesai = false;
    let pengamat: MutationObserver | null = null;
    let jadwal = 0;

    const berhenti = () => {
        selesai = true;
        pengamat?.disconnect();
        window.clearTimeout(waktu);
        window.cancelAnimationFrame(jadwal);
    };
    const periksa = () => {
        if (selesai) return;
        const el = cariSorot(sorot);
        if (el) {
            berhenti();
            ketemu(el);
        }
    };
    const waktu = window.setTimeout(() => {
        if (selesai) return;
        berhenti();
        habis();
    }, batasMs);

    if (typeof MutationObserver !== 'undefined') {
        pengamat = new MutationObserver(() => {
            window.cancelAnimationFrame(jadwal);
            jadwal = window.requestAnimationFrame(periksa);
        });
        pengamat.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'inert'] });
    }
    jadwal = window.requestAnimationFrame(periksa);

    return berhenti;
}

export type Kotak = { left: number; top: number; width: number; height: number };

export function kotakElemen(el: HTMLElement): Kotak {
    const k = el.getBoundingClientRect();
    return { left: k.left, top: k.top, width: k.width, height: k.height };
}

export function kotakSama(a: Kotak | null, b: Kotak | null): boolean {
    if (!a || !b) return a === b;
    return (
        Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5
    );
}

/** Gulir elemen ke tengah layar bila belum terlihat utuh (tanpa animasi bila diminta). */
export function gulirKe(el: HTMLElement, batasAtas = 72, batasBawah = 16): void {
    const k = el.getBoundingClientRect();
    const tinggi = window.innerHeight;
    if (k.top >= batasAtas && k.bottom <= tinggi - batasBawah) return;
    if (typeof el.scrollIntoView !== 'function') return;
    const tinggiSekali = k.height > tinggi * 0.7;
    // Elemen tinggi digulir ke awalnya, dengan jarak untuk header yang menempel di atas.
    // scroll-margin tidak mengubah tata letak dan langsung dikembalikan.
    const marginLama = el.style.scrollMarginTop;
    if (tinggiSekali) el.style.scrollMarginTop = `${batasAtas + 12}px`;
    try {
        el.scrollIntoView({ block: tinggiSekali ? 'start' : 'center', inline: 'nearest', behavior: gerakDikurangi() ? 'auto' : 'smooth' });
    } catch {
        /* peramban lama tanpa opsi: biarkan di tempat */
    } finally {
        if (tinggiSekali) el.style.scrollMarginTop = marginLama;
    }
}
