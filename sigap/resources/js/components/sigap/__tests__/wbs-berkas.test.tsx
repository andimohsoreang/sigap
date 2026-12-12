import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BerkasPicker, galatBerkas, pilahBerkas } from '@/components/sigap/wbs-berkas';

const berkas = (nama: string, type: string, mb = 0.1) => {
    const file = new File(['x'], nama, { type, lastModified: 1 });
    Object.defineProperty(file, 'size', { value: Math.round(mb * 1024 * 1024) });
    return file;
};

describe('pilahBerkas (bukti WBS)', () => {
    it('menerima JPG, PNG, dan PDF sampai batas jumlah', () => {
        const hasil = pilahBerkas([], [berkas('a.jpg', 'image/jpeg'), berkas('b.PNG', 'image/png'), berkas('c.pdf', 'application/pdf')], 5, 10);

        expect(hasil.berkas.map((f) => f.name)).toEqual(['a.jpg', 'b.PNG', 'c.pdf']);
        expect(hasil.ditolak).toEqual([]);
    });

    it('menolak jenis lain, berkas terlalu besar, dan kelebihan jumlah dengan alasan per berkas', () => {
        const ada = [berkas('1.jpg', 'image/jpeg'), berkas('2.jpg', 'image/jpeg')];
        const hasil = pilahBerkas(
            ada,
            [
                berkas('virus.exe', 'application/octet-stream'),
                berkas('besar.pdf', 'application/pdf', 11),
                berkas('3.png', 'image/png'),
                berkas('4.png', 'image/png'),
            ],
            3,
            10,
        );

        expect(hasil.berkas.map((f) => f.name)).toEqual(['1.jpg', '2.jpg', '3.png']);
        expect(hasil.ditolak).toHaveLength(3);
        expect(hasil.ditolak[0]).toContain('virus.exe');
        expect(hasil.ditolak[0]).toContain('JPG, PNG, atau PDF');
        expect(hasil.ditolak[1]).toContain('melebihi 10 MB');
        expect(hasil.ditolak[2]).toContain('4.png');
    });

    it('menolak berkas berekstensi benar tetapi bertipe lain, dan melewati berkas kembar', () => {
        const a = berkas('a.jpg', 'image/jpeg');
        const hasil = pilahBerkas([a], [berkas('a.jpg', 'image/jpeg'), berkas('palsu.pdf', 'text/html')], 5, 10);

        expect(hasil.berkas).toHaveLength(1);
        expect(hasil.ditolak).toHaveLength(1);
        expect(hasil.ditolak[0]).toContain('palsu.pdf');
    });
});

describe('galatBerkas', () => {
    it('mengumpulkan galat bukti dan bukti.N tanpa pengulangan', () => {
        expect(galatBerkas({ judul: 'x', bukti: 'Terlalu banyak.', 'bukti.0': 'Bukan PDF.', 'bukti.1': 'Bukan PDF.' })).toEqual([
            'Terlalu banyak.',
            'Bukan PDF.',
        ]);
    });
});

describe('BerkasPicker', () => {
    it('menampilkan nama berkas dengan tombol hapus dan menyembunyikan pemilih saat penuh', () => {
        const onChange = vi.fn();
        const files = [berkas('satu.jpg', 'image/jpeg'), berkas('dua.pdf', 'application/pdf')];
        render(<BerkasPicker id="bukti" label="Berkas bukti" files={files} maks={2} maksMb={10} onChange={onChange} />);

        expect(screen.getByText('satu.jpg')).toBeInTheDocument();
        expect(document.getElementById('bukti-input')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Hapus berkas satu.jpg' }));
        expect(onChange).toHaveBeenCalledWith([files[1]]);
    });

    it('menampilkan alasan penolakan dan hanya meneruskan berkas yang lolos', () => {
        const onChange = vi.fn();
        render(<BerkasPicker id="bukti" label="Berkas bukti" files={[]} maks={5} maksMb={10} onChange={onChange} />);

        const ok = berkas('foto.png', 'image/png');
        fireEvent.change(document.getElementById('bukti-input') as HTMLInputElement, {
            target: { files: [ok, berkas('catatan.docx', 'application/msword')] },
        });

        expect(onChange).toHaveBeenCalledWith([ok]);
        expect(screen.getByRole('alert')).toHaveTextContent('catatan.docx: jenis berkas tidak didukung');
    });
});
