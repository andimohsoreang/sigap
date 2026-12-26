@php
    $meta = is_array($payload['meta'] ?? null) ? $payload['meta'] : [];
    $judul = match ($payload['event'] ?? null) {
        'disposisi' => 'Disposisi tiket baru',
        'disposisi_eskalasi' => 'Disposisi belum diterima',
        'disposisi_diterima' => 'Disposisi diterima unit',
        'disposisi_dikembalikan' => 'Disposisi dikembalikan',
        'disposisi_dialihkan', 'disposisi_ditarik' => 'Disposisi dialihkan',
        'tiket_dipindahkan' => 'Tiket dipindahkan ke Anda',
        'ews' => 'Peringatan tenggat SLA',
        'ews_segera' => 'Tenggat SLA mendekat',
        'tinjau_ulang' => 'Tiket perlu ditinjau ulang',
        'warga_membalas' => 'Warga membalas',
        'warga_belum_membalas' => 'Warga belum membalas',
        'chat_diteruskan' => 'Percakapan diteruskan ke petugas',
        'rujukan' => 'Rujukan perlu tindak lanjut',
        'tiket_baru' => 'Tiket baru masuk',
        default => $payload['title'] ?? 'Notifikasi Contact Center',
    };
@endphp
<x-mail::message>
# {{ \App\Support\MailText::md($judul) }}

@if (! empty($payload['daftar']) && is_array($payload['daftar']))
{{ \App\Support\MailText::md($payload['ringkasan'] ?? '') }}

<table class="rincian" width="100%" cellpadding="0" cellspacing="0" role="presentation">
@foreach ($payload['daftar'] as $row)
<tr>
<td class="nilai"><span class="kode">{{ $row['nomor'] }}</span><br><span style="font-weight: 400; color: #33454c;">{{ \Illuminate\Support\Str::limit($row['judul'], 70) }}</span></td>
<td align="right" style="white-space: nowrap; font-weight: 700; color: {{ ! empty($row['lewat']) ? '#b42318' : '#9a6b12' }};">{{ $row['ket'] }}</td>
</tr>
@endforeach
</table>
@if (! empty($payload['sisa']))
Dan {{ $payload['sisa'] }} tiket lainnya.
@endif
@else
{{ \App\Support\MailText::md($payload['body'] ?? '') }}
@endif

@if (count($meta))
<x-mail::rincian :items="$meta" :kode="['Nomor tiket']" />
@endif

@isset($payload['cta_url'])
<x-mail::button :url="rtrim(config('app.url'), '/') . $payload['cta_url']">
{{ $payload['cta_label'] ?? 'Buka di panel' }}
</x-mail::button>
@endisset

Notifikasi ini juga tampil di lonceng panel admin.
</x-mail::message>
