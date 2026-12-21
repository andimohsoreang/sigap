@props(['items' => [], 'kode' => []])
<table class="rincian" width="100%" cellpadding="0" cellspacing="0" role="presentation">
@foreach ($items as $label => $value)
<tr>
<td class="label">{{ $label }}</td>
<td class="nilai{{ in_array($label, $kode, true) ? ' kode' : '' }}">{{ $value }}</td>
</tr>
@endforeach
</table>
