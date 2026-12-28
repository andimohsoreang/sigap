<?php

return [
    /*
     * Formulir Pengaduan masyarakat (/pengaduan/baru). Bawaan ditutup:
     * pengaduan masyarakat disampaikan lewat Chat TARA.
     */
    'formulir_pengaduan' => (bool) env('FORMULIR_PENGADUAN_AKTIF', false),
];
