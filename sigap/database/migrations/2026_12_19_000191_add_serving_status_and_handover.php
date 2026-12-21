<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Status petugas ("Sedang Melayani" / "Istirahat") dan catatan serah terima
 * saat percakapan diteruskan ke petugas lain.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_serving')->default(true);
            $table->timestamp('serving_changed_at')->nullable();
        });

        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->text('handover_note')->nullable();
            $table->foreignId('handover_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('handover_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('handover_by');
            $table->dropColumn(['handover_note', 'handover_at']);
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['is_serving', 'serving_changed_at']);
        });
    }
};
