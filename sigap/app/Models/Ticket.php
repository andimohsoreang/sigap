<?php

namespace App\Models;

use App\Enums\TicketImpact;
use App\Enums\TicketPriority;
use App\Enums\TicketStatus;
use App\Enums\TicketVisibility;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Support\Nik;
use App\Support\Provinces;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Ticket extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Pola nomor tiket yang diterima pada pencarian publik (A-03):
     * format baru `TKT-YYMMDD-XXXXXX` dan format lama `TKT-<n>`.
     */
    public const NUMBER_PATTERN = '/^TKT-(\d{1,10}|\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6})$/';

    /**
     * Format lama `TKT-<n>` berurutan sehingga mudah di-enumerasi. Pada
     * pencarian publik oleh tamu, nomor format lama WAJIB disertai kode
     * akses (`lookup_token`); pemilik tiket & admin berwenang tidak perlu.
     */
    public const LEGACY_NUMBER_PATTERN = '/^TKT-\d{1,10}$/';

    /** Alfabet sufiks acak nomor tiket (tanpa 0/O/1/I/L agar mudah dibaca). */
    public const NUMBER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

    /** Panjang kode akses pelacakan (alfabet sama dengan nomor tiket). */
    public const LOOKUP_TOKEN_LENGTH = 8;

    /** Alasan tiket selesai ditandai tinjau ulang dari survei kepuasan. */
    public const REVIEW_REQUESTED = 'diminta_pelapor';

    public const REVIEW_LOW_SCORE = 'skor_rendah';

    public const REVIEW_REASONS = [
        self::REVIEW_REQUESTED => 'Pelapor mengajukan tinjau ulang',
        self::REVIEW_LOW_SCORE => 'Skor survei rendah / belum teratasi',
    ];

    protected $fillable = [
        'ticket_no',
        'title',
        'description',
        'status',
        'priority',
        'impact',
        'visibility',
        'latitude',
        'longitude',
        'attachment_path',
        'is_internal',
        'category_id',
        'region_id',
        'province',
        'channel_id',
        'assignee_id',
        'unit_id',
        'disposed_at',
        'reporter_id',
        'reporter_name',
        'reporter_nik',
        'reporter_email',
        'reporter_phone',
        'reporter_nip',
        'reporter_unit',
        'reporter_unit_id',
        'location',
        'source',
        'source_url',
        'external_ref',
        'received_by',
        'sla_due_at',
        'responded_at',
        'resolved_at',
        'ews_notified_at',
        'sla_warned_at',
        'review_requested_at',
        'review_reason',
        'reviewed_at',
        'reviewed_by',
        'survey_reminded_at',
        'paused_at',
        'pause_reason',
        'resume_eta',
        'paused_seconds',
        'resume_reminded_at',
    ];

    protected $hidden = [
        'reporter_nik',
        'reporter_nik_hash',
        'lookup_token',
    ];

    protected function casts(): array
    {
        return [
            'status' => TicketStatus::class,
            'priority' => TicketPriority::class,
            'impact' => TicketImpact::class,
            'visibility' => TicketVisibility::class,
            'latitude' => 'float',
            'longitude' => 'float',
            'is_internal' => 'boolean',
            'sla_due_at' => 'datetime',
            'responded_at' => 'datetime',
            'resolved_at' => 'datetime',
            'ews_notified_at' => 'datetime',
            'sla_warned_at' => 'datetime',
            'disposed_at' => 'datetime',
            'review_requested_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'survey_reminded_at' => 'datetime',
            'paused_at' => 'datetime',
            'resume_eta' => 'date',
            'paused_seconds' => 'integer',
            'resume_reminded_at' => 'datetime',
            'duplicate_linked_at' => 'datetime',
            // D-01: NIK pelapor dienkripsi; pencarian memakai reporter_nik_hash.
            'reporter_nik' => 'encrypted',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Ticket $ticket) {
            if (empty($ticket->lookup_token)) {
                $ticket->lookup_token = self::generateLookupToken();
            }
        });

        static::saving(function (Ticket $ticket) {
            // Tenggat SLA bergeser (mis. dilanjutkan dari Ditunda): peringatan dihitung ulang.
            if ($ticket->exists && $ticket->isDirty('sla_due_at')) {
                $ticket->ews_notified_at = null;
                $ticket->sla_warned_at = null;
            }

            if ($ticket->isDirty('reporter_nik')) {
                $ticket->reporter_nik_hash = Nik::hash($ticket->reporter_nik);
                // Rekap Matriks: jenis kelamin dan usia saat melapor, diturunkan dari NIK.
                $demo = Nik::demographics($ticket->reporter_nik, $ticket->created_at);
                $ticket->reporter_gender = $demo['jenis_kelamin'] ?? null;
                $ticket->reporter_age = $demo['usia'] ?? null;
            }
            // Klien/data lama yang hanya mengirim kawasan: provinsi diambil dari kawasan itu.
            if ($ticket->province === null && $ticket->region_id !== null && ! $ticket->is_internal && $ticket->isDirty('region_id')) {
                $ticket->province = Provinces::normalize(Region::query()->whereKey($ticket->region_id)->value('province'));
            }
        });
    }

    /**
     * Wilayah pengaduan untuk tampilan: "Provinsi · lokasi" (admin/pemilik)
     * atau provinsi saja (publik, karena lokasi bebas bisa memuat data
     * pribadi). Tiket lama tanpa provinsi memakai nama kawasannya.
     */
    public function wilayahLabel(bool $withLocation = true): ?string
    {
        $location = $withLocation ? trim((string) $this->location) : '';
        $parts = array_values(array_filter([$this->province, $location !== '' ? $location : null]));

        if ($parts === [] && $this->region_id !== null) {
            return $this->relationLoaded('region') ? $this->region?->name : $this->region()->value('name');
        }

        return $parts === [] ? null : implode(' · ', $parts);
    }

    /** Identitas pelapor Anonim/Rahasia disamarkan untuk admin tanpa akses Kelola. */
    public function hidesReporterFrom(?User $user): bool
    {
        return (bool) $this->visibility?->hidesIdentity()
            && ! $user?->canFeature($this->is_internal ? Feature::TiketInternal : Feature::Tiket, Level::Kelola);
    }

    /** Telepon tersamar: dua digit awal & akhir saja (sama dengan panel web). */
    public static function maskPhone(?string $phone): ?string
    {
        $phone = trim((string) $phone);
        $len = mb_strlen($phone);

        return $phone === '' ? null : ($len <= 4 ? str_repeat('*', $len) : mb_substr($phone, 0, 2).str_repeat('*', $len - 4).mb_substr($phone, -2));
    }

    /** Surel tersamar: huruf pertama + domain. */
    public static function maskEmail(?string $email): ?string
    {
        $email = trim((string) $email);
        if ($email === '') {
            return null;
        }
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return mb_substr($local, 0, 1).'***'.($domain !== '' ? '@'.$domain : '');
    }

    /** Normalisasi nomor tiket dari input pengguna (trim + huruf besar). */
    public static function normalizeNo(?string $ticketNo): string
    {
        return strtoupper(trim((string) $ticketNo));
    }

    /** Nomor tiket format lama `TKT-<n>` (butuh kode akses untuk tamu). */
    /** Tautan halaman survei; tiket yang butuh kode akses menyertakannya agar bisa dibuka tamu. */
    public function surveyUrl(): string
    {
        $url = '/lacak/'.$this->ticket_no.'/survei';

        return $this->needsAccessCode() && $this->lookup_token ? $url.'?kode='.$this->lookup_token : $url;
    }

    /**
     * Tamu hanya bisa membuka tiket ini di Lacak/survei dengan kode akses:
     * nomor format lama, tiket Rahasia, dan tiket internal.
     */
    public function needsAccessCode(): bool
    {
        return self::isLegacyNo($this->ticket_no)
            || $this->visibility === TicketVisibility::Rahasia
            || (bool) $this->is_internal;
    }

    public static function isLegacyNo(?string $ticketNo): bool
    {
        return (bool) preg_match(self::LEGACY_NUMBER_PATTERN, self::normalizeNo($ticketNo));
    }

    /** Kode akses acak kriptografis untuk pelacakan publik. */
    public static function generateLookupToken(): string
    {
        $alphabet = self::NUMBER_ALPHABET;
        $max = strlen($alphabet) - 1;
        $token = '';

        for ($i = 0; $i < self::LOOKUP_TOKEN_LENGTH; $i++) {
            $token .= $alphabet[random_int(0, $max)];
        }

        return $token;
    }

    /** Bandingkan kode akses secara constant-time (huruf kecil diterima). */
    public function matchesLookupToken(?string $code): bool
    {
        $code = strtoupper(trim((string) $code));

        return $code !== '' && is_string($this->lookup_token) && hash_equals($this->lookup_token, $code);
    }

    /** Nomor tiket berformat sah untuk pelacakan publik. */
    public static function isValidNo(?string $ticketNo): bool
    {
        return (bool) preg_match(self::NUMBER_PATTERN, self::normalizeNo($ticketNo));
    }

    /** Route model binding `{ticket:ticket_no}` menerima huruf kecil. */
    public function resolveRouteBinding($value, $field = null)
    {
        if (($field ?? $this->getRouteKeyName()) === 'ticket_no') {
            $value = self::normalizeNo((string) $value);
        }

        return parent::resolveRouteBinding($value, $field);
    }

    /**
     * Nama tersamar untuk tampilan publik (A-02): huruf pertama tiap kata +
     * "***", mis. "Budi Santoso" -> "B*** S***".
     */
    public static function maskName(?string $name): ?string
    {
        $parts = preg_split('/\s+/u', trim((string) $name)) ?: [];
        $parts = array_values(array_filter($parts, fn ($p) => $p !== ''));

        if ($parts === []) {
            return null;
        }

        return implode(' ', array_map(
            fn (string $p) => mb_strtoupper(mb_substr($p, 0, 1)).'***',
            $parts,
        ));
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(Channel::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reporter_id');
    }

    /** Unit Kerja penangan saat ini (hasil disposisi Super Admin). */
    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    /** Riwayat disposisi, terbaru di atas. */
    /** Disposisi yang sedang berjalan (menunggu/diterima), paling banyak satu. */
    public function activeDisposition(): ?TicketDisposition
    {
        return $this->dispositions()->active()->latest('id')->first();
    }

    /** Disposisi terakhir yang masih menunggu diterima unit (label "Belum diterima N jam"). */
    public function waitingDisposition(): HasOne
    {
        return $this->hasOne(TicketDisposition::class)->ofMany(
            ['id' => 'max'],
            fn ($q) => $q->where('status', TicketDisposition::STATUS_WAITING),
        );
    }

    public function dispositions(): HasMany
    {
        return $this->hasMany(TicketDisposition::class)->latest('id');
    }

    /** Unit Kerja asal pelapor internal (bukan unit penangan tiket). */
    public function reporterWorkUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'reporter_unit_id');
    }

    /** Tiket induk bila tiket ini ditautkan sebagai aduan duplikat. */
    public function duplicateOf(): BelongsTo
    {
        return $this->belongsTo(Ticket::class, 'duplicate_of_id');
    }

    /** Aduan duplikat yang ditautkan ke tiket ini. */
    public function duplicates(): HasMany
    {
        return $this->hasMany(Ticket::class, 'duplicate_of_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(TicketHistory::class)->orderBy('created_at');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(TicketReply::class)->orderBy('created_at');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function survey(): HasOne
    {
        return $this->hasOne(Survey::class);
    }

    /** Tiket yang ditandai tinjau ulang dari survei dan belum ditinjau petugas. */
    public function scopeNeedsReview($query)
    {
        return $query->whereNotNull('review_requested_at')->whereNull('reviewed_at');
    }

    public function needsReview(): bool
    {
        return $this->review_requested_at !== null && $this->reviewed_at === null;
    }

    /** NIK pelapor yang disamarkan untuk tampilan publik. */
    public function maskedNik(): ?string
    {
        return Nik::mask($this->reporter_nik);
    }

    /** Tiket sudah melewati tenggat SLA. */
    public function isOverdue(): bool
    {
        return $this->sla_due_at !== null
            && $this->status instanceof TicketStatus
            && $this->status->slaRunning()
            && $this->sla_due_at->isPast();
    }

    /** Ditunda dan perkiraan tanggal dilanjutkan sudah lewat. */
    public function isPauseOverdue(): bool
    {
        return $this->status === TicketStatus::Ditunda
            && $this->resume_eta !== null
            && $this->resume_eta->lt(now('Asia/Jakarta')->startOfDay());
    }

    public function scopePausedOverdue($query)
    {
        return $query->where('status', TicketStatus::Ditunda->value)
            ->whereNotNull('resume_eta')
            ->where('resume_eta', '<', now('Asia/Jakarta')->toDateString());
    }

    public function scopePublic($query)
    {
        return $query->where('is_internal', false);
    }

    public function scopeInternal($query)
    {
        return $query->where('is_internal', true);
    }

    /**
     * Batasi query sesuai peran (SEC-07): super admin penuh, admin kawasan
     * hanya wilayah tugasnya, warga hanya tiket miliknya.
     *
     * A-05: admin kawasan TANPA region_id tidak melihat tiket apa pun
     * (sebelumnya `where region_id = null` tidak terduga perilakunya).
     */
    /** Tiket yang disposisi terakhirnya dikembalikan unit dan belum didisposisikan ulang. */
    public function scopeReturnedByUnit($query)
    {
        return $query->whereNull('unit_id')->whereExists(fn ($q) => $q->from('ticket_dispositions as d')
            ->whereColumn('d.ticket_id', 'tickets.id')
            ->where('d.status', TicketDisposition::STATUS_RETURNED)
            ->whereRaw('d.id = (select max(d2.id) from ticket_dispositions d2 where d2.ticket_id = tickets.id)'));
    }

    /** Tiket yang disposisinya masih menunggu diterima unit. */
    public function scopeAwaitingAcceptance($query)
    {
        return $query->whereExists(fn ($q) => $q->from('ticket_dispositions as d')
            ->whereColumn('d.ticket_id', 'tickets.id')
            ->where('d.status', TicketDisposition::STATUS_WAITING));
    }

    public function scopeVisibleTo($query, User $user)
    {
        // Admin: tiket publik menurut fitur "Manajemen Tiket", tiket internal
        // menurut fitur "Tiket Internal" (31-10-2026: wilayah berasal dari
        // pengaduan, bukan dari kawasan tugas admin).
        if ($user->isAdmin()) {
            $public = $user->canFeature(Feature::Tiket);
            $internal = $user->canFeature(Feature::TiketInternal);

            $query = match (true) {
                $public && $internal => $query,
                $public => $query->where('is_internal', false),
                $internal => $query->where('is_internal', true),
                default => $query->whereRaw('1 = 0'),
            };

            // Cakupan "unit": hanya tiket yang didisposisikan ke unitnya
            // (+ sub-unit). Tiket belum didisposisi tetap di antrean petugas layanan.
            $unitIds = FeatureAccess::ticketUnitIds($user);

            return $unitIds === null ? $query : $query->whereIn('unit_id', $unitIds);
        }

        return $query->where('reporter_id', $user->id);
    }
}
