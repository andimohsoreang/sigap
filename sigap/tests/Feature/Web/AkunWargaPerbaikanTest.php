<?php

namespace Tests\Feature\Web;

use App\Enums\UserRole;
use App\Models\AccountActivation;
use App\Models\Ticket;
use App\Models\User;
use App\Notifications\VerifikasiEmailBaru;
use App\Services\AuthService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Perbaikan akun warga 12-12-2026: ganti email tanpa terkunci, sambungkan
 * laporan lama ber-NIK sama, pesan akun nonaktif di /masuk, aktivasi selesai
 * lewat lupa sandi, penanda lampiran, pesan simpan profil, peran pegawai dihapus.
 */
class AkunWargaPerbaikanTest extends TestCase
{
    use RefreshDatabase;

    private function verifyUrl(User $user, string $email): string
    {
        return URL::temporarySignedRoute('verification.verify', now()->addMinutes(60), [
            'id' => $user->id,
            'hash' => sha1($email),
        ]);
    }

    // ---- #22 Ganti email: email lama tetap aktif sampai alamat baru diverifikasi ----

    public function test_new_email_replaces_old_only_after_link_in_new_address_is_clicked(): void
    {
        Notification::fake();
        $warga = User::factory()->warga()->create(['email' => 'lama@example.com']);

        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'Baru@Example.com'])
            ->assertSessionHas('success', 'Tautan verifikasi sudah dikirim ke baru@example.com. Email lama tetap dipakai sampai tautan itu diklik.');

        $warga->refresh();
        $this->assertSame('lama@example.com', $warga->email);
        $this->assertSame('baru@example.com', $warga->pending_email);
        $this->assertNotNull($warga->email_verified_at);

        // Surel dikirim ke alamat BARU, tautannya untuk alamat baru.
        Notification::assertSentTo($warga, VerifikasiEmailBaru::class, function (VerifikasiEmailBaru $n, array $channels, User $notifiable) {
            return $notifiable->routeNotificationFor('mail', $n) === 'baru@example.com';
        });

        $this->actingAs($warga)->get('/portal-warga')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('profile.email', 'lama@example.com')->where('profile.email_baru', 'baru@example.com'));

        // Tautan untuk email lama tidak menukar apa pun.
        $this->actingAs($warga)->get($this->verifyUrl($warga, 'lama@example.com'))->assertForbidden();

        $this->actingAs($warga)->get($this->verifyUrl($warga, 'baru@example.com'))
            ->assertRedirect('/portal-warga')
            ->assertSessionHas('success');

        $warga->refresh();
        $this->assertSame('baru@example.com', $warga->email);
        $this->assertNull($warga->pending_email);
        $this->assertNotNull($warga->email_verified_at);
    }

    public function test_pending_email_taken_by_someone_else_is_cancelled_on_verify(): void
    {
        Notification::fake();
        $warga = User::factory()->warga()->create(['email' => 'lama@example.com']);
        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'rebutan@example.com']);

        User::factory()->warga()->create(['email' => 'rebutan@example.com']);

        $this->actingAs($warga)->get($this->verifyUrl($warga->fresh(), 'rebutan@example.com'))
            ->assertRedirect('/portal-warga')
            ->assertSessionHas('error');

        $warga->refresh();
        $this->assertSame('lama@example.com', $warga->email);
        $this->assertNull($warga->pending_email);
    }

    public function test_pending_email_can_be_cancelled_and_resent(): void
    {
        Notification::fake();
        $warga = User::factory()->warga()->create(['email' => 'lama@example.com', 'phone' => '081200000001']);
        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'baru@example.com']);

        // Simpan ulang dengan email baru yang sama + ganti telepon: tidak membatalkan, tidak kirim ulang.
        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'baru@example.com', 'telp' => '081200000002'])
            ->assertSessionHas('success', 'Nomor telepon berhasil diperbarui.');
        $this->assertSame('baru@example.com', $warga->fresh()->pending_email);
        Notification::assertSentToTimes($warga, VerifikasiEmailBaru::class, 1);

        $this->actingAs($warga)->post('/verifikasi-email/kirim-ulang')->assertSessionHas('success');
        Notification::assertSentToTimes($warga, VerifikasiEmailBaru::class, 2);

        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'lama@example.com'])
            ->assertSessionHas('success', 'Penggantian email dibatalkan. Akun tetap memakai email lama.');
        $this->assertNull($warga->fresh()->pending_email);
        $this->assertSame('lama@example.com', $warga->fresh()->email);
    }

    // ---- #33 Pesan simpan profil sesuai perubahan ----

    public function test_profile_message_matches_what_changed(): void
    {
        $warga = User::factory()->warga()->create(['email' => 'saya@example.com', 'phone' => '081200000001']);

        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'saya@example.com', 'telp' => '081200000009'])
            ->assertSessionHas('success', 'Nomor telepon berhasil diperbarui.');

        $this->actingAs($warga)->patch('/portal-warga/profil', [
            'email' => 'saya@example.com', 'current_password' => 'password', 'password' => 'rahasia123', 'password_confirmation' => 'rahasia123',
        ])->assertSessionHas('success', 'Kata sandi berhasil diperbarui.');

        $this->actingAs($warga)->patch('/portal-warga/profil', [
            'telp' => '081200000008', 'current_password' => 'rahasia123', 'password' => 'rahasia456', 'password_confirmation' => 'rahasia456',
        ])->assertSessionHas('success', 'Nomor telepon dan kata sandi berhasil diperbarui.');

        $this->actingAs($warga)->patch('/portal-warga/profil', ['email' => 'saya@example.com'])
            ->assertSessionHas('success', 'Tidak ada perubahan yang disimpan.');
    }

    // ---- #23 Laporan lama ber-NIK sama ----

    public function test_unlinked_tickets_with_same_nik_and_contact_can_be_linked_after_confirmation(): void
    {
        $warga = User::factory()->warga()->create(['nik' => '3273010101900011', 'email' => 'siti@example.com', 'phone' => '081234567890']);
        $lain = User::factory()->warga()->create();

        $viaEmail = Ticket::factory()->create(['reporter_nik' => '3273010101900011', 'reporter_email' => 'SITI@example.com']);
        // Telepon akun diisi bebas & tidak diverifikasi: cocok telepon saja tidak cukup (uji penetrasi S7).
        $viaPhone = Ticket::factory()->create(['reporter_nik' => '3273010101900011', 'reporter_phone' => '+62 812-3456-7890']);
        // NIK sama tetapi tanpa email/telepon akun: tidak ikut (NIK daftar mandiri belum dicek).
        $nikSaja = Ticket::factory()->create(['reporter_nik' => '3273010101900011', 'reporter_phone' => '089999999999']);
        // Milik akun lain / tiket internal / NIK lain: tidak ikut.
        $milikLain = Ticket::factory()->forReporter($lain)->create(['reporter_nik' => '3273010101900011', 'reporter_email' => 'siti@example.com']);
        $internal = Ticket::factory()->internal()->create(['reporter_nik' => '3273010101900011', 'reporter_email' => 'siti@example.com']);
        $nikLain = Ticket::factory()->create(['reporter_nik' => '3273010101900022', 'reporter_email' => 'siti@example.com']);

        $this->actingAs($warga)->get('/portal-warga')
            ->assertInertia(fn (Assert $page) => $page->where('laporan_belum_tersambung', 1)->has('tickets', 0));

        $this->actingAs($warga)->post('/portal-warga/tiket/sambungkan')
            ->assertSessionHas('success', '1 laporan tersambung ke akun Anda.');

        $this->assertSame($warga->id, $viaEmail->fresh()->reporter_id);
        $this->assertNull($viaPhone->fresh()->reporter_id);
        $this->assertNull($nikSaja->fresh()->reporter_id);
        $this->assertSame($lain->id, $milikLain->fresh()->reporter_id);
        $this->assertNull($internal->fresh()->reporter_id);
        $this->assertNull($nikLain->fresh()->reporter_id);
        $this->assertDatabaseHas('activity_logs', ['action' => 'ticket.linked_by_nik', 'user_id' => $warga->id]);

        $this->actingAs($warga)->get('/portal-warga')
            ->assertInertia(fn (Assert $page) => $page->where('laporan_belum_tersambung', 0)->has('tickets', 1));
    }

    public function test_officer_registered_account_links_by_nik_alone(): void
    {
        $admin = User::factory()->admin()->create();
        $warga = User::factory()->warga()->unverified()->create(['nik' => '3273010101900033', 'email' => null, 'registered_by' => $admin->id]);
        $ticket = Ticket::factory()->create(['reporter_nik' => '3273010101900033']);

        $this->actingAs($warga)->get('/portal-warga')
            ->assertInertia(fn (Assert $page) => $page->where('laporan_belum_tersambung', 1));

        $this->actingAs($warga)->post('/portal-warga/tiket/sambungkan')->assertSessionHas('success');
        $this->assertSame($warga->id, $ticket->fresh()->reporter_id);
    }

    public function test_link_endpoint_needs_login_and_warga_role(): void
    {
        Ticket::factory()->create(['reporter_nik' => '3273010101900044']);

        $this->post('/portal-warga/tiket/sambungkan')->assertRedirect('/masuk');

        $admin = User::factory()->admin()->create(['nik' => '3273010101900044']);
        $this->actingAs($admin)->post('/portal-warga/tiket/sambungkan')->assertRedirect('/admin');
        $this->assertSame(0, Ticket::query()->whereNotNull('reporter_id')->count());
    }

    // ---- #24 Pesan akun nonaktif di /masuk ----

    public function test_deactivated_message_is_flashed_to_login_page(): void
    {
        $warga = User::factory()->warga()->create(['is_active' => false]);

        $this->actingAs($warga)->get('/portal-warga')->assertRedirect('/masuk');

        $this->get('/masuk')->assertInertia(fn (Assert $page) => $page
            ->component('public/masuk')
            ->where('flash.error', AuthService::DEACTIVATED_MESSAGE));
    }

    public function test_login_of_deactivated_account_says_so_only_with_correct_password(): void
    {
        User::factory()->warga()->create(['nik' => '3273010101900055', 'is_active' => false]);

        $this->post('/masuk', ['identifier' => '3273010101900055', 'password' => 'salah123'])
            ->assertSessionHasErrors(['identifier' => 'NIK/username atau kata sandi salah.']);

        $this->post('/masuk', ['identifier' => '3273010101900055', 'password' => 'password'])
            ->assertSessionHasErrors(['identifier' => AuthService::DEACTIVATED_MESSAGE]);
        $this->assertGuest();
    }

    // ---- #29 Lupa sandi lewat email menyelesaikan aktivasi ----

    public function test_email_password_reset_completes_pending_activation(): void
    {
        $admin = User::factory()->admin()->create();
        $warga = User::factory()->warga()->create(['email' => 'warga@example.com', 'registered_by' => $admin->id, 'activated_at' => null]);
        $this->assertTrue($warga->awaitingActivation());

        $plain = Str::random(48);
        $activation = AccountActivation::query()->create([
            'user_id' => $warga->id,
            'created_by' => $admin->id,
            'purpose' => AccountActivation::PURPOSE_ACTIVATION,
            'token_hash' => AccountActivation::hashToken($plain),
            'expires_at' => now()->addHours(72),
        ]);

        $token = Password::broker()->createToken($warga);
        $this->post('/atur-ulang-sandi', [
            'token' => $token,
            'email' => 'warga@example.com',
            'password' => 'baruSekali2',
            'password_confirmation' => 'baruSekali2',
        ])->assertRedirect('/masuk');

        $warga->refresh();
        $this->assertNotNull($warga->activated_at);
        $this->assertFalse($warga->awaitingActivation());
        $this->assertNotNull($activation->fresh()->used_at);
        $this->assertNull(AccountActivation::findUsable($plain));
    }

    public function test_email_password_reset_leaves_self_registered_activation_empty(): void
    {
        $warga = User::factory()->warga()->create(['email' => 'mandiri@example.com']);
        $token = Password::broker()->createToken($warga);

        $this->post('/atur-ulang-sandi', [
            'token' => $token,
            'email' => 'mandiri@example.com',
            'password' => 'baruSekali2',
            'password_confirmation' => 'baruSekali2',
        ])->assertRedirect('/masuk');

        $this->assertNull($warga->fresh()->activated_at);
    }

    // ---- #32 Penanda lampiran ----

    public function test_portal_rows_flag_attachments(): void
    {
        $warga = User::factory()->warga()->create();
        Ticket::factory()->forReporter($warga)->create(['title' => 'Dengan lampiran', 'attachment_path' => 'lampiran/a.pdf']);
        Ticket::factory()->forReporter($warga)->create(['title' => 'Tanpa lampiran', 'attachment_path' => null]);

        $this->actingAs($warga)->get('/portal-warga')->assertInertia(function (Assert $page) {
            $rows = collect($page->toArray()['props']['tickets'])->keyBy('judul');
            $this->assertTrue($rows['Dengan lampiran']['ada_lampiran']);
            $this->assertFalse($rows['Tanpa lampiran']['ada_lampiran']);
        });
    }

    // ---- #36 Peran pegawai dihapus ----

    public function test_pegawai_role_no_longer_exists(): void
    {
        $this->assertNull(UserRole::tryFrom('pegawai'));
        $this->assertSame(['warga', 'admin_kawasan', 'super_admin'], array_column(UserRole::cases(), 'value'));
    }
}
