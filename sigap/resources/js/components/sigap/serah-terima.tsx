import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { router, useForm } from '@inertiajs/react';
import { Coffee, Headset } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

/** Petugas yang bisa menerima pekerjaan, dengan beban terbukanya. */
export interface Colleague {
    id: number;
    nama: string;
    /** Hanya petugas layanan: Sedang Melayani atau Istirahat. */
    melayani?: boolean;
    aktif: number;
}

/**
 * Daftar pilihan rekan. Rekan yang beristirahat tetap terlihat (supaya jelas
 * kenapa tidak bisa dipilih) tetapi tidak bisa dipilih.
 */
function ColleaguePicker({
    name,
    colleagues,
    value,
    onChange,
    unit = 'percakapan',
}: {
    name: string;
    colleagues: Colleague[];
    value: number | null;
    onChange: (id: number) => void;
    unit?: string;
}) {
    if (colleagues.length === 0) {
        return <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">Belum ada rekan lain yang bisa menerima.</p>;
    }
    return (
        <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-gray-900">Pilih rekan</legend>
            <div className="max-h-60 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                {colleagues.map((c) => {
                    const away = c.melayani === false;
                    return (
                        <label
                            key={c.id}
                            className={cn(
                                'flex items-center gap-3 px-3 py-2.5 text-sm',
                                away ? 'cursor-not-allowed bg-gray-50 text-gray-500' : 'cursor-pointer hover:bg-gray-50',
                                value === c.id && 'bg-sky-50',
                            )}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={c.id}
                                disabled={away}
                                checked={value === c.id}
                                onChange={() => onChange(c.id)}
                                className="accent-[var(--color-primary,#0e5b72)]"
                            />
                            <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{c.nama}</span>
                            <span className={cn('shrink-0 text-xs', away ? 'text-orange-700' : 'text-gray-600')}>
                                {away ? 'Istirahat' : `${c.aktif} ${unit} aktif`}
                            </span>
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}

/** Rekan yang sedang melayani dengan beban paling sedikit: pilihan awal. */
function lightest(colleagues: Colleague[]): number | null {
    const ready = colleagues.filter((c) => c.melayani !== false);
    if (ready.length === 0) return null;
    return ready.reduce((a, b) => (b.aktif < a.aktif ? b : a)).id;
}

/** Teruskan percakapan Pesan Masuk ke petugas layanan lain, dengan catatan. */
export function TransferChatDialog({
    open,
    onOpenChange,
    conversationId,
    holderId,
    colleagues,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    conversationId: number;
    /** Penanggung jawab yang terlihat sekarang; server menolak bila sudah berubah. */
    holderId: number | null;
    colleagues: Colleague[];
}) {
    const options = colleagues.filter((c) => c.id !== holderId);
    const form = useForm<{ ke: number | null; catatan: string; dari: number | null }>({ ke: lightest(options), catatan: '', dari: holderId });

    useEffect(() => {
        if (open) form.setData({ ke: lightest(options), catatan: '', dari: holderId });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, conversationId]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/chat/${conversationId}/teruskan`, { preserveScroll: true, onSuccess: () => onOpenChange(false) });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Teruskan ke petugas lain</DialogTitle>
                    <DialogDescription>
                        Percakapan langsung pindah ke rekan yang dipilih. Warga diberi tahu, dan rekan menerima catatan Anda.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <ColleaguePicker name="teruskan-ke" colleagues={options} value={form.data.ke} onChange={(id) => form.setData('ke', id)} />
                    <div>
                        <label htmlFor="teruskan-catatan" className="mb-1.5 block text-sm font-medium text-gray-900">
                            Catatan untuk rekan
                        </label>
                        <textarea
                            id="teruskan-catatan"
                            rows={3}
                            maxLength={500}
                            value={form.data.catatan}
                            onChange={(e) => form.setData('catatan', e.target.value)}
                            placeholder="Contoh: Warga menanyakan sertifikat lahan UPT Mahalona. Data sudah dikonfirmasi, tinggal dibuatkan tiket."
                            className="focus:border-primary focus:ring-primary/20 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2"
                        />
                        <p className="mt-1 text-xs text-gray-600">
                            Tulis apa yang sudah dilakukan, supaya rekan tidak perlu bertanya ulang ke warga.
                        </p>
                    </div>
                    {(form.errors.ke || form.errors.catatan) && (
                        <p role="alert" className="text-sm text-red-700">
                            {form.errors.ke ?? form.errors.catatan}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="h-10 rounded-lg px-4 text-sm font-medium text-gray-700 hover:bg-gray-100"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing || form.data.ke === null || form.data.catatan.trim() === ''}
                            className="bg-primary hover:bg-primary/90 h-10 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            Teruskan
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Pindahkan tiket yang sudah diterima unit ke rekan satu unit. */
export function TransferTicketDialog({
    open,
    onOpenChange,
    nomor,
    colleagues,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    nomor: string;
    colleagues: Colleague[];
}) {
    const form = useForm<{ ke: number | null; catatan: string }>({ ke: lightest(colleagues), catatan: '' });

    useEffect(() => {
        if (open) form.setData({ ke: lightest(colleagues), catatan: '' });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, nomor]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/admin/tiket/${nomor}/pindah-petugas`, { preserveScroll: true, onSuccess: () => onOpenChange(false) });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Pindahkan ke rekan satu unit</DialogTitle>
                    <DialogDescription>
                        Tiket langsung pindah ke rekan yang dipilih, termasuk chat dengan warga. Catatan Anda disimpan sebagai catatan internal tiket.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <ColleaguePicker
                        name="pindah-ke"
                        colleagues={colleagues}
                        value={form.data.ke}
                        onChange={(id) => form.setData('ke', id)}
                        unit="tiket"
                    />
                    <div>
                        <label htmlFor="pindah-catatan" className="mb-1.5 block text-sm font-medium text-gray-900">
                            Catatan untuk rekan
                        </label>
                        <textarea
                            id="pindah-catatan"
                            rows={3}
                            maxLength={1000}
                            value={form.data.catatan}
                            onChange={(e) => form.setData('catatan', e.target.value)}
                            placeholder="Contoh: Sudah dicek ke data kawasan, tinggal menunggu jawaban Dinas setempat."
                            className="focus:border-primary focus:ring-primary/20 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:ring-2"
                        />
                    </div>
                    {(form.errors.ke || form.errors.catatan) && (
                        <p role="alert" className="text-sm text-red-700">
                            {form.errors.ke ?? form.errors.catatan}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="h-10 rounded-lg px-4 text-sm font-medium text-gray-700 hover:bg-gray-100"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing || form.data.ke === null || form.data.catatan.trim() === ''}
                            className="bg-primary hover:bg-primary/90 h-10 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            Pindahkan
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

type BreakMode = 'otomatis' | 'pilih' | 'antrean';

/**
 * Tombol status petugas layanan di bilah atas: "Sedang Melayani" atau
 * "Istirahat". Sebelum istirahat, petugas memilih ke mana percakapannya pindah.
 */
export function ServingToggle({ serving }: { serving: boolean }) {
    const [open, setOpen] = useState(false);
    const [info, setInfo] = useState<{ petugas: Colleague[]; dipegang: number } | null>(null);
    const [mode, setMode] = useState<BreakMode>('otomatis');
    const [to, setTo] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setInfo(null);
        setMode('otomatis');
        fetch('/admin/petugas-layanan', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (!d) return;
                setInfo(d);
                setTo(lightest(d.petugas));
            })
            .catch(() => setInfo({ petugas: [], dipegang: 0 }));
    }, [open]);

    const post = (data: { melayani: boolean; alihkan?: BreakMode; ke?: number | null }) => {
        setBusy(true);
        router.post('/admin/status-layanan', data, {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
            onFinish: () => setBusy(false),
        });
    };

    const ready = (info?.petugas ?? []).filter((c) => c.melayani !== false);

    return (
        <>
            <button
                type="button"
                data-tour="admin.status-layanan"
                onClick={() => (serving ? setOpen(true) : post({ melayani: true }))}
                disabled={busy}
                title={serving ? 'Klik untuk istirahat' : 'Klik untuk kembali melayani'}
                className={cn(
                    'flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-semibold transition-colors',
                    serving
                        ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                        : 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100',
                )}
            >
                {serving ? <Headset className="h-4 w-4" aria-hidden="true" /> : <Coffee className="h-4 w-4" aria-hidden="true" />}
                <span className="hidden sm:inline">{serving ? 'Sedang Melayani' : 'Istirahat'}</span>
            </button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Istirahat dulu?</DialogTitle>
                        <DialogDescription>
                            Selama istirahat, Anda tidak menerima percakapan yang diteruskan. Pesan Masuk tetap bisa dibuka.
                        </DialogDescription>
                    </DialogHeader>
                    {info === null ? (
                        <p className="text-sm text-gray-600">Memuat…</p>
                    ) : (
                        <div className="space-y-4">
                            {info.dipegang === 0 ? (
                                <p className="text-sm text-gray-700">Tidak ada percakapan yang sedang Anda tangani.</p>
                            ) : (
                                <fieldset className="space-y-2">
                                    <legend className="mb-1 text-sm font-medium text-gray-900">
                                        {info.dipegang} percakapan sedang Anda tangani. Pindahkan ke mana?
                                    </legend>
                                    {(
                                        [
                                            [
                                                'otomatis',
                                                'Bagi otomatis ke rekan',
                                                'Ke rekan yang Sedang Melayani dengan percakapan paling sedikit. Tanpa rekan, kembali ke antrean.',
                                            ],
                                            ['pilih', 'Pilih satu rekan', 'Semua percakapan Anda diserahkan ke rekan yang dipilih.'],
                                            ['antrean', 'Kembalikan ke antrean', 'Percakapan masuk lagi ke Perlu dibalas untuk diambil siapa saja.'],
                                        ] as [BreakMode, string, string][]
                                    ).map(([value, label, hint]) => (
                                        <label
                                            key={value}
                                            className={cn(
                                                'flex cursor-pointer gap-3 rounded-lg border p-3 text-sm',
                                                mode === value ? 'border-sky-400 bg-sky-50' : 'border-gray-200 hover:bg-gray-50',
                                            )}
                                        >
                                            <input
                                                type="radio"
                                                name="mode-istirahat"
                                                value={value}
                                                checked={mode === value}
                                                onChange={() => setMode(value)}
                                                className="mt-0.5 accent-[var(--color-primary,#0e5b72)]"
                                            />
                                            <span>
                                                <span className="block font-semibold text-gray-900">{label}</span>
                                                <span className="block text-gray-600">{hint}</span>
                                            </span>
                                        </label>
                                    ))}
                                    {mode === 'pilih' && (
                                        <ColleaguePicker name="istirahat-ke" colleagues={info.petugas} value={to} onChange={setTo} />
                                    )}
                                    {mode === 'otomatis' && ready.length === 0 && (
                                        <p className="text-sm text-orange-800">
                                            Tidak ada rekan yang Sedang Melayani, jadi percakapan kembali ke antrean.
                                        </p>
                                    )}
                                </fieldset>
                            )}
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="h-10 rounded-lg px-4 text-sm font-medium text-gray-700 hover:bg-gray-100"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    disabled={busy || (mode === 'pilih' && info.dipegang > 0 && to === null)}
                                    onClick={() => post({ melayani: false, alihkan: mode, ke: mode === 'pilih' ? to : null })}
                                    className="h-10 rounded-lg bg-orange-700 px-4 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50"
                                >
                                    Mulai istirahat
                                </button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
