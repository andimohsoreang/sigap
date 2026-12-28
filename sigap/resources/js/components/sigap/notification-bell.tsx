import { PengaturanPeringatan } from '@/components/sigap/pengaturan-peringatan';
import { formatDateTime } from '@/lib/admin-format';
import { jenisDariEvent, peringatkan } from '@/lib/peringatan';
import { cn } from '@/lib/utils';
import type { SharedData } from '@/types';
import { router, usePage } from '@inertiajs/react';
import { echo, echoIsConfigured } from '@laravel/echo-react';
import { Bell, CheckCheck, Ticket, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

/**
 * Lonceng notifikasi panel admin (PRD D5/D10).
 *
 * Riwayat tersimpan di server (tabel `notifications`) dan dibagikan ke setiap
 * halaman lewat prop `notifikasi`, jadi isi lonceng tidak hilang saat pindah
 * halaman. Notifikasi baru juga datang langsung lewat kanal privat `user.{id}`
 * (Reverb, event `.notification.incoming`) dengan id yang sama, sehingga
 * tidak tampil dua kali.
 */

/** Satu notifikasi tersimpan (AdminNotifications::summary). */
interface StoredNotification {
    id: string;
    judul: string;
    isi: string;
    url: string | null;
    dibaca: boolean;
    waktu: string | null;
}

interface NotificationSummary {
    items: StoredNotification[];
    belum_dibaca: number;
}

/** Payload NotificationBroadcast::broadcastWith(). */
interface IncomingNotificationPayload {
    id: string | null;
    event: string;
    title: string;
    body: string;
    meta: Record<string, unknown> | unknown[];
    cta_url: string | null;
}

/** Hanya izinkan tautan relatif same-origin untuk navigasi. */
function safeInternalUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    try {
        const parsed = new URL(url, window.location.origin);
        if (parsed.origin !== window.location.origin) return null;
        return parsed.pathname + parsed.search + parsed.hash;
    } catch {
        return null;
    }
}

