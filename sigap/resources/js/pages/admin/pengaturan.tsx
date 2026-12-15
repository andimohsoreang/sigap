import KanalPublikForm from '@/components/sigap/kanal-publik-form';
import { type KanalPublik } from '@/components/sigap/kanal-resmi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { router, useForm, usePage } from '@inertiajs/react';
import { ListChecks, Megaphone, Plus, Save, Timer, Trash2, UserCog } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

interface Props {
    /** null bila admin tidak punya fitur Pengaturan (hanya tab Profil). */
    settings: { ews_enabled: boolean; citizen_reminder_minutes: number } | null;
    /** Target layanan per tingkat dampak (tetap di sistem, hanya dibaca). */
    sla_dampak?: SlaDampak[];
    categories: Category[];
    kanal_publik: KanalPublik | null;
    /** Fitur Pengaturan minimal Lihat. */
    can_view: boolean;
    /** Fitur Pengaturan tingkat Kelola. */
    can_edit: boolean;
    profil: { email: string | null };
}

interface SlaDampak {
    dampak: string;
    respons_jam: number;
    selesai_hari: number;
}

interface Category {
    id: number;
    name: string;
    slug: string;
    /** Batas penyelesaian khusus (hari kerja); null = ikut tingkat dampak. */
    sla_days: number | null;
    /** Jumlah tiket berkategori ini. */
    tiket: number;
}

type TabKey = 'profil' | 'sla' | 'kategori' | 'kanal';

/** needsFeature: tab hanya muncul bila admin punya fitur Pengaturan (bukan khusus Super Admin). */
const TABS: { key: TabKey; label: string; icon: typeof UserCog; needsFeature?: boolean }[] = [
    { key: 'profil', label: 'Profil saya', icon: UserCog },
    { key: 'sla', label: 'SLA & EWS', icon: Timer, needsFeature: true },
    { key: 'kategori', label: 'Kategori laporan', icon: ListChecks, needsFeature: true },
    { key: 'kanal', label: 'Kanal resmi publik', icon: Megaphone, needsFeature: true },
];

const initialTab = (): TabKey => {
    if (typeof window === 'undefined') return 'profil';
    const hash = window.location.hash.slice(1);
    return TABS.some((t) => t.key === hash) ? (hash as TabKey) : 'profil';
};

