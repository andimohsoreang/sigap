import { MessageItem, WaitingCitizenBar, type ThreadMessage, type WaitingCitizen } from '@/components/sigap/chat-thread';
import { useForm } from '@inertiajs/react';
import { SendHorizontal } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';

export interface TicketChat {
    id: number;
    nama: string;
    ditutup: boolean;
    petugas: string | null;
    boleh_balas: boolean;
    boleh_tutup: boolean;
    tunggu_warga: WaitingCitizen | null;
    pengingat_teks: string;
    messages: ThreadMessage[];
}

/**
 * Chat warga di halaman tiket: petugas unit mengawal warga sampai selesai
 * dari satu tempat, tanpa perlu akses Pesan Masuk.
 */
export function TicketChatPanel({ chat, ticketNo, ticketOpen }: { chat: TicketChat; ticketNo: string; ticketOpen: boolean }) {
    const reply = useForm({ body: '' });
    const list = useRef<HTMLDivElement>(null);
    const count = chat.messages.length;
    const initial = chat.nama.charAt(0).toUpperCase() || 'W';

    // Gulir di dalam panel saja; halaman tiketnya tidak ikut bergeser.
    useEffect(() => {
        list.current?.scrollTo({ top: list.current.scrollHeight });
    }, [count]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (reply.data.body.trim() === '') return;
        reply.post(`/admin/chat/${chat.id}/balas`, { preserveScroll: true, onSuccess: () => reply.reset('body') });
    };

    return (
        <div className="space-y-3">
            {chat.tunggu_warga && chat.boleh_balas && (
                <WaitingCitizenBar
                    conversationId={chat.id}
                    waiting={chat.tunggu_warga}
                    nudgeText={chat.pengingat_teks}
                    canClose={chat.boleh_tutup}
                    ticket={ticketOpen ? ticketNo : null}
                />
            )}
            <div
                ref={list}
                tabIndex={0}
                role="log"
                aria-label={`Percakapan dengan ${chat.nama}`}
                className="max-h-[460px] overflow-y-auto rounded-lg border border-[var(--adm-border)] p-4"
            >
                <ol className="space-y-5">
                    {chat.messages.map((m) => (
                        <MessageItem key={m.id} message={m} participant={chat.nama} initial={initial} />
                    ))}
                </ol>
            </div>
            {chat.ditutup ? (
                <p className="text-sm text-[var(--adm-text-2)]">Percakapan untuk tiket ini sudah ditutup.</p>
            ) : chat.boleh_balas ? (
                <form onSubmit={submit} className="flex items-center gap-2" data-tour="tiketdetail.chat-balas">
                    <label htmlFor="chat-tiket" className="sr-only">
                        Balasan chat untuk {chat.nama}
                    </label>
                    <input
                        id="chat-tiket"
                        value={reply.data.body}
                        onChange={(e) => reply.setData('body', e.target.value)}
                        placeholder={`Balas ${chat.nama} di chat…`}
                        autoComplete="off"
                        className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--adm-border-strong)] bg-[var(--acd-surface,#fff)] px-3 text-sm text-[var(--adm-text)] outline-none focus:border-[var(--adm-primary)]"
                    />
                    <button
                        type="submit"
                        aria-label="Kirim balasan chat"
                        disabled={reply.processing || reply.data.body.trim() === ''}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--adm-primary)] text-white disabled:opacity-50"
                    >
                        <SendHorizontal className="h-5 w-5" aria-hidden="true" />
                    </button>
                </form>
            ) : (
                <p className="text-sm text-[var(--adm-text-2)]">
                    {chat.petugas ? `Chat ini ditangani ${chat.petugas}.` : 'Terima disposisi dulu untuk membalas warga di chat.'}
                </p>
            )}
            {reply.errors.body && <p className="text-xs font-semibold text-[var(--adm-danger)]">{reply.errors.body}</p>}
        </div>
    );
}
