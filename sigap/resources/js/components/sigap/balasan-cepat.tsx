import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { router, useForm } from '@inertiajs/react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';

export interface QuickReply {
    id: number;
    label: string;
    body: string;
}

/** Batas yang sama dengan server (QuickReply::MAX). */
const MAX = 12;

/** Isi placeholder: {nama} = nama depan warga, {salam} = pagi/siang/sore/malam, {petugas} = nama petugas. */
export function fillQuickReply(body: string, nama: string, petugas = ''): string {
    const first = nama === 'Tamu' ? '' : (nama.trim().split(/\s+/)[0] ?? '');
    return body
        .replace(/,?\s*\{nama\}/g, (m) => (first ? m.replace('{nama}', first) : ''))
        .replace(/\{salam\}/g, greeting())
        .replace(/\{petugas\}/g, petugas || 'petugas');
}

/**
 * Pesan perkenalan petugas: nama petugas dan perannya, supaya warga tahu
 * siapa yang melayaninya. Petugas unit menyebut unit kerjanya.
 */
export function introMessage(nama: string, petugas: { nama: string; unit?: string | null; unitScope?: boolean }): string {
    const peran =
        petugas.unitScope && petugas.unit
            ? `dari ${petugas.unit} Kementerian Transmigrasi, yang menangani laporan Anda`
            : 'petugas layanan Contact Center Kementerian Transmigrasi';
    return fillQuickReply(
        `Selamat {salam}, {nama}. Perkenalkan, saya {petugas}, ${peran}. Saya akan membantu Anda sampai urusannya selesai. Silakan sampaikan bila ada yang ingin ditanyakan.`,
        nama,
        petugas.nama,
    );
}

function greeting(): string {
    const h = new Date().getHours();
    return h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam';
}

/** Dialog untuk menambah, mengubah, mengurutkan, dan menghapus balasan cepat. */
export function QuickReplyManager({ open, onOpenChange, replies }: { open: boolean; onOpenChange: (v: boolean) => void; replies: QuickReply[] }) {
    // null = tidak sedang menyunting; 0 = balasan baru.
    const [editing, setEditing] = useState<number | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

    const move = (i: number, dir: -1 | 1) => {
        const ids = replies.map((r) => r.id);
        const j = i + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        router.post('/admin/chat/balasan-cepat/urutan', { urutan: ids }, { preserveScroll: true, preserveState: true, only: ['balasan_cepat'] });
    };
    const remove = (id: number) =>
        router.delete(`/admin/chat/balasan-cepat/${id}`, {
            preserveScroll: true,
            preserveState: true,
            only: ['balasan_cepat', 'flash'],
            onSuccess: () => setConfirmDelete(null),
        });

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                onOpenChange(v);
                if (!v) {
                    setEditing(null);
                    setConfirmDelete(null);
                }
            }}
        >
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Atur balasan cepat</DialogTitle>
                    <DialogDescription>
                        Dipakai bersama semua petugas. Tulis {'{nama}'} untuk nama depan warga, {'{petugas}'} untuk nama Anda, dan {'{salam}'} untuk
                        pagi, siang, sore, atau malam.
                    </DialogDescription>
                </DialogHeader>

                <ol className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                    {replies.length === 0 && <li className="p-4 text-sm text-gray-500">Belum ada balasan cepat.</li>}
                    {replies.map((r, i) =>
                        editing === r.id ? (
                            <li key={r.id} className="bg-gray-50 p-3">
                                <ReplyForm reply={r} onDone={() => setEditing(null)} />
                            </li>
                        ) : (
                            <li key={r.id} className="flex items-start gap-3 p-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-gray-900">{r.label}</span>
                                    <span className="mt-0.5 line-clamp-2 block text-sm text-gray-600">{r.body}</span>
                                </span>
                                {confirmDelete === r.id ? (
                                    <span className="flex shrink-0 items-center gap-1.5 text-sm">
                                        <span className="text-gray-700">Hapus?</span>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDelete(null)}
                                            className="rounded-md px-2 py-1 text-gray-700 hover:bg-gray-100"
                                        >
                                            Batal
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => remove(r.id)}
                                            className="rounded-md bg-red-700 px-2.5 py-1 font-medium text-white hover:bg-red-800"
                                        >
                                            Ya, hapus
                                        </button>
                                    </span>
                                ) : (
                                    <span className="flex shrink-0 items-center gap-0.5">
                                        <IconButton label={`Naikkan ${r.label}`} disabled={i === 0} onClick={() => move(i, -1)}>
                                            <ArrowUp className="h-4 w-4" />
                                        </IconButton>
                                        <IconButton label={`Turunkan ${r.label}`} disabled={i === replies.length - 1} onClick={() => move(i, 1)}>
                                            <ArrowDown className="h-4 w-4" />
                                        </IconButton>
                                        <IconButton label={`Ubah ${r.label}`} onClick={() => setEditing(r.id)}>
                                            <Pencil className="h-4 w-4" />
                                        </IconButton>
                                        <IconButton label={`Hapus ${r.label}`} onClick={() => setConfirmDelete(r.id)} danger>
                                            <Trash2 className="h-4 w-4" />
                                        </IconButton>
                                    </span>
                                )}
                            </li>
                        ),
                    )}
                </ol>

                {editing === 0 ? (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <ReplyForm onDone={() => setEditing(null)} />
                    </div>
                ) : replies.length < MAX ? (
                    <button
                        type="button"
                        onClick={() => setEditing(0)}
                        className="hover:border-primary hover:text-primary flex h-10 items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 text-sm font-medium text-gray-700"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" /> Tambah balasan cepat
                    </button>
                ) : (
                    <p className="text-sm text-gray-600">Sudah {MAX} balasan cepat. Hapus yang jarang dipakai untuk menambah yang baru.</p>
                )}
            </DialogContent>
        </Dialog>
    );
}

