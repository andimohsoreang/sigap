<?php

namespace App\Support;

use RuntimeException;
use ZipArchive;

/**
 * Penulis .xlsx sederhana (SpreadsheetML) tanpa pustaka pihak ketiga.
 *
 * Cukup untuk laporan rekap: beberapa sheet, teks dan angka, beberapa gaya
 * tetap, lebar kolom, baris beku, dan sel gabungan. Nilai string disimpan
 * sebagai inline string sehingga tidak perlu tabel sharedStrings.
 */
class XlsxWriter
{
    public const NORMAL = 0;

    public const JUDUL = 1;

    public const KEPALA = 2;

    public const TEBAL = 3;

    public const PERSEN = 4;

    public const REDUP = 5;

    public const BAGIAN = 6;

    public const TOTAL = 7;

    public const TOTAL_PERSEN = 8;

    public const DESIMAL = 9;

    /** @var array<int, array{name: string, rows: array<int, array<int, array{0: mixed, 1: int}>>, widths: array<int, float>, freeze: ?int, merges: array<int, string>}> */
    private array $sheets = [];

    private int $current = -1;

    public function sheet(string $name): static
    {
        $name = mb_substr(preg_replace('/[\[\]\*\?\/\\\\:]/', ' ', $name) ?? 'Sheet', 0, 31);
        $this->sheets[] = ['name' => $name, 'rows' => [], 'widths' => [], 'freeze' => null, 'merges' => []];
        $this->current = count($this->sheets) - 1;

        return $this;
    }

    /** @param array<int, float> $widths lebar kolom berurutan dari kolom A */
    public function widths(array $widths): static
    {
        $this->sheets[$this->current]['widths'] = array_values($widths);

        return $this;
    }

    /** Bekukan semua baris sampai dan termasuk baris ke-$row (1-based). */
    public function freezeRows(int $row): static
    {
        $this->sheets[$this->current]['freeze'] = $row;

        return $this;
    }

    /**
     * Tambah satu baris. Tiap sel boleh nilai polos (pakai $style) atau
     * pasangan [nilai, gaya]. Null menghasilkan sel kosong.
     *
     * @param  array<int, mixed>  $cells
     */
    public function row(array $cells = [], int $style = self::NORMAL, ?int $mergeTo = null): static
    {
        $row = [];
        foreach (array_values($cells) as $cell) {
            $row[] = is_array($cell) ? [$cell[0], $cell[1]] : [$cell, $style];
        }
        $sheet = &$this->sheets[$this->current];
        $sheet['rows'][] = $row;
        if ($mergeTo !== null && $mergeTo > 1) {
            $r = count($sheet['rows']);
            $sheet['merges'][] = 'A'.$r.':'.self::col($mergeTo).$r;
        }

        return $this;
    }

    public function blank(): static
    {
        return $this->row([]);
    }

    public function build(): string
    {
        if ($this->sheets === []) {
            throw new RuntimeException('Workbook tanpa sheet.');
        }

        $path = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Tidak bisa membuat berkas xlsx.');
        }

        $n = count($this->sheets);
        $zip->addFromString('[Content_Types].xml', $this->contentTypes($n));
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>');
        $zip->addFromString('xl/workbook.xml', $this->workbook());
        $zip->addFromString('xl/_rels/workbook.xml.rels', $this->workbookRels($n));
        $zip->addFromString('xl/styles.xml', $this->styles());
        foreach ($this->sheets as $i => $sheet) {
            $zip->addFromString('xl/worksheets/sheet'.($i + 1).'.xml', $this->sheetXml($sheet, $i === 0));
        }
        $zip->close();

        $bytes = (string) file_get_contents($path);
        @unlink($path);

