<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Catatan setiap impor ekspor chat WhatsApp ke sebuah percakapan. */
class WhatsAppImport extends Model
{
    protected $table = 'whatsapp_imports';

    protected $fillable = ['conversation_id', 'user_id', 'file_name', 'citizen_name', 'added', 'skipped', 'first_at', 'last_at', 'swapped_at'];

    protected function casts(): array
    {
        return [
            'first_at' => 'datetime',
            'last_at' => 'datetime',
            'swapped_at' => 'datetime',
            'added' => 'integer',
            'skipped' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(ChatConversation::class);
    }
}
