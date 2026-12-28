<?php

namespace App\Http\Requests;

use App\Enums\TicketImpact;
use App\Enums\UserRole;
use App\Models\Portal;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Support\Provinces;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Input manual tiket oleh petugas (kanal offline/medsos) — Web & API.
 *
 * Isian mengikuti `jenis_laporan` (docs/SPEC-WBS.md §8); tanpa isian itu
 * jenisnya "pengaduan" sehingga klien lama tetap berjalan.
 */
class StoreInputManualRequest extends FormRequest
{
    public const JENIS_PENGADUAN = 'pengaduan';

    public const JENIS_LAPOR = 'lapor';

    public const JENIS_INTERNAL = 'internal';

    public const JENIS_WBS = 'wbs';

    /** Pilihan "Jenis laporan" (urutan tampil). */
    public const JENIS_LABELS = [
        self::JENIS_PENGADUAN => 'Pengaduan masyarakat',
        self::JENIS_LAPOR => 'Aduan dari SP4N-LAPOR',
        self::JENIS_INTERNAL => 'Internal pegawai',
        self::JENIS_WBS => 'Laporan WBS',
    ];

    /**
     * Jenis yang menjadi tiket. Laporan WBS tidak pernah disimpan sebagai
     * tiket: dicatat Inspektorat di `/admin/wbs/baru`.
     */
    public const JENIS_TIKET = [self::JENIS_PENGADUAN, self::JENIS_LAPOR, self::JENIS_INTERNAL];

    /** Sumber yang dipasang server untuk jenis "Aduan dari SP4N-LAPOR". */
    public const SOURCE_LAPOR = 'lapor';

    /** Label sumber laporan untuk riwayat tiket (sama dengan SOURCE_LABEL di admin-format.ts). */
    public const SOURCE_LABELS = [
        'tatap_muka' => 'Datang langsung',
        'call_center' => 'Telepon call center',
        'surat' => 'Surat / pos',
        'live_chat' => 'Live chat Contact Center',
        'whatsapp' => 'WhatsApp Contact Center',
        'instagram' => 'Instagram',
        'x' => 'X / Twitter',
        'facebook' => 'Facebook',
        'tiktok' => 'TikTok',
        self::SOURCE_LAPOR => 'SP4N-LAPOR',
    ];

    /**
     * Sumber yang boleh dipilih petugas di pemilih "Sumber laporan".
     * `lapor` hanya lewat jenis laporannya sendiri (wajib nomor tracking).
     *
     * @return list<string>
     */
    public static function sourceChoices(): array
    {
        return array_values(array_diff(array_keys(self::SOURCE_LABELS), [self::SOURCE_LAPOR]));
    }

    /**
     * Pilihan jenis laporan untuk formulir; `boleh` = false bila admin tidak
     * punya akses yang dibutuhkan jenis itu (pilihan tetap tampil).
     *
     * @return list<array{value: string, label: string, boleh: bool}>
     */
    public static function jenisOptions(User $user): array
    {
        return collect(self::JENIS_LABELS)
            ->map(fn (string $label, string $value) => [
                'value' => $value,
                'label' => $label,
                'boleh' => $value !== self::JENIS_INTERNAL || self::mayRecordInternal($user),
            ])
            ->values()
            ->all();
    }

    /** Mencatat tiket internal butuh fitur Tiket Internal tingkat Kelola. */
    public static function mayRecordInternal(?User $user): bool
    {
        return $user instanceof User && $user->canFeature(Feature::TiketInternal, Level::Kelola);
    }

    /** Jenis laporan kiriman; kosong berarti pengaduan masyarakat. */
    public function jenis(): string
    {
        $jenis = $this->input('jenis_laporan');

        return is_string($jenis) && $jenis !== '' ? $jenis : self::JENIS_PENGADUAN;
    }

    public function authorize(): bool
    {
        return $this->jenis() !== self::JENIS_INTERNAL || self::mayRecordInternal($this->user());
    }

