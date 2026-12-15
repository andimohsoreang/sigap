<?php

namespace App\Console\Commands;

use App\Modules\ContactCenter\ChatService;
use Illuminate\Console\Command;

/** Dijadwalkan tiap menit: petugas diingatkan bila warganya belum membalas. */
class CitizenWaitingCommand extends Command
{
    protected $signature = 'cc:warga-belum-membalas';

    protected $description = 'Ingatkan petugas atas percakapan yang warganya belum membalas';

    public function handle(ChatService $chat): int
    {
        $this->line($chat->alertUnanswered().' percakapan diingatkan ke petugasnya.');

        return self::SUCCESS;
    }
}
