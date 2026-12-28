<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Alert krisis: percakapan yang menyebut bencana alam, kejahatan, atau
 * ancaman nyawa ditandai KRITIS, langsung diteruskan ke petugas, dan
 * ditaruh paling atas di Pesan Masuk sampai petugas menanganinya.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->string('crisis_type', 20)->nullable()->after('handoff_reason');
            $table->timestamp('crisis_flagged_at')->nullable()->after('crisis_type');
            $table->timestamp('crisis_acknowledged_at')->nullable()->after('crisis_flagged_at');
            $table->index(['crisis_flagged_at', 'closed_at']);
        });
    }

    public function down(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropIndex(['crisis_flagged_at', 'closed_at']);
            $table->dropColumn(['crisis_type', 'crisis_flagged_at', 'crisis_acknowledged_at']);
        });
    }
};
