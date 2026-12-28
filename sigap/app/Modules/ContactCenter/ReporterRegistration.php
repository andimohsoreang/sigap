<?php

namespace App\Modules\ContactCenter;

use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Data pelapor diisi warga sendiri di halaman Contact Center (/data-pelapor),
 * lewat link sekali pakai yang berlaku 24 jam. Dipakai dua kanal:
 *
 * - Chat web: petugas mengirim kartu "Isi data pelapor" ke chat. Link hanya
 *   terlihat di chat warga itu, jadi data yang diisi langsung dianggap
 *   terkonfirmasi.
 * - WhatsApp: petugas menyalin link ke WhatsApp warga. Setelah mengisi, warga
 *   mengirim kode konfirmasi dari nomor yang sama, lalu petugas mencocokkannya.
 *
 * NIK dicatat sebagai "diisi warga", tidak diverifikasi ke Dukcapil.
 */
final class ReporterRegistration
{
    public const VALID_HOURS = 24;

    /** Hubungan pelapor dengan program transmigrasi. */
    public const HUBUNGAN = [
        'transmigran' => 'Transmigran',
        'eks_transmigran' => 'Eks transmigran',
        'penduduk_setempat' => 'Penduduk setempat',
        'calon_transmigran' => 'Calon transmigran',
        'umum' => 'Masyarakat umum',
    ];

    public const JENIS_KELAMIN = ['L' => 'Laki-laki', 'P' => 'Perempuan'];

    /** Pendidikan terakhir pelapor. */
    public const PENDIDIKAN = [
        'tidak_sekolah' => 'Tidak/belum sekolah',
        'sd' => 'SD/sederajat',
        'smp' => 'SMP/sederajat',
        'sma' => 'SMA/SMK/sederajat',
        'diploma' => 'Diploma (D1-D4)',
        's1' => 'Sarjana (S1)',
        's2' => 'Magister (S2)',
        's3' => 'Doktor (S3)',
    ];

    /** Pilihan pekerjaan yang umum; warga boleh menulis pekerjaan lain. */
    public const PEKERJAAN = [
        'Petani/pekebun', 'Nelayan', 'Peternak', 'Pedagang/wiraswasta', 'Karyawan swasta', 'PNS/ASN', 'TNI/Polri',
        'Guru/dosen', 'Buruh harian', 'Ibu rumah tangga', 'Pelajar/mahasiswa', 'Belum/tidak bekerja', 'Pensiunan',
    ];

    /** Jenis pesan kartu formulir di chat web. */
    public const CARD = 'data_pelapor';

    public function __construct(
        private readonly AuditService $audit,
        private readonly ChatService $chat,
    ) {}

    /**
     * Buat (atau ganti) link pendaftaran. Link lama otomatis tidak berlaku.
     *
     * @return array{url: string, berlaku_sampai: string, pesan: string}
     */
    public function createLink(ChatConversation $conversation, User $actor): array
    {
        $token = Str::random(40);
        $code = '';
        for ($i = 0; $i < 4; $i++) {
            $code .= ReferenceCode::ALPHABET[random_int(0, strlen(ReferenceCode::ALPHABET) - 1)];
        }

        $conversation->forceFill([
            'kode' => ReferenceCode::for($conversation),
            'reg_token_hash' => hash('sha256', $token),
            'reg_expires_at' => now()->addHours(self::VALID_HOURS),
            'reg_used_at' => null,
            'reg_confirm_code' => $code,
            'reg_created_by' => $actor->id,
        ])->save();

        $this->audit->safe('chat.registration_link', $conversation, "Link pendaftaran pelapor dibuat untuk percakapan {$conversation->kode}.");

        $url = url('/data-pelapor/'.$token);
        $until = $this->until($conversation);

        return [
            'url' => $url,
            'berlaku_sampai' => $conversation->reg_expires_at->toIso8601String(),
            'pesan' => "Halo, saya {$actor->name} dari Contact Center Kementerian Transmigrasi.\n\n"
                ."Agar pengaduan Anda ({$conversation->kode}) bisa kami proses, mohon lengkapi data pelapor lewat link berikut:\n{$url}\n\n"
                ."Link berlaku sampai {$until} dan hanya bisa dipakai sekali. Setelah selesai, tekan tombol \"Kirim konfirmasi ke WhatsApp\" di halaman itu.",
        ];
    }

