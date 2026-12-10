<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Hak akses fitur panel admin (checklist Lihat/Kelola).
 *
 * NULL berarti "ikuti": admin mengikuti unit kerjanya, unit mengikuti akses
 * bawaan peran. Karena semua baris lama bernilai NULL, migrasi ini tidak
 * mengubah akses siapa pun.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->json('fitur')->nullable();
        });
        Schema::table('units', function (Blueprint $table) {
            $table->json('fitur')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('fitur'));
        Schema::table('units', fn (Blueprint $table) => $table->dropColumn('fitur'));
    }
};
