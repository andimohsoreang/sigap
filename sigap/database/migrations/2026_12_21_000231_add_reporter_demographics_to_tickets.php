<?php

use App\Support\Nik;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Rekap Matriks per jenis kelamin dan usia pelapor. NIK disimpan terenkripsi
 * sehingga tidak bisa dihitung lewat SQL; yang disimpan hanya turunannya
 * (L/P dan usia saat melapor), bukan tanggal lahir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->char('reporter_gender', 1)->nullable()->after('reporter_nik_hash');
            $table->unsignedTinyInteger('reporter_age')->nullable()->after('reporter_gender');
        });

        DB::table('tickets')->whereNotNull('reporter_nik')->orderBy('id')
            ->select(['id', 'reporter_nik', 'created_at'])
            ->chunkById(500, function ($rows) {
                foreach ($rows as $row) {
                    try {
                        $nik = Crypt::decryptString($row->reporter_nik);
                    } catch (Throwable) {
                        continue;
                    }
                    $demo = Nik::demographics($nik, $row->created_at ? Carbon::parse($row->created_at) : null);
                    if ($demo !== null) {
                        DB::table('tickets')->where('id', $row->id)->update([
                            'reporter_gender' => $demo['jenis_kelamin'],
                            'reporter_age' => $demo['usia'],
                        ]);
                    }
                }
            });
    }

    public function down(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropColumn(['reporter_gender', 'reporter_age']);
        });
    }
};
