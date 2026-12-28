/* Service worker Web Push panel petugas Contact Center.
 * Menampilkan notifikasi dari server walau tab Contact Center ditutup. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = { judul: 'Contact Center', isi: event.data ? event.data.text() : '' };
    }
    const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/admin';
    event.waitUntil(
        self.registration.showNotification(data.judul || 'Contact Center', {
            body: data.isi || '',
            icon: '/images/brand/logo-kementrans.png',
            badge: '/images/brand/logo-kementrans.png',
            tag: data.tag || undefined,
            renotify: Boolean(data.tag),
            data: { url },
        }),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/admin', self.location.origin).href;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
            for (const c of list) {
                if (new URL(c.url).pathname.startsWith('/admin') && 'focus' in c) {
                    return c.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : w));
                }
            }
            return self.clients.openWindow(url);
        }),
    );
});
