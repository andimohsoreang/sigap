<?php

namespace App\Modules\Ai;

/**
 * Menyamarkan data pribadi sebelum teks dikirim ke model AI (UU 27/2022).
 * Teks asli tetap tersimpan di database Contact Center; yang dikirim hanya versi tersamar.
 *
 * Angka boleh ditulis dengan spasi, titik, strip, garis miring, atau kurung.
 * Bila ragu, angka disamarkan. Nama dan alamat dalam kalimat tidak dikenali.
 */
class PiiMasker
{
    /** Pemisah yang lazim di antara kelompok angka. */
    private const SEP = '[\h.\-‐‑–—\/()]';

    /** Bukan data pribadi: nomor tiket/rujukan, nilai rupiah, dan tanggal. */
    private const KEEP = '(?:\b(?:TKT|WBS|RJK|REF)-\d{6}-[2-9A-Z]{6}\b|\bTKT-\d{1,10}\b'
        .'|\bRp\.?\h?\d{1,3}(?:\.\d{3})+(?!\d)|(?<![\d.])\d{1,3}(?:\.\d{3})+(?=\h+rupiah)'
        .'|(?<!\d)\d{1,2}[-\/.]\d{1,2}[-\/.](?:19|20)\d{2}(?![-\/.]?\d)'
        .'|(?<!\d)(?:19|20)\d{2}-\d{2}-\d{2}(?![-\/.]?\d))(*SKIP)(*FAIL)|';

    public function mask(string $text): string
    {
        $sep = self::SEP;
        // Tidak memulai di tengah deret angka, supaya sisanya tidak tertinggal.
        $start = '(?<!\d)(?<!\d'.$sep.')(?<!\d'.$sep.'{2})(?<!\d'.$sep.'{3})';
        $phone = '/(?:'.$start.'|(?<!\d)(?=\+))(?:\((?=\+?\d{2,4}\)))?(?:\+?62'.$sep.'{0,3}(?:0\)?'.$sep.'?)?|0)8[1-9](?:'.$sep.'{0,3}\d){6,10}(?!\d)(?!'.$sep.'{1,3}\d{3})/u';
        $rules = [
            // Surel, termasuk "nama [at] contoh.id"
            ['/[A-Z0-9._%+-]+(?:@|\h?[\[(]at[\])]\h?)[A-Z0-9.-]+\.[A-Z]{2,}/iu', '[SUREL]'],
            // NIK: 16 digit utuh
            ['/(?<!\d)\d{16}(?!\d)/u', '[NIK]'],
            // Nomor HP Indonesia: 08…, 628…, +62 8…, (08…)
            [$phone, '[NOMOR HP]'],
            // NIK berpemisah: 9101 0145 0790 0002
            ['/'.self::KEEP.$start.'\d(?:'.$sep.'{0,3}\d){15}(?!\d)(?!'.$sep.'{1,3}\d{2})(?!\h?[.\-–\/]\h?\d)/iu', '[NIK]'],
            // Telepon rumah dan kantor: 021-5551234, (0971) 321555
            ['/'.self::KEEP.$start.'(?:\(0\d{2,3}\)|0\d{2,3})'.$sep.'{0,2}\d{3,4}'.$sep.'?\d{3,4}(?!\d)(?!'.$sep.'{1,3}\d{3})/iu', '[NOMOR]'],
            // Deret 10 angka atau lebih (rekening, KK, NPWP, dan lainnya)
            ['/'.self::KEEP.'(?<!\d)\d(?:'.$sep.'{0,3}\d){9,}(?!\d)/iu', '[NOMOR]'],
        ];

        return (string) preg_replace(array_column($rules, 0), array_column($rules, 1), mb_scrub($text, 'UTF-8'));
    }
}
