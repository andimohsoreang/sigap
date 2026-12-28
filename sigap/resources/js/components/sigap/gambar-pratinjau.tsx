import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';

/**
 * Gambar lampiran chat: tekan untuk membuka pratinjau ukuran penuh di modal,
 * dengan tautan untuk membuka berkas aslinya di tab baru.
 */
export function GambarPratinjau({
    src,
    nama,
    className,
    imgClassName,
}: {
    src: string;
    nama: string;
    /** Kelas pembungkus tombol (sudut, margin). */
    className?: string;
    /** Kelas gambar kecil di dalam utas chat. */
    imgClassName?: string;
}) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                title={`Lihat ${nama}`}
                className={cn(
                    'block cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tcd-link,#003d68)]',
                    className,
                )}
            >
                <img src={src} alt={`Lampiran: ${nama}`} loading="lazy" className={imgClassName} />
            </button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="z-[120] flex w-[calc(100vw-32px)] max-w-[calc(100vw-32px)] flex-col gap-3 rounded-2xl border-0 bg-[#0b1620] p-3 sm:w-auto sm:max-w-[min(1100px,calc(100vw-64px))] [&>button:last-child]:top-3 [&>button:last-child]:right-3 [&>button:last-child]:rounded-full [&>button:last-child]:bg-white/90 [&>button:last-child]:p-2 [&>button:last-child]:text-[#0b1620] [&>button:last-child]:opacity-100">
                    <DialogTitle className="sr-only">{nama}</DialogTitle>
                    <DialogDescription className="sr-only">Pratinjau gambar lampiran percakapan.</DialogDescription>
                    <img
                        src={src}
                        alt={`Lampiran: ${nama}`}
                        className="mx-auto block max-h-[calc(100dvh-140px)] w-auto max-w-full rounded-lg object-contain"
                    />
                    <div className="flex items-center justify-between gap-3 px-1 pb-0.5 text-sm text-white/80">
                        <span className="min-w-0 truncate">{nama}</span>
                        <a
                            href={src}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex shrink-0 items-center gap-1.5 font-semibold text-white underline-offset-4 hover:underline"
                        >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Buka ukuran asli
                        </a>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
