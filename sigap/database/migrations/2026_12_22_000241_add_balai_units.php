<?php

use App\Models\Unit;
use Database\Seeders\UnitSeeder;
use Illuminate\Database\Migrations\Migration;

/**
 * Rapat 16 Desember 2026: balai masuk daftar unit disposisi. Empat Balai
 * (UPT) ditanam di bawah Pusbang SDM. Unit yang kodenya sudah ada tidak
 * disentuh, jadi aman bila Super Admin sudah menambahkannya manual.
 */
return new class extends Migration
{
    public function up(): void
    {
        $parent = Unit::query()->where('code', 'PUS-BANGSDM')->first();

        // Instalasi baru: unit belum ditanam, UnitSeeder yang menambahkan balai.
        if ($parent === null) {
            return;
        }

        foreach (UnitSeeder::balai() as $i => $balai) {
            $unit = Unit::query()->firstOrCreate(['code' => $balai['code']], [
                'name' => $balai['name'],
                'short_name' => $balai['short_name'],
                'level' => $balai['level'],
                'email' => $balai['email'],
                'cakupan_tiket' => $balai['cakupan_tiket'],
                'parent_id' => $parent->id,
                'sort' => $i + 1,
            ]);
            if ($unit->wasRecentlyCreated) {
                $unit->forceFill(['fitur' => $balai['fitur']])->save();
            }
        }
    }

    public function down(): void
    {
        $codes = array_column(UnitSeeder::balai(), 'code');

        // Balai yang sudah dipakai petugas atau tiket dibiarkan (hanya bisa dinonaktifkan).
        Unit::query()->whereIn('code', $codes)
            ->whereDoesntHave('users')
            ->get()
            ->each(fn (Unit $u) => rescue(fn () => $u->delete(), report: false));
    }
};
