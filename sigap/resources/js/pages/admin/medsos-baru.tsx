import { PlatformIcon } from '@/components/sigap/platform-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout from '@/layouts/admin-layout';
import { PROVINCE_OPTIONS } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import { Link, useForm } from '@inertiajs/react';
import { CheckCircle2, Image as ImageIcon, LoaderCircle, Paperclip, Ticket, Waypoints, type LucideIcon } from 'lucide-react';
import { type FormEvent, type ReactNode } from 'react';

interface Props {
    platforms: { value: string; label: string }[];
    categories: { id: number; name: string }[];
    portals: { id: number; name: string; purpose: string | null }[];
    impacts: { value: string; label: string; respons_jam: number; selesai_hari: number }[];
}

type Tindak = 'tiket' | 'rujuk' | 'dijawab';

const TINDAK: { value: Tindak; label: string; desc: string; icon: LucideIcon; tour: string }[] = [
    {
        value: 'tiket',
        label: 'Jadikan tiket',
        desc: 'Aduan perlu ditangani unit kerja. Tiket terbit dengan batas waktu SLA.',
        icon: Ticket,
        tour: 'medsosbaru.tindak-tiket',
    },
    {
        value: 'rujuk',
        label: 'Rujuk ke portal',
        desc: 'Ditangani layanan lain, misalnya Trans Tuntas atau SIBARDUKTRANS.',
        icon: Waypoints,
        tour: 'medsosbaru.tindak-rujuk',
    },
    {
        value: 'dijawab',
        label: 'Sudah dijawab di medsos',
        desc: 'Cukup informasi. Jawaban sudah diposting di kolom komentar atau pesan.',
        icon: CheckCircle2,
        tour: 'medsosbaru.tindak-dijawab',
    },
];

