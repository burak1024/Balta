// Balta Hive - Türkçe tarih ifadelerinden son tarih çıkarır ("cumaya kadar", "yarın 17:00", "15 aralık")
// Tarih hesabı kodda yapılır: küçük modeller gün hesabında sık yanılıyor.
import { fold } from './yazim.js';

const TZ = process.env.TZ || 'Europe/Istanbul';
const GUNLER = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];
const GUN_AD = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const AYLAR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const AY_AD = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const SAYI = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, onbes: 15, yirmi: 20, otuz: 30 };

const pad = (n) => String(n).padStart(2, '0');
// İstanbul saatine göre bugünün tarihi ve saati
export function nowParts(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute };
}
const toDate = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d));
const ymd = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
const addDays = (dt, n) => new Date(dt.getTime() + n * 86400000);

// Modele verilecek takvim: bugün + önümüzdeki 14 gün
export function calendarText(now = new Date()) {
  const p = nowParts(now), t = toDate(p);
  const days = [];
  for (let i = 1; i <= 14; i++) { const d = addDays(t, i); days.push(`${GUN_AD[d.getUTCDay()]} ${ymd(d)}`); }
  return `Bugün: ${p.d} ${AY_AD[p.m - 1]} ${p.y} ${GUN_AD[t.getUTCDay()]} (${ymd(t)}), saat ${pad(p.hh)}:${pad(p.mm)}.\nÖnümüzdeki günler: ${days.join(', ')}`;
}

// Metinden son tarih: { date: 'YYYY-MM-DD', time: 'HH:MM' | null } veya null
export function parseDeadline(text, now = new Date()) {
  const t = ' ' + fold(text).replace(/[’'`]/g, '') + ' ';
  const p = nowParts(now), today = toDate(p);
  let date = null, time = null;

  // Saat: "saat 17:00", "17.30a kadar", "saat 5e kadar"
  const hm = t.match(/(?<![\d.])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/) || t.match(/saat\s*([01]?\d|2[0-3])(?:[.:]([0-5]\d))?/);
  if (hm) {
    let h = +hm[1];
    if (!hm[0].includes(':') && h >= 1 && h <= 7 && !/sabah/.test(t)) h += 12; // "saat 5" -> 17:00 (atölye saati)
    time = `${pad(h)}:${pad(+(hm[2] || 0))}`;
  }
  const partTime = /aksam/.test(t) ? '18:00' : /ogle/.test(t) ? '12:00' : /sabah/.test(t) ? '09:00' : /gece/.test(t) ? '22:00' : null;

  // Açık tarih: "15.12", "15/12/2026", "15 aralik"
  let m = t.match(/(?<![\d:])([0-2]?\d|3[01])[./]([01]?\d)(?:[./](\d{2,4}))?(?![\d:])/);
  if (m && +m[2] >= 1 && +m[2] <= 12) date = explicit(+m[1], +m[2], m[3], p);
  if (!date) {
    m = t.match(new RegExp(`(?<!\\d)([0-2]?\\d|3[01])\\s*(${AYLAR.join('|')})`));
    if (m) date = explicit(+m[1], AYLAR.indexOf(m[2]) + 1, null, p);
  }
  // Göreli günler
  if (!date) {
    const next = /(haftaya|gelecek hafta|onumuzdeki hafta|sonraki hafta)/.test(t);
    const wd = t.match(/(?<![a-z])(pazartesi|sali|carsamba|persembe|cumartesi|cuma|pazar(?!tesi))(?:\s*gunu\w*|y?[ae](?:\s*kadar)?|ya kadar|dan|den|\s*aksam\w*|\s*sabah\w*)?(?![a-z])/);
    if (wd && !(wd[1] === 'pazar' && /pazara(?!\s*kadar)|pazardan/.test(wd[0]))) {
      const iso = (d) => (d === 0 ? 7 : d); // Pazartesi=1 ... Pazar=7
      let diff;
      if (next) diff = (8 - iso(today.getUTCDay())) + iso(GUNLER.indexOf(wd[1])) - 1; // gelecek haftanın o günü
      else diff = ((GUNLER.indexOf(wd[1]) - today.getUTCDay() + 7) % 7) || 7; // bugünün adı = gelecek hafta
      date = ymd(addDays(today, diff));
    } else if (/(yarindan sonra|obur gun|ertesi gun)/.test(t)) date = ymd(addDays(today, 2));
    else if (/(?<![a-z])yarin/.test(t)) date = ymd(addDays(today, 1));
    else if (/(?<![a-z])(bugun|bu gun|bu aksam|aksama kadar|ogle\w* kadar|gun sonu\w*|mesai bitim\w*)/.test(t)) date = ymd(today);
    else if (/hafta\s*sonu/.test(t)) { const d = today.getUTCDay(); date = ymd(addDays(today, d === 6 || d === 0 ? 0 : 6 - d)); }
    else if (/(ay\s*sonu|ayin sonu)/.test(t)) date = ymd(new Date(Date.UTC(p.y, p.m, 0)));
    else if (next) date = ymd(addDays(today, 7));
    else {
      const n = t.match(/(?<![a-z\d])(\d{1,2}|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|onbes|yirmi|otuz)\s*(gun|hafta)\w*\s*(icinde|icerisinde|sonra|kadar|zarfinda)?/);
      if (n && (n[3] || /(gune|haftaya) kadar/.test(n[0]))) {
        const k = /^\d/.test(n[1]) ? +n[1] : SAYI[n[1]];
        if (k > 0 && k <= 60) date = ymd(addDays(today, n[2] === 'hafta' ? k * 7 : k));
      }
    }
  }
  if (!date && time) date = ymd(time > `${pad(p.hh)}:${pad(p.mm)}` ? today : addDays(today, 1)); // sadece saat: bugün (geçtiyse yarın)
  if (!date) return null;
  return { date, time: time || partTime };
}

function explicit(d, mo, yRaw, p) {
  let y = yRaw ? (+yRaw < 100 ? 2000 + +yRaw : +yRaw) : p.y;
  if (!yRaw && (mo < p.m || (mo === p.m && d < p.d))) y += 1; // geçmişte kaldıysa gelecek yıl
  const dt = toDate({ y, m: mo, d });
  return dt.getUTCDate() === d ? ymd(dt) : null;
}

export const dueString = (r) => (r ? (r.time ? `${r.date}T${r.time}` : r.date) : null);
// Model ya da panelden gelen son tarih metnini doğrula: "2026-12-14" / "2026-12-14T17:00"
export function cleanDue(s, now = new Date()) {
  const m = String(s || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const dt = toDate({ y: +m[1], m: +m[2], d: +m[3] });
  if (dt.getUTCDate() !== +m[3] || +m[4] > 23) return null;
  const diff = (dt - toDate(nowParts(now))) / 86400000;
  if (diff < -1 || diff > 400) return null;
  return m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : `${m[1]}-${m[2]}-${m[3]}`;
}
// Günlük kaydı için okunur biçim: "14 Aralık Pazartesi 17:00"
export function dueLabel(due) {
  if (!due) return '';
  const [d, tm] = due.split('T'); const [y, mo, dd] = d.split('-').map(Number);
  return `${dd} ${AY_AD[mo - 1]} ${GUN_AD[toDate({ y, m: mo, d: dd }).getUTCDay()]}${tm ? ' ' + tm : ''}`;
}