    /**
     * Chat web: kirim kartu "Isi data pelapor" ke chat warga. Kartu lama yang
     * belum diisi otomatis tidak berlaku (link-nya sudah diganti).
     */
    public function sendToChat(ChatConversation $conversation, User $actor): ChatMessage
    {
        $link = $this->createLink($conversation, $actor);
        $this->closeCards($conversation, 'diganti');

        return $this->chat->send(
            $conversation,
            "Mohon lengkapi data pelapor agar laporan Anda bisa kami proses. Formulir berlaku sampai {$this->until($conversation)} dan hanya bisa dipakai sekali.",
            'admin',
            $actor->id,
            // Alamat relatif: kartu dibuka di situs yang sama, apa pun domainnya.
            ['kind' => self::CARD, 'url' => (string) parse_url($link['url'], PHP_URL_PATH), 'berlaku_sampai' => $link['berlaku_sampai'], 'status' => 'menunggu'],
        );
    }

    /**
     * Kartu formulir untuk tampilan. Link hanya untuk warga pemilik chat;
     * petugas cukup melihat statusnya.
     *
     * @return array{status: string, berlaku_sampai: ?string, url?: string}|null
     */
    public static function card(ChatMessage $m, bool $withLink): ?array
    {
        $meta = $m->meta ?? [];
        if (($meta['kind'] ?? null) !== self::CARD) {
            return null;
        }
        $status = $meta['status'] ?? 'menunggu';
        if ($status === 'menunggu' && isset($meta['berlaku_sampai']) && now()->greaterThan($meta['berlaku_sampai'])) {
            $status = 'kedaluwarsa';
        }

        return ['status' => $status, 'berlaku_sampai' => $meta['berlaku_sampai'] ?? null]
            + ($withLink && $status === 'menunggu' ? ['url' => (string) ($meta['url'] ?? '')] : []);
    }

    /**
     * Status formulir dan biodata pelapor untuk panel petugas. NIK hanya
     * tersamar, ditandai "diisi warga".
     *
     * @return array{pendaftaran: array<string, mixed>|null, data_pelapor: array<string, mixed>|null}
     */
    public function summary(ChatConversation $conversation): array
    {
        $profile = $conversation->reporter_profile;
        $regState = $conversation->reg_token_hash !== null || $conversation->reg_used_at !== null
            ? $this->state($conversation)
            : null;

        return [
            'pendaftaran' => $regState === null ? null : [
                'status' => $regState,
                'berlaku_sampai' => $conversation->reg_expires_at?->toIso8601String(),
                'diisi_at' => $conversation->reg_used_at?->toIso8601String(),
                'oleh' => $conversation->registrationCreator?->name,
            ],
            // Biodata dari halaman pendaftaran: NIK hanya tersamar, ditandai "diisi warga".
            'data_pelapor' => is_array($profile) ? [
                'nama' => $profile['nama'] ?? null,
                'nik' => isset($profile['nik']) ? substr((string) $profile['nik'], 0, 4).'••••••••'.substr((string) $profile['nik'], -4) : null,
                'nik_status' => 'Diisi warga, belum diverifikasi Dukcapil',
                'surel' => $profile['surel'] ?? null,
                'telepon' => $profile['telepon'] ?? null,
                'tanggal_lahir' => $profile['tanggal_lahir'] ?? null,
                'jenis_kelamin' => self::JENIS_KELAMIN[$profile['jenis_kelamin'] ?? ''] ?? null,
                'pendidikan' => self::PENDIDIKAN[$profile['pendidikan'] ?? ''] ?? null,
                'pekerjaan' => $profile['pekerjaan'] ?? null,
                'wilayah' => implode(', ', array_filter([$profile['desa'] ?? null, $profile['kecamatan'] ?? null, $profile['kabupaten'] ?? null, $profile['provinsi'] ?? null])),
                'alamat' => $profile['alamat'] ?? null,
                'hubungan' => self::HUBUNGAN[$profile['hubungan'] ?? ''] ?? null,
                'kawasan' => $profile['kawasan'] ?? null,
                'tahun_penempatan' => $profile['tahun_penempatan'] ?? null,
            ] : null,
        ];
    }

    public function cancel(ChatConversation $conversation, User $actor): void
    {
        $conversation->forceFill(['reg_token_hash' => null, 'reg_expires_at' => null, 'reg_confirm_code' => null])->save();
        $this->closeCards($conversation, 'dibatalkan');
        $this->audit->safe('chat.registration_cancelled', $conversation, "Link pendaftaran percakapan {$conversation->kode} dibatalkan {$actor->name}.");
    }

    /** Percakapan pemilik token, atau null bila token tidak dikenal. */
    public function find(string $token): ?ChatConversation
    {
        if (strlen($token) < 20 || strlen($token) > 80) {
            return null;
        }

        return ChatConversation::query()->where('reg_token_hash', hash('sha256', $token))->first();
    }