function ReplyForm({ reply, onDone }: { reply?: QuickReply; onDone: () => void }) {
    const form = useForm({ label: reply?.label ?? '', body: reply?.body ?? '' });
    const submit = (e: FormEvent) => {
        e.preventDefault();
        const opts = { preserveScroll: true, preserveState: true, only: ['balasan_cepat', 'flash', 'errors'], onSuccess: onDone };
        if (reply) form.put(`/admin/chat/balasan-cepat/${reply.id}`, opts);
        else form.post('/admin/chat/balasan-cepat', opts);
    };
    const preview = form.data.body.trim() ? fillQuickReply(form.data.body, 'Budi Santoso') : '';

    return (
        <form onSubmit={submit} className="space-y-3">
            <div>
                <label htmlFor={`qr-label-${reply?.id ?? 'baru'}`} className="mb-1 block text-xs font-semibold text-gray-700">
                    Nama tombol
                </label>
                <input
                    id={`qr-label-${reply?.id ?? 'baru'}`}
                    value={form.data.label}
                    onChange={(e) => form.setData('label', e.target.value)}
                    maxLength={40}
                    placeholder="Mis. Jam layanan"
                    autoFocus
                    className="focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none"
                />
                {form.errors.label && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.label}</p>}
            </div>
            <div>
                <label htmlFor={`qr-body-${reply?.id ?? 'baru'}`} className="mb-1 block text-xs font-semibold text-gray-700">
                    Isi balasan
                </label>
                <textarea
                    id={`qr-body-${reply?.id ?? 'baru'}`}
                    rows={3}
                    value={form.data.body}
                    onChange={(e) => form.setData('body', e.target.value)}
                    maxLength={1000}
                    placeholder="Selamat {salam}, {nama}. …"
                    className="focus:border-primary w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm outline-none"
                />
                {form.errors.body && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.body}</p>}
                {preview && (
                    <p className="mt-1.5 text-xs text-gray-600">
                        Contoh untuk warga bernama Budi Santoso: <span className="text-gray-900">{preview}</span>
                    </p>
                )}
            </div>
            <div className="flex justify-end gap-2">
                <button type="button" onClick={onDone} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={form.processing || form.data.label.trim() === '' || form.data.body.trim() === ''}
                    className="bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                    {reply ? 'Simpan' : 'Tambahkan'}
                </button>
            </div>
        </form>
    );
}

function IconButton({
    label,
    onClick,
    disabled,
    danger,
    children,
}: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    danger?: boolean;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
            title={label}
            className={cn(
                'rounded-md p-1.5 text-gray-600 disabled:opacity-30',
                danger ? 'hover:bg-red-50 hover:text-red-700' : 'hover:bg-gray-100 hover:text-gray-900',
            )}
        >
            {children}
        </button>
    );
}
