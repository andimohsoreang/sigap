import {
    ArrowRight,
    ArrowUpRight,
    AtSign,
    Briefcase,
    ClipboardPen,
    FileSearch,
    Globe,
    Landmark,
    Laptop,
    type LucideIcon,
    MessageCircle,
    Scale,
    ShieldAlert,
    ShoppingCart,
    UserRound,
} from 'lucide-react';

import { Link } from '@inertiajs/react';

import { activeLinks, external, type KanalPublik, type KanalTautan, SosmedList } from '@/components/sigap/kanal-resmi';
import { DIRECTORY_TITLE, type Kantor, KantorAccordion } from '@/components/sigap/kantor-direktori';
import TaraPage, { TaraAvatar, TaraEyebrow } from '@/components/sigap/tara-shell';
import { goToChat } from '@/lib/chat-transition';
import { useLang } from '@/lib/i18n';

/**
 * Logo resmi kanal nasional (desain Wonder). SP4N-LAPOR! memakai logo sebagai
 * judul; KPK menampilkan logo di samping nama kanal.
 */
type Logo = { src: string; width: number; height: number; replacesTitle?: boolean; stacked?: boolean };

const LOGO: Record<string, Logo> = {
    lapor: { src: '/images/brand/logo-lapor.png', width: 109, height: 36, replacesTitle: true },
    kpk: { src: '/images/brand/logo-kpk.png', width: 38, height: 48 },
    // Logo resmi dari situs masing-masing (diambil 11-12-2026).
    jdih: { src: '/images/brand/logo-jdih.png', width: 96, height: 44, replacesTitle: true },
    ppid: { src: '/images/brand/logo-ppid.png', width: 99, height: 44, replacesTitle: true },
    // Halaman LPSE Kementerian Transmigrasi memakai logo UKPBJ; nama layanan tetap ditulis di bawahnya.
    lpse: { src: '/images/brand/logo-ukpbj.png', width: 113, height: 33, stacked: true },
};

type Layanan = { key: string; icon: LucideIcon; cta: string; item: KanalTautan & { url: string } };

/** Layanan publik & informasi resmi Kementerian Transmigrasi (diperiksa 11-12-2026). */
const LAYANAN_INFORMASI: Layanan[] = [
    {
        key: 'jdih',
        icon: Scale,
        cta: 'Buka JDIH',
        item: {
            aktif: true,
            label: 'JDIH',
            url: 'https://jdih.transmigrasi.go.id/',
            deskripsi: 'Jaringan Dokumentasi dan Informasi Hukum: naskah resmi peraturan transmigrasi.',
        },
    },
    {
        key: 'ppid',
        icon: FileSearch,
        cta: 'Buka PPID',
        item: {
            aktif: true,
            label: 'PPID',
            url: 'https://ppid.transmigrasi.go.id/',
            deskripsi: 'Permohonan informasi publik, salinan dokumen resmi, dan pengajuan keberatan.',
        },
    },
];

const LAYANAN_PENGADAAN: Layanan = {
    key: 'lpse',
    icon: Laptop,
    cta: 'Buka LPSE',
    item: {
        aktif: true,
        label: 'LPSE Kementerian Transmigrasi',
        url: 'https://www.transmigrasi.go.id/publikasi/informasi-publik/lpse-kementerian-transmigrasi/',
        deskripsi: 'Layanan Pengadaan Secara Elektronik: verifikasi penyedia, registrasi akun pelaku pengadaan, dan helpdesk.',
    },
};

interface Props {
    kanal: KanalPublik;
    kantor: Kantor[];
}

/** https://sp4n.lapor.go.id/instansi/... → sp4n.lapor.go.id; path internal → Formulir Contact Center */
const domain = (url: string) => (url.startsWith('/') ? 'Formulir Contact Center' : url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]);

