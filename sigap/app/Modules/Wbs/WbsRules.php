<?php

namespace App\Modules\Wbs;

use App\Support\Provinces;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;

/** Aturan isian laporan WBS (docs/SPEC-WBS.md §5), dipakai formulir publik dan admin. */
final class WbsRules
{
    /**
     * @param  bool  $anonim  pelapor memilih anonim (nama tidak wajib)
     * @return array<string, mixed>
     */
    public static function laporan(bool $anonim): array
    {
        return [
            'jenis_pelanggaran' => ['required', 'string', Rule::in(array_keys(Wbs::JENIS))],
            'judul' => ['required', 'string', 'min:10', 'max:150'],
            'terlapor_nama' => ['required', 'string', 'max:150'],
            'terlapor_jabatan' => ['nullable', 'string', 'max:150'],
            'terlapor_unit' => ['nullable', 'string', 'max:150'],
            'pihak_lain' => ['nullable', 'string', 'max:500'],
            'uraian' => ['required', 'string', 'min:50', 'max:10000'],
            // Salah satu dari dua isian waktu wajib; galatnya ditaruh di tanggal.
            'waktu_kejadian' => ['nullable', 'required_without:waktu_keterangan', 'date', 'before_or_equal:'.now('Asia/Jakarta')->toDateString()],
            'waktu_keterangan' => ['nullable', 'string', 'max:150'],
            'provinsi' => ['nullable', 'string', Rule::in(Provinces::ALL)],
            'lokasi' => ['required', 'string', 'max:255'],
            'masih_berlangsung' => ['nullable', 'string', Rule::in(array_keys(Wbs::BERLANGSUNG))],
            'nilai_kerugian' => ['nullable', 'integer', 'min:0', 'max:999999999999999'],
            'saksi' => ['nullable', 'string', 'max:1000'],
            'sudah_dilaporkan' => ['nullable', 'string', 'max:500'],
            ...self::berkas(Wbs::MAKS_BERKAS),
            'keterangan_bukti' => ['nullable', 'string', 'max:1000'],
            'anonim' => ['nullable', 'boolean'],
            'pelapor_nama' => [$anonim ? 'nullable' : 'required', 'string', 'max:150'],
            'pelapor_status' => ['nullable', 'string', Rule::in(array_keys(Wbs::STATUS_PELAPOR))],
            'pelapor_nik' => ['nullable', 'digits:16'],
            'pelapor_email' => ['nullable', 'email', 'max:150'],
            // Nomor Indonesia: diawali 0, 62, atau +62; 10 sampai 13 digit setelah awalan 0.
            'pelapor_telepon' => ['nullable', 'string', 'regex:/^(\+62|62|0)[1-9][0-9]{8,11}$/'],
        ];
    }

    /**
     * Berkas bukti: JPG/PNG/PDF, diperiksa dari isi berkas (bukan nama).
     *
     * @return array<string, mixed>
     */
    public static function berkas(int $maks): array
    {
        return [
            'bukti' => ['nullable', 'array', 'max:'.$maks, function (string $attribute, mixed $value, \Closure $fail): void {
                $total = 0;
                foreach (is_array($value) ? $value : [] as $file) {
                    $total += $file instanceof UploadedFile ? (int) $file->getSize() : 0;
                }
                if ($total > Wbs::MAKS_TOTAL_MB * 1024 * 1024) {
                    $fail('Total ukuran berkas sekali kirim maksimal '.Wbs::MAKS_TOTAL_MB.' MB. Berkas lain dapat dikirim menyusul.');
                }
            }],
            'bukti.*' => ['file', 'mimes:jpg,jpeg,png,pdf', 'max:'.(Wbs::MAKS_MB * 1024)],
        ];
    }

