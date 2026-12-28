<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Laporan WBS dari formulir web wajib dikirim dari akun warga. Tautan akun
 * hanya dipakai agar pelapor bisa memantau laporannya dari Portal Saya; ia
 * tidak ditampilkan ke penelaah.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wbs_reports', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->after('kode_hash')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('wbs_reports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
    }
};
