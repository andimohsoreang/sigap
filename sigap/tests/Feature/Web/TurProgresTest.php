<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\TurProgres;
use App\Models\User;
use Database\Seeders\MasterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Tur interaktif: simpan progres, shared prop `tur`, dan laporan pemakaian (SPEC-TUR §5). */
class TurProgresTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MasterSeeder::class);
    }

    /** @param  array<string, mixed>  $ubah */
    private function isi(array $ubah = []): array
    {
        return array_merge(['versi' => 1, 'status' => 'berjalan', 'langkah' => 2], $ubah);
    }

    public function test_user_can_save_and_update_progress(): void
    {
        $warga = User::factory()->warga()->create();

        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi())->assertOk()->assertJson(['ok' => true]);
        $this->assertDatabaseHas('tur_progres', ['user_id' => $warga->id, 'kode' => 'F-LACAK-01', 'status' => 'berjalan', 'versi' => 1, 'langkah' => 2]);

        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi(['versi' => 2, 'status' => 'selesai', 'langkah' => 5]))->assertOk();

        $this->assertSame(1, TurProgres::query()->where('user_id', $warga->id)->count());
        $this->assertDatabaseHas('tur_progres', ['user_id' => $warga->id, 'kode' => 'F-LACAK-01', 'status' => 'selesai', 'versi' => 2, 'langkah' => 5]);
    }

    public function test_progress_is_kept_per_user(): void
    {
        $a = User::factory()->warga()->create();
        $b = User::factory()->warga()->create();

        $this->actingAs($a)->postJson('/tur/S-WARGA', $this->isi(['status' => 'selesai']))->assertOk();
        $this->actingAs($b)->postJson('/tur/S-WARGA', $this->isi(['status' => 'dilewati', 'langkah' => 0]))->assertOk();

        $this->assertSame('selesai', TurProgres::query()->where('user_id', $a->id)->value('status'));
        $this->assertSame('dilewati', TurProgres::query()->where('user_id', $b->id)->value('status'));
    }

    public function test_guest_cannot_save_progress(): void
    {
        $this->postJson('/tur/F-LACAK-01', $this->isi())->assertUnauthorized();
        $this->post('/tur/F-LACAK-01', $this->isi())->assertRedirect('/masuk');
        $this->assertSame(0, TurProgres::query()->count());
    }

    public function test_invalid_kode_is_rejected(): void
    {
        $warga = User::factory()->warga()->create();

        foreach (['f-lacak-01', 'LACAK', 'F-', 'F-A', 'F-LACAK_01', 'FF-LACAK', 'F-'.str_repeat('A', 37)] as $kode) {
            $this->actingAs($warga)->postJson('/tur/'.$kode, $this->isi())->assertNotFound();
        }
        $this->assertSame(0, TurProgres::query()->count());
    }

    public function test_invalid_body_is_rejected(): void
    {
        $warga = User::factory()->warga()->create();

        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi(['status' => 'tamat']))->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi(['versi' => 0]))->assertUnprocessable()->assertJsonValidationErrors('versi');
        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi(['langkah' => -1]))->assertUnprocessable()->assertJsonValidationErrors('langkah');
        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', [])->assertUnprocessable()->assertJsonValidationErrors(['versi', 'status', 'langkah']);
        $this->assertSame(0, TurProgres::query()->count());
    }

    public function test_saving_is_throttled(): void
    {
        $warga = User::factory()->warga()->create();

        for ($i = 0; $i < 60; $i++) {
            $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi(['langkah' => $i % 5]))->assertOk();
        }
        $this->actingAs($warga)->postJson('/tur/F-LACAK-01', $this->isi())->assertTooManyRequests();
    }

    public function test_shared_prop_is_null_for_guests(): void
    {
        $this->get('/lacak')->assertInertia(fn (Assert $p) => $p->where('tur', null));
    }

    public function test_shared_prop_lists_own_progress_only(): void
    {
        $admin = User::factory()->admin(UserRole::SuperAdmin)->create();
        $lain = User::factory()->warga()->create();
        TurProgres::query()->create(['user_id' => $admin->id, 'kode' => 'S-ADMIN-SUPER', 'versi' => 3, 'status' => 'selesai', 'langkah' => 6]);
        TurProgres::query()->create(['user_id' => $lain->id, 'kode' => 'S-WARGA', 'versi' => 1, 'status' => 'berjalan', 'langkah' => 1]);

        $this->actingAs($admin)->get('/admin/matriks')->assertInertia(fn (Assert $p) => $p
            ->where('tur', ['S-ADMIN-SUPER' => ['status' => 'selesai', 'versi' => 3, 'langkah' => 6]]));
    }

    public function test_shared_prop_is_an_empty_object_without_progress(): void
    {
        $warga = User::factory()->warga()->create();

        $response = $this->actingAs($warga)->get('/lacak', ['X-Inertia' => 'true', 'X-Inertia-Version' => app(HandleInertiaRequests::class)->version(request()) ?? '']);

        $response->assertOk();
        $this->assertStringContainsString('"tur":{}', $response->getContent());
    }

    public function test_progress_is_deleted_with_the_user(): void
    {
        $warga = User::factory()->warga()->create();
        TurProgres::query()->create(['user_id' => $warga->id, 'kode' => 'S-WARGA', 'versi' => 1, 'status' => 'selesai', 'langkah' => 4]);

        $warga->delete();

        $this->assertSame(0, TurProgres::query()->count());
    }

    public function test_usage_report_is_for_super_admin_only(): void
    {
        $this->getJson('/admin/tur/laporan')->assertUnauthorized();
        $this->actingAs(User::factory()->warga()->create())->getJson('/admin/tur/laporan')->assertForbidden();
        $this->actingAs(User::factory()->admin(UserRole::AdminKawasan)->create())->getJson('/admin/tur/laporan')->assertForbidden();
        $this->actingAs(User::factory()->admin(UserRole::SuperAdmin)->create())->getJson('/admin/tur/laporan')->assertOk();
    }

    public function test_usage_report_counts_per_tour_without_user_identifiers(): void
    {
        $super = User::factory()->admin(UserRole::SuperAdmin)->create(['name' => 'Rahasia Nama Super']);
        $orang = User::factory()->count(5)->warga()->create();
        $baris = [
            [$orang[0], 'F-TIKET-01', 'selesai', 6],
            [$orang[1], 'F-TIKET-01', 'selesai', 6],
            [$orang[2], 'F-TIKET-01', 'dilewati', 0],
            [$orang[3], 'F-TIKET-01', 'berjalan', 3],
            [$orang[4], 'F-TIKET-01', 'berjalan', 3],
            [$super, 'F-TIKET-01', 'berjalan', 1],
            [$super, 'S-ADMIN-SUPER', 'selesai', 7],
        ];
        foreach ($baris as [$user, $kode, $status, $langkah]) {
            TurProgres::query()->create(['user_id' => $user->id, 'kode' => $kode, 'versi' => 1, 'status' => $status, 'langkah' => $langkah]);
        }

        $response = $this->actingAs($super)->getJson('/admin/tur/laporan')->assertOk();

        $response->assertExactJson(['tur' => [
            ['kode' => 'F-TIKET-01', 'selesai' => 2, 'dilewati' => 1, 'berjalan' => 3, 'berhenti_di' => ['langkah' => 3, 'jumlah' => 2]],
            ['kode' => 'S-ADMIN-SUPER', 'selesai' => 1, 'dilewati' => 0, 'berjalan' => 0, 'berhenti_di' => null],
        ]]);

        $isi = $response->getContent();
        $this->assertStringNotContainsString('user_id', $isi);
        $this->assertStringNotContainsString('Rahasia Nama Super', $isi);
        foreach ($orang as $o) {
            $this->assertStringNotContainsString($o->name, $isi);
            $this->assertStringNotContainsString($o->email, $isi);
        }
    }
}
