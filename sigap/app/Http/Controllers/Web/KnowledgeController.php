<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ChatMessage;
use App\Models\KnowledgeArticle;
use App\Models\KnowledgePassage;
use App\Models\KnowledgeSource;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\Knowledge\Retrieval\KnowledgeRetriever;
use App\Services\AuditService;
use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Basis Pengetahuan (panel admin): sumber satu-satunya jawaban asisten AI.
 *
 * Aturan dua orang: pemegang fitur Basis Pengetahuan (Kelola) menulis &
 * mengusulkan artikel, tetapi hanya peninjau (fitur Terbitkan Pengetahuan)
 * yang dapat MENERBITKAN (artikel terbit langsung dipakai AI). Suntingan
 * penulis tanpa hak terbit atas artikel terbit mengembalikannya ke status
 * "ditinjau" sampai disetujui lagi.
 */
class KnowledgeController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly KnowledgeRetriever $retriever,
        private readonly NotificationService $notifications,
    ) {}

    public function index(Request $request): Response
    {
        $this->requireFeature(Feature::Pengetahuan, Level::Lihat);

        $articles = KnowledgeArticle::query()->with('author:id,name')->latest('updated_at')->get();

        return Inertia::render('admin/pengetahuan', [
            'articles' => $articles->map(fn (KnowledgeArticle $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'body' => $a->body,
                'category' => $a->category,
                'keywords' => $a->keywords,
                'source' => $a->source,
                'source_ref' => $a->source_ref,
                'source_url' => $a->source_url,
                'status' => $a->status,
                'review_at' => $a->review_at?->toDateString(),
                ...$a->legalBasisRow(),
                'review_overdue' => $a->isOverdueForReview(),
                'review_note' => $a->review_note,
                'used_count' => $a->used_count,
                'helpful_rate' => $this->helpfulRate($a),
                'from_document' => $a->knowledge_document_id !== null,
                'author' => $a->author?->name,
                'updated_at' => $a->updated_at?->toIso8601String(),
            ]),
            'stats' => [
                'terbit' => $articles->where('status', KnowledgeArticle::STATUS_PUBLISHED)->count(),
                'ditinjau' => $articles->where('status', KnowledgeArticle::STATUS_REVIEW)->count(),
                'draf' => $articles->where('status', KnowledgeArticle::STATUS_DRAFT)->count(),
                'lewat_tinjau' => $articles->filter(fn (KnowledgeArticle $a) => $a->status === KnowledgeArticle::STATUS_PUBLISHED && $a->isOverdueForReview())->count(),
                'sumber_menunggu' => KnowledgeSource::query()->awaitingApproval()->count(),
            ],
            'categories' => $articles->pluck('category')->filter()->unique()->sort()->values(),
            'unanswered' => $this->unanswered(),
            'probe' => $this->probe((string) $request->query('uji', '')),
            'can_publish' => $request->user()->canFeature(Feature::TerbitkanPengetahuan, Level::Kelola),
            'can_edit' => $request->user()->canFeature(Feature::Pengetahuan, Level::Kelola),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Pengetahuan, Level::Kelola);

        $data = $this->validated($request);
        $requested = $data['status'];
        $data['status'] = $this->allowedStatus($request->user(), $requested);

        $article = KnowledgeArticle::create($data + ['created_by' => $request->user()->id, 'updated_by' => $request->user()->id]);

        $this->audit->safe('knowledge.created', $article, "Artikel \"{$article->title}\" dibuat ({$article->status}).");

        return back()->with('success', $this->savedMessage($article->status, $requested));
    }

    public function update(Request $request, KnowledgeArticle $article): RedirectResponse
    {
        $this->requireFeature(Feature::Pengetahuan, Level::Kelola);

        $data = $this->validated($request);
        $requested = $data['status'];
        $data['status'] = $this->allowedStatus($request->user(), $requested);

        // Catatan peninjau tetap tampil sampai artikel diajukan lagi.
        $note = $data['status'] === KnowledgeArticle::STATUS_DRAFT ? $article->review_note : null;
        $article->update($data + ['updated_by' => $request->user()->id, 'review_note' => $note]);

        $this->audit->safe('knowledge.updated', $article, "Artikel \"{$article->title}\" diperbarui ({$article->status}).");

        return back()->with('success', $this->savedMessage($article->status, $requested));
    }

    /**
     * GET /admin/pengetahuan/tinjau — tinjau artikel "ditinjau" satu per satu
     * (peninjau): artikel + tautan sumber, lalu Terbitkan / Kembalikan ke
     * draf / Lewati. Artikel berikutnya langsung tampil. Sumber Resmi baru
     * yang menunggu persetujuan ikut ditampilkan.
     */
    public function review(Request $request): Response
    {
        $this->requireFeature(Feature::TerbitkanPengetahuan, Level::Kelola);

        $skipped = collect(explode(',', (string) $request->query('lewati', '')))->map(fn ($id) => (int) $id)->filter()->values();
        $queue = KnowledgeArticle::query()->where('status', KnowledgeArticle::STATUS_REVIEW);
        $article = (clone $queue)->whereNotIn('id', $skipped)->orderBy('id')->first();

        return Inertia::render('admin/pengetahuan-tinjau', [
            'article' => $article ? [
                'id' => $article->id,
                'title' => $article->title,
                'body' => $article->body,
                'category' => $article->category,
                'keywords' => $article->keywords,
                'source' => $article->source,
                'source_ref' => $article->source_ref,
                'source_url' => $article->source_url,
                'from_document' => $article->knowledge_document_id !== null,
            ] : null,
            'remaining' => (clone $queue)->count(),
            'skipped' => $skipped,
            'sources' => KnowledgeSource::query()->awaitingApproval()->orderBy('id')->limit(20)->get()
                ->map(fn (KnowledgeSource $s) => [
                    'id' => $s->id,
                    'jenis' => $s->kind,
                    'nama' => $s->name,
                    'url' => $s->isSite() ? $s->url : null,
                    'status' => $s->status,
                    'jumlah_kutipan' => $s->passages_count,
                    'contoh' => $s->passages()->limit(2)->pluck('body')->map(fn (string $b) => Str::limit(preg_replace('/\s+/u', ' ', $b), 220))->all(),
                ])->values(),
        ]);
    }

    /**
     * POST /admin/pengetahuan/{article}/kembalikan — tidak lolos tinjauan,
     * kembali ke draf. Hanya dari status "ditinjau". Catatannya disimpan di
     * artikel dan dikirim ke penulis.
     */
    public function reject(Request $request, KnowledgeArticle $article): RedirectResponse
    {
        $this->requireFeature(Feature::TerbitkanPengetahuan, Level::Kelola);
        $data = $request->validate(['catatan' => ['nullable', 'string', 'max:500']]);

        if ($article->status !== KnowledgeArticle::STATUS_REVIEW) {
            return back()->with('error', 'Hanya artikel yang menunggu tinjauan yang dapat dikembalikan.');
        }

        $note = filled($data['catatan'] ?? null) ? trim($data['catatan']) : null;
        $writers = $this->writers($article, $request->user());
        $article->update(['status' => KnowledgeArticle::STATUS_DRAFT, 'updated_by' => $request->user()->id, 'review_note' => $note]);
        $this->audit->safe('knowledge.rejected', $article, "Artikel \"{$article->title}\" dikembalikan ke draf.".($note ? " Catatan: {$note}" : ''));

        $body = "Artikel \"{$article->title}\" dikembalikan ke draf oleh {$request->user()->name}.".($note ? " Catatan: {$note}" : '');
        $this->notifications->notify([
            'event' => 'pengetahuan',
            'subject' => '[Contact Center] Artikel perlu diperbaiki',
            'title' => 'Artikel perlu diperbaiki',
            'body' => $body,
            'message' => $body,
            'cta_url' => "/admin/pengetahuan?edit={$article->id}",
            'cta_label' => 'Buka artikel',
        ], $writers);

        return back()->with('success', 'Artikel dikembalikan ke draf. Penulis sudah diberi tahu.');
    }

    /** Persetujuan cepat peninjau atas artikel yang menunggu tinjauan. */
    public function publish(Request $request, KnowledgeArticle $article): RedirectResponse
    {
        $this->requireFeature(Feature::TerbitkanPengetahuan, Level::Kelola);

        if ($article->status !== KnowledgeArticle::STATUS_REVIEW) {
            return back()->with('error', 'Hanya artikel yang menunggu tinjauan yang dapat diterbitkan dari sini.');
        }

        $article->update(['status' => KnowledgeArticle::STATUS_PUBLISHED, 'updated_by' => $request->user()->id, 'review_note' => null]);

        $this->audit->safe('knowledge.published', $article, "Artikel \"{$article->title}\" diterbitkan.");

        return back()->with('success', 'Artikel terbit dan langsung dipakai asisten AI.');
    }

    public function destroy(KnowledgeArticle $article): RedirectResponse
    {
        $this->requireFeature(Feature::TerbitkanPengetahuan, Level::Kelola);

        $article->delete();

        $this->audit->safe('knowledge.deleted', null, "Artikel \"{$article->title}\" dihapus.");

        return back()->with('success', 'Artikel dihapus.');
    }

    public const LEGAL_BASIS_MESSAGES = ['diganti_oleh.required_if' => 'Isi peraturan pengganti bila status dasarnya "diganti".'];

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'min:10', 'max:'.KnowledgeArticle::MAX_BODY],
            'category' => ['nullable', 'string', 'max:100'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'source' => ['nullable', 'string', 'max:255'],
            'source_ref' => ['nullable', 'string', 'max:100'],
            'source_url' => ['nullable', 'url:https,http', 'max:500'],
            'status' => ['required', Rule::in(KnowledgeArticle::STATUSES)],
            'review_at' => ['nullable', 'date'],
            ...KnowledgeArticle::legalBasisRules(),
        ], self::LEGAL_BASIS_MESSAGES);
    }

    /**
     * Penulis & penyunting terakhir artikel (selain peninjau sendiri) yang
     * masih aktif.
     *
     * @return Collection<int, User>
     */
    private function writers(KnowledgeArticle $article, User $reviewer): Collection
    {
        return User::query()
            ->whereKey(array_filter([$article->created_by, $article->updated_by]))
            ->whereKeyNot($reviewer->id)
            ->where('is_active', true)
            ->get();
    }

    /** Tanpa hak terbit: permintaan "terbit" menjadi "ditinjau". */
    private function allowedStatus(User $user, string $requested): string
    {
        return $requested === KnowledgeArticle::STATUS_PUBLISHED && ! $user->canFeature(Feature::TerbitkanPengetahuan, Level::Kelola)
            ? KnowledgeArticle::STATUS_REVIEW
            : $requested;
    }

    private function savedMessage(string $saved, string $requested): string
    {
        return $saved !== $requested
            ? 'Artikel disimpan dan menunggu persetujuan peninjau sebelum dipakai AI.'
            : ($saved === KnowledgeArticle::STATUS_PUBLISHED ? 'Artikel terbit dan langsung dipakai asisten AI.' : 'Artikel disimpan.');
    }

    /**
     * Pertanyaan warga 30 hari terakhir yang tidak menemukan sumber (sudah
     * disamarkan saat disimpan), dikelompokkan & diurutkan dari yang tersering.
     *
     * @return list<array{question: string, count: int, last_at: string|null}>
     */
    private function unanswered(): array
    {
        return ChatMessage::query()
            ->where('sender_type', 'ai')
            ->where('created_at', '>=', now()->subDays(30))
            ->latest('id')
            ->limit(500)
            ->get(['meta', 'created_at'])
            ->filter(fn (ChatMessage $m) => $m->kind() === 'tidak_tahu' && filled($m->meta['pertanyaan'] ?? null))
            ->groupBy(fn (ChatMessage $m) => mb_strtolower(trim($m->meta['pertanyaan'])))
            ->map(fn ($group) => [
                'question' => $group->first()->meta['pertanyaan'],
                'count' => $group->count(),
                'last_at' => $group->first()->created_at?->toIso8601String(),
            ])
            ->sortByDesc('count')
            ->take(10)
            ->values()
            ->all();
    }

    /**
     * Uji pencarian: artikel terbit mana yang akan dikirim ke AI untuk
     * pertanyaan ini, beserta skornya. Membantu petugas menilai apakah
     * artikel perlu kata kunci tambahan.
     *
     * Kutipan Sumber Resmi yang ikut dikirim ditampilkan terpisah.
     *
     * @return array{question: string, results: list<array{id: int, title: string, score: float, coverage: int}>, passages: list<array{id: int, title: string, source: string|null, source_id: int|null}>}|null
     */
    private function probe(string $question): ?array
    {
        $question = trim(mb_substr($question, 0, 300));
        if ($question === '') {
            return null;
        }

        return [
            'question' => $question,
            'results' => collect($this->retriever->rank($question))
                ->take(5)
                ->map(fn (array $hit) => [
                    'id' => $hit['article']->id,
                    'title' => $hit['article']->title,
                    'score' => $hit['score'],
                    'coverage' => (int) round($hit['coverage'] * 100),
                ])
                ->all(),
            'passages' => $this->retriever->passages($question)
                ->map(fn (KnowledgePassage $p) => [
                    'id' => $p->id,
                    'title' => $p->displayTitle(),
                    'source' => $p->label(),
                    'source_id' => $p->knowledge_source_id,
                ])
                ->all(),
        ];
    }

    private function helpfulRate(KnowledgeArticle $a): ?int
    {
        $total = $a->helpful_count + $a->unhelpful_count;

        return $total > 0 ? (int) round($a->helpful_count / $total * 100) : null;
    }
}
