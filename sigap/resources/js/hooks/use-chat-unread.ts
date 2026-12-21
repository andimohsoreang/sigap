import { allows } from '@/lib/fitur';
import { peringatkan } from '@/lib/peringatan';
import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { echo, echoIsConfigured } from '@laravel/echo-react';
import { useEffect, useRef, useState } from 'react';

const POLL_MS = 30000;

interface ChatUnreadPayload {
    conversation_id: number;
    total: number;
}

/**
 * Jumlah pesan live chat yang belum dibaca petugas (badge merah "Kotak Masuk").
 *
 * - Nilai awal dari shared prop `chat_unread` (ikut diperbarui tiap navigasi Inertia).
 * - Realtime: kanal privat `admin.chat`, event `.chat.unread` → { total }.
 * - Cadangan: polling GET /admin/chat/belum-dibaca tiap 30 detik bila Reverb tidak aktif.
 */
export function useChatUnread(): number {
    const { auth, chat_unread } = usePage<SharedData>().props;
    // Hanya admin dengan fitur Pesan Masuk yang memantau chat (server juga menolak sisanya).
    const isAdmin = Boolean(auth?.user?.is_admin) && allows(auth?.user?.fitur, 'pesan_masuk');
    const [count, setCount] = useState<number>(chat_unread ?? 0);

    useEffect(() => {
        setCount(chat_unread ?? 0);
    }, [chat_unread]);

    // Pesan warga baru (jumlah belum dibaca naik): bunyi + pemberitahuan browser.
    const sebelumnya = useRef<number | null>(null);
    useEffect(() => {
        const lalu = sebelumnya.current;
        sebelumnya.current = count;
        if (!isAdmin || lalu === null || count <= lalu) return;
        const baru = count - lalu;
        peringatkan({
            jenis: 'chat',
            judul: baru === 1 ? 'Pesan baru dari warga' : `${baru} pesan baru dari warga`,
            isi: `Ada ${count} pesan belum dibaca di Pesan Masuk.`,
            url: '/admin/chat',
            kunci: `chat-${count}`,
        });
    }, [count, isAdmin]);

    useEffect(() => {
        if (!isAdmin) return;

        let live = false;
        let cleanup: (() => void) | undefined;
        try {
            if (echoIsConfigured()) {
                echo()
                    .private('admin.chat')
                    .listen('.chat.unread', (p: ChatUnreadPayload) => {
                        setCount(Math.max(0, Number(p.total) || 0));
                    });
                cleanup = () => echo().leave('admin.chat');
                live = true;
            }
        } catch {
            live = false;
        }

        // Polling tetap jalan (lebih jarang) sebagai jaring pengaman bila WS putus diam-diam.
        const timer = window.setInterval(
            async () => {
                if (document.visibilityState !== 'visible') return;
                try {
                    const res = await fetch('/admin/chat/belum-dibaca', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
                    if (!res.ok) return;
                    const total = ((await res.json()) as { total: number }).total ?? 0;
                    setCount(total);
                } catch {
                    /* abaikan */
                }
            },
            live ? POLL_MS * 2 : POLL_MS,
        );

        return () => {
            cleanup?.();
            window.clearInterval(timer);
        };
    }, [isAdmin]);

    return count;
}
