<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Progres tur interaktif per pengguna (docs/tur-interaktif/SPEC-TUR.md §5).
 * Satu baris per pengguna per tur; tamu disimpan di peramban, bukan di sini.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tur_progres')) {
            return;
        }

        Schema::create('tur_progres', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kode', 40);
            $table->unsignedSmallInteger('versi')->default(1);
            // berjalan | selesai | dilewati (App\Models\TurProgres::STATUS).
            $table->string('status', 16);
            // Indeks langkah terakhir yang dilihat (mulai dari 0, urutan di berkas isi tur).
            $table->unsignedSmallInteger('langkah')->default(0);
            $table->timestamps();

            $table->unique(['user_id', 'kode']);
            $table->index(['kode', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tur_progres');
    }
};
