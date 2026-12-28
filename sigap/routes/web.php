<?php

use App\Http\Controllers\Web\Admin\TourController;
use App\Http\Controllers\Web\Admin\WbsController as AdminWbsController;
use App\Http\Controllers\Web\AdminController;
use App\Http\Controllers\Web\AiHealthController;
use App\Http\Controllers\Web\AktivasiAkunController;
use App\Http\Controllers\Web\ChatController;
use App\Http\Controllers\Web\ContactCenterController;
use App\Http\Controllers\Web\DaftarController;
use App\Http\Controllers\Web\DispositionController;
use App\Http\Controllers\Web\KnowledgeController;
use App\Http\Controllers\Web\KnowledgeDocumentController;
use App\Http\Controllers\Web\KnowledgeSourceController;
use App\Http\Controllers\Web\LupaSandiController;
use App\Http\Controllers\Web\MasukController;
use App\Http\Controllers\Web\NotifikasiController;
use App\Http\Controllers\Web\PengaduanFormController;
use App\Http\Controllers\Web\PortalController;
use App\Http\Controllers\Web\PublicController;
use App\Http\Controllers\Web\PushSubscriptionController;
use App\Http\Controllers\Web\QuickReplyController;
use App\Http\Controllers\Web\ReferralController;
use App\Http\Controllers\Web\ReferralPublicController;
use App\Http\Controllers\Web\ReporterDataController;
use App\Http\Controllers\Web\SocialReportController;
use App\Http\Controllers\Web\TurController;
use App\Http\Controllers\Web\UnitController;
use App\Http\Controllers\Web\VerifikasiEmailController;
use App\Http\Controllers\Web\WargaPortalController;
use App\Http\Controllers\Web\WbsController;
use App\Http\Controllers\Web\WhatsAppController;
use App\Models\LatihanHasil;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Contact Center — Rute Web Publik (Inertia)
|--------------------------------------------------------------------------
| Tampilan lama dipertahankan; data dilayani Service yang sama dengan API.
*/

// Beranda utama: contact center TARA, semua dimulai dari chat (keputusan 29 Okt 2026).
Route::get('/', [PublicController::class, 'home'])->name('home');
// Tampilan beranda lama sudah dihapus; alamat lamanya diarahkan ke beranda
// agar tautan yang sudah tersebar tidak 404.
Route::redirect('/beranda-baru', '/', 301);
Route::redirect('/beranda-lama', '/', 301);
Route::redirect('/beranda-standar', '/', 301);
Route::redirect('/beranda-absol', '/', 301);
// Panduan lengkap pengaduan & penanganan tiket.
Route::get('/panduan', [PublicController::class, 'guide'])->name('panduan');
// Halaman Data dipindah ke dashboard admin; tautan lama diarahkan ke Beranda.
Route::redirect('/tentang', '/', 301);
Route::get('/katalog', [PublicController::class, 'catalog'])->name('katalog');
// Halaman Kantor & Balai kini menjadi isi Katalog Pelayanan.
Route::redirect('/katalog/kantor-balai', '/katalog', 301);
Route::get('/peta', [PublicController::class, 'map'])->name('peta');
// Lacak tiket publik dibatasi limiter 'lookup' (anti-enumerasi nomor tiket).
// Pendaftaran data pelapor untuk warga yang mengadu lewat WhatsApp (link sekali pakai).
Route::get('/data-pelapor/{token}', [ReporterDataController::class, 'form'])->where('token', '[A-Za-z0-9]{20,80}')->middleware('throttle:lookup')->name('data-pelapor');
Route::post('/data-pelapor/{token}', [ReporterDataController::class, 'submit'])->where('token', '[A-Za-z0-9]{20,80}')->middleware('throttle:akun')->name('data-pelapor.store');
Route::get('/lacak', [PublicController::class, 'track'])->middleware('throttle:lookup')->name('lacak');
Route::get('/lacak/{ticket}', [PublicController::class, 'track'])
    ->where('ticket', '[A-Za-z0-9-]{1,32}')
    ->middleware('throttle:lookup')
    ->name('lacak.show');
Route::get('/lacak/{ticket}/survei', [PublicController::class, 'survey'])
    ->where('ticket', '[A-Za-z0-9-]{1,32}')
    ->middleware('throttle:lookup')
    ->name('lacak.survei.form');
