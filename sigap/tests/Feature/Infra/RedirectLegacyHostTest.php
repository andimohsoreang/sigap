<?php

namespace Tests\Feature\Infra;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RedirectLegacyHostTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.url' => 'https://app2.hstenv.cloud', 'app.legacy_hosts' => ['app2.andimohamad.my.id']]);
    }

    public function test_domain_lama_dialihkan_dengan_path_dan_query(): void
    {
        $this->get('https://app2.andimohamad.my.id/lacak?ticket=TKT-1')
            ->assertStatus(301)
            ->assertRedirect('https://app2.hstenv.cloud/lacak?ticket=TKT-1');
    }

    public function test_post_ke_domain_lama_memakai_308(): void
    {
        $this->post('https://app2.andimohamad.my.id/pengaduan/baru', [])
            ->assertStatus(308)
            ->assertRedirect('https://app2.hstenv.cloud/pengaduan/baru');
    }

    public function test_domain_baru_dan_host_lain_tidak_dialihkan(): void
    {
        $this->get('https://app2.hstenv.cloud/lacak')->assertOk();
        $this->get('http://127.0.0.1/up')->assertOk();
    }

    public function test_tanpa_legacy_hosts_tidak_ada_pengalihan(): void
    {
        config(['app.legacy_hosts' => []]);
        $this->get('https://app2.andimohamad.my.id/lacak')->assertOk();
    }
}
