<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\AccountActivation;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

/**
 * Pengelolaan akun mandiri (daftar, profil, kata sandi) — dipakai bersama
 * jalur Web dan API agar aturannya identik (A-09, A-10, D-02).
 */
class AccountService
{
    public function __construct(private readonly AuditService $audit) {}

    /**
     * Pendaftaran mandiri akun warga. Warga langsung masuk (agar log aktivitas
     * tercatat atas namanya), tetapi Portal Warga baru terbuka setelah surel
     * diverifikasi (middleware `verified`).
     *
     * @param  array<string, mixed>  $data  hasil validasi RegisterWargaRequest
     */
    public function registerWarga(array $data): User
    {
        $user = User::create([
            'nik' => $data['nik'],
            'name' => $data['nama'],
            'email' => $data['email'],
            'phone' => $data['telepon'] ?? null,
            'role' => UserRole::Warga,
            'is_active' => true,
            'password' => $data['password'],
        ]);

        Auth::login($user);

        $this->audit->safe('account.registered', $user, "Akun warga didaftarkan: {$user->name}.");
        $this->sendVerification($user);

        return $user;
    }

    /** Ganti surel akun yang belum terverifikasi (salah ketik saat daftar) lalu kirim ulang tautan. */
    public function changeUnverifiedEmail(User $user, string $email): void
    {
        $user->forceFill(['email' => $email, 'email_verified_at' => null])->save();

        $this->audit->safe('account.profile_updated', $user, 'Surel akun diganti sebelum verifikasi.', ['fields' => ['email']]);
        $this->sendVerification($user);
    }

