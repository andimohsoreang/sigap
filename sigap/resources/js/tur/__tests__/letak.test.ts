import { describe, expect, it } from 'vitest';

import { kotakLubang, letakPopover, sisiLembar } from '../letak';

const layar = { width: 1280, height: 800 };
const popover = { width: 380, height: 220 };

describe('letakPopover', () => {
    it('tanpa target: di tengah layar', () => {
        expect(letakPopover(null, popover, layar)).toEqual({ left: 450, top: 290, sisi: 'tengah' });
    });

    it('di bawah target bila muat, rata tengah dan tidak keluar layar', () => {
        const l = letakPopover({ left: 20, top: 100, width: 100, height: 40 }, popover, layar);
        expect(l.sisi).toBe('bawah');
        expect(l.top).toBe(154);
        expect(l.left).toBe(12);
    });

    it('pindah ke atas bila di bawah tidak muat', () => {
        const l = letakPopover({ left: 600, top: 700, width: 100, height: 40 }, popover, layar);
        expect(l.sisi).toBe('atas');
        expect(l.top).toBe(700 - 14 - 220);
    });

    it('target setinggi layar (menu samping): di kanannya', () => {
        const l = letakPopover({ left: 0, top: 0, width: 256, height: 800 }, popover, layar);
        expect(l.sisi).toBe('kanan');
        expect(l.left).toBe(270);
        expect(l.top).toBeGreaterThanOrEqual(12);
        expect(l.top + popover.height).toBeLessThanOrEqual(layar.height - 12);
    });

    it('target di tepi kanan dan setinggi layar: di kirinya', () => {
        const l = letakPopover({ left: 900, top: 0, width: 380, height: 800 }, popover, layar);
        expect(l.sisi).toBe('kiri');
        expect(l.left).toBe(900 - 14 - 380);
    });

    it('target hampir selayar: di dalam layar bagian bawah', () => {
        const l = letakPopover({ left: 10, top: 10, width: 1260, height: 780 }, popover, layar);
        expect(l.sisi).toBe('dalam');
        expect(l.top).toBe(800 - 220 - 12);
    });

    it('layar lebih kecil dari popover tidak menghasilkan posisi negatif', () => {
        const l = letakPopover(null, popover, { width: 300, height: 200 });
        expect(l.left).toBe(12);
        expect(l.top).toBe(12);
    });
});

describe('kotakLubang', () => {
    it('menambah jarak napas dan tetap di dalam layar', () => {
        expect(kotakLubang({ left: 100, top: 100, width: 50, height: 20 }, layar)).toEqual({ left: 94, top: 94, width: 62, height: 32 });
        expect(kotakLubang({ left: 0, top: 0, width: 1280, height: 800 }, layar)).toEqual({ left: 4, top: 4, width: 1272, height: 792 });
    });
});

describe('sisiLembar (HP)', () => {
    it('bawaan di bawah; ke atas hanya bila menutupi target di paruh bawah layar', () => {
        expect(sisiLembar(null, 240, 800)).toBe('bawah');
        expect(sisiLembar({ left: 0, top: 100, width: 300, height: 60 }, 240, 800)).toBe('bawah');
        expect(sisiLembar({ left: 0, top: 600, width: 300, height: 60 }, 240, 800)).toBe('atas');
        // Target tinggi yang mulai dari atas: lembar tetap di bawah.
        expect(sisiLembar({ left: 0, top: 80, width: 300, height: 560 }, 240, 800)).toBe('bawah');
    });
});
