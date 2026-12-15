<?php

use Database\Seeders\PortalSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Alur verifikasi + disposisi dari Pesan Masuk: percakapan tetap terbuka
 * selama tiketnya berjalan, rujukan menempel ke tiket, warga mengisi data per
 * jenis laporan di chat, dan petugas diingatkan bila warga belum membalas.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            // Portal yang disarankan asisten; keputusan tetap di petugas.
            $table->string('suggested_portal', 40)->nullable();
            // Pesan petugas terakhir yang belum dibalas warga.
            $table->timestamp('waiting_citizen_since')->nullable()->index();
            $table->timestamp('citizen_nudged_at')->nullable();
            $table->timestamp('staff_alerted_at')->nullable();
            $table->text('close_note')->nullable();
        });

        Schema::table('referrals', function (Blueprint $table) {
            $table->foreignId('ticket_id')->nullable()->constrained('tickets')->nullOnDelete();
            $table->string('report_type', 150)->nullable();
        });

        Schema::table('portals', function (Blueprint $table) {
            $table->text('report_types')->nullable();
        });

        // Isian awal untuk portal bawaan; suntingan admin sesudahnya tidak disentuh.
        foreach ((new PortalSeeder)->portals() as $portal) {
            if (isset($portal['report_types'])) {
                DB::table('portals')->where('code', $portal['code'])->whereNull('report_types')->update(['report_types' => $portal['report_types']]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('portals', fn (Blueprint $table) => $table->dropColumn('report_types'));
        Schema::table('referrals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('ticket_id');
            $table->dropColumn('report_type');
        });
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropIndex(['waiting_citizen_since']);
            $table->dropColumn(['suggested_portal', 'waiting_citizen_since', 'citizen_nudged_at', 'staff_alerted_at', 'close_note']);
        });
    }
};
