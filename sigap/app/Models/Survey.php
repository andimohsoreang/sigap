<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Survey extends Model
{
    /**
     * Versi 1: bintang 1–5 (lama). Versi 2: kuesioner skala 1–4 aspek buatan
     * sendiri. Versi 3: 9 unsur SKM Permenpan RB 14/2017 (SurveyQuestionnaire).
     */
    protected $fillable = [
        'ticket_id',
        'version',
        'rating',
        'comment',
        'answers',
        'overall',
        'resolved',
        'reuse',
        'good_feedback',
        'improve_feedback',
        'age_group',
        'gender',
        'education',
        'occupation',
        'skm_index',
    ];

    protected $attributes = [
        'version' => 1,
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'rating' => 'integer',
            'answers' => 'array',
            'overall' => 'integer',
            'reuse' => 'integer',
            'skm_index' => 'decimal:2',
        ];
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }
}
