<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Aduan yang masuk lewat media sosial Kementerian (Instagram, X, Facebook,
 * TikTok). Menggantikan rekap spreadsheet manual: setiap postingan dicatat
 * beserta tindak lanjutnya, jadi tiket, dirujuk ke portal, atau dijawab
 * langsung di media sosial.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('social_reports', function (Blueprint $table) {
            $table->id();
            $table->string('platform', 20);
            $table->string('account', 120);
            $table->string('post_url', 500)->nullable();
            $table->dateTime('posted_at');
            $table->string('title', 255);
            $table->text('content');
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('province', 60)->nullable();
            $table->string('location', 150)->nullable();
            $table->string('reporter_name', 150)->nullable();
            $table->string('reporter_phone', 30)->nullable();
            $table->string('screenshot_path')->nullable();
            $table->string('action', 20);
            $table->foreignId('ticket_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('portal_id')->nullable()->constrained()->nullOnDelete();
            $table->text('action_note')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['posted_at']);
            $table->index(['platform', 'posted_at']);
            $table->index(['action']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_reports');
    }
};
