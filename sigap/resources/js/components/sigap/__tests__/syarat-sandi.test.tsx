import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sandiMemenuhi, SyaratSandi } from '../syarat-sandi';

// Sama dengan SyaratSandiAdminTest::sandi() di sisi server (Password::min(12)->mixedCase()->numbers()).
const ADMIN: [string, boolean][] = [
    ['Pendek12A', false],
    ['semuahurufkecil12', false],
    ['SEMUAHURUFBESAR12', false],
    ['TanpaAngkaSamaSekali', false],
    ['Rahasia12345', true],
    ['RahasiaKuat2026', true],
];

// Password::min(8)->letters()->numbers()
const WARGA: [string, boolean][] = [
    ['abc1234', false],
    ['12345678', false],
    ['hurufsaja', false],
    ['latihan2026', true],
    ['LATIHAN2026', true],
];

describe('sandiMemenuhi sama dengan validasi server', () => {
    it.each(ADMIN)('admin %s → %s', (sandi, lolos) => expect(sandiMemenuhi(sandi, 'admin')).toBe(lolos));
    it.each(WARGA)('warga %s → %s', (sandi, lolos) => expect(sandiMemenuhi(sandi, 'warga')).toBe(lolos));
});

describe('SyaratSandi', () => {
    it('netral sebelum mengetik, lalu menandai syarat yang belum terpenuhi', () => {
        const { rerender } = render(<SyaratSandi value="" tingkat="admin" />);
        expect(screen.queryByText(/belum terpenuhi/)).toBeNull();

        rerender(<SyaratSandi value="rahasia" tingkat="admin" />);
        expect(screen.getByText('Ada huruf kecil').textContent).toContain('terpenuhi');
        expect(screen.getByText('Minimal 12 karakter').textContent).toContain('belum terpenuhi');
        expect(screen.getByText('Ada huruf besar').textContent).toContain('belum terpenuhi');
        expect(screen.getByText('Ada angka').textContent).toContain('belum terpenuhi');
    });

    it('konfirmasi baru dinilai setelah diketik', () => {
        const { rerender } = render(<SyaratSandi value="latihan2026" konfirmasi="" tingkat="warga" />);
        expect(screen.getByText('Konfirmasi sama').textContent).not.toContain('terpenuhi');

        rerender(<SyaratSandi value="latihan2026" konfirmasi="latihan2025" tingkat="warga" />);
        expect(screen.getByText('Konfirmasi sama').textContent).toContain('belum terpenuhi');

        rerender(<SyaratSandi value="latihan2026" konfirmasi="latihan2026" tingkat="warga" />);
        expect(screen.getByText('Konfirmasi sama').textContent).toContain(': terpenuhi');
    });
});
