<?php

namespace App\Modules\Assistant;

use App\Events\ChatUnreadChanged;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\ContactCenter\CrisisDetector;
use App\Services\AuditService;
use App\Services\NotificationService;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Alert krisis (bencana alam, kejahatan, ancaman nyawa): percakapan ditandai
 * KRITIS, TARA berhenti menjawab dan langsung meneruskan ke petugas, lalu
 * semua petugas layanan menerima alert sampai salah satunya menangani.
 */
final class CrisisAlert
{
    public function __construct(
        private readonly Handoff $handoff,
        private readonly NotificationService $notifications,
        private readonly AuditService $audit,
    ) {}

    /**
     * Periksa pesan warga. Bila krisis, kembalikan pesan sistem hasil
     * penerusan (bisa kosong bila percakapan sudah dipegang petugas);
     * null bila pesan ini bukan krisis.
     *
     * @return list<ChatMessage>|null
     */
    public function inspect(ChatConversation $conversation, ChatMessage $message): ?array
    {
        $type = CrisisDetector::detect($message->body);
        if ($type === null) {
            return null;
        }

        $first = $conversation->crisis_flagged_at === null;
        $conversation->forceFill([
            'crisis_type' => $type,
            'crisis_flagged_at' => $conversation->crisis_flagged_at ?? now(),
            // Pesan krisis baru setelah ditangani: alert menyala lagi.
            'crisis_acknowledged_at' => null,
        ])->save();

        $replies = $conversation->isWithAssistant()
            ? $this->handoff->to(
                $conversation,
                'darurat',
                CrisisDetector::label($type).': '.Str::limit((string) $message->body, 280),
                urgent: true,
            )
            : [];

        if ($first) {
            $this->audit->safe('chat.crisis_flagged', $conversation, 'Percakapan '.($conversation->reference ?? "#{$conversation->id}").' ditandai KRITIS ('.CrisisDetector::label($type).').');
        }
        $this->alertStaff($conversation, $type, (string) $message->body);
        rescue(fn () => event(new ChatUnreadChanged($conversation->id)), report: false);

        return $replies;
    }

    /** Petugas menangani atau menyatakan bukan krisis: alert padam. */
    public function acknowledge(ChatConversation $conversation, User $actor, bool $notCrisis = false): void
    {
        $conversation->forceFill($notCrisis
            ? ['crisis_type' => null, 'crisis_flagged_at' => null, 'crisis_acknowledged_at' => null]
            : ['crisis_acknowledged_at' => now()])->save();

        $this->audit->safe(
            $notCrisis ? 'chat.crisis_cleared' : 'chat.crisis_acknowledged',
            $conversation,
            $notCrisis
                ? "{$actor->name} menandai percakapan #{$conversation->id} bukan krisis."
                : "{$actor->name} menangani alert krisis percakapan #{$conversation->id}.",
        );
        rescue(fn () => event(new ChatUnreadChanged($conversation->id)), report: false);
    }

    /**
     * Alert yang masih menyala, untuk banner panel petugas layanan.
     *
     * @return list<array{id: int, nama: string, jenis: string, sejak: string|null, url: string}>
     */
    public static function open(User $viewer): array
    {
        if (FeatureAccess::ticketUnitIds($viewer) !== null || ! $viewer->canFeature(Feature::PesanMasuk, Level::Lihat)) {
            return [];
        }

        return ChatConversation::query()
            ->whereNotNull('crisis_flagged_at')
            ->whereNull('crisis_acknowledged_at')
            ->whereNull('closed_at')
            ->latest('crisis_flagged_at')
            ->limit(5)
            ->get()
            ->map(fn (ChatConversation $c) => [
                'id' => $c->id,
                'nama' => $c->participantName(),
                'jenis' => (string) CrisisDetector::label($c->crisis_type),
                'sejak' => $c->crisis_flagged_at?->toIso8601String(),
                'url' => "/admin/chat?tab=semua&conversation={$c->id}",
            ])
            ->values()
            ->all();
    }

    private function alertStaff(ChatConversation $conversation, string $type, string $body): void
    {
        $name = $conversation->participantName();
        $label = CrisisDetector::label($type);
        $text = "{$name}: ".Str::limit($body, 160);

        try {
            $this->notifications->notify([
                'event' => 'krisis',
                'nomor' => $conversation->reference ?? "#{$conversation->id}",
                'subject' => "[Contact Center] ALERT KRISIS: {$label}",
                'title' => "ALERT KRISIS: {$label}",
                'body' => $text,
                'message' => $text,
                'cta_url' => "/admin/chat?tab=semua&conversation={$conversation->id}",
                'cta_label' => 'Tangani sekarang',
                'meta' => ['krisis' => $type],
            ], $this->recipients());
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** @return Collection<int, User> */
    private function recipients(): Collection
    {
        return User::query()
            ->where('is_active', true)
            ->get()
            ->filter(fn (User $u) => $u->isAdmin() && $u->canFeature(Feature::PesanMasuk, Level::Kelola) && FeatureAccess::ticketUnitIds($u) === null)
            ->values();
    }
}
