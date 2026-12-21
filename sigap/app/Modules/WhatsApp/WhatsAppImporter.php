<?php

namespace App\Modules\WhatsApp;

use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Models\WhatsAppImport;
use App\Modules\WhatsApp\Jobs\SummarizeWhatsAppChat;
use App\Services\AuditService;
use App\Services\ChatAttachmentService;
use App\Support\WhatsAppSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Menyimpan pesan dari ekspor chat WhatsApp ke percakapan. Impor boleh
 * diulang dengan ekspor yang lebih baru: pesan yang sudah ada dilewati
 * (kunci `wa_key`), hanya pesan baru yang ditambahkan.
 *
 * Ekspor "Sertakan media" (.zip): foto dan PDF disimpan sebagai lampiran
 * pesan (dibersihkan seperti unggahan chat). Video dan suara hanya dicatat.
 * Pesan yang dulu diimpor tanpa media mendapat lampirannya saat ekspor
 * dengan media diimpor kemudian.
 */
final class WhatsAppImporter
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly ChatAttachmentService $files,
    ) {}

    /**
     * Ringkasan untuk pratinjau sebelum disimpan.
     *
     * @return array{peserta: list<array{nama: string, jumlah: int}>, warga_saran: ?string, warga_alasan: ?string, warga_terkunci: bool, akun_cc: ?string, lampiran: int, lampiran_hilang: int, lampiran_lain: int, total: int, baru: int, sudah_ada: int, dari: string, sampai: string, kode: list<string>, kode_cocok: bool, contoh: list<array{pada: string, pengirim: string, isi: string}>}
     */
    public function preview(ChatConversation $conversation, WhatsAppExport $export): array
    {
        $keys = $export->keys();
        $existing = $this->existingKeys($conversation, $keys);
        $first = $export->messages[0]['at'];
        $last = $export->messages[count($export->messages) - 1]['at'];

        $choice = $this->citizenChoice($conversation, array_keys($export->participants));

        return [
            'peserta' => collect($export->participants)->map(fn (int $n, string $name) => ['nama' => $name, 'jumlah' => $n])->sortByDesc('jumlah')->values()->all(),
            'warga_saran' => $choice['warga'],
            'warga_alasan' => $choice['alasan'],
            // Terkunci = sistem yakin siapa warganya; petugas tidak perlu (dan tidak bisa) memilih.
            'warga_terkunci' => $choice['terkunci'],
            'akun_cc' => $choice['akun_cc'],
            // Foto/PDF yang ikut di .zip, media yang tidak ikut diekspor, dan video/suara yang tidak disimpan.
            'lampiran' => count(array_filter($export->messages, fn (array $m) => $export->hasMedia($m['media']))),
            'lampiran_hilang' => count(array_filter($export->messages, fn (array $m) => $m['omitted'] || ($m['media'] !== null && WhatsAppExport::storable($m['media']) && ! $export->hasMedia($m['media'])))),
            'lampiran_lain' => count(array_filter($export->messages, fn (array $m) => $m['media'] !== null && ! WhatsAppExport::storable($m['media']))),
            'total' => count($keys),
            'baru' => count($keys) - count($existing),
            'sudah_ada' => count($existing),
            'dari' => $first->toIso8601String(),
            'sampai' => $last->toIso8601String(),
            'kode' => $export->codes,
            'kode_cocok' => $conversation->kode !== null && in_array($conversation->kode, $export->codes, true),
            'contoh' => collect($export->messages)->take(-4)->map(fn (array $m) => [
                'pada' => $m['at']->toIso8601String(),
                'pengirim' => $m['sender'],
                'isi' => mb_strimwidth(self::previewBody($m, $export), 0, 160, '…'),
            ])->values()->all(),
        ];
    }

    /**
     * @return array{ditambahkan: int, dilewati: int, lampiran: int, lampiran_dilengkapi: int}
     */
    public function import(ChatConversation $conversation, WhatsAppExport $export, string $citizen, User $actor, ?string $fileName = null): array
    {
        $choice = $this->citizenChoice($conversation, array_keys($export->participants));
        // Berkas yang seluruhnya dari akun Contact Center tidak punya warga.
        $onlyStaff = $choice['terkunci'] && $choice['warga'] === null;
        if (! $onlyStaff && ! array_key_exists($citizen, $export->participants)) {
            throw ValidationException::withMessages(['warga' => 'Pilih nama warga sesuai yang tertulis di chat.']);
        }
        if ($onlyStaff) {
            $citizen = '';
        }
        if ($citizen === $choice['akun_cc']) {
            throw ValidationException::withMessages(['warga' => 'Nama ini adalah akun WhatsApp Contact Center, bukan warga.']);
        }
        if ($choice['terkunci'] && $choice['warga'] !== null && $citizen !== $choice['warga']) {
            throw ValidationException::withMessages(['warga' => 'Warga sudah ditentukan sistem. Muat ulang pratinjau.']);
        }

        $keys = $export->keys();
        $citizenType = $conversation->user_id !== null ? 'user' : 'guest';

        $stored = [];
        try {
            $result = DB::transaction(function () use ($conversation, $export, $keys, $citizen, $citizenType, $actor, $fileName, &$stored) {
                $locked = ChatConversation::query()->lockForUpdate()->findOrFail($conversation->id);
                $existing = $this->existingMessages($locked, $keys);
                $import = WhatsAppImport::query()->create([
                    'conversation_id' => $locked->id,
                    'user_id' => $actor->id,
                    'file_name' => $fileName !== null ? mb_substr($fileName, 0, 200) : null,
                    'citizen_name' => $citizen !== '' ? mb_substr($citizen, 0, 80) : null,
                    'first_at' => $export->messages[0]['at'],
                    'last_at' => $export->messages[count($export->messages) - 1]['at'],
                ]);
                $added = 0;
                $attached = 0;
                $mediaLeft = WhatsAppExport::MAX_MEDIA;
                $lastAt = null;

                // Simpan media dari .zip; null bila tidak ada, ditolak, atau kuota habis.
                $storeMedia = function (array $m) use ($export, $locked, &$mediaLeft, &$stored): ?array {
                    if ($mediaLeft <= 0 || ! $export->hasMedia($m['media'])) {
                        return null;
                    }
                    $bytes = $export->readMedia($m['media']);
                    if ($bytes === null) {
                        return null;
                    }
                    try {
                        $file = $this->files->storeBytes($bytes, $m['media'], $locked->id);
                    } catch (\InvalidArgumentException|\RuntimeException $e) {
                        Log::info('Media ekspor WhatsApp dilewati: '.$e->getMessage());

                        return null;
                    }
                    $mediaLeft--;
                    $stored[] = $file['path'];

                    return $file;
                };

                foreach ($export->messages as $i => $m) {
                    $old = $existing[$keys[$i]] ?? null;
                    if ($old !== null) {
                        // Dulu diimpor tanpa media, sekarang fotonya ikut: lengkapi.
                        if (($m['media'] !== null) && empty($old->meta['lampiran']) && ($file = $storeMedia($m)) !== null) {
                            $old->forceFill([
                                'body' => $m['body'] !== '' ? $m['body'] : '📎 '.$file['nama'],
                                'meta' => [...($old->meta ?? []), 'lampiran' => $file],
                            ])->save();
                            $attached++;
                        }

                        continue;
                    }

                    $file = $m['media'] !== null ? $storeMedia($m) : null;
                    $body = $m['body'];
                    if ($file !== null) {
                        $body = $body !== '' ? $body : '📎 '.$file['nama'];
                    } elseif ($m['media'] !== null || $m['omitted']) {
                        $body = trim($body."\n".WhatsAppExport::missingMediaNote($m['media']));
                    }

                    $meta = ['kind' => 'wa_impor', 'wa_pengirim' => $m['sender'], 'wa_impor_id' => $import->id];
                    if ($file !== null) {
                        $meta['lampiran'] = $file;
                    }
                    $message = new ChatMessage([
                        'conversation_id' => $locked->id,
                        'sender_type' => $m['sender'] === $citizen ? $citizenType : 'admin',
                        'body' => $body,
                        'meta' => $meta,
                        // Pesan lama dari HP sudah dibaca di WhatsApp.
                        'read_at' => $m['at'],
                    ]);
                    $message->wa_key = $keys[$i];
                    $message->created_at = $m['at'];
                    $message->updated_at = now();
                    $message->save();
                    $existing[$keys[$i]] = $message;
                    $added++;
                    $lastAt = $lastAt === null || $m['at']->gt($lastAt) ? $m['at'] : $lastAt;
                }

                $skipped = count($keys) - $added;
                $import->forceFill(['added' => $added, 'skipped' => $skipped])->save();

                $updates = ['wa_imported_at' => now()];
                if ($lastAt !== null && ($locked->last_message_at === null || $lastAt->gt($locked->last_message_at))) {
                    $updates['last_message_at'] = $lastAt;
                }
                $locked->forceFill($updates)->save();

                return ['ditambahkan' => $added, 'dilewati' => $skipped, 'lampiran' => count($stored), 'lampiran_dilengkapi' => $attached, 'impor_id' => $import->id];
            });
        } catch (\Throwable $e) {
            // Transaksi batal: jangan tinggalkan berkas yatim.
            foreach ($stored as $path) {
                Storage::disk(ChatAttachmentService::DISK)->delete($path);
            }

            throw $e;
        }

        // Berkas dua nama: nama selain warga pasti akun WhatsApp Contact Center.
        // Diingat agar impor berikutnya tidak perlu memilih lagi.
        $others = array_values(array_diff(array_keys($export->participants), [$citizen]));
        if ($citizen !== '' && WhatsAppSettings::accountName() === null && count($others) === 1) {
            WhatsAppSettings::rememberAccountName($others[0], $result['impor_id']);
        }

        $this->audit->safe('chat.whatsapp_imported', $conversation, "Chat WhatsApp diimpor ke percakapan {$conversation->kode}: {$result['ditambahkan']} pesan baru, {$result['dilewati']} sudah ada, {$result['lampiran']} lampiran disimpan.");

        if ($result['ditambahkan'] > 0) {
            SummarizeWhatsAppChat::dispatch($conversation->id)->onQueue('ai');
        }

        return $result;
    }

    /**
     * Siapa warga di berkas ini, dan apakah pilihan itu pasti.
     *
     * Akun WhatsApp Contact Center (diingat dari impor pertama atau diisi di
     * Pengaturan) tidak pernah bisa dipilih sebagai warga. Berkas berisi dua
     * nama dengan satu nama yang pasti (akun CC, impor sebelumnya, nomor, atau
     * nama warga) dikunci, jadi petugas tidak memilih sama sekali.
     *
     * @param  list<string>  $names
     * @return array{warga: ?string, alasan: ?string, terkunci: bool, akun_cc: ?string}
     */
    private function citizenChoice(ChatConversation $conversation, array $names): array
    {
        $cc = WhatsAppSettings::accountName();
        $ccInFile = $cc !== null && in_array($cc, $names, true) ? $cc : null;
        $candidates = array_values(array_filter($names, fn (string $n) => $n !== $ccInFile));

        if (count($candidates) === 1 && $ccInFile !== null) {
            return ['warga' => $candidates[0], 'alasan' => 'Nama lainnya adalah akun WhatsApp Contact Center.', 'terkunci' => true, 'akun_cc' => $ccInFile];
        }
        if (count($candidates) === 0) {
            return ['warga' => null, 'alasan' => 'Semua pesan di berkas ini dari akun WhatsApp Contact Center.', 'terkunci' => true, 'akun_cc' => $ccInFile];
        }

        [$guess, $reason] = $this->guessCitizen($conversation, $candidates);

        return [
            'warga' => $guess,
            'alasan' => $reason,
            'terkunci' => $guess !== null && count($names) <= 2,
            'akun_cc' => $ccInFile,
        ];
    }

    /**
     * Betulkan impor terakhir yang salah pilih warga: pesan dari $citizen
     * dicatat sebagai warga, pengirim lain sebagai petugas.
     */
    public function correctLastImport(ChatConversation $conversation, string $citizen, User $actor): WhatsAppImport
    {
        $import = $conversation->whatsappImports()->first();
        if ($import === null) {
            throw ValidationException::withMessages(['warga' => 'Belum ada impor untuk dibetulkan.']);
        }
        $senders = $this->importSenders($import);
        if (! in_array($citizen, $senders, true) || $citizen === $import->citizen_name) {
            throw ValidationException::withMessages(['warga' => 'Pilih nama pengirim lain dari impor terakhir.']);
        }

        // Nama akun CC yang sudah mapan (diisi admin, atau dipelajari dari impor
        // lain) tidak boleh dijadikan warga lewat tombol ini.
        $ccLearnedHere = WhatsAppSettings::accountLearnedFrom($import->id);
        if ($citizen === WhatsAppSettings::accountName() && ! $ccLearnedHere) {
            throw ValidationException::withMessages(['warga' => "\"{$citizen}\" tercatat sebagai akun WhatsApp Contact Center. Bila keliru, ubah namanya di Pengaturan."]);
        }

        $citizenType = $conversation->user_id !== null ? 'user' : 'guest';
        $old = $import->citizen_name;
        DB::transaction(function () use ($import, $citizen, $citizenType) {
            ChatMessage::query()
                ->where('conversation_id', $import->conversation_id)
                ->where('meta->wa_impor_id', $import->id)
                ->get(['id', 'sender_type', 'meta'])
                ->each(function (ChatMessage $m) use ($citizen, $citizenType) {
                    $type = ($m->meta['wa_pengirim'] ?? null) === $citizen ? $citizenType : 'admin';
                    if ($m->sender_type !== $type) {
                        $m->forceFill(['sender_type' => $type])->save();
                    }
                });
            $import->forceFill(['citizen_name' => mb_substr($citizen, 0, 80), 'swapped_at' => now()])->save();
        });

        // Nama akun CC keliru dipelajari dari pilihan yang salah: betulkan.
        if ($old !== null && $ccLearnedHere) {
            WhatsAppSettings::rememberAccountName($old, $import->id);
        }

        $this->audit->safe('chat.whatsapp_import_corrected', $conversation, "Impor WhatsApp terakhir di percakapan {$conversation->kode} dibetulkan: warga \"{$citizen}\" (sebelumnya \"{$old}\").");
        SummarizeWhatsAppChat::dispatch($conversation->id)->onQueue('ai');

        return $import;
    }

    /** @return list<string> nama pengirim pesan yang ditambahkan oleh impor ini */
    public function importSenders(WhatsAppImport $import): array
    {
        return ChatMessage::query()
            ->where('conversation_id', $import->conversation_id)
            ->where('meta->wa_impor_id', $import->id)
            ->limit(5000)
            ->get(['meta'])
            ->map(fn (ChatMessage $m) => $m->meta['wa_pengirim'] ?? null)
            ->filter(fn ($n) => is_string($n))
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Tebak nama pengirim yang merupakan warga. Urutan bukti: impor sebelumnya,
     * nomor WhatsApp warga, lalu nama warga. Bila ragu, kembalikan null agar petugas memilih.
     *
     * @param  list<string>  $names
     * @return array{0: ?string, 1: ?string}
     */
    private function guessCitizen(ChatConversation $conversation, array $names): array
    {
        $citizenSenders = [];
        $staffSenders = [];
        ChatMessage::query()
            ->where('conversation_id', $conversation->id)
            ->whereNotNull('wa_key')
            ->select(['sender_type', 'meta'])
            ->limit(2000)
            ->get()
            ->each(function (ChatMessage $m) use (&$citizenSenders, &$staffSenders) {
                $sender = $m->meta['wa_pengirim'] ?? null;
                if (! is_string($sender)) {
                    return;
                }
                if ($m->sender_type === 'admin') {
                    $staffSenders[$sender] = true;
                } else {
                    $citizenSenders[$sender] = true;
                }
            });

        $pick = function (callable $test) use ($names): ?string {
            $hits = array_values(array_filter($names, $test));

            return count($hits) === 1 ? $hits[0] : null;
        };

        if ($hit = $pick(fn (string $n) => isset($citizenSenders[$n]))) {
            return [$hit, 'Sama dengan impor sebelumnya.'];
        }

        $phone = self::digits((string) $conversation->wa_number);
        if ($phone !== '' && $hit = $pick(fn (string $n) => self::digits($n) === $phone)) {
            return [$hit, 'Cocok dengan nomor WhatsApp warga.'];
        }

        $name = mb_strtolower(trim($conversation->participantName()));
        if ($name !== '' && $name !== 'tamu' && $hit = $pick(function (string $n) use ($name) {
            $n = mb_strtolower(trim($n));

            return $n !== '' && (str_contains($n, $name) || str_contains($name, $n));
        })) {
            return [$hit, 'Cocok dengan nama warga.'];
        }

        if (count($names) === 2) {
            $others = array_values(array_filter($names, fn (string $n) => ! isset($staffSenders[$n])));
            if (count($others) === 1) {
                return [$others[0], 'Nama lainnya adalah nomor Contact Center di impor sebelumnya.'];
            }
        }

        return [null, null];
    }

    /** Angka nomor telepon dalam bentuk 8xxx, agar 0813…, +62 813… dan 62813… dianggap sama. */
    private static function digits(string $value): string
    {
        $d = preg_replace('/\D+/', '', $value) ?? '';
        if (strlen($d) < 9 || strlen($d) > 15) {
            return '';
        }
        if (str_starts_with($d, '62')) {
            $d = substr($d, 2);
        } elseif (str_starts_with($d, '0')) {
            $d = substr($d, 1);
        }

        return $d;
    }

    /** Teks pesan di pratinjau, termasuk penanda media. */
    private static function previewBody(array $m, WhatsAppExport $export): string
    {
        if ($m['media'] === null && ! $m['omitted']) {
            return $m['body'];
        }
        $tag = $export->hasMedia($m['media']) ? '[Lampiran: '.$m['media'].']' : WhatsAppExport::missingMediaNote($m['media']);

        return trim($tag.' '.$m['body']);
    }

    /**
     * @param  list<string>  $keys
     * @return array<string, ChatMessage>
     */
    private function existingMessages(ChatConversation $conversation, array $keys): array
    {
        $found = [];
        foreach (array_chunk($keys, 500) as $chunk) {
            ChatMessage::query()
                ->where('conversation_id', $conversation->id)
                ->whereIn('wa_key', $chunk)
                ->get(['id', 'wa_key', 'body', 'meta'])
                ->each(function (ChatMessage $m) use (&$found) {
                    $found[$m->wa_key] = $m;
                });
        }

        return $found;
    }

    /**
     * @param  list<string>  $keys
     * @return list<string>
     */
    private function existingKeys(ChatConversation $conversation, array $keys): array
    {
        $found = [];
        foreach (array_chunk($keys, 500) as $chunk) {
            array_push($found, ...ChatMessage::query()
                ->where('conversation_id', $conversation->id)
                ->whereIn('wa_key', $chunk)
                ->pluck('wa_key')
                ->all());
        }

        return $found;
    }
}
