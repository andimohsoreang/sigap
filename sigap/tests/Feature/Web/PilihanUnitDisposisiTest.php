<?php

namespace Tests\Feature\Web;

use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Pilihan unit disposisi: unit pelaksana saja, unit induk tanpa akun tidak ditawarkan. */
class PilihanUnitDisposisiTest extends TestCase
{
    use RefreshDatabase;

    public function test_parent_units_without_accounts_are_not_offered(): void
    {
        Unit::query()->delete();
        $ditjen = Unit::create(['code' => 'DITJEN-UJI', 'name' => 'Ditjen Uji', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $dit = Unit::create(['code' => 'DIT-UJI', 'name' => 'Direktorat Uji', 'level' => Unit::LEVEL_ESELON_2, 'cakupan_tiket' => 'unit', 'parent_id' => $ditjen->id]);
        $pusat = Unit::create(['code' => 'PUSAT-UJI', 'name' => 'Pusat Uji', 'level' => Unit::LEVEL_ESELON_1, 'cakupan_tiket' => 'unit']);
        $balai = Unit::create(['code' => 'BALAI-UJI', 'name' => 'Balai Uji', 'level' => Unit::LEVEL_BALAI, 'cakupan_tiket' => 'unit', 'parent_id' => $pusat->id]);
        // Pusat punya akun sendiri: tetap bisa dipilih walau punya unit di bawahnya.
        User::factory()->admin()->create(['unit_id' => $pusat->id]);

        $options = collect(Unit::dispositionOptions());

        $this->assertSame([$dit->id, $pusat->id, $balai->id], $options->pluck('id')->all());
        $this->assertSame('Ditjen Uji', $options->firstWhere('id', $dit->id)['grup']);
        $this->assertNull($options->firstWhere('id', $pusat->id)['grup']);
    }
}