    /** 'aktif' | 'kedaluwarsa' | 'dipakai' */
    public function state(ChatConversation $conversation): string
    {
        return match (true) {
            $conversation->reg_used_at !== null => 'dipakai',
            $conversation->reg_expires_at === null || $conversation->reg_expires_at->isPast() => 'kedaluwarsa',
            default => 'aktif',
        };
    }

    /**
     * Simpan biodata dari halaman pendaftaran. Hanya sekali per link.
     *
     * @param  array<string, mixed>  $data
     */
    public function submit(ChatConversation $conversation, array $data): ChatConversation
    {
        return DB::transaction(function () use ($conversation, $data) {
            $locked = ChatConversation::query()->lockForUpdate()->findOrFail($conversation->id);
            if ($this->state($locked) !== 'aktif') {
                throw ValidationException::withMessages(['nama' => 'Link ini sudah tidak berlaku. Minta link baru ke petugas lewat WhatsApp.']);
            }

            $profile = [
                'nama' => $data['nama'],
                'nik' => $data['nik'],
                'surel' => $data['surel'] ?? null,
                'telepon' => $data['telepon'] ?? null,
                'tanggal_lahir' => $data['tanggal_lahir'] ?? null,
                'jenis_kelamin' => $data['jenis_kelamin'] ?? null,
                'pendidikan' => $data['pendidikan'] ?? null,
                'pekerjaan' => $data['pekerjaan'] ?? null,
                'provinsi' => $data['provinsi'],
                'kabupaten' => $data['kabupaten'],
                'kecamatan' => $data['kecamatan'] ?? null,
                'desa' => $data['desa'] ?? null,
                'alamat' => $data['alamat'] ?? null,
                'hubungan' => $data['hubungan'],
                'kawasan' => $data['kawasan'] ?? null,
                'tahun_penempatan' => $data['tahun_penempatan'] ?? null,
                'nik_status' => 'diisi_warga',
                'diisi_pada' => now()->toIso8601String(),
            ];

            $locked->forceFill([
                'reporter_profile' => $profile,
                'reg_used_at' => now(),
                'guest_name' => $locked->user_id === null ? $data['nama'] : $locked->guest_name,
                'province' => $data['provinsi'],
                'location' => trim($data['kabupaten'].(filled($data['kecamatan'] ?? null) ? ', '.$data['kecamatan'] : '')),
                // Chat web: link hanya ada di chat warga itu, jadi datanya sudah terkonfirmasi.
                'data_verified_at' => $locked->isWhatsApp() ? $locked->data_verified_at : now(),
            ])->save();

            $this->audit->safe('chat.registration_submitted', $locked, "Warga mengisi data pelapor untuk percakapan {$locked->kode}.");

            if (! $locked->isWhatsApp()) {
                $this->closeCards($locked, 'diisi');
                $this->chat->send($locked, 'Data pelapor sudah diisi. Terima kasih, petugas akan melanjutkan laporan Anda.', 'system', null, ['kind' => 'data_pelapor_diisi']);
            }

            return $locked;
        });
    }

    private function until(ChatConversation $conversation): string
    {
        return $conversation->reg_expires_at->timezone('Asia/Jakarta')->locale('id')->translatedFormat('j F Y, H.i').' WIB';
    }

    /** Tandai kartu formulir yang masih menunggu (diisi, diganti, atau dibatalkan). */
    private function closeCards(ChatConversation $conversation, string $status): void
    {
        $conversation->messages()->getQuery()
            ->where('meta->kind', self::CARD)
            ->where('meta->status', 'menunggu')
            ->get()
            ->each(function (ChatMessage $m) use ($status): void {
                $m->forceFill(['meta' => ['status' => $status] + ($m->meta ?? [])])->save();
            });
    }

    /** Pesan konfirmasi yang dikirim warga ke WhatsApp Contact Center. */
    public function confirmationText(ChatConversation $conversation): string
    {
        return "Saya sudah mengisi data pelapor Contact Center.\nKode konfirmasi: {$conversation->kode} · {$conversation->reg_confirm_code}";
    }

    /** Petugas mencocokkan kode yang dikirim warga lewat WhatsApp. */
    public function verify(ChatConversation $conversation, string $code, User $actor): bool
    {
        $code = strtoupper(trim(preg_replace('/^.*·\s*/u', '', $code) ?? ''));
        if ($conversation->reg_used_at === null || $conversation->reg_confirm_code === null || ! hash_equals($conversation->reg_confirm_code, $code)) {
            return false;
        }

        $conversation->forceFill(['wa_verified_at' => now()])->save();
        $this->audit->safe('chat.whatsapp_verified', $conversation, "Nomor WhatsApp percakapan {$conversation->kode} terverifikasi lewat kode konfirmasi ({$actor->name}).");

        return true;
    }
}