        return $bytes;
    }

    public static function col(int $index): string
    {
        $name = '';
        while ($index > 0) {
            $mod = ($index - 1) % 26;
            $name = chr(65 + $mod).$name;
            $index = intdiv($index - $mod, 26);
        }

        return $name;
    }

    private static function esc(string $s): string
    {
        // Buang karakter kontrol yang tidak sah di XML.
        $s = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $s);

        return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    private function contentTypes(int $n): string
    {
        $sheets = '';
        for ($i = 1; $i <= $n; $i++) {
            $sheets .= '<Override PartName="/xl/worksheets/sheet'.$i.'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            .$sheets.'</Types>';
    }

    private function workbook(): string
    {
        $sheets = '';
        foreach ($this->sheets as $i => $sheet) {
            $sheets .= '<sheet name="'.self::esc($sheet['name']).'" sheetId="'.($i + 1).'" r:id="rId'.($i + 1).'"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            .'<sheets>'.$sheets.'</sheets></workbook>';
    }

    private function workbookRels(int $n): string
    {
        $rels = '';
        for ($i = 1; $i <= $n; $i++) {
            $rels .= '<Relationship Id="rId'.$i.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'.$i.'.xml"/>';
        }
        $rels .= '<Relationship Id="rId'.($n + 1).'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'.$rels.'</Relationships>';
    }

    /** Gaya tetap: urutan cellXfs harus sama dengan konstanta kelas. */
    private function styles(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>'
            .'<fonts count="5">'
            .'<font><sz val="10"/><color rgb="FF0F2233"/><name val="Arial"/></font>'
            .'<font><b/><sz val="14"/><color rgb="FF022B4A"/><name val="Arial"/></font>'
            .'<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>'
            .'<font><b/><sz val="10"/><color rgb="FF0F2233"/><name val="Arial"/></font>'
            .'<font><i/><sz val="9"/><color rgb="FF6D7681"/><name val="Arial"/></font>'
            .'</fonts>'
            .'<fills count="5">'
            .'<fill><patternFill patternType="none"/></fill>'
            .'<fill><patternFill patternType="gray125"/></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FF003D68"/><bgColor indexed="64"/></patternFill></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFE8F0F7"/><bgColor indexed="64"/></patternFill></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFF6F8FA"/><bgColor indexed="64"/></patternFill></fill>'
            .'</fills>'
            .'<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
            .'<border><left/><right/><top/><bottom style="thin"><color rgb="FFDCE3EA"/></bottom><diagonal/></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="10">'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>'
            .'<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'
            .'<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"><alignment vertical="center"/></xf>'
            .'<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>'
            .'<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment wrapText="1" vertical="top"/></xf>'
            .'<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
            .'<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
            .'<xf numFmtId="164" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
            .'<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>'
            .'</cellXfs>'
            .'<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
            .'</styleSheet>';
    }

    /** @param array{name: string, rows: array<int, array<int, array{0: mixed, 1: int}>>, widths: array<int, float>, freeze: ?int, merges: array<int, string>} $sheet */
    private function sheetXml(array $sheet, bool $selected): string
    {
        $view = '<sheetView workbookViewId="0" showGridLines="0"'.($selected ? ' tabSelected="1"' : '').'>';
        if ($sheet['freeze']) {
            $top = 'A'.($sheet['freeze'] + 1);
            $view .= '<pane ySplit="'.$sheet['freeze'].'" topLeftCell="'.$top.'" activePane="bottomLeft" state="frozen"/>';
        }
        $view .= '</sheetView>';

        $cols = '';
        foreach ($sheet['widths'] as $i => $w) {
            $cols .= '<col min="'.($i + 1).'" max="'.($i + 1).'" width="'.$w.'" customWidth="1"/>';
        }

        $rows = '';
        foreach ($sheet['rows'] as $r => $cells) {
            $rn = $r + 1;
            $xml = '';
            foreach ($cells as $c => [$value, $style]) {
                $ref = self::col($c + 1).$rn;
                if ($value === null || $value === '') {
                    $xml .= $style ? '<c r="'.$ref.'" s="'.$style.'"/>' : '';
                } elseif (is_int($value) || is_float($value)) {
                    $xml .= '<c r="'.$ref.'" s="'.$style.'"><v>'.(is_float($value) ? round($value, 6) : $value).'</v></c>';
                } else {
                    $xml .= '<c r="'.$ref.'" s="'.$style.'" t="inlineStr"><is><t xml:space="preserve">'.self::esc((string) $value).'</t></is></c>';
                }
            }
            $rows .= '<row r="'.$rn.'">'.$xml.'</row>';
        }

        $merges = '';
        if ($sheet['merges'] !== []) {
            $merges = '<mergeCells count="'.count($sheet['merges']).'">';
            foreach ($sheet['merges'] as $m) {
                $merges .= '<mergeCell ref="'.$m.'"/>';
            }
            $merges .= '</mergeCells>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            .'<sheetViews>'.$view.'</sheetViews>'
            .($cols !== '' ? '<cols>'.$cols.'</cols>' : '')
            .'<sheetData>'.$rows.'</sheetData>'.$merges
            .'<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
            .'<pageSetup orientation="landscape" paperSize="9"/>'
            .'</worksheet>';
    }
}
