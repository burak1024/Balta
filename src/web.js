// Balta - web paneli (aynı ağdan telefon/bilgisayarla http://<pi-ip>:8080)
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import * as store from './db.js';
import { wa, refreshGroups } from './whatsapp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function startWeb({ processPending, live = {} }) {
  const app = express();
  app.use(express.json());

  // Basit şifre koruması (kullanıcı adı: balta, şifre: PANEL_PASSWORD)
  const pass = process.env.PANEL_PASSWORD;
  // Ekran anahtarı: Raspberry Pi ekranı şifre sormadan açılsın diye (?ekran=1&anahtar=...)
  // Doğru anahtarla bir kez gelinince tarayıcıya çerez bırakılır.
  const screenKey = process.env.EKRAN_ANAHTARI || '';
  const keyOk = (k) => !!screenKey && typeof k === 'string' && k.length === screenKey.length &&
    crypto.timingSafeEqual(Buffer.from(k), Buffer.from(screenKey));
  const cookieKey = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith('balta_ekran='))?.slice(12);
  if (pass) {
    app.use((req, res, next) => {
      if (keyOk(req.query.anahtar)) {
        res.setHeader('Set-Cookie', `balta_ekran=${screenKey}; Max-Age=315360000; Path=/; HttpOnly; SameSite=Strict`);
        return next();
      }
      if (keyOk(cookieKey(req))) return next();
      const [type, b64] = (req.headers.authorization || '').split(' ');
      const cred = Buffer.from(b64 || '', 'base64').toString();
      const p = cred.slice(cred.indexOf(':') + 1);
      if (type === 'Basic' && p === pass) return next();
      res.set('WWW-Authenticate', 'Basic realm="Balta"').status(401).send('Giriş gerekli');
    });
  } else {
    console.warn('[UYARI] PANEL_PASSWORD tanımlı değil, panel şifresiz açık.');
  }

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/state', (req, res) => {
    res.json({
      wa: { status: wa.status, qr: wa.qr, pairingCode: wa.pairingCode, me: wa.me },
      ownerReady: !!store.getSetting('owner_pin'),
      live: { lastRun: live.lastRun, pending: store.recentMessages(80).filter((m) => !m.processed).length },
      emergencies: store.openEmergencies(),
      closedEmergencies: store.closedEmergencies(),
      statuses: store.listStatuses(),
      stock: store.listStock(),
      purchases: store.listPurchases(),
      todos: store.listTodos(),
      log: store.listLog(),
      groups: store.listGroups(),
      messages: store.recentMessages(80),
    });
  });

  // ---------- Hesap sahibi: hangi gruplara izin verildiğini SADECE o belirler ----------
  // İlk bağlantıdan hemen sonra hesap sahibi kendi PIN'ini belirler. İzin değişikliği bu PIN'i ister.
  let fails = 0, lockedUntil = 0;
  const hashPin = (pin, salt = crypto.randomBytes(16).toString('hex')) =>
    `${salt}:${crypto.scryptSync(String(pin), salt, 32).toString('hex')}`;
  function checkPin(req, res) {
    if (Date.now() < lockedUntil) { res.status(429).json({ error: 'Çok fazla hatalı deneme. 5 dakika bekleyin.' }); return false; }
    const saved = store.getSetting('owner_pin');
    if (!saved) { res.status(400).json({ error: 'Hesap sahibi PIN\'i henüz belirlenmedi.' }); return false; }
    const [salt, hash] = saved.split(':');
    const given = crypto.scryptSync(String(req.body?.pin ?? ''), salt, 32);
    if (crypto.timingSafeEqual(given, Buffer.from(hash, 'hex'))) { fails = 0; return true; }
    if (++fails >= 5) { lockedUntil = Date.now() + 5 * 60_000; fails = 0; }
    res.status(403).json({ error: 'PIN yanlış.' });
    return false;
  }
  app.post('/api/owner/setup', (req, res) => {
    if (wa.status !== 'bagli') return res.status(400).json({ error: 'Önce WhatsApp bağlanmalı.' });
    if (store.getSetting('owner_pin')) return res.status(400).json({ error: 'PIN zaten belirlenmiş.' });
    const pin = String(req.body?.pin ?? '');
    if (!/^\d{4,8}$/.test(pin)) return res.status(400).json({ error: 'PIN 4-8 haneli rakam olmalı.' });
    store.setSetting('owner_pin', hashPin(pin));
    res.json({ ok: true });
  });
  app.post('/api/owner/groups', async (req, res) => {
    if (!checkPin(req, res)) return;
    await refreshGroups().catch(() => {});
    res.json({ groups: store.listAllGroups() });
  });
  app.post('/api/owner/allow', (req, res) => {
    if (!checkPin(req, res)) return;
    store.setAllowed(String(req.body.jid), !!req.body.allowed);
    res.json({ groups: store.listAllGroups() });
  });

  // ---------- Yönetici işlemleri ----------
  const id = (req) => Number(req.params.id);
  app.post('/api/groups/refresh', async (req, res) => { await refreshGroups().catch(() => {}); res.json({ ok: true }); });
  app.post('/api/groups/:jid/select', (req, res) => { store.setSelected(req.params.jid, !!req.body.selected); res.json({ ok: true }); });
  app.post('/api/emergencies/:id/resolve', (req, res) => { store.resolveEmergency(id(req), 'Panelden kapatıldı'); res.json({ ok: true }); });
  app.post('/api/purchases/:id/status', (req, res) => { store.setPurchaseStatus(id(req), req.body.status === 'alindi' ? 'alindi' : 'alinacak'); res.json({ ok: true }); });
  app.delete('/api/purchases/:id', (req, res) => { store.deletePurchase(id(req)); res.json({ ok: true }); });
  app.delete('/api/stock/:id', (req, res) => { store.deleteStock(id(req)); res.json({ ok: true }); });
  // Yapılacaklar: elle ekle (bilgisayardan), yapıldı işaretle (bilgisayar veya Pi ekranı), sil
  app.post('/api/todos', (req, res) => {
    const text = String(req.body?.text || '').trim().slice(0, 200);
    if (!text) return res.status(400).json({ error: 'Boş olamaz' });
    store.addTodo(null, { text, person: 'Panel' });
    store.addLog(null, 'gorev', `📝 Yapılacak (panelden): ${text}`);
    res.json({ ok: true });
  });
  app.post('/api/todos/:id/done', (req, res) => { store.setTodoDone(id(req), !!req.body?.done, req.body?.done ? 'Panelden işaretlendi' : null); res.json({ ok: true }); });
  app.delete('/api/todos/:id', (req, res) => { store.deleteTodo(id(req)); res.json({ ok: true }); });
  app.delete('/api/statuses/:id', (req, res) => { store.deleteStatus(id(req)); res.json({ ok: true }); });
  app.post('/api/process-now', async (req, res) => { await processPending(); res.json({ ok: true }); });

  const port = Number(process.env.PORT || 8080);
  app.listen(port, '0.0.0.0', () => {
    const ips = Object.values(os.networkInterfaces()).flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
      .map((i) => `http://${i.address}:${port}`);
    console.log(`[Web] Panel: http://localhost:${port}  |  ağdan: ${ips.join(', ') || '-'}`);
  });
}
