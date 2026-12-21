<x-mail::layout>
{{-- Header --}}
<x-slot:header>
<x-mail::header :url="config('app.url')">
{{ config('app.name') }}
</x-mail::header>
</x-slot:header>

{{-- Body --}}
{!! $slot !!}

{{-- Subcopy --}}
@isset($subcopy)
<x-slot:subcopy>
<table class="subcopy" width="100%" cellpadding="0" cellspacing="0" role="presentation">
<tr>
<td>
{{ Illuminate\Mail\Markdown::parse($subcopy) }}
</td>
</tr>
</table>
</x-slot:subcopy>
@endisset

{{-- Footer --}}
<x-slot:footer>
<x-mail::footer>
Surel ini dikirim otomatis oleh Contact Center. Mohon tidak membalas surel ini.<br>
Ada pertanyaan? Hubungi kami lewat [live chat Contact Center]({{ rtrim(config('app.url'), '/') }}/chat).

© {{ date('Y') }} Kementerian Transmigrasi Republik Indonesia
</x-mail::footer>
</x-slot:footer>
</x-mail::layout>
