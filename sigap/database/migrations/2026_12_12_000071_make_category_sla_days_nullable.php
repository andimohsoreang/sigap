<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Batas penyelesaian per kategori kini opsional (kosong = ikut tingkat dampak).
 * Nilai 14 ke atas tidak pernah berpengaruh karena tenggat memakai nilai yang
 * lebih ketat dan batas dampak terlama 14 hari kerja, jadi dikosongkan.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->smallInteger('sla_days')->nullable()->default(null)->change();
        });

        DB::table('categories')->where('sla_days', '>=', 14)->update(['sla_days' => null]);
    }

    public function down(): void
    {
        DB::table('categories')->whereNull('sla_days')->update(['sla_days' => 14]);

        Schema::table('categories', function (Blueprint $table) {
            $table->smallInteger('sla_days')->default(14)->nullable(false)->change();
        });
    }
};
