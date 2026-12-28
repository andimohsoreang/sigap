<?php

namespace App\Models;

use App\Modules\Access\FeatureAccess;
use App\Modules\ContactCenter\ReferenceCode;
use App\Services\ChatAttachmentService;
use App\Support\TicketFilters;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Percakapan live chat.
 *
 * Retensi (D-01): percakapan TAMU (tanpa akun) yang tidak aktif lebih dari
 * 180 hari dihapus oleh `model:prune` (pesan ikut terhapus via cascade).
 */
class ChatConversation extends Model
{
    public const CHANNEL_WEB = 'web';

    public const CHANNEL_WHATSAPP = 'whatsapp';

    use Prunable;

    /** Ditangani asisten AI (contact center). */
    public const HANDLED_AI = 'ai';

    /** Ditangani petugas (live chat lama, atau setelah diteruskan AI). */
    public const HANDLED_STAFF = 'petugas';

    /** Hasil akhir percakapan → label untuk panel petugas & dashboard. */
    public const OUTCOMES = [
        'terjawab_ai' => 'Terjawab AI',
        'terjawab_petugas' => 'Terjawab petugas',
        'tiket' => 'Jadi tiket',
        'lapor' => 'Diarahkan ke SP4N-LAPOR!',
        'wbs' => 'Diarahkan ke Inspektorat',
        'rujuk_portal' => 'Dirujuk ke portal',
        'tidak_selesai' => 'Tidak selesai',
        'tidak_dibalas' => 'Ditutup: warga tidak membalas',
        'diakhiri_warga' => 'Diakhiri warga',
    ];

    protected $fillable = [
        'user_id',
        'guest_token',
        'channel',
        'wa_number',
        'wa_hash',
        'kode',
        'wa_imported_at',
        'wa_verified_at',
        'reporter_profile',
        'guest_name',
        'province',
        'location',
        'subject',
        'last_message_at',
        'unread_admin',
        'unread_user',
        'handled_by',
        'handoff_at',
        'handoff_reason',
        'crisis_type',
        'crisis_flagged_at',
        'crisis_acknowledged_at',
        'data_verified_at',
        'ai_summary',
        'reference',
        'contact',
        'resume_contact',
        'reopened_at',
        'assigned_to',
        'outcome',
        'closed_at',
        'closed_by',
        'ticket_id',
        'suggested_portal',
        'waiting_citizen_since',
        'citizen_nudged_at',
        'staff_alerted_at',
        'close_note',
    ];

    protected function casts(): array
    {
        return [
            'last_message_at' => 'datetime',
            'unread_admin' => 'integer',
            'unread_user' => 'integer',
            'handoff_at' => 'datetime',
            'crisis_flagged_at' => 'datetime',
            'crisis_acknowledged_at' => 'datetime',
            'ai_pending_at' => 'datetime',
            'data_verified_at' => 'datetime',
            'closed_at' => 'datetime',
            // Kontak warga (WhatsApp/surel) = data pribadi: disimpan terenkripsi.
            'contact' => 'encrypted',
            // Kontak untuk "Lanjutkan chat dari HP lain"; tidak dikosongkan saat dibuka lagi.
            'resume_contact' => 'encrypted',
            // Nomor WhatsApp warga (kanal WhatsApp): data pribadi, terenkripsi.
            'wa_number' => 'encrypted',
            'wa_imported_at' => 'datetime',
            'wa_verified_at' => 'datetime',
            'reg_expires_at' => 'datetime',
            'reg_used_at' => 'datetime',
            // Biodata dari halaman pendaftaran pelapor (memuat NIK): terenkripsi.
            'reporter_profile' => 'encrypted:array',
            'reopened_at' => 'datetime',
            'waiting_citizen_since' => 'datetime',
            'citizen_nudged_at' => 'datetime',
            'staff_alerted_at' => 'datetime',
            // Catatan serah terima saat diteruskan ke petugas lain (internal).
            'handover_at' => 'datetime',
            'auto_assigned_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Kode rujukan pendek (CC-XXXX) untuk setiap percakapan baru.
        static::creating(function (ChatConversation $conversation) {
            if (empty($conversation->kode)) {
                $conversation->kode = ReferenceCode::generate();
            }
        });
    }

    public function isWhatsApp(): bool
    {
        return $this->channel === self::CHANNEL_WHATSAPP;
    }

    public function isWithAssistant(): bool
    {
        return $this->handled_by === self::HANDLED_AI;
    }

    public function isClosed(): bool
    {
        return $this->closed_at !== null;
    }

    /**
     * Tiket percakapan ini masih berjalan. Selama itu percakapan tetap terbuka
     * dan dipegang petugas; baru ditutup saat tiketnya selesai atau ditolak.
     */
    public function hasOpenTicket(): bool
    {
        return $this->ticket_id !== null && $this->ticket?->status?->isOpen() === true;
    }

    /** Percakapan yang tiketnya masih berjalan. */
    /**
     * Percakapan yang boleh tampil di Pesan Masuk admin ini. Admin bercakupan
     * semua tiket (petugas layanan, super admin) melihat semua; admin bercakupan
     * unit hanya melihat percakapan yang tiketnya sudah didisposisikan ke unitnya.
     * Chat warga yang baru masuk selalu ditangani petugas layanan lebih dulu.
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        $ids = FeatureAccess::ticketUnitIds($user);

        return $ids === null ? $query : $query->whereHas('ticket', fn ($t) => $t->whereIn('unit_id', $ids));
    }

    public function scopeWithOpenTicket(Builder $query): Builder
    {
        return $query->whereHas('ticket', fn ($t) => $t->whereIn('status', TicketFilters::openStatuses()));
    }

    public function referrals(): HasMany
    {
        return $this->hasMany(Referral::class, 'conversation_id');
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    /** Petugas yang membuat link pendaftaran pelapor terakhir. */
    public function registrationCreator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reg_created_by');
    }

