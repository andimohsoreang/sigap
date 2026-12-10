import { DataTable, type DataTableColumn } from '@/components/sigap/data-table';
import { AccessSheet, type CatalogItem, type Grants, summarize, type TicketScope } from '@/components/sigap/feature-access';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AdminLayout, { Pill } from '@/layouts/admin-layout';
import { router, useForm } from '@inertiajs/react';
import { Check, KeyRound, Mail, MoreHorizontal, Pencil, Power, Trash2, UserPlus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';

interface Admin {
    id: number;
    nama: string;
    inisial: string;
    nip: string | null;
    email: string | null;
    wilayah: string;
    unit_id: number | null;
    unit: string | null;
    role: string | null;
    role_value: string | null;
    status: string;
    /** Akun yang sedang masuk (tidak bisa menonaktifkan/menghapus diri sendiri). */
    saya: boolean;
    /** Alasan tidak boleh dihapus (sudah punya riwayat kerja); null = boleh dihapus. */
    blokir_hapus: string | null;
    akses: {
        /** semua = Super Admin, khusus = diatur per admin, unit = ikut unit kerja, bawaan = bawaan peran. */
        sumber: 'semua' | 'khusus' | 'unit' | 'bawaan' | null;
        fitur: Grants;
        khusus: Grants | null;
        unit: Grants | null;
        /** Cakupan tiket yang berlaku, pilihan khususnya, dan bawaan unitnya. */
        cakupan: TicketScope;
        cakupan_khusus: TicketScope | null;
        cakupan_unit: TicketScope;
    };
}

interface UnitOption {
    id: number;
    name: string;
    depth: number;
}

interface Props {
    admins: Admin[];
    roles: { value: string; label: string }[];
    units: UnitOption[];
    katalog: CatalogItem[];
    /** Akses bawaan Admin Kawasan (dipakai bila unit kerja belum diatur). */
    bawaan_peran: Grants;
}

const SOURCE_LABEL: Record<string, string> = {
    semua: 'Semua fitur',
    khusus: 'Diatur khusus',
    unit: 'Ikut unit kerja',
    bawaan: 'Bawaan peran',
};

const NO_UNIT = 'none';

/** Penjelasan singkat tiap peran di formulir (sejak 31-10-2026 akses tidak dibatasi kawasan). */
const ROLE_HINT: Record<string, string> = {
    admin_kawasan: 'Fitur mengikuti unit kerjanya; dapat diatur khusus lewat Hak akses setelah akun dibuat.',
    super_admin: 'Semua fitur, termasuk Daftar Admin, Unit Kerja, dan pengaturan hak akses.',
};

export default function Admins({ admins, roles, units, katalog, bawaan_peran: bawaanPeran }: Props) {
    const [aksesFor, setAksesFor] = useState<Admin | null>(null);
    const [statusFor, setStatusFor] = useState<Admin | null>(null);
    const [deleteFor, setDeleteFor] = useState<Admin | null>(null);
    const [busy, setBusy] = useState(false);
    const [aksesError, setAksesError] = useState<string | undefined>();
    const [open, setOpen] = useState(false);
    const { data, setData, post, processing, errors, reset, clearErrors, transform } = useForm({
        name: '',
        nip: '',
        email: '',
        role: '',
        unit_id: NO_UNIT,
        password: '',
    });
    const roleLabel = (value: string | null) => roles.find((r) => r.value === value)?.label ?? value ?? '—';
    const active = admins.filter((a) => a.status === 'Aktif').length;
    const noEmail = admins.filter((a) => !a.email).length;

    const close = () => {
        setOpen(false);
        reset();
        clearErrors();
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        transform((d) => ({ ...d, unit_id: d.unit_id === NO_UNIT ? null : Number(d.unit_id) }));
        post('/admin/petugas', { preserveScroll: true, onSuccess: close });
    };

    const columns: DataTableColumn<Admin>[] = [
        {
            accessorKey: 'nama',
            header: 'Petugas',
            meta: { label: 'Petugas', mobile: 'title' },
            cell: ({ row }) => (
                <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary-soft)] text-sm font-semibold text-[var(--acd-link,var(--adm-primary))]">
                        {row.original.inisial}
                    </span>
                    <span className="min-w-0">
                        <span className="block font-semibold">{row.original.nama}</span>
                        <span className="block font-mono text-xs text-[var(--adm-text-3)]">{row.original.nip ?? '—'}</span>
                    </span>
                </span>
            ),
        },
        {
            accessorKey: 'email',
            header: 'Email Notifikasi',
            enableSorting: false,
            cell: ({ row }) => <EmailCell admin={row.original} />,
        },
        {
            accessorKey: 'unit',
            header: 'Unit Kerja',
            enableSorting: false,
            cell: ({ row }) => <UnitCell admin={row.original} units={units} />,
        },
        {
            accessorKey: 'role_value',
            header: 'Peran',
            cell: ({ getValue }) => (
                <Pill tone={getValue<string | null>() === 'super_admin' ? 'primary' : 'neutral'}>{roleLabel(getValue<string | null>())}</Pill>
            ),
        },
        {
            accessorKey: 'status',
            header: 'Status',
            cell: ({ getValue }) => <Pill tone={getValue<string>() === 'Aktif' ? 'success' : 'neutral'}>{getValue<string>()}</Pill>,
        },
        {
            id: 'akses',
            accessorFn: (a) => a.akses.sumber ?? '',
            header: 'Hak akses',
            enableSorting: false,
            meta: { label: 'Hak akses' },
            cell: ({ row }) => {
                const a = row.original;
                if (a.akses.sumber === 'semua') return <span className="text-sm text-[var(--adm-text-2)]">Semua fitur</span>;
                return (
                    <button type="button" onClick={() => openAkses(a)} className="group text-left" aria-label={`Atur hak akses ${a.nama}`}>
                        <span className="block text-sm font-medium text-[var(--adm-text)] group-hover:text-[var(--acd-link,var(--adm-primary))] group-hover:underline">
                            {SOURCE_LABEL[a.akses.sumber ?? ''] ?? '—'}
                        </span>
                        <span className="block text-xs text-[var(--adm-text-3)]">
                            {a.akses.cakupan === 'unit' && 'Tiket unitnya · '}
                            {summarize(a.akses.fitur)}
                        </span>
                    </button>
                );
            },
        },
        {
            id: 'aksi',
            header: '',
            meta: { label: 'Aksi', disableToggle: true, disableSorting: true, mobile: 'end' },
            cell: ({ row }) => {
                const a = row.original;
                const aktif = a.status === 'Aktif';
                return (
                    <div className="flex justify-end">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline" className="h-8 w-8 p-0" aria-label={`Tindakan untuk ${a.nama}`}>
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem disabled={a.akses.sumber === 'semua'} onSelect={() => openAkses(a)}>
                                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                                    {a.akses.sumber === 'semua' ? 'Super Admin: semua fitur' : 'Atur hak akses'}
                                </DropdownMenuItem>
                                {!a.saya && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onSelect={() => setStatusFor(a)}>
                                            <Power className="h-4 w-4" aria-hidden="true" />
                                            {aktif ? 'Nonaktifkan akun' : 'Aktifkan kembali'}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            className="text-[var(--adm-danger)] focus:text-[var(--adm-danger)]"
                                            onSelect={() => setDeleteFor(a)}
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus akun
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                );
            },
        },
    ];

    const openAkses = (a: Admin) => {
        setAksesError(undefined);
        setAksesFor(a);
    };

    const saveAkses = (mode: string, fitur: Grants, cakupan: TicketScope) => {
        if (!aksesFor) return;
        setBusy(true);
        router.put(
            `/admin/petugas/${aksesFor.id}/akses`,
            { mode, fitur, cakupan_tiket: cakupan },
            {
                preserveScroll: true,
                onSuccess: () => setAksesFor(null),
                onError: (errors) => setAksesError(errors.fitur ?? errors.mode ?? 'Hak akses belum tersimpan.'),
                onFinish: () => setBusy(false),
            },
        );
    };

    const toggleStatus = () => {
        if (!statusFor) return;
        setBusy(true);
        router.put(
            `/admin/petugas/${statusFor.id}/status`,
            { aktif: statusFor.status !== 'Aktif' },
            { preserveScroll: true, onFinish: () => (setBusy(false), setStatusFor(null)) },
        );
    };

    const destroy = () => {
        if (!deleteFor) return;
        setBusy(true);
        router.delete(`/admin/petugas/${deleteFor.id}`, { preserveScroll: true, onFinish: () => (setBusy(false), setDeleteFor(null)) });
    };

    // Akses yang berlaku bila admin mengikuti unit kerjanya.
    const unitName = (id: number | null) => units.find((u) => u.id === id)?.name;
    const inherited = aksesFor?.akses.unit ?? bawaanPeran;
    const inheritedHint = !aksesFor
        ? ''
        : !aksesFor.unit_id
          ? 'Belum punya unit kerja, jadi memakai akses bawaan Admin Kawasan.'
          : aksesFor.akses.unit
            ? `Fitur bawaan unit ${unitName(aksesFor.unit_id) ?? aksesFor.unit}.`
            : `Unit ${unitName(aksesFor.unit_id) ?? aksesFor.unit} belum diatur, jadi memakai akses bawaan Admin Kawasan.`;

    return (
        <AdminLayout
            title="Daftar Admin"
            subtitle={`${admins.length} akun petugas · ${active} aktif${noEmail ? ` · ${noEmail} belum punya email notifikasi` : ''}.`}
            actions={
                <Button className="h-10" onClick={() => setOpen(true)}>
                    <UserPlus className="h-4 w-4" aria-hidden="true" /> Tambah admin
                </Button>
            }
        >
            <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
                <DialogContent className="max-h-[calc(100dvh-32px)] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Tambah admin</DialogTitle>
                        <DialogDescription>Akun langsung aktif. Sampaikan kata sandi awal secara langsung, bukan lewat chat.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field label="Nama lengkap" required error={errors.name}>
                            <Input value={data.name} onChange={(e) => setData('name', e.target.value)} autoFocus />
                        </Field>
                        <Field label="NIP / ID pegawai" required error={errors.nip}>
                            <Input value={data.nip} onChange={(e) => setData('nip', e.target.value)} />
                        </Field>
                        <div className="sm:col-span-2">
                            <Field
                                label="Email notifikasi"
                                error={errors.email}
                                hint="Untuk tiket baru, perubahan status, EWS, dan rujukan. Tanpa email, notifikasi hanya muncul di panel."
                            >
                                <Input
                                    type="email"
                                    autoComplete="off"
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="nama@transmigrasi.go.id"
                                />
                            </Field>
                        </div>
                        <Field label="Peran" required error={errors.role} hint={ROLE_HINT[data.role]}>
                            <Select value={data.role} onValueChange={(v) => setData('role', v)}>
                                <SelectTrigger aria-label="Peran">
                                    <SelectValue placeholder="Pilih peran" />
                                </SelectTrigger>
                                <SelectContent>
                                    {roles.map((r) => (
                                        <SelectItem key={r.value} value={r.value}>
                                            {r.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <div className="sm:col-span-2">
                            <Field label="Unit kerja" error={errors.unit_id} hint="Unit tempat petugas bertugas. Bisa diubah nanti di tabel.">
                                <UnitSelect value={data.unit_id} onChange={(v) => setData('unit_id', v)} units={units} />
                            </Field>
                        </div>
                        <Field label="Kata sandi awal" required error={errors.password} hint="Min. 12 karakter, huruf besar, huruf kecil, angka.">
                            <Input
                                type="password"
                                autoComplete="new-password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                            />
                        </Field>
                        <div className="flex justify-end gap-2 sm:col-span-2">
                            <Button type="button" variant="outline" onClick={close}>
                                Batal
                            </Button>
                            <Button type="submit" disabled={processing}>
                                Simpan admin
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <DataTable<Admin>
                columns={columns}
                data={admins}
                searchPlaceholder="Cari nama atau NIP…"
                itemLabel="petugas"
                emptyMessage="Belum ada petugas."
                filters={[
                    {
                        columnId: 'role_value',
                        placeholder: 'Semua Peran',
                        options: roles.map((r) => ({ value: r.value, label: r.label })),
                    },
                    {
                        columnId: 'status',
                        placeholder: 'Semua Status',
                        options: [
                            { value: 'Aktif', label: 'Aktif' },
                            { value: 'Nonaktif', label: 'Nonaktif' },
                        ],
                    },
                ]}
            />

            <AccessSheet
                open={aksesFor !== null}
                onOpenChange={(v) => !v && setAksesFor(null)}
                title={aksesFor ? `Hak akses ${aksesFor.nama}` : 'Hak akses'}
                description="Menentukan menu dan tombol yang muncul untuk admin ini. Perubahan berlaku saat halaman berikutnya dibuka."
                catalog={katalog}
                follow={{ value: 'unit', label: 'Ikuti unit kerja', hint: inheritedHint }}
                custom={{ value: 'khusus', label: 'Atur khusus', hint: 'Hanya checklist di bawah yang berlaku untuk admin ini.' }}
                inherited={inherited}
                initialMode={aksesFor?.akses.sumber === 'khusus' ? 'khusus' : 'unit'}
                initialCustom={aksesFor?.akses.khusus ?? null}
                scope={{
                    inherited: aksesFor?.akses.cakupan_unit ?? 'semua',
                    initial: aksesFor?.akses.cakupan_khusus ?? aksesFor?.akses.cakupan_unit ?? 'semua',
                }}
                processing={busy}
                error={aksesError}
                onSave={saveAkses}
            />

            <Dialog open={statusFor !== null} onOpenChange={(v) => !v && setStatusFor(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {statusFor?.status === 'Aktif' ? `Nonaktifkan ${statusFor?.nama}?` : `Aktifkan ${statusFor?.nama}?`}
                        </DialogTitle>
                        <DialogDescription>
                            {statusFor?.status === 'Aktif'
                                ? 'Akun langsung keluar dari semua perangkat dan tidak bisa masuk lagi. Tiket, chat, dan rujukan yang pernah ditangani tetap tercatat atas namanya. Akun dapat diaktifkan kembali kapan saja.'
                                : 'Akun dapat masuk lagi dengan kata sandi lamanya, dengan hak akses seperti sebelum dinonaktifkan.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setStatusFor(null)}>
                            Batal
                        </Button>
                        <Button variant={statusFor?.status === 'Aktif' ? 'destructive' : 'default'} disabled={busy} onClick={toggleStatus}>
                            {statusFor?.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={deleteFor !== null} onOpenChange={(v) => !v && setDeleteFor(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{deleteFor?.blokir_hapus ? `${deleteFor?.nama} tidak bisa dihapus` : `Hapus ${deleteFor?.nama}?`}</DialogTitle>
                        <DialogDescription>
                            {deleteFor?.blokir_hapus
                                ? `Akun ini ${deleteFor.blokir_hapus}. Menghapusnya akan membuat riwayat itu kehilangan nama petugas. Nonaktifkan saja: akun tidak bisa masuk, riwayat tetap utuh.`
                                : 'Akun ini belum pernah dipakai bekerja, jadi aman dihapus permanen. Tindakan ini tidak bisa dibatalkan.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteFor(null)}>
                            {deleteFor?.blokir_hapus ? 'Tutup' : 'Batal'}
                        </Button>
                        {deleteFor?.blokir_hapus ? (
                            deleteFor.status === 'Aktif' && (
                                <Button
                                    variant="destructive"
                                    onClick={() => {
                                        setStatusFor(deleteFor);
                                        setDeleteFor(null);
                                    }}
                                >
                                    Nonaktifkan saja
                                </Button>
                            )
                        ) : (
                            <Button variant="destructive" disabled={busy} onClick={destroy}>
                                Hapus permanen
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AdminLayout>
    );
}

function UnitSelect({
    value,
    onChange,
    units,
    label = 'Unit kerja',
}: {
    value: string;
    onChange: (v: string) => void;
    units: UnitOption[];
    label?: string;
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger aria-label={label}>
                <SelectValue placeholder="Pilih unit" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={NO_UNIT}>Tanpa unit</SelectItem>
                {units.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                        {'\u00a0\u00a0'.repeat(u.depth)}
                        {u.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

/** Kolom unit kerja: pilih langsung di tabel, tersimpan saat dipilih (super admin). */
function UnitCell({ admin, units }: { admin: Admin; units: UnitOption[] }) {
    const [saving, setSaving] = useState(false);
    const save = (value: string) => {
        setSaving(true);
        router.put(
            `/admin/petugas/${admin.id}/unit`,
            { unit_id: value === NO_UNIT ? null : Number(value) },
            { preserveScroll: true, onFinish: () => setSaving(false) },
        );
    };

    return (
        <div className={saving ? 'pointer-events-none min-w-44 opacity-60' : 'min-w-44'}>
            <UnitSelect value={admin.unit_id ? String(admin.unit_id) : NO_UNIT} onChange={save} units={units} label={`Unit kerja ${admin.nama}`} />
        </div>
    );
}

/** Kolom email di tabel petugas: tampil + ubah di tempat (super admin). */
function EmailCell({ admin }: { admin: Admin }) {
    const [editing, setEditing] = useState(false);
    const form = useForm({ email: admin.email ?? '' });

    const save = (e: FormEvent) => {
        e.preventDefault();
        form.put(`/admin/petugas/${admin.id}/email`, {
            preserveScroll: true,
            onSuccess: () => setEditing(false),
        });
    };

    if (editing) {
        return (
            <form onSubmit={save} className="flex min-w-64 flex-col gap-1">
                <div className="flex items-center gap-1">
                    <Input
                        type="email"
                        autoFocus
                        aria-label={`Email ${admin.nama}`}
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                        placeholder="nama@transmigrasi.go.id"
                        className="h-8 text-sm"
                    />
                    <Button type="submit" size="icon" className="h-8 w-8 shrink-0" disabled={form.processing} aria-label="Simpan email">
                        <Check className="h-4 w-4" />
                    </Button>
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        aria-label="Batal"
                        onClick={() => {
                            form.reset();
                            form.clearErrors();
                            setEditing(false);
                        }}
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
                {form.errors.email && <p className="text-xs font-semibold text-rose-500">{form.errors.email}</p>}
            </form>
        );
    }

    return (
        <span className="flex items-center gap-2">
            {admin.email ? (
                <span className="flex min-w-0 items-center gap-1.5 text-sm text-gray-700" title={admin.email}>
                    <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span className="max-w-40 truncate">{admin.email}</span>
                </span>
            ) : (
                <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Belum ada email</span>
            )}
            <button
                type="button"
                onClick={() => setEditing(true)}
                className="hover:text-brand-light rounded p-1 text-gray-400"
                aria-label={admin.email ? `Ubah email ${admin.nama}` : `Tambah email ${admin.nama}`}
                title={admin.email ? 'Ubah email' : 'Tambah email'}
            >
                <Pencil className="h-3.5 w-3.5" />
            </button>
        </span>
    );
}

function Field({
    label,
    required,
    error,
    hint,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <Label className="text-[13px] font-semibold text-[var(--adm-text)]">
                {label} {required && <span className="text-[var(--adm-danger)]">*</span>}
            </Label>
            {children}
            {hint && !error && <p className="text-xs text-[var(--adm-text-3)]">{hint}</p>}
            {error && <p className="text-xs font-semibold text-[var(--adm-danger)]">{error}</p>}
        </div>
    );
}