    /**
     * Rapikan isian sebelum divalidasi: angka rupiah berpemisah titik,
     * nomor telepon dan NIK berspasi.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public static function rapikan(array $input): array
    {
        $clean = [];

        if (is_string($input['nilai_kerugian'] ?? null)) {
            $clean['nilai_kerugian'] = preg_replace('/^rp\.?/i', '', preg_replace('/[\s.]+/', '', $input['nilai_kerugian']) ?? '') ?: null;
        }
        if (is_string($input['pelapor_telepon'] ?? null)) {
            $clean['pelapor_telepon'] = preg_replace('/[\s().-]+/', '', $input['pelapor_telepon']) ?: null;
        }
        if (is_string($input['pelapor_nik'] ?? null)) {
            $clean['pelapor_nik'] = preg_replace('/\s+/', '', $input['pelapor_nik']) ?: null;
        }

        return $clean;
    }

    /** @return array<string, string> */
    public static function messages(): array
    {
        return [
            'jenis_pelanggaran.required' => 'Pilih jenis pelanggaran.',
            'jenis_pelanggaran.in' => 'Pilih jenis pelanggaran dari daftar.',
            'judul.required' => 'Judul laporan wajib diisi.',
            'judul.min' => 'Judul laporan minimal 10 karakter.',
            'judul.max' => 'Judul laporan maksimal 150 karakter.',
            'terlapor_nama.required' => 'Nama pihak yang dilaporkan wajib diisi.',
            'terlapor_nama.max' => 'Nama pihak yang dilaporkan maksimal 150 karakter.',
            'terlapor_jabatan.max' => 'Jabatan maksimal 150 karakter.',
            'terlapor_unit.max' => 'Unit kerja maksimal 150 karakter.',
            'pihak_lain.max' => 'Pihak lain yang terlibat maksimal 500 karakter.',
            'uraian.required' => 'Uraian kejadian wajib diisi.',
            'uraian.min' => 'Uraian kejadian minimal 50 karakter.',
            'uraian.max' => 'Uraian kejadian maksimal 10.000 karakter.',
            'waktu_kejadian.required_without' => 'Isi tanggal kejadian atau perkiraan waktunya.',
            'waktu_kejadian.date' => 'Tanggal kejadian tidak dikenali.',
            'waktu_kejadian.before_or_equal' => 'Tanggal kejadian tidak boleh di masa depan.',
            'waktu_keterangan.max' => 'Perkiraan waktu maksimal 150 karakter.',
            'provinsi.in' => 'Pilih provinsi dari daftar.',
            'lokasi.required' => 'Lokasi kejadian wajib diisi.',
            'lokasi.max' => 'Lokasi kejadian maksimal 255 karakter.',
            'masih_berlangsung.in' => 'Pilih salah satu: ya, tidak, atau tidak tahu.',
            'nilai_kerugian.integer' => 'Perkiraan nilai kerugian diisi angka rupiah tanpa koma.',
            'nilai_kerugian.min' => 'Perkiraan nilai kerugian tidak boleh negatif.',
            'nilai_kerugian.max' => 'Perkiraan nilai kerugian terlalu besar.',
            'saksi.max' => 'Keterangan saksi maksimal 1.000 karakter.',
            'sudah_dilaporkan.max' => 'Keterangan laporan sebelumnya maksimal 500 karakter.',
            'keterangan_bukti.max' => 'Keterangan bukti maksimal 1.000 karakter.',
            'bukti.array' => 'Berkas bukti tidak terbaca. Pilih ulang berkasnya.',
            'bukti.max' => 'Berkas bukti paling banyak :max berkas.',
            'bukti.*.file' => 'Berkas bukti tidak terbaca. Pilih ulang berkasnya.',
            'bukti.*.uploaded' => 'Berkas bukti gagal diunggah. Ukuran tiap berkas maksimal '.Wbs::MAKS_MB.' MB.',
            'bukti.*.mimes' => 'Berkas bukti harus berupa JPG, PNG, atau PDF.',
            'bukti.*.max' => 'Ukuran tiap berkas bukti maksimal '.Wbs::MAKS_MB.' MB.',
            'pelapor_nama.required' => 'Nama Anda wajib diisi, atau pilih melapor tanpa nama.',
            'pelapor_nama.max' => 'Nama maksimal 150 karakter.',
            'pelapor_status.in' => 'Pilih status pelapor dari daftar.',
            'pelapor_nik.digits' => 'NIK harus 16 digit angka.',
            'pelapor_email.email' => 'Alamat email tidak sah.',
            'pelapor_email.max' => 'Alamat email maksimal 150 karakter.',
            'pelapor_telepon.regex' => 'Nomor telepon diawali 0 atau 62, berisi 10 sampai 13 digit (mis. 081234567890).',
            'pernyataan.accepted' => 'Centang pernyataan bahwa laporan ini Anda sampaikan dengan iktikad baik.',
            'sumber.required' => 'Pilih sumber laporan.',
            'sumber.in' => 'Pilih sumber laporan dari daftar.',
            'isi.required' => 'Pesan wajib diisi.',
            'isi.min' => 'Pesan minimal :min karakter.',
            'isi.max' => 'Pesan maksimal :max karakter.',
        ];
    }
}
