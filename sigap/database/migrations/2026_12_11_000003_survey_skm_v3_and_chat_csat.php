<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - Survei versi 3: 9 unsur SKM resmi (Permenpan RB 14/2017) + jenis kelamin
 *   responden (profil baku SKM). Survei versi 2 tetap tersimpan apa adanya.
 * - Kepuasan chat singkat (1–4) untuk percakapan yang selesai tanpa tiket;
 *   tidak dihitung dalam IKM.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('surveys', function (Blueprint $table) {
            $table->string('gender', 1)->nullable()->after('age_group');
        });
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->unsignedTinyInteger('csat')->nullable();
            $table->timestamp('csat_at')->nullable();
            $table->index('csat_at');
        });
    }

    public function down(): void
    {
        Schema::table('surveys', fn (Blueprint $table) => $table->dropColumn('gender'));
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropIndex(['csat_at']);
            $table->dropColumn(['csat', 'csat_at']);
        });
    }
};
