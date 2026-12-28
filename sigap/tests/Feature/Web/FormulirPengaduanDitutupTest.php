<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\Region;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FormulirPengaduanDitutupTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_complaint_form_redirects_to_tara_chat_when_closed(): void
    {
        config(['contact_center.formulir_pengaduan' => false]);

        $this->get('/pengaduan/baru')->assertRedirect('/chat');
        $this->post('/pengaduan/baru', ['judul' => 'x'])->assertRedirect('/chat');
        $this->post('/pengaduan', ['judul' => 'x'])->assertRedirect('/chat');
        $this->postJson('/pengaduan/baru', [])->assertStatus(410)->assertJsonPath('code', 'formulir_ditutup');
    }

    public function test_signed_in_citizen_chat_takes_province_from_account(): void
    {
        $region = Region::query()->create(['code' => 'UJI-01', 'name' => 'Kawasan Uji', 'province' => 'Papua Selatan', 'is_active' => true]);
        $warga = User::factory()->create(['role' => UserRole::Warga, 'region_id' => $region->id]);

        $this->actingAs($warga)->postJson('/chat/pesan', ['body' => 'Halo, saya mau bertanya'])->assertSuccessful();

        $this->assertSame('Papua Selatan', ChatConversation::query()->where('user_id', $warga->id)->value('province'));
    }
}
