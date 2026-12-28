import { mintaIzinBrowser, perluTawarkanIzin, tutupTawaranIzin } from '@/lib/peringatan';
import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Ajakan sekali di panel petugas untuk mengizinkan pemberitahuan browser,
 * supaya chat warga dan tiket baru muncul langsung di browser (mis. Chrome).
 */
export function TawaranPemberitahuan() {
    const [tampil, setTampil] = useState(false);

    useEffect(() => setTampil(perluTawarkanIzin()), []);

    if (!tampil) return null;

    const tutup = () => {
        tutupTawaranIzin();
        setTampil(false);
    };

    return (
        <div
            role="status"
            className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#0e5b72]/25 bg-[#eef6f9] px-4 py-3 text-sm text-[var(--adm-text)]"
        >
            <BellRing className="h-5 w-5 shrink-0 text-[#0e5b72]" aria-hidden="true" />
            <span className="min-w-0 flex-1">
                Aktifkan pemberitahuan browser supaya chat warga dan tiket baru langsung muncul di browser Anda, walau sedang membuka tab lain.
            </span>
            <span className="flex shrink-0 gap-2">
                <button
                    type="button"
                    onClick={async () => {
                        await mintaIzinBrowser();
                        tutup();
                    }}
                    className="rounded-lg bg-[#0e5b72] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#0b4a5d]"
                >
                    Aktifkan
                </button>
                <button type="button" onClick={tutup} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0e5b72] hover:bg-[#0e5b72]/10">
                    Nanti
                </button>
            </span>
        </div>
    );
}
