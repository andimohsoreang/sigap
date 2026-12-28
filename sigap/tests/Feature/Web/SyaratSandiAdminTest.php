<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Syarat sandi admin (min. 12, huruf besar, huruf kecil, angka) berlaku sama untuk
 * semua peran admin, termasuk dua akun di unit yang sama. Daftar sandi di sini
 * dipakai juga oleh tes komponen SyaratSandi agar centang di layar = validasi server.
 */
class SyaratSandiAdminTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, array{string, bool}> */
    public static function sandi(): array
    {
        return [
            'terlalu pendek' => ['Pendek12A', false],
            'tanpa huruf besar' => ['semuahurufkecil12', false],
            'tanpa huruf kecil' => ['SEMUAHURUFBESAR12', false],
            'tanpa angka' => ['TanpaAngkaSamaSekali', false],
            'tepat 12 karakter' => ['Rahasia12345', true],
            'memenuhi semua' => ['RahasiaKuat2026', true],
        ];
    }

    /** @return array<string, User> */
    private function akun(): array
    {
        $pusdatin = Unit::create(['code' => 'PUSDATIN', 'name' => 'Pusat Data dan Informasi', 'level' => Unit::LEVEL_ESELON_2]);
        $ditjen = Unit::create(['code' => 'DJ-PKT', 'name' => 'Ditjen Pengembangan Kawasan', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $unit = Unit::create(['code' => 'DJ-PKT-1', 'name' => 'Direktorat Penataan', 'level' => Unit::LEVEL_ESELON_2, 'parent_id' => $ditjen->id, 'cakupan_tiket' => 'unit']);

        return [
            'super admin' => User::factory()->admin(UserRole::SuperAdmin)->create(),
            'petugas layanan' => User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $pusdatin->id]),
            'unit A' => User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $unit->id, 'name' => 'Unit Penataan']),
            'unit B (unit sama)' => User::factory()->admin(UserRole::AdminKawasan)->create(['unit_id' => $unit->id, 'name' => 'Unit Penataan']),
        ];
    }

    /** @return array<string, array{string, string, bool}> */
    public static function peranDanSandi(): array
    {
        $out = [];
        foreach (['super admin', 'petugas layanan', 'unit A', 'unit B (unit sama)'] as $peran) {
            foreach (self::sandi() as $nama => [$sandi, $lolos]) {
                $out["$peran, $nama"] = [$peran, $sandi, $lolos];
            }
        }

        return $out;
    }

    #[DataProvider('peranDanSandi')]
    public function test_ganti_sandi_profil_sama_untuk_semua_peran(string $peran, string $sandi, bool $lolos): void
    {
        $akun = $this->akun();
        $user = $akun[$peran];

        $res = $this->actingAs($user)->put('/admin/profil', [
            'name' => $user->name,
            'current_password' => 'password',
            'password' => $sandi,
            'password_confirmation' => $sandi,
        ]);

        if ($lolos) {
            $res->assertSessionHasNoErrors();
            $this->assertTrue(Hash::check($sandi, $user->fresh()->password), "$peran: sandi baru harus tersimpan");
        } else {
            $res->assertSessionHasErrors('password');
            $this->assertTrue(Hash::check('password', $user->fresh()->password), "$peran: sandi lama harus tetap");
        }

        // Akun lain, termasuk akun kedua di unit yang sama, tidak ikut berubah.
        foreach ($akun as $lain => $u) {
            if ($lain !== $peran) {
                $this->assertTrue(Hash::check('password', $u->fresh()->password), "$lain tidak boleh ikut berubah");
            }
        }
    }

    #[DataProvider('sandi')]
    public function test_tambah_petugas_di_unit_yang_sama(string $sandi, bool $lolos): void
    {
        $akun = $this->akun();
        $unitId = $akun['unit A']->unit_id;

        foreach (['unit.penataan.satu', 'unit.penataan.dua'] as $nip) {
            $res = $this->actingAs($akun['super admin'])->post('/admin/petugas', [
                'name' => 'Petugas Penataan',
                'nip' => $nip,
                'role' => UserRole::AdminKawasan->value,
                'unit_id' => $unitId,
                'password' => $sandi,
            ]);

            $lolos ? $res->assertSessionHasNoErrors() : $res->assertSessionHasErrors('password');
            $this->assertSame($lolos, User::query()->where('username', $nip)->exists());
        }
    }

    public function test_konfirmasi_harus_sama(): void
    {
        $user = $this->akun()['unit A'];

        $this->actingAs($user)->put('/admin/profil', [
            'name' => $user->name,
            'current_password' => 'password',
            'password' => 'RahasiaKuat2026',
            'password_confirmation' => 'RahasiaKuat2027',
        ])->assertSessionHasErrors('password');
    }
}