/** Waktu sekarang untuk isian datetime-local (zona waktu perangkat). */
function nowLocal(): string {
    const d = new Date();
    d.setSeconds(0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function MedsosBaru({ platforms, categories, portals, impacts }: Props) {
    const { data, setData, post, transform, processing, errors, progress } = useForm({
        platform: 'instagram',
        akun: '',
        tautan: '',
        waktu_posting: nowLocal(),
        judul: '',
        isi: '',
        category_id: '',
        provinsi: '',
        lokasi: '',
        nama: '',
        telepon: '',
        tangkapan: null as File | null,
        tindak_lanjut: 'tiket' as Tindak,
        impact: 'sedang',
        portal_id: '',
        catatan: '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        // Isian datetime-local tanpa zona waktu: kirim sebagai waktu UTC agar server tidak salah baca.
        transform((d) => ({ ...d, waktu_posting: d.waktu_posting ? new Date(d.waktu_posting).toISOString() : '' }));
        post('/admin/medsos', { forceFormData: true, preserveScroll: true });
    };

    const tombol = data.tindak_lanjut === 'tiket' ? 'Catat dan terbitkan tiket' : data.tindak_lanjut === 'rujuk' ? 'Catat dan rujuk' : 'Catat aduan';

    return (
        <AdminLayout title="Catat aduan media sosial" subtitle="Salin aduan dari postingan, komentar, atau pesan di akun media sosial Kementerian.">
            <form onSubmit={submit} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0 space-y-6">
                    <Step no={1} title="Postingan" hint="Dari mana aduan ini datang?" data-tour="medsosbaru.postingan">
                        <fieldset data-tour="medsosbaru.platform">
                            <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                                Platform <span className="text-[var(--adm-danger)]">*</span>
                            </legend>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {platforms.map((p) => {
                                    const on = data.platform === p.value;
                                    return (
                                        <button
                                            key={p.value}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => setData('platform', p.value)}
                                            className={cn(
                                                'flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-[13.5px] font-medium transition-colors',
                                                on
                                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]'
                                                    : 'border-[var(--adm-border)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)]',
                                            )}
                                        >
                                            <PlatformIcon platform={p.value} className="h-4 w-4 shrink-0" />
                                            {p.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field
                                label="Akun pengadu"
                                required
                                error={errors.akun}
                                hint="Nama akun seperti tertulis di media sosial."
                                data-tour="medsosbaru.akun"
                            >
                                <Input value={data.akun} onChange={(e) => setData('akun', e.target.value)} maxLength={120} placeholder="@nama_akun" />
                            </Field>
                            <Field label="Waktu postingan" required error={errors.waktu_posting} data-tour="medsosbaru.waktu">
                                <Input type="datetime-local" value={data.waktu_posting} onChange={(e) => setData('waktu_posting', e.target.value)} />
                            </Field>
                            <Field
                                label="Tautan postingan"
                                error={errors.tautan}
                                hint="Salin dari tombol Bagikan di aplikasi media sosial."
                                className="sm:col-span-2"
                                data-tour="medsosbaru.tautan"
                            >
                                <Input
                                    type="url"
                                    value={data.tautan}
                                    onChange={(e) => setData('tautan', e.target.value)}
                                    placeholder="https://www.instagram.com/p/…"
                                />
                            </Field>
                        </div>
                        <div className="mt-5" data-tour="medsosbaru.tangkapan">
                            <p className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">Tangkapan layar</p>
                            <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-[var(--adm-border-strong)] bg-[var(--adm-surface-2)] px-4 py-4 transition-colors focus-within:border-[var(--adm-primary)] hover:border-[var(--adm-primary)]">
                                {data.tangkapan ? (
                                    <Paperclip className="h-5 w-5 shrink-0 text-[var(--adm-primary)]" aria-hidden="true" />
                                ) : (
                                    <ImageIcon className="h-5 w-5 shrink-0 text-[var(--adm-text-2)]" aria-hidden="true" />
                                )}
                                <span className="min-w-0 text-sm">
                                    <span className="block truncate font-semibold text-[var(--adm-text)]">
                                        {data.tangkapan ? data.tangkapan.name : 'Pilih gambar tangkapan layar'}
                                    </span>
                                    <span className="block text-xs text-[var(--adm-text-2)]">
                                        JPG, PNG, atau PDF, maks 5 MB. Bukti tetap ada bila postingan dihapus.
                                    </span>
                                </span>
                                <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.pdf"
                                    className="sr-only"
                                    onChange={(e) => setData('tangkapan', e.target.files?.[0] ?? null)}
                                />
                            </label>
                            {progress && <p className="mt-1 text-xs text-[var(--adm-text-2)]">Mengunggah {progress.percentage}%</p>}
                            {errors.tangkapan && <p className="mt-2 text-xs font-semibold text-[var(--adm-danger)]">{errors.tangkapan}</p>}
                        </div>
                    </Step>

                    <Step no={2} title="Isi aduan" hint="Apa masalahnya dan di mana?" data-tour="medsosbaru.aduan">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field label="Judul singkat" required error={errors.judul} className="sm:col-span-2">
                                <Input
                                    value={data.judul}
                                    onChange={(e) => setData('judul', e.target.value)}
                                    maxLength={255}
                                    placeholder="Mis. Lahan usaha II belum diterima"
                                />
                            </Field>
                            <Field
                                label="Isi aduan"
                                required
                                error={errors.isi}
                                hint="Salin atau ringkas isi postingan apa adanya."
                                className="sm:col-span-2"
                            >
                                <Textarea
                                    value={data.isi}
                                    onChange={(e) => setData('isi', e.target.value)}
                                    rows={5}
                                    placeholder="Tulis isi aduan dari postingan…"
                                />
                            </Field>
                            <Field label="Kategori" required error={errors.category_id} data-tour="medsosbaru.kategori">
                                <Select value={data.category_id} onValueChange={(v) => setData('category_id', v)}>
                                    <SelectTrigger aria-label="Kategori">
                                        <SelectValue placeholder="Pilih kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {categories.map((c) => (
                                            <SelectItem key={c.id} value={String(c.id)}>
                                                {c.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Provinsi" error={errors.provinsi}>
                                <Select value={data.provinsi} onValueChange={(v) => setData('provinsi', v)}>
                                    <SelectTrigger aria-label="Provinsi">
                                        <SelectValue placeholder="Pilih provinsi bila disebut" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PROVINCE_OPTIONS.map((p) => (
                                            <SelectItem key={p} value={p}>
                                                {p}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Kabupaten / kawasan / desa" error={errors.lokasi}>
                                <Input
                                    value={data.lokasi}
                                    onChange={(e) => setData('lokasi', e.target.value)}
                                    maxLength={150}
                                    placeholder="Mis. Kab. Merauke, SP 2 Kurik"
                                />
                            </Field>
                            <Field label="Nama asli pengadu" error={errors.nama} hint="Opsional, bila disebut di pesan.">
                                <Input value={data.nama} onChange={(e) => setData('nama', e.target.value)} maxLength={150} />
                            </Field>
                            <Field label="No. telepon / WhatsApp" error={errors.telepon} hint="Opsional, bila pengadu memberikannya.">
                                <Input
                                    value={data.telepon}
                                    onChange={(e) => setData('telepon', e.target.value)}
                                    inputMode="tel"
                                    maxLength={30}
                                    placeholder="08…"
                                />
                            </Field>
                        </div>
                    </Step>

                    <Step no={3} title="Tindak lanjut" hint="Apa yang dilakukan untuk aduan ini?" data-tour="medsosbaru.tindak">
                        <fieldset>
                            <legend className="sr-only">Tindak lanjut</legend>
                            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                                {TINDAK.map((t) => {
                                    const on = data.tindak_lanjut === t.value;
                                    const Icon = t.icon;
                                    return (
                                        <button
                                            key={t.value}
                                            type="button"
                                            aria-pressed={on}
                                            data-tour={t.tour}
                                            onClick={() =>
                                                setData((d) => ({
                                                    ...d,
                                                    tindak_lanjut: t.value,
                                                    catatan: t.value === d.tindak_lanjut ? d.catatan : '',
                                                }))
                                            }
                                            className={cn(
                                                'rounded-lg border p-3 text-left transition-colors',
                                                on
                                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                                    : 'border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]',
                                            )}
                                        >
                                            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                {t.label}
                                            </span>
                                            <span className="mt-1 block text-xs text-[var(--adm-text-2)]">{t.desc}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>

                        {data.tindak_lanjut === 'tiket' && (
                            <fieldset className="mt-5" data-tour="medsosbaru.dampak">
                                <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                                    Dampak <span className="text-[var(--adm-danger)]">*</span>
                                </legend>
                                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                                    {impacts.map((i) => (
                                        <button
                                            key={i.value}
                                            type="button"
                                            aria-pressed={data.impact === i.value}
                                            onClick={() => setData('impact', i.value)}
                                            className={cn(
                                                'rounded-lg border p-3 text-left',
                                                data.impact === i.value
                                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                                    : 'border-[var(--adm-border)]',
                                            )}
                                        >
                                            <span className="block text-sm font-semibold text-[var(--adm-text)]">{i.label}</span>
                                            <span className="mt-1 block text-xs text-[var(--adm-text-2)]">Selesai {i.selesai_hari} hari kerja</span>
                                        </button>
                                    ))}
                                </div>
                                {errors.impact && <p className="mt-2 text-xs font-semibold text-[var(--adm-danger)]">{errors.impact}</p>}
                            </fieldset>
                        )}

                        {data.tindak_lanjut === 'rujuk' && (
                            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <Field label="Portal tujuan" required error={errors.portal_id} data-tour="medsosbaru.portal">
                                    <Select value={data.portal_id} onValueChange={(v) => setData('portal_id', v)}>
                                        <SelectTrigger aria-label="Portal tujuan">
                                            <SelectValue placeholder="Pilih portal" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {portals.map((p) => (
                                                <SelectItem key={p.id} value={String(p.id)}>
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </Field>
                                <Field label="Catatan rujukan" error={errors.catatan} hint="Mis. tautan yang dikirim ke pengadu.">
                                    <Input value={data.catatan} onChange={(e) => setData('catatan', e.target.value)} maxLength={2000} />
                                </Field>
                            </div>
                        )}

                        {data.tindak_lanjut === 'dijawab' && (
                            <Field label="Jawaban yang diposting" required error={errors.catatan} className="mt-5" data-tour="medsosbaru.jawaban">
                                <Textarea
                                    value={data.catatan}
                                    onChange={(e) => setData('catatan', e.target.value)}
                                    rows={3}
                                    placeholder="Salin balasan yang sudah dikirim ke pengadu…"
                                />
                            </Field>
                        )}
                    </Step>
                </div>

                <aside className="space-y-4 lg:sticky lg:top-24">
                    <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-5">
                        <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">Simpan aduan</h2>
                        <p className="mt-1 text-[13px] text-[var(--adm-text-2)]">
                            Aduan masuk ke rekap media sosial.{' '}
                            {data.tindak_lanjut === 'tiket'
                                ? 'Tiket langsung terbit dan bisa didisposisikan ke unit kerja.'
                                : 'Tidak ada tiket yang diterbitkan.'}
                        </p>
                        <Button type="submit" disabled={processing} className="mt-4 w-full" data-tour="medsosbaru.simpan">
                            {processing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                            {tombol}
                        </Button>
                        <Link href="/admin/medsos" className="mt-2 block text-center text-sm text-[var(--adm-text-2)] hover:underline">
                            Batal, kembali ke rekap
                        </Link>
                    </div>
                </aside>
            </form>
        </AdminLayout>
    );
}

function Step({ no, title, hint, children, ...rest }: { no: number; title: string; hint: string; children: ReactNode; 'data-tour'?: string }) {
    return (
        <section {...rest} className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
            <header className="flex items-start gap-3 border-b border-[var(--adm-border)] px-5 py-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary)] text-sm font-semibold text-white">
                    {no}
                </span>
                <div>
                    <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">{title}</h2>
                    <p className="text-[13px] text-[var(--adm-text-2)]">{hint}</p>
                </div>
            </header>
            <div className="p-5">{children}</div>
        </section>
    );
}

function Field({
    label,
    required,
    error,
    hint,
    className,
    children,
    ...rest
}: {
    label: string;
    required?: boolean;
    error?: string;
    hint?: string;
    className?: string;
    children: ReactNode;
    'data-tour'?: string;
}) {
    return (
        <label {...rest} className={cn('block space-y-1.5', className)}>
            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">
                {label} {required && <span className="text-[var(--adm-danger)]">*</span>}
            </span>
            {children}
            {hint && !error && <span className="block text-xs text-[var(--adm-text-2)]">{hint}</span>}
            {error && <span className="block text-xs font-semibold text-[var(--adm-danger)]">{error}</span>}
        </label>
    );
}
