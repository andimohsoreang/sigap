<?php

namespace App\Modules\Assistant;

use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Modules\ContactCenter\ServiceHours;
use Illuminate\Support\Str;

/**
 * Teruskan percakapan dari TARA ke petugas. Di luar jam layanan, warga diberi
 * nomor referensi dan diminta meninggalkan kontak.
 */
final class Handoff
{
    public function __construct(
        private readonly ChatService $chat,
        private readonly ServiceHours $hours,
    ) {}

    /**
     * @param  string|null  $notice  pemberitahuan (teks jadi) sebelum pesan serah
     * @param  bool  $urgent  krisis: tersambung ke petugas juga di luar jam layanan bila ada petugas yang Sedang Melayani
     * @return list<ChatMessage>
     */
    public function to(ChatConversation $conversation, string $reason, ?string $summary = null, ?string $notice = null, bool $urgent = false): array
    {
        if (! $conversation->isWithAssistant()) {
            return [];
        }

        $messages = [];
        if ($notice !== null) {
            $messages[] = $this->chat->send($conversation, $notice, 'system', null, ['kind' => 'info']);
        }

        $conversation->forceFill([
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'handoff_at' => now(),
            'handoff_reason' => $reason,
            'ai_summary' => $summary ?? $this->fallbackSummary($conversation),
            'reference' => $conversation->reference ?? $this->chat->newReference(),
        ])->save();

        $reference = $conversation->reference;

        $open = $this->hours->isOpen()
            || ($urgent && User::query()->where('is_active', true)->where('is_serving', true)->exists());

        $messages[] = $open
            ? $this->chat->send($conversation, AssistantText::get('diteruskan'), 'system', null, [
                'kind' => 'diteruskan',
                'referensi' => $reference,
            ])
            : $this->chat->send($conversation, AssistantText::get('minta_kontak', ['jam' => $this->hours->label(), 'referensi' => $reference]), 'system', null, [
                'kind' => 'minta_kontak',
                'referensi' => $reference,
            ]);

        $this->chat->notifyStaff($conversation);

        return $messages;
    }

    private function fallbackSummary(ChatConversation $conversation): string
    {
        $last = $conversation->messages()->getQuery()
            ->whereIn('sender_type', ['user', 'guest'])
            ->reorder('id', 'desc')
            ->value('body');

        return 'Warga menulis: '.Str::limit((string) $last, 300);
    }
}
