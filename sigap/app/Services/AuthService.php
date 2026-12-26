<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\User;
use App\Support\Nik;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Autentikasi gabungan: warga (NIK) maupun petugas (username) lewat satu
 * identifier (PRD D3). Dipakai bersama oleh jalur Web (Inertia) & Api.
 *
 * A-17: identifier 16 digit angka diperlakukan sebagai NIK (dicari lewat
 * blind index `nik_hash`), selain itu sebagai username — tidak ada lagi
 * ambiguitas username yang kebetulan sama dengan NIK orang lain. Bila akun
 * tidak ditemukan tetap dilakukan Hash::check tiruan agar waktu respons
 * tidak membocorkan keberadaan akun (timing attack).
 */
class AuthService
{
    public const DEACTIVATED_MESSAGE = 'Akun Anda dinonaktifkan. Hubungi admin Contact Center.';

    /** Masa berlaku "Ingat saya" untuk peran petugas: 14 hari. */
    public const ADMIN_REMEMBER_MINUTES = 14 * 24 * 60;

    public function __construct(private readonly AuditService $audit) {}

    /**
     * Menentukan user dari identifier lalu memverifikasi kata sandi.
     *
     * @throws ValidationException
     */
    public function attempt(string $identifier, string $password, bool $remember = false): User
    {
        $identifier = trim($identifier);
        $byNik = Nik::looksLikeNik($identifier);

        $user = $byNik
            ? User::findByNik($identifier)
            : User::query()->where('username', $identifier)->first();

        $valid = $user !== null
            ? Hash::check($password, $user->password)
            : $this->dummyCheck($password);

        if (! $user || ! $valid || ! $user->is_active) {
            $this->audit->safe('auth.login_failed', $user, 'Login gagal.', [
                // Isian yang bukan akun mana pun bisa jadi sandi yang salah kolom:
                // jangan simpan mentah (uji penetrasi R10).
                'identifier' => match (true) {
                    $byNik => Nik::mask($identifier),
                    $user !== null => mb_substr($identifier, 0, 50),
                    default => self::maskUnknown($identifier),
                },
                'reason' => ! $user ? 'not_found' : (! $valid ? 'bad_password' : 'inactive'),
            ]);

            // Pesan nonaktif hanya untuk yang tahu kata sandinya, sehingga
            // tidak membuka status akun kepada orang lain.
            throw ValidationException::withMessages([
                'identifier' => $user && $valid
                    ? self::DEACTIVATED_MESSAGE
                    : 'NIK/username atau kata sandi salah.',
            ]);
        }

        // "Ingat saya" untuk petugas berlaku 14 hari, bukan 400 hari bawaan
        // Laravel: akun petugas membuka data warga (uji penetrasi R6).
        if ($remember && $user->role !== UserRole::Warga) {
            Auth::guard('web')->setRememberDuration(self::ADMIN_REMEMBER_MINUTES);
        }
        Auth::login($user, $remember);

        $this->audit->safe('auth.login', $user, "Login berhasil: {$user->name}.");

        return $user;
    }

    /** Akhiri sesi web (dan catat audit untuk pengguna yang keluar). */
    public function logout(?User $user = null): void
    {
        $user ??= Auth::guard('web')->user();

        if ($user) {
            $this->audit->safe('auth.logout', $user, "Logout: {$user->name}.");
        }

        Auth::guard('web')->logout();
    }

    /** Hash::check terhadap hash tiruan agar durasi setara dengan akun nyata. */
    private function dummyCheck(string $password): bool
    {
        static $dummy = null;
        $dummy ??= Hash::make('sigap-dummy-password');

        Hash::check($password, $dummy);

        return false;
    }

    /** "ab*** (9 karakter)": cukup untuk menelusuri pola tanpa menyimpan isian. */
    private static function maskUnknown(string $identifier): string
    {
        return mb_substr($identifier, 0, 2).'*** ('.mb_strlen($identifier).' karakter)';
    }
}
