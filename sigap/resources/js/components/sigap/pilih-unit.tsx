import { cn } from '@/lib/utils';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

export interface PilihanUnit {
    id: number;
    name: string;
    depth: number;
    /** Unit induk teratas, untuk pengelompokan dan pencarian. */
    grup?: string | null;
}

/** Huruf kecil tanpa tanda baca, supaya "dit. pembangunan" cocok dengan "Direktorat Pembangunan". */
const rata = (s: string) =>
    s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

/**
 * Pilih unit kerja tujuan disposisi dengan kolom pencarian. Cocok dengan nama
 * unit maupun nama unit induknya; daftar dikelompokkan per unit induk.
 */
export function PilihUnit({
    id,
    units,
    value,
    onChange,
    placeholder = 'Pilih unit kerja',
    kosongLabel,
    invalid = false,
}: {
    id?: string;
    units: PilihanUnit[];
    /** id unit terpilih sebagai string; '' = belum memilih. */
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    /** Bila diisi, tampil pilihan paling atas untuk mengosongkan (mis. "Nanti saja"). */
    kosongLabel?: string;
    invalid?: boolean;
}) {
    const [query, setQuery] = useState('');
    const selected = units.find((u) => String(u.id) === value) ?? null;

    const hasil = useMemo(() => {
        const q = rata(query);
        if (q === '') return units;
        const kata = q.split(' ');
        return units.filter((u) => {
            const teks = rata(`${u.name} ${u.grup ?? ''}`);
            return kata.every((k) => teks.includes(k));
        });
    }, [query, units]);

    return (
        <Combobox
            value={selected}
            onChange={(u: PilihanUnit | null) => {
                onChange(u ? String(u.id) : '');
                setQuery('');
            }}
            onClose={() => setQuery('')}
            by="id"
            immediate
        >
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <ComboboxInput
                    id={id}
                    aria-invalid={invalid || undefined}
                    displayValue={(u: PilihanUnit | null) => u?.name ?? ''}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={selected ? selected.name : value === '' && kosongLabel ? kosongLabel : placeholder}
                    autoComplete="off"
                    className={cn(
                        'focus:border-primary focus:ring-primary/20 h-10 w-full rounded-lg border bg-white pr-9 pl-9 text-sm text-gray-900 outline-none placeholder:text-gray-500 focus:ring-2',
                        invalid ? 'border-rose-400' : 'border-gray-300',
                    )}
                />
                <ComboboxButton className="absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-400" aria-label="Tampilkan daftar unit">
                    <ChevronsUpDown className="h-4 w-4" aria-hidden="true" />
                </ComboboxButton>
            </div>
            <ComboboxOptions
                anchor="bottom start"
                className="z-[130] mt-1 max-h-72 w-[var(--input-width)] min-w-[280px] overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg [--anchor-gap:4px] empty:invisible"
            >
                {kosongLabel && query === '' && (
                    <ComboboxOption value={null} className="cursor-pointer rounded-md px-3 py-2 text-gray-600 data-[focus]:bg-gray-100">
                        {kosongLabel}
                    </ComboboxOption>
                )}
                {hasil.length === 0 ? (
                    <p className="px-3 py-2 text-gray-500">Unit tidak ditemukan. Coba kata lain, mis. "pembangunan" atau "balai".</p>
                ) : (
                    hasil.map((u, i) => {
                        const grupBaru = (u.grup ?? u.name) !== (hasil[i - 1]?.grup ?? hasil[i - 1]?.name) && u.grup;
                        return (
                            <div key={u.id}>
                                {grupBaru && (
                                    <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">{u.grup}</p>
                                )}
                                <ComboboxOption
                                    value={u}
                                    className="group flex cursor-pointer items-start gap-2 rounded-md px-3 py-2 text-gray-800 data-[focus]:bg-gray-100 data-[selected]:font-semibold"
                                >
                                    <Check
                                        className="text-primary invisible mt-0.5 h-4 w-4 shrink-0 group-data-[selected]:visible"
                                        aria-hidden="true"
                                    />
                                    <span>{u.name}</span>
                                </ComboboxOption>
                            </div>
                        );
                    })
                )}
            </ComboboxOptions>
        </Combobox>
    );
}
