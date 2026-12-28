import { useChatWarga } from '@/hooks/use-chat-warga';
import { goToChat } from '@/lib/chat-transition';
import { MessageCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';

const KEY = 'cc.toast-pesan.terakhir';

function terakhirDitampilkan(): number {
    try {
        return Number(window.sessionStorage.getItem(KEY) ?? 0);
    } catch {
        return 0;
    }
}

/**
 * Toast "Pesan baru dari petugas" di halaman publik. Muncul sekali per pesan,
 * berisi nama petugas dan cuplikan balasannya, dengan tombol buka chat.
 */
export function ToastPesanWarga() {
    const { terakhir } = useChatWarga();
    const [tampil, setTampil] = useState<typeof terakhir>(null);

    useEffect(() => {
        if (!terakhir || terakhir.id <= terakhirDitampilkan()) return;
        try {
            window.sessionStorage.setItem(KEY, String(terakhir.id));
        } catch {
            /* penyimpanan diblokir: toast bisa muncul lagi setelah muat ulang */
        }
        setTampil(terakhir);
        const t = window.setTimeout(() => setTampil(null), 12000);
        return () => window.clearTimeout(t);
    }, [terakhir]);

    if (!tampil) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            className="animate-in slide-in-from-bottom-4 fade-in fixed right-4 bottom-4 z-[90] w-[calc(100vw-32px)] max-w-sm rounded-2xl border border-[var(--tcd-border,#e3e9ef)] bg-[var(--tcd-surface,#fff)] p-4 shadow-[0_18px_48px_rgba(2,43,74,0.18)] duration-300"
        >
            <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tcd-primary,#003d68)] text-white">
                    <MessageCircle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[var(--tcd-heading,#022b4a)]">Pesan baru dari {tampil.dari}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-[var(--tcd-text-2,#4a5868)]">{tampil.cuplikan}</p>
                    <button
                        type="button"
                        onClick={() => {
                            setTampil(null);
                            goToChat();
                        }}
                        className="mt-2.5 rounded-full bg-[var(--tcd-primary,#003d68)] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                    >
                        Buka chat
                    </button>
                </div>
                <button
                    type="button"
                    onClick={() => setTampil(null)}
                    aria-label="Tutup pemberitahuan"
                    className="rounded-full p-1 text-[var(--tcd-text-3,#6b7a88)] hover:bg-[var(--tcd-muted,#f1f4f7)]"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}