    /** @return HasMany<WhatsAppImport, $this> */
    public function whatsappImports(): HasMany
    {
        return $this->hasMany(WhatsAppImport::class, 'conversation_id')->latest('id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ChatMessage::class, 'conversation_id')->orderBy('created_at');
    }

    /** Nama penanya untuk ditampilkan ke petugas. */
    /** Petugas yang meneruskan percakapan ini (catatan serah terima). */
    public function handoverBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handover_by');
    }

    public function participantName(): string
    {
        return $this->user?->name ?? $this->guest_name ?? 'Tamu';
    }

    /**
     * Percakapan terbuka yang menunggu petugas, paling lama menunggu dulu.
     *
     * @return list<array{id: int, nama: string, cuplikan: string|null, sejak: string|null}>
     */
    public static function waitingForStaff(int $limit = 5): array
    {
        return static::query()
            ->with('user:id,name')
            ->whereNull('closed_at')
            ->where('handled_by', self::HANDLED_STAFF)
            ->where(fn ($q) => $q->whereNotNull('handoff_at')->orWhere('unread_admin', '>', 0))
            // Bertiket dan sudah dipegang petugas unit: bukan antrean petugas layanan lagi.
            ->where(fn ($q) => $q
                ->whereDoesntHave('ticket', fn ($t) => $t->whereIn('status', TicketFilters::openStatuses()))
                ->orWhere(fn ($w) => $w->where('unread_admin', '>', 0)->whereHas('ticket', fn ($t) => $t->whereNull('assignee_id'))))
            ->orderByRaw('COALESCE(handoff_at, last_message_at) asc')
            ->limit($limit)
            ->get()
            ->map(fn (self $c) => [
                'id' => $c->id,
                'nama' => $c->participantName(),
                'cuplikan' => $c->ai_summary,
                'sejak' => ($c->handoff_at ?? $c->last_message_at)?->toIso8601String(),
            ])
            ->all();
    }

    /** Jumlah pesan belum dibaca petugas di seluruh percakapan (badge sidebar). */
    public static function unreadForAdmins(?User $viewer = null): int
    {
        return (int) static::query()->when($viewer, fn ($q) => $q->visibleTo($viewer))->sum('unread_admin');
    }

    /** Lampiran percakapan ikut dihapus saat retensi (D-01). */
    protected function pruning(): void
    {
        app(ChatAttachmentService::class)->deleteConversation($this->id);
    }

    public function prunable(): Builder
    {
        $cutoff = now()->subDays(180);

        return static::query()
            ->whereNull('user_id')
            ->where(fn ($q) => $q
                ->where('last_message_at', '<', $cutoff)
                ->orWhere(fn ($q) => $q->whereNull('last_message_at')->where('created_at', '<', $cutoff)));
    }
}
