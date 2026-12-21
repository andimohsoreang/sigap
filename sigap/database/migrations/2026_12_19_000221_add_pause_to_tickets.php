<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Status Ditunda: tiket berhenti sementara karena menunggu pihak lain.
 * Selama ditunda tenggat SLA tidak berjalan; saat dilanjutkan tenggat
 * digeser sepanjang lama penundaan (paused_seconds mencatat totalnya).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->timestamp('paused_at')->nullable()->after('resolved_at');
            $table->string('pause_reason', 500)->nullable()->after('paused_at');
            $table->date('resume_eta')->nullable()->after('pause_reason');
            $table->unsignedInteger('paused_seconds')->default(0)->after('resume_eta');
            $table->timestamp('resume_reminded_at')->nullable()->after('paused_seconds');
            $table->index(['status', 'resume_eta']);
        });
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropIndex(['status', 'resume_eta']);
            $table->dropColumn(['paused_at', 'pause_reason', 'resume_eta', 'paused_seconds', 'resume_reminded_at']);
        });
    }
};
