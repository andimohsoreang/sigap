<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Eskalasi disposisi yang belum diterima unit (rapat 16 Desember 2026). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ticket_dispositions', function (Blueprint $table) {
            // 0 = belum, 1 = unit & pendisposisi diingatkan, 2 = diteruskan ke Super Admin.
            $table->unsignedTinyInteger('escalation_level')->default(0);
            $table->timestamp('escalated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ticket_dispositions', function (Blueprint $table) {
            $table->dropColumn(['escalation_level', 'escalated_at']);
        });
    }
};
