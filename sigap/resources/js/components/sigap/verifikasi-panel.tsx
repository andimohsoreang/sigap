import { PROVINCE_OPTIONS } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import { Link, useForm } from '@inertiajs/react';
import { Building2, Ticket, Waypoints, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

export interface ReferralPortal {
    kode: string;
    nama: string;
    kegunaan: string;
    url: string;
    /** Hasil cek terakhir; hanya keterangan, portal tetap dapat dipilih. */
    tersedia: boolean | null;
    /** Jenis laporan dan data yang diisi warga di chat sebelum membuka portal. */
    jenis: { nama: string; kolom: { label: string; wajib: boolean }[] }[];
}

export interface UnitOption {
    id: number;
    name: string;
    depth: number;
}

export interface TicketOptions {
    kategori: { id: number; name: string }[];
    dampak: { value: string; label: string; hari: number }[];
}

interface TicketSuggestion {
    judul: string;
    uraian: string;
    category_id: number | null;
    impact: string;
    alasan: string | null;
    sumber: 'ai' | 'kata_kunci';
    nama: string;
    telepon: string;
    /** Dari kartu Kenalan warga. */
    provinsi: string | null;
    lokasi: string | null;
}

/**
 * Verifikasi percakapan lalu jadikan tiket: ditangani unit kerja langsung,
 * atau warga dirujuk ke portal lain dan tetap dikawal sampai selesai.
 *
 * Isian disarankan asisten (kategori, dampak, judul, uraian; provinsi & lokasi
 * dari kartu Kenalan warga); petugas memeriksa, memilih disposisi, lalu
 * menerbitkan. Percakapan tetap terbuka sampai tiketnya selesai.
 */
export function VerificationPanel({
    conversationId,
    options,
    portals,
    suggestedPortal,
    units,
    canDispose,
    onCancel,
}: {
    conversationId: number;
    options: TicketOptions;
    portals: ReferralPortal[];
    suggestedPortal: string | null;
    units: UnitOption[];
    /** Punya akses Disposisi tingkat Kelola. */
    canDispose: boolean;
    onCancel: () => void;
}) {
    const initialPortal = portals.find((p) => p.kode === suggestedPortal) ?? null;
    const [loading, setLoading] = useState(true);
    const [suggestion, setSuggestion] = useState<TicketSuggestion | null>(null);
    const [showText, setShowText] = useState(false);
    const form = useForm({
        sumber_laporan: 'live_chat',
        percakapan_id: conversationId,
        nama: '',
        telepon: '',
        judul: '',
        uraian: '',
        provinsi: '',
        lokasi: '',
        category_id: '',
        impact: 'sedang',
        portal: initialPortal?.kode ?? '',
        jenis_rujukan: initialPortal?.jenis.length === 1 ? initialPortal.jenis[0].nama : '',
        catatan_warga: '',
        unit_id: '',
        catatan_disposisi: '',
    });
    const referring = form.data.portal !== '';
    const portal = portals.find((p) => p.kode === form.data.portal) ?? null;
    const reportType = portal?.jenis.find((j) => j.nama === form.data.jenis_rujukan) ?? null;
    const pickPortal = (p: ReferralPortal | null) =>
        form.setData((d) => ({ ...d, portal: p?.kode ?? '', jenis_rujukan: p?.jenis.length === 1 ? p.jenis[0].nama : '' }));
    const missing =
        form.data.provinsi === '' ||
        form.data.category_id === '' ||
        form.data.judul.trim() === '' ||
        (portal !== null && portal.jenis.length > 0 && reportType === null);

    useEffect(() => {
        let alive = true;
        fetch(`/admin/chat/${conversationId}/saran-tiket`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
            .then((r) => (r.ok ? (r.json() as Promise<TicketSuggestion>) : null))
            .then((s) => {
                if (!alive || !s) return;
                setSuggestion(s);
                form.setData((d) => ({
                    ...d,
                    nama: s.nama,
                    telepon: s.telepon,
                    judul: s.judul,
                    uraian: s.uraian,
                    provinsi: s.provinsi ?? '',
                    lokasi: s.lokasi ?? '',
                    category_id: s.category_id ? String(s.category_id) : '',
                    impact: s.impact,
                }));
            })
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversationId]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/admin/input-manual', { preserveScroll: true, onSuccess: onCancel });
    };

    const suggested = (field: 'category_id', id: string) =>
        suggestion && id !== '' && String(suggestion[field] ?? '') === id ? (
            <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Saran</span>
        ) : null;
    const selectClass = 'focus:border-primary h-10 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 text-sm outline-none';

    if (loading) {
        return <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">Asisten menyiapkan isian tiket…</div>;
    }

    return (
        <form onSubmit={submit} className="space-y-4">
            <fieldset data-tour="pesan.verifikasi-jalur">
                <legend className="mb-2 text-sm font-semibold text-gray-900">1. Siapa yang menangani?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    <Choice
                        active={!referring}
                        icon={Building2}
                        title="Unit kerja"
                        text="Ditangani langsung oleh unit di Kementerian."
                        onClick={() => pickPortal(null)}
                    />
                    <Choice
                        active={referring}
                        icon={Waypoints}
                        title="Dirujuk ke portal"
                        text="Warga mengisi data di chat, lalu melapor di portal tujuan. Tiket tetap dikawal."
                        onClick={() => pickPortal(portal ?? initialPortal ?? portals[0] ?? null)}
                        disabled={portals.length === 0}
                    />
                </div>
            </fieldset>

            {referring && (
                <div data-tour="pesan.verifikasi-portal" className="space-y-3 rounded-lg border border-gray-200 bg-[var(--acd-surface,#fff)] p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="tiket-portal" className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                                Portal tujuan
                                {suggestedPortal && form.data.portal === suggestedPortal && (
                                    <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Saran</span>
                                )}
                            </label>
                            <select
                                id="tiket-portal"
                                value={form.data.portal}
                                onChange={(e) => pickPortal(portals.find((p) => p.kode === e.target.value) ?? null)}
                                className={selectClass}
                            >
                                {portals.map((p) => (
                                    <option key={p.kode} value={p.kode}>
                                        {p.nama}
                                    </option>
                                ))}
                            </select>
                            {form.errors.portal && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.portal}</p>}
                        </div>
                        {portal && portal.jenis.length > 0 && (
                            <div>
                                <label htmlFor="tiket-jenis-rujukan" className="mb-1 block text-xs font-semibold text-gray-700">
                                    Jenis laporan
                                </label>
                                <select
                                    id="tiket-jenis-rujukan"
                                    value={form.data.jenis_rujukan}
                                    onChange={(e) => form.setData('jenis_rujukan', e.target.value)}
                                    className={cn(selectClass, form.data.jenis_rujukan === '' && 'border-amber-400')}
                                >
                                    <option value="">Pilih jenis laporan…</option>
                                    {portal.jenis.map((j) => (
                                        <option key={j.nama} value={j.nama}>
                                            {j.nama}
                                        </option>
                                    ))}
                                </select>
                                {form.errors.jenis_rujukan && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.jenis_rujukan}</p>}
                            </div>
                        )}
                    </div>
                    {portal?.tersedia === false && <p className="text-xs text-gray-600">Status portal: tidak terjangkau saat dicek terakhir.</p>}
                    {reportType && (
                        <p className="text-xs text-gray-600">
                            Yang diisi warga di chat: {reportType.kolom.map((k) => k.label + (k.wajib ? '' : ' (opsional)')).join(', ')}.
                        </p>
                    )}
                    <div>
                        <label htmlFor="tiket-catatan-warga" className="mb-1 block text-xs font-semibold text-gray-700">
                            Pesan untuk warga (opsional)
                        </label>
                        <input
                            id="tiket-catatan-warga"
                            value={form.data.catatan_warga}
                            onChange={(e) => form.setData('catatan_warga', e.target.value)}
                            maxLength={1000}
                            placeholder="Mis. siapkan foto batas lahan sebelum mengisi."
                            className={selectClass}
                        />
                    </div>
                </div>
            )}

            <div className="border-t border-gray-200 pt-4">
                <h3 className="text-sm font-semibold text-gray-900">2. Periksa isian tiket</h3>
                <p className="mt-0.5 text-sm text-gray-600">Nomor tiket otomatis dikirim ke chat warga.</p>
                {/* Alasan yang memuat istilah basis data tidak membantu petugas. */}
                {suggestion?.alasan && !/_id\b|\bnull\b/i.test(suggestion.alasan) && (
                    <p className="mt-2 rounded-md bg-violet-50 px-3 py-2 text-xs text-violet-900">
                        <span className="font-semibold">Alasan saran asisten:</span> {suggestion.alasan}
                    </p>
                )}
            </div>

            <div>
                <label htmlFor="tiket-judul" className="mb-1 block text-xs font-semibold text-gray-700">
                    Judul
                </label>
                <input id="tiket-judul" value={form.data.judul} onChange={(e) => form.setData('judul', e.target.value)} className={selectClass} />
                {form.errors.judul && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.judul}</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                <div>
                    <label htmlFor="tiket-provinsi" className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                        Provinsi asal
                        {suggestion?.provinsi && form.data.provinsi === suggestion.provinsi && (
                            <span className="ml-1.5 rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">Dari warga</span>
                        )}
                    </label>
                    <select
                        id="tiket-provinsi"
                        value={form.data.provinsi}
                        onChange={(e) => form.setData('provinsi', e.target.value)}
                        className={cn(selectClass, form.data.provinsi === '' && 'border-amber-400')}
                    >
                        <option value="">Pilih provinsi…</option>
                        {PROVINCE_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                                {p}
                            </option>
                        ))}
                    </select>
                    {form.errors.provinsi && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.provinsi}</p>}
                    <input
                        aria-label="Kabupaten / kawasan / desa"
                        value={form.data.lokasi}
                        onChange={(e) => form.setData('lokasi', e.target.value)}
                        maxLength={150}
                        placeholder="Kabupaten / kawasan / desa (opsional)"
                        className={cn(selectClass, 'mt-2')}
                    />
                </div>
                <div>
                    <label htmlFor="tiket-kategori" className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                        Kategori {suggested('category_id', form.data.category_id)}
                    </label>
                    <select
                        id="tiket-kategori"
                        value={form.data.category_id}
                        onChange={(e) => form.setData('category_id', e.target.value)}
                        className={cn(selectClass, form.data.category_id === '' && 'border-amber-400')}
                    >
                        <option value="">Pilih kategori…</option>
                        {options.kategori.map((k) => (
                            <option key={k.id} value={k.id}>
                                {k.name}
                            </option>
                        ))}
                    </select>
                    {form.errors.category_id && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.category_id}</p>}
                </div>
            </div>

            <fieldset>
                <legend className="mb-1 flex items-center text-xs font-semibold text-gray-700">
                    Dampak{' '}
                    {suggestion && form.data.impact === suggestion.impact && (
                        <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Saran</span>
                    )}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {options.dampak.map((d) => (
                        <button
                            key={d.value}
                            type="button"
                            aria-pressed={form.data.impact === d.value}
                            onClick={() => form.setData('impact', d.value)}
                            className={cn(
                                'rounded-lg border px-2 py-1.5 text-left text-sm',
                                form.data.impact === d.value
                                    ? 'border-primary bg-primary/5 text-primary'
                                    : 'border-gray-300 bg-[var(--acd-surface,#fff)] text-gray-700 hover:border-gray-400',
                            )}
                        >
                            <span className="block font-medium">{d.label}</span>
                            <span className="text-xs text-gray-500">selesai {d.hari} hari kerja</span>
                        </button>
                    ))}
                </div>
            </fieldset>

            <div>
                <button
                    type="button"
                    onClick={() => setShowText((v) => !v)}
                    aria-expanded={showText}
                    className="text-primary text-xs font-medium hover:underline"
                >
                    {showText ? 'Sembunyikan uraian' : 'Lihat / ubah uraian'}
                </button>
                {showText && (
                    <textarea
                        aria-label="Uraian"
                        rows={6}
                        value={form.data.uraian}
                        onChange={(e) => form.setData('uraian', e.target.value)}
                        className="focus:border-primary mt-2 w-full rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 py-2 text-sm outline-none"
                    />
                )}
                {form.errors.uraian && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.uraian}</p>}
            </div>

            {canDispose && (
                <div data-tour="pesan.verifikasi-unit" className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label htmlFor="tiket-unit" className="mb-1 block text-xs font-semibold text-gray-700">
                            3. Disposisi ke unit kerja
                        </label>
                        <select
                            id="tiket-unit"
                            value={form.data.unit_id}
                            onChange={(e) => form.setData('unit_id', e.target.value)}
                            className={selectClass}
                        >
                            <option value="">Nanti saja, saya pegang dulu</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {'\u00A0\u00A0'.repeat(u.depth)}
                                    {u.name}
                                </option>
                            ))}
                        </select>
                        {form.errors.unit_id && <p className="mt-1 text-xs font-semibold text-rose-600">{form.errors.unit_id}</p>}
                    </div>
                    {form.data.unit_id !== '' && (
                        <div>
                            <label htmlFor="tiket-instruksi" className="mb-1 block text-xs font-semibold text-gray-700">
                                Instruksi untuk unit (opsional)
                            </label>
                            <input
                                id="tiket-instruksi"
                                value={form.data.catatan_disposisi}
                                onChange={(e) => form.setData('catatan_disposisi', e.target.value)}
                                maxLength={2000}
                                className={selectClass}
                            />
                        </div>
                    )}
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/input-manual?percakapan=${conversationId}`} className="text-xs text-gray-500 hover:text-gray-800 hover:underline">
                    Perlu lampiran atau NIK? Buka formulir lengkap
                </Link>
                <div className="flex gap-2">
                    <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={form.processing || missing}
                        className="bg-primary hover:bg-primary/90 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                    >
                        <Ticket className="h-4 w-4" aria-hidden="true" /> {referring ? 'Terbitkan & rujuk' : 'Terbitkan tiket'}
                    </button>
                </div>
            </div>
        </form>
    );
}

function Choice({
    active,
    icon: Icon,
    title,
    text,
    onClick,
    disabled = false,
}: {
    active: boolean;
    icon: LucideIcon;
    title: string;
    text: string;
    onClick: () => void;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            disabled={disabled}
            className={cn(
                'flex items-start gap-2.5 rounded-lg border p-3 text-left disabled:opacity-50',
                active ? 'border-primary bg-primary/5' : 'border-gray-300 bg-[var(--acd-surface,#fff)] hover:border-gray-400',
            )}
        >
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-primary' : 'text-gray-500')} aria-hidden="true" />
            <span>
                <span className={cn('block text-sm font-medium', active ? 'text-primary' : 'text-gray-900')}>{title}</span>
                <span className="block text-xs text-gray-600">{text}</span>
            </span>
        </button>
    );
}
