@props(['items' => [], 'kode' => []])
@foreach ($items as $label => $value)
{{ $label }}: {{ $value }}
@endforeach
