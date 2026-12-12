<x-mail::message>
# Pembaruan laporan WBS

Ada pembaruan pada laporan WBS Anda. Buka halaman Pantau Laporan dengan nomor dan kode akses Anda.

Nomor laporan: {{ $nomor }}

<x-mail::button :url="$url">
Pantau Laporan
</x-mail::button>

Surel ini dikirim otomatis dan tidak memuat isi laporan. Jangan membalas surel ini.

{{ config('app.name') }} · Kementerian Transmigrasi Republik Indonesia
</x-mail::message>
