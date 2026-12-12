import { LoaderCircle } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { FeatureLevel } from '@/types';

/** Satu fitur di checklist hak akses (App\Modules\Access\FeatureAccess::catalog). */
export interface CatalogItem {
    key: string;
    label: string;
    group: 'kerja' | 'pengetahuan' | 'konfigurasi' | 'admin';
    tingkat: { value: FeatureLevel; arti: string }[];
}

/** Checklist: fitur => tingkat. Fitur yang tidak ada = tidak muncul. */
export type Grants = Record<string, FeatureLevel>;

const GROUPS: { key: CatalogItem['group']; label: string }[] = [
    { key: 'kerja', label: 'Kerja harian' },
    { key: 'pengetahuan', label: 'Pengetahuan & wilayah' },
    { key: 'konfigurasi', label: 'Konfigurasi' },
    { key: 'admin', label: 'Administrasi' },
];

/** Catatan tetap per fitur, tampil di bawah arti tingkatnya. */
const FEATURE_NOTE: Record<string, string> = {
    wbs: 'Rahasia. Super Admin tidak otomatis punya akses ini.',
};

const SLOTS: { value: '' | FeatureLevel; label: string }[] = [
    { value: '', label: 'Tidak' },
    { value: 'lihat', label: 'Lihat' },
    { value: 'kelola', label: 'Kelola' },
];

/** Ringkasan singkat checklist, mis. "9 fitur · 6 Kelola". */
export function summarize(grants: Grants | null | undefined): string {
    const values = Object.values(grants ?? {});
    if (values.length === 0) return 'Tanpa fitur';
    const kelola = values.filter((v) => v === 'kelola').length;
    return `${values.length} fitur${kelola ? ` · ${kelola} Kelola` : ''}`;
}

/**
 * Tabel checklist Lihat/Kelola per fitur. Tiap baris tiga posisi tetap
 * (Tidak · Lihat · Kelola) agar mudah dipindai; tingkat yang tidak tersedia
 * untuk fitur itu ditampilkan sebagai garis.
 */
