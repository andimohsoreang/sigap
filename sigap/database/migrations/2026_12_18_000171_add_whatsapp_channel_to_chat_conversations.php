<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Kanal WhatsApp manual: warga chat ke satu nomor WhatsApp Contact Center,
 * petugas mengekspor chat dari HP lalu mengimpornya ke percakapan ini.
 *
 * - kode         : kode rujukan pendek (CC-XXXX) yang ditulis di pesan WA,
 *                  link pendaftaran, dan konfirmasi warga.
 * - wa_number    : nomor WhatsApp warga (data pribadi, terenkripsi; dicari
 *                  lewat wa_hash HMAC).
 * - wa_imported_at / wa_verified_at : impor terakhir & konfirmasi nomor.
 * - reg_*        : link pendaftaran data pelapor sekali pakai (token disimpan
 *                  sebagai hash) dan kode konfirmasi balik lewat WhatsApp.
 * - reporter_profile : biodata dari halaman pendaftaran (terenkripsi).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->string('channel', 20)->default('web')->after('guest_token');
            $table->string('kode', 12)->nullable()->unique()->after('channel');
            $table->text('wa_number')->nullable()->after('kode');
            $table->string('wa_hash', 64)->nullable()->after('wa_number');
            $table->timestamp('wa_imported_at')->nullable()->after('wa_hash');
            $table->timestamp('wa_verified_at')->nullable()->after('wa_imported_at');
            $table->string('reg_token_hash', 64)->nullable()->unique()->after('wa_verified_at');
            $table->timestamp('reg_expires_at')->nullable()->after('reg_token_hash');
            $table->timestamp('reg_used_at')->nullable()->after('reg_expires_at');
            $table->string('reg_confirm_code', 8)->nullable()->after('reg_used_at');
            $table->foreignId('reg_created_by')->nullable()->after('reg_confirm_code')->constrained('users')->nullOnDelete();
            $table->text('reporter_profile')->nullable()->after('reg_created_by');
            $table->index(['channel', 'wa_hash']);
        });

        Schema::table('chat_messages', function (Blueprint $table) {
            // Kunci pesan hasil impor WhatsApp: impor ulang tidak menggandakan pesan.
            $table->string('wa_key', 40)->nullable()->after('feedback');
            $table->unique(['conversation_id', 'wa_key']);
        });

        Schema::create('whatsapp_imports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('file_name', 200)->nullable();
            $table->unsignedInteger('added')->default(0);
            $table->unsignedInteger('skipped')->default(0);
            $table->timestamp('first_at')->nullable();
            $table->timestamp('last_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_imports');
        Schema::table('chat_messages', function (Blueprint $table) {
            $table->dropUnique(['conversation_id', 'wa_key']);
            $table->dropColumn('wa_key');
        });
        Schema::table('chat_conversations', function (Blueprint $table) {
            $table->dropIndex(['channel', 'wa_hash']);
            $table->dropUnique(['kode']);
            $table->dropUnique(['reg_token_hash']);
            $table->dropConstrainedForeignId('reg_created_by');
            $table->dropColumn(['channel', 'wa_number', 'wa_hash', 'wa_imported_at', 'wa_verified_at', 'reg_token_hash', 'reg_expires_at', 'reg_used_at', 'reg_confirm_code', 'reporter_profile', 'kode']);
        });
    }
};
