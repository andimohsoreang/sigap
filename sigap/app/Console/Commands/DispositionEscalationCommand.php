<?php

namespace App\Console\Commands;

use App\Services\DispositionEscalation;
use Illuminate\Console\Command;

/** Eskalasi disposisi yang belum diterima unit (dijadwalkan tiap 15 menit). */
class DispositionEscalationCommand extends Command
{
    protected $signature = 'cc:eskalasi-disposisi';

    protected $description = 'Ingatkan unit dan teruskan ke Super Admin bila disposisi belum diterima';

    public function handle(DispositionEscalation $escalation): int
    {
        $done = $escalation->run();
        $this->line("Tahap 1: {$done['tahap1']} disposisi, tahap 2: {$done['tahap2']} disposisi.");

        return self::SUCCESS;
    }
}
