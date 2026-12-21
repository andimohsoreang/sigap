<?php

namespace App\Modules\WhatsApp\Jobs;

use App\Models\ChatConversation;
use App\Modules\Ai\AiContext;
use App\Modules\Ai\AiGateway;
use App\Modules\Ai\AiTask;
use App\Modules\Assistant\Assistant;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Str;

/**
 * Ringkasan AI untuk chat WhatsApp yang baru diimpor. Ringkasan hanya usulan
 * untuk petugas; data pribadi disamarkan AiGateway sebelum dikirim.
 */
class SummarizeWhatsAppChat implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 2;

    public int $timeout = 120;

    public function __construct(public int $conversationId) {}

    public function handle(AiGateway $gateway): void
    {
        $conversation = ChatConversation::query()->find($this->conversationId);
        if ($conversation === null) {
            return;
        }

        $messages = $conversation->messages()->getQuery()
            ->whereIn('sender_type', ['user', 'guest', 'admin'])
            ->reorder('created_at', 'desc')
            ->limit(80)
            ->get(['sender_type', 'body'])
            ->reverse()
            ->values();
        if ($messages->isEmpty()) {
            return;
        }

        $summary = null;
        if (Assistant::enabled()) {
            $result = $gateway->run(AiTask::RingkasChat, [
                'chat' => $messages->map(fn ($m) => [
                    'dari' => $m->sender_type === 'admin' ? 'PETUGAS' : 'WARGA',
                    'isi' => Str::limit((string) $m->body, 600),
                ])->all(),
            ], AiContext::conversation($conversation->id));
            if ($result->isOk()) {
                $summary = trim((string) ($result->data['ringkasan'] ?? ''));
                $next = trim((string) ($result->data['lanjutan'] ?? ''));
                if ($summary !== '' && $next !== '') {
                    $summary .= ' Langkah berikutnya: '.$next;
                }
            }
        }

        // Tanpa AI: cuplikan pesan warga terakhir agar petugas tetap punya gambaran.
        if ($summary === null || $summary === '') {
            $last = $messages->whereIn('sender_type', ['user', 'guest'])->last();
            $summary = 'Warga menulis di WhatsApp: '.Str::limit((string) $last?->body, 300);
        }

        $conversation->forceFill(['ai_summary' => Str::limit($summary, 1500)])->saveQuietly();
    }
}
