<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Data diri warga dari formulir data pelapor: tanggal lahir, jenis kelamin,
 * pendidikan terakhir, dan pekerjaan. Dipakai untuk mengisi ulang formulir
 * berikutnya dan rekap profil pelapor.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->date('birth_date')->nullable()->after('phone');
            $table->char('gender', 1)->nullable()->after('birth_date');
            $table->string('education', 20)->nullable()->after('gender');
            $table->string('occupation', 80)->nullable()->after('education');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['birth_date', 'gender', 'education', 'occupation']);
        });
    }
};
