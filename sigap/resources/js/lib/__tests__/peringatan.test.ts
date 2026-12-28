import { browserAktif, jenisDariEvent, peringatkan, setSuaraAktif, suaraAktif } from '@/lib/peringatan';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeNotification {
    static permission: NotificationPermission = 'granted';
    static dibuat: { judul: string; opsi?: NotificationOptions }[] = [];
    onclick: (() => void) | null = null;
    constructor(judul: string, opsi?: NotificationOptions) {
        FakeNotification.dibuat.push({ judul, opsi });
    }
    close() {}
    static requestPermission() {
        return Promise.resolve(FakeNotification.permission);
    }
}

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

describe('peringatan petugas', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', memoryStorage());
        FakeNotification.dibuat = [];
        vi.stubGlobal('Notification', FakeNotification);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('suara aktif secara bawaan dan bisa dimatikan', () => {
        expect(suaraAktif()).toBe(true);
        setSuaraAktif(false);
        expect(suaraAktif()).toBe(false);
    });

    it('pemberitahuan browser langsung muncul, baik tab terlihat maupun tidak', () => {
        expect(browserAktif()).toBe(true);
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
        peringatkan({ jenis: 'chat', judul: 'Pesan baru', kunci: 'a' });
        expect(FakeNotification.dibuat).toHaveLength(1);

        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        peringatkan({ jenis: 'chat', judul: 'Pesan baru', isi: 'Ada 2 pesan', kunci: 'b' });
        expect(FakeNotification.dibuat).toHaveLength(2);
        expect(FakeNotification.dibuat[1].judul).toBe('Pesan baru');
    });

    it('kejadian yang sama tidak diproses dua kali (beberapa tab)', () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        peringatkan({ jenis: 'tiket', judul: 'Disposisi', kunci: 'notif-1' });
        peringatkan({ jenis: 'tiket', judul: 'Disposisi', kunci: 'notif-1' });
        expect(FakeNotification.dibuat).toHaveLength(1);
    });

    it('izin ditolak = tidak ada pemberitahuan', () => {
        FakeNotification.permission = 'denied';
        expect(browserAktif()).toBe(false);
        FakeNotification.permission = 'granted';
    });

    it('memetakan jenis bunyi dari kejadian', () => {
        expect(jenisDariEvent('ews')).toBe('penting');
        expect(jenisDariEvent('chat_dibagikan')).toBe('chat');
        expect(jenisDariEvent('disposisi')).toBe('tiket');
    });
});
