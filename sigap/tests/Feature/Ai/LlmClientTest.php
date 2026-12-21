<?php

namespace Tests\Feature\Ai;

use App\Modules\Ai\AiException;
use App\Modules\Ai\Drivers\FakeLlmClient;
use App\Modules\Ai\Drivers\OpenAiCompatibleClient;
use App\Modules\Ai\LlmClient;
use App\Modules\Ai\PiiMasker;
use App\Modules\Ai\Prompts;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class LlmClientTest extends TestCase
{
    private function client(): OpenAiCompatibleClient
    {
        return new OpenAiCompatibleClient('https://ai.test/v1', 'kunci-uji', 'model-uji');
    }

    public function test_openai_compatible_client_posts_chat_completion_and_returns_content(): void
    {
        Http::fake(['ai.test/*' => Http::response(['choices' => [['message' => ['content' => ' Halo ']]]])]);

        $this->assertSame('Halo', $this->client()->complete([['role' => 'user', 'content' => 'hai']], json: true));

        Http::assertSent(fn (Request $r) => $r->url() === 'https://ai.test/v1/chat/completions'
            && $r->hasHeader('Authorization', 'Bearer kunci-uji')
            && $r['model'] === 'model-uji'
            && $r['response_format'] === ['type' => 'json_object']);
    }

    public function test_reasoning_effort_is_sent_only_when_configured(): void
    {
        Http::fake(['ai.test/*' => Http::response(['choices' => [['message' => ['content' => 'ok']]]])]);

        $this->client()->complete([['role' => 'user', 'content' => 'hai']]);
        (new OpenAiCompatibleClient('https://ai.test/v1', 'kunci-uji', 'model-uji', reasoningEffort: 'none'))
            ->complete([['role' => 'user', 'content' => 'hai']]);

        $sent = Http::recorded()->map(fn ($pair) => $pair[0]->data());
        $this->assertArrayNotHasKey('reasoning_effort', $sent[0]);
        $this->assertSame('none', $sent[1]['reasoning_effort']);
    }

    public function test_client_retries_without_response_format_when_provider_rejects_it(): void
    {
        Http::fake(['ai.test/*' => Http::sequence()
            ->push(['error' => 'response_format tidak didukung'], 400)
            ->push(['choices' => [['message' => ['content' => '{"ok":true}']]]])]);

        $this->assertSame('{"ok":true}', $this->client()->complete([['role' => 'user', 'content' => 'x']], json: true));

        Http::assertSentCount(2);
    }

    public function test_client_throws_on_server_error(): void
    {
        Http::fake(['ai.test/*' => Http::response([], 503)]);

        $this->expectException(AiException::class);
        $this->client()->complete([['role' => 'user', 'content' => 'x']]);
    }

    public function test_driver_is_chosen_from_config(): void
    {
        config(['services.ai.driver' => 'fake']);
        $this->assertInstanceOf(FakeLlmClient::class, app(LlmClient::class));

        config(['services.ai.driver' => 'openai']);
        $this->assertInstanceOf(OpenAiCompatibleClient::class, app(LlmClient::class));
    }

    public function test_masker_hides_nik_phone_email_and_long_numbers(): void
    {
        $masked = (new PiiMasker)->mask('NIK 3201234567890123, HP 0812-3456-7890 / +6281234567890, surel budi@contoh.id, rek 1234567890');

        $this->assertSame('NIK [NIK], HP [NOMOR HP] / [NOMOR HP], surel [SUREL], rek [NOMOR]', $masked);
    }

    public function test_masker_keeps_ticket_numbers_and_short_numbers(): void
    {
        $text = 'Tiket TKT-261012-7KQ4MZ sejak 3 bulan, jalan 2 km';

        $this->assertSame($text, (new PiiMasker)->mask($text));
    }

    #[DataProvider('writtenNumbers')]
    public function test_masker_hides_numbers_however_they_are_written(string $text, string $expected): void
    {
        $masker = new PiiMasker;

        $this->assertSame($expected, $masker->mask($text));
        $this->assertSame($expected, $masker->mask($masker->mask($text)), 'Penyamaran ulang tidak mengubah hasil.');
    }

    /** @return array<string, array{string, string}> */
    public static function writtenNumbers(): array
    {
        return [
            'nik spasi' => ['NIK 9101 0145 0790 0002 atas nama saya', 'NIK [NIK] atas nama saya'],
            'nik titik' => ['NIK 9101.0145.0790.0002.', 'NIK [NIK].'],
            'nik strip' => ['9101-0145-0790-0002', '[NIK]'],
            'nik kelompok wilayah' => ['91.01.01.450790.0002', '[NIK]'],
            'nik spasi lalu angka' => ['NIK 9101 0145 0790 0002 3 bulan lalu', 'NIK [NIK] 3 bulan lalu'],
            'nik utuh setelah rt' => ['RT 02 9101014507900002', 'RT 02 [NIK]'],
            'hp +62 spasi' => ['HP +62 812-3456-7890', 'HP [NOMOR HP]'],
            'hp +62 strip' => ['+62-812-3456-7890', '[NOMOR HP]'],
            'hp +62 (0)' => ['+62 (0)812 3456 7890', '[NOMOR HP]'],
            'hp kurung' => ['HP (0812) 3456 7890, terima kasih', 'HP [NOMOR HP], terima kasih'],
            'hp dalam kurung' => ['Budi (081234567890)', 'Budi ([NOMOR HP])'],
            'hp garis miring' => ['0812/3456/7890', '[NOMOR HP]'],
            'dua hp' => ['0812-3456-7890 / 0813-5555-6666', '[NOMOR]'],
            'dua hp dengan kata' => ['0812-3456-7890 atau 0813-5555-6666', '[NOMOR HP] atau [NOMOR HP]'],
            'nik setelah tanggal' => ['tgl 16-12-2026 3261 - 2076 - 0987 - 6289', 'tgl 16-12-2026 [NOMOR]'],
            'nik berisi pola hp' => ['NIK 126546/081200/8641 RT 02', 'NIK [NIK] RT 02'],
            'telepon rumah' => ['Telp 021-5551234', 'Telp [NOMOR]'],
            'telepon rumah kurung' => ['Telp (0971) 321555', 'Telp [NOMOR]'],
            'rekening strip' => ['rek 1234-5678-9012-3', 'rek [NOMOR]'],
            'npwp' => ['NPWP 09.254.294.3-407.000', 'NPWP [NOMOR]'],
            'surel at' => ['budi [at] contoh.id', '[SUREL]'],
        ];
    }

    #[DataProvider('ordinaryNumbers')]
    public function test_masker_keeps_ordinary_numbers(string $text): void
    {
        $this->assertSame($text, (new PiiMasker)->mask($text));
    }

    /** @return array<string, array{string}> */
    public static function ordinaryNumbers(): array
    {
        return [
            'tiket berawalan angka' => ['Tiket TKT-261216-482193 dan TKT-1234567890'],
            'wbs dan rujukan' => ['WBS-261215-234567, RJK-261216-987654'],
            'rupiah' => ['Dana Rp 1.500.000.000 atau 2.500.000.000 rupiah'],
            'tanggal dan jam' => ['Sejak 16-12-2026 03.15 sampai 2026-12-17 08.00'],
            'jam layanan' => ['Buka 08.00-16.00, 5 hari kerja'],
            'alamat dan luas' => ['SP 3 RT 02 RW 01, lahan 2 ha, 45 KK, kode pos 99614'],
            'aturan' => ['UU Nomor 29 Tahun 2009 dan Permen 3/2024'],
        ];
    }

    public function test_decode_json_tolerates_fences_and_preamble(): void
    {
        $this->assertSame(['a' => 1], Prompts::decodeJson("Berikut:\n```json\n{\"a\":1}\n```"));
        $this->assertNull(Prompts::decodeJson('bukan json'));
    }
}
