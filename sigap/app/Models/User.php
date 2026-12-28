<?php

namespace App\Models;

use App\Enums\UserRole;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Notifications\AturUlangSandi;
use App\Notifications\VerifikasiEmail;
use App\Notifications\VerifikasiEmailBaru;
use App\Support\Nik;
use Database\Factories\UserFactory;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

/**
 * Verifikasi surel hanya diwajibkan untuk Portal Warga (middleware `verified`);
 * akun petugas tidak memerlukannya.
 */
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'nik',
        'username',
        'name',
        'email',
        'phone',
        'birth_date',
        'gender',
        'education',
        'occupation',
        'role',
        'region_id',
        'unit',
        'unit_id',
        'is_active',
        'password',
        'registered_by',
        'activated_at',
    ];

    /** Nilai default model baru (sama dengan default kolom DB). */
    protected $attributes = [
        'is_active' => true,
        'is_serving' => true,
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'nik',
        'nik_hash',
    ];

    protected function casts(): array
    {
        return [
            // Checklist hak akses fitur (App\Modules\Access\FeatureAccess); null = ikuti.
            'fitur' => 'array',
            'email_verified_at' => 'datetime',
            'activated_at' => 'datetime',
            'birth_date' => 'date',
            'password' => 'hashed',
            'role' => UserRole::class,
            'is_active' => 'boolean',
            // Status petugas: Sedang Melayani (true) atau Istirahat (false).
            'is_serving' => 'boolean',
            'serving_changed_at' => 'datetime',
            'last_seen_at' => 'datetime',
            // D-01: NIK dienkripsi; login/pencarian memakai nik_hash.
            'nik' => 'encrypted',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (User $user) {
            if ($user->isDirty('nik')) {
                $user->nik_hash = Nik::hash($user->nik);
            }
        });
    }

    /** Cari pengguna berdasarkan NIK lewat blind index. */
    public static function findByNik(string $nik): ?self
    {
        return static::query()->where('nik_hash', Nik::hash($nik))->first();
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify($this->pending_email ? new VerifikasiEmailBaru : new VerifikasiEmail);
    }

    /** Selama ganti email menunggu verifikasi, tautan dibuat untuk alamat baru. */
    public function getEmailForVerification(): string
    {
        return (string) ($this->pending_email ?: $this->email);
    }

    /** Surel verifikasi ke alamat baru (bila ada); surel lain tetap ke email aktif. */
    public function routeNotificationForMail(mixed $notification = null): ?string
    {
        if ($notification instanceof VerifyEmail && $this->pending_email) {
            return $this->pending_email;
        }

        return $this->email;
    }

    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new AturUlangSandi($token));
    }

    /** Surel tersamar untuk tampilan, mis. "bu***@gmail.com". */
    public function maskedEmail(): ?string
    {
        if (! is_string($this->email) || ! str_contains($this->email, '@')) {
            return null;
        }

        [$local, $domain] = explode('@', $this->email, 2);

        return mb_substr($local, 0, 2).'***@'.$domain;
    }

    /** NIK tersamar untuk tampilan. */
    public function maskedNik(): ?string
    {
        return Nik::mask($this->nik);
    }

    /**
     * Boleh membuka Portal Warga: surel terverifikasi, ATAU akun didaftarkan
     * petugas (identitas sudah dicek petugas saat percakapan).
     */
    public function isVerifiedForPortal(): bool
    {
        return $this->hasVerifiedEmail() || $this->registered_by !== null;
    }

    /** Didaftarkan petugas tetapi warga belum membuat kata sandi. */
    public function awaitingActivation(): bool
    {
        return $this->registered_by !== null && $this->activated_at === null;
    }

    public function registeredBy(): BelongsTo
    {
        return $this->belongsTo(self::class, 'registered_by');
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    /**
     * Unit Kerja dari master (PRD-UNIT-KERJA). Bukan `unit()`, karena kolom
     * teks lama `unit` masih ada dan akan menutupi relasi bernama sama.
     */
    public function workUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'unit_id');
    }

    /** Rujukan portal yang menjadi tanggung jawab admin ini. */
    public function assignedReferrals(): HasMany
    {
        return $this->hasMany(Referral::class, 'assigned_to');
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class, 'reporter_id');
    }

    public function isAdmin(): bool
    {
        return $this->role instanceof UserRole && $this->role->isAdmin();
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === UserRole::SuperAdmin;
    }

    /** Boleh memakai fitur panel admin pada tingkat ini ({@see FeatureAccess}). */
    public function canFeature(Feature $feature, Level $level = Level::Lihat): bool
    {
        return FeatureAccess::allows($this, $feature, $level);
    }
}
