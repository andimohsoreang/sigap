<?php

namespace Tests\Unit;

use App\Support\Nik;
use Illuminate\Support\Carbon;
use PHPUnit\Framework\TestCase;

class NikDemographicsTest extends TestCase
{
    public function test_reads_gender_and_age_from_nik(): void
    {
        $at = Carbon::create(2026, 12, 21);

        // Laki-laki, lahir 23-04-1991.
        $this->assertSame(['jenis_kelamin' => 'L', 'usia' => 35], Nik::demographics('7501012304910003', $at));
        // Perempuan: tanggal + 40 (63 = 23), lahir 23-04-2001.
        $this->assertSame(['jenis_kelamin' => 'P', 'usia' => 25], Nik::demographics('7501016304010003', $at));
        // Belum ulang tahun tahun ini: lahir 30-12-1990 → 35.
        $this->assertSame(35, Nik::demographics('7501013012900001', $at)['usia']);
    }

    public function test_invalid_nik_gives_null(): void
    {
        $this->assertNull(Nik::demographics(null));
        $this->assertNull(Nik::demographics('12345'));
        $this->assertNull(Nik::demographics('7501019913900001')); // bulan 13
        $this->assertNull(Nik::demographics('7501013202900001')); // 32 Feb
    }
}
