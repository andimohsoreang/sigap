import { FileText, Paperclip, Upload, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { ErrorText } from '@/components/sigap/tara-form';

/**
 * Pemilih beberapa berkas bukti untuk laporan WBS (formulir dan halaman
 * Pantau). Jenis dan ukuran diperiksa di peramban agar pelapor tidak menunggu
 * unggahan besar hanya untuk ditolak server; server tetap memeriksa ulang.
 */

const EKSTENSI = ['jpg', 'jpeg', 'png', 'pdf'];
const MIME = ['image/jpeg', 'image/png', 'application/pdf'];

const sama = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * Gabungkan berkas yang baru dipilih ke daftar yang sudah ada. Berkas yang
 * tidak memenuhi syarat dilewati dan alasannya dikembalikan per berkas.
 */
/** Total ukuran sekali kirim (MB), selaras batas server. */
export const MAKS_TOTAL_MB = 10;

export function pilahBerkas(terpilih: File[], baru: File[], maks: number, maksMb: number): { berkas: File[]; ditolak: string[] } {
    const berkas = [...terpilih];
    const ditolak: string[] = [];

    for (const file of baru) {
        const ekstensi = file.name.includes('.') ? (file.name.split('.').pop() ?? '').toLowerCase() : '';

        if (!EKSTENSI.includes(ekstensi) || (file.type !== '' && !MIME.includes(file.type))) {
            ditolak.push(`${file.name}: jenis berkas tidak didukung. Gunakan JPG, PNG, atau PDF.`);
        } else if (file.size > maksMb * 1024 * 1024) {
            ditolak.push(`${file.name}: ukuran melebihi ${maksMb} MB.`);
        } else if (berkas.some((b) => sama(b, file))) {
            // Berkas yang sama dipilih dua kali: cukup satu.
        } else if (berkas.length >= maks) {
            ditolak.push(`${file.name}: tidak ditambahkan karena batasnya ${maks} berkas.`);
        } else if (berkas.reduce((n, b) => n + b.size, 0) + file.size > MAKS_TOTAL_MB * 1024 * 1024) {
            ditolak.push(`${file.name}: tidak ditambahkan karena total sekali kirim maksimal ${MAKS_TOTAL_MB} MB.`);
        } else {
            berkas.push(file);
        }
    }

    return { berkas, ditolak };
}

const ukuran = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export function BerkasPicker({
    id,
    label,
    hint,
    files,
    maks,
    maksMb,
    errors = [],
    progress = null,
    onChange,
}: {
    /** Id pembungkus (sasaran tautan ringkasan galat); inputnya ber-id `${id}-input`. */
    id: string;
    label: ReactNode;
    hint?: string;
    files: File[];
    maks: number;
    maksMb: number;
    /** Galat dari server. */
    errors?: string[];
    progress?: number | null;
    onChange: (files: File[]) => void;
}) {
    const [ditolak, setDitolak] = useState<string[]>([]);
    const pesan = [...new Set([...ditolak, ...errors])];
    const penuh = files.length >= maks;
    const describedBy = [pesan.length > 0 ? `${id}-error` : null, `${id}-hint`].filter(Boolean).join(' ');

    const tambah = (list: FileList | null) => {
        if (!list || list.length === 0) return;
        const hasil = pilahBerkas(files, Array.from(list), maks, maksMb);
        setDitolak(hasil.ditolak);
        onChange(hasil.berkas);
    };

    const hapus = (index: number) => {
        setDitolak([]);
        onChange(files.filter((_, i) => i !== index));
    };

    return (
        <div id={id} tabIndex={-1} className="flex flex-col gap-2 outline-none">
            <span id={`${id}-label`} className="text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                {label}
            </span>

            {files.length > 0 && (
                <ul className="flex flex-col gap-2" aria-label="Berkas terpilih">
                    {files.map((file, i) => (
                        <li
                            key={`${file.name}-${file.size}-${file.lastModified}`}
                            className="flex items-center gap-3 rounded-2xl border border-[var(--tcd-border-strong,#d9dfe6)] bg-[var(--tcd-muted,#f6f8fa)] p-3"
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tcd-info-soft,#e6f0f8)] text-[var(--tcd-link,var(--t-navy))]">
                                {file.type === 'application/pdf' ? (
                                    <FileText className="h-5 w-5" aria-hidden="true" />
                                ) : (
                                    <Paperclip className="h-5 w-5" aria-hidden="true" />
                                )}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">{file.name}</span>
                                <span className="block text-xs text-[var(--tcd-text-2,#4a5868)]">{ukuran(file.size)}</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => hapus(i)}
                                aria-label={`Hapus berkas ${file.name}`}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--tcd-text-2,#4a5868)] hover:bg-[var(--tcd-muted-2,#e8edf2)] hover:text-[var(--tcd-danger,#b42318)] focus-visible:ring-4 focus-visible:ring-[#003d68]/15 focus-visible:outline-none"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {!penuh && (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[var(--tcd-border-strong,#cfd7df)] bg-[var(--tcd-muted,#f8fafb)] px-5 py-6 text-center transition-colors focus-within:border-[var(--tcd-link,var(--t-navy))] focus-within:ring-4 focus-within:ring-[#003d68]/10 hover:border-[var(--tcd-link,var(--t-navy))]">
                    <Upload className="mb-1 h-6 w-6 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                    <span className="text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                        {files.length > 0 ? 'Tambah berkas lain' : 'Pilih foto atau dokumen'}
                    </span>
                    <input
                        id={`${id}-input`}
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.pdf"
                        className="sr-only"
                        aria-labelledby={`${id}-label`}
                        aria-invalid={pesan.length > 0 ? true : undefined}
                        aria-describedby={describedBy}
                        onChange={(e) => {
                            tambah(e.target.files);
                            // Kosongkan agar berkas yang sama bisa dipilih lagi setelah dihapus.
                            e.target.value = '';
                        }}
                    />
                </label>
            )}

            <p id={`${id}-hint`} className="text-[13px] text-[var(--tcd-text-2,#4a5868)]">
                {hint ? `${hint} ` : ''}JPG, PNG, atau PDF. Paling banyak {maks} berkas, masing-masing maksimal {maksMb} MB, total {MAKS_TOTAL_MB} MB
                sekali kirim.
                {files.length > 0 && ` Terpilih ${files.length} dari ${maks}.`}
                {progress != null && ` Mengunggah ${progress}%.`}
            </p>

            {pesan.length > 0 && (
                <div id={`${id}-error`} role="alert">
                    {pesan.map((p, i) => (
                        <ErrorText key={p} id={`${id}-error-${i}`}>
                            {p}
                        </ErrorText>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Kumpulkan galat server untuk kolom berkas (`bukti`, `bukti.0`, `bukti.1`, ...). */
export function galatBerkas(errors: Partial<Record<string, string>>, key = 'bukti'): string[] {
    return Object.entries(errors)
        .filter(([k, v]) => Boolean(v) && (k === key || k.startsWith(`${key}.`)))
        .map(([, v]) => v as string)
        .filter((v, i, all) => all.indexOf(v) === i);
}
