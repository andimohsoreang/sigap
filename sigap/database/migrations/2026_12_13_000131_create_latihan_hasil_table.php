<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Hasil uji skenario latihan di halaman Tour (/admin/tour). Satu baris per
 * skenario, dipakai bersama oleh semua Super Admin. Isi skenario ada di
 * frontend (resources/js/tur/latihan); server hanya mencatat lulus atau gagal.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('latihan_hasil')) {
            return;
        }

        Schema::create('latihan_hasil', function (Blueprint $table) {
            $table->id();
            // Kode skenario, mis. UC-TIKET-01-B1 atau UC-TIKET-01-G2.
            $table->string('kode', 40)->unique();
            // lulus | gagal (App\Models\LatihanHasil::HASIL).
            $table->string('hasil', 8);
            $table->string('catatan', 500)->nullable();
            // Nama disalin supaya riwayat uji tetap terbaca bila akun penguji dihapus.
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('nama_penguji', 120);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('latihan_hasil');
    }
};