export function FeatureChecklist({
    catalog,
    value,
    onChange,
    readOnly = false,
}: {
    catalog: CatalogItem[];
    value: Grants;
    onChange?: (next: Grants) => void;
    readOnly?: boolean;
}) {
    const uid = useId();

    const set = (key: string, level: '' | FeatureLevel) => {
        if (!onChange) return;
        const next = { ...value };
        if (level === '') delete next[key];
        else next[key] = level;
        onChange(next);
    };

    return (
        <div className="space-y-5">
            {GROUPS.map((group) => {
                const items = catalog.filter((c) => c.group === group.key);
                if (items.length === 0) return null;
                return (
                    <section key={group.key}>
                        <h3 className="mb-1.5 text-[11px] font-semibold tracking-wide text-[var(--adm-text-3)] uppercase">{group.label}</h3>
                        <ul className="divide-y divide-[var(--adm-border)] rounded-lg border border-[var(--adm-border)]">
                            {items.map((item) => {
                                const current = value[item.key] ?? '';
                                const meaning = item.tingkat.find((t) => t.value === current)?.arti;
                                return (
                                    <li key={item.key} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                                        <div className="min-w-0 flex-1">
                                            <p className={cn('text-sm font-medium', current ? 'text-[var(--adm-text)]' : 'text-[var(--adm-text-2)]')}>
                                                {item.label}
                                            </p>
                                            <p className="mt-0.5 text-xs leading-snug text-[var(--adm-text-3)]">
                                                {meaning ?? 'Tidak tampil di menu.'}
                                            </p>
                                            {FEATURE_NOTE[item.key] && (
                                                <p className="mt-0.5 text-xs leading-snug font-medium text-[var(--adm-warning)]">
                                                    {FEATURE_NOTE[item.key]}
                                                </p>
                                            )}
                                        </div>
                                        {readOnly ? (
                                            <LevelTag level={current} />
                                        ) : (
                                            <fieldset className="grid shrink-0 grid-cols-3 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-0.5 sm:w-[210px]">
                                                <legend className="sr-only">{item.label}</legend>
                                                {SLOTS.map((slot) => {
                                                    const available = slot.value === '' || item.tingkat.some((t) => t.value === slot.value);
                                                    if (!available) {
                                                        return (
                                                            <span
                                                                key={slot.value}
                                                                className="flex h-8 items-center justify-center text-xs text-[var(--adm-text-3)]/60"
                                                                title={`${item.label} tidak punya tingkat ${slot.label}`}
                                                                aria-hidden="true"
                                                            >
                                                                —
                                                            </span>
                                                        );
                                                    }
                                                    const checked = current === slot.value;
                                                    return (
                                                        <label
                                                            key={slot.value}
                                                            className={cn(
                                                                'relative flex h-8 cursor-pointer items-center justify-center rounded-md text-xs font-semibold transition-colors',
                                                                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--adm-primary)]/40',
                                                                checked
                                                                    ? slot.value === 'kelola'
                                                                        ? 'bg-[var(--adm-primary)] text-white shadow-sm'
                                                                        : slot.value === 'lihat'
                                                                          ? 'bg-[var(--adm-info-soft)] text-[var(--adm-info)] shadow-sm ring-1 ring-[var(--adm-info)]/40'
                                                                          : 'bg-[var(--acd-surface,#fff)] text-[var(--adm-text)] shadow-sm'
                                                                    : 'text-[var(--adm-text-2)] hover:text-[var(--adm-text)]',
                                                            )}
                                                        >
                                                            <input
                                                                type="radio"
                                                                className="sr-only"
                                                                name={`${uid}-${item.key}`}
                                                                value={slot.value}
                                                                checked={checked}
                                                                onChange={() => set(item.key, slot.value)}
                                                            />
                                                            {slot.label}
                                                        </label>
                                                    );
                                                })}
                                            </fieldset>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                );
            })}
            <p className="text-xs text-[var(--adm-text-3)]">
                Kelola sudah mencakup Lihat. Daftar Admin dan Unit Kerja selalu khusus Super Admin, dan Panduan Layanan terbuka untuk semua petugas.
            </p>
        </div>
    );
}

function LevelTag({ level }: { level: '' | FeatureLevel }) {
    if (!level) return <span className="w-16 shrink-0 text-xs text-[var(--adm-text-3)] sm:text-right">Tidak</span>;
    return (
        <span
            className={cn(
                'w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-semibold',
                level === 'kelola' ? 'bg-[var(--adm-primary)] text-white' : 'bg-[var(--adm-info-soft)] text-[var(--adm-info)]',
            )}
        >
            {level === 'kelola' ? 'Kelola' : 'Lihat'}
        </span>
    );
}

export type TicketScope = 'semua' | 'unit';

/** Cakupan tiket di panel hak akses (PRD-UNIT-KERJA F3). */
export interface ScopeSetting {
    /** Cakupan yang berlaku bila mode "ikuti". */
    inherited: TicketScope;
    initial: TicketScope;
    /** true: selalu bisa diubah (unit); false: hanya saat mode "atur sendiri" (admin). */
    alwaysEditable?: boolean;
}

const SCOPE_OPTIONS: { value: TicketScope; label: string; hint: string }[] = [
    { value: 'semua', label: 'Semua tiket', hint: 'Untuk pemilah, mis. petugas Contact Center. Melihat tiket yang belum didisposisi.' },
    {
        value: 'unit',
        label: 'Hanya tiket unitnya',
        hint: 'Untuk bidang teknis. Hanya tiket yang didisposisikan ke unitnya atau sub-unitnya; menanggapi setelah menekan Terima.',
    },
];

export interface AccessMode {
    /** Nilai `mode` yang dikirim ke server. */
    value: string;
    label: string;
    hint: string;
}

/**
 * Panel samping pengaturan hak akses: pilih "ikuti" (checklist warisan,
 * hanya dibaca) atau "atur sendiri" (checklist dapat diubah).
 */
export function AccessSheet({
    open,
    onOpenChange,
    title,
    description,
    catalog,
    follow,
    custom,
    inherited,
    initialMode,
    initialCustom,
    processing,
    error,
    onSave,
    scope,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    catalog: CatalogItem[];
    follow: AccessMode;
    custom: AccessMode;
    /** Checklist yang berlaku bila memilih mode "ikuti". */
    inherited: Grants;
    initialMode: string;
    initialCustom: Grants | null;
    processing: boolean;
    error?: string;
    onSave: (mode: string, fitur: Grants, cakupan: TicketScope) => void;
    scope?: ScopeSetting;
}) {
    const [mode, setMode] = useState(initialMode);
    const [draft, setDraft] = useState<Grants>(initialCustom ?? inherited);
    const [cakupan, setCakupan] = useState<TicketScope>(scope?.initial ?? 'semua');
    const uid = useId();

    // Muat ulang isian setiap panel dibuka untuk orang/unit lain.
    useEffect(() => {
        if (!open) return;
        setMode(initialMode);
        setDraft(initialCustom ?? inherited);
        setCakupan(scope?.initial ?? 'semua');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, title]);

    const isCustom = mode === custom.value;
    const shown = isCustom ? draft : inherited;
    const scopeEditable = Boolean(scope?.alwaysEditable || isCustom);
    const scopeShown = scopeEditable ? cakupan : (scope?.inherited ?? 'semua');

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" className="flex w-full flex-col gap-0 border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-0 sm:max-w-xl">
                <SheetHeader className="border-b border-[var(--adm-border)] px-6 py-4 pr-12 text-left">
                    <SheetTitle className="text-[17px] text-[var(--adm-text)]">{title}</SheetTitle>
                    <SheetDescription className="text-[13px] text-[var(--adm-text-2)]">{description}</SheetDescription>
                </SheetHeader>
                <form
                    className="flex min-h-0 flex-1 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        onSave(mode, isCustom ? draft : {}, scopeShown);
                    }}
                >
                    <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                        <fieldset className="grid gap-2 sm:grid-cols-2">
                            <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">Sumber hak akses</legend>
                            {[follow, custom].map((m) => (
                                <label
                                    key={m.value}
                                    className={cn(
                                        'flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors',
                                        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--adm-primary)]/40',
                                        mode === m.value
                                            ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                            : 'border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]',
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name={`${uid}-mode`}
                                        value={m.value}
                                        checked={mode === m.value}
                                        onChange={() => setMode(m.value)}
                                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--adm-primary)]"
                                    />
                                    <span>
                                        <span className="block font-semibold text-[var(--adm-text)]">{m.label}</span>
                                        <span className="mt-0.5 block text-xs text-[var(--adm-text-2)]">{m.hint}</span>
                                    </span>
                                </label>
                            ))}
                        </fieldset>

                        {scope && (
                            <fieldset className="grid gap-2 sm:grid-cols-2" disabled={!scopeEditable}>
                                <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                                    Cakupan tiket
                                    {!scopeEditable && <span className="ml-2 font-normal text-[var(--adm-text-3)]">mengikuti “{follow.label}”</span>}
                                </legend>
                                {SCOPE_OPTIONS.map((o) => (
                                    <label
                                        key={o.value}
                                        className={cn(
                                            'flex gap-3 rounded-lg border p-3 text-sm transition-colors',
                                            'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--adm-primary)]/40',
                                            scopeEditable ? 'cursor-pointer' : 'cursor-default opacity-80',
                                            scopeShown === o.value
                                                ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                                : 'border-[var(--adm-border)]',
                                            scopeEditable && scopeShown !== o.value && 'hover:border-[var(--adm-border-strong)]',
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name={`${uid}-cakupan`}
                                            value={o.value}
                                            checked={scopeShown === o.value}
                                            onChange={() => setCakupan(o.value)}
                                            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--adm-primary)]"
                                        />
                                        <span>
                                            <span className="block font-semibold text-[var(--adm-text)]">{o.label}</span>
                                            <span className="mt-0.5 block text-xs text-[var(--adm-text-2)]">{o.hint}</span>
                                        </span>
                                    </label>
                                ))}
                            </fieldset>
                        )}

                        <div>
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[13px] font-semibold text-[var(--adm-text)]">
                                    {isCustom ? 'Pilih fitur' : 'Fitur yang berlaku'}
                                    <span className="ml-2 font-normal text-[var(--adm-text-3)]">{summarize(shown)}</span>
                                </p>
                                {isCustom && (
                                    <div className="flex gap-1">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-xs"
                                            onClick={() => setDraft(inherited)}
                                        >
                                            Samakan dengan “{follow.label}”
                                        </Button>
                                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setDraft({})}>
                                            Kosongkan
                                        </Button>
                                    </div>
                                )}
                            </div>
                            <FeatureChecklist catalog={catalog} value={shown} onChange={setDraft} readOnly={!isCustom} />
                        </div>
                        {error && (
                            <p role="alert" className="text-sm font-semibold text-[var(--adm-danger)]">
                                {error}
                            </p>
                        )}
                    </div>
                    <div className="flex flex-col-reverse gap-2 border-t border-[var(--adm-border)] px-6 py-4 sm:flex-row sm:justify-end">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Batal
                        </Button>
                        <Button type="submit" disabled={processing}>
                            {processing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Simpan hak akses
                        </Button>
                    </div>
                </form>
            </SheetContent>
        </Sheet>
    );
}
