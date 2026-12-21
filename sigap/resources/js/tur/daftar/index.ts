import type { Tur } from '../types';
import { TUR as adminKonfigurasi } from './admin-konfigurasi';
import { TUR as adminMatriks } from './admin-matriks';
import { TUR as adminPengetahuan } from './admin-pengetahuan';
import { TUR as adminPesanMasuk } from './admin-pesan-masuk';
import { TUR as adminPortalKanal } from './admin-portal-kanal';
import { TUR as adminRujukan } from './admin-rujukan';
import { TUR as adminSambutan } from './admin-sambutan';
import { TUR as adminTiket } from './admin-tiket';
import { TUR as adminWbs } from './admin-wbs';
import { TUR as adminWhatsApp } from './admin-whatsapp';
import { TUR as akunWarga } from './akun-warga';
import { TUR as publikChat } from './publik-chat';
import { TUR as publikHalaman } from './publik-halaman';

/** Semua tur, urut seperti tampil di Pusat Panduan. */
export const SEMUA_TUR: Tur[] = [
    ...publikHalaman,
    ...publikChat,
    ...akunWarga,
    ...adminSambutan,
    ...adminMatriks,
    ...adminTiket,
    ...adminPesanMasuk,
    ...adminWhatsApp,
    ...adminRujukan,
    ...adminWbs,
    ...adminPengetahuan,
    ...adminPortalKanal,
    ...adminKonfigurasi,
];