    /** Kirim tautan verifikasi; kegagalan SMTP tidak boleh menggagalkan permintaan. */
    public function sendVerification(User $user): void
    {
        try {
            $user->sendEmailVerificationNotification();
        } catch (\Throwable $e) {
            Log::warning('Surel verifikasi gagal dikirim', ['user' => $user->id, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Kirim tautan atur ulang sandi untuk akun WARGA aktif yang cocok dengan
     * NIK atau surel. Hasil sengaja tidak dikembalikan agar keberadaan akun
     * tidak dapat ditebak; pemanggil selalu menampilkan pesan yang sama.
     */
    public function sendPasswordResetLink(string $identifier): void
    {
        $identifier = trim($identifier);

        $user = str_contains($identifier, '@')
            ? User::query()->where('email', $identifier)->first()
            : User::findByNik($identifier);

        if (! $user || $user->role !== UserRole::Warga || ! $user->is_active || empty($user->email)) {
            $this->audit->safe('auth.password_reset_requested', $user, 'Permintaan atur ulang sandi tanpa akun warga yang cocok.');

            return;
        }

        try {
            $status = Password::broker()->sendResetLink(['email' => $user->email]);
        } catch (\Throwable $e) {
            Log::warning('Surel atur ulang sandi gagal dikirim', ['user' => $user->id, 'error' => $e->getMessage()]);

            return;
        }

        $this->audit->safe('auth.password_reset_requested', $user, 'Tautan atur ulang sandi diminta.', ['status' => $status]);
    }

    /**
     * Simpan kata sandi baru dari tautan surel. Berhasil berarti surel
     * terbukti milik pengguna, jadi sekaligus ditandai terverifikasi.
     *
     * @return string status Password broker (Password::PASSWORD_RESET bila berhasil)
     */
    public function resetPassword(string $email, string $token, string $password): string
    {
        return Password::broker()->reset(
            ['email' => $email, 'token' => $token, 'password' => $password],
            function (User $user, string $password): void {
                if ($user->role !== UserRole::Warga) {
                    return;
                }

                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                    'email_verified_at' => $user->email_verified_at ?? now(),
                    // Akun dari petugas: kata sandi sudah dibuat sendiri, jadi
                    // tidak lagi "menunggu aktivasi".
                    'activated_at' => $user->activated_at ?? ($user->registered_by !== null ? now() : null),
                ])->save();

                // Tautan aktivasi/pemulihan dari chat yang belum dipakai tidak berlaku lagi.
                AccountActivation::query()
                    ->where('user_id', $user->id)
                    ->whereNull('used_at')
                    ->update(['used_at' => now()]);

                $this->invalidateOtherSessions($user, $password, null);
                $this->audit->safe('account.password_reset', $user, 'Kata sandi diatur ulang lewat tautan surel.');
            },
        );
    }

    /**
     * Perbarui email/telepon/kata sandi. Bila kata sandi berubah, semua sesi
     * lain & token API lain milik pengguna dicabut.
     *
     * Email baru warga yang sudah terverifikasi tidak langsung dipakai:
     * alamat itu disimpan di `pending_email` dan baru menggantikan email lama
     * setelah tautan verifikasi di alamat baru diklik ({@see confirmPendingEmail}).
     * Mengisi kembali email lama membatalkan penggantian yang sedang menunggu.
     *
     * @param  array<string, mixed>  $data  hasil validasi UpdateWargaProfileRequest
     * @return array{fields: list<string>, pending_email: ?string, pending_cancelled: bool}
     */
    public function updateProfile(User $user, array $data, ?string $currentSessionId = null): array
    {
        $changed = [];
        $pendingEmail = null;
        $pendingCancelled = false;
        $sendVerification = false;
        $email = ! empty($data['email']) ? mb_strtolower(trim((string) $data['email'])) : null;

        if ($email !== null && $email === $user->email && $user->pending_email !== null) {
            $user->pending_email = null;
            $pendingCancelled = true;
        } elseif ($email !== null && $email !== $user->email && $email !== $user->pending_email) {
            if ($user->role === UserRole::Warga && $user->hasVerifiedEmail()) {
                $user->pending_email = $email;
                $pendingEmail = $email;
            } else {
                $user->email = $email;
                $user->pending_email = null;
                $changed[] = 'email';

                // Surel baru warga harus diverifikasi sebelum dipakai untuk
                // atur ulang sandi & notifikasi.
                if ($user->role === UserRole::Warga) {
                    $user->email_verified_at = null;
                }
            }
            $sendVerification = $user->role === UserRole::Warga;
        }
        if (! empty($data['telp']) && $data['telp'] !== $user->phone) {
            $user->phone = $data['telp'];
            $changed[] = 'telp';
        }

        $passwordChanged = ! empty($data['password']);

        if ($passwordChanged) {
            $user->password = $data['password'];
            $changed[] = 'password';
        }

        $user->save();

        if ($sendVerification) {
            $this->sendVerification($user);
        }

        if ($pendingEmail !== null) {
            $this->audit->safe('account.email_change_requested', $user, 'Penggantian email diminta, menunggu verifikasi alamat baru.');
        }
        if ($pendingCancelled) {
            $this->audit->safe('account.email_change_cancelled', $user, 'Penggantian email dibatalkan.');
        }

        if ($passwordChanged) {
            $this->invalidateOtherSessions($user, (string) $data['password'], $currentSessionId);
            $this->audit->safe('account.password_changed', $user, 'Kata sandi akun diubah.');
        }

        if (array_diff($changed, ['password']) !== []) {
            $this->audit->safe('account.profile_updated', $user, 'Profil akun diperbarui.', [
                'fields' => array_values(array_diff($changed, ['password'])),
            ]);
        }

        return ['fields' => $changed, 'pending_email' => $pendingEmail, 'pending_cancelled' => $pendingCancelled];
    }

    /**
     * Tautan verifikasi alamat baru diklik: email baru menggantikan email
     * lama. Mengembalikan false bila alamat itu sudah dipakai akun lain
     * (penggantian dibatalkan, email lama tetap).
     */
    public function confirmPendingEmail(User $user): bool
    {
        $email = $user->pending_email;
        if ($email === null) {
            return false;
        }

        if (User::query()->where('email', $email)->whereKeyNot($user->id)->exists()) {
            $user->forceFill(['pending_email' => null])->save();
            $this->audit->safe('account.email_change_cancelled', $user, 'Penggantian email batal: alamat sudah dipakai akun lain.');

            return false;
        }

        $user->forceFill([
            'email' => $email,
            'pending_email' => null,
            'email_verified_at' => now(),
        ])->save();

        $this->audit->safe('account.profile_updated', $user, 'Email akun diganti setelah alamat baru diverifikasi.', ['fields' => ['email']]);

        return true;
    }

    /**
     * Tiket publik tanpa akun yang NIK pelapornya sama dengan NIK akun ini
     * (mis. dikirim sebelum warga punya akun).
     *
     * NIK akun daftar mandiri hanya diketik sendiri, belum dicek siapa pun.
     * Agar orang yang mendaftar dengan NIK orang lain tidak bisa mengambil
     * laporan orang itu, tiket juga harus memuat email terverifikasi atau
     * nomor telepon akun. Akun dari petugas (identitas dicek saat chat)
     * cukup cocok NIK.
     *
     * @return Collection<int, Ticket>
     */
    public function unlinkedTicketsByNik(User $user): Collection
    {
        if ($user->role !== UserRole::Warga || empty($user->nik_hash) || ! $user->isVerifiedForPortal()) {
            return new Collection;
        }

        $tickets = Ticket::query()
            ->public()
            ->whereNull('reporter_id')
            ->where('reporter_nik_hash', $user->nik_hash)
            ->get();

        if ($user->registered_by !== null) {
            return $tickets;
        }

        $email = $user->hasVerifiedEmail() && $user->email ? mb_strtolower($user->email) : null;
        $phone = self::phoneDigits($user->phone);

        return $tickets->filter(fn (Ticket $t) => ($email !== null && mb_strtolower((string) $t->reporter_email) === $email)
            || ($phone !== null && self::phoneDigits($t->reporter_phone) === $phone))->values();
    }

    /** Sambungkan tiket hasil {@see unlinkedTicketsByNik} ke akun. Mengembalikan jumlah tiket. */
    public function linkTicketsByNik(User $user): int
    {
        $ids = $this->unlinkedTicketsByNik($user)->modelKeys();
        if ($ids === []) {
            return 0;
        }

        $linked = Ticket::query()->whereKey($ids)->whereNull('reporter_id')->update(['reporter_id' => $user->id]);

        $this->audit->safe('ticket.linked_by_nik', $user, "{$linked} laporan dengan NIK yang sama disambungkan ke akun.", ['ticket_ids' => $ids]);

        return $linked;
    }

    /** Nomor telepon sebagai angka saja dengan awalan 0 (62xxx dan 0xxx dianggap sama). */
    private static function phoneDigits(?string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone) ?? '';
        if (str_starts_with($digits, '62')) {
            $digits = '0'.substr($digits, 2);
        }

        return strlen($digits) >= 8 ? $digits : null;
    }

    /** Cabut sesi web lain, token "ingat saya" dan token API lain. */
    public function invalidateOtherSessions(User $user, string $plainPassword, ?string $currentSessionId): void
    {
        // Sesi web (guard session): memutar remember token & hash sesi lain.
        $guard = Auth::guard('web');
        if ($guard->check() && $guard->id() === $user->id) {
            try {
                $guard->logoutOtherDevices($plainPassword);
            } catch (\Throwable) {
                // Abaikan: penghapusan sesi DB di bawah tetap berjalan.
            }
        }

        // Driver sesi database: hapus baris sesi lain milik pengguna.
        if (config('session.driver') === 'database') {
            DB::table(config('session.table', 'sessions'))
                ->where('user_id', $user->id)
                ->when($currentSessionId, fn ($q) => $q->where('id', '!=', $currentSessionId))
                ->delete();
        }

        // Token API (Sanctum): sisakan hanya token yang sedang dipakai.
        $current = $user->currentAccessToken();
        $currentId = is_object($current) && isset($current->id) ? $current->id : null;

        $user->tokens()
            ->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))
            ->delete();
    }
}
