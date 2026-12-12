import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cariSorot } from '../dom';
import type { PropsBersama } from '../logika';
import Mesin from '../mesin';
import type { PerintahTur } from '../penyedia';
import { KUNCI_AKTIF, KUNCI_NANTI, KUNCI_PROGRES } from '../penyimpanan';
import type { Langkah, Tur } from '../types';

const kunjungi = vi.hoisted(() => vi.fn());
vi.mock('@inertiajs/react', () => ({ router: { visit: kunjungi, on: () => () => undefined } }));

/** jsdom tidak menata letak: elemen dianggap berukuran kecuali bertanda data-sembunyi. */
function pasangUkuran() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const sembunyi = this.closest('[data-sembunyi]') !== null;
        const sisi = sembunyi ? 0 : 100;
        return {
            left: 50,
            top: 80,
            right: 50 + sisi,
            bottom: 80 + sisi / 2,
            width: sisi,
            height: sisi / 2,
            x: 50,
            y: 80,
            toJSON: () => ({}),
        } as DOMRect;
    });
}

function halamanDom(html: string) {
    const wadah = document.createElement('div');
    wadah.id = 'halaman';
    wadah.innerHTML = html;
    document.body.appendChild(wadah);
    return wadah;
}

const langkah = (judul: string, ubah: Partial<Langkah> = {}): Langkah => ({ judul, teks: `Penjelasan ${judul}.`, ...ubah });

function tur(kode: string, ubah: Partial<Tur> = {}): Tur {
    return {
        kode,
        jenis: 'fitur',
        judul: `Tur ${kode}`,
        ringkas: `Ringkasan ${kode}.`,
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Umum',
        untuk: () => true,
        halaman: '/lacak',
        langkah: [langkah('Satu', { sorot: 'x.satu' }), langkah('Dua', { sorot: 'x.dua' })],
        ...ubah,
    };
}

const TAMU: PropsBersama = { auth: { user: null }, assistant: { enabled: true }, tur: null };
const admin = (progres: Record<string, unknown> = {}): PropsBersama => ({
    auth: { user: { id: 7, role: 'super_admin', is_admin: true, fitur: { tiket: 'kelola' }, cakupan_tiket: 'semua' } },
    assistant: { enabled: true },
    tur: progres,
});

function pasang(daftar: Tur[], url: string, props: PropsBersama = TAMU, perintah: PerintahTur | null = null) {
    const hasil = render(<Mesin daftar={daftar} halaman={{ url, props }} perintah={perintah} />);
    return {
        ...hasil,
        ke: (urlBaru: string, propsBaru: PropsBersama = props, perintahBaru: PerintahTur | null = perintah) =>
            hasil.rerender(<Mesin daftar={daftar} halaman={{ url: urlBaru, props: propsBaru }} perintah={perintahBaru} />),
    };
}

/** Node 25 punya localStorage bawaan yang tidak lengkap; pakai tiruan di memori. */
function gudangMemori(): Storage {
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

const maju = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const popover = () => screen.getByRole('dialog');
const progresTamu = () => JSON.parse(localStorage.getItem(KUNCI_PROGRES) ?? '{}');

beforeEach(() => {
    vi.useFakeTimers();
    pasangUkuran();
    kunjungi.mockReset();
    vi.stubGlobal('localStorage', gudangMemori());
    vi.stubGlobal('sessionStorage', gudangMemori());
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response('{"ok":true}'))),
    );
    halamanDom('<button data-tour="x.satu">Satu</button><input data-tour="x.dua" aria-label="Dua" />');
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    window.location.hash = '';
});

describe('cariSorot', () => {
    it('memilih penanda yang terlihat bila ada dua (mis. kartu HP dan tabel desktop)', () => {
        halamanDom('<div data-sembunyi><p data-tour="x.ganda" id="tersembunyi">a</p></div><p data-tour="x.ganda" id="tampak">b</p>');
        expect(cariSorot('x.ganda')?.id).toBe('tampak');
    });

    it('mengabaikan elemen di dalam wadah inert atau aria-hidden, dan penanda yang tidak ada', () => {
        halamanDom('<div inert><p data-tour="x.inert">a</p></div><div aria-hidden="true"><p data-tour="x.hidden">b</p></div>');
        expect(cariSorot('x.inert')).toBeNull();
        expect(cariSorot('x.hidden')).toBeNull();
        expect(cariSorot('x.tidak-ada')).toBeNull();
        expect(cariSorot('x"]rusak')).toBeNull();
        expect(cariSorot(undefined)).toBeNull();
    });
});

