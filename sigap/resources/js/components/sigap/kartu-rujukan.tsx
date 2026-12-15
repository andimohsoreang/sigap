import { csrfToken, type ChatMessage, type ReferralForm } from '@/components/sigap/live-chat-widget';
import { CheckCircle2, Copy, ExternalLink, ListChecks, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';

/**
 * Kartu rujukan di chat: penjelasan formulir portal, data yang diisi warga
 * sesuai jenis laporannya, lalu langsung ke portal tujuan. Data yang diisi
 * masuk ke petugas pendamping dan bisa disalin ke formulir portal.
 */
export function ReferralFormCard({
    message,
    onSubmit,
    mark = false,
}: {
    message: ChatMessage;
    /** Penanda tur untuk kartu terbaru. */
    mark?: boolean;
    /** Mengembalikan pesan galat, atau null bila tersimpan. */
    onSubmit: (message: ChatMessage, answers: string[]) => Promise<string | null>;
}) {
    const form = message.isian as ReferralForm;
    const portal = message.portal;
    const [values, setValues] = useState<string[]>(() => form.kolom.map((k) => k.awal ?? ''));
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    if (!portal) return null;

    const filling = form.status === 'menunggu';
    const missing = form.kolom.filter((k, i) => k.wajib && (values[i] ?? '').trim() === '').length;

    const logOpened = () => {
        if (!message.rujukan) return;
        const token = message.rujukan.url.split('/').pop();
        void fetch(`/rujukan/${token}/buka`, {
            method: 'POST',
            keepalive: true,
            credentials: 'same-origin',
            headers: { Accept: 'application/json', 'X-XSRF-TOKEN': csrfToken() },
        }).catch(() => undefined);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy || missing > 0) return;
        setBusy(true);
        setProblem(null);
        // Tab dibuka saat diklik (bukan setelah menunggu server) agar tidak diblokir browser.
        const tab = window.open('', '_blank');
        const failure = await onSubmit(message, values);
        setBusy(false);
        if (failure) {
            tab?.close();
            setProblem(failure);
            return;
        }
        logOpened();
        if (tab) {
            tab.opener = null;
            tab.location.href = portal.url;
        }
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(form.jawaban.map((j) => `${j.label}: ${j.nilai}`).join('\n'));
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2500);
        } catch {
            setProblem('Data belum tersalin. Blok teksnya lalu salin manual.');
        }
    };

    return (
        <section
            data-kartu-isian
            data-tour={mark ? 'chat.kartu-portal' : undefined}
            aria-label={`Rujukan ke ${portal.nama}`}
            className="space-y-3 rounded-2xl border border-[var(--tcd-border,#e6ebf0)] bg-[var(--tcd-surface,#fff)] p-4 text-[15px] leading-relaxed text-[var(--tcd-text,#1f2d3a)]"
        >
            <header>
                <h3 className="font-heading text-base font-semibold text-[var(--tcd-heading,var(--t-deep))]">{portal.nama}</h3>
                {form.jenis && <p className="text-sm text-[var(--tcd-text-2,#5b6b7a)]">{form.jenis}</p>}
            </header>
            <p className="whitespace-pre-line">{message.body}</p>

            {form.siapkan.length > 0 && (
                <div className="text-sm">
                    <p className="font-semibold">Siapkan untuk mengisi di {portal.nama}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[var(--tcd-text-2,#5b6b7a)]">
                        {form.siapkan.map((s) => (
                            <li key={s}>{s}</li>
                        ))}
                    </ul>
                </div>
            )}

            {filling && (
                <form onSubmit={submit} className="space-y-3 border-t border-[var(--tcd-border,#e6ebf0)] pt-3">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                        <ListChecks className="h-4 w-4" aria-hidden="true" /> Lengkapi data ini dulu
                    </p>
                    {form.kolom.map((k, i) => (
                        <label key={k.label} className="block text-sm">
                            <span className="mb-1 block font-medium">
                                {k.label} {!k.wajib && <span className="font-normal text-[var(--tcd-text-2,#5b6b7a)]">(opsional)</span>}
                            </span>
                            <textarea
                                rows={/uraian|terjadi|kendala/i.test(k.label) ? 3 : 1}
                                maxLength={1000}
                                required={k.wajib}
                                value={values[i] ?? ''}
                                onChange={(e) => setValues((v) => v.map((x, n) => (n === i ? e.target.value : x)))}
                                className="block w-full rounded-lg border border-[var(--tcd-border-2,#8b97a3)] bg-[var(--tcd-surface,#fff)] px-3 py-2 text-[15px] outline-none focus:border-[var(--tcd-primary,var(--t-navy))]"
                            />
                        </label>
                    ))}
                    <p className="text-xs text-[var(--tcd-text-2,#5b6b7a)]">
                        NIK tidak perlu ditulis di sini. Isi NIK hanya di formulir {portal.nama}.
                    </p>
                    <button
                        type="submit"
                        disabled={busy || missing > 0}
                        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--tcd-primary,var(--t-navy))] px-4 text-[15px] font-semibold text-white disabled:opacity-50"
                    >
                        {busy ? 'Menyimpan…' : `Simpan & lanjut ke ${portal.nama}`} <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {missing > 0 && <p className="text-center text-xs text-[var(--tcd-text-2,#5b6b7a)]">{missing} data wajib belum diisi.</p>}
                </form>
            )}

            {form.jawaban.length > 0 && (
                <div className="border-t border-[var(--tcd-border,#e6ebf0)] pt-3 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-[var(--tcd-success,#14603f)]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Data Anda sudah kami terima
                    </p>
                    <dl className="mt-2 space-y-1">
                        {form.jawaban.map((j) => (
                            <div key={j.label}>
                                <dt className="inline text-[var(--tcd-text-2,#5b6b7a)]">{j.label}: </dt>
                                <dd className="inline break-words">{j.nilai}</dd>
                            </div>
                        ))}
                    </dl>
                    <button
                        type="button"
                        onClick={() => void copy()}
                        className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline"
                    >
                        <Copy className="h-4 w-4" aria-hidden="true" /> {copied ? 'Tersalin' : 'Salin data untuk ditempel di portal'}
                    </button>
                </div>
            )}

            {problem && (
                <p role="alert" className="flex items-start gap-2 text-sm font-medium text-[var(--tcd-danger,#b3261e)]">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {problem}
                </p>
            )}

            {form.langkah.length > 0 && (
                <details className="border-t border-[var(--tcd-border,#e6ebf0)] pt-3 text-sm">
                    <summary className="cursor-pointer font-semibold">Langkah mengisi di {portal.nama}</summary>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-[var(--tcd-text-2,#5b6b7a)]">
                        {form.langkah.map((l) => (
                            <li key={l}>{l}</li>
                        ))}
                    </ol>
                </details>
            )}

            <footer className="space-y-1 border-t border-[var(--tcd-border,#e6ebf0)] pt-3 text-sm">
                {!filling && (
                    <a
                        href={portal.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={logOpened}
                        className="mb-2 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--tcd-primary,var(--t-navy))] px-4 text-[15px] font-semibold text-white hover:opacity-90"
                    >
                        {portal.tombol} <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span className="sr-only">(membuka tab baru)</span>
                    </a>
                )}
                {message.rujukan && (
                    <p className="text-[var(--tcd-text-2,#5b6b7a)]">
                        Setelah melapor, kirim kode dari {portal.nama} di chat ini. Rujukan <span className="font-mono">{message.rujukan.kode}</span>{' '}
                        ·{' '}
                        <a href={message.rujukan.url} className="font-semibold text-[var(--tcd-link,var(--t-navy))] hover:underline">
                            Buka pengantar &amp; langkahnya
                        </a>
                    </p>
                )}
            </footer>
        </section>
    );
}
