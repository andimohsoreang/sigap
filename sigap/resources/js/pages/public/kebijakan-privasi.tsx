import { Head } from '@inertiajs/react';
import StaticShell, { Section } from './static-shell';

export default function KebijakanPrivasi() {
    return (
        <StaticShell
            title="Kebijakan Privasi"
            subtitle="Bagaimana Contact Center mengumpulkan, menggunakan, dan melindungi data Anda"
            updated="Desember 2026"
        >
            <Head title="Kebijakan Privasi — Contact Center" />

            <Section title="1. Dasar Hukum">
                <p>
                    Kebijakan ini disusun berdasarkan Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi dan PermenPAN-RB Nomor 62
                    Tahun 2018 tentang Pedoman Sistem Pengaduan Pelayanan Publik Nasional.
                </p>
            </Section>

            <Section title="2. Data yang Kami Kumpulkan">
                <ul className="list-inside list-disc space-y-1 text-sm">
                    <li>Data identitas: nama, NIK, nomor telepon, dan alamat email;</li>
                    <li>Data laporan: isi aduan, lokasi kejadian, kategori, dan lampiran foto/dokumen;</li>
                    <li>
                        Data teknis: preferensi tampilan (mode gelap, ukuran font) yang disimpan secara lokal di peramban Anda dan tidak dikirim ke
                        server.
                    </li>
                </ul>
            </Section>

            <Section title="3. Tujuan Penggunaan Data">
                <p>
                    Data digunakan semata-mata untuk memverifikasi, menindaklanjuti, dan memberi notifikasi status atas laporan Anda, serta untuk
                    keperluan statistik layanan publik dalam bentuk teragregasi dan anonim.
                </p>
            </Section>

            <Section title="4. Klasifikasi Privasi Laporan">
                <p>Saat mengirim laporan, Anda memilih satu dari tiga pilihan privasi:</p>
                <ul className="list-inside list-disc space-y-1 text-sm">
                    <li>
                        <strong>Publik</strong>: di halaman Lacak Tiket nama Anda tampil tersamar (mis. B*** S***). Judul, uraian, status, dan
                        tanggapan petugas dapat dibaca siapa pun yang mengetahui nomor tiketnya.
                    </li>
                    <li>
                        <strong>Anonim</strong>: nama Anda tampil sebagai &quot;Anonim&quot;. Judul, uraian, status, dan tanggapan petugas tetap dapat
                        dibaca siapa pun yang mengetahui nomor tiketnya.
                    </li>
                    <li>
                        <strong>Rahasia</strong>: laporan hanya dapat dibuka di Lacak Tiket dengan nomor tiket dan kode akses. Kode akses tampil
                        setelah laporan terkirim dan dikirim ke email Anda bila diisi.
                    </li>
                </ul>
                <p>
                    Pada semua pilihan, NIK tidak pernah ditampilkan ke publik, dan lokasi rinci (kabupaten, kawasan, desa) tidak ditampilkan ke
                    publik; yang tampil hanya provinsi.
                </p>
                <p>
                    Di dalam Contact Center, laporan hanya dapat dibuka petugas yang diberi akses tiket untuk unit kerja terkait. Untuk laporan Anonim
                    dan Rahasia, nama, nomor telepon, dan email Anda tampil utuh hanya bagi petugas yang berwenang menangani tiket; petugas yang hanya
                    dapat melihat tiket menerimanya dalam bentuk tersamar. NIK selalu tampil tersamar bagi petugas.
                </p>
            </Section>

            <Section title="5. Berbagi Data dengan Pihak Ketiga">
                <p>
                    Data pribadi Anda tidak diperjualbelikan. Data hanya dibagikan kepada unit internal Kementerian Transmigrasi atau instansi
                    pemerintah lain yang berwenang menindaklanjuti laporan, sebatas yang diperlukan.
                </p>
            </Section>

            <Section title="6. Penyimpanan & Keamanan Data">
                <p>
                    Data disimpan pada sistem yang dilengkapi kontrol akses per fitur dan per unit kerja, dan disimpan selama diperlukan untuk
                    keperluan layanan dan kepatuhan arsip pemerintah.
                </p>
            </Section>

            <Section title="7. Hak Anda atas Data Pribadi">
                <p>
                    Sesuai UU PDP, Anda berhak mengakses, memperbarui, membatasi pemrosesan, atau mengajukan keberatan atas data pribadi Anda dengan
                    menghubungi kami melalui kanal resmi pada halaman Tentang Kami.
                </p>
            </Section>
        </StaticShell>
    );
}
