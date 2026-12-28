import { SyaratSandi } from '@/components/sigap/syarat-sandi';
import { useLive } from '@/hooks/use-live';
import { Link, router, useForm } from '@inertiajs/react';
import { Clock, Download, FilePlus2, FileText, Link2, LogOut, MailCheck, MessageCircle, Phone, Save, Search, Trash2, UserRound } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';

import { cardClass, Field, fieldA11y, FlashNotice, inputClass, outlineButtonClass, SubmitButton } from '@/components/sigap/tara-form';
import TaraPage from '@/components/sigap/tara-shell';
import { type WbsLaporanAkun, WbsLaporanAkunCard } from '@/components/sigap/wbs-laporan-akun';
import { goToChat } from '@/lib/chat-transition';
import { cn } from '@/lib/utils';

interface Profile {
    nama: string;
    /** Sudah tersamar dari server (A-21) — hanya untuk tampilan. */
    nik: string | null;
    nik_masked: string | null;
    email: string | null;
    /** Email baru yang menunggu verifikasi; email lama tetap dipakai sampai itu. */
    email_baru: string | null;
    telp: string | null;
    inisial: string;
}

interface TicketRow {
    nomor: string;
    /** Kode akses pelacakan (perlu dibagikan bila melacak tanpa login untuk nomor format lama). */
    kode_akses?: string | null;
    tanggal: string | null;
    judul: string;
    status: string;
    status_label: string;
    kategori: string | null;
    kawasan: string | null;
    jenis: string;
    jumlah_tanggapan: number;
    ada_lampiran: boolean;
}

interface Props {
    /** Kanal tanda perubahan (lihat use-live). */
    kanal_live?: string | null;
    profile: Profile;
    tickets: TicketRow[];
    /** Laporan publik tanpa akun dengan NIK yang sama, siap disambungkan. */
    laporan_belum_tersambung: number;
    /** Akun daftar mandiri yang surelnya belum diverifikasi. */
    perlu_verifikasi?: boolean;
    /** Laporan WBS yang dikirim dari akun ini. */
    wbs?: WbsLaporanAkun[];
}

/** Sama dengan halaman Lacak Tiket. */
const STATUS_STYLE: Record<string, string> = {
    baru: 'bg-[var(--tcd-info-soft,#e8f1fa)] text-[var(--tcd-info,#0b5fa5)]',
    verifikasi: 'bg-[var(--tcd-info-soft,#e8f0f7)] text-[var(--tcd-link,#003d68)]',
    diproses: 'bg-[var(--tcd-warning-soft,#fdf3e1)] text-[var(--tcd-warning,#9a5b00)]',
    ditunda: 'bg-[var(--tcd-neutral-soft,#eef1f4)] text-[var(--tcd-neutral,#475467)]',
    selesai: 'bg-[var(--tcd-success-soft,#e7f4ef)] text-[var(--tcd-success,#0d7a5f)]',
    ditolak: 'bg-[var(--tcd-danger-soft,#fdecea)] text-[var(--tcd-danger,#b42318)]',
};

const iconButton =
    'flex h-10 w-10 items-center justify-center rounded-xl text-[var(--tcd-link,var(--t-navy))] transition-colors hover:bg-[var(--tcd-muted,#f1f4f7)]';

