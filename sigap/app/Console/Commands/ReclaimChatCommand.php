<?php

namespace App\Console\Commands;

use App\Modules\ContactCenter\HandoverService;
use Illuminate\Console\Command;

/** Dijadwalkan tiap menit: chat hasil pembagian otomatis yang belum dibalas dipindahkan. */
class ReclaimChatCommand extends Command
{
    protected $signature = 'cc:ambil-kembali';

    protected $description = 'Pindahkan percakapan yang belum dibalas petugas penerima pembagian otomatis';

    public function handle(HandoverService $handover): int
    {
        $this->line($handover->reclaimUnanswered().' percakapan dipindahkan atau dikembalikan ke antrean.');

        return self::SUCCESS;
    }
}
