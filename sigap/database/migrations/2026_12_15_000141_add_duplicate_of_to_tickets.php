<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Aduan duplikat: tiket yang menyampaikan hal yang sama dengan tiket lain
 * ditautkan ke tiket induknya, lalu ditutup agar tidak diproses dua kali.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->foreignId('duplicate_of_id')->nullable()->constrained('tickets')->nullOnDelete();
            $table->timestamp('duplicate_linked_at')->nullable();
            $table->foreignId('duplicate_linked_by')->nullable()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropConstrainedForeignId('duplicate_linked_by');
            $table->dropColumn('duplicate_linked_at');
            $table->dropConstrainedForeignId('duplicate_of_id');
        });
    }
};
