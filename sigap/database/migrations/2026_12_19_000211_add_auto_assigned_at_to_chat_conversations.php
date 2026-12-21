<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Waktu percakapan dibagikan otomatis dan belum dibalas petugasnya. Dikosongkan
 * saat petugas membalas, mengambil, atau meneruskan. Bila lewat batas menit,
 * percakapan dipindahkan ke petugas lain (cc:ambil-kembali).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->timestamp('auto_assigned_at')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropIndex(['auto_assigned_at']);
            $table->dropColumn('auto_assigned_at');
        });
    }
};
