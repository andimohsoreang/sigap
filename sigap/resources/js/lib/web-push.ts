/**
 * Web Push panel petugas: notifikasi dari server tetap tampil walau tab
 * Contact Center ditutup, selama browsernya masih berjalan. Diaktifkan
 * bersama sakelar "Pemberitahuan browser" di lonceng.
 */
const SW_URL = '/sw-push.js';
const KEY_AKTIF = 'cc.peringatan.push';

export function pushDidukung(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Perangkat ini sudah berlangganan: pemberitahuan dari halaman tidak perlu dibuat lagi. */
export function pushAktifDiPerangkat(): boolean {
    try {
        return window.localStorage.getItem(KEY_AKTIF) === '1';
    } catch {
        return false;
    }
}

function tandai(v: boolean): void {
    try {
        window.localStorage.setItem(KEY_AKTIF, v ? '1' : '0');
    } catch {
        /* abaikan */
    }
}

function kunciKeBytes(base64url: string): Uint8Array<ArrayBuffer> {
    const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
    const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

function csrf(): string {
    return decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1] ?? '');
}

async function kirim(method: 'POST' | 'DELETE', body: unknown): Promise<boolean> {
    const res = await fetch('/admin/push/langganan', {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': csrf() },
        body: JSON.stringify(body),
    });
    return res.ok;
}

/** Daftarkan perangkat ini. Izin pemberitahuan harus sudah "granted". */
export async function langganPush(vapid: string | null | undefined): Promise<boolean> {
    if (!vapid || !pushDidukung() || Notification.permission !== 'granted') return false;
    try {
        const reg = await navigator.serviceWorker.register(SW_URL, { scope: '/' });
        await navigator.serviceWorker.ready;
        const kunci = kunciKeBytes(vapid);
        let sub = await reg.pushManager.getSubscription();
        // Kunci server berganti: langganan lama tidak bisa dipakai lagi.
        const lama = sub?.options?.applicationServerKey;
        if (sub && lama && new Uint8Array(lama).toString() !== kunci.toString()) {
            await sub.unsubscribe();
            sub = null;
        }
        sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
        const json = sub.toJSON();
        const ok = await kirim('POST', {
            endpoint: json.endpoint,
            keys: json.keys,
            content_encoding: (PushManager as unknown as { supportedContentEncodings?: string[] }).supportedContentEncodings?.includes('aes128gcm')
                ? 'aes128gcm'
                : 'aesgcm',
        });
        tandai(ok);
        return ok;
    } catch {
        tandai(false);
        return false;
    }
}

/** Hentikan Web Push di perangkat ini. */
export async function berhentiPush(): Promise<void> {
    tandai(false);
    if (!pushDidukung()) return;
    try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
            await kirim('DELETE', { endpoint: sub.endpoint }).catch(() => false);
            await sub.unsubscribe();
        }
    } catch {
        /* abaikan */
    }
}
