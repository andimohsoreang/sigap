import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Panduan bergambar cara mengekspor chat WhatsApp dari HP (Android & iPhone).
 * Gambar layar disederhanakan (bukan tangkapan layar asli) agar tetap terbaca
 * di dialog kecil dan tidak usang saat tampilan WhatsApp berubah.
 */

const HIJAU = '#1f8f4e';
const SUDAH_DILIHAT = 'cc-panduan-ekspor-wa';

type Os = 'android' | 'iphone';
type Langkah = { gambar: ReactNode; teks: ReactNode };

/* ----------------------------- unsur gambar ------------------------------ */

function Layar({ children }: { children: ReactNode }) {
    return (
        <svg viewBox="0 0 120 200" className="h-auto w-full max-w-[108px]" role="img" aria-hidden="true">
            <rect
                x="2"
                y="2"
                width="116"
                height="196"
                rx="16"
                fill="var(--adm-surface,#fff)"
                stroke="var(--adm-border-strong,#cbd5e1)"
                strokeWidth="2"
            />
            <rect x="46" y="7" width="28" height="4" rx="2" fill="var(--adm-border-strong,#cbd5e1)" />
            {children}
        </svg>
    );
}

/** Kepala chat: nama warga, ikon kembali, dan menu titik tiga. */
function KepalaChat({ sorotNama = false, sorotMenu = false }: { sorotNama?: boolean; sorotMenu?: boolean }) {
    return (
        <g>
            <rect x="6" y="16" width="108" height="24" fill="#e9f3ee" />
            <path d="M14 28 l5 -5 M14 28 l5 5" stroke="#4b5563" strokeWidth="2" strokeLinecap="round" />
            <circle cx="30" cy="28" r="6" fill="#cbd5e1" />
            <rect x="40" y="24" width="34" height="5" rx="2.5" fill="#374151" />
            <rect x="40" y="31" width="22" height="3" rx="1.5" fill="#9ca3af" />
            {sorotNama && <rect x="24" y="19" width="56" height="18" rx="6" fill="none" stroke={HIJAU} strokeWidth="2.5" />}
            {[22, 28, 34].map((y) => (
                <circle key={y} cx="106" cy={y} r="1.6" fill="#374151" />
            ))}
            {sorotMenu && <circle cx="106" cy="28" r="8" fill="none" stroke={HIJAU} strokeWidth="2.5" />}
        </g>
    );
}

/** Gelembung chat samar sebagai latar. */
function IsiChat({ redup = false }: { redup?: boolean }) {
    const o = redup ? 0.35 : 1;
    return (
        <g opacity={o}>
            <rect x="12" y="50" width="62" height="14" rx="6" fill="#f3f4f6" />
            <rect x="46" y="70" width="62" height="14" rx="6" fill="#dcf3e4" />
            <rect x="12" y="90" width="72" height="20" rx="6" fill="#f3f4f6" />
            <rect x="40" y="116" width="68" height="14" rx="6" fill="#dcf3e4" />
            <rect x="12" y="136" width="54" height="14" rx="6" fill="#f3f4f6" />
            <rect x="10" y="176" width="100" height="14" rx="7" fill="#f3f4f6" />
        </g>
    );
}

/** Daftar pilihan (menu atau lembar bawah). `sorot` = indeks baris yang disorot. */
function Daftar({ y, baris, sorot, x = 50, lebar = 64 }: { y: number; baris: string[]; sorot: number; x?: number; lebar?: number }) {
    const tinggi = 15;
    return (
        <g>
            <rect x={x} y={y} width={lebar} height={baris.length * tinggi + 6} rx="5" fill="var(--adm-surface,#fff)" stroke="#d1d5db" />
            {baris.map((teks, i) => (
                <g key={teks}>
                    {i === sorot && (
                        <rect
                            x={x + 2}
                            y={y + 3 + i * tinggi}
                            width={lebar - 4}
                            height={tinggi}
                            rx="4"
                            fill="#e9f3ee"
                            stroke={HIJAU}
                            strokeWidth="1.5"
                        />
                    )}
                    <text
                        x={x + 6}
                        y={y + 13.5 + i * tinggi}
                        fontSize="7.5"
                        fill={i === sorot ? HIJAU : '#374151'}
                        fontWeight={i === sorot ? 700 : 400}
                    >
                        {teks}
                    </text>
                </g>
            ))}
        </g>
    );
}

