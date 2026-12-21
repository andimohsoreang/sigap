import { echo, echoIsConfigured } from '@laravel/echo-react';
import { useCallback, useEffect, useState } from 'react';

/** Tanda mengetik hilang sendiri bila tidak diperbarui selama ini. */
const TTL_MS = 6000;
const EVENT = '.chat.typing';

interface TypingPayload {
    conversation_id: number;
}

/**
 * Percakapan yang warganya sedang mengetik (Pesan Masuk).
 *
 * Server menyiarkan `.chat.typing` di kanal `admin.chat` (App\Events\ChatTyping)
 * tanpa isi teks. Tanpa WebSocket fitur ini diam: tidak ada polling, karena
 * tandanya hanya berguna beberapa detik.
 */
export function useChatTyping(enabled = true) {
    const [typing, setTyping] = useState<Record<number, number>>({});

    useEffect(() => {
        if (!enabled) return;
        let cleanup: (() => void) | undefined;
        try {
            if (echoIsConfigured()) {
                const onTyping = (p: TypingPayload) => {
                    const id = Number(p.conversation_id);
                    if (id) setTyping((prev) => ({ ...prev, [id]: Date.now() }));
                };
                const channel = echo().private('admin.chat');
                channel.listen(EVENT, onTyping);
                // Kanal ini dipakai bersama lencana Pesan Masuk: lepas pendengarnya saja.
                cleanup = () => channel.stopListening(EVENT, onTyping);
            }
        } catch {
            cleanup = undefined;
        }
        return () => cleanup?.();
    }, [enabled]);

    // Buang tanda yang sudah kedaluwarsa.
    const hasAny = Object.keys(typing).length > 0;
    useEffect(() => {
        if (!hasAny) return;
        const t = window.setInterval(() => {
            const now = Date.now();
            setTyping((prev) => {
                const next = Object.fromEntries(Object.entries(prev).filter(([, at]) => now - at < TTL_MS));
                return Object.keys(next).length === Object.keys(prev).length ? prev : next;
            });
        }, 1000);
        return () => window.clearInterval(t);
    }, [hasAny]);

    /** Hapus tanda percakapan ini, mis. saat pesannya sudah masuk. */
    const clear = useCallback((id: number) => {
        setTyping((prev) => {
            if (!(id in prev)) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const isTyping = useCallback((id: number | undefined) => id !== undefined && id in typing, [typing]);

    return { isTyping, clear };
}
