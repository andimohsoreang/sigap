<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - review_note        : catatan peninjau saat artikel dikembalikan ke draf,
 *                        ditampilkan ke penulis sampai artikel diajukan lagi.
 * - review_reminded_at : pengingat "lewat tanggal tinjau ulang" terakhir,
 *                        agar penulis diingatkan sekali per tanggal tinjau.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('knowledge_articles', function (Blueprint $table) {
            $table->text('review_note')->nullable();
            $table->timestamp('review_reminded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('knowledge_articles', function (Blueprint $table) {
            $table->dropColumn(['review_note', 'review_reminded_at']);
        });
    }
};
