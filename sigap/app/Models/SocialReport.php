<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Aduan dari media sosial Kementerian beserta tindak lanjutnya.
 *
 * @property int $id
 * @property string $platform
 * @property string $account
 * @property string|null $post_url
 * @property Carbon $posted_at
 * @property string $title
 * @property string $content
 * @property string $action
 * @property int|null $ticket_id
 * @property int|null $portal_id
 * @property string|null $action_note
 * @property string|null $screenshot_path
 */
class SocialReport extends Model
{
    public const PLATFORMS = [
        'instagram' => 'Instagram',
        'x' => 'X / Twitter',
        'facebook' => 'Facebook',
        'tiktok' => 'TikTok',
    ];

    public const ACTION_TIKET = 'tiket';

    public const ACTION_RUJUK = 'rujuk';

    public const ACTION_DIJAWAB = 'dijawab';

    public const ACTIONS = [
        self::ACTION_TIKET => 'Jadi tiket',
        self::ACTION_RUJUK => 'Dirujuk ke portal',
        self::ACTION_DIJAWAB => 'Dijawab di media sosial',
    ];

    protected $fillable = [
        'platform', 'account', 'post_url', 'posted_at', 'title', 'content', 'category_id', 'province', 'location',
        'reporter_name', 'reporter_phone', 'screenshot_path', 'action', 'ticket_id', 'portal_id', 'action_note', 'recorded_by',
    ];

    protected function casts(): array
    {
        return ['posted_at' => 'datetime'];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }

    public function portal(): BelongsTo
    {
        return $this->belongsTo(Portal::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