export default function WargaPortal({
    profile,
    tickets,
    laporan_belum_tersambung,
    perlu_verifikasi = false,
    kanal_live: kanalLive,
    wbs = [],
}: Props) {
    useLive({ channel: kanalLive, only: ['tickets'], enabled: Boolean(kanalLive) });
    const [filter, setFilter] = useState('');
    const filteredTickets = useMemo(() => {
        const q = filter.trim().toLowerCase();
        if (!q) return tickets;
        return tickets.filter(
            (t) =>
                t.nomor.toLowerCase().includes(q) ||
                t.judul.toLowerCase().includes(q) ||
                t.status_label.toLowerCase().includes(q) ||
                (t.kategori ?? '').toLowerCase().includes(q),
        );
    }, [filter, tickets]);

    return (
        <TaraPage
            flash={false}
            title="Portal Warga"
            breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Portal Warga' }]}
            eyebrow="Portal Warga"
            heading={profile.nama}
            subtitle={
                <span className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-5">
                    <span className="inline-flex items-center gap-2">
                        <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" /> NIK:{' '}
                        <span className="font-mono">{profile.nik_masked ?? '-'}</span>
                    </span>
                    <span className="inline-flex items-center gap-2">
                        <Phone className="h-4 w-4 shrink-0" aria-hidden="true" /> {profile.telp ?? 'Belum diisi'}
                    </span>
                </span>
            }
            heroChildren={
                <div data-tour="portal.aksi" className="flex flex-wrap gap-3">
                    {/* Pengaduan masyarakat disampaikan lewat Chat TARA. */}
                    <button
                        type="button"
                        onClick={() => goToChat({ question: 'Saya mau menyampaikan pengaduan' })}
                        className="transi-lift font-heading flex h-12 items-center gap-2 rounded-full bg-[var(--t-deep)] px-6 font-bold text-white hover:bg-[var(--tcd-primary,var(--t-navy))]"
                    >
                        <FilePlus2 className="h-5 w-5" aria-hidden="true" /> Buat pengaduan
                    </button>
                    <button type="button" className={outlineButtonClass} onClick={() => goToChat()}>
                        <MessageCircle className="h-4 w-4" aria-hidden="true" /> Chat dengan TARA
                    </button>
                    <button type="button" data-tour="portal.keluar" className={outlineButtonClass} onClick={() => router.post('/keluar')}>
                        <LogOut className="h-4 w-4" aria-hidden="true" /> Keluar
                    </button>
                </div>
            }
            pose="menyapa"
            poseAlt="TARA menyapa Anda"
            compact
        >
            <div className="mx-auto flex max-w-[1312px] flex-col gap-6 px-4 py-10 sm:px-6 lg:px-16 lg:py-14">
                <FlashNotice />

                {perlu_verifikasi && (
                    <div
                        role="status"
                        className="flex flex-col gap-3 rounded-2xl border border-[var(--tcd-warning-border,#f3d9a4)] bg-[var(--tcd-warning-soft,#fdf6e7)] px-5 py-4 text-[15px] text-[var(--tcd-text,#1f2d3a)] sm:flex-row sm:items-center"
                    >
                        <MailCheck className="h-6 w-6 shrink-0 text-[var(--tcd-warning,#9a5b00)]" aria-hidden="true" />
                        <span className="flex-1">
                            <b>Verifikasi surel Anda.</b> Kami sudah mengirim tautan verifikasi ke {profile.email ?? 'surel Anda'}. Setelah
                            diverifikasi, Anda bisa menyambungkan laporan lama, mengunduh lampiran, dan mengubah data akun.
                        </span>
                        <Link
                            href="/verifikasi-email"
                            className="shrink-0 rounded-full border border-[var(--tcd-warning,#9a5b00)] px-4 py-2 text-sm font-semibold text-[var(--tcd-warning,#9a5b00)] hover:bg-white/60"
                        >
                            Kirim ulang tautan
                        </Link>
                    </div>
                )}

                {laporan_belum_tersambung > 0 && <SambungkanLaporan jumlah={laporan_belum_tersambung} />}

                <div className="flex flex-col-reverse gap-6 lg:flex-row lg:items-start">
                    {/* PENGATURAN AKUN */}
                    {/* key: form diisi ulang saat email aktif / email baru berubah. */}
                    <AkunForm key={`${profile.email ?? ''}|${profile.email_baru ?? ''}`} profile={profile} />

                    {/* RIWAYAT TIKET */}
                    <section
                        aria-labelledby="riwayat-tiket"
                        data-tour="portal.riwayat"
                        className={cn(cardClass, 'w-full min-w-0 overflow-hidden lg:w-2/3')}
                    >
                        <div className="flex flex-col gap-4 border-b border-[var(--tcd-border,#e6ebf0)] p-6 sm:flex-row sm:items-center sm:justify-between">
                            <h2
                                id="riwayat-tiket"
                                className="font-heading flex items-center gap-2.5 text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]"
                            >
                                <Clock className="h-5 w-5 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" /> Riwayat Tiket Pengaduan
                            </h2>
                            <div data-tour="portal.cari" className="relative sm:w-[320px]">
                                <label htmlFor="cari-tiket" className="sr-only">
                                    Cari tiket
                                </label>
                                <Search
                                    className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--tcd-text-3,#647280)]"
                                    aria-hidden="true"
                                />
                                <input
                                    id="cari-tiket"
                                    type="search"
                                    value={filter}
                                    onChange={(e) => setFilter(e.target.value)}
                                    placeholder="Cari nomor tiket, judul, atau status..."
                                    className={cn(inputClass, 'h-11 pl-10')}
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel riwayat tiket">
                            <table className="w-full min-w-[560px] text-left text-sm">
                                <thead className="bg-[var(--tcd-muted,#f6f8fa)] text-xs font-semibold tracking-wide text-[var(--tcd-text-2,#4a5868)] uppercase">
                                    <tr>
                                        <th scope="col" className="py-3 pr-3 pl-6">
                                            Tiket
                                        </th>
                                        <th scope="col" className="px-3 py-3">
                                            Judul Laporan
                                        </th>
                                        <th scope="col" className="px-3 py-3 text-center">
                                            Status
                                        </th>
                                        <th scope="col" className="py-3 pr-6 pl-3 text-center">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--tcd-border,#e6ebf0)] text-[var(--tcd-text,#0f2233)]">
                                    {filteredTickets.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center text-[15px] text-[var(--tcd-text-2,#4a5868)]">
                                                {tickets.length === 0 ? (
                                                    <>
                                                        Belum ada riwayat tiket.{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => goToChat({ question: 'Saya mau menyampaikan pengaduan' })}
                                                            className="font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline"
                                                        >
                                                            Sampaikan pengaduan pertama Anda lewat Chat TARA.
                                                        </button>
                                                    </>
                                                ) : (
                                                    'Tidak ada tiket yang cocok dengan pencarian.'
                                                )}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredTickets.map((t, i) => (
                                            <tr
                                                key={t.nomor}
                                                data-tour={i === 0 ? 'portal.baris-pertama' : undefined}
                                                className="transition-colors hover:bg-[var(--tcd-muted,#f8fafb)]"
                                            >
                                                <td className="py-4 pr-3 pl-6 whitespace-nowrap">
                                                    <Link
                                                        href={`/lacak/${t.nomor}`}
                                                        className="font-mono font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline"
                                                    >
                                                        #{t.nomor}
                                                    </Link>
                                                    <span className="block text-xs text-[var(--tcd-text-2,#4a5868)]">{formatDate(t.tanggal)}</span>
                                                    {t.kode_akses && (
                                                        <span className="block font-mono text-[11px] text-[var(--tcd-text-2,#4a5868)]">
                                                            Kode akses: {t.kode_akses}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="max-w-[280px] px-3 py-4">
                                                    <span className="block truncate font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                                                        {t.judul}
                                                    </span>
                                                    <span className="block truncate text-xs text-[var(--tcd-text-2,#4a5868)]">
                                                        {t.kategori ?? 'Umum'}
                                                        {t.kawasan ? ` • ${t.kawasan}` : ''} • {t.jenis}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-4 text-center whitespace-nowrap">
                                                    <span
                                                        className={cn(
                                                            'inline-block rounded-full px-3 py-1 text-xs font-bold',
                                                            STATUS_STYLE[t.status] ??
                                                                'bg-[var(--tcd-muted,#f1f4f7)] text-[var(--tcd-text-2,#4a5868)]',
                                                        )}
                                                    >
                                                        {t.status_label}
                                                    </span>
                                                </td>
                                                <td className="py-4 pr-6 pl-3">
                                                    <div
                                                        data-tour={i === 0 ? 'portal.aksi-tiket' : undefined}
                                                        className="flex items-center justify-center gap-1"
                                                    >
                                                        <Link
                                                            href={`/lacak/${t.nomor}`}
                                                            className={iconButton}
                                                            title="Lacak tiket"
                                                            aria-label={`Lacak tiket ${t.nomor}`}
                                                        >
                                                            <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
                                                        </Link>
                                                        {t.ada_lampiran && (
                                                            <a
                                                                href={`/portal-warga/tiket/${t.nomor}/lampiran`}
                                                                className={iconButton}
                                                                title="Unduh lampiran"
                                                                aria-label={`Unduh lampiran tiket ${t.nomor}`}
                                                            >
                                                                <Download className="h-[18px] w-[18px]" aria-hidden="true" />
                                                            </a>
                                                        )}
                                                        {t.status === 'baru' && <HapusTombol nomor={t.nomor} />}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div
                            data-tour="portal.jumlah"
                            className="flex flex-col gap-1 border-t border-[var(--tcd-border,#e6ebf0)] px-6 py-4 text-[13px] text-[var(--tcd-text-2,#4a5868)] sm:flex-row sm:items-center sm:justify-between"
                        >
                            <span role="status">
                                Menampilkan {filteredTickets.length} dari {tickets.length} tiket
                            </span>
                            <span>Halaman ini menampilkan seluruh riwayat Anda.</span>
                        </div>
                    </section>
                </div>

                <WbsLaporanAkunCard laporan={wbs} />
            </div>
        </TaraPage>
    );
}

function AkunForm({ profile }: { profile: Profile }) {
    const { data, setData, patch, processing, errors, reset } = useForm({
        email: profile.email_baru ?? profile.email ?? '',
        telp: profile.telp ?? '',
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    // Email yang diketik berbeda dari email aktif dan dari email baru yang sedang menunggu.
    const ketik = data.email.trim().toLowerCase();
    const emailAkanDiganti =
        Boolean(profile.email) && ketik !== '' && ketik !== (profile.email ?? '').toLowerCase() && ketik !== (profile.email_baru ?? '').toLowerCase();

    const submit = (e: FormEvent) => {
        e.preventDefault();
        patch('/portal-warga/profil', {
            preserveScroll: true,
            onSuccess: () => reset('current_password', 'password', 'password_confirmation'),
            onError: () => reset('current_password', 'password', 'password_confirmation'),
        });
    };

    return (
        <section aria-labelledby="pengaturan-akun" data-tour="portal.akun" className={cn(cardClass, 'w-full p-6 sm:p-7 lg:w-1/3')}>
            <h2 id="pengaturan-akun" className="font-heading flex items-center gap-2.5 text-lg font-bold text-[var(--tcd-heading,var(--t-deep))]">
                <UserRound className="h-5 w-5 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" /> Pengaturan Akun
            </h2>
            <form onSubmit={submit} className="mt-5 flex flex-col gap-5">
                <div data-tour="portal.nik" className="min-w-0">
                    <Field label="NIK" htmlFor="nik" hint="NIK tidak dapat diubah.">
                        {/* NIK hanya ditampilkan tersamar dan tidak dapat diubah (A-21). */}
                        <input
                            id="nik"
                            value={profile.nik_masked ?? '-'}
                            readOnly
                            disabled
                            aria-readonly
                            aria-describedby="nik-hint"
                            className={cn(inputClass, 'font-mono')}
                        />
                    </Field>
                </div>
                <div data-tour="portal.email" className="min-w-0">
                    <Field
                        label="Alamat Email"
                        htmlFor="email"
                        error={errors.email}
                        hint={
                            emailAkanDiganti
                                ? 'Email baru dipakai setelah Anda mengklik tautan verifikasi yang kami kirim ke alamat itu. Sampai saat itu, email lama tetap berlaku.'
                                : undefined
                        }
                    >
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            className={inputClass}
                            {...fieldA11y('email', errors.email, emailAkanDiganti)}
                        />
                    </Field>
                </div>
                {profile.email_baru && <EmailMenunggu emailBaru={profile.email_baru} emailLama={profile.email} />}
                <div data-tour="portal.telp" className="min-w-0">
                    <Field label="No. Telp / WhatsApp" htmlFor="telp" error={errors.telp}>
                        <input
                            id="telp"
                            type="tel"
                            autoComplete="tel"
                            value={data.telp}
                            onChange={(e) => setData('telp', e.target.value)}
                            className={inputClass}
                            {...fieldA11y('telp', errors.telp)}
                        />
                    </Field>
                </div>

                <div data-tour="portal.sandi" className="flex flex-col gap-5 border-t border-[var(--tcd-border,#e6ebf0)] pt-5">
                    <p className="text-sm font-semibold text-[var(--tcd-heading,var(--t-deep))]">Ganti kata sandi</p>
                    <Field label="Kata Sandi Saat Ini" htmlFor="current_password" error={errors.current_password}>
                        <input
                            id="current_password"
                            type="password"
                            autoComplete="current-password"
                            placeholder="Wajib diisi jika mengganti kata sandi"
                            value={data.current_password}
                            onChange={(e) => setData('current_password', e.target.value)}
                            className={inputClass}
                            {...fieldA11y('current_password', errors.current_password)}
                        />
                    </Field>
                    <Field label="Kata Sandi Baru" htmlFor="password" error={errors.password}>
                        <input
                            id="password"
                            type="password"
                            autoComplete="new-password"
                            placeholder="Kosongkan jika tidak diubah"
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            className={inputClass}
                            {...fieldA11y('password', errors.password, true)}
                        />
                        <SyaratSandi id="password-hint" value={data.password} konfirmasi={data.password_confirmation} tingkat="warga" />
                    </Field>
                    <Field label="Konfirmasi Kata Sandi" htmlFor="password_confirmation" error={errors.password_confirmation}>
                        <input
                            id="password_confirmation"
                            type="password"
                            autoComplete="new-password"
                            placeholder="Ulangi kata sandi baru"
                            value={data.password_confirmation}
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            className={inputClass}
                            {...fieldA11y('password_confirmation', errors.password_confirmation)}
                        />
                    </Field>
                </div>

                <div data-tour="portal.simpan">
                    <SubmitButton busy={processing} icon={Save}>
                        Simpan Perubahan
                    </SubmitButton>
                </div>
            </form>
        </section>
    );
}

/** Ganti email menunggu verifikasi: email lama tetap dipakai sampai tautan diklik. */
function EmailMenunggu({ emailBaru, emailLama }: { emailBaru: string; emailLama: string | null }) {
    const [busy, setBusy] = useState(false);
    const opts = { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) };

    return (
        <div
            role="status"
            data-tour="portal.email-menunggu"
            className="flex flex-col gap-3 rounded-2xl border border-[var(--tcd-info-border,#bcd6ee)] bg-[var(--tcd-info-soft,#e8f1fa)] p-4 text-sm text-[var(--tcd-text,#0f2233)]"
        >
            <p className="flex gap-2.5">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tcd-info,#0b5fa5)]" aria-hidden="true" />
                <span>
                    Email baru <b className="break-all">{emailBaru}</b> menunggu verifikasi. Klik tautan di email itu untuk memakainya.
                    {emailLama && (
                        <>
                            {' '}
                            Sampai saat itu akun tetap memakai <b className="break-all">{emailLama}</b>.
                        </>
                    )}
                </span>
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 pl-6">
                <button
                    type="button"
                    disabled={busy}
                    className="font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline disabled:opacity-60"
                    onClick={() => router.post('/verifikasi-email/kirim-ulang', {}, opts)}
                >
                    Kirim ulang tautan
                </button>
                {emailLama && (
                    <button
                        type="button"
                        disabled={busy}
                        className="font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline disabled:opacity-60"
                        onClick={() => router.patch('/portal-warga/profil', { email: emailLama }, opts)}
                    >
                        Batalkan penggantian
                    </button>
                )}
            </div>
        </div>
    );
}

/** Laporan lama dengan NIK yang sama: disambungkan hanya setelah warga mengonfirmasi. */
function SambungkanLaporan({ jumlah }: { jumlah: number }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);

    const sambungkan = () =>
        router.post('/portal-warga/tiket/sambungkan', {}, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });

    return (
        <section
            aria-labelledby="laporan-belum-tersambung"
            data-tour="portal.sambungkan"
            className={cn(cardClass, 'flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6')}
        >
            <div className="flex gap-3">
                <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tcd-link,var(--t-navy))]" aria-hidden="true" />
                <div>
                    <h2 id="laporan-belum-tersambung" className="font-semibold text-[var(--tcd-heading,var(--t-deep))]">
                        Ada {jumlah} laporan dengan NIK Anda yang belum tersambung
                    </h2>
                    <p className="mt-1 text-sm text-[var(--tcd-text-2,#4a5868)]">
                        Laporan ini dikirim sebelum Anda masuk ke akun. Sambungkan agar tampil di riwayat tiket Anda.
                    </p>
                </div>
            </div>
            {confirming ? (
                <div className="flex shrink-0 flex-wrap items-center gap-2" role="group" aria-label="Konfirmasi sambungkan laporan">
                    <span className="text-sm text-[var(--tcd-text,#0f2233)]">Sambungkan {jumlah} laporan ke akun ini?</span>
                    <button type="button" disabled={busy} className={cn(outlineButtonClass, 'h-10 px-4')} onClick={sambungkan}>
                        Ya, sambungkan
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        className="h-10 rounded-full px-4 text-sm font-semibold text-[var(--tcd-text-2,#4a5868)] hover:bg-[var(--tcd-muted,#f1f4f7)]"
                        onClick={() => setConfirming(false)}
                    >
                        Batal
                    </button>
                </div>
            ) : (
                <button type="button" className={cn(outlineButtonClass, 'h-10 shrink-0 px-5')} onClick={() => setConfirming(true)}>
                    <Link2 className="h-4 w-4" aria-hidden="true" /> Sambungkan laporan
                </button>
            )}
        </section>
    );
}

function HapusTombol({ nomor }: { nomor: string }) {
    const [confirming, setConfirming] = useState(false);

    if (!confirming) {
        return (
            <button
                type="button"
                title="Hapus tiket"
                aria-label={`Hapus tiket ${nomor}`}
                onClick={() => setConfirming(true)}
                className={cn(iconButton, 'text-[var(--tcd-danger,#b42318)]')}
            >
                <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
        );
    }

    return (
        <span className="flex items-center gap-2 text-xs" role="group" aria-label={`Konfirmasi hapus tiket ${nomor}`}>
            <button
                type="button"
                className="rounded-lg px-2 py-1.5 font-bold text-[var(--tcd-danger,#b42318)] hover:bg-[var(--tcd-danger-soft,#fdecea)]"
                onClick={() => router.delete(`/portal-warga/tiket/${nomor}`, { preserveScroll: true })}
            >
                Hapus
            </button>
            <button
                type="button"
                className="rounded-lg px-2 py-1.5 text-[var(--tcd-text-2,#4a5868)] hover:bg-[var(--tcd-muted,#f1f4f7)]"
                onClick={() => setConfirming(false)}
            >
                Batal
            </button>
        </span>
    );
}

function formatDate(value: string | null): string {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}