describe('kartu tawaran', () => {
    it('diam sampai jeda lewat, lalu menawarkan tur fitur halaman ini', () => {
        pasang([tur('F-LACAK-01')], '/lacak');
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
        maju(1000);
        expect(screen.getByText('Tur F-LACAK-01')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Mulai' })).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('"Nanti" menyembunyikan sampai sesi berikutnya; "Jangan tampilkan lagi" menandai dilewati', () => {
        const a = pasang([tur('F-LACAK-01'), tur('F-PETA-01', { halaman: '/peta' })], '/lacak');
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Nanti' }));
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
        expect(JSON.parse(sessionStorage.getItem(KUNCI_NANTI) ?? '[]')).toEqual(['F-LACAK-01']);
        expect(progresTamu()).toEqual({});

        a.ke('/peta');
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Jangan tampilkan lagi' }));
        expect(progresTamu()['F-PETA-01']).toEqual({ status: 'dilewati', versi: 1, langkah: 0 });

        a.ke('/lacak');
        maju(1000);
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
        a.ke('/peta');
        maju(1000);
        expect(screen.queryByText('Tur F-PETA-01')).toBeNull();
    });

    it('tidak menawarkan saat dialog terbuka, fokus di kolom isian, atau chat membawa pertanyaan', () => {
        const dialog = halamanDom('<div role="dialog" data-state="open">Dialog</div>');
        const a = pasang([tur('F-LACAK-01'), tur('F-CHAT-01', { halaman: '/chat' })], '/lacak');
        maju(1000);
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
        dialog.remove();

        a.ke('/lain');
        (document.querySelector('[data-tour="x.dua"]') as HTMLInputElement).focus();
        a.ke('/lacak');
        maju(1000);
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
        (document.activeElement as HTMLElement).blur();

        sessionStorage.setItem('sigap-chat-pending', 'Bagaimana cara lapor?');
        a.ke('/chat');
        maju(1000);
        expect(screen.queryByText('Tur F-CHAT-01')).toBeNull();

        sessionStorage.removeItem('sigap-chat-pending');
        a.ke('/lain');
        a.ke('/chat');
        maju(1000);
        expect(screen.getByText('Tur F-CHAT-01')).toBeInTheDocument();
    });

    it('perubahan query di halaman yang sama bukan tampilan halaman baru', () => {
        const a = pasang([tur('F-LACAK-01')], '/lacak');
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Nanti' }));
        sessionStorage.removeItem(KUNCI_NANTI);
        a.ke('/lacak?nomor=1');
        maju(1000);
        expect(screen.queryByText('Tur F-LACAK-01')).toBeNull();
    });
});

describe('menjalankan tur', () => {
    function mulai(daftar: Tur[], url = '/lacak') {
        const a = pasang(daftar, url);
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        return a;
    }

    it('popover berisi judul tur, langkah, hitungan, dan tombol; fokus pindah ke popover', () => {
        mulai([tur('F-LACAK-01')]);
        const p = popover();
        expect(p).toHaveAttribute('aria-modal', 'true');
        expect(p).toHaveAccessibleName('Satu');
        expect(p).toHaveAccessibleDescription('Penjelasan Satu.');
        expect(within(p).getByText('Tur F-LACAK-01')).toBeInTheDocument();
        expect(within(p).getByText('Langkah 1 dari 2')).toHaveAttribute('aria-live', 'polite');
        expect(within(p).queryByRole('button', { name: 'Kembali' })).toBeNull();
        expect(within(p).getByRole('button', { name: 'Lanjut' })).toBeInTheDocument();
        expect(within(p).getByRole('button', { name: 'Tutup panduan' })).toBeInTheDocument();
        expect(document.activeElement).toBe(p);
        expect(document.querySelector('[data-tur-lubang]')).not.toBeNull();
        expect(progresTamu()['F-LACAK-01']).toEqual({ status: 'berjalan', versi: 1, langkah: 0 });
    });

    it('Lanjut, Kembali, lalu Selesai mencatat progres tamu di peramban', () => {
        mulai([tur('F-LACAK-01')]);
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        expect(popover()).toHaveAccessibleName('Dua');
        expect(screen.getByText('Langkah 2 dari 2')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
        maju(50);
        expect(popover()).toHaveAccessibleName('Satu');
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(progresTamu()['F-LACAK-01']).toEqual({ status: 'selesai', versi: 1, langkah: 1 });
        expect(sessionStorage.getItem(KUNCI_AKTIF)).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('panah kanan/kiri pindah langkah, Esc menutup dan menyimpan langkah terakhir', () => {
        mulai([tur('F-LACAK-01')]);
        fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
        maju(50);
        expect(popover()).toHaveAccessibleName('Dua');
        fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' });
        maju(50);
        expect(popover()).toHaveAccessibleName('Satu');
        fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
        maju(50);
        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(progresTamu()['F-LACAK-01']).toEqual({ status: 'berjalan', versi: 1, langkah: 1 });
        expect(JSON.parse(sessionStorage.getItem(KUNCI_NANTI) ?? '[]')).toContain('F-LACAK-01');
    });

    it('Tab berputar di dalam popover; langkah interaktif ikut menyertakan elemen yang disorot', () => {
        mulai([tur('F-LACAK-01', { langkah: [langkah('Satu', { sorot: 'x.satu' }), langkah('Dua', { sorot: 'x.dua', interaktif: true })] })]);
        const tekanTab = (shift = false) => fireEvent.keyDown(document.activeElement as Element, { key: 'Tab', shiftKey: shift });
        tekanTab();
        expect(document.activeElement).toHaveTextContent('Tutup panduan');
        tekanTab();
        expect(document.activeElement).toHaveTextContent('Lanjut');
        tekanTab();
        expect(document.activeElement).toHaveTextContent('Tutup panduan');
        tekanTab(true);
        expect(document.activeElement).toHaveTextContent('Lanjut');

        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        expect(popover()).toHaveAttribute('aria-modal', 'false');
        const isian = document.querySelector('[data-tour="x.dua"]') as HTMLInputElement;
        tekanTab(true);
        expect(document.activeElement).toBe(isian);
        // Panah di dalam kolom isian tidak memindahkan langkah.
        fireEvent.keyDown(isian, { key: 'ArrowLeft' });
        maju(50);
        expect(popover()).toHaveAccessibleName('Dua');
    });

    it('langkah pertama opsional yang elemennya tidak ada dilewati sejak awal dan nomor menyesuaikan', () => {
        mulai([
            tur('F-LACAK-01', {
                langkah: [
                    langkah('Pilih dulu', { sorot: 'x.kosong', opsional: true }),
                    langkah('Satu', { sorot: 'x.satu' }),
                    langkah('Dua', { sorot: 'x.dua' }),
                ],
            }),
        ]);
        expect(popover()).toHaveAccessibleName('Satu');
        expect(screen.getByText('Langkah 1 dari 2')).toBeInTheDocument();
        expect(progresTamu()['F-LACAK-01'].langkah).toBe(1);
    });

    it('langkah opsional yang elemennya hilang di tengah jalan dibuang saat dituju', () => {
        mulai([
            tur('F-LACAK-01', {
                langkah: [
                    langkah('Satu', { sorot: 'x.satu' }),
                    langkah('Opsional', { sorot: 'x.sementara', opsional: true }),
                    langkah('Dua', { sorot: 'x.dua' }),
                ],
            }),
        ]);
        // Saat tur dimulai elemen belum ada, jadi langkah opsional sudah gugur: 2 langkah.
        expect(screen.getByText('Langkah 1 dari 2')).toBeInTheDocument();
        cleanup();
        localStorage.clear();
        sessionStorage.clear();

        const sementara = halamanDom('<p data-tour="x.sementara">sementara</p>');
        pasang(
            [
                tur('F-LACAK-02', {
                    langkah: [
                        langkah('Satu', { sorot: 'x.satu' }),
                        langkah('Opsional', { sorot: 'x.sementara', opsional: true }),
                        langkah('Dua', { sorot: 'x.dua' }),
                    ],
                }),
            ],
            '/lacak',
        );
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        expect(screen.getByText('Langkah 1 dari 3')).toBeInTheDocument();
        sementara.remove();
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(1000);
        expect(popover()).toHaveAccessibleName('Dua');
        expect(screen.getByText('Langkah 2 dari 2')).toBeInTheDocument();
    });

    it('elemen wajib yang tidak ada: popover tetap tampil di tengah tanpa lubang', async () => {
        mulai([tur('F-LACAK-01', { langkah: [langkah('Hilang', { sorot: 'x.tidak-ada' }), langkah('Dua', { sorot: 'x.dua' })] })]);
        expect(screen.queryByRole('dialog')).toBeNull();
        maju(300);
        expect(popover()).toHaveAccessibleName('Hilang');
        expect(document.querySelector('[data-tur-lubang]')).toBeNull();
        // Elemen datang belakangan (data dimuat tertunda): sorotan menyusul.
        await act(async () => void halamanDom('<p data-tour="x.tidak-ada">muncul</p>'));
        maju(200);
        expect(document.querySelector('[data-tur-lubang]')).not.toBeNull();
    });

    it('tur yang semua langkahnya gugur tidak menampilkan popover, hanya pemberitahuan', () => {
        mulai([
            tur('F-LACAK-01', {
                langkah: [langkah('A', { sorot: 'x.kosong', opsional: true }), langkah('B', { sorot: 'x.kosong-2', opsional: true })],
            }),
        ]);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText(/belum bisa ditampilkan/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
        expect(screen.queryByText(/belum bisa ditampilkan/)).toBeNull();
    });

    it('tur dengan isi rusak tidak menjatuhkan halaman', () => {
        const rusak = [null, { kode: 'F-RUSAK' }, tur('F-GALAT', { untuk: () => JSON.parse('{') }), tur('F-LACAK-01')] as unknown as Tur[];
        expect(() => mulai(rusak)).not.toThrow();
        expect(popover()).toHaveAccessibleName('Satu');
    });
});

describe('pindah halaman', () => {
    const lintas = () =>
        tur('K-PESAN-01', {
            jenis: 'kasus',
            tawarkan: true,
            halaman: '/admin/chat',
            langkah: [
                langkah('Satu', { sorot: 'x.satu' }),
                langkah('Di rujukan', { sorot: 'x.dua', halaman: '/admin/rujukan' }),
                langkah('Masih di rujukan', { halaman: '/admin/rujukan' }),
            ],
        });

    it('langkah di halaman lain: tombol "Buka halaman", tur lanjut setelah tiba', () => {
        const a = pasang([lintas()], '/admin/chat', admin());
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        fireEvent.click(screen.getByRole('button', { name: 'Buka halaman' }));
        expect(kunjungi).toHaveBeenCalledWith('/admin/rujukan');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(JSON.parse(sessionStorage.getItem(KUNCI_AKTIF) ?? 'null')).toEqual({ kode: 'K-PESAN-01', asal: 1 });

        a.ke('/admin/rujukan');
        maju(50);
        expect(popover()).toHaveAccessibleName('Di rujukan');
        expect(screen.getByText('Langkah 2 dari 3')).toBeInTheDocument();
        // `halaman` yang sama di langkah berikutnya tidak memicu pindah halaman lagi.
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        expect(popover()).toHaveAccessibleName('Masih di rujukan');
        expect(kunjungi).toHaveBeenCalledTimes(1);
    });

    it('kunjungan ke jalur yang sama (query berubah) tidak mengganggu langkah yang sedang tampil', () => {
        const a = pasang([tur('F-TIKET-01', { halaman: '/admin/tiket' })], '/admin/tiket', admin());
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        const sebelum = popover();
        a.ke('/admin/tiket?q=jalan');
        maju(1500);
        expect(popover()).toBe(sebelum);
        expect(popover()).toHaveAccessibleName('Dua');
        expect(screen.queryByText('Lanjutkan panduan?')).toBeNull();
        expect(kunjungi).not.toHaveBeenCalled();
    });

    it('elemen yang diganti halaman (data dimuat ulang) ditemukan lagi tanpa mengulang langkah', () => {
        pasang([tur('F-TIKET-01', { halaman: '/admin/tiket' })], '/admin/tiket', admin());
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        const sebelum = popover();
        act(() => {
            document.querySelector('[data-tour="x.satu"]')?.remove();
            window.dispatchEvent(new Event('resize'));
        });
        maju(100);
        expect(document.querySelector('[data-tur-lubang]')).toBeNull();
        act(() => void halamanDom('<button data-tour="x.satu">Satu baru</button>'));
        maju(200);
        expect(document.querySelector('[data-tur-lubang]')).not.toBeNull();
        expect(popover()).toBe(sebelum);
    });

    it('tiba di halaman yang tidak cocok: tur dijeda dengan kartu "Lanjutkan panduan?"', () => {
        const a = pasang([lintas()], '/admin/chat', admin());
        maju(1000);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));
        maju(50);
        a.ke('/admin/matriks');
        maju(50);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText('Lanjutkan panduan?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Lanjutkan' }));
        expect(kunjungi).toHaveBeenCalledWith('/admin/chat');
        a.ke('/admin/chat');
        maju(50);
        expect(popover()).toHaveAccessibleName('Satu');
    });

    it('muat ulang halaman di tengah tur: lanjut dari langkah tersimpan', () => {
        sessionStorage.setItem(KUNCI_AKTIF, JSON.stringify({ kode: 'F-LACAK-01', asal: 1 }));
        pasang([tur('F-LACAK-01')], '/lacak');
        maju(50);
        expect(popover()).toHaveAccessibleName('Dua');
    });
});

describe('pengguna yang masuk', () => {
    const sambutan = () =>
        tur('S-ADMIN-SUPER', { jenis: 'sambutan', otomatis: true, halaman: /^\/admin(\/|$)/, untuk: (c) => c.peran === 'super_admin' });

    it('tur sambutan otomatis berjalan sekali dan progres dikirim ke server', () => {
        const a = pasang([sambutan()], '/admin', admin());
        maju(1000);
        expect(popover()).toHaveAccessibleName('Satu');
        expect(fetch).toHaveBeenCalledTimes(1);
        const [alamat, opsi] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
        expect(alamat).toBe('/tur/S-ADMIN-SUPER');
        expect(opsi.method).toBe('POST');
        expect(JSON.parse(opsi.body as string)).toEqual({ status: 'berjalan', versi: 1, langkah: 0 });
        expect(localStorage.getItem(KUNCI_PROGRES)).toBeNull();

        // Langkah berikutnya dikirim tertunda, lalu "Selesai" dikirim langsung.
        fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
        maju(50);
        expect(fetch).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(JSON.parse((vi.mocked(fetch).mock.calls[1][1] as RequestInit).body as string)).toEqual({ status: 'selesai', versi: 1, langkah: 1 });
        maju(5000);
        expect(fetch).toHaveBeenCalledTimes(2);

        // Halaman berikutnya (server belum tentu sudah mengirim progres baru): tidak berjalan lagi.
        a.ke('/admin/tiket', admin());
        maju(1000);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('tidak berjalan otomatis bila server sudah mencatat progres, juga untuk tamu', () => {
        pasang([sambutan()], '/admin', admin({ 'S-ADMIN-SUPER': { status: 'dilewati', versi: 1, langkah: 0 } }));
        maju(1000);
        expect(screen.queryByRole('dialog')).toBeNull();
        cleanup();

        pasang([tur('S-TAMU', { jenis: 'sambutan', otomatis: true, halaman: '/' })], '/');
        maju(1000);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText('Tur S-TAMU')).toBeInTheDocument();
    });
});

describe('tips', () => {
    const tips = () => tur('T-LACAK-01', { jenis: 'tips', langkah: [langkah('Tahukah Anda', { sorot: 'x.satu' })] });

    it('tampil sekali bila elemennya ada, dengan tombol "Mengerti"', () => {
        const a = pasang([tips()], '/lacak');
        maju(1000);
        expect(screen.getByText('Tahukah Anda')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(progresTamu()['T-LACAK-01'].status).toBe('berjalan');
        fireEvent.click(screen.getByRole('button', { name: 'Mengerti' }));
        expect(screen.queryByText('Tahukah Anda')).toBeNull();
        expect(progresTamu()['T-LACAK-01'].status).toBe('selesai');

        a.ke('/lain');
        a.ke('/lacak');
        maju(1000);
        expect(screen.queryByText('Tahukah Anda')).toBeNull();
    });

    it('tidak tampil bersama kartu tawaran, dan tidak tampil bila elemennya tidak ada', () => {
        pasang([tips(), tur('F-LACAK-01')], '/lacak');
        maju(1000);
        expect(screen.getByText('Tur F-LACAK-01')).toBeInTheDocument();
        expect(screen.queryByText('Tahukah Anda')).toBeNull();
        cleanup();
        localStorage.clear();

        pasang([tur('T-LACAK-02', { jenis: 'tips', langkah: [langkah('Tips lain', { sorot: 'x.tidak-ada' })] })], '/lacak');
        maju(1000);
        expect(screen.queryByText('Tips lain')).toBeNull();
        expect(progresTamu()).toEqual({});
    });
});

describe('Pusat Panduan', () => {
    const daftar = () => [
        tur('S-ADMIN-SUPER', { jenis: 'sambutan', halaman: /^\/admin(\/|$)/, mulai: '/admin/matriks', kelompok: 'Sambutan' }),
        tur('F-TIKET-01', { halaman: '/admin/tiket', kelompok: 'Manajemen Tiket', versi: 2 }),
        tur('F-TIKET-02', {
            halaman: /^\/admin\/tiket\/[^/]+$/,
            mulai: null,
            petunjukBuka: 'Buka salah satu tiket dulu.',
            kelompok: 'Manajemen Tiket',
        }),
        tur('F-PENGATURAN-02', { halaman: '/admin/pengaturan', mulai: '/admin/pengaturan#sla', kelompok: 'Pengaturan' }),
        tur('K-TIKET-01', { jenis: 'kasus', halaman: '/admin/tiket', kelompok: 'Manajemen Tiket' }),
    ];
    const buka: PerintahTur = { id: 1, jenis: 'pusat' };

    it('menampilkan bagian, status, dan petunjuk untuk tur yang tidak bisa dimulai dari sini', () => {
        pasang(
            daftar(),
            '/admin/tiket',
            admin({ 'F-TIKET-01': { status: 'selesai', versi: 1, langkah: 1 }, 'K-TIKET-01': { status: 'berjalan', versi: 1, langkah: 1 } }),
            buka,
        );
        const lembar = screen.getByRole('dialog', { name: 'Pusat Panduan' });
        const bagian = within(lembar)
            .getAllByRole('heading', { level: 3 })
            .map((h) => h.textContent);
        expect(bagian).toEqual(['Mulai di sini', 'Halaman ini', 'Manajemen Tiket', 'Pengaturan', 'Contoh kasus']);
        expect(within(lembar).getAllByText('Diperbarui').length).toBeGreaterThan(0);
        expect(within(lembar).getAllByText('Berjalan, langkah 2').length).toBeGreaterThan(0);
        expect(within(lembar).getAllByText('Belum').length).toBeGreaterThan(0);
        expect(within(lembar).getByText('Buka salah satu tiket dulu.')).toBeInTheDocument();
        expect(within(lembar).queryByRole('button', { name: /panduan Tur F-TIKET-02/ })).toBeNull();
        expect(within(lembar).getAllByRole('button', { name: 'Lanjutkan panduan Tur K-TIKET-01' }).length).toBe(2);
        expect(within(lembar).getByText('Pemakaian panduan')).toBeInTheDocument();
        // Tidak ada kartu tawaran selama Pusat Panduan terbuka.
        maju(1000);
        expect(screen.queryByRole('button', { name: 'Nanti' })).toBeNull();
    });

    it('memulai tur halaman ini: lembar ditutup lalu tur berjalan', () => {
        pasang(daftar(), '/admin/tiket', admin(), buka);
        fireEvent.click(screen.getAllByRole('button', { name: 'Mulai panduan Tur F-TIKET-01' })[0]);
        expect(screen.queryByRole('dialog', { name: 'Pusat Panduan' })).toBeNull();
        maju(200);
        expect(popover()).toHaveAccessibleName('Satu');
    });

    it('memulai tur halaman lain: pindah ke alamat mulai, lalu tur berjalan di sana', () => {
        const a = pasang(daftar(), '/admin/tiket', admin(), buka);
        fireEvent.click(screen.getByRole('button', { name: 'Mulai panduan Tur F-PENGATURAN-02' }));
        maju(200);
        expect(kunjungi).toHaveBeenCalledWith('/admin/pengaturan#sla');
        a.ke('/admin/pengaturan');
        maju(50);
        expect(popover()).toHaveAccessibleName('Satu');
    });

    it('alamat mulai ber-hash dipasang walau sudah di halamannya', () => {
        pasang(daftar(), '/admin/pengaturan', admin(), buka);
        fireEvent.click(screen.getAllByRole('button', { name: 'Mulai panduan Tur F-PENGATURAN-02' })[0]);
        maju(100);
        expect(window.location.hash).toBe('#sla');
        expect(kunjungi).not.toHaveBeenCalled();
        maju(200);
        expect(popover()).toHaveAccessibleName('Satu');
    });

    it('tamu tidak melihat laporan pemakaian', () => {
        pasang([tur('F-LACAK-01')], '/lacak', TAMU, buka);
        const lembar = screen.getByRole('dialog', { name: 'Pusat Panduan' });
        expect(within(lembar).queryByText('Pemakaian panduan')).toBeNull();
        expect(within(lembar).getAllByRole('button', { name: 'Mulai panduan Tur F-LACAK-01' }).length).toBe(2);
    });
});

describe('tombol cadangan', () => {
    it('muncul hanya bila halaman tidak punya tombol Pusat Panduan sendiri', () => {
        const a = pasang([tur('K-LACAK-01', { jenis: 'kasus' })], '/lacak');
        maju(1000);
        const tombol = screen.getByRole('button', { name: 'Pusat Panduan' });
        fireEvent.click(tombol);
        expect(screen.getByRole('dialog', { name: 'Pusat Panduan' })).toBeInTheDocument();
        cleanup();

        halamanDom('<button data-tour="publik.panduan">Panduan</button>');
        a.unmount();
        pasang([tur('K-LACAK-01', { jenis: 'kasus' })], '/lacak');
        maju(1000);
        expect(screen.queryByRole('button', { name: 'Pusat Panduan' })).toBeNull();
    });

    it('baris di menu HP yang masih tertutup tetap dihitung selama header-nya terlihat', () => {
        halamanDom('<header><div data-sembunyi><button data-tour="publik.panduan">Pusat Panduan menu</button></div></header>');
        pasang([tur('K-LACAK-01', { jenis: 'kasus' })], '/lacak');
        maju(1000);
        expect(screen.queryByRole('button', { name: 'Pusat Panduan' })).toBeNull();
    });

    it('muncul bila header pembawa tombol disembunyikan (mis. /chat di HP)', () => {
        halamanDom('<header data-sembunyi><button data-tour="publik.panduan">Pusat Panduan menu</button></header>');
        pasang([tur('K-LACAK-01', { jenis: 'kasus' })], '/lacak');
        maju(1000);
        expect(screen.getByRole('button', { name: 'Pusat Panduan' })).toBeInTheDocument();
    });
});
