<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\LatihanHasil;
use App\Models\TurProgres;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Halaman Tour: khusus Super Admin, menyimpan hasil uji tiap skenario latihan. */
class TourTest extends TestCase
{
    use RefreshDatabase;

    private User $super;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
        $this->super = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Super Uji']);
    }

    public function test_only_super_admin_opens_the_tour_page(): void
    {
        $this->get('/admin/tour')->assertRedirect();
        $this->actingAs(User::factory()->warga()->create())->get('/admin/tour')->assertRedirect();
        $this->actingAs(User::factory()->admin(UserRole::AdminKawasan)->create())->get('/admin/tour')->assertForbidden();

        $this->actingAs($this->super)->get('/admin/tour')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('admin/tour')
            ->where('hasil', [])
            ->where('pemakaian', []));
    }

    public function test_page_carries_results_and_tour_usage(): void
    {
        $warga = User::factory()->warga()->create();
        TurProgres::query()->create(['user_id' => $warga->id, 'kode' => 'F-LACAK-01', 'versi' => 1, 'status' => 'selesai', 'langkah' => 4]);
        $this->actingAs($this->super)->put('/admin/tour/hasil/UC-LACAK-01-B1', ['hasil' => 'lulus'])->assertRedirect();

        $this->actingAs($this->super)->get('/admin/tour')->assertInertia(fn (Assert $p) => $p
            ->where('hasil.UC-LACAK-01-B1.hasil', 'lulus')
            ->where('hasil.UC-LACAK-01-B1.oleh', 'Super Uji')
            ->where('hasil.UC-LACAK-01-B1.catatan', null)
            ->has('pemakaian', 1)
            ->where('pemakaian.0.kode', 'F-LACAK-01')
            ->where('pemakaian.0.selesai', 1));
    }

    public function test_result_is_shared_updated_and_cleared(): void
    {
        $lain = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Super Kedua']);

        $this->actingAs($this->super)->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => 'gagal', 'catatan' => '  Pesan galat tidak tampil.  '])->assertRedirect();
        $this->assertDatabaseHas('latihan_hasil', ['kode' => 'UC-TIKET-02-G1', 'hasil' => 'gagal', 'catatan' => 'Pesan galat tidak tampil.', 'nama_penguji' => 'Super Uji']);

        // Satu tanda per skenario: penguji lain menimpa, bukan menambah baris.
        $this->actingAs($lain)->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => 'lulus'])->assertRedirect();
        $this->assertSame(1, LatihanHasil::query()->count());
        $this->assertDatabaseHas('latihan_hasil', ['kode' => 'UC-TIKET-02-G1', 'hasil' => 'lulus', 'catatan' => null, 'user_id' => $lain->id, 'nama_penguji' => 'Super Kedua']);

        $this->actingAs($lain)->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => null])->assertRedirect();
        $this->assertSame(0, LatihanHasil::query()->count());
    }

    public function test_result_rejects_other_roles_bad_codes_and_bad_values(): void
    {
        $this->actingAs(User::factory()->admin(UserRole::AdminKawasan)->create())->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => 'lulus'])->assertForbidden();

        foreach (['F-TIKET-01', 'UC-TIKET-02', 'UC-tiket-02-G1', 'UC-TIKET-02-X1', 'UC-TIKET-2-G1'] as $kode) {
            $this->actingAs($this->super)->put('/admin/tour/hasil/'.$kode, ['hasil' => 'lulus'])->assertNotFound();
        }

        $this->actingAs($this->super)->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => 'mungkin'])->assertSessionHasErrors('hasil');
        $this->actingAs($this->super)->put('/admin/tour/hasil/UC-TIKET-02-G1', ['hasil' => 'gagal', 'catatan' => str_repeat('a', 501)])
            ->assertSessionHasErrors(['catatan' => 'Catatan paling banyak 500 karakter.']);
        $this->assertSame(0, LatihanHasil::query()->count());
    }

    public function test_result_survives_deleting_the_tester(): void
    {
        $lain = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Super Kedua']);
        $this->actingAs($lain)->put('/admin/tour/hasil/UC-WBS-01-B1', ['hasil' => 'lulus'])->assertRedirect();

        $lain->delete();

        $this->assertDatabaseHas('latihan_hasil', ['kode' => 'UC-WBS-01-B1', 'user_id' => null, 'nama_penguji' => 'Super Kedua']);
    }
}
