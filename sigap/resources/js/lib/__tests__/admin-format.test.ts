import { describe, expect, it } from 'vitest';
import { slaDeadline } from '../admin-format';

describe('slaDeadline', () => {
    it('menulis Dijeda untuk tiket Ditunda, bukan sisa waktu', () => {
        const besok = new Date(Date.now() + 5 * 86_400_000).toISOString();
        expect(slaDeadline(besok, true, true)).toEqual({ text: 'Dijeda', tone: 'ok' });
        expect(slaDeadline(besok, true).text).toBe('Sisa 5 hari');
    });

    it('tetap kosong untuk tiket yang sudah tidak berjalan', () => {
        expect(slaDeadline(new Date().toISOString(), false, true).tone).toBe('none');
    });
});
