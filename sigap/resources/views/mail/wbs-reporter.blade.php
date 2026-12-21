<x-mail::message>
# Ada pembaruan laporan WBS Anda

Yth. Pelapor,

Laporan Whistleblowing System (WBS) Anda mendapat pembaruan dari Inspektorat Jenderal. Demi kerahasiaan, isi laporan tidak dicantumkan di surel ini.

<x-mail::rincian :items="['Nomor laporan' => $nomor]" :kode="['Nomor laporan']" />

<x-mail::button :url="$url">
Pantau laporan
</x-mail::button>

Buka halaman Pantau Laporan dengan nomor laporan dan kode akses yang Anda simpan saat melapor.

Hormat kami,<br>
**Inspektorat Jenderal Kementerian Transmigrasi**
</x-mail::message>