    /**
     * A-11: kawasan admin kawasan dipaksa dari akunnya sebelum validasi,
     * sehingga form tidak perlu (dan tidak dapat) memilih kawasan lain.
     */
    protected function prepareForValidation(): void
    {
        $user = $this->user();

        if (! $this->filled('jenis_laporan')) {
            $this->merge(['jenis_laporan' => self::JENIS_PENGADUAN]);
        }

        if ($user instanceof User && $user->role === UserRole::AdminKawasan) {
            $this->merge(['region_id' => $user->region_id]);
        }

        // Aduan dari SP4N-LAPOR: sumber dipasang server, pilihan kiriman klien diabaikan.
        if ($this->jenis() === self::JENIS_LAPOR) {
            $ref = $this->input('external_ref');
            $this->merge([
                'sumber_laporan' => self::SOURCE_LAPOR,
                'external_ref' => is_string($ref) ? trim($ref) : $ref,
            ]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $jenis = ['jenis_laporan' => ['required', 'string', Rule::in(self::JENIS_TIKET)]];

        return match ($this->jenis()) {
            self::JENIS_PENGADUAN => $jenis + $this->pengaduanRules(self::sourceChoices()) + [
                // Tiket dari percakapan contact center (nomor tiket dikirim balik ke chat).
                'percakapan_id' => ['nullable', 'integer', 'exists:chat_conversations,id'],
                // Keputusan petugas saat memverifikasi percakapan: dirujuk ke portal
                // (dengan jenis laporannya) dan/atau didisposisikan ke unit kerja.
                'portal' => ['nullable', 'string', Rule::exists('portals', 'code')->where('is_active', true)->where('audience', Portal::AUDIENCE_PUBLIC)->where('track_completion', true)],
                'jenis_rujukan' => ['nullable', 'string', 'max:150'],
                'catatan_warga' => ['nullable', 'string', 'max:1000'],
                'unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->where('is_active', true), Rule::in(array_column(Unit::dispositionOptions(), 'id'))],
                'catatan_disposisi' => ['nullable', 'string', 'max:2000'],
            ],
            self::JENIS_LAPOR => $jenis + $this->pengaduanRules([self::SOURCE_LAPOR]) + [
                'external_ref' => ['required', 'string', 'max:60'],
            ],
            self::JENIS_INTERNAL => $jenis + StorePengaduanInternalRequest::fieldRules() + [
                // Opsional: pegawai menerima nomor tiket dan kode aksesnya lewat surel.
                'email' => ['nullable', 'string', 'email:rfc', 'max:150'],
            ],
            // WBS atau nilai tak dikenal: ditolak oleh aturan jenis di atas.
            default => $jenis,
        };
    }

    /**
     * Isian pengaduan masyarakat (dipakai juga aduan dari SP4N-LAPOR).
     *
     * @param  list<string>  $sources  sumber laporan yang diterima
     * @return array<string, mixed>
     */
    private function pengaduanRules(array $sources): array
    {
        return [
            'sumber_laporan' => ['required', Rule::in($sources)],
            'nik' => ['nullable', 'digits:16'],
            'nama' => ['required', 'string', 'max:150'],
            'telepon' => ['nullable', 'string', 'max:30'],
            // Surel pelapor (opsional): pelapor menerima nomor tiket, kode akses, dan perkembangannya.
            'email' => ['nullable', 'string', 'email:rfc', 'max:150'],
            'tautan' => ['nullable', 'url:http,https', 'max:500'],
            'judul' => ['required', 'string', 'max:255'],
            'uraian' => ['required', 'string', 'min:10'],
            // Salah satu wajib: provinsi (formulir baru) atau kawasan lama (API/klien lama).
            'region_id' => ['required_without:provinsi', 'nullable', 'integer', 'exists:regions,id'],
            // Wilayah pengaduan: provinsi (38, nama baku) + lokasi bebas (kabupaten/kawasan/desa).
            'provinsi' => ['required_without:region_id', 'nullable', 'string', Rule::in(Provinces::ALL)],
            'lokasi' => ['nullable', 'string', 'max:150'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'impact' => ['required', Rule::enum(TicketImpact::class)],
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'jenis_laporan.in' => 'Jenis laporan ini tidak dicatat lewat Input Manual. Laporan WBS dicatat lewat menu Laporan WBS.',
            'external_ref.required' => 'Nomor tracking LAPOR wajib diisi.',
            'portal.exists' => 'Portal tujuan tidak ditemukan atau sudah nonaktif.',
            'unit_id.exists' => 'Unit kerja tidak ditemukan atau sudah nonaktif.',
            'external_ref.max' => 'Nomor tracking LAPOR maksimal 60 karakter.',
            ...($this->jenis() === self::JENIS_INTERNAL ? StorePengaduanInternalRequest::fieldMessages() : []),
        ];
    }

    /**
     * Data untuk TicketService::create (A-11).
     *
     * Admin kawasan SELALU memakai kawasannya sendiri (region_id kiriman
     * diabaikan) agar tidak dapat menerbitkan tiket ke kawasan lain.
     *
     * @return array<string, mixed>
     */
    public function ticketData(User $actor): array
    {
        $data = $this->validated();

        // Admin penerima SELALU akun yang login (nilai kiriman klien diabaikan).
        $recorder = [
            'attachment' => $this->file('attachment'),
            'reporter_email' => filled($data['email'] ?? null) ? mb_strtolower(trim($data['email'])) : null,
            'received_by' => $actor->name,
            'actor_id' => $actor->id,
        ];

        // Tiket internal: bentuk data yang sama dengan formulir internal pegawai.
        if ($data['jenis_laporan'] === self::JENIS_INTERNAL) {
            return StorePengaduanInternalRequest::ticketData($data) + $recorder + [
                'history_note' => "Dicatat oleh {$actor->name} atas laporan pegawai.",
            ];
        }

        $regionId = $actor->role === UserRole::AdminKawasan
            ? $actor->region_id
            : ($data['region_id'] ?? null);

        $externalRef = $data['external_ref'] ?? null;
        $sumber = self::SOURCE_LABELS[$data['sumber_laporan']] ?? $data['sumber_laporan'];

        return $recorder + [
            'title' => $data['judul'],
            'description' => $data['uraian'],
            'impact' => $data['impact'],
            'region_id' => $regionId,
            'province' => $data['provinsi'] ?? null,
            'location' => $data['lokasi'] ?? null,
            'category_id' => $data['category_id'],
            'reporter_name' => $data['nama'],
            'reporter_nik' => $data['nik'] ?? null,
            'reporter_phone' => $data['telepon'] ?? null,
            'source' => $data['sumber_laporan'],
            'source_url' => $data['tautan'] ?? null,
            'external_ref' => $externalRef,
            'history_note' => "Dicatat oleh {$actor->name} dari {$sumber}".($externalRef !== null ? ", nomor tracking {$externalRef}." : '.'),
        ];
    }
}
