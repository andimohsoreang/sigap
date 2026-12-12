import { Link, router, useForm } from '@inertiajs/react';
import {
    BookOpen,
    CalendarClock,
    CheckCircle2,
    CircleHelp,
    Clock,
    ExternalLink,
    FileUp,
    Globe,
    ListChecks,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';

import { DataTable, type DataTableColumn } from '@/components/sigap/data-table';
import { EMPTY_LEGAL_BASIS, LegalBasisFields, legalBasisFrom, type StatusDasar } from '@/components/sigap/legal-basis-fields';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import AdminLayout, { AdminStat, Pill } from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';

type Status = 'draf' | 'ditinjau' | 'terbit';

interface Article {
    id: number;
    title: string;
    body: string;
    category: string | null;
    keywords: string | null;
    source: string | null;
    source_ref: string | null;
    source_url: string | null;
    status: Status;
    review_at: string | null;
    dasar_hukum: string | null;
    tanggal_dasar: string | null;
    status_dasar: StatusDasar | null;
    diganti_oleh: string | null;
    review_overdue: boolean;
    /** Catatan peninjau saat artikel dikembalikan ke draf. */
    review_note: string | null;
    used_count: number;
    helpful_rate: number | null;
    from_document: boolean;
    author: string | null;
    updated_at: string | null;
}

interface Unanswered {
    question: string;
    count: number;
    last_at: string | null;
}

interface Probe {
    question: string;
    results: { id: number; title: string; score: number; coverage: number }[];
    passages: { id: number; title: string; source: string | null; source_id: number | null }[];
}

interface Props {
    articles: Article[];
    stats: { terbit: number; ditinjau: number; draf: number; lewat_tinjau: number; sumber_menunggu: number };
    categories: string[];
    unanswered: Unanswered[];
    probe: Probe | null;
    can_publish: boolean;
    /** Fitur Basis Pengetahuan tingkat Kelola: menulis & mengubah artikel. */
    can_edit: boolean;
}

const STATUS_LABEL: Record<Status, string> = { draf: 'Draf', ditinjau: 'Ditinjau', terbit: 'Terbit' };

const EMPTY = {
    title: '',
    body: '',
    category: '',
    keywords: '',
    source: '',
    source_ref: '',
    source_url: '',
    status: 'draf' as Status,
    review_at: '',
    ...EMPTY_LEGAL_BASIS,
};

export default function Pengetahuan({ articles, stats, categories, unanswered, probe, can_publish: canPublish, can_edit: canEdit }: Props) {
    const [editing, setEditing] = useState<Article | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
    const form = useForm(EMPTY);

    const openNew = (title = '') => {
        setEditing(null);
        form.clearErrors();
        form.setData({ ...EMPTY, title });
        setFormOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const openEdit = (a: Article) => {
        setEditing(a);
        form.clearErrors();
        form.setData({
            title: a.title,
            body: a.body,
            category: a.category ?? '',
            keywords: a.keywords ?? '',
            source: a.source ?? '',
            source_ref: a.source_ref ?? '',
            source_url: a.source_url ?? '',
            status: a.status,
            review_at: a.review_at ?? '',
            ...legalBasisFrom(a),
        });
        setFormOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // /admin/pengetahuan?edit=ID (dari Tinjau berurutan) langsung membuka formulir ubah.
    useEffect(() => {
        const id = Number(new URLSearchParams(window.location.search).get('edit'));
        const target = id ? articles.find((a) => a.id === id) : undefined;
        if (target) openEdit(target);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const close = () => {
        setFormOpen(false);
        setEditing(null);
        form.reset();
        form.clearErrors();
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: close };
        if (editing) form.put(`/admin/pengetahuan/${editing.id}`, options);
        else form.post('/admin/pengetahuan', options);
    };

    const columns: DataTableColumn<Article>[] = [
        {
            accessorKey: 'title',
            header: 'Judul & sumber',
            // Lebar persentase + max-w-0: judul panjang dibungkus di kolom ini, tabel tidak melebar.
            meta: { label: 'Judul & sumber', mobile: 'title', className: 'w-[48%] max-w-0 whitespace-normal' },
            cell: ({ row }) => (
                <div className="min-w-0">
                    <button
                        type="button"
                        onClick={() => openEdit(row.original)}
                        className="text-left font-semibold break-words text-[var(--adm-text)] hover:text-[var(--acd-link,var(--adm-primary))] hover:underline"
                    >
                        {row.original.title}
                    </button>
                    <div className="mt-0.5 text-xs leading-relaxed break-words text-[var(--adm-text-2)]">
                        {[row.original.category, [row.original.source, row.original.source_ref].filter(Boolean).join(' · ')]
                            .filter(Boolean)
                            .join(' · ') || 'Sumber belum diisi'}
                        {row.original.from_document && ' · dari dokumen'}
                        {row.original.review_note && (
                            <span
                                data-tour={articles.find((a) => a.review_note)?.id === row.original.id ? 'pengetahuan.perlu-diperbaiki' : undefined}
                                className="ml-1 font-semibold text-[var(--adm-warning,#9a6400)]"
                            >
                                · perlu diperbaiki
                            </span>
                        )}
                        {row.original.source_url && (
                            <a
                                href={row.original.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-1 inline-flex items-center gap-0.5 text-[var(--acd-link,var(--adm-primary))] hover:underline"
                            >
                                tautan <ExternalLink className="h-3 w-3" />
                            </a>
                        )}
                    </div>
                </div>
            ),
        },
        {
            accessorKey: 'status',
            header: 'Status',
            meta: { label: 'Status' },
            cell: ({ getValue }) => <StatusPill status={getValue<Status>()} />,
        },
        {
            accessorKey: 'review_at',
            header: 'Tinjau ulang',
            meta: { label: 'Tinjau ulang' },
            cell: ({ row }) =>
                row.original.review_at ? (
                    <span
                        className={cn(
                            'whitespace-nowrap',
                            row.original.review_overdue ? 'font-semibold text-[var(--adm-danger)]' : 'text-[var(--adm-text-2)]',
                        )}
                    >
                        {row.original.review_overdue ? 'Lewat · ' : ''}
                        {formatDate(row.original.review_at)}
                    </span>
                ) : (
                    <span className="text-[var(--adm-text-3)]">—</span>
                ),
        },
        {
            accessorKey: 'used_count',
            header: 'Dipakai AI',
            meta: { label: 'Dipakai AI' },
            cell: ({ row }) => (
                <span className="text-[13px] whitespace-nowrap tabular-nums">
                    {row.original.used_count}× <span className="text-[var(--adm-text-3)]">dipakai</span>
                    <span className="block text-xs text-[var(--adm-text-2)]">
                        {row.original.helpful_rate === null ? 'Belum ada penilaian' : `${row.original.helpful_rate}% membantu`}
                    </span>
                </span>
            ),
        },
        {
            id: 'aksi',
            header: '',
            meta: { label: 'Aksi', disableToggle: true, disableSorting: true, mobile: 'end' },
            cell: ({ row }) => (
                <div className="flex items-center justify-end gap-1.5">
                    {canPublish && row.original.status === 'ditinjau' && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-2 text-xs text-[var(--adm-success)]"
                            onClick={() => router.post(`/admin/pengetahuan/${row.original.id}/terbitkan`, {}, { preserveScroll: true })}
                            title="Setujui dan terbitkan"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Terbitkan
                        </Button>
                    )}
                    {canEdit && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 p-0"
                            onClick={() => openEdit(row.original)}
                            title="Ubah"
                            aria-label={`Ubah ${row.original.title}`}
                        >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                    )}
                    {canPublish &&
                        (confirmDelete === row.original.id ? (
                            <span className="flex items-center gap-2 text-xs">
                                <button
                                    className="font-bold text-[var(--adm-danger)] hover:underline"
                                    onClick={() => {
                                        router.delete(`/admin/pengetahuan/${row.original.id}`, { preserveScroll: true });
                                        setConfirmDelete(null);
                                    }}
                                >
                                    Yakin hapus
                                </button>
                                <button className="text-[var(--adm-text-2)] hover:underline" onClick={() => setConfirmDelete(null)}>
                                    Batal
                                </button>
                            </span>
                        ) : (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-8 w-8 p-0 text-[var(--adm-danger)]"
                                onClick={() => setConfirmDelete(row.original.id)}
                                title="Hapus"
                                aria-label={`Hapus ${row.original.title}`}
                            >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                        ))}
                </div>
            ),
        },
    ];

    return (
        <AdminLayout
            title="Basis Pengetahuan"
            subtitle="Sumber jawaban asisten AI: artikel berstatus Terbit, ditambah kutipan langsung dari situs dan berkas resmi di Sumber Resmi."
            actions={
                <div data-tour="pengetahuan.aksi" className="flex flex-wrap gap-2">
                    {canPublish && stats.ditinjau + stats.sumber_menunggu > 0 && (
                        <Button size="sm" asChild>
                            <Link data-tour="pengetahuan.aksi-tinjau" href="/admin/pengetahuan/tinjau">
                                <ListChecks className="h-4 w-4" /> Tinjau berurutan ({stats.ditinjau + stats.sumber_menunggu})
                            </Link>
                        </Button>
                    )}
                    <Button size="sm" variant="outline" asChild>
                        <Link href="/admin/pengetahuan/sumber">
                            <Globe className="h-4 w-4" /> Sumber Resmi
                        </Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                        <Link href="/admin/pengetahuan/dokumen">
                            <FileUp className="h-4 w-4" /> {canEdit ? 'Buat dari dokumen resmi' : 'Dokumen resmi'}
                        </Link>
                    </Button>
                    {canEdit && (
                        <Button data-tour="pengetahuan.artikel-baru" size="sm" onClick={() => openNew()}>
                            <Plus className="h-4 w-4" /> Artikel baru
                        </Button>
                    )}
                </div>
            }
        >
            <div data-tour="pengetahuan.statistik" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <AdminStat label="Terbit" value={stats.terbit} icon={BookOpen} />
                <AdminStat label="Menunggu tinjauan" value={stats.ditinjau} tone={stats.ditinjau > 0 ? 'orange' : 'brand'} icon={Clock} />
                <AdminStat label="Draf" value={stats.draf} icon={Pencil} />
                <AdminStat
                    label="Lewat tanggal tinjau"
                    value={stats.lewat_tinjau}
                    tone={stats.lewat_tinjau > 0 ? 'red' : 'brand'}
                    icon={CalendarClock}
                />
            </div>

            {!canEdit && (
                <p
                    data-tour="pengetahuan.info-lihat"
                    className="mb-6 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-info-soft)] px-4 py-3 text-sm text-[var(--adm-text)]"
                >
                    Anda dapat membaca artikel{canPublish ? ' dan menerbitkan artikel yang menunggu tinjauan' : ''}. Menulis dan mengubah artikel
                    butuh akses Kelola Basis Pengetahuan.
                </p>
            )}
            {canEdit && !canPublish && (
                <p
                    data-tour="pengetahuan.info-penulis"
                    className="mb-6 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-info-soft)] px-4 py-3 text-sm text-[var(--adm-text)]"
                >
                    Artikel yang Anda tulis atau ubah akan berstatus <b>Ditinjau</b> sampai disetujui petugas yang berwenang menerbitkan. Setelah
                    terbit, artikel langsung dipakai asisten AI.
                </p>
            )}

            <Sheet open={formOpen} onOpenChange={(v) => !v && close()}>
                <SheetContent
                    side="right"
                    className="flex w-full flex-col gap-0 border-[var(--adm-border)] bg-[var(--acd-surface,#fff)] p-0 sm:max-w-2xl"
                >
                    <SheetHeader className="border-b border-[var(--adm-border)] px-6 py-4 pr-12 text-left">
                        <SheetTitle className="text-[17px] text-[var(--adm-text)]">
                            {!canEdit ? 'Lihat artikel' : editing ? 'Ubah artikel' : 'Artikel baru'}
                        </SheetTitle>
                        <SheetDescription className="text-[13px] text-[var(--adm-text-2)]">
                            {canPublish
                                ? 'Artikel berstatus Terbit langsung dipakai asisten AI sebagai sumber jawaban.'
                                : 'Artikel Anda berstatus Ditinjau sampai disetujui petugas yang berwenang menerbitkan.'}
                        </SheetDescription>
                    </SheetHeader>
                    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
                        <fieldset
                            disabled={!canEdit}
                            className="grid flex-1 grid-cols-1 content-start gap-4 overflow-y-auto px-6 py-5 md:grid-cols-3"
                        >
                            {editing?.review_note && (
                                <div
                                    className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 md:col-span-3"
                                    role="note"
                                >
                                    <p className="font-semibold">Catatan peninjau: perlu diperbaiki</p>
                                    <p className="mt-0.5 whitespace-pre-line">{editing.review_note}</p>
                                </div>
                            )}
                            <Field label="Judul (pertanyaan warga)" required error={form.errors.title} className="md:col-span-3">
                                <Input
                                    value={form.data.title}
                                    onChange={(e) => form.setData('title', e.target.value)}
                                    placeholder="Apa syarat menjadi peserta transmigrasi?"
                                />
                            </Field>
                            <Field label="Jawaban" required error={form.errors.body} className="md:col-span-3">
                                <Textarea
                                    value={form.data.body}
                                    onChange={(e) => form.setData('body', e.target.value)}
                                    rows={7}
                                    placeholder="Tulis jawaban resmi. Gunakan langkah bernomor untuk prosedur."
                                />
                            </Field>
                            <Field label="Kategori" error={form.errors.category}>
                                <Input
                                    value={form.data.category}
                                    onChange={(e) => form.setData('category', e.target.value)}
                                    list="kategori-pengetahuan"
                                    placeholder="Program, Pertanahan, Layanan Contact Center…"
                                />
                                <datalist id="kategori-pengetahuan">
                                    {categories.map((c) => (
                                        <option key={c} value={c} />
                                    ))}
                                </datalist>
                            </Field>
                            <Field label="Sumber resmi" error={form.errors.source}>
                                <Input
                                    value={form.data.source}
                                    onChange={(e) => form.setData('source', e.target.value)}
                                    placeholder="Nama pedoman / regulasi"
                                />
                            </Field>
                            <Field label="Rujukan (halaman / pasal)" error={form.errors.source_ref}>
                                <Input
                                    value={form.data.source_ref}
                                    onChange={(e) => form.setData('source_ref', e.target.value)}
                                    placeholder="Hal. 12 · Pasal 5"
                                />
                            </Field>
                            <Field label="Tautan dokumen resmi" error={form.errors.source_url} className="md:col-span-2">
                                <Input
                                    type="url"
                                    value={form.data.source_url}
                                    onChange={(e) => form.setData('source_url', e.target.value)}
                                    placeholder="https://jdih.transmigrasi.go.id/…"
                                />
                            </Field>
                            <LegalBasisFields
                                className="md:col-span-2"
                                value={form.data}
                                onChange={(field, value) => form.setData((data) => ({ ...data, [field]: value }))}
                                errors={form.errors}
                            />
                            <Field label="Kata kunci tambahan" error={form.errors.keywords}>
                                <Input
                                    value={form.data.keywords}
                                    onChange={(e) => form.setData('keywords', e.target.value)}
                                    placeholder="Istilah warga, pisahkan dengan koma"
                                />
                            </Field>
                            <Field label="Status" required error={form.errors.status}>
                                <Select value={form.data.status} onValueChange={(v) => form.setData('status', v as Status)}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="draf">Draf</SelectItem>
                                        <SelectItem value="ditinjau">Ditinjau</SelectItem>
                                        <SelectItem value="terbit">{canPublish ? 'Terbit (dipakai AI)' : 'Ajukan untuk terbit'}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field label="Tinjau ulang pada" error={form.errors.review_at}>
                                <Input type="date" value={form.data.review_at} onChange={(e) => form.setData('review_at', e.target.value)} />
                            </Field>
                        </fieldset>
                        <div className="flex flex-col-reverse gap-2 border-t border-[var(--adm-border)] px-6 py-4 sm:flex-row sm:justify-end">
                            <Button type="button" variant="outline" onClick={close}>
                                {canEdit ? 'Batal' : 'Tutup'}
                            </Button>
                            {canEdit && (
                                <Button type="submit" disabled={form.processing}>
                                    {editing ? 'Simpan perubahan' : 'Simpan artikel'}
                                </Button>
                            )}
                        </div>
                    </form>
                </SheetContent>
            </Sheet>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
                {/* Pembungkus penanda tur; grid agar kartu tabel tetap setinggi kolom samping. */}
                <div data-tour="pengetahuan.tabel" className="grid grid-cols-1">
                    <DataTable<Article>
                        columns={columns}
                        data={articles}
                        toolbarTitle="Artikel"
                        searchPlaceholder="Cari judul atau isi…"
                        itemLabel="artikel"
                        emptyMessage="Belum ada artikel."
                        filters={[
                            {
                                columnId: 'status',
                                placeholder: 'Semua status',
                                options: (Object.keys(STATUS_LABEL) as Status[]).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
                            },
                        ]}
                    />
                </div>

                <div className="flex flex-col gap-6">
                    <ProbeCard probe={probe} />
                    <Card data-tour="pengetahuan.belum-terjawab" className="h-fit border-[var(--adm-border)]">
                        <CardHeader className="border-b border-[var(--adm-border)] pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                                <CircleHelp className="h-4 w-4 text-[var(--acd-link,var(--adm-primary))]" /> Belum bisa dijawab AI
                            </CardTitle>
                            <p className="text-xs text-[var(--adm-text-2)]">
                                Pertanyaan warga 30 hari terakhir yang tidak menemukan sumber. Bahan artikel berikutnya.
                            </p>
                        </CardHeader>
                        <CardContent className="p-0">
                            {unanswered.length === 0 ? (
                                <p className="p-4 text-sm text-[var(--adm-text-2)]">Belum ada pertanyaan yang tidak terjawab.</p>
                            ) : (
                                <ul className="divide-y divide-[var(--adm-border)]">
                                    {unanswered.map((q) => (
                                        <li key={q.question} className="flex items-center gap-3 p-3">
                                            <span className="flex-1 text-sm text-[var(--adm-text)]">{q.question}</span>
                                            <span className="text-xs font-bold text-[var(--acd-link,var(--adm-primary))] tabular-nums">
                                                {q.count}×
                                            </span>
                                            {canEdit && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 rounded-full px-2.5 text-xs"
                                                    onClick={() => openNew(q.question)}
                                                >
                                                    Buat artikel
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AdminLayout>
    );
}

/** Coba pertanyaan warga: artikel mana yang akan dikirim ke AI sebagai sumber. */
function ProbeCard({ probe }: { probe: Probe | null }) {
    const [question, setQuestion] = useState(probe?.question ?? '');

    const submit = (e: FormEvent) => {
        e.preventDefault();
        router.get('/admin/pengetahuan', question.trim() ? { uji: question.trim() } : {}, {
            only: ['probe'],
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    return (
        <Card data-tour="pengetahuan.uji" className="h-fit border-[var(--adm-border)]">
            <CardHeader className="border-b border-[var(--adm-border)] pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[var(--adm-text)]">
                    <Search className="h-4 w-4 text-[var(--acd-link,var(--adm-primary))]" /> Uji pencarian
                </CardTitle>
                <p className="text-xs text-[var(--adm-text-2)]">
                    Tulis pertanyaan seperti warga. Artikel terbit yang ditemukan menjadi sumber jawaban AI.
                </p>
            </CardHeader>
            <CardContent className="space-y-3 p-4">
                <form onSubmit={submit} className="flex gap-2">
                    <Input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Mis. syarat ikut transmigrasi apa?"
                        aria-label="Pertanyaan uji"
                    />
                    <Button type="submit" size="sm" variant="outline">
                        Cari
                    </Button>
                </form>
                {probe &&
                    (probe.results.length === 0 && probe.passages.length === 0 ? (
                        <p className="rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                            Tidak ada artikel atau kutipan yang cocok. AI akan menjawab “belum menemukan informasi resmi” dan menawarkan petugas.
                        </p>
                    ) : probe.results.length === 0 ? (
                        <p className="rounded-md bg-[var(--adm-surface-2)] p-3 text-xs text-[var(--adm-text-2)]">
                            Tidak ada artikel yang cocok; AI menjawab dari kutipan di bawah.
                        </p>
                    ) : (
                        <ol className="space-y-2">
                            {probe.results.map((r, i) => (
                                <li key={r.id} className="flex items-start gap-2 text-sm">
                                    <span className="mt-0.5 text-xs font-bold text-[var(--acd-link,var(--adm-primary))] tabular-nums">[{i + 1}]</span>
                                    <span className="flex-1 text-[var(--adm-text)]">{r.title}</span>
                                    <span
                                        className="text-xs whitespace-nowrap text-[var(--adm-text-2)] tabular-nums"
                                        title="Skor · cakupan kata pertanyaan"
                                    >
                                        {r.score.toFixed(1)} · {r.coverage}%
                                    </span>
                                </li>
                            ))}
                        </ol>
                    ))}
                {probe && probe.passages.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--adm-border)] pt-3">
                        <p className="text-xs font-bold text-[var(--adm-text-2)]">Kutipan Sumber Resmi yang ikut dikirim</p>
                        <ol className="space-y-2">
                            {probe.passages.map((p, i) => (
                                <li key={p.id} className="flex items-start gap-2 text-sm">
                                    <span className="mt-0.5 text-xs font-bold text-[var(--acd-link,var(--adm-primary))] tabular-nums">
                                        [{probe.results.slice(0, 3).length + i + 1}]
                                    </span>
                                    <span className="flex-1">
                                        <Link
                                            href={`/admin/pengetahuan/sumber?sumber=${p.source_id}`}
                                            className="text-[var(--adm-text)] hover:underline"
                                        >
                                            {p.title}
                                        </Link>
                                        {p.source && <span className="block text-xs text-[var(--adm-text-2)]">{p.source}</span>}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function StatusPill({ status }: { status: Status }) {
    const tones = { terbit: 'success', ditinjau: 'warning', draf: 'neutral' } as const;
    return <Pill tone={tones[status]}>{STATUS_LABEL[status]}</Pill>;
}

function Field({
    label,
    required,
    error,
    className,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        // <label> pembungkus: label tertaut ke isian di dalamnya.
        <label className={cn('block space-y-1.5', className)}>
            <span className="block text-[13px] font-semibold text-[var(--adm-text)]">
                {label} {required && <span className="text-[var(--adm-danger)]">*</span>}
            </span>
            {children}
            {error && <span className="block text-xs font-semibold text-[var(--adm-danger)]">{error}</span>}
        </label>
    );
}

function formatDate(value: string): string {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}
