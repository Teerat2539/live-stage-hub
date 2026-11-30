// Service worker: ไฟล์ของแอปเองโหลดจากเน็ตก่อนเสมอ (อัปเดตเห็นทันที) และเก็บสำเนาไว้ในเครื่อง
// เน็ตช้าเกิน 4 วินาทีหรือหลุด → ใช้สำเนาในเครื่องแทน · ข้อมูลเรียลไทม์จาก Firebase ไม่ผ่านตัวนี้
const CACHE = 'lsh-files';
const SLOW_MS = 4000;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('version.json')) return;
  // no-cache: ถามเซิร์ฟเวอร์ทุกครั้งว่าไฟล์เปลี่ยนไหม (ไม่เปลี่ยนก็ได้ 304 เร็ว) กันได้ style.css เก่าจากแคชเบราว์เซอร์หลังอัปเดต
  // เปิดหน้าแอปใช้คำขอเดิม (redirect ของโฮสต์ต้องให้เบราว์เซอร์จัดการเอง)
  const net = fetch(req.mode === 'navigate' ? req : new Request(req.url, { cache: 'no-cache' })).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  const cached = () => caches.match(req);   // ไม่ ignoreSearch: ลิงก์ ?v= ของปุ่มอัปเดตต้องได้ไฟล์ใหม่ ไม่ใช่สำเนาเก่า
  e.respondWith(new Promise((resolve, reject) => {
    let done = false;
    const use = (r) => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => cached().then(use), SLOW_MS);
    net.then((r) => { clearTimeout(t); use(r); })
      .catch(() => { clearTimeout(t); cached().then((r) => r ? use(r) : (!done && reject(new Error('offline')))); });
  }));
});

// 3.19: แจ้งเตือนท็อคแบค (Web Push จาก push-worker) · 3.19.2: badge = แท่งเสียงสีขาวพื้นโปร่ง (ไอคอนแถบสถานะ Android ใช้แค่รูปทรง) · เปิดแอปค้างหน้าจออยู่ = ไม่เด้ง (มีแถบในแอปแล้ว)
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    if (cs.some((c) => c.visibilityState === 'visible' && c.focused)) return;
    return self.registration.showNotification(d.title || 'ท็อคแบคใหม่', { body: d.body || '', tag: d.tag || 'lsh-tb', icon: 'icon-192.png', badge: 'badge-96.png', data: { tb: 1 } });
  }));
});
self.addEventListener('notificationclick', (e) => {   // แตะแจ้งเตือน = เปิดแอปที่หน้าต่างท็อคแบค
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs[0]; if (c) { c.postMessage({ lsh: 'tb' }); return c.focus(); }
    return self.clients.openWindow('./?tb=1');
  }));
});
