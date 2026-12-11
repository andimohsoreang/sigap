<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ganti email di Portal Warga: alamat baru disimpan di `pending_email` dan
 * baru menggantikan `email` setelah tautan verifikasi di alamat baru diklik.
 * Selama menunggu, email lama tetap aktif sehingga warga tidak terkunci.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('pending_email', 150)->nullable()->after('email');
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('pending_email'));
    }
};