/** Lembar bagikan: deretan tujuan simpan. */
function Bagikan({ tujuan }: { tujuan: string[] }) {
    return (
        <g>
            <rect x="6" y="120" width="108" height="72" rx="10" fill="var(--adm-surface,#fff)" stroke="#d1d5db" />
            <rect x="50" y="125" width="20" height="3" rx="1.5" fill="#d1d5db" />
            {tujuan.map((t, i) => (
                <g key={t}>
                    <rect
                        x={14 + i * 32}
                        y="138"
                        width="26"
                        height="26"
                        rx="8"
                        fill={i === 0 ? '#e9f3ee' : '#f3f4f6'}
                        stroke={i === 0 ? HIJAU : 'none'}
                        strokeWidth="1.5"
                    />
                    <text x={27 + i * 32} y="176" fontSize="7" textAnchor="middle" fill="#374151">
                        {t}
                    </text>
                </g>
            ))}
        </g>
    );
}

/* -------------------------------- langkah -------------------------------- */

const LANGKAH: Record<Os, Langkah[]> = {
    android: [
        {
            gambar: (
                <Layar>
                    <KepalaChat sorotMenu />
                    <IsiChat />
                </Layar>
            ),
            teks: (
                <>
                    Buka chat warga, ketuk <strong>⋮</strong> di kanan atas.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <KepalaChat />
                    <IsiChat redup />
                    <Daftar y={42} baris={['Lihat kontak', 'Cari', 'Bisukan', 'Lainnya  ›']} sorot={3} />
                    <Daftar y={112} baris={['Laporkan', 'Blokir', 'Ekspor chat']} sorot={2} x={40} lebar={74} />
                </Layar>
            ),
            teks: (
                <>
                    Ketuk <strong>Lainnya</strong>, lalu <strong>Ekspor chat</strong>.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <KepalaChat />
                    <IsiChat redup />
                    <rect x="12" y="70" width="96" height="62" rx="8" fill="var(--adm-surface,#fff)" stroke="#d1d5db" />
                    <rect x="20" y="80" width="60" height="5" rx="2.5" fill="#374151" />
                    <rect x="20" y="90" width="78" height="3" rx="1.5" fill="#9ca3af" />
                    <rect x="20" y="96" width="64" height="3" rx="1.5" fill="#9ca3af" />
                    <text x="38" y="119.5" fontSize="6.5" textAnchor="middle" fill="#6b7280">
                        Tanpa media
                    </text>
                    <rect x="60" y="110" width="44" height="14" rx="5" fill="#e9f3ee" stroke={HIJAU} strokeWidth="1.5" />
                    <text x="82" y="119.5" fontSize="6.5" textAnchor="middle" fill={HIJAU} fontWeight="700">
                        Sertakan media
                    </text>
                </Layar>
            ),
            teks: (
                <>
                    Pilih <strong>Sertakan media</strong> agar foto dan dokumen warga ikut tersimpan. Bila chat hanya teks,{' '}
                    <strong>Tanpa media</strong> cukup.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <KepalaChat />
                    <IsiChat redup />
                    <Bagikan tujuan={['Drive', 'Email', 'Lainnya']} />
                </Layar>
            ),
            teks: <>Simpan ke Google Drive atau kirim ke surel kantor, buka di laptop, lalu unggah di sini.</>,
        },
    ],
    iphone: [
        {
            gambar: (
                <Layar>
                    <KepalaChat sorotNama />
                    <IsiChat />
                </Layar>
            ),
            teks: (
                <>
                    Buka chat warga, ketuk <strong>nama warga</strong> di bagian atas.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <circle cx="60" cy="36" r="13" fill="#cbd5e1" />
                    <rect x="38" y="54" width="44" height="5" rx="2.5" fill="#374151" />
                    <Daftar y={70} baris={['Media, Tautan', 'Pesan berbintang', 'Bisukan']} sorot={-1} x={10} lebar={100} />
                    <Daftar y={128} baris={['Ekspor Chat', 'Bersihkan Chat']} sorot={0} x={10} lebar={100} />
                </Layar>
            ),
            teks: (
                <>
                    Gulir ke bawah, ketuk <strong>Ekspor Chat</strong>.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <KepalaChat />
                    <IsiChat redup />
                    <rect x="8" y="132" width="104" height="22" rx="7" fill="#e9f3ee" stroke={HIJAU} strokeWidth="1.5" />
                    <text x="60" y="146" fontSize="7.5" textAnchor="middle" fill={HIJAU} fontWeight="700">
                        Lampirkan Media
                    </text>
                    <rect x="8" y="158" width="104" height="22" rx="7" fill="var(--adm-surface,#fff)" stroke="#d1d5db" />
                    <text x="60" y="172" fontSize="7.5" textAnchor="middle" fill="#6b7280">
                        Tanpa Media
                    </text>
                </Layar>
            ),
            teks: (
                <>
                    Pilih <strong>Lampirkan Media</strong> agar foto dan dokumen ikut. Bila hanya teks, <strong>Tanpa Media</strong> cukup.
                </>
            ),
        },
        {
            gambar: (
                <Layar>
                    <KepalaChat />
                    <IsiChat redup />
                    <Bagikan tujuan={['File', 'Mail', 'AirDrop']} />
                </Layar>
            ),
            teks: (
                <>
                    Simpan ke <strong>File</strong> atau kirim ke surel kantor, lalu unggah berkas .zip-nya di sini.
                </>
            ),
        },
    ],
};

