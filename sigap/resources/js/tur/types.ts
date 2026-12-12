import type { FeatureLevel } from '@/types';

import type { FeatureKey } from '@/lib/fitur';

/**
 * Kontrak data tur interaktif. Rancangan: docs/tur-interaktif/SPEC-TUR.md.
 * Isi tur (resources/js/tur/daftar/*.ts) hanya data: tanpa komponen, tanpa efek samping.
 */
export type JenisTur = 'sambutan' | 'fitur' | 'kasus' | 'tips';

export type PeranTur = 'tamu' | 'warga' | 'admin' | 'super_admin';

export type KonteksTur = {
    peran: PeranTur;
    /** Hak akses admin (auth.user.fitur); null untuk tamu dan warga. */
    fitur: Record<string, FeatureLevel> | null;
    cakupanTiket: 'unit' | 'semua' | null;
    aiAktif: boolean;
    layar: 'hp' | 'desktop';
    /** Pintasan allows(): apakah admin ini punya fitur pada tingkat itu. Selalu false untuk non-admin. */
    boleh: (key: FeatureKey, level?: FeatureLevel) => boolean;
};

export type Langkah = {
    /** Nilai atribut data-tour elemen yang disorot. Kosong = popover di tengah layar. */
    sorot?: string;
    judul: string;
    /** Maksimal 2 kalimat, 220 karakter. */
    teks: string;
    /** Langkah dilewati bila mengembalikan false (mis. tanpa hak Kelola). */
    syarat?: (ctx: KonteksTur) => boolean;
    /**
     * true = langkah dilewati bila elemen `sorot` tidak ada atau tidak terlihat.
     * false/kosong = popover tetap tampil di tengah tanpa sorotan.
     */
    opsional?: boolean;
    /** Pindah ke alamat statis ini sebelum langkah tampil (popover sebelumnya menawarkan tombol "Buka halaman"). */
    halaman?: string;
    /** Perilaku di layar kecil. Bawaan 'sama'. */
    hp?: 'sama' | 'lewati' | { sorot: string };
    /** true = elemen yang disorot boleh diklik atau diisi selama langkah ini. Hanya untuk aksi yang tidak mengubah data. */
    interaktif?: boolean;
};

export type Tur = {
    /** Unik. Awalan S- sambutan, F- fitur, K- contoh kasus, T- tips. */
    kode: string;
    jenis: JenisTur;
    judul: string;
    /** Satu kalimat untuk daftar di Pusat Panduan. */
    ringkas: string;
    /** Naik bila isi berubah berarti; Pusat Panduan menandai "Diperbarui". */
    versi: number;
    /** Mis. '1 menit'. */
    durasi: string;
    /** Judul kelompok di Pusat Panduan, mis. 'Manajemen Tiket'. */
    kelompok: string;
    /** Siapa yang melihat tur ini. */
    untuk: (ctx: KonteksTur) => boolean;
    /** Halaman tempat tur berjalan: alamat persis (tanpa query) atau pola. */
    halaman: string | RegExp;
    /**
     * Alamat yang dibuka saat tur dimulai dari Pusat Panduan. Wajib bila `halaman` berupa pola
     * dan ada alamat statis yang masuk akal; null = tur hanya bisa dimulai saat pengguna sudah
     * berada di halaman yang cocok (mis. detail tiket), dan `petunjukBuka` menjelaskan caranya.
     */
    mulai?: string | null;
    /** Mis. 'Buka salah satu tiket, lalu tekan tombol Panduan.' */
    petunjukBuka?: string;
    /** true = ditawarkan lewat kartu kecil saat pertama membuka halaman. Bawaan: true untuk 'fitur', false untuk lainnya. */
    tawarkan?: boolean;
    /** true = langsung berjalan sekali saat pertama cocok (hanya untuk sambutan pengguna yang masuk). */
    otomatis?: boolean;
    langkah: Langkah[];
};