Route::post('/lacak/survei', [PublicController::class, 'storeSurvey'])->middleware(['throttle:lookup', 'throttle:pengaduan'])->name('lacak.survei');
Route::get('/pedoman-layanan', [PublicController::class, 'guidelines'])->name('pedoman');
Route::get('/syarat-ketentuan', [PublicController::class, 'terms'])->name('syarat');
Route::get('/kebijakan-privasi', [PublicController::class, 'privacy'])->name('privasi');
Route::get('/tentang-kami', [PublicController::class, 'aboutUs'])->name('tentang-kami');
// Formulir Pengaduan masyarakat bisa ditutup (bawaan: lewat Chat TARA).
Route::get('/pengaduan/baru', [PengaduanFormController::class, 'create'])->middleware('formulir.pengaduan')->name('pengaduan');
Route::post('/pengaduan/baru', [PengaduanFormController::class, 'store'])->middleware(['formulir.pengaduan', 'throttle:pengaduan'])->name('pengaduan.store');
Route::get('/pengaduan/internal', [PengaduanFormController::class, 'createInternal'])->name('pengaduan.internal');
Route::post('/pengaduan/internal', [PengaduanFormController::class, 'storeInternal'])->middleware('throttle:pengaduan')->name('pengaduan.internal.store');

// Laporan WBS (whistleblowing): formulir, tanda terima sekali tampil, dan
// Pantau Laporan dengan nomor + kode akses (docs/SPEC-WBS.md).
Route::get('/wbs', [WbsController::class, 'create'])->name('wbs.form');
// Mengirim laporan WBS wajib dari akun warga; tamu diajak masuk atau daftar dulu.
Route::post('/wbs', [WbsController::class, 'store'])->middleware(['auth', 'role:warga', 'throttle:pengaduan'])->name('wbs.store');
Route::get('/wbs/terkirim', [WbsController::class, 'terkirim'])->name('wbs.terkirim');
Route::get('/wbs/pantau', [WbsController::class, 'pantau'])->name('wbs.pantau');
Route::post('/wbs/pantau', [WbsController::class, 'masuk'])->middleware('throttle:lookup')->name('wbs.pantau.masuk');
Route::post('/wbs/pantau/akun', [WbsController::class, 'masukAkun'])->middleware(['auth', 'role:warga', 'throttle:lookup'])->name('wbs.pantau.akun');
Route::post('/wbs/pantau/pesan', [WbsController::class, 'pesan'])->middleware('throttle:pengaduan')->name('wbs.pantau.pesan');
Route::post('/wbs/pantau/keluar', [WbsController::class, 'keluar'])->name('wbs.pantau.keluar');

// Alias path lama (04 Okt 2026) — jangan sampai tautan lama 404.
Route::redirect('/lacak-tiket', '/lacak', 301);
Route::post('/lacak-tiket/survei', [PublicController::class, 'storeSurvey'])->middleware(['throttle:lookup', 'throttle:pengaduan'])->name('lacak.survei.legacy');
Route::redirect('/pengaduan', '/pengaduan/baru', 301);
Route::post('/pengaduan', [PengaduanFormController::class, 'store'])->middleware(['formulir.pengaduan', 'throttle:pengaduan'])->name('pengaduan.store.legacy');

// Login/keluar (NIK/username + kata sandi), daftar akun warga & lupa sandi.
// Aktivasi akun yang didaftarkan petugas dari chat (tautan sekali pakai).
// Berkas resmi yang dirujuk jawaban asisten AI (hanya yang ditandai boleh ditampilkan).
Route::get('/sumber/berkas/{source}', [KnowledgeSourceController::class, 'publicFile'])->middleware('throttle:lookup')->name('sumber.berkas');
Route::get('/aktivasi/{token}', [AktivasiAkunController::class, 'show'])->middleware('throttle:lookup')->name('aktivasi.show');
Route::post('/aktivasi/{token}', [AktivasiAkunController::class, 'store'])->middleware('throttle:akun')->name('aktivasi.store');

Route::middleware('guest')->group(function () {
    Route::get('/masuk', [MasukController::class, 'create'])->name('masuk');
    // A-01: login web dibatasi limiter 'login' (identifier+IP & per IP).
    Route::post('/masuk', [MasukController::class, 'store'])->middleware('throttle:login')->name('masuk.store');

    Route::get('/daftar', [DaftarController::class, 'create'])->name('daftar');
    Route::post('/daftar', [DaftarController::class, 'store'])->middleware('throttle:akun')->name('daftar.store');

    Route::get('/lupa-sandi', [LupaSandiController::class, 'create'])->name('password.request');
    Route::post('/lupa-sandi', [LupaSandiController::class, 'store'])->middleware('throttle:akun')->name('password.email');
    Route::get('/atur-ulang-sandi/{token}', [LupaSandiController::class, 'edit'])->name('password.reset');
    Route::post('/atur-ulang-sandi', [LupaSandiController::class, 'update'])->middleware('throttle:akun')->name('password.store');
});
Route::post('/keluar', [MasukController::class, 'destroy'])->middleware('auth')->name('keluar');

