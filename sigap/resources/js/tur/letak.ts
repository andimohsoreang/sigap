import type { Kotak } from './dom';

/** Hitungan letak popover dan lubang sorotan (murni, tanpa DOM). */

export type Ukuran = { width: number; height: number };
export type Sisi = 'bawah' | 'atas' | 'kanan' | 'kiri' | 'dalam' | 'tengah';
export type Letak = { left: number; top: number; sisi: Sisi };

const jepit = (nilai: number, min: number, maks: number) => Math.max(min, Math.min(nilai, Math.max(min, maks)));

/** Lubang sorotan: kotak elemen ditambah jarak napas, tidak keluar dari layar. */
export function kotakLubang(target: Kotak, layar: Ukuran, napas = 6, tepi = 4): Kotak {
    const left = Math.max(tepi, target.left - napas);
    const top = Math.max(tepi, target.top - napas);
    const right = Math.min(layar.width - tepi, target.left + target.width + napas);
    const bottom = Math.min(layar.height - tepi, target.top + target.height + napas);
    return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/**
 * Letak popover di samping target: bawah, atas, kanan, lalu kiri, mana yang muat lebih dulu.
 * Bila tidak ada sisi yang muat (target hampir selayar), popover diletakkan di dalam
 * layar bagian bawah. Tanpa target: di tengah layar.
 */
export function letakPopover(target: Kotak | null, ukuran: Ukuran, layar: Ukuran, jarak = 14, tepi = 12): Letak {
    const maksKiri = layar.width - ukuran.width - tepi;
    const maksAtas = layar.height - ukuran.height - tepi;
    if (!target) {
        return {
            left: jepit((layar.width - ukuran.width) / 2, tepi, maksKiri),
            top: jepit((layar.height - ukuran.height) / 2, tepi, maksAtas),
            sisi: 'tengah',
        };
    }

    const kanan = target.left + target.width;
    const bawah = target.top + target.height;
    const tengahX = target.left + target.width / 2;
    const tengahY = jepit(target.top, 0, layar.height) / 2 + jepit(bawah, 0, layar.height) / 2;

    const ruang: Record<'bawah' | 'atas' | 'kanan' | 'kiri', number> = {
        bawah: layar.height - bawah - jarak - tepi,
        atas: target.top - jarak - tepi,
        kanan: layar.width - kanan - jarak - tepi,
        kiri: target.left - jarak - tepi,
    };
    const muat = (sisi: keyof typeof ruang) => ruang[sisi] >= (sisi === 'bawah' || sisi === 'atas' ? ukuran.height : ukuran.width);
    const sisi = (['bawah', 'atas', 'kanan', 'kiri'] as const).find(muat);

    switch (sisi) {
        case 'bawah':
            return { left: jepit(tengahX - ukuran.width / 2, tepi, maksKiri), top: bawah + jarak, sisi };
        case 'atas':
            return { left: jepit(tengahX - ukuran.width / 2, tepi, maksKiri), top: target.top - jarak - ukuran.height, sisi };
        case 'kanan':
            return { left: kanan + jarak, top: jepit(tengahY - ukuran.height / 2, tepi, maksAtas), sisi };
        case 'kiri':
            return { left: target.left - jarak - ukuran.width, top: jepit(tengahY - ukuran.height / 2, tepi, maksAtas), sisi };
        default:
            return { left: jepit(tengahX - ukuran.width / 2, tepi, maksKiri), top: jepit(maksAtas, tepi, maksAtas), sisi: 'dalam' };
    }
}

/**
 * Di HP popover berupa lembar. Bawaan di bawah; pindah ke atas hanya bila lembar
 * akan menutupi target dan target memang berada di paruh bawah layar.
 */
export function sisiLembar(target: Kotak | null, tinggiLembar: number, tinggiLayar: number): 'bawah' | 'atas' {
    if (!target) return 'bawah';
    const bawah = target.top + target.height;
    const tertutup = bawah > tinggiLayar - tinggiLembar - 8;
    const diParuhBawah = target.top + target.height / 2 > tinggiLayar / 2;
    return tertutup && diParuhBawah ? 'atas' : 'bawah';
}
