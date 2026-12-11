<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\KnowledgeArticle;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Services\NotificationService;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;

/**
 * Pengingat artikel terbit yang lewat tanggal tinjau ulang (harian).
 *
 * Setiap artikel diingatkan sekali per tanggal tinjau: ke penulisnya bila
 * masih aktif, selain itu ke semua peninjau (fitur Terbitkan Pengetahuan).
 * Satu penerima mendapat satu notifikasi berisi jumlah artikelnya.
 */
class KnowledgeReviewReminderCommand extends Command
{
    protected $signature = 'sigap:pengingat-tinjau-pengetahuan';

    protected $description = 'Ingatkan penulis atas artikel Basis Pengetahuan yang lewat tanggal tinjau ulang';

    public function handle(NotificationService $notifications): int
    {
        $due = KnowledgeArticle::query()->dueForReviewReminder()->with('author')->orderBy('review_at')->get();
        if ($due->isEmpty()) {
            $this->line('0 artikel lewat tanggal tinjau ulang.');

            return self::SUCCESS;
        }

        $reviewers = null;
        /** @var array<int, array{user: User, articles: Collection<int, KnowledgeArticle>}> $byRecipient */
        $byRecipient = [];
        foreach ($due as $article) {
            $recipients = $article->author?->is_active
                ? collect([$article->author])
                : ($reviewers ??= $this->reviewers());
            foreach ($recipients as $user) {
                $byRecipient[$user->id] ??= ['user' => $user, 'articles' => collect()];
                $byRecipient[$user->id]['articles']->push($article);
            }
        }

        foreach ($byRecipient as ['user' => $user, 'articles' => $articles]) {
            $first = $articles->first();
            $body = $articles->count() === 1
                ? "Artikel \"{$first->title}\" lewat tanggal tinjau ulang. Periksa apakah isinya masih sesuai sumber, lalu perbarui tanggal tinjaunya."
                : "{$articles->count()} artikel lewat tanggal tinjau ulang, antara lain \"{$first->title}\". Periksa apakah isinya masih sesuai sumber, lalu perbarui tanggal tinjaunya.";
            $notifications->notify([
                'event' => 'pengetahuan',
                'subject' => '[Contact Center] Artikel perlu ditinjau ulang',
                'title' => 'Artikel perlu ditinjau ulang',
                'body' => $body,
                'message' => $body,
                'cta_url' => $articles->count() === 1 ? "/admin/pengetahuan?edit={$first->id}" : '/admin/pengetahuan',
                'cta_label' => 'Buka Basis Pengetahuan',
            ], $user);
        }

        KnowledgeArticle::query()->whereKey($due->modelKeys())->update(['review_reminded_at' => now()]);
        $this->line("{$due->count()} artikel lewat tanggal tinjau ulang.");

        return self::SUCCESS;
    }

    /** @return Collection<int, User> */
    private function reviewers(): Collection
    {
        return User::query()
            ->where('is_active', true)
            ->whereIn('role', UserRole::adminValues())
            ->with('workUnit')
            ->get()
            ->filter(fn (User $u) => $u->canFeature(Feature::TerbitkanPengetahuan, Level::Kelola))
            ->values();
    }
}