export default function Katalog({ kanal, kantor }: Props) {
    const { t } = useLang();

    const links = activeLinks(kanal);
    const nasional = links.filter((l) => l.key !== 'internal');
    const internal = links.find((l) => l.key === 'internal');
    const balai = kantor.filter((k) => k.kode !== 'pusat').length;

    return (
        <TaraPage
            title={t('Katalog Pelayanan')}
            description={t('Kanal pengaduan resmi serta alamat dan kontak Kantor Pusat Kementerian Transmigrasi dan balai transmigrasi di daerah.')}
            active="katalog"
            breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Katalog Pelayanan', href: '/katalog' }, { label: 'Kantor & Balai' }]}
            compact
            eyebrow={t('Kantor Pusat & Balai Kementerian Transmigrasi')}
            heading={DIRECTORY_TITLE}
            subtitle={t(
                'Kami siap melayani Anda secara langsung. Silakan datang atau hubungi kantor pusat maupun balai terdekat, dan petugas kami akan membantu menjawab pertanyaan serta menerima pengaduan Anda.',
            )}
            heroAside={
                <dl className="flex gap-3">
                    <Stat value={kantor.length - balai} label={t('Kantor pusat')} />
                    <Stat value={balai} label={t('Balai daerah')} />
                </dl>
            }
        >
            <div className="mx-auto flex max-w-[1312px] flex-col gap-16 px-4 py-14 sm:px-6 lg:px-16 lg:py-16">
                <section aria-labelledby="kantor-balai" className="flex flex-col gap-8 lg:gap-14">
                    <div>
                        <TaraEyebrow>{t('Kantor Pusat & Balai Ketransmigrasian')}</TaraEyebrow>
                        <h2
                            id="kantor-balai"
                            className="font-heading mt-2 text-[22px] leading-[1.33] font-bold text-[var(--tcd-heading,var(--t-deep))] sm:text-2xl"
                        >
                            {t('Datang langsung ke kantor terdekat')}
                        </h2>
                    </div>
                    <KantorAccordion
                        offices={kantor}
                        aside={
                            <div
                                data-tour="katalog.tanya"
                                className="hidden flex-col items-start gap-3 rounded-[20px] border border-[var(--tcd-border-warm,#ece6dc)] bg-[var(--tcd-surface,#fff)] p-5 lg:flex"
                            >
                                <TaraAvatar className="h-12 w-12" />
                                <p className="font-heading text-[17px] leading-[1.41] font-bold text-[var(--tcd-heading,var(--t-deep))]">
                                    {t('Tidak perlu datang langsung?')}
                                </p>
                                <p className="text-sm leading-relaxed text-[var(--tcd-text-2,#4a5868)]">
                                    {t('Sebagian besar urusan bisa selesai lewat chat. TARA akan meneruskan ke balai yang tepat.')}
                                </p>
                                <button
                                    type="button"
                                    onClick={(e) => goToChat({ source: e.currentTarget })}
                                    className="transi-lift mt-1 flex h-11 items-center gap-2 rounded-full bg-[var(--t-gold)] px-5 font-semibold text-[var(--t-deep)] hover:bg-[#d0a552]"
                                >
                                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> {t('Tanya TARA')}
                                </button>
                            </div>
                        }
                    />
                </section>

                <section aria-labelledby="kanal-resmi" className="flex flex-col gap-5">
                    <TaraEyebrow>
                        <span id="kanal-resmi">{t('Kanal resmi')}</span>
                    </TaraEyebrow>

                    <article
                        data-tour="katalog.formulir"
                        className="flex flex-col gap-4 rounded-[18px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7"
                    >
                        <Heading
                            icon={ClipboardPen}
                            title={t('Pengaduan lewat Chat TARA')}
                            desc={t(
                                'Sampaikan pengaduan kepada Kementerian Transmigrasi lewat Chat TARA. Petugas layanan memeriksa laporan Anda dan nomor tiket terbit di percakapan yang sama.',
                            )}
                        />
                        <button
                            type="button"
                            onClick={() => goToChat({ question: 'Saya mau menyampaikan pengaduan' })}
                            className="transi-lift flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--tcd-primary,var(--t-navy))] px-6 font-semibold text-white hover:bg-[var(--tcd-primary-hover,#00508a)]"
                        >
                            {t('Mulai Chat TARA')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </article>

                    <article
                        data-tour="katalog.wbs"
                        className="flex flex-col gap-4 rounded-[18px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7"
                    >
                        <Heading
                            icon={ShieldAlert}
                            title={t('Lapor Pelanggaran (WBS)')}
                            desc={t(
                                'Laporkan dugaan korupsi, pungutan liar, atau penyalahgunaan wewenang oleh pegawai. Laporan hanya ditangani Inspektorat dan dapat dikirim tanpa identitas.',
                            )}
                        />
                        <Link
                            href="/wbs"
                            className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--tcd-link,var(--t-navy))] px-6 font-semibold text-[var(--tcd-link,var(--t-navy))] transition-colors hover:bg-[var(--tcd-muted,#f2f5f8)]"
                        >
                            {t('Buat Laporan WBS')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </article>

                    {kanal.sosmed.aktif && (
                        <article
                            data-tour="katalog.sosmed"
                            className="flex flex-col gap-5 rounded-[18px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-6 sm:p-7"
                        >
                            <Heading icon={AtSign} title={kanal.sosmed.label} desc={t('Akun resmi dan kontak langsung Kementerian Transmigrasi.')} />
                            <SosmedList
                                sosmed={kanal.sosmed}
                                className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 sm:[&>li:last-child]:col-span-2"
                            />
                        </article>
                    )}

                    {(nasional.length > 0 || internal) && (
                        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                            {nasional.length > 0 && (
                                <article
                                    data-tour="katalog.nasional"
                                    className="flex flex-col gap-5 rounded-[18px] bg-[var(--tcd-muted,#f1f5f9)] p-5 sm:p-6"
                                >
                                    <Heading
                                        icon={Globe}
                                        title={t('Kanal Nasional')}
                                        desc={t('Dikelola instansi nasional dan terhubung ke Kementerian Transmigrasi.')}
                                        solid
                                    />
                                    <div className="grid flex-1 gap-4 sm:grid-cols-2">
                                        {nasional.map(({ key, icon, item }) => (
                                            <LinkCard
                                                key={key}
                                                icon={icon}
                                                item={item}
                                                cta={key === 'kpk' ? 'Buka KWS KPK' : t('Buka {nama}', { nama: item.label })}
                                                logo={LOGO[key]}
                                            />
                                        ))}
                                    </div>
                                </article>
                            )}
                            {internal && (
                                <article
                                    data-tour="katalog.pegawai"
                                    className="flex flex-col gap-5 rounded-[18px] bg-[var(--tcd-cream,#f7f3ee)] p-5 sm:p-6"
                                >
                                    <Heading
                                        icon={Briefcase}
                                        emblem="/images/brand/logo-kementrans.png"
                                        title={t('Kanal Aduan Pegawai Kementerian Transmigrasi')}
                                        desc={t('Hanya untuk pegawai kementerian.')}
                                        tone="bronze"
                                    />
                                    <LinkCard icon={UserRound} item={internal.item} cta="Ajukan aduan" tone="bronze" />
                                </article>
                            )}
                        </div>
                    )}

                    <div data-tour="katalog.informasi" className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                        <article className="flex flex-col gap-5 rounded-[18px] bg-[var(--tcd-muted,#f1f5f9)] p-5 sm:p-6">
                            <Heading
                                icon={Landmark}
                                title={t('Layanan Publik dan Informasi')}
                                desc={t('Peraturan dan informasi publik resmi Kementerian Transmigrasi.')}
                                solid
                            />
                            <div className="grid flex-1 gap-4 sm:grid-cols-2">
                                {LAYANAN_INFORMASI.map(({ key, icon, cta, item }) => (
                                    <LinkCard key={key} icon={icon} item={item} cta={cta} logo={LOGO[key]} />
                                ))}
                            </div>
                        </article>
                        <article className="flex flex-col gap-5 rounded-[18px] bg-[var(--tcd-muted,#f1f5f9)] p-5 sm:p-6">
                            <Heading
                                icon={ShoppingCart}
                                title={t('Pengadaan')}
                                desc={t('Pengadaan barang dan jasa Kementerian Transmigrasi.')}
                                solid
                            />
                            <LinkCard icon={LAYANAN_PENGADAAN.icon} item={LAYANAN_PENGADAAN.item} cta={LAYANAN_PENGADAAN.cta} logo={LOGO.lpse} />
                        </article>
                    </div>
                </section>
            </div>
        </TaraPage>
    );
}

function Stat({ value, label }: { value: number; label: string }) {
    const { t } = useLang();

    return (
        <div className="flex w-[120px] flex-col-reverse gap-0.5 rounded-2xl border border-[var(--tcd-border-warm,#e3dccf)] bg-[var(--tcd-surface,#fff)] px-[18px] py-3.5">
            <dt className="text-[13.5px] leading-normal text-[var(--tcd-text-2,#5b6b7a)]">{t(label)}</dt>
            <dd className="font-heading text-[30px] leading-tight font-bold text-[var(--tcd-heading,var(--t-deep))]">{value}</dd>
        </div>
    );
}

function Heading({
    icon: Icon,
    emblem,
    title,
    desc,
    solid = false,
    tone = 'navy',
}: {
    icon: LucideIcon;
    /** Gambar lambang menggantikan ikon (mis. lambang Kementerian). */
    emblem?: string;
    title: string;
    desc: string;
    solid?: boolean;
    tone?: 'navy' | 'bronze';
}) {
    const { t } = useLang();

    return (
        <div className={'flex gap-3 ' + (solid || emblem ? 'items-center' : 'items-start gap-4')}>
            {emblem ? (
                <img src={emblem} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-full" />
            ) : (
                <span
                    className={
                        'flex shrink-0 items-center justify-center ' +
                        (solid
                            ? 'h-9 w-9 rounded-full bg-[var(--tcd-primary,var(--t-navy))] text-white'
                            : 'h-11 w-11 rounded-[10px] bg-[var(--tcd-muted,#eef3f8)] text-[var(--tcd-link,var(--t-navy))]')
                    }
                >
                    <Icon className={solid ? 'h-[18px] w-[18px]' : 'h-5 w-5'} aria-hidden="true" />
                </span>
            )}
            <div>
                <h3 className="font-heading text-lg leading-[1.33] font-bold text-[var(--tcd-heading,var(--t-deep))]">{t(title)}</h3>
                <p
                    className={
                        (solid || emblem ? 'text-[13.5px] ' : 'mt-0.5 text-sm ') +
                        (tone === 'bronze' ? 'text-[var(--tcd-warm,#4b3f30)]' : 'text-[var(--tcd-text-2,#5b6b7a)]')
                    }
                >
                    {t(desc)}
                </p>
            </div>
        </div>
    );
}

function LinkCard({
    icon: Icon,
    item,
    cta,
    logo,
    tone = 'navy',
}: {
    icon: LucideIcon;
    item: KanalTautan & { url: string };
    cta: string;
    logo?: Logo;
    tone?: 'navy' | 'bronze';
}) {
    const { t } = useLang();

    const Arrow = item.url.startsWith('http') ? ArrowUpRight : ArrowRight;

    return (
        <div className="flex flex-1 flex-col gap-3 rounded-[14px] border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-5">
            <div className={logo?.stacked ? 'flex flex-col items-start gap-2.5' : 'flex min-h-12 items-center gap-3'}>
                {logo ? (
                    <img src={logo.src} alt={logo.replacesTitle ? item.label : ''} width={logo.width} height={logo.height} className="shrink-0" />
                ) : (
                    <span
                        className={
                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[var(--tcd-link,var(--t-navy))] ' +
                            (tone === 'bronze' ? 'bg-[var(--tcd-cream,#f7f3ee)]' : 'bg-[var(--tcd-muted,#eef3f8)]')
                        }
                    >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                )}
                <h4
                    className={
                        'font-heading text-lg leading-[1.33] font-bold text-[var(--tcd-heading,var(--t-deep))]' +
                        (logo?.replacesTitle ? ' sr-only' : '')
                    }
                >
                    {t(item.label)}
                </h4>
            </div>
            {item.deskripsi && <p className="text-sm leading-[1.625] text-[var(--tcd-text-2,#5b6b7a)]">{t(item.deskripsi)}</p>}
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--tcd-border,#e6ebf0)] pt-3.5">
                <a
                    href={item.url}
                    {...external(item.url)}
                    className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--tcd-heading,var(--t-deep))] hover:text-[var(--tcd-link,var(--t-navy))] hover:underline"
                >
                    {t(cta)} <Arrow className="h-4 w-4" aria-hidden="true" />
                </a>
                <span className="truncate text-[13px] text-[var(--tcd-text-2,#5b6b7a)]">{t(domain(item.url))}</span>
            </div>
        </div>
    );
}
