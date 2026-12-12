import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout from '@/layouts/admin-layout';
import { PROVINCE_OPTIONS } from '@/lib/provinces';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { Link, useForm, usePage } from '@inertiajs/react';
import {
    AtSign,
    Building2,
    Camera,
    Check,
    Circle,
    Copy,
    Info,
    Landmark,
    LoaderCircle,
    Mail,
    Megaphone,
    MessageCircle,
    Music2,
    Paperclip,
    Phone,
    ShieldAlert,
    ThumbsUp,
    Upload,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

/** Nilai `jenis_laporan` (StoreInputManualRequest::JENIS_LABELS). */
type Jenis = 'pengaduan' | 'lapor' | 'internal' | 'wbs';

interface Props {
    options: {
        categories: { id: number; name: string }[];
    };
    /** Pilihan jenis laporan; `boleh` false = admin tidak punya akses untuk jenis itu. */
    jenis_opsi?: { value: string; label: string; boleh: boolean }[];
    /** Pilihan formulir internal pegawai; null bila admin tidak boleh mencatatnya. */
    internal?: { units: string[]; categories: string[] } | null;
    /** Laporan WBS tidak dicatat di sini: tombol ke formulirnya atau tautan publik. */
    wbs?: { boleh_catat: boolean; url_publik: string };
    /** Target SLA per dampak (Pedoman Layanan). */
    impacts?: { value: string; label: string; respons_jam: number; selesai_hari: number }[];
    /** Tiket dari percakapan contact center: isian awal dari ringkasan AI. */
    prefill?: {
        percakapan_id: number;
        referensi: string | null;
        nama: string;
        telepon: string;
        judul: string;
        uraian: string;
        provinsi?: string | null;
        lokasi?: string | null;
    } | null;
}

/** Nilai mengikuti StoreInputManualRequest. */
const SUMBER: { group: string; items: { value: string; label: string; icon: LucideIcon }[] }[] = [
    {
        group: 'Langsung',
        items: [
            { value: 'tatap_muka', label: 'Tatap muka', icon: Users },
            { value: 'call_center', label: 'Telepon', icon: Phone },
            { value: 'surat', label: 'Surat / pos', icon: Mail },
            { value: 'live_chat', label: 'Live chat', icon: MessageCircle },
        ],
    },
    {
        group: 'Media sosial',
        items: [
            { value: 'instagram', label: 'Instagram', icon: Camera },
            { value: 'x', label: 'X / Twitter', icon: AtSign },
            { value: 'facebook', label: 'Facebook', icon: ThumbsUp },
            { value: 'tiktok', label: 'TikTok', icon: Music2 },
        ],
    },
];
const MEDSOS = ['instagram', 'x', 'facebook', 'tiktok'];

/** Cadangan bila server belum mengirim pilihan jenis. */
const DEFAULT_JENIS = [{ value: 'pengaduan', label: 'Pengaduan masyarakat', boleh: true }];

const JENIS_INFO: Record<Jenis, { icon: LucideIcon; desc: string; alasan?: string }> = {
    pengaduan: { icon: Megaphone, desc: 'Aduan warga lewat telepon, surat, tatap muka, atau media sosial.' },
    lapor: { icon: Landmark, desc: 'Aduan yang diteruskan, dicatat bersama nomor trackingnya.' },
    internal: {
        icon: Building2,
        desc: 'Gangguan sarana dan TIK kantor yang dilaporkan pegawai.',
        alasan: 'Butuh akses Kelola pada Tiket Internal.',
    },
    wbs: { icon: ShieldAlert, desc: 'Dugaan pelanggaran. Dicatat dan ditangani Inspektorat.' },
};

/** Isian yang dikirim per jenis; isian jenis lain tidak ikut terkirim. */
const KIRIM: Record<Exclude<Jenis, 'wbs'>, string[]> = {
    pengaduan: [
        'sumber_laporan',
        'percakapan_id',
        'nik',
        'nama',
        'telepon',
        'email',
        'tautan',
        'judul',
        'uraian',
        'provinsi',
        'lokasi',
        'category_id',
        'impact',
        'attachment',
    ],
    lapor: ['external_ref', 'nik', 'nama', 'telepon', 'email', 'judul', 'uraian', 'provinsi', 'lokasi', 'category_id', 'impact', 'attachment'],
    internal: ['nip', 'nama', 'unit', 'kontak', 'email', 'kategori', 'urgensi', 'lokasi', 'deskripsi', 'attachment'],
};

const IMPACT_TONE: Record<string, string> = {
    kritis: 'var(--adm-danger)',
    tinggi: 'var(--adm-warning)',
    sedang: 'var(--adm-info)',
    rendah: 'var(--adm-text-3)',
};

/** Cadangan bila server belum mengirim target (sama dengan TicketImpact). */
const DEFAULT_IMPACTS = [
    { value: 'kritis', label: 'Kritis', respons_jam: 24, selesai_hari: 3 },
    { value: 'tinggi', label: 'Tinggi', respons_jam: 72, selesai_hari: 7 },
    { value: 'sedang', label: 'Sedang', respons_jam: 120, selesai_hari: 14 },
    { value: 'rendah', label: 'Rendah', respons_jam: 120, selesai_hari: 14 },
];

const respons = (jam: number) => (jam % 24 === 0 && jam / 24 <= 3 ? `${jam / 24}×24 jam` : jam % 24 === 0 ? `${jam / 24} hari` : `${jam} jam`);

export default function InputManual({
    options,
    impacts = DEFAULT_IMPACTS,
    prefill = null,
    jenis_opsi: jenisOpsi = DEFAULT_JENIS,
    internal = null,
    wbs = { boleh_catat: false, url_publik: '/wbs' },
}: Props) {
    const { auth } = usePage<SharedData>().props;
    const { data, setData, post, transform, processing, errors, progress, clearErrors } = useForm({
        // Dari percakapan live chat pun jenisnya tetap pengaduan masyarakat.
        jenis_laporan: 'pengaduan' as Jenis,
        // Aduan dari SP4N-LAPOR: nomor tracking (sumber dipasang server).
        external_ref: '',
        sumber_laporan: prefill ? 'live_chat' : '',
        nik: '',
        nama: prefill?.nama ?? '',
        telepon: prefill?.telepon ?? '',
        email: '',
        tautan: '',
        judul: prefill?.judul ?? '',
        uraian: prefill?.uraian ?? '',
        percakapan_id: prefill ? String(prefill.percakapan_id) : '',
        // Wilayah dari pengaduan: provinsi asal + lokasi bebas (terisi dari chat bila ada).
        provinsi: prefill?.provinsi ?? '',
        lokasi: prefill?.lokasi ?? '',
        category_id: '',
        impact: '',
        attachment: null as File | null,
        // Jenis "Internal pegawai": isian formulir internal (StorePengaduanInternalRequest).
        nip: '',
        unit: '',
        kontak: '',
        kategori: '',
        urgensi: '',
        deskripsi: '',
    });

    const jenis = data.jenis_laporan;
    const isLapor = jenis === 'lapor';
    const isInternal = jenis === 'internal' && internal !== null;
    const isWbs = jenis === 'wbs';
    const medsos = jenis === 'pengaduan' && MEDSOS.includes(data.sumber_laporan);
    // Urgensi internal dikirim sebagai label ("Tinggi"); dampaknya sama, huruf kecil.
    const impact = impacts.find((i) => i.value === (isInternal ? data.urgensi.toLowerCase() : data.impact));
    const filled = (v: string) => v.trim() !== '';
    const checklist: { label: string; done: boolean }[] = isInternal
        ? [
              { label: 'NIP / ID pegawai', done: filled(data.nip) },
              { label: 'Nama pegawai', done: filled(data.nama) },
              { label: 'Unit / bagian', done: Boolean(data.unit) },
              { label: 'No. telp / ekstensi', done: filled(data.kontak) },
              { label: 'Kategori gangguan', done: Boolean(data.kategori) },
              { label: 'Tingkat urgensi', done: Boolean(data.urgensi) },
              { label: 'Lokasi / ruangan', done: filled(data.lokasi) },
              { label: 'Deskripsi masalah', done: data.deskripsi.trim().length >= 10 },
          ]
        : [
              isLapor
                  ? { label: 'Nomor tracking LAPOR', done: filled(data.external_ref) }
                  : { label: 'Sumber laporan', done: Boolean(data.sumber_laporan) },
              { label: 'Nama pelapor', done: filled(data.nama) },
              { label: 'Judul keluhan', done: filled(data.judul) },
              { label: 'Uraian', done: filled(data.uraian) },
              { label: 'Provinsi asal', done: Boolean(data.provinsi) },
              { label: 'Kategori', done: Boolean(data.category_id) },
              { label: 'Tingkat dampak', done: Boolean(data.impact) },
          ];
    const missing = checklist.filter((c) => !c.done).length;

    const pilihJenis = (value: Jenis) => {
        if (value === jenis) return;
        clearErrors();
        setData('jenis_laporan', value);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        // Laporan WBS tidak pernah dikirim dari halaman ini.
        if (jenis === 'wbs' || missing > 0) return;
        const kirim = KIRIM[jenis];
        transform((form) => ({
            jenis_laporan: form.jenis_laporan,
            ...Object.fromEntries(Object.entries(form).filter(([key]) => kirim.includes(key))),
        }));
        post('/admin/input-manual', { forceFormData: true });
    };

    return (
        <AdminLayout title="Input Manual" subtitle="Catat pengaduan yang masuk lewat telepon, surat, tatap muka, atau media sosial menjadi tiket.">
            {prefill && (
                <p
                    data-tour="inputmanual.prefill"
                    className="mb-6 flex items-start gap-2 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-info-soft)] px-4 py-3 text-sm text-[var(--adm-text)]"
                >
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--adm-info)]" aria-hidden="true" />
                    {jenis === 'pengaduan' ? (
                        <span>
                            Tiket dari percakapan live chat{prefill.referensi ? ` (${prefill.referensi})` : ''}. Isian diambil dari ringkasan asisten;
                            periksa dan lengkapi sebelum diterbitkan. Nomor tiket dikirim otomatis ke percakapan warga.
                        </span>
                    ) : (
                        <span>
                            Jenis laporan ini tidak ditautkan ke percakapan live chat{prefill.referensi ? ` (${prefill.referensi})` : ''}. Nomor tiket
                            tidak dikirim ke percakapan dan percakapan tetap terbuka. Pilih Pengaduan masyarakat untuk menerbitkan tiket dari
                            percakapan.
                        </span>
                    )}
                </p>
            )}

            <form onSubmit={submit} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0 space-y-6">
                    <section data-tour="inputmanual.jenis" className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
                        <header className="border-b border-[var(--adm-border)] px-5 py-4">
                            <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">Jenis laporan</h2>
                            <p className="text-[13px] text-[var(--adm-text-2)]">Pilih jenisnya dulu. Isian di bawah menyesuaikan.</p>
                        </header>
                        <fieldset className="@container p-5">
                            <legend className="sr-only">Jenis laporan</legend>
                            <div className="grid grid-cols-1 gap-2 @md:grid-cols-2 @3xl:grid-cols-4">
                                {jenisOpsi.map((o) => {
                                    const info = JENIS_INFO[o.value as Jenis];
                                    if (!info) return null;
                                    const Icon = info.icon;
                                    const on = jenis === o.value;
                                    return (
                                        <button
                                            key={o.value}
                                            type="button"
                                            aria-pressed={on}
                                            disabled={!o.boleh}
                                            onClick={() => pilihJenis(o.value as Jenis)}
                                            data-tour={
                                                o.value === 'pengaduan'
                                                    ? 'inputmanual.jenis-pengaduan'
                                                    : o.value === 'lapor'
                                                      ? 'inputmanual.jenis-lapor'
                                                      : o.value === 'internal'
                                                        ? 'inputmanual.jenis-internal'
                                                        : o.value === 'wbs'
                                                          ? 'inputmanual.jenis-wbs'
                                                          : undefined
                                            }
                                            className={cn(
                                                'rounded-lg border p-3 text-left transition-colors',
                                                on
                                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                                    : 'border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]',
                                                !o.boleh && 'cursor-not-allowed bg-[var(--adm-surface-2)] hover:border-[var(--adm-border)]',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'flex items-center gap-2 text-sm font-semibold',
                                                    o.boleh ? 'text-[var(--adm-text)]' : 'text-[var(--adm-text-2)]',
                                                )}
                                            >
                                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                {o.label}
                                            </span>
                                            <span className="mt-1 block text-xs text-[var(--adm-text-2)]">
                                                {o.boleh ? info.desc : (info.alasan ?? 'Anda tidak punya akses untuk jenis ini.')}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                        <FieldError message={errors.jenis_laporan} className="px-5 pb-4" />
                    </section>

                    {isWbs && <WbsPanel wbs={wbs} />}

                    {isInternal && (
                        <>
                            <Step no={1} title="Data pegawai" hint="Siapa yang melapor dan bagaimana menghubunginya?" data-tour="inputmanual.pegawai">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field label="NIP / ID pegawai" required error={errors.nip}>
                                        <Input
                                            value={data.nip}
                                            onChange={(e) => setData('nip', e.target.value)}
                                            maxLength={30}
                                            autoComplete="off"
                                            className="font-mono"
                                        />
                                    </Field>
                                    <Field label="Nama lengkap" required error={errors.nama}>
                                        <Input
                                            value={data.nama}
                                            onChange={(e) => setData('nama', e.target.value)}
                                            maxLength={150}
                                            placeholder="Nama pegawai"
                                        />
                                    </Field>
                                    <Field label="Unit / bagian" required error={errors.unit} hint="Unit tempat pegawai bertugas.">
                                        <Select value={data.unit} onValueChange={(v) => setData('unit', v)}>
                                            <SelectTrigger aria-label="Unit / bagian">
                                                <SelectValue placeholder="Pilih unit / bagian" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {internal.units.map((u) => (
                                                    <SelectItem key={u} value={u}>
                                                        {u}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                    <Field label="No. telp / ekstensi" required error={errors.kontak}>
                                        <Input
                                            value={data.kontak}
                                            onChange={(e) => setData('kontak', e.target.value)}
                                            maxLength={30}
                                            inputMode="tel"
                                            placeholder="Mis. 0812xxxxxxxx atau ext. 1234"
                                        />
                                    </Field>
                                    <Field
                                        label="Email"
                                        error={errors.email}
                                        hint="Opsional. Pegawai menerima nomor tiket, kode akses lacak, dan kabar perkembangan lewat email."
                                        className="sm:col-span-2"
                                    >
                                        <Input
                                            type="email"
                                            value={data.email}
                                            onChange={(e) => setData('email', e.target.value)}
                                            inputMode="email"
                                            autoComplete="off"
                                            maxLength={150}
                                            placeholder="nama@contoh.com"
                                        />
                                    </Field>
                                </div>
                            </Step>

                            <Step
                                no={2}
                                title="Detail gangguan"
                                hint="Apa yang terganggu, di mana, dan sejak kapan?"
                                data-tour="inputmanual.gangguan"
                            >
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field label="Kategori gangguan" required error={errors.kategori}>
                                        <Select value={data.kategori} onValueChange={(v) => setData('kategori', v)}>
                                            <SelectTrigger aria-label="Kategori gangguan">
                                                <SelectValue placeholder="Pilih kategori" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {internal.categories.map((c) => (
                                                    <SelectItem key={c} value={c}>
                                                        {c}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                    <Field label="Lokasi / ruangan" required error={errors.lokasi}>
                                        <Input
                                            value={data.lokasi}
                                            onChange={(e) => setData('lokasi', e.target.value)}
                                            maxLength={150}
                                            placeholder="Mis. Gedung A, Lantai 2, Ruang TIK"
                                        />
                                    </Field>
                                    <Field
                                        label="Deskripsi masalah"
                                        required
                                        error={errors.deskripsi}
                                        hint="Minimal 10 karakter."
                                        className="sm:col-span-2"
                                    >
                                        <Textarea
                                            value={data.deskripsi}
                                            onChange={(e) => setData('deskripsi', e.target.value)}
                                            rows={5}
                                            placeholder="Jelaskan gangguan selengkap mungkin…"
                                        />
                                    </Field>
                                </div>

                                <ImpactPicker
                                    legend="Tingkat urgensi"
                                    impacts={impacts}
                                    value={data.urgensi.toLowerCase()}
                                    // Server menerima labelnya: Rendah, Sedang, Tinggi, Kritis.
                                    onChange={(v) => setData('urgensi', v.charAt(0).toUpperCase() + v.slice(1))}
                                    error={errors.urgensi}
                                />
                                <AttachmentField
                                    file={data.attachment}
                                    onPick={(file) => setData('attachment', file)}
                                    progress={progress?.percentage ?? null}
                                    error={errors.attachment}
                                />
                            </Step>
                        </>
                    )}

                    {!isWbs && !isInternal && (
                        <>
                            {isLapor ? (
                                <Step
                                    no={1}
                                    title="Nomor tracking LAPOR"
                                    hint="Salin nomor tracking dari aduan yang diteruskan."
                                    data-tour="inputmanual.tracking-lapor"
                                >
                                    <Field
                                        label="Nomor tracking LAPOR"
                                        required
                                        error={errors.external_ref}
                                        hint="Maksimal 60 karakter. Sumber laporan tercatat otomatis."
                                        className="max-w-md"
                                    >
                                        <Input
                                            value={data.external_ref}
                                            onChange={(e) => setData('external_ref', e.target.value)}
                                            maxLength={60}
                                            autoComplete="off"
                                            className="font-mono"
                                        />
                                    </Field>
                                </Step>
                            ) : (
                                <Step no={1} title="Sumber laporan" hint="Dari mana pengaduan ini diterima?" data-tour="inputmanual.sumber">
                                    <fieldset className="@container">
                                        <legend className="sr-only">Sumber laporan</legend>
                                        <div className="space-y-4">
                                            {SUMBER.map((g) => (
                                                <div key={g.group}>
                                                    <p className="mb-2 text-xs font-semibold tracking-[0.06em] text-[var(--adm-text-3)] uppercase">
                                                        {g.group}
                                                    </p>
                                                    <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
                                                        {g.items.map(({ value, label, icon: Icon }) => {
                                                            const on = data.sumber_laporan === value;
                                                            return (
                                                                <button
                                                                    key={value}
                                                                    type="button"
                                                                    aria-pressed={on}
                                                                    onClick={() => setData('sumber_laporan', value)}
                                                                    className={cn(
                                                                        'flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-[13.5px] font-medium transition-colors',
                                                                        on
                                                                            ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] text-[var(--acd-link,var(--adm-primary))]'
                                                                            : 'border-[var(--adm-border)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)] hover:text-[var(--adm-text)]',
                                                                    )}
                                                                >
                                                                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                                    <span className="truncate">{label}</span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </fieldset>
                                    <FieldError message={errors.sumber_laporan} />
                                </Step>
                            )}

                            <Step no={2} title="Pelapor" hint="Siapa yang melapor dan bagaimana menghubunginya?" data-tour="inputmanual.pelapor">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field label={medsos ? 'Nama / username akun' : 'Nama lengkap'} required error={errors.nama}>
                                        <Input
                                            value={data.nama}
                                            onChange={(e) => setData('nama', e.target.value)}
                                            placeholder={medsos ? '@username' : 'Nama pelapor'}
                                        />
                                    </Field>
                                    <Field
                                        label="NIK"
                                        error={errors.nik}
                                        hint={medsos ? 'Opsional untuk laporan media sosial.' : 'Opsional, 16 digit.'}
                                    >
                                        <Input
                                            value={data.nik}
                                            onChange={(e) => setData('nik', e.target.value.replace(/\D/g, ''))}
                                            maxLength={16}
                                            inputMode="numeric"
                                            placeholder="16 digit NIK"
                                        />
                                    </Field>
                                    <Field
                                        label="No. telepon / WhatsApp"
                                        error={errors.telepon}
                                        hint="Opsional. Untuk dihubungi petugas; tidak ada pesan otomatis."
                                        data-tour="inputmanual.telepon"
                                    >
                                        <Input
                                            value={data.telepon}
                                            onChange={(e) => setData('telepon', e.target.value)}
                                            inputMode="tel"
                                            placeholder="08…"
                                        />
                                    </Field>
                                    <Field
                                        label="Email"
                                        error={errors.email}
                                        hint="Opsional. Pelapor menerima nomor tiket, kode akses lacak, dan kabar perkembangan lewat email."
                                        data-tour="inputmanual.email"
                                    >
                                        <Input
                                            type="email"
                                            value={data.email}
                                            onChange={(e) => setData('email', e.target.value)}
                                            inputMode="email"
                                            autoComplete="off"
                                            maxLength={150}
                                            placeholder="nama@contoh.com"
                                        />
                                    </Field>
                                    {medsos && (
                                        <Field label="Tautan unggahan" error={errors.tautan} hint="Tautan ke unggahan atau komentar warga.">
                                            <Input
                                                type="url"
                                                value={data.tautan}
                                                onChange={(e) => setData('tautan', e.target.value)}
                                                placeholder="https://instagram.com/p/…"
                                            />
                                        </Field>
                                    )}
                                </div>
                            </Step>

                            <Step
                                no={3}
                                title="Laporan"
                                hint="Apa masalahnya, di mana, dan seberapa besar dampaknya?"
                                data-tour="inputmanual.laporan"
                            >
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field label="Judul keluhan" required error={errors.judul} className="sm:col-span-2">
                                        <Input
                                            value={data.judul}
                                            onChange={(e) => setData('judul', e.target.value)}
                                            placeholder="Mis. Jalan poros SP 3 rusak berat"
                                        />
                                    </Field>
                                    <Field label="Uraian / kronologi" required error={errors.uraian} className="sm:col-span-2">
                                        <Textarea
                                            value={data.uraian}
                                            onChange={(e) => setData('uraian', e.target.value)}
                                            rows={5}
                                            placeholder="Apa yang terjadi, sejak kapan, siapa yang terdampak…"
                                        />
                                    </Field>
                                    <Field label="Provinsi asal pengaduan" required error={errors.provinsi}>
                                        <Select value={data.provinsi} onValueChange={(v) => setData('provinsi', v)}>
                                            <SelectTrigger aria-label="Provinsi asal pengaduan">
                                                <SelectValue placeholder="Pilih provinsi" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {PROVINCE_OPTIONS.map((p) => (
                                                    <SelectItem key={p} value={p}>
                                                        {p}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                    <Field label="Kabupaten / kawasan / desa" error={errors.lokasi}>
                                        <Input
                                            value={data.lokasi}
                                            onChange={(e) => setData('lokasi', e.target.value)}
                                            maxLength={150}
                                            placeholder="Mis. Kab. Merauke, SP 1 Kurik"
                                        />
                                    </Field>
                                    <Field label="Kategori masalah" required error={errors.category_id} className="sm:col-span-2">
                                        <Select value={data.category_id} onValueChange={(v) => setData('category_id', v)}>
                                            <SelectTrigger aria-label="Kategori masalah">
                                                <SelectValue placeholder="Pilih kategori" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {options.categories.map((c) => (
                                                    <SelectItem key={c.id} value={String(c.id)}>
                                                        {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>

                                <ImpactPicker
                                    legend="Tingkat dampak"
                                    impacts={impacts}
                                    value={data.impact}
                                    onChange={(v) => setData('impact', v)}
                                    error={errors.impact}
                                />
                                <AttachmentField
                                    file={data.attachment}
                                    onPick={(file) => setData('attachment', file)}
                                    progress={progress?.percentage ?? null}
                                    error={errors.attachment}
                                />
                            </Step>
                        </>
                    )}
                </div>

                {/* Ringkasan & kirim: menempel di layar lebar. Laporan WBS tidak punya isian. */}
                {!isWbs && (
                    <aside
                        data-tour="inputmanual.kelengkapan"
                        className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-5 lg:sticky lg:top-[88px]"
                    >
                        <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">Kelengkapan</h2>
                        <ul className="mt-3 space-y-1.5 text-sm">
                            {checklist.map((c) => (
                                <li
                                    key={c.label}
                                    className={cn('flex items-center gap-2', c.done ? 'text-[var(--adm-text)]' : 'text-[var(--adm-text-2)]')}
                                >
                                    {c.done ? (
                                        <Check className="h-4 w-4 shrink-0 text-[var(--adm-success)]" aria-hidden="true" />
                                    ) : (
                                        <Circle className="h-4 w-4 shrink-0 text-[var(--adm-border-strong)]" aria-hidden="true" />
                                    )}
                                    {c.label}
                                    <span className="sr-only">{c.done ? '(sudah diisi)' : '(belum diisi)'}</span>
                                </li>
                            ))}
                        </ul>

                        <dl data-tour="inputmanual.target" className="mt-4 space-y-2 border-t border-[var(--adm-border)] pt-4 text-[13px]">
                            <div>
                                <dt className="text-xs text-[var(--adm-text-3)]">Diterima oleh</dt>
                                <dd className="font-medium text-[var(--adm-text)]">{auth?.user?.name ?? '—'}</dd>
                            </div>
                            {impact && (
                                <div>
                                    <dt className="text-xs text-[var(--adm-text-3)]">Target penyelesaian</dt>
                                    <dd className="font-medium text-[var(--adm-text)]">
                                        {impact.selesai_hari} hari kerja
                                        <span className="block text-xs font-normal text-[var(--adm-text-2)]">
                                            Bisa lebih ketat bila kategori punya SLA khusus.
                                        </span>
                                    </dd>
                                </div>
                            )}
                        </dl>

                        <Button
                            type="submit"
                            disabled={processing || missing > 0}
                            aria-describedby="kelengkapan-status"
                            className="mt-5 h-11 w-full"
                            data-tour="inputmanual.terbitkan"
                        >
                            {processing ? (
                                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Check className="h-4 w-4" aria-hidden="true" />
                            )}
                            Terbitkan tiket
                        </Button>
                        <p id="kelengkapan-status" className="mt-2 text-center text-xs text-[var(--adm-text-2)]" aria-live="polite">
                            {missing > 0 ? `${missing} isian wajib belum diisi` : 'Semua isian wajib lengkap'}
                        </p>
                    </aside>
                )}
            </form>
        </AdminLayout>
    );
}

function Step({ no, title, hint, children, ...rest }: { no: number; title: string; hint: string; children: ReactNode; 'data-tour'?: string }) {
    return (
        <section {...rest} className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)]">
            <header className="flex items-start gap-3 border-b border-[var(--adm-border)] px-5 py-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--adm-primary)] text-sm font-semibold text-white">
                    {no}
                </span>
                <div>
                    <h2 className="text-[15px] font-semibold text-[var(--adm-text)]">{title}</h2>
                    <p className="text-[13px] text-[var(--adm-text-2)]">{hint}</p>
                </div>
            </header>
            <div className="p-5">{children}</div>
        </section>
    );
}

function Field({
    label,
    required,
    error,
    hint,
    className,
    children,
    ...rest
}: {
    label: string;
    required?: boolean;
    error?: string;
    hint?: string;
    className?: string;
    children: ReactNode;
    'data-tour'?: string;
}) {
    return (
        // <label> pembungkus: label tertaut ke isian di dalamnya.
        <label {...rest} className={cn('block space-y-1.5', className)}>
            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">
                {label} {required && <span className="text-[var(--adm-danger)]">*</span>}
            </span>
            {children}
            {hint && !error && <span className="block text-xs text-[var(--adm-text-2)]">{hint}</span>}
            {error && <span className="block text-xs font-semibold text-[var(--adm-danger)]">{error}</span>}
        </label>
    );
}

function FieldError({ message, className }: { message?: string; className?: string }) {
    return message ? <p className={cn('mt-2 text-xs font-semibold text-[var(--adm-danger)]', className)}>{message}</p> : null;
}

/** Pilihan dampak (atau urgensi tiket internal) beserta target SLA-nya. */
function ImpactPicker({
    legend,
    impacts,
    value,
    onChange,
    error,
}: {
    legend: string;
    impacts: NonNullable<Props['impacts']>;
    value: string;
    onChange: (value: string) => void;
    error?: string;
}) {
    return (
        <fieldset data-tour="inputmanual.dampak" className="@container mt-5">
            <legend className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">
                {legend} <span className="text-[var(--adm-danger)]">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
                {impacts.map((i) => {
                    const on = value === i.value;
                    return (
                        <button
                            key={i.value}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(i.value)}
                            className={cn(
                                'rounded-lg border p-3 text-left transition-colors',
                                on
                                    ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)]'
                                    : 'border-[var(--adm-border)] hover:border-[var(--adm-border-strong)]',
                            )}
                        >
                            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: IMPACT_TONE[i.value] }} aria-hidden="true" />
                                {i.label}
                            </span>
                            <span className="mt-1 block text-xs text-[var(--adm-text-2)]">
                                Respons {respons(i.respons_jam)} · selesai {i.selesai_hari} hari kerja
                            </span>
                        </button>
                    );
                })}
            </div>
            <FieldError message={error} />
        </fieldset>
    );
}

function AttachmentField({
    file,
    onPick,
    progress,
    error,
}: {
    file: File | null;
    onPick: (file: File | null) => void;
    progress: number | null;
    error?: string;
}) {
    return (
        <div className="mt-5">
            <p className="mb-2 text-[13px] font-semibold text-[var(--adm-text)]">Lampiran bukti</p>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-[var(--adm-border-strong)] bg-[var(--adm-surface-2)] px-4 py-4 transition-colors focus-within:border-[var(--adm-primary)] hover:border-[var(--adm-primary)]">
                {file ? (
                    <Paperclip className="h-5 w-5 shrink-0 text-[var(--acd-link,var(--adm-primary))]" aria-hidden="true" />
                ) : (
                    <Upload className="h-5 w-5 shrink-0 text-[var(--adm-text-3)]" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-medium text-[var(--adm-text)]">{file ? file.name : 'Pilih berkas foto atau PDF'}</span>
                    <span className="block text-xs text-[var(--adm-text-2)]">Opsional · JPG, PNG, atau PDF · maks. 5 MB</span>
                </span>
                <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="sr-only"
                    aria-label="Lampiran bukti"
                    onChange={(e) => onPick(e.target.files?.[0] ?? null)}
                />
            </label>
            {progress !== null && <p className="mt-1 text-xs text-[var(--acd-link,var(--adm-primary))]">Mengunggah… {progress}%</p>}
            <FieldError message={error} />
        </div>
    );
}

/** Laporan WBS tidak menjadi tiket: arahkan ke formulirnya sendiri. */
function WbsPanel({ wbs }: { wbs: NonNullable<Props['wbs']> }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(wbs.url_publik);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2500);
        } catch {
            // Clipboard ditolak: tautan tetap bisa diseleksi dari kotaknya.
            setCopied(false);
        }
    };

    return (
        <section data-tour="inputmanual.wbs-panel" className="rounded-xl border border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[var(--adm-text)]">
                <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--adm-text-2)]" aria-hidden="true" />
                Laporan WBS
            </h2>
            {wbs.boleh_catat ? (
                <>
                    <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--adm-text-2)]">
                        Laporan WBS tidak menjadi tiket. Laporan dicatat di menu Laporan WBS agar kerahasiaan pelapor dan isinya terjaga.
                    </p>
                    <Button asChild className="mt-4 h-11">
                        <Link href="/admin/wbs/baru">Catat laporan WBS</Link>
                    </Button>
                </>
            ) : (
                <>
                    <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--adm-text-2)]">
                        Laporan WBS hanya dicatat dan ditangani Inspektorat. Arahkan pelapor ke formulir WBS.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <code className="min-w-0 flex-1 truncate rounded-lg border border-[var(--adm-border)] bg-[var(--adm-surface-2)] px-3 py-2.5 font-mono text-[13px] text-[var(--adm-text)]">
                            {wbs.url_publik}
                        </code>
                        <Button type="button" variant="outline" className="h-10" onClick={() => void copy()}>
                            {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                            <span aria-live="polite">{copied ? 'Tersalin' : 'Salin tautan'}</span>
                        </Button>
                    </div>
                </>
            )}
        </section>
    );
}
