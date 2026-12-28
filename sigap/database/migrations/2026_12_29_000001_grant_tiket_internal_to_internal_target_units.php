<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Unit tujuan Formulir Pengaduan Internal menerima tiket internal langsung,
 * jadi hak akses bawaan unitnya perlu fitur Tiket Internal: Kelola. Unit yang
 * belum punya pengaturan hak akses (fitur kosong) tidak diubah.
 */
return new class extends Migration
{
    private const CODES = ['SETJEN-UMUM', 'PUS-DATIN', 'PPKT-SET', 'PEPMT-SET', 'ITJEN-SET'];

    public function up(): void
    {
        foreach (DB::table('units')->whereIn('code', self::CODES)->get(['id', 'fitur']) as $unit) {
            $fitur = json_decode((string) $unit->fitur, true);
            if (! is_array($fitur) || $fitur === []) {
                continue;
            }
            if (($fitur['tiket_internal'] ?? null) === 'kelola') {
                continue;
            }
            $fitur['tiket_internal'] = 'kelola';
            DB::table('units')->where('id', $unit->id)->update(['fitur' => json_encode($fitur)]);
        }
    }

    public function down(): void
    {
        // Hak akses bisa diubah lagi di Unit Kerja; tidak dicabut otomatis.
    }
};
