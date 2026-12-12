<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nomor rujukan dari sistem asal untuk tiket yang dicatat lewat Input Manual,
 * saat ini nomor tracking aduan yang diteruskan dari SP4N-LAPOR.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->string('external_ref', 60)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tickets', fn (Blueprint $table) => $table->dropColumn('external_ref'));
    }
};
