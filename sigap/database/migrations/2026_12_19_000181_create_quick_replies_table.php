<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Balasan cepat di Pesan Masuk: teks siap pakai yang dipakai bersama semua
 * petugas. Placeholder {nama} dan {salam} diisi saat dipakai.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quick_replies', function (Blueprint $table) {
            $table->id();
            $table->string('label', 40);
            $table->text('body');
            $table->unsignedInteger('sort_order')->default(0);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        $now = now();
        DB::table('quick_replies')->insert([
            ['label' => 'Salam pembuka', 'body' => 'Selamat {salam}, {nama}. Saya petugas layanan Contact Center Kementerian Transmigrasi, siap membantu.', 'sort_order' => 1, 'created_at' => $now, 'updated_at' => $now],
            ['label' => 'Mohon ditunggu', 'body' => 'Mohon ditunggu sebentar, kami periksa datanya terlebih dahulu.', 'sort_order' => 2, 'created_at' => $now, 'updated_at' => $now],
            ['label' => 'Minta data', 'body' => 'Agar dapat kami teruskan, mohon sebutkan nama lengkap, lokasi UPT/kawasan, dan nomor yang bisa dihubungi.', 'sort_order' => 3, 'created_at' => $now, 'updated_at' => $now],
            ['label' => 'Penutup', 'body' => 'Terima kasih sudah menghubungi kami. Bila ada pertanyaan lain, silakan chat kembali.', 'sort_order' => 4, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('quick_replies');
    }
};
