/**
 * Saklar Formulir Pengaduan masyarakat (/pengaduan/baru). Selama `false`,
 * pengaduan masyarakat disampaikan lewat Chat TARA: tautan formulir di
 * halaman publik mengarah ke chat dan tur formulir disembunyikan. Server
 * memakai saklar yang sama di config `contact_center.formulir_pengaduan`
 * (env FORMULIR_PENGADUAN_AKTIF).
 */
export const FORMULIR_PENGADUAN_AKTIF = false;
