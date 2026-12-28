import { useLive } from '@/hooks/use-live';
import { Link, router } from '@inertiajs/react';
import { ArrowRight, Check, CheckCircle2, MessageCircle, RotateCcw, Search, SearchX, Star, Ticket, X } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';

import TaraPage, { TaraAvatar, TaraPoseImage } from '@/components/sigap/tara-shell';
import { useChatWarga } from '@/hooks/use-chat-warga';
import { goToChat } from '@/lib/chat-transition';
import { useLang } from '@/lib/i18n';
import { formatDateTime, isLegacyTicketNo, isValidTicketNo, normalizeTicketNo, statusLabel, TICKET_NO_EXAMPLE } from '@/lib/sigap';
import { cn } from '@/lib/utils';

/** Nomor laporan WBS, mis. WBS-261212-7KQ4MZ. */
const NOMOR_WBS = /^\s*WBS[-\s]?\d/i;

interface TicketData {
    nomor: string;
    judul: string;
    deskripsi: string;
    status: string;
    prioritas: string;
    impact: string | null;
    kategori: string | null;
    kawasan: string | null;
    /** Disamarkan untuk publik, mis. "B*** S***" atau "Anonim". */
    pelapor: string | null;
    /** Selalu null di jalur publik — baris disembunyikan. */
    nik?: string | null;
    /** Selalu null di jalur publik — baris disembunyikan. */
    petugas?: string | null;
    /** Unit Kerja penangan hasil disposisi (nama unit, bukan nama petugas). */
    unit_penangan?: string | null;
    created_at: string | null;
    tenggat_sla: string | null;
    riwayat: { dari: string | null; ke: string; pada: string | null }[];
    tanggapan: { id: number; author: string | null; body: string; created_at: string | null }[];
    sudah_disurvei?: boolean;
    /** Tamu tidak boleh menilai tiket milik akun warga; ia diminta masuk dulu. */
    boleh_survei?: boolean;
    /** Laporan internal pegawai: hanya status dan riwayat yang dikirim server. */
    is_internal?: boolean;
    /** Tanggapan publik petugas sejak tiket ditolak, bila ada. */
    alasan_tolak?: string | null;
}

interface Props {
    /** Kanal tanda perubahan (lihat use-live). */
    kanal_live?: string | null;
    query: string;
    /** Kode akses yang dikirim (nomor format lama, tiket Rahasia, laporan internal). */
    kode?: string;
    /** Nomor format lama — tamu wajib menyertakan kode akses. */
    butuh_kode?: boolean;
    ticket: TicketData | null | false;
    statuses?: Record<string, string>;
}

const STEPS = ['baru', 'verifikasi', 'diproses', 'selesai'] as const;

/** Tiket ditolak berhenti setelah diterima: Diterima lalu Ditolak. */
const REJECTED_STEPS = [
    { key: 'diterima', label: 'Diterima' },
    { key: 'ditolak', label: 'Ditolak' },
] as const;

const CODE_HINT =
    'Kode akses ada di surel tanda terima dan di pesan setelah laporan terkirim. Bila laporan dibuat dengan akun, lihat juga di Portal Warga.';

const PILL: Record<string, string> = {
    baru: 'bg-[var(--tcd-info-soft,#e8f1fa)] text-[var(--tcd-info,#0b5fa5)]',
    verifikasi: 'bg-[var(--tcd-info-soft,#e8f0f7)] text-[var(--tcd-link,#003d68)]',
    diproses: 'bg-[var(--tcd-warning-soft,#fdf3e1)] text-[var(--tcd-warning,#9a5b00)]',
    ditunda: 'bg-[var(--tcd-neutral-soft,#eef1f4)] text-[var(--tcd-neutral,#475467)]',
    selesai: 'bg-[var(--tcd-success-soft,#e7f4ef)] text-[var(--tcd-success,#0d7a5f)]',
    ditolak: 'bg-[var(--tcd-danger-soft,#fdecea)] text-[var(--tcd-danger,#b42318)]',
};

