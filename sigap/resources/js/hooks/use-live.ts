import { router } from '@inertiajs/react';
import { echo, echoIsConfigured } from '@laravel/echo-react';
import { useEffect, useRef } from 'react';

/**
 * Data masuk sendiri tanpa memuat ulang halaman.
 *
 * Server menyiarkan tanda `.live.update` berisi topik yang berubah, tanpa
 * isinya (App\Events\LiveChanged). Halaman lalu mengambil props-nya lewat
 * Inertia, jadi hak akses tetap diperiksa server. Bila WebSocket putus,
 * pemeriksaan berkala mengambil alih sampai tersambung lagi.
 */
export type LiveTopic = 'tiket' | 'rujukan' | 'chat' | 'medsos';

const EVENT = '.live.update';
const DEBOUNCE_MS = 300;
const GAP_MS = 1000;
const TICK_MS = 15_000;
/** Saat WebSocket tersambung, pemeriksaan berkala cukup tiap sekian tick. */
const CONNECTED_TICKS = 4;

/* ---------- Antrean muat ulang (satu untuk seluruh aplikasi) ---------- */

const wanted = new Set<string>();
let timer: number | undefined;
let running: { cancel?: () => void } | null = null;
let lastRun = 0;
let visits = 0;
let installed = false;

function install() {
    if (installed) return;
    installed = true;

    // Kunjungan pengguna (klik, kirim formulir) selalu didahulukan: muat ulang
    // di tengahnya bisa menelan pesan "berhasil" atau menimpa halaman baru.
    router.on('start', (e) => {
        if (e.detail.visit.async || e.detail.visit.prefetch) return;
        visits++;
        running?.cancel?.();
    });
    router.on('finish', (e) => {
        if (e.detail.visit.async || e.detail.visit.prefetch) return;
        visits = Math.max(0, visits - 1);
        arm();
    });
    // Gagal di latar belakang (server dimulai ulang, jaringan putus): diam saja, dicoba lagi nanti.
    router.on('invalid', (e) => {
        if (running && visits === 0) e.preventDefault();
    });
    router.on('exception', (e) => {
        if (running && visits === 0) e.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') arm();
    });
}

function arm() {
    if (timer !== undefined || wanted.size === 0) return;
    timer = window.setTimeout(run, Math.max(DEBOUNCE_MS, lastRun + GAP_MS - Date.now()));
}

function run() {
    timer = undefined;
    if (wanted.size === 0 || running || visits > 0 || document.visibilityState !== 'visible') return;

    const only = [...wanted];
    wanted.clear();
    const mine: { cancel?: () => void } = {};
    running = mine;
    lastRun = Date.now();
    router.reload({
        only,
        showProgress: false,
        onCancelToken: (token) => (mine.cancel = token.cancel),
        // Dibatalkan oleh klik pengguna: diulang setelah kunjungannya selesai.
        onCancel: () => only.forEach((key) => wanted.add(key)),
        onFinish: () => {
            running = null;
            arm();
        },
    });
}

/** Minta props ini dimuat ulang; permintaan yang berdekatan digabung. */
export function reloadProps(only: string[]) {
    install();
    only.forEach((key) => wanted.add(key));
    arm();
}

/* ---------- Langganan ---------- */

interface Connection {
    state: string;
    bind: (event: string, callback: (s: { current: string }) => void) => void;
    unbind: (event: string, callback: (s: { current: string }) => void) => void;
}

function connection(): Connection | null {
    try {
        if (!echoIsConfigured()) return null;
        return (echo().connector as unknown as { pusher?: { connection?: Connection } }).pusher?.connection ?? null;
    } catch {
        return null;
    }
}

interface LiveOptions {
    /** Topik yang dipantau; diabaikan untuk kanal publik milik satu objek. */
    topics?: LiveTopic[];
    /** Props Inertia yang dimuat ulang. */
    only?: string[];
    /** Pengganti muat ulang props, mis. mengambil pesan chat lewat fetch. */
    onChange?: () => void;
    /** Kanal publik dari server (halaman warga/tamu); kosong = kanal panel admin. */
    channel?: string | null;
    enabled?: boolean;
    /** Pemeriksaan berkala bawaan; matikan bila halaman sudah punya sendiri. */
    poll?: boolean;
}

export function useLive({ topics, only, onChange, channel, enabled = true, poll = true }: LiveOptions) {
    const latest = useRef({ topics, only, onChange });
    latest.current = { topics, only, onChange };

    useEffect(() => {
        if (!enabled) return;
        install();

        const changed = () => {
            const { only: keys, onChange: callback } = latest.current;
            if (callback) callback();
            else if (keys) reloadProps(keys);
        };
        const onEvent = (payload: { topik?: string[] }) => {
            const watched = latest.current.topics;
            if (watched && !(payload.topik ?? []).some((t) => (watched as string[]).includes(t))) return;
            changed();
        };
        // Tersambung lagi setelah putus: yang terlewat diambil sekarang.
        let dropped = false;
        const onState = ({ current }: { current: string }) => {
            if (current === 'connected') {
                if (dropped) changed();
                dropped = false;
            } else if (current === 'unavailable' || current === 'disconnected') {
                dropped = true;
            }
        };

        const socket = connection();
        let cleanup: (() => void) | undefined;
        if (socket) {
            try {
                const name = channel ?? 'admin.panel';
                const subscription = channel ? echo().channel(name) : echo().private(name);
                subscription.listen(EVENT, onEvent);
                socket.bind('state_change', onState);
                cleanup = () => {
                    // Kanal panel dipakai bersama layout dan halaman: hanya pendengar ini yang dilepas.
                    subscription.stopListening(EVENT, onEvent);
                    socket.unbind('state_change', onState);
                    if (channel) echo().leaveChannel(name);
                };
            } catch {
                cleanup = undefined;
            }
        }

        let ticks = 0;
        const interval = poll
            ? window.setInterval(() => {
                  if (document.visibilityState !== 'visible') return;
                  ticks++;
                  if (connection()?.state === 'connected' && ticks % CONNECTED_TICKS !== 0) return;
                  changed();
              }, TICK_MS)
            : undefined;

        return () => {
            cleanup?.();
            if (interval !== undefined) window.clearInterval(interval);
        };
    }, [channel, enabled, poll]);
}
