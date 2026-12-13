import type { UseCase } from '../types';
import { USE_CASE as adminDisposisi } from './admin-disposisi';
import { USE_CASE as adminKonfigurasi } from './admin-konfigurasi';
import { USE_CASE as adminPengetahuan } from './admin-pengetahuan';
import { USE_CASE as adminPercakapan } from './admin-percakapan';
import { USE_CASE as adminTiket } from './admin-tiket';
import { USE_CASE as akunWarga } from './akun-warga';
import { USE_CASE as publikChat } from './publik-chat';
import { USE_CASE as publikHalaman } from './publik-halaman';

/** Semua use case latihan. Urutan tampil mengikuti area.ts, bukan urutan di sini. */
export const SEMUA_USE_CASE: UseCase[] = [
    ...publikHalaman,
    ...publikChat,
    ...akunWarga,
    ...adminTiket,
    ...adminDisposisi,
    ...adminPercakapan,
    ...adminPengetahuan,
    ...adminKonfigurasi,
];