export default function NotificationBell({ buttonClassName }: { buttonClassName?: string } = {}) {
    const { auth, notifikasi } = usePage<SharedData & { notifikasi?: NotificationSummary | null }>().props;
    const userId = auth?.user?.id ?? null;
    const [live, setLive] = useState<StoredNotification[]>([]);
    const [open, setOpen] = useState(false);
    // Notifikasi yang baru dihapus langsung hilang dari lonceng sebelum server menjawab.
    const [hidden, setHidden] = useState<Set<string>>(() => new Set());

    useEffect(() => {
        if (!userId || !echoIsConfigured()) return;

        const channelName = `user.${userId}`;
        let cleanup: (() => void) | undefined;

        try {
            const channel = echo().private(channelName);
            channel.listen('.notification.incoming', (p: IncomingNotificationPayload) => {
                const item: StoredNotification = {
                    id: p.id ?? `live-${p.event}-${Date.now()}`,
                    judul: p.title,
                    isi: p.body,
                    url: safeInternalUrl(p.cta_url),
                    dibaca: false,
                    waktu: new Date().toISOString(),
                };
                setLive((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 20));
                peringatkan({ jenis: jenisDariEvent(p.event), judul: p.title, isi: p.body, url: item.url, kunci: `notif-${item.id}` });
            });
            cleanup = () => echo().leave(channelName);
        } catch {
            cleanup = undefined;
        }

        return () => cleanup?.();
    }, [userId]);

    const stored = useMemo(() => notifikasi?.items ?? [], [notifikasi]);
    const storedIds = useMemo(() => new Set(stored.map((n) => n.id)), [stored]);
    // Kiriman langsung yang belum ada di riwayat server (riwayat dimuat ulang saat pindah halaman).
    const fresh = live.filter((n) => !storedIds.has(n.id));
    const all = [...fresh, ...stored];
    const items = all.filter((n) => !hidden.has(n.id));
    const unread = Math.max(0, (notifikasi?.belum_dibaca ?? 0) + fresh.length - all.filter((n) => hidden.has(n.id) && !n.dibaca).length);

    const markRead = () => {
        router.post(
            '/admin/notifikasi/dibaca',
            {},
            {
                preserveScroll: true,
                preserveState: true,
                only: ['notifikasi'],
                onSuccess: () => setLive([]),
            },
        );
    };

    // Hapus dari lonceng supaya tidak menumpuk. Kiriman langsung yang belum tersimpan cukup dibuang di sini.
    const removeItem = (item: StoredNotification) => {
        setHidden((prev) => new Set(prev).add(item.id));
        setLive((prev) => prev.filter((x) => x.id !== item.id));
        if (item.id.startsWith('live-')) return;
        router.delete(`/admin/notifikasi/${item.id}`, { preserveScroll: true, preserveState: true, only: ['notifikasi'] });
    };
    const removeAll = () => {
        setHidden((prev) => new Set([...prev, ...items.map((x) => x.id)]));
        router.delete('/admin/notifikasi', {
            preserveScroll: true,
            preserveState: true,
            only: ['notifikasi'],
            onSuccess: () => setLive([]),
        });
    };

    const openItem = (item: StoredNotification) => {
        setOpen(false);
        const url = safeInternalUrl(item.url);
        if (url) router.visit(url);
    };

    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className={buttonClassName ?? 'hover:text-primary relative text-gray-400'}
                aria-label={`Notifikasi${unread ? ` (${unread} belum dibaca)` : ''}`}
                aria-expanded={open}
            >
                <Bell className="h-5 w-5" />
                {unread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
            </button>

            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
                    <div className="absolute right-0 z-50 mt-3 w-80 overflow-hidden rounded-xl border border-gray-200 bg-[var(--acd-surface,#fff)] shadow-2xl">
                        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                            <span className="text-sm font-bold text-gray-800">Notifikasi</span>
                            <span className="flex items-center gap-3">
                                {unread > 0 && (
                                    <button
                                        type="button"
                                        onClick={markRead}
                                        className="text-brand-light flex items-center gap-1 text-xs font-semibold hover:underline"
                                    >
                                        <CheckCheck className="h-3.5 w-3.5" /> Tandai dibaca
                                    </button>
                                )}
                                {items.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={removeAll}
                                        className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-red-700 hover:underline"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" /> Hapus semua
                                    </button>
                                )}
                            </span>
                        </div>

                        <div className="max-h-80 overflow-y-auto">
                            {items.length === 0 ? (
                                <p className="p-6 text-center text-xs text-gray-400">Belum ada notifikasi.</p>
                            ) : (
                                items.map((n) => (
                                    <div
                                        key={n.id}
                                        className={cn(
                                            'group relative flex border-b border-gray-50 transition hover:bg-gray-50',
                                            !n.dibaca && 'bg-[var(--adm-primary-soft,#eef4fb)]',
                                        )}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => openItem(n)}
                                            className="flex min-w-0 flex-1 items-start gap-3 p-3 pr-10 text-left"
                                        >
                                            <div className="bg-brand-soft text-primary mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                                                <Ticket className="h-4 w-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="flex items-center gap-1.5 truncate text-xs font-bold text-gray-800">
                                                    {!n.dibaca && (
                                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
                                                    )}
                                                    <span className="truncate">{n.judul}</span>
                                                    {!n.dibaca && <span className="sr-only">(belum dibaca)</span>}
                                                </p>
                                                {n.isi && <p className="truncate text-[11px] text-gray-500">{n.isi}</p>}
                                                {n.waktu && <p className="mt-0.5 text-[10.5px] text-gray-400">{formatDateTime(n.waktu)}</p>}
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeItem(n)}
                                            aria-label={`Hapus notifikasi ${n.judul}`}
                                            title="Hapus"
                                            className="absolute top-2.5 right-2 flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-red-700 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                        <PengaturanPeringatan />
                    </div>
                </>
            )}
        </div>
    );
}