export default function Pengaturan({
    settings,
    sla_dampak: slaDampak = [],
    categories,
    kanal_publik: kanalPublik,
    can_view: canView,
    can_edit: canEdit,
    profil: profilData,
}: Props) {
    const { auth } = usePage<SharedData>().props;
    const [newCategory, setNewCategory] = useState('');
    const [hashTab, setTab] = useState<TabKey>(initialTab);
    // Tanpa fitur Pengaturan hanya tab Profil yang ada.
    const tabs = canView ? TABS : TABS.filter((t) => !t.needsFeature);
    const tab: TabKey = canView ? hashTab : 'profil';
    useEffect(() => {
        const onHash = () => setTab(initialTab());
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);
    const selectTab = (key: TabKey) => {
        setTab(key);
        window.history.replaceState(window.history.state, '', `#${key}`);
    };

    // EWS (target SLA per dampak tetap di sistem, hanya ditampilkan).
    const sla = useForm({ ews_enabled: settings?.ews_enabled ?? false, citizen_reminder_minutes: String(settings?.citizen_reminder_minutes ?? 15) });

    // Profil
    const profil = useForm({
        name: auth?.user?.name ?? '',
        email: profilData.email ?? '',
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const submitSla = (e: FormEvent) => {
        e.preventDefault();
        sla.put('/admin/pengaturan', { preserveScroll: true });
    };

    const submitProfil = (e: FormEvent) => {
        e.preventDefault();
        // Profil admin sendiri: nama + kata sandi (endpoint khusus admin).
        profil.put('/admin/profil', {
            preserveScroll: true,
            onFinish: () => profil.reset('current_password', 'password', 'password_confirmation'),
        });
    };

    const [newCategoryDays, setNewCategoryDays] = useState('');
    const [categoryError, setCategoryError] = useState<string | null>(null);
    const [deleteCategory, setDeleteCategory] = useState<Category | null>(null);
    const [deleting, setDeleting] = useState(false);
    const addCategory = () => {
        if (!canEdit || !newCategory.trim()) return;
        router.post(
            '/admin/kategori',
            { name: newCategory, sla_days: newCategoryDays === '' ? null : Number(newCategoryDays) },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setNewCategory('');
                    setNewCategoryDays('');
                    setCategoryError(null);
                },
                onError: (errors) => setCategoryError(errors.name ?? errors.sla_days ?? null),
            },
        );
    };
    const destroyCategory = () => {
        if (!deleteCategory) return;
        setDeleting(true);
        router.delete(`/admin/kategori/${deleteCategory.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteCategory(null);
            },
        });
    };

    return (
        <AdminLayout title="Pengaturan" subtitle="Profil Anda, aturan SLA, kategori laporan, dan kanal resmi di halaman publik.">
            {!canEdit && (
                <p data-tour="pengaturan.info" className="mb-6 rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                    {canView
                        ? 'Anda dapat melihat pengaturan sistem. Mengubah EWS, kategori, dan kanal publik butuh akses Kelola dari Super Admin. Profil Anda sendiri tetap dapat diperbarui.'
                        : 'Di sini Anda dapat memperbarui profil Anda sendiri.'}
                </p>
            )}
            <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
                {/* Satu bagian per tab (dulu satu halaman ±3.000 px); tab tersimpan di #hash URL. */}
                <nav
                    aria-label="Bagian pengaturan"
                    data-tour="pengaturan.tabs"
                    className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0"
                >
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => selectTab(t.key)}
                            aria-current={tab === t.key ? 'page' : undefined}
                            className={cn(
                                'flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-left text-[13.5px] font-medium transition-colors lg:w-full',
                                tab === t.key
                                    ? 'bg-[var(--acd-surface,#fff)] text-[var(--adm-text)] shadow-sm ring-1 ring-[var(--adm-border)]'
                                    : 'text-[var(--adm-text-2)] hover:bg-[var(--acd-surface,#fff)] hover:text-[var(--adm-text)]',
                            )}
                        >
                            <t.icon
                                className={cn('h-4 w-4 shrink-0', tab === t.key ? 'text-[var(--adm-accent)]' : 'text-[var(--adm-text-3)]')}
                                aria-hidden="true"
                            />
                            {t.label}
                            {t.needsFeature && !canEdit && <span className="ml-auto text-[11px] text-[var(--adm-text-3)]">lihat</span>}
                        </button>
                    ))}
                </nav>
                <div className="max-w-3xl min-w-0 [&_.border-gray-200]:shadow-none">
                    {tab === 'profil' && (
                        <Card data-tour="pengaturan.profil" className="border-gray-200">
                            <CardHeader className="border-b border-gray-100 pb-3">
                                <CardTitle className="flex items-center gap-2 text-base text-gray-800">
                                    <UserCog className="text-brand-light h-5 w-5" /> Profil Admin
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                <form onSubmit={submitProfil} className="space-y-4">
                                    <Field label="Nama Lengkap" error={profil.errors.name}>
                                        <Input value={profil.data.name} onChange={(e) => profil.setData('name', e.target.value)} />
                                    </Field>
                                    <Field label="Email Notifikasi" error={profil.errors.email}>
                                        <Input
                                            data-tour="pengaturan.profil-email"
                                            type="email"
                                            autoComplete="email"
                                            value={profil.data.email}
                                            onChange={(e) => profil.setData('email', e.target.value)}
                                            placeholder="nama@transmigrasi.go.id"
                                        />
                                        <p className="mt-1 text-xs text-[var(--adm-text-3)]">
                                            Untuk notifikasi tiket baru, perubahan status, EWS, dan rujukan. Kosongkan bila tidak ingin menerima
                                            email.
                                        </p>
                                    </Field>
                                    <Field label="Kata Sandi Saat Ini" error={profil.errors.current_password}>
                                        <Input
                                            data-tour="pengaturan.profil-sandi"
                                            type="password"
                                            autoComplete="current-password"
                                            value={profil.data.current_password}
                                            onChange={(e) => profil.setData('current_password', e.target.value)}
                                            placeholder="Wajib diisi jika mengganti kata sandi"
                                        />
                                    </Field>
                                    <Field label="Kata Sandi Baru" error={profil.errors.password}>
                                        <Input
                                            type="password"
                                            autoComplete="new-password"
                                            value={profil.data.password}
                                            onChange={(e) => profil.setData('password', e.target.value)}
                                            placeholder="Kosongkan jika tidak ingin diubah"
                                        />
                                        <p className="text-xs text-[var(--adm-text-3)]">Min. 12 karakter, huruf besar, huruf kecil, angka.</p>
                                    </Field>
                                    <Field label="Konfirmasi Kata Sandi Baru" error={profil.errors.password_confirmation}>
                                        <Input
                                            type="password"
                                            autoComplete="new-password"
                                            value={profil.data.password_confirmation}
                                            onChange={(e) => profil.setData('password_confirmation', e.target.value)}
                                        />
                                    </Field>
                                    <div className="flex justify-end">
                                        <Button data-tour="pengaturan.profil-simpan" type="submit" disabled={profil.processing}>
                                            <Save className="h-4 w-4" /> Simpan Profil
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    )}

                    {tab === 'sla' && (
                        <Card className="border-gray-200">
                            <CardHeader className="border-b border-gray-100 pb-3">
                                <CardTitle className="flex items-center gap-2 text-base text-gray-800">
                                    <Timer className="text-brand-light h-5 w-5" /> Konfigurasi SLA &amp; EWS
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                <div data-tour="pengaturan.sla-target" className="mb-6">
                                    <h3 className="text-[13px] font-semibold text-[var(--adm-text)]">Target layanan per tingkat dampak</h3>
                                    <p className="mt-1 mb-3 text-xs text-[var(--adm-text-3)]">
                                        Tenggat dihitung otomatis saat tiket dibuat, dari tingkat dampaknya. Hari kerja tidak termasuk Sabtu dan
                                        Minggu. Nilai ini tetap dan tidak bisa diubah di sini.
                                    </p>
                                    <div className="overflow-x-auto rounded-lg border border-gray-200">
                                        <table className="w-full text-left text-[13px]">
                                            <thead className="bg-gray-50 text-xs text-[var(--adm-text-2)]">
                                                <tr>
                                                    <th scope="col" className="px-3 py-2 font-semibold">
                                                        Tingkat dampak
                                                    </th>
                                                    <th scope="col" className="px-3 py-2 font-semibold">
                                                        Ditanggapi paling lambat
                                                    </th>
                                                    <th scope="col" className="px-3 py-2 font-semibold">
                                                        Diselesaikan paling lama
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {slaDampak.map((r) => (
                                                    <tr key={r.dampak}>
                                                        <th scope="row" className="px-3 py-2 font-medium text-[var(--adm-text)]">
                                                            {r.dampak}
                                                        </th>
                                                        <td className="px-3 py-2 tabular-nums">{r.respons_jam / 24}×24 jam</td>
                                                        <td className="px-3 py-2 tabular-nums">{r.selesai_hari} hari kerja</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="mt-2 text-xs text-[var(--adm-text-3)]">
                                        Kategori bisa diberi batas penyelesaian yang lebih pendek di tab Kategori laporan.
                                    </p>
                                </div>
                                <form data-tour="pengaturan.ews" onSubmit={submitSla} className="space-y-4">
                                    <fieldset disabled={!canEdit} className="space-y-4">
                                        <ToggleRow
                                            label="Aktifkan Peringatan EWS"
                                            checked={sla.data.ews_enabled}
                                            onChange={(v) => sla.setData('ews_enabled', v)}
                                            disabled={!canEdit}
                                        />
                                        <div data-tour="pengaturan.pengingat-warga" className="space-y-1.5">
                                            <label htmlFor="pengingat-warga" className="block text-sm font-medium text-gray-800">
                                                Ingatkan petugas bila warga belum membalas
                                            </label>
                                            <div className="flex items-center gap-2 text-sm text-gray-700">
                                                <input
                                                    id="pengingat-warga"
                                                    type="number"
                                                    min={1}
                                                    max={1440}
                                                    required
                                                    value={sla.data.citizen_reminder_minutes}
                                                    onChange={(e) => sla.setData('citizen_reminder_minutes', e.target.value)}
                                                    aria-describedby="pengingat-warga-bantuan"
                                                    className="h-10 w-24 rounded-lg border border-gray-300 bg-[var(--acd-surface,#fff)] px-3 tabular-nums"
                                                />
                                                menit setelah pesan petugas
                                            </div>
                                            <p id="pengingat-warga-bantuan" className="text-xs text-gray-600">
                                                Petugas yang memegang percakapan mendapat notifikasi, lalu bisa mengingatkan warga atau menutup
                                                percakapan.
                                            </p>
                                            {sla.errors.citizen_reminder_minutes && (
                                                <p className="text-xs font-semibold text-rose-600">{sla.errors.citizen_reminder_minutes}</p>
                                            )}
                                        </div>
                                    </fieldset>
                                    <div className="flex justify-end">
                                        <Button type="submit" disabled={!canEdit || sla.processing}>
                                            <Save className="h-4 w-4" /> Simpan
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    )}

                    {tab === 'kategori' && (
                        <Card className="border-gray-200">
                            <CardHeader className="border-b border-gray-100 pb-3">
                                <CardTitle className="flex items-center gap-2 text-base text-gray-800">
                                    <ListChecks className="text-brand-light h-5 w-5" /> Manajemen Kategori Laporan
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                {canEdit && (
                                    <div data-tour="pengaturan.kategori-tambah" className="mb-4 flex flex-wrap items-end gap-2">
                                        <label className="min-w-48 flex-1 space-y-1.5">
                                            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">Nama kategori</span>
                                            <Input
                                                value={newCategory}
                                                maxLength={100}
                                                onChange={(e) => setNewCategory(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCategory())}
                                                placeholder="Tambah kategori baru..."
                                            />
                                        </label>
                                        <label className="w-44 space-y-1.5">
                                            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">Batas penyelesaian</span>
                                            <Input
                                                type="number"
                                                inputMode="numeric"
                                                min={1}
                                                max={60}
                                                value={newCategoryDays}
                                                onChange={(e) => setNewCategoryDays(e.target.value)}
                                                placeholder="Hari kerja (opsional)"
                                            />
                                        </label>
                                        <Button type="button" onClick={addCategory} className="shrink-0" aria-label="Tambah kategori">
                                            <Plus className="h-4 w-4" />
                                        </Button>
                                    </div>
                                )}
                                {categoryError && <p className="mb-2 text-xs font-semibold text-rose-500">{categoryError}</p>}
                                <p data-tour="pengaturan.kategori-catatan" className="mb-2 text-xs text-[var(--adm-text-3)]">
                                    Batas penyelesaian (hari kerja) bersifat opsional. Bila diisi, tiket kategori ini memakai batas yang lebih pendek
                                    antara batas kategori dan batas tingkat dampaknya. Kosongkan untuk mengikuti tingkat dampak.
                                </p>
                                <div
                                    data-tour="pengaturan.kategori-daftar"
                                    className="max-h-96 space-y-2 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-2"
                                >
                                    {categories.map((c, i) => (
                                        <CategoryRow key={c.id} category={c} canEdit={canEdit} onDelete={() => setDeleteCategory(c)} tur={i === 0} />
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {tab === 'kanal' && kanalPublik && <KanalPublikForm initial={kanalPublik} canEdit={canEdit} />}
                </div>
            </div>

            <Dialog open={deleteCategory !== null} onOpenChange={(v) => !v && setDeleteCategory(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Hapus kategori {deleteCategory?.name}?</DialogTitle>
                        <DialogDescription>
                            {deleteCategory?.tiket
                                ? `${deleteCategory.tiket} tiket memakai kategori ini. Setelah dihapus, tiket itu tidak lagi berkategori. Tindakan ini tidak bisa dibatalkan.`
                                : 'Belum ada tiket yang memakai kategori ini. Tindakan ini tidak bisa dibatalkan.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteCategory(null)}>
                            Batal
                        </Button>
                        <Button variant="destructive" disabled={deleting} onClick={destroyCategory}>
                            Hapus kategori
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AdminLayout>
    );
}

/** Satu kategori: nama, batas penyelesaian (bisa diubah di tempat), dan hapus. */
function CategoryRow({
    category,
    canEdit,
    onDelete,
    tur = false,
}: {
    category: Category;
    canEdit: boolean;
    onDelete: () => void;
    /** Baris pertama: diberi penanda tur interaktif. */
    tur?: boolean;
}) {
    const initial = category.sla_days === null ? '' : String(category.sla_days);
    const [days, setDays] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const dirty = days !== initial;

    const save = (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.put(
            `/admin/kategori/${category.id}`,
            { sla_days: days === '' ? null : Number(days) },
            {
                preserveScroll: true,
                onSuccess: () => setError(null),
                onError: (errors) => setError(errors.sla_days ?? 'Belum tersimpan.'),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <div className="rounded border border-gray-100 bg-[var(--acd-surface,#fff)] p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 text-xs font-bold text-gray-700">
                    {category.name}
                    <span className="ml-2 font-normal text-[var(--adm-text-3)]">{category.tiket} tiket</span>
                </span>
                {canEdit ? (
                    <form onSubmit={save} className="flex items-center gap-1.5">
                        <Input
                            data-tour={tur ? 'pengaturan.kategori-batas' : undefined}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={60}
                            value={days}
                            onChange={(e) => setDays(e.target.value)}
                            placeholder="Ikut dampak"
                            aria-label={`Batas penyelesaian (hari kerja) ${category.name}`}
                            className="h-8 w-28 text-xs"
                        />
                        <span className="text-[11px] text-[var(--adm-text-3)]">hari kerja</span>
                        {dirty && (
                            <Button type="submit" size="sm" className="h-8 px-2.5 text-xs" disabled={saving}>
                                Simpan
                            </Button>
                        )}
                        <button
                            type="button"
                            onClick={onDelete}
                            data-tour={tur ? 'pengaturan.kategori-hapus' : undefined}
                            className="px-2 text-red-500 hover:text-red-700"
                            title="Hapus kategori"
                            aria-label={`Hapus kategori ${category.name}`}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </form>
                ) : (
                    <span data-tour={tur ? 'pengaturan.kategori-batas' : undefined} className="text-xs text-[var(--adm-text-2)]">
                        {category.sla_days === null ? 'Ikut tingkat dampak' : `${category.sla_days} hari kerja`}
                    </span>
                )}
            </div>
            {error && <p className="mt-1 text-xs font-semibold text-rose-500">{error}</p>}
        </div>
    );
}

function ToggleRow({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
    return (
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-3 transition hover:bg-gray-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
            <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(Boolean(v))} />
            <span className="text-xs font-bold text-gray-800">{label}</span>
        </label>
    );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
    return (
        // <label> pembungkus: label tertaut ke isian di dalamnya (pembaca layar & klik label).
        <label className="block space-y-1.5">
            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">{label}</span>
            {children}
            {error && <span className="block text-xs font-semibold text-[var(--adm-danger)]">{error}</span>}
        </label>
    );
}
