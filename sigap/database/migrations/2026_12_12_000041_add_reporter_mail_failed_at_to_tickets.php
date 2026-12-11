<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Surel ke pelapor yang gagal terkirim (mis. SMTP belum diatur) dicatat di
 * tiket agar petugas tahu pelapor perlu dikabari lewat cara lain. Dikosongkan
 * lagi saat surel berikutnya berhasil terkirim.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->timestamp('reporter_mail_failed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tickets', fn (Blueprint $table) => $table->dropColumn('reporter_mail_failed_at'));
    }
};
