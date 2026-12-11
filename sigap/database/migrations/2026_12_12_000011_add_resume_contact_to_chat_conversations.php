<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Percakapan yang dibuka lagi memulai sesi baru: kontak "minta dihubungi"
 * dan status konfirmasi data dikosongkan. Supaya nomor referensi lama tetap
 * bisa dipakai untuk "Lanjutkan chat dari HP lain", kontak untuk mencocokkan
 * disimpan terpisah (`resume_contact`, terenkripsi seperti `contact`).
 * `reopened_at` menandai awal sesi terakhir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->text('resume_contact')->nullable();
            $table->timestamp('reopened_at')->nullable();
        });

        // Nilai terenkripsi dengan kunci yang sama, jadi bisa disalin apa adanya.
        DB::table('chat_conversations')->whereNotNull('contact')->update(['resume_contact' => DB::raw('contact')]);
    }

    public function down(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropColumn(['resume_contact', 'reopened_at']);
        });
    }
};