/* ------------------------------- komponen -------------------------------- */

export function PanduanEksporWa() {
    // Terbuka otomatis pada kunjungan pertama; setelah itu tertutup sampai dibuka sendiri.
    const [buka, setBuka] = useState(false);
    const [os, setOs] = useState<Os>('android');

    useEffect(() => {
        try {
            if (!window.localStorage.getItem(SUDAH_DILIHAT)) {
                setBuka(true);
                window.localStorage.setItem(SUDAH_DILIHAT, '1');
            }
        } catch {
            /* penyimpanan diblokir: biarkan tertutup */
        }
    }, []);

    return (
        <div className="rounded-xl border border-[var(--adm-border)]" data-tour="pesan.panduan-ekspor">
            <button
                type="button"
                onClick={() => setBuka((v) => !v)}
                aria-expanded={buka}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-semibold text-[var(--adm-text)]"
            >
                Cara ekspor chat dari HP
                <ChevronDown className={cn('h-4 w-4 text-[var(--adm-text-2)] transition-transform', buka && 'rotate-180')} aria-hidden="true" />
            </button>
            {buka && (
                <div className="border-t border-[var(--adm-border)] px-3.5 pt-3 pb-3.5">
                    <div role="tablist" aria-label="Jenis HP" className="mb-3 inline-flex rounded-lg bg-[var(--adm-surface-2)] p-0.5">
                        {(
                            [
                                ['android', 'Android'],
                                ['iphone', 'iPhone'],
                            ] as const
                        ).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={os === key}
                                onClick={() => setOs(key)}
                                className={cn(
                                    'rounded-md px-3 py-1 text-[13px] font-semibold transition-colors',
                                    os === key ? 'bg-[var(--adm-surface,#fff)] text-[var(--adm-text)] shadow-sm' : 'text-[var(--adm-text-2)]',
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <ol className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
                        {LANGKAH[os].map((l, i) => (
                            <li key={i} className="flex flex-col items-center gap-2 text-center">
                                {l.gambar}
                                <p className="text-[12.5px] leading-snug text-[var(--adm-text-2)]">
                                    <span className="font-semibold text-[var(--adm-text)]">{i + 1}.</span> {l.teks}
                                </p>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-3 text-xs text-[var(--adm-text-2)]">
                        Foto dan PDF disimpan; video dan pesan suara tidak. Ekspor dilakukan dari HP yang memegang nomor Contact Center, karena
                        WhatsApp di laptop umumnya tidak punya menu ekspor. Nama menu bisa sedikit berbeda menurut versi WhatsApp.
                    </p>
                </div>
            )}
        </div>
    );
}
