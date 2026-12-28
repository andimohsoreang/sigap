<?php

namespace App\Models;

use App\Modules\Wbs\Wbs;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Laporan WBS (whistleblowing). Hanya dibuka admin berfitur `wbs`
 * (Inspektorat); tidak pernah dipakai kueri tiket, Matriks, statistik, API,
 * atau asisten AI.
 *
 * Identitas pelapor terenkripsi di database. Kode akses pelapor hanya
 * tersimpan sebagai hash (`kode_hash`) dan tidak pernah ikut serialisasi.
 *
 * @property Carbon|null $waktu_kejadian
 * @property Carbon|null $pelapor_pesan_at
 * @property Carbon|null $petugas_baca_at
 * @property Carbon|null $ditutup_at
 */
class WbsReport extends Model
{
    use HasFactory;

    public const NUMBER_PATTERN = '/^WBS-\d{6}-[2-9A-HJKMNP-Z]{6}$/';

    protected $fillable = [
        'nomor',
        'kode_hash',
        'user_id',
        'jenis_pelanggaran',
        'judul',
        'uraian',
        'terlapor_nama',
        'terlapor_jabatan',
        'terlapor_unit',
        'pihak_lain',
        'waktu_kejadian',
        'waktu_keterangan',
        'provinsi',
        'lokasi',
        'masih_berlangsung',
        'nilai_kerugian',
        'saksi',
        'sudah_dilaporkan',
        'keterangan_bukti',
        'anonim',
        'pelapor_nama',
        'pelapor_nik',
        'pelapor_email',
        'pelapor_telepon',
        'pelapor_status',
        'status',
        'hasil',
        'sumber',
        'dicatat_oleh',
        'penelaah_id',
        'pelapor_pesan_at',
        'petugas_baca_at',
        'ditutup_at',
    ];

    protected $hidden = ['kode_hash', 'user_id', 'pelapor_nama', 'pelapor_nik', 'pelapor_email', 'pelapor_telepon'];

    protected $attributes = [
        'status' => Wbs::STATUS_DITERIMA,
        'sumber' => Wbs::SUMBER_WEB,
        'anonim' => false,
    ];

    protected function casts(): array
    {
        return [
            'waktu_kejadian' => 'date',
            'nilai_kerugian' => 'integer',
            'anonim' => 'boolean',
            'pelapor_nama' => 'encrypted',
            'pelapor_nik' => 'encrypted',
            'pelapor_email' => 'encrypted',
            'pelapor_telepon' => 'encrypted',
            'pelapor_pesan_at' => 'datetime',
            'petugas_baca_at' => 'datetime',
            'ditutup_at' => 'datetime',
        ];
    }

    public function events(): HasMany
    {
        return $this->hasMany(WbsEvent::class)->orderBy('id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(WbsAttachment::class)->orderBy('id');
    }

    /** Akun warga pengirim (hanya untuk Portal Saya; tidak ditampilkan ke penelaah). */
    public function pelapor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function penelaah(): BelongsTo
    {
        return $this->belongsTo(User::class, 'penelaah_id');
    }

    public function pencatat(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dicatat_oleh');
    }

    /**
     * Laporan dengan pesan pelapor yang belum dibuka petugas. Pesan pada detik
     * yang sama dengan pembukaan dianggap belum terbaca (lebih aman terlewat
     * tanda baca daripada terlewat pesan).
     */
    public function scopePesanBaru(Builder $query): Builder
    {
        return $query->whereNotNull('pelapor_pesan_at')
            ->where(fn (Builder $q) => $q->whereNull('petugas_baca_at')->orWhereColumn('pelapor_pesan_at', '>=', 'petugas_baca_at'));
    }

    /** Perlu perhatian petugas: laporan baru atau ada pesan pelapor yang belum dibuka. */
    public function scopePerluPerhatian(Builder $query): Builder
    {
        return $query->where(fn (Builder $q) => $q
            ->where('status', Wbs::STATUS_DITERIMA)
            ->orWhere(fn (Builder $p) => $p->pesanBaru()));
    }

    public function pesanBaru(): bool
    {
        return $this->pelapor_pesan_at !== null
            && ($this->petugas_baca_at === null || $this->pelapor_pesan_at->gte($this->petugas_baca_at));
    }

    public function ditutup(): bool
    {
        return Wbs::akhir((string) $this->status);
    }

    public function statusLabel(): string
    {
        return Wbs::STATUS[$this->status] ?? (string) $this->status;
    }

    public function jenisLabel(): string
    {
        return Wbs::JENIS[$this->jenis_pelanggaran] ?? (string) $this->jenis_pelanggaran;
    }

    public function sumberLabel(): string
    {
        return Wbs::SUMBER[$this->sumber] ?? (string) $this->sumber;
    }

    public static function normalizeNo(?string $nomor): string
    {
        return strtoupper(trim((string) $nomor));
    }

    public static function isValidNo(?string $nomor): bool
    {
        return (bool) preg_match(self::NUMBER_PATTERN, self::normalizeNo($nomor));
    }
}
