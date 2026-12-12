<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Laporan WBS (whistleblowing). Sengaja di tabel sendiri, terpisah dari
 * `tickets`: tidak ada kueri tiket, Matriks, statistik, API, atau asisten AI
 * yang menyentuh tabel ini (docs/SPEC-WBS.md §2).
 *
 * Identitas pelapor (`pelapor_*`) disimpan terenkripsi, karena itu bertipe
 * text. Kode akses pelapor hanya disimpan sebagai hash.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wbs_reports', function (Blueprint $table) {
            $table->id();
            $table->string('nomor', 20)->unique();
            $table->string('kode_hash');
            $table->string('jenis_pelanggaran', 40);
            $table->string('judul', 150);
            $table->text('uraian');
            $table->string('terlapor_nama', 150);
            $table->string('terlapor_jabatan', 150)->nullable();
            $table->string('terlapor_unit', 150)->nullable();
            $table->string('pihak_lain', 500)->nullable();
            $table->date('waktu_kejadian')->nullable();
            $table->string('waktu_keterangan', 150)->nullable();
            $table->string('provinsi', 60)->nullable();
            $table->string('lokasi', 255);
            $table->string('masih_berlangsung', 12)->nullable();
            $table->unsignedBigInteger('nilai_kerugian')->nullable();
            $table->text('saksi')->nullable();
            $table->string('sudah_dilaporkan', 500)->nullable();
            $table->text('keterangan_bukti')->nullable();
            $table->boolean('anonim')->default(false);
            $table->text('pelapor_nama')->nullable();
            $table->text('pelapor_nik')->nullable();
            $table->text('pelapor_email')->nullable();
            $table->text('pelapor_telepon')->nullable();
            $table->string('pelapor_status', 20)->nullable();
            $table->string('status', 24)->default('diterima');
            $table->string('hasil', 20)->nullable();
            $table->string('sumber', 20)->default('web');
            $table->foreignId('dicatat_oleh')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('penelaah_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('pelapor_pesan_at')->nullable();
            $table->timestamp('petugas_baca_at')->nullable();
            $table->timestamp('ditutup_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at']);
            $table->index('jenis_pelanggaran');
        });

        Schema::create('wbs_events', function (Blueprint $table) {
            $table->id();
            // Laporan WBS tidak dapat dihapus dari panel; restrict menjaga riwayatnya.
            $table->foreignId('wbs_report_id')->constrained('wbs_reports')->restrictOnDelete();
            $table->string('jenis', 20);
            $table->string('status_dari', 24)->nullable();
            $table->string('status_ke', 24)->nullable();
            $table->text('isi')->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable();

            $table->index(['wbs_report_id', 'id']);
        });

        Schema::create('wbs_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wbs_report_id')->constrained('wbs_reports')->restrictOnDelete();
            $table->foreignId('wbs_event_id')->nullable()->constrained('wbs_events')->nullOnDelete();
            $table->string('path');
            $table->string('nama_asli');
            $table->string('mime', 100);
            $table->unsignedBigInteger('ukuran');
            $table->timestamps();

            $table->index(['wbs_report_id', 'wbs_event_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wbs_attachments');
        Schema::dropIfExists('wbs_events');
        Schema::dropIfExists('wbs_reports');
    }
};
