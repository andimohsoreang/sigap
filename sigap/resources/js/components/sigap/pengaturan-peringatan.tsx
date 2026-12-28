import { browserAktif, browserDidukung, bunyikan, izinBrowser, mintaIzinBrowser, setBrowserAktif, setSuaraAktif, suaraAktif } from '@/lib/peringatan';
import { cn } from '@/lib/utils';
import { berhentiPush, langganPush, pushDidukung } from '@/lib/web-push';
import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { useState } from 'react';

/** Baris sakelar kecil di kaki lonceng notifikasi. */
function Sakelar({
    label,
    keterangan,
    aktif,
    onUbah,
    disabled,
}: {
    label: string;
    keterangan: string;
    aktif: boolean;
    onUbah: (v: boolean) => void;
    disabled?: boolean;
}) {
    return (
        <label className={cn('flex items-start justify-between gap-3', disabled && 'opacity-60')}>
            <span className="min-w-0">
                <span className="block text-xs font-semibold text-gray-800">{label}</span>
                <span className="block text-[11px] leading-snug text-gray-500">{keterangan}</span>
            </span>
            <button
                type="button"
                role="switch"
                aria-checked={aktif}
                aria-label={label}
                disabled={disabled}
                onClick={() => onUbah(!aktif)}
                className={cn(
                    'relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
                    aktif ? 'bg-[#0e5b72]' : 'bg-gray-300',
                )}
            >
                <span
                    className={cn(
                        'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform',
                        aktif ? 'translate-x-4' : 'translate-x-0.5',
                    )}
                />
            </button>
        </label>
    );
}

/**
 * Pilihan suara dan pemberitahuan browser untuk perangkat ini.
 * Izin pemberitahuan diminta hanya dari klik petugas (aturan browser).
 */
export function PengaturanPeringatan() {
    const [suara, setSuara] = useState(suaraAktif);
    const [izin, setIzin] = useState(izinBrowser);
    const [browser, setBrowser] = useState(browserAktif);
    const vapid = usePage<SharedData>().props.push_vapid;
    const pushSiap = Boolean(vapid) && pushDidukung();

    const ubahSuara = (v: boolean) => {
        setSuaraAktif(v);
        setSuara(v);
        if (v) bunyikan('chat');
    };

    const ubahBrowser = async (v: boolean) => {
        if (!v) {
            setBrowserAktif(false);
            setBrowser(false);
            void berhentiPush();
            return;
        }
        const hasil = izin === 'granted' ? 'granted' : await mintaIzinBrowser();
        setIzin(hasil);
        if (hasil === 'granted') {
            setBrowserAktif(true);
            setBrowser(true);
            if (pushSiap) void langganPush(vapid);
        }
    };

    const keteranganBrowser =
        izin === 'tidak-didukung'
            ? 'Browser ini tidak mendukung pemberitahuan.'
            : izin === 'denied'
              ? 'Diblokir di browser. Izinkan lewat ikon gembok di bilah alamat.'
              : pushSiap
                ? 'Muncul di pojok layar walau tab Contact Center ditutup, selama browser masih berjalan.'
                : 'Muncul di pojok layar selama ada tab Contact Center yang terbuka.';

    return (
        <div data-tour="notifikasi.peringatan" className="space-y-3 border-t border-gray-100 bg-gray-50/60 px-4 py-3">
            <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">Peringatan di perangkat ini</p>
            <Sakelar label="Suara" keterangan="Bunyi saat ada pesan warga atau notifikasi baru." aktif={suara} onUbah={ubahSuara} />
            <Sakelar
                label="Pemberitahuan browser"
                keterangan={keteranganBrowser}
                aktif={browser}
                onUbah={(v) => void ubahBrowser(v)}
                disabled={!browserDidukung() || izin === 'denied'}
            />
        </div>
    );
}
