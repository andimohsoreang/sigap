import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useChatWarga } from '@/hooks/use-chat-warga';
import { router } from '@inertiajs/react';
import { ClipboardCheck } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Pop-up muncul setelah warga 5 menit berada di situs (dihitung per sesi browser). */
const TUNDA_MS = 5 * 60 * 1000;
const KEY_MULAI = 'cc.survei.mulai';
const KEY_NANTI = 'cc.survei.nanti';
/** "Nanti saja" menunda pengingat tiket yang sama selama sehari. */
const JEDA_NANTI_MS = 24 * 60 * 60 * 1000;

function waktuMulai(): number {
    try {
        const v = Number(window.sessionStorage.getItem(KEY_MULAI));
        if (v > 0) return v;
        const now = Date.now();
        window.sessionStorage.setItem(KEY_MULAI, String(now));
        return now;
    } catch {
        return Date.now();
    }
}

function ditunda(): Record<string, number> {
    try {
        return JSON.parse(window.localStorage.getItem(KEY_NANTI) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

/**
 * Pengingat survei kepuasan (9 unsur SKM) untuk tiket warga yang sudah
 * Selesai tetapi belum disurvei.
 */
export function PopupSurvei() {
    const { survei_tertunda: tertunda } = useChatWarga();
    const [waktunya, setWaktunya] = useState(false);
    const [tutup, setTutup] = useState(false);

    useEffect(() => {
        const sisa = TUNDA_MS - (Date.now() - waktuMulai());
        if (sisa <= 0) {
            setWaktunya(true);
            return;
        }
        const t = window.setTimeout(() => setWaktunya(true), sisa);
        return () => window.clearTimeout(t);
    }, []);

    const jeda = ditunda();
    const tiket = tertunda.find((t) => !(jeda[t.nomor] && Date.now() - jeda[t.nomor] < JEDA_NANTI_MS));
    const buka = waktunya && !tutup && tiket !== undefined && !window.location.pathname.includes('/survei');

    const nanti = () => {
        if (tiket) {
            try {
                window.localStorage.setItem(KEY_NANTI, JSON.stringify({ ...jeda, [tiket.nomor]: Date.now() }));
            } catch {
                /* penyimpanan diblokir: pengingat muncul lagi di kunjungan berikutnya */
            }
        }
        setTutup(true);
    };

    if (!tiket) return null;

    return (
        <Dialog open={buka} onOpenChange={(o) => !o && nanti()}>
            <DialogContent className="max-w-md rounded-2xl p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--tcd-success-soft,#ecf8f2)] text-[#0d7a5f]">
                    <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
                </span>
                <DialogTitle className="font-heading text-xl font-bold text-[var(--tcd-heading,#022b4a)]">Bagaimana layanan kami?</DialogTitle>
                <DialogDescription className="text-[15px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                    Pengaduan <strong className="font-mono text-[var(--tcd-heading,#022b4a)]">{tiket.nomor}</strong> ({tiket.judul}) sudah selesai.
                    Mohon isi survei kepuasan singkat, kurang dari 3 menit. Jawaban Anda membantu Kementerian memperbaiki layanan.
                </DialogDescription>
                <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={nanti}
                        className="h-11 rounded-full px-5 font-semibold text-[var(--tcd-link,#003d68)] hover:bg-[var(--tcd-muted,#f1f4f7)]"
                    >
                        Nanti saja
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setTutup(true);
                            router.visit(tiket.url);
                        }}
                        className="h-11 rounded-full bg-[var(--tcd-primary,#003d68)] px-5 font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                    >
                        Isi survei sekarang
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
