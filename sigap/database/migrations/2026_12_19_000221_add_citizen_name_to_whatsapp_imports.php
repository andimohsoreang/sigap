<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nama pengirim yang dicatat sebagai warga di setiap impor, agar impor
 * terakhir bisa dibetulkan ("Tukar warga dan petugas") bila salah pilih.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_imports', function (Blueprint $table) {
            $table->string('citizen_name', 80)->nullable()->after('file_name');
            $table->timestamp('swapped_at')->nullable()->after('last_at');
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_imports', function (Blueprint $table) {
            $table->dropColumn(['citizen_name', 'swapped_at']);
        });
    }
};
