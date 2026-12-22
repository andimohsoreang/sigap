// Uji beban Contact Center: tiap pengguna maya menjalani satu sesi warga
// (beranda -> halaman chat -> mulai chat -> 3 pesan + baca balasan -> lacak).
// Pakai: node scripts/uji-beban.mjs <BASE_URL> <pengguna_serentak> <durasi_detik>
// PENTING: jalankan ke salinan/staging dengan AI_ENABLED=false, MAIL_MAILER=log,
// dan TRUSTED_PROXIES=127.0.0.1 (agar batas laju per IP memakai X-Forwarded-For
// berbeda per pengguna maya). Jangan jalankan ke server produksi yang sedang dipakai.
const [BASE = 'http://127.0.0.1:8031', VU = '20', DUR = '60'] = process.argv.slice(2);
const vus = +VU, durMs = +DUR * 1000;
const stats = {}; let sesi = 0, sesiGagal = 0;
const rec = (name, ms, ok, code) => {
  const s = (stats[name] ??= { n: 0, gagal: 0, t: [], kode: {} });
  s.n++; s.t.push(ms); if (!ok) { s.gagal++; s.kode[code] = (s.kode[code] || 0) + 1; }
};
const PROV = ['Kalimantan Barat', 'Sulawesi Tengah', 'Riau', 'Papua Selatan', 'Jawa Timur'];
const PESAN = ['Bagaimana cara mendaftar program transmigrasi?', 'Sertifikat tanah saya belum terbit, harus ke mana?', 'Terima kasih informasinya.'];

function client(ip) {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  return async function req(name, method, path, body) {
    const headers = { 'X-Forwarded-For': ip, Cookie: cookie(), Accept: body !== undefined || method === 'GET' && path.startsWith('/chat/pesan') ? 'application/json' : 'text/html' };
    if (jar['XSRF-TOKEN']) headers['X-XSRF-TOKEN'] = decodeURIComponent(jar['XSRF-TOKEN']);
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const t0 = performance.now();
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
      var teks = await res.text();
    } catch (e) { rec(name, performance.now() - t0, false, 'net'); return null; }
    for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); }
    // Kode 2xx/3xx saja tidak cukup: pastikan isinya benar-benar halaman atau JSON aplikasi.
    let ok = res.status < 400 && !/Fatal error|Uncaught|Whoops|Server Error/.test(teks);
    if (ok && headers.Accept === 'text/html' && res.status === 200) ok = teks.includes('data-page');
    if (ok && headers.Accept === 'application/json' && res.status === 200) { try { JSON.parse(teks); } catch { ok = false; } }
    rec(name, performance.now() - t0, ok, ok ? res.status : (res.status < 400 ? 'isi-salah' : res.status));
    return ok;
  };
}

async function vu(id, end) {
  let k = 0;
  while (Date.now() < end) {
    k++;
    const ip = `10.${(id >> 8) & 255}.${id & 255}.${k & 255}`;
    const req = client(ip);
    let ok = true;
    ok &&= !!(await req('GET /', 'GET', '/'));
    ok &&= !!(await req('GET /chat', 'GET', '/chat'));
    ok &&= !!(await req('POST /chat/mulai', 'POST', '/chat/mulai', { nama: 'Warga Uji Beban', provinsi: PROV[id % PROV.length] }));
    for (const p of PESAN) {
      if (!ok) break;
      ok &&= !!(await req('POST /chat/pesan', 'POST', '/chat/pesan', { body: p }));
      ok &&= !!(await req('GET /chat/pesan', 'GET', '/chat/pesan'));
    }
    ok &&= !!(await req('GET /lacak', 'GET', '/lacak'));
    sesi++; if (!ok) sesiGagal++;
  }
}

const t0 = Date.now(), end = t0 + durMs;
await Promise.all(Array.from({ length: vus }, (_, i) => vu(i + 1, end)));
const detik = (Date.now() - t0) / 1000;
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
let total = 0, gagal = 0;
const baris = Object.entries(stats).map(([k, s]) => { total += s.n; gagal += s.gagal; return { k, n: s.n, gagal: s.gagal, kode: s.kode, p50: pct(s.t, .5), p95: pct(s.t, .95), maks: Math.max(...s.t) }; });
console.log(JSON.stringify({ base: BASE, pengguna_serentak: vus, durasi_detik: +detik.toFixed(1), sesi, sesi_gagal: sesiGagal, sesi_per_detik: +(sesi / detik).toFixed(2), permintaan: total, gagal, permintaan_per_detik: +(total / detik).toFixed(1), rincian: baris.map(b => ({ ...b, p50: Math.round(b.p50), p95: Math.round(b.p95), maks: Math.round(b.maks) })) }, null, 1));
