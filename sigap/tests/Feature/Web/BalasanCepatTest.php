<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\QuickReply;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Balasan cepat Pesan Masuk: dipakai bersama, diatur oleh admin berakses Kelola. */
class BalasanCepatTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->admin = User::factory()->admin(UserRole::SuperAdmin)->create();
    }

    private function viewer(): User
    {
        $user = User::factory()->admin(UserRole::AdminKawasan)->create();
        $user->forceFill(['fitur' => ['pesan_masuk' => 'lihat']])->save();

        return $user->fresh();
    }

    public function test_balasan_bawaan_tampil_berurutan_di_pesan_masuk(): void
    {
        $this->actingAs($this->admin)->get('/admin/chat')
            ->assertInertia(fn (Assert $page) => $page
                ->has('balasan_cepat', 4)
                ->where('balasan_cepat.0.label', 'Salam pembuka')
                ->where('balasan_cepat.3.label', 'Penutup'));
    }

    public function test_tambah_ubah_urutkan_dan_hapus(): void
    {
        $this->actingAs($this->admin)
            ->post('/admin/chat/balasan-cepat', ['label' => 'Jam layanan', 'body' => 'Petugas melayani Senin–Jumat pukul 08.00–16.00 WIB.'])
            ->assertSessionHasNoErrors();
        $baru = QuickReply::query()->where('label', 'Jam layanan')->firstOrFail();
        $this->assertSame(5, $baru->sort_order);
        $this->assertSame($this->admin->id, $baru->updated_by);
        $this->assertDatabaseHas('activity_logs', ['action' => 'balasan_cepat.dibuat']);

        $this->actingAs($this->admin)
            ->put("/admin/chat/balasan-cepat/{$baru->id}", ['label' => 'Jam petugas', 'body' => 'Senin–Jumat, 08.00–16.00 WIB.'])
            ->assertSessionHasNoErrors();
        $this->assertSame('Jam petugas', $baru->fresh()->label);

        $urutan = QuickReply::ordered()->pluck('id')->all();
        $this->actingAs($this->admin)->post('/admin/chat/balasan-cepat/urutan', ['urutan' => array_reverse($urutan)])->assertRedirect();
        $this->assertSame($baru->id, QuickReply::ordered()->value('id'));

        $this->actingAs($this->admin)->delete("/admin/chat/balasan-cepat/{$baru->id}")->assertRedirect();
        $this->assertModelMissing($baru);
    }

    public function test_isian_wajib_dan_dibatasi(): void
    {
        $this->actingAs($this->admin)
            ->post('/admin/chat/balasan-cepat', ['label' => '', 'body' => str_repeat('a', 1001)])
            ->assertSessionHasErrors(['label', 'body']);

        QuickReply::query()->insert(array_map(fn ($i) => ['label' => "Isi {$i}", 'body' => 'x', 'sort_order' => 10 + $i], range(1, QuickReply::MAX - 4)));
        $this->actingAs($this->admin)
            ->post('/admin/chat/balasan-cepat', ['label' => 'Kelebihan', 'body' => 'x'])
            ->assertSessionHasErrors('label');
        $this->assertSame(QuickReply::MAX, QuickReply::query()->count());
    }

    public function test_akses_lihat_tidak_bisa_mengubah(): void
    {
        $viewer = $this->viewer();
        $id = QuickReply::query()->value('id');

        $this->actingAs($viewer)->post('/admin/chat/balasan-cepat', ['label' => 'A', 'body' => 'B'])->assertForbidden();
        $this->actingAs($viewer)->put("/admin/chat/balasan-cepat/{$id}", ['label' => 'A', 'body' => 'B'])->assertForbidden();
        $this->actingAs($viewer)->delete("/admin/chat/balasan-cepat/{$id}")->assertForbidden();
        $this->actingAs($viewer)->post('/admin/chat/balasan-cepat/urutan', ['urutan' => [$id]])->assertForbidden();
        $this->assertSame(4, QuickReply::query()->count());
    }
}
