<x-mail::message>
{{-- Judul + salam --}}
@if (! empty($greeting))
# {{ $greeting }}

@endif
Yth. Bapak/Ibu,

{{-- Isi --}}
@foreach ($introLines as $line)
{{ $line }}

@endforeach

{{-- Tombol --}}
@isset($actionText)
<?php
    $color = match ($level) {
        'success', 'error' => $level,
        default => 'primary',
    };
?>
<x-mail::button :url="$actionUrl" :color="$color">
{{ $actionText }}
</x-mail::button>
@endisset

{{-- Penutup --}}
@foreach ($outroLines as $line)
{{ $line }}

@endforeach

@if (! empty($salutation))
{{ $salutation }}
@else
Hormat kami,<br>
**Contact Center Kementerian Transmigrasi**
@endif

{{-- Tautan cadangan --}}
@isset($actionText)
<x-slot:subcopy>
Bila tombol "{{ $actionText }}" tidak bisa diklik, salin tautan berikut ke peramban Anda: <span class="break-all">[{{ $displayableActionUrl }}]({{ $actionUrl }})</span>
</x-slot:subcopy>
@endisset
</x-mail::message>
