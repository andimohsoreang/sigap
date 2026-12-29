<?php

namespace Tests\Feature\Web;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HalamanSebelumnyaJsonTest extends TestCase
{
    use RefreshDatabase;

    public function test_polling_json_tidak_menjadi_halaman_sebelumnya(): void
    {
        $this->get('/wbs/pantau')->assertOk();
        $this->getJson('/chat/belum-dibaca')->assertOk();

        $this->assertSame(url('/wbs/pantau'), session()->previousUrl());
    }

    public function test_kode_salah_kembali_ke_halaman_pantau(): void
    {
        $this->get('/wbs/pantau')->assertOk();
        $this->withHeaders(['Accept' => 'application/json'])->get('/chat/belum-dibaca')->assertOk();

        $this->flushHeaders();
        $this->post('/wbs/pantau', ['nomor' => 'WBS-010101-ZZZZZZ', 'kode' => 'ZZZZ9999'])
            ->assertRedirect(url('/wbs/pantau'))
            ->assertSessionHasErrors('nomor');
    }

    public function test_halaman_biasa_tetap_tercatat(): void
    {
        $this->get('/wbs/pantau')->assertOk();
        $this->get('/lacak')->assertOk();

        $this->assertSame(url('/lacak'), session()->previousUrl());
    }
}
