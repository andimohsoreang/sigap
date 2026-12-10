<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cakupan tiket (PRD-UNIT-KERJA F3): "semua" = melihat semua tiket (mis.
 * petugas Contact Center yang memilah), "unit" = hanya tiket yang
 * didisposisikan ke unitnya beserta sub-unitnya.
 *
 * - units.cakupan_tiket: bawaan admin di unit itu; default "semua" agar tidak
 *   ada akses yang berubah saat deploy.
 * - users.cakupan_tiket: hanya dipakai bila hak akses admin "Atur khusus";
 *   NULL = ikuti unit.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('units', function (Blueprint $table) {
            $table->string('cakupan_tiket', 10)->default('semua')->after('fitur');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->string('cakupan_tiket', 10)->nullable()->after('fitur');
        });
    }

    public function down(): void
    {
        Schema::table('units', fn (Blueprint $table) => $table->dropColumn('cakupan_tiket'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('cakupan_tiket'));
    }
};