// Verifikasi surel akun warga (nama rute bawaan Laravel dipakai middleware `verified`).
Route::middleware('auth')->group(function () {
    Route::get('/verifikasi-email', [VerifikasiEmailController::class, 'notice'])->name('verification.notice');
    Route::get('/verifikasi-email/{id}/{hash}', [VerifikasiEmailController::class, 'verify'])
        ->middleware(['signed', 'throttle:6,1'])
        ->name('verification.verify');
    Route::post('/verifikasi-email/kirim-ulang', [VerifikasiEmailController::class, 'resend'])->middleware('throttle:akun')->name('verification.send');
    Route::post('/verifikasi-email/ganti', [VerifikasiEmailController::class, 'changeEmail'])->middleware('throttle:akun')->name('verification.change');
});

// Tur interaktif: progres pengguna yang masuk (tamu menyimpan di peramban). SPEC-TUR §5.
Route::post('/tur/{kode}', [TurController::class, 'simpan'])
    ->where('kode', '[A-Z]-[A-Z0-9-]{2,36}')
    ->middleware(['auth', 'throttle:60,1'])
    ->name('tur.simpan');

// Live chat publik & warga (PRD D5 — Reverb, fallback polling).
// Tamu wajib mengisi nama dulu (POST /chat/mulai); warga login memakai akunnya.
Route::get('/chat/pesan', [ChatController::class, 'index'])->middleware('throttle:chat-baca')->name('chat.index');
Route::get('/chat/belum-dibaca', [ChatController::class, 'unread'])->middleware('throttle:chat-baca')->name('chat.unread');
Route::post('/chat/mulai', [ChatController::class, 'start'])->middleware('throttle:chat-mulai')->name('chat.start');
Route::post('/chat/pesan', [ChatController::class, 'store'])->middleware('throttle:chat')->name('chat.store');
// Contact center (asisten AI): minta petugas, tinggalkan kontak, nilai jawaban.
Route::post('/chat/mengetik', [ChatController::class, 'typing'])->middleware('throttle:chat-ketik')->name('chat.typing');
Route::post('/chat/petugas', [ChatController::class, 'handoff'])->middleware('throttle:chat')->name('chat.handoff');
Route::post('/chat/kontak', [ChatController::class, 'contact'])->middleware('throttle:chat')->name('chat.contact');
Route::post('/chat/lampiran', [ChatController::class, 'uploadAttachment'])->middleware('throttle:chat-lampiran')->name('chat.attachment');
Route::get('/chat/lampiran/{message}', [ChatController::class, 'showAttachment'])->whereNumber('message')->middleware('throttle:chat-baca')->name('chat.attachment.show');
// Data yang diminta portal rujukan, diisi warga di kartu chat.
Route::post('/chat/rujukan/{message}/isian', [ChatController::class, 'referralForm'])->whereNumber('message')->middleware('throttle:chat')->name('chat.referral-form');
Route::post('/chat/akhiri', [ChatController::class, 'end'])->middleware('throttle:chat')->name('chat.end');
Route::get('/chat/transkrip', [ChatController::class, 'transcript'])->middleware('throttle:chat-baca')->name('chat.transcript');
Route::post('/chat/lanjutkan', [ChatController::class, 'resume'])->middleware('throttle:akun')->name('chat.resume');
// Halaman chat layar penuh (Chat TARA).
Route::get('/chat', [ChatController::class, 'page'])->name('chat.page');
Route::post('/chat/kepuasan/{message}', [ChatController::class, 'satisfaction'])->whereNumber('message')->middleware('throttle:chat')->name('chat.satisfaction');
Route::post('/chat/pesan/{message}/nilai', [ChatController::class, 'feedback'])->whereNumber('message')->middleware('throttle:chat')->name('chat.feedback');

