import { waLink } from '@/components/sigap/kanal-resmi';
import { MessageCircle } from 'lucide-react';

/**
 * Biodata dari formulir data pelapor (chat web dan WhatsApp). NIK selalu
 * tersamar dan ditandai "diisi warga".
 */

export interface ReporterData {
    nama: string | null;
    nik: string | null;
    nik_status: string;
    surel: string | null;
    telepon?: string | null;
    tanggal_lahir?: string | null;
    jenis_kelamin?: string | null;
    pendidikan?: string | null;
    pekerjaan?: string | null;
    wilayah: string;
    alamat: string | null;
    hubungan: string | null;
    kawasan: string | null;
    tahun_penempatan: number | null;
}

export interface ReporterRegistrationState {
    status: 'aktif' | 'kedaluwarsa' | 'dipakai';
    berlaku_sampai: string | null;
    diisi_at: string | null;
    oleh: string | null;
}

export interface ReporterSummary {
    pendaftaran: ReporterRegistrationState | null;
    data_pelapor: ReporterData | null;
}

export function ReporterDataList({ data }: { data: ReporterData }) {
    return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            <dt className="text-[var(--adm-text-2)]">Nama</dt>
            <dd className="text-[var(--adm-text)]">{data.nama}</dd>
            <dt className="text-[var(--adm-text-2)]">NIK</dt>
            <dd className="text-[var(--adm-text)]">
                <span className="font-mono">{data.nik}</span>
                <span className="block text-xs text-[var(--adm-text-3)]">{data.nik_status}</span>
            </dd>
            {(data.tanggal_lahir || data.jenis_kelamin) && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Data diri</dt>
                    <dd className="text-[var(--adm-text)]">
                        {[
                            data.jenis_kelamin,
                            data.tanggal_lahir
                                ? `lahir ${new Date(`${data.tanggal_lahir}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`
                                : null,
                        ]
                            .filter(Boolean)
                            .join(', ')}
                    </dd>
                </>
            )}
            {data.pendidikan && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Pendidikan</dt>
                    <dd className="text-[var(--adm-text)]">{data.pendidikan}</dd>
                </>
            )}
            {data.pekerjaan && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Pekerjaan</dt>
                    <dd className="text-[var(--adm-text)]">{data.pekerjaan}</dd>
                </>
            )}
            <dt className="text-[var(--adm-text-2)]">Wilayah</dt>
            <dd className="text-[var(--adm-text)]">{data.wilayah}</dd>
            {data.alamat && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Alamat</dt>
                    <dd className="text-[var(--adm-text)]">{data.alamat}</dd>
                </>
            )}
            {data.hubungan && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Hubungan</dt>
                    <dd className="text-[var(--adm-text)]">
                        {data.hubungan}
                        {data.kawasan ? `, ${data.kawasan}` : ''}
                        {data.tahun_penempatan ? ` (${data.tahun_penempatan})` : ''}
                    </dd>
                </>
            )}
            {data.telepon && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Nomor HP</dt>
                    <dd className="text-[var(--adm-text)]">
                        <span className="font-mono">{data.telepon}</span>
                        {/* Membuka chat WhatsApp langsung ke nomor pengadu dari perangkat petugas. */}
                        <a
                            href={waLink(data.telepon)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-2 inline-flex items-center gap-1 rounded-md bg-[#1f8f4e] px-2 py-0.5 align-middle text-xs font-semibold text-white hover:bg-[#187a42]"
                        >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> Chat WhatsApp
                        </a>
                    </dd>
                </>
            )}
            {data.surel && (
                <>
                    <dt className="text-[var(--adm-text-2)]">Surel</dt>
                    <dd className="text-[var(--adm-text)]">{data.surel}</dd>
                </>
            )}
        </dl>
    );
}
