<?php

namespace App\Modules\Access;

use Illuminate\Support\Facades\DB;

/**
 * Jejak kerja akun admin. Semua kolom yang menunjuk ke `users` memakai
 * `nullOnDelete`, jadi menghapus admin yang sudah bekerja membuat tiket,
 * balasan, rujukan, dan log tercatat "tanpa nama". Admin seperti itu hanya
 * boleh dinonaktifkan.
 */
final class AdminFootprint
{
    /** @var array<string, list<array{0: string, 1: string}>> jenis jejak => [tabel, kolom] */
    private const COLUMNS = [
        'tiket' => [
            ['tickets', 'assignee_id'], ['tickets', 'reporter_id'], ['tickets', 'reviewed_by'],
            ['ticket_replies', 'author_id'], ['ticket_histories', 'actor_id'],
            ['ticket_dispositions', 'assigned_by'], ['ticket_dispositions', 'accepted_by'], ['ticket_dispositions', 'closed_by'],
        ],
        'chat' => [
            ['chat_conversations', 'assigned_to'], ['chat_conversations', 'closed_by'], ['chat_messages', 'sender_id'],
        ],
        'rujukan' => [
            ['referrals', 'assigned_to'], ['referrals', 'closed_by'], ['referrals', 'created_by'], ['referral_events', 'user_id'],
        ],
        'laporan WBS' => [
            ['wbs_reports', 'dicatat_oleh'], ['wbs_reports', 'penelaah_id'], ['wbs_events', 'user_id'],
        ],
        'basis pengetahuan' => [
            ['knowledge_articles', 'created_by'], ['knowledge_articles', 'updated_by'],
            ['knowledge_documents', 'uploaded_by'], ['knowledge_sources', 'created_by'],
        ],
        'akun warga' => [
            ['account_activations', 'created_by'], ['users', 'registered_by'],
        ],
        'log aktivitas' => [
            ['activity_logs', 'user_id'],
        ],
    ];

    /**
     * Alasan tiap admin tidak boleh dihapus; admin tanpa entri aman dihapus.
     *
     * @param  list<int>  $userIds
     * @return array<int, string>
     */
    public static function blockers(array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }

        $kinds = [];
        foreach (self::COLUMNS as $kind => $columns) {
            foreach ($columns as [$table, $column]) {
                $found = DB::table($table)->whereIn($column, $userIds)->distinct()->pluck($column);
                foreach ($found as $id) {
                    $kinds[(int) $id][$kind] = true;
                }
            }
        }

        $reasons = [];
        foreach ($kinds as $id => $set) {
            $list = array_keys($set);
            $last = array_pop($list);
            $reasons[$id] = 'sudah punya riwayat '.($list === [] ? $last : implode(', ', $list).' dan '.$last);
        }

        return $reasons;
    }
}