// Pengantar rujukan portal (tanpa login; token acak di URL).
Route::get('/rujukan/{token}', [ReferralPublicController::class, 'show'])->middleware('throttle:lookup')->name('rujukan.show');
Route::post('/rujukan/{token}/buka', [ReferralPublicController::class, 'open'])->middleware('throttle:lookup')->name('rujukan.open');
Route::post('/rujukan/{token}/berhasil', [ReferralPublicController::class, 'confirm'])->middleware('throttle:chat')->name('rujukan.confirm');
Route::post('/rujukan/{token}/bantuan', [ReferralPublicController::class, 'help'])->middleware('throttle:chat')->name('rujukan.help');

// Panel Admin — khusus peran admin_kawasan & super_admin.
Route::middleware(['auth', 'role:admin_kawasan,super_admin'])->prefix('admin')->group(function () {
    Route::get('/', [AdminController::class, 'matriks'])->name('admin.dashboard');
    Route::get('/matriks', [AdminController::class, 'matriks'])->name('admin.matriks');
    Route::get('/matriks/rekap.csv', [AdminController::class, 'matriksCsv'])->name('admin.matriks.rekap');
    Route::get('/matriks/rekap.xlsx', [AdminController::class, 'matriksXlsx'])->name('admin.matriks.rekap-xlsx');
    Route::get('/matriks/data-pelapor.csv', [AdminController::class, 'matriksDemografiCsv'])->name('admin.matriks.data-pelapor');
    Route::post('/notifikasi/dibaca', [NotifikasiController::class, 'markRead'])->name('admin.notifikasi.dibaca');
    Route::delete('/notifikasi', [NotifikasiController::class, 'destroyAll'])->name('admin.notifikasi.hapus-semua');
    Route::delete('/notifikasi/{id}', [NotifikasiController::class, 'destroy'])->whereUuid('id')->name('admin.notifikasi.hapus');
    // Web Push: notifikasi tetap muncul walau tab ditutup (per perangkat).
    Route::post('/push/langganan', [PushSubscriptionController::class, 'store'])->middleware('throttle:30,1')->name('admin.push.simpan');
    Route::delete('/push/langganan', [PushSubscriptionController::class, 'destroy'])->middleware('throttle:30,1')->name('admin.push.hapus');

    Route::get('/tiket', [AdminController::class, 'tickets'])->name('admin.tiket');
    Route::get('/tiket/{ticket:ticket_no}', [AdminController::class, 'showTicket'])->name('admin.tiket.show');
    Route::get('/tiket/{ticket:ticket_no}/lampiran', [AdminController::class, 'attachment'])->name('admin.tiket.lampiran');
    Route::post('/tiket/{ticket:ticket_no}/status', [AdminController::class, 'updateStatus'])->name('admin.tiket.status');
    Route::post('/tiket/{ticket:ticket_no}/tanggapan', [AdminController::class, 'reply'])->name('admin.tiket.reply');
    Route::post('/tiket/{ticket:ticket_no}/tinjau-ulang', [AdminController::class, 'markReviewed'])->name('admin.tiket.tinjau');
    // Aduan duplikat: tautkan ke tiket induk, atau lepas tautannya.
    Route::post('/tiket/{ticket:ticket_no}/duplikat', [AdminController::class, 'linkDuplicate'])->name('admin.tiket.duplikat');
    Route::delete('/tiket/{ticket:ticket_no}/duplikat', [AdminController::class, 'unlinkDuplicate'])->name('admin.tiket.duplikat.lepas');

    // TECH-SPEC §5: rute kanonik `/admin/tiket-internal`; `/admin/internal` = alias lama.
    Route::get('/tiket-internal', [AdminController::class, 'internal'])->name('admin.tiket-internal');
    Route::redirect('/internal', '/admin/tiket-internal', 301);

    Route::get('/input-manual', [AdminController::class, 'inputManualForm'])->name('admin.input-manual');
    Route::post('/input-manual', [AdminController::class, 'storeManual'])->name('admin.input-manual.store');

    // Pengaduan Media Sosial (Humas): rekap, catat, tangkapan layar, unduh CSV.
    Route::get('/medsos', [SocialReportController::class, 'index'])->name('admin.medsos');
    Route::get('/medsos/baru', [SocialReportController::class, 'create'])->name('admin.medsos.baru');
    Route::post('/medsos', [SocialReportController::class, 'store'])->name('admin.medsos.store');
    Route::get('/medsos/unduh', [SocialReportController::class, 'export'])->name('admin.medsos.unduh');
    Route::get('/medsos/{report}/tangkapan', [SocialReportController::class, 'screenshot'])->name('admin.medsos.tangkapan');

    Route::get('/chat', [AdminController::class, 'chat'])->name('admin.chat');
    Route::post('/chat/{conversation}/krisis', [ContactCenterController::class, 'crisis'])->name('admin.chat.krisis');
    Route::post('/chat/{conversation}/balas', [AdminController::class, 'sendChat'])->name('admin.chat.reply');
    Route::post('/chat/{conversation}/baca', [AdminController::class, 'readChat'])->name('admin.chat.read');
    Route::get('/chat/belum-dibaca', [AdminController::class, 'chatUnread'])->name('admin.chat.unread');
    // Balasan cepat (dipakai bersama semua petugas).
    Route::post('/chat/balasan-cepat', [QuickReplyController::class, 'store'])->name('admin.chat.balasan-cepat.store');
    Route::post('/chat/balasan-cepat/urutan', [QuickReplyController::class, 'reorder'])->name('admin.chat.balasan-cepat.urutan');
    Route::put('/chat/balasan-cepat/{quickReply}', [QuickReplyController::class, 'update'])->name('admin.chat.balasan-cepat.update');
    Route::delete('/chat/balasan-cepat/{quickReply}', [QuickReplyController::class, 'destroy'])->name('admin.chat.balasan-cepat.destroy');
    Route::post('/chat/{conversation}/ambil', [ContactCenterController::class, 'take'])->name('admin.chat.take');
    Route::post('/chat/{conversation}/teruskan', [ContactCenterController::class, 'transfer'])->name('admin.chat.teruskan');
    // Status petugas: Sedang Melayani / Istirahat.
    Route::post('/status-layanan', [ContactCenterController::class, 'serving'])->name('admin.status-layanan');
    Route::get('/petugas-layanan', [ContactCenterController::class, 'staff'])->name('admin.petugas-layanan');
    // Detak petugas: penanda "sedang membuka percakapan" + dasar pembagian otomatis.
    Route::post('/kehadiran', [ContactCenterController::class, 'presence'])->middleware('throttle:30,1')->name('admin.kehadiran');
    Route::post('/chat/{conversation}/tutup', [ContactCenterController::class, 'close'])->name('admin.chat.close');
    Route::post('/chat/{conversation}/ingatkan', [ContactCenterController::class, 'nudge'])->name('admin.chat.ingatkan');
    Route::post('/chat/{conversation}/tutup-tanpa-balasan', [ContactCenterController::class, 'closeUnanswered'])->name('admin.chat.tutup-tanpa-balasan');
    // Kanal WhatsApp manual: catat percakapan, impor ekspor chat, link pendaftaran pelapor.
    Route::post('/chat/whatsapp', [WhatsAppController::class, 'store'])->name('admin.chat.whatsapp');
    Route::post('/chat/{conversation}/whatsapp/pratinjau', [WhatsAppController::class, 'preview'])->middleware('throttle:30,1')->name('admin.chat.whatsapp.pratinjau');
    Route::post('/chat/{conversation}/whatsapp/impor', [WhatsAppController::class, 'import'])->middleware('throttle:30,1')->name('admin.chat.whatsapp.impor');
    Route::post('/chat/{conversation}/whatsapp/tukar', [WhatsAppController::class, 'correctImport'])->middleware('throttle:10,1')->name('admin.chat.whatsapp.tukar');
    Route::post('/chat/{conversation}/pendaftaran', [WhatsAppController::class, 'registrationLink'])->name('admin.chat.pendaftaran');
    Route::delete('/chat/{conversation}/pendaftaran', [WhatsAppController::class, 'cancelRegistration'])->name('admin.chat.pendaftaran.batal');
    Route::post('/chat/{conversation}/pendaftaran/verifikasi', [WhatsAppController::class, 'verify'])->name('admin.chat.pendaftaran.verifikasi');
    Route::get('/chat/{conversation}/saran-tiket', [AdminController::class, 'ticketSuggestion'])->name('admin.chat.saran-tiket');
    // Daftarkan akun warga dari percakapan (tautan buat kata sandi dikirim ke chat).
    Route::post('/chat/{conversation}/akun', [ContactCenterController::class, 'register'])->name('admin.chat.akun');
    // Kartu data pelapor & lampiran chat.
    Route::post('/chat/{conversation}/data-pelapor', [ContactCenterController::class, 'requestReporterData'])->name('admin.chat.data-pelapor');
    Route::get('/chat/lampiran/{message}', [ContactCenterController::class, 'attachment'])->whereNumber('message')->name('admin.chat.lampiran');
    Route::post('/chat/{conversation}/akun/pulihkan', [ContactCenterController::class, 'recover'])->name('admin.chat.akun.pulihkan');
    Route::post('/chat/{conversation}/akun/kirim-ulang', [ContactCenterController::class, 'resendActivation'])->name('admin.chat.akun.ulang');

    // Laporan WBS: khusus pemegang fitur `wbs` (dijaga di controller; Super
    // Admin tidak otomatis memegangnya). Sengaja tanpa rute hapus.
    Route::get('/wbs', [AdminWbsController::class, 'index'])->name('admin.wbs');
    Route::get('/wbs/baru', [AdminWbsController::class, 'create'])->name('admin.wbs.baru');
    Route::post('/wbs', [AdminWbsController::class, 'store'])->name('admin.wbs.store');
    Route::prefix('/wbs/{nomor}')->where(['nomor' => '[Ww][Bb][Ss]-[0-9]{6}-[A-Za-z0-9]{6}'])->group(function () {
        Route::get('/', [AdminWbsController::class, 'show'])->name('admin.wbs.show');
        Route::post('/status', [AdminWbsController::class, 'updateStatus'])->name('admin.wbs.status');
        Route::post('/pesan', [AdminWbsController::class, 'message'])->name('admin.wbs.pesan');
        Route::post('/penelaah', [AdminWbsController::class, 'assign'])->name('admin.wbs.penelaah');
        Route::get('/bukti/{attachment}', [AdminWbsController::class, 'attachment'])->whereNumber('attachment')->name('admin.wbs.bukti');
    });

    // Rujukan portal: penanggung jawab mendampingi warga sampai berhasil.
    Route::get('/rujukan', [ReferralController::class, 'index'])->name('admin.rujukan');
    Route::post('/rujukan/{referral}/catatan', [ReferralController::class, 'note'])->name('admin.rujukan.catatan');
    Route::post('/rujukan/{referral}/pesan', [ReferralController::class, 'message'])->name('admin.rujukan.pesan');
    Route::post('/rujukan/{referral}/berhasil', [ReferralController::class, 'confirm'])->name('admin.rujukan.berhasil');
    Route::post('/rujukan/{referral}/alihkan', [ReferralController::class, 'reassign'])->name('admin.rujukan.alihkan');
    Route::post('/rujukan/{referral}/tutup', [ReferralController::class, 'close'])->name('admin.rujukan.tutup');

    // Katalog Portal Kementerian (tujuan rujukan).
    Route::get('/portal', [PortalController::class, 'index'])->name('admin.portal');
    Route::post('/portal', [PortalController::class, 'store'])->name('admin.portal.store');
    Route::put('/portal/{portal}', [PortalController::class, 'update'])->name('admin.portal.update');
    Route::delete('/portal/{portal}', [PortalController::class, 'destroy'])->whereNumber('portal')->name('admin.portal.destroy');
    Route::post('/portal/{portal}/cek', [PortalController::class, 'check'])->name('admin.portal.cek');

    // Basis Pengetahuan — sumber jawaban asisten AI.
    Route::get('/pengetahuan', [KnowledgeController::class, 'index'])->name('admin.pengetahuan');
    Route::get('/pengetahuan/tinjau', [KnowledgeController::class, 'review'])->name('admin.pengetahuan.tinjau');
    Route::get('/pengetahuan/dokumen', [KnowledgeDocumentController::class, 'index'])->name('admin.pengetahuan.dokumen');
    Route::post('/pengetahuan/dokumen', [KnowledgeDocumentController::class, 'store'])->name('admin.pengetahuan.dokumen.store');
    Route::post('/pengetahuan/dokumen/{document}/simpan', [KnowledgeDocumentController::class, 'saveDrafts'])->name('admin.pengetahuan.dokumen.simpan');
    Route::post('/pengetahuan/dokumen/{document}/ulang', [KnowledgeDocumentController::class, 'retry'])->name('admin.pengetahuan.dokumen.ulang');
    Route::get('/pengetahuan/dokumen/{document}/berkas', [KnowledgeDocumentController::class, 'file'])->name('admin.pengetahuan.dokumen.berkas');
    Route::delete('/pengetahuan/dokumen/{document}', [KnowledgeDocumentController::class, 'destroy'])->name('admin.pengetahuan.dokumen.destroy');
    Route::get('/pengetahuan/sumber', [KnowledgeSourceController::class, 'index'])->name('admin.pengetahuan.sumber');
    Route::post('/pengetahuan/sumber', [KnowledgeSourceController::class, 'store'])->name('admin.pengetahuan.sumber.store');
    Route::post('/pengetahuan/sumber/sinkron', [KnowledgeSourceController::class, 'syncAll'])->name('admin.pengetahuan.sumber.sinkron-semua');
    Route::put('/pengetahuan/sumber/{source}', [KnowledgeSourceController::class, 'update'])->name('admin.pengetahuan.sumber.update');
    Route::post('/pengetahuan/sumber/{source}/sinkron', [KnowledgeSourceController::class, 'sync'])->name('admin.pengetahuan.sumber.sinkron');
    Route::post('/pengetahuan/sumber/{source}/setujui', [KnowledgeSourceController::class, 'approve'])->name('admin.pengetahuan.sumber.setujui');
    Route::delete('/pengetahuan/sumber/{source}', [KnowledgeSourceController::class, 'destroy'])->name('admin.pengetahuan.sumber.destroy');
    Route::post('/pengetahuan', [KnowledgeController::class, 'store'])->name('admin.pengetahuan.store');
    Route::put('/pengetahuan/{article}', [KnowledgeController::class, 'update'])->name('admin.pengetahuan.update');
    Route::post('/pengetahuan/{article}/terbitkan', [KnowledgeController::class, 'publish'])->name('admin.pengetahuan.terbitkan');
    Route::post('/pengetahuan/{article}/kembalikan', [KnowledgeController::class, 'reject'])->name('admin.pengetahuan.kembalikan');
    Route::delete('/pengetahuan/{article}', [KnowledgeController::class, 'destroy'])->name('admin.pengetahuan.destroy');

    Route::get('/kawasan', [AdminController::class, 'kawasan'])->name('admin.kawasan');
    Route::post('/kawasan', [AdminController::class, 'storeRegion'])->name('admin.kawasan.store');
    Route::put('/kawasan/{region}', [AdminController::class, 'updateRegion'])->name('admin.kawasan.update');
    Route::delete('/kawasan/{region}', [AdminController::class, 'destroyRegion'])->name('admin.kawasan.destroy');

    Route::get('/kanal', [AdminController::class, 'kanal'])->name('admin.kanal');
    Route::post('/kanal', [AdminController::class, 'storeChannel'])->name('admin.kanal.store');
    Route::post('/integrasi/{channel}', [AdminController::class, 'syncChannel'])->name('admin.integrasi.sync');

    Route::get('/pengaturan', [AdminController::class, 'pengaturan'])->name('admin.pengaturan');
    Route::put('/pengaturan', [AdminController::class, 'updatePengaturan'])->name('admin.pengaturan.update');
    Route::put('/pengaturan/kanal-publik', [AdminController::class, 'updateKanalPublik'])->name('admin.pengaturan.kanal-publik');
    Route::put('/profil', [AdminController::class, 'updateOwnProfile'])->name('admin.profil.update');
    Route::post('/kategori', [AdminController::class, 'storeCategory'])->name('admin.kategori.store');
    Route::put('/kategori/{category}', [AdminController::class, 'updateCategory'])->name('admin.kategori.update');
    Route::delete('/kategori/{category}', [AdminController::class, 'destroyCategory'])->name('admin.kategori.destroy');

    // Khusus Super Admin, tidak dapat dicentang: Daftar Admin, Unit Kerja, hak akses.
    // TECH-SPEC §5: rute kanonik `/admin/petugas` (Daftar Admin); `/admin/admins` = alias lama.
    Route::middleware('role:super_admin')->group(function () {
        Route::get('/petugas', [AdminController::class, 'admins'])->name('admin.petugas');
        Route::post('/petugas', [AdminController::class, 'storeAdmin'])->name('admin.petugas.store');
        Route::put('/petugas/{petugas}', [AdminController::class, 'updateAdmin'])->whereNumber('petugas')->name('admin.petugas.update');
        Route::put('/petugas/{petugas}/sandi', [AdminController::class, 'resetAdminPassword'])->whereNumber('petugas')->name('admin.petugas.sandi');
        Route::put('/petugas/{petugas}/email', [AdminController::class, 'updateAdminEmail'])->whereNumber('petugas')->name('admin.petugas.email');
        Route::put('/petugas/{petugas}/unit', [AdminController::class, 'updateAdminUnit'])->whereNumber('petugas')->name('admin.petugas.unit');
        Route::put('/petugas/{petugas}/status', [AdminController::class, 'updateAdminStatus'])->whereNumber('petugas')->name('admin.petugas.status');
        Route::put('/petugas/{petugas}/akses', [AdminController::class, 'updateAdminAccess'])->whereNumber('petugas')->name('admin.petugas.akses');
        Route::delete('/petugas/{petugas}', [AdminController::class, 'destroyAdmin'])->whereNumber('petugas')->name('admin.petugas.destroy');
        // Master Unit Kerja (PRD-UNIT-KERJA F1).
        Route::get('/unit-kerja', [UnitController::class, 'index'])->name('admin.unit');
        Route::post('/unit-kerja', [UnitController::class, 'store'])->name('admin.unit.store');
        Route::put('/unit-kerja/{unit}', [UnitController::class, 'update'])->whereNumber('unit')->name('admin.unit.update');
        Route::put('/unit-kerja/{unit}/akses', [UnitController::class, 'updateAccess'])->whereNumber('unit')->name('admin.unit.akses');
        Route::delete('/unit-kerja/{unit}', [UnitController::class, 'destroy'])->whereNumber('unit')->name('admin.unit.destroy');
        // Pemakaian panduan (tur interaktif): angka gabungan, tanpa nama.
        Route::get('/tur/laporan', [TurController::class, 'laporan'])->name('admin.tur.laporan');
        // Tour: roadmap latihan, use case per fitur, dan hasil uji tiap skenario.
        Route::get('/tour', [TourController::class, 'index'])->name('admin.tour');
        Route::put('/tour/hasil/{kode}', [TourController::class, 'simpanHasil'])->where('kode', LatihanHasil::POLA_KODE)->name('admin.tour.hasil');
    });

    // Fitur yang dapat dicentang per unit/admin (dijaga di controller, FeatureAccess).
    // Disposisi tiket ke unit (PRD-UNIT-KERJA F2).
    Route::post('/tiket/{ticket:ticket_no}/disposisi', [DispositionController::class, 'store'])->name('admin.tiket.disposisi');
    Route::delete('/tiket/{ticket:ticket_no}/disposisi', [DispositionController::class, 'destroy'])->name('admin.tiket.disposisi.tarik');
    Route::post('/tiket/{ticket:ticket_no}/disposisi/terima', [DispositionController::class, 'accept'])->name('admin.tiket.disposisi.terima');
    Route::post('/tiket/{ticket:ticket_no}/disposisi/kembalikan', [DispositionController::class, 'giveBack'])->name('admin.tiket.disposisi.kembalikan');
    Route::post('/tiket/{ticket:ticket_no}/pindah-petugas', [DispositionController::class, 'transfer'])->name('admin.tiket.pindah-petugas');
    Route::get('/log-aktivitas', [AdminController::class, 'activityLog'])->name('admin.log');
    Route::get('/kesehatan-ai', AiHealthController::class)->name('admin.kesehatan-ai');

    // Alias path lama — hanya super_admin yang boleh (agar tidak membocorkan keberadaan halaman).
    Route::middleware('role:super_admin')->group(function () {
        Route::redirect('/admins', '/admin/petugas', 301);
        Route::post('/admins', [AdminController::class, 'storeAdmin'])->name('admin.petugas.store.legacy');
    });
});

// Portal Warga. Beranda portal langsung terbuka setelah daftar (surel belum
// terverifikasi melihat ajakan verifikasi); aksi lain wajib surel terverifikasi.
Route::middleware(['auth', 'role:warga'])->get('/portal-warga', [WargaPortalController::class, 'index'])->name('warga.portal');
Route::middleware(['auth', 'role:warga', 'portal.verified'])->prefix('portal-warga')->group(function () {
    Route::patch('/profil', [WargaPortalController::class, 'updateProfile'])->name('warga.profil.update');
    Route::post('/tiket/sambungkan', [WargaPortalController::class, 'linkTickets'])->name('warga.tiket.sambungkan');
    Route::get('/tiket/{ticket:ticket_no}/lampiran', [WargaPortalController::class, 'attachment'])->name('warga.tiket.lampiran');
    Route::delete('/tiket/{ticket:ticket_no}', [WargaPortalController::class, 'destroyTicket'])->name('warga.tiket.destroy');
});
