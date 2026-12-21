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
                    <dd className="font-mono text-[var(--adm-text)]">{data.telepon}</dd>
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
