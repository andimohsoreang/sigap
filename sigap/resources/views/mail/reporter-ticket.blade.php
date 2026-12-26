@php
    $meta = is_array($payload['meta'] ?? null) ? $payload['meta'] : [];
@endphp
<x-mail::message>
# {{ \App\Support\MailText::md($payload['heading'] ?? 'Perkembangan pengaduan Anda') }}

Yth. Bapak/Ibu {{ \App\Support\MailText::md($payload['nama'] ?? 'Pelapor') }},

{{ \App\Support\MailText::md($payload['intro'] ?? '') }}

@if (! empty($payload['quote']))
<x-mail::panel>
{{ \App\Support\MailText::md($payload['quote']) }}
</x-mail::panel>
@endif

@if (count($meta))
<x-mail::rincian :items="$meta" :kode="['Nomor tiket', 'Kode akses']" />
@endif

@isset($payload['cta_url'])
<x-mail::button :url="rtrim(config('app.url'), '/') . $payload['cta_url']">
{{ $payload['cta_label'] ?? 'Lacak pengaduan' }}
</x-mail::button>
@endisset

@if (isset($meta['Kode akses']))
Simpan nomor tiket dan kode akses ini. Keduanya dipakai untuk melacak pengaduan tanpa perlu masuk akun.
@endif

Hormat kami,<br>
**Contact Center Kementerian Transmigrasi**
</x-mail::message>