export default function Lacak({ query, kode = '', butuh_kode: butuhKode = false, ticket, kanal_live: kanalLive }: Props) {
    const { t } = useLang();
    const chatWarga = useChatWarga();
    // Status dan balasan petugas masuk sendiri selama halaman tiket terbuka.
    useLive({ channel: kanalLive, only: ['ticket'], enabled: Boolean(kanalLive) });

    const [input, setInput] = useState(query);
    const [kodeInput, setKodeInput] = useState(kode);
    const legacy = isLegacyTicketNo(input);
    const [inputError, setInputError] = useState<string | null>(null);
    // Nomor laporan WBS dipantau di halaman Pantau Laporan WBS, bukan di Lacak Tiket.
    const [nomorWbs, setNomorWbs] = useState(() => NOMOR_WBS.test(query));
    const inputRef = useRef<HTMLInputElement>(null);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const nomor = normalizeTicketNo(input);
        if (!nomor) return;

        if (NOMOR_WBS.test(nomor)) {
            setInputError(null);
            setNomorWbs(true);
            return;
        }
        setNomorWbs(false);

        if (!isValidTicketNo(nomor)) {
            setInputError(t('Format nomor tiket tidak dikenali. Contoh: {contoh} (atau format lama TKT-123).', { contoh: TICKET_NO_EXAMPLE }));
            return;
        }

        const code = kodeInput.trim().toUpperCase();
        if (isLegacyTicketNo(nomor) && !code) {
            setInputError(`${t('Nomor tiket format lama memerlukan kode akses.')} ${t(CODE_HINT)}`);
            return;
        }

        setInputError(null);
        router.get(`/lacak/${encodeURIComponent(nomor)}`, code ? { kode: code } : {});
    };

    const notFound = ticket === false;
    const data = ticket || null;

    const searchForm = (
        <form onSubmit={submit} className="max-w-[720px]" noValidate>
            <div className="flex flex-col gap-3 sm:flex-row">
                <label
                    data-tour="lacak.nomor"
                    className="relative flex h-14 min-h-14 flex-1 items-center rounded-full border border-[var(--tcd-border-warm,#e6ded1)] bg-[var(--tcd-surface,#fff)] shadow-[0_8px_24px_rgba(2,43,74,0.06)] focus-within:border-[var(--tcd-link,var(--t-navy))]"
                >
                    <Ticket className="absolute left-5 h-5 w-5 text-[var(--tcd-text-3,#6d7681)]" aria-hidden="true" />
                    <span className="sr-only">{t('Nomor tiket')}</span>
                    <input
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={t('TKT-YYMMDD-XXXXXX')}
                        aria-invalid={inputError ? true : undefined}
                        autoCapitalize="characters"
                        maxLength={32}
                        className="h-full w-full rounded-full bg-transparent pr-5 pl-13 font-mono text-[17px] font-semibold tracking-wide text-[var(--tcd-heading,var(--t-deep))] uppercase outline-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case"
                    />
                </label>
                <button
                    type="submit"
                    data-tour="lacak.tombol-cari"
                    className="transi-lift flex h-14 items-center justify-center gap-2 rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-8 font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                >
                    <Search className="h-5 w-5" aria-hidden="true" /> {t('Cari')}
                </button>
            </div>
            <div data-tour="lacak.kode" className="mt-4 max-w-[420px]">
                <label htmlFor="kode-akses" className="mb-1.5 block text-sm font-semibold text-[var(--tcd-warm,#4b3f30)]">
                    {t('Kode akses')}{' '}
                    {!legacy && (
                        <span className="font-normal text-[var(--tcd-warm,#6b5d4a)]">{t('(untuk laporan Rahasia dan laporan internal)')}</span>
                    )}
                </label>
                <input
                    id="kode-akses"
                    value={kodeInput}
                    onChange={(e) => setKodeInput(e.target.value)}
                    placeholder={t('8 karakter, mis. 7KQ4MZ2P')}
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={16}
                    aria-describedby="kode-akses-hint"
                    className="h-12 w-full rounded-xl border border-[var(--tcd-border-warm,#e6ded1)] bg-[var(--tcd-surface,#fff)] px-4 font-mono uppercase outline-none placeholder:font-sans placeholder:normal-case focus:border-[var(--tcd-link,var(--t-navy))]"
                />
                <p id="kode-akses-hint" className="mt-1.5 text-xs text-[var(--tcd-warm,#6b5d4a)]">
                    {legacy ? t('Nomor format lama memerlukan kode akses. ') : ''}
                    {t(CODE_HINT)}
                </p>
            </div>
            {nomorWbs ? (
                <div
                    role="status"
                    className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[var(--tcd-info-border,#c9dcec)] bg-[var(--tcd-info-soft,#eef5fb)] px-4 py-3 text-sm text-[var(--tcd-text,#0f2233)]"
                >
                    <span className="min-w-0 flex-1 basis-60">
                        {t('Ini nomor laporan WBS. Laporan WBS dipantau di halaman Pantau Laporan WBS dengan nomor laporan dan kode aksesnya.')}
                    </span>
                    <Link
                        href="/wbs/pantau"
                        className="inline-flex items-center gap-1.5 font-semibold text-[var(--tcd-link,var(--t-navy))] underline underline-offset-2 hover:no-underline"
                    >
                        {t('Pantau Laporan WBS')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>
            ) : inputError ? (
                <p role="alert" className="mt-3 text-sm font-semibold text-[var(--tcd-danger,#b42318)]">
                    {inputError}
                </p>
            ) : (
                !data &&
                !notFound && (
                    <p className="mt-3 text-sm text-[var(--tcd-warm,#6b5d4a)]">
                        {t('Masukkan nomor tiket lalu tekan Cari untuk melihat status laporan Anda.')}
                    </p>
                )
            )}
        </form>
    );

    return (
        <TaraPage
            title={t('Lacak Tiket')}
            description={t('Lacak status laporan Anda di Contact Center dengan nomor tiket.')}
            active="lacak"
            eyebrow={t('Lacak Tiket')}
            heading={t('Lacak Status Laporan')}
            subtitle={
                <>
                    {t('Masukkan nomor tiket yang Anda terima (contoh:')} {TICKET_NO_EXAMPLE}).
                </>
            }
            pose="tablet"
            poseAlt={t('TARA memegang tablet untuk mengecek status tiket')}
            heroChildren={searchForm}
        >
            <div className="mx-auto max-w-[1312px] px-4 py-14 sm:px-6 lg:px-16 lg:py-16">
                {chatWarga.ada_percakapan && (
                    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] px-5 py-4">
                        <span className="text-[15px] text-[var(--tcd-text,#22313f)]">
                            {chatWarga.belum_dibaca > 0
                                ? `${t('Petugas membalas chat Anda.')} ${chatWarga.belum_dibaca} ${t('pesan belum dibaca.')}`
                                : t('Percakapan Anda dengan TARA dan petugas masih tersimpan.')}
                        </span>
                        <button
                            type="button"
                            onClick={(e) => goToChat({ source: e.currentTarget })}
                            className="transi-lift relative flex h-11 items-center gap-2 rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-5 font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                        >
                            <MessageCircle className="h-5 w-5" aria-hidden="true" /> {t('Kembali ke chat')}
                        </button>
                    </div>
                )}
                {notFound && !nomorWbs && (
                    <section
                        data-tour="lacak.tidak-ditemukan"
                        className="mx-auto flex max-w-[820px] flex-col items-center gap-6 rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-7 text-center sm:flex-row sm:items-center sm:gap-10 sm:p-10 sm:text-left"
                    >
                        <TaraPoseImage pose="menjelaskan" className="h-[220px] w-auto shrink-0 sm:h-[260px]" />
                        <div className="min-w-0">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tcd-danger-soft,#fdecea)] px-3 py-1 text-[13px] font-semibold text-[var(--tcd-danger,#b42318)]">
                                <SearchX className="h-3.5 w-3.5" aria-hidden="true" /> {t('Tidak ditemukan')}
                            </span>
                            <h2 className="font-heading mt-3 text-[28px] font-bold text-[var(--tcd-heading,var(--t-deep))]">
                                {t('Tiket Tidak Ditemukan')}
                            </h2>
                            <p className="mt-3 text-base leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                                {t('Nomor')} <strong className="text-[var(--tcd-heading,var(--t-deep))]">{query}</strong>{' '}
                                {t('tidak ditemukan, atau laporannya hanya bisa dibuka dengan kode akses.')}
                            </p>
                            <p className="mt-2 text-sm text-[var(--tcd-text-2,#4a5868)]">
                                {butuhKode
                                    ? t('Untuk nomor format lama, pastikan kode akses yang Anda masukkan benar.')
                                    : t('Laporan Rahasia dan laporan internal pegawai hanya tampil bila kode aksesnya benar.')}{' '}
                                {t(CODE_HINT)}
                            </p>
                            <div className="mt-6 flex flex-wrap justify-center gap-3 sm:justify-start">
                                <button
                                    type="button"
                                    onClick={(e) => goToChat({ source: e.currentTarget })}
                                    className="transi-lift flex h-12 items-center gap-2 rounded-full bg-[var(--t-gold)] px-6 font-semibold text-[var(--t-deep)] hover:bg-[#d0a552]"
                                >
                                    <MessageCircle className="h-5 w-5" aria-hidden="true" /> {t('Tanya TARA')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                        inputRef.current?.focus();
                                        inputRef.current?.select();
                                    }}
                                    className="flex h-12 items-center gap-2 rounded-full border-[1.5px] border-[var(--tcd-link,var(--t-navy))] px-6 font-semibold text-[var(--tcd-link,var(--t-navy))] hover:bg-[var(--tcd-muted,#f2f5f8)]"
                                >
                                    <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" /> {t('Periksa ulang nomor')}
                                </button>
                            </div>
                        </div>
                    </section>
                )}

                {data && (
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
                        <StatusCard data={data} kode={kode} />
                        <div className="flex flex-col gap-5">
                            <History data={data} />
                            <button
                                type="button"
                                onClick={(e) => goToChat({ source: e.currentTarget })}
                                data-tour="lacak.tanya"
                                className="transi-lift flex items-center gap-4 rounded-[20px] bg-[var(--t-deep)] p-5 text-left text-white"
                            >
                                <TaraAvatar className="h-14 w-14" />
                                <span>
                                    <span className="font-heading block text-lg font-bold">
                                        {chatWarga.ada_percakapan ? t('Lanjutkan percakapan Anda') : t('Ada pertanyaan soal tiket ini?')}
                                    </span>
                                    <span className="mt-0.5 flex items-center gap-1.5 font-semibold text-[var(--t-gold)]">
                                        {chatWarga.ada_percakapan ? t('Kembali ke chat') : t('Tanya TARA')}
                                        {chatWarga.belum_dibaca > 0 && (
                                            <span className="rounded-full bg-[#d92d20] px-2 py-0.5 text-xs font-bold text-white">
                                                {chatWarga.belum_dibaca} {t('pesan baru')}
                                            </span>
                                        )}
                                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                </span>
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </TaraPage>
    );
}

function StatusCard({ data, kode }: { data: TicketData; kode: string }) {
    const { t } = useLang();

    const rejected = data.status === 'ditolak';
    const internal = data.is_internal === true;
    // Ditunda tetap di tahap Diproses, dengan label Ditunda.
    const paused = data.status === 'ditunda';
    const current = paused ? STEPS.indexOf('diproses') : Math.max(0, STEPS.indexOf(data.status as (typeof STEPS)[number]));
    const steps = rejected
        ? REJECTED_STEPS.map((s, i) => ({ key: s.key, label: s.label, done: i === 0, now: false, failed: i === 1 }))
        : STEPS.map((s, i) => ({
              key: s,
              label: t(paused && s === 'diproses' ? 'Ditunda' : statusLabel(s)),
              done: i < current || data.status === 'selesai',
              now: i === current && data.status !== 'selesai',
              failed: false,
          }));
    const meta: [string, string][] = [
        ...(internal
            ? []
            : ([
                  ['Kategori', data.kategori ?? '-'],
                  ['Wilayah', data.kawasan ?? '-'],
              ] as [string, string][])),
        ['Diajukan', formatDateTime(data.created_at)],
        ['Tenggat SLA', formatDateTime(data.tenggat_sla)],
        ...(data.pelapor ? ([['Pelapor', data.pelapor]] as [string, string][]) : []),
        ...(data.unit_penangan ? ([['Ditangani oleh', data.unit_penangan]] as [string, string][]) : []),
        ...(data.petugas ? ([['Petugas', data.petugas]] as [string, string][]) : []),
    ];

    return (
        <section className="flex flex-col gap-6 rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 shadow-[0_10px_30px_rgba(2,43,74,0.04)] sm:p-8">
            <div data-tour="lacak.status" className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-sm text-[var(--tcd-text-2,#5b6b7a)]">{t('Status Laporan Anda')}</p>
                    <h2 className="mt-1 font-mono text-[24px] font-semibold text-[var(--tcd-link,var(--t-navy))] sm:text-[26px]">#{data.nomor}</h2>
                </div>
                <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold', PILL[data.status] ?? PILL.baru)}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                    {t(statusLabel(data.status))}
                </span>
            </div>

            <ol
                data-tour="lacak.tahapan"
                className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] px-5 py-4"
                aria-label={t('Tahapan penanganan')}
            >
                {steps.map(({ key, label, done, now, failed }, i) => {
                    const isLast = i === steps.length - 1;
                    return (
                        <li key={key} className="flex min-w-0 flex-1 items-center gap-2.5" aria-current={now ? 'step' : undefined}>
                            <span
                                className={cn(
                                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                                    done && 'border-[var(--tcd-success,#0d7a5f)] bg-[#0d7a5f] text-white',
                                    now && 'border-[var(--t-gold)] bg-[var(--t-gold)]',
                                    failed && 'border-[var(--tcd-danger,#b42318)] bg-[#b42318] text-white',
                                    !done && !now && !failed && 'border-[var(--tcd-border-strong,#cdd6df)] bg-[var(--tcd-surface,#fff)]',
                                )}
                            >
                                {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                {now && <span className="h-2 w-2 rounded-full bg-[var(--t-deep)]" />}
                                {failed && <X className="h-3.5 w-3.5" aria-hidden="true" />}
                            </span>
                            <span
                                className={cn(
                                    'text-[15px] whitespace-nowrap',
                                    done || now || failed
                                        ? 'font-semibold text-[var(--tcd-heading,var(--t-deep))]'
                                        : 'text-[var(--tcd-text-3,#6d7681)]',
                                )}
                            >
                                {t(label)}
                            </span>
                            {!isLast && (
                                <span
                                    className={cn('hidden h-0.5 flex-1 rounded sm:block', done ? 'bg-[#0d7a5f]' : 'bg-[var(--tcd-muted-2,#d8dee5)]')}
                                    aria-hidden="true"
                                />
                            )}
                        </li>
                    );
                })}
            </ol>

            {rejected && (
                <div
                    data-tour="lacak.ditolak"
                    className="rounded-2xl border border-[var(--tcd-danger-border,#f5c2bd)] bg-[var(--tcd-danger-soft,#fdecea)] p-5"
                >
                    <p className="font-semibold text-[var(--tcd-danger,#b42318)]">{t('Laporan ini tidak dapat diproses.')}</p>
                    {data.alasan_tolak ? (
                        <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-line text-[var(--tcd-text,#22313f)]">
                            <span className="font-semibold">{t('Alasan dari petugas:')} </span>
                            {data.alasan_tolak}
                        </p>
                    ) : (
                        <p className="mt-1.5 text-sm text-[var(--tcd-text-2,#4a5868)]">
                            {t('Petugas belum menuliskan alasannya di sini. Tanyakan ke TARA bila Anda memerlukan keterangan.')}
                        </p>
                    )}
                </div>
            )}

            {internal ? (
                <p className="text-[15px] leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                    {t('Laporan internal pegawai. Demi keamanan, halaman ini hanya menampilkan status dan riwayat penanganan.')}
                </p>
            ) : (
                <div>
                    <h3 className="font-heading text-[22px] font-bold text-[var(--tcd-heading,var(--t-deep))]">{t(data.judul)}</h3>
                    <p className="mt-2 text-[15.5px] leading-relaxed whitespace-pre-line text-[var(--tcd-text-2,#4a5868)]">{t(data.deskripsi)}</p>
                </div>
            )}

            <dl
                data-tour="lacak.rincian"
                className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-[var(--tcd-border,#e6ebf0)] pt-5 sm:grid-cols-4"
            >
                {meta.map(([k, v]) => (
                    <div key={k}>
                        <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--tcd-text-3,#6d7681)] uppercase">{t(k)}</dt>
                        <dd className="mt-1 text-[15.5px] font-medium text-[var(--tcd-heading,var(--t-deep))]">{v}</dd>
                    </div>
                ))}
            </dl>

            {data.status === 'selesai' && !internal && (
                <div
                    data-tour="lacak.survei"
                    className="flex flex-col gap-4 rounded-2xl bg-[var(--tcd-muted,#f4f6f9)] p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div className="flex items-start gap-3">
                        <Star className="mt-0.5 h-5 w-5 shrink-0 text-[var(--t-gold)]" aria-hidden="true" />
                        <div>
                            <p className="font-semibold text-[var(--tcd-heading,var(--t-deep))]">{t('Laporan Anda sudah selesai ditangani.')}</p>
                            <p className="text-sm text-[var(--tcd-text-2,#4a5868)]">{t('Bantu kami menilai mutu layanan kami.')}</p>
                        </div>
                    </div>
                    {data.sudah_disurvei ? (
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--tcd-success,#0d7a5f)]">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('Survei sudah Anda kirim')}
                        </p>
                    ) : (
                        <Link
                            href={`/lacak/${data.nomor}/survei${kode ? `?kode=${encodeURIComponent(kode)}` : ''}`}
                            className="transi-lift flex h-12 shrink-0 items-center rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-6 font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                        >
                            {data.boleh_survei === false ? t('Masuk untuk mengisi survei') : t('Isi Survei Kepuasan')}
                        </Link>
                    )}
                </div>
            )}
        </section>
    );
}

/** Riwayat status + tanggapan petugas dalam satu linimasa, terbaru di atas. */
function History({ data }: { data: TicketData }) {
    const { t } = useLang();

    type Item = { key: string; at: number; status?: string; reply?: TicketData['tanggapan'][number]; pada: string | null };
    const items: Item[] = [
        ...(data.riwayat ?? []).map((h, i) => ({ key: `s${i}`, at: h.pada ? Date.parse(h.pada) : 0, status: h.ke, pada: h.pada })),
        ...(data.tanggapan ?? []).map((r) => ({ key: `r${r.id}`, at: r.created_at ? Date.parse(r.created_at) : 0, reply: r, pada: r.created_at })),
    ].sort((a, b) => b.at - a.at);

    if (items.length === 0) return null;

    return (
        <section
            data-tour="lacak.riwayat"
            className="rounded-[24px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 sm:p-7"
        >
            <h2 className="font-heading text-xl font-bold text-[var(--tcd-heading,var(--t-deep))]">{t('Riwayat Penanganan')}</h2>
            <ol className="relative mt-5 flex flex-col gap-6 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-px before:bg-[var(--tcd-muted-2,#e3e8ee)]">
                {items.map((it, idx) => (
                    <li key={it.key} className="relative flex gap-4">
                        <span
                            className={cn(
                                'relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-[var(--tcd-surface,#fff)]',
                                idx === 0 ? 'border-[var(--t-gold)]' : 'border-[var(--tcd-success,#0d7a5f)]',
                            )}
                            aria-hidden="true"
                        >
                            <span className={cn('h-2 w-2 rounded-full', idx === 0 ? 'bg-[var(--t-deep)]' : 'bg-[#0d7a5f]')} />
                        </span>
                        <div className="min-w-0 flex-1">
                            {it.reply ? (
                                <div className="rounded-xl bg-[var(--tcd-cream,#f7f3ee)] p-4">
                                    <p className="text-[13px] font-semibold text-[var(--tcd-bronze,#8b682b)]">
                                        {t('Tanggapan {nama}', { nama: it.reply.author ?? t('petugas') })}
                                    </p>
                                    <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-line text-[var(--tcd-text,#22313f)]">
                                        {it.reply.body}
                                    </p>
                                    <p className="mt-2 text-[13px] text-[var(--tcd-text-3,#6d7681)]">{formatDateTime(it.pada)}</p>
                                </div>
                            ) : (
                                <>
                                    <p className="font-semibold text-[var(--tcd-heading,var(--t-deep))]">{t(statusLabel(it.status ?? ''))}</p>
                                    <p className="text-[13px] text-[var(--tcd-text-3,#6d7681)]">{formatDateTime(it.pada)}</p>
                                </>
                            )}
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}
