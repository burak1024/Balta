// Balta Hive - Başlangıç eğitim seti üretici
// Atölyede geçebilecek Türkçe mesajları DOĞRU etiketleriyle üretir (egitim/baslangic.jsonl).
// Ekibin panelden öğrettiği gerçek örnekler, eğitim verisi indirilirken bunların üstüne eklenir.
// Kullanım:  node egitim/uret.mjs [adet=600]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calendarText, parseDeadline, dueString } from '../src/tarih.js';
import os from 'node:os';
process.env.BALTA_DATA_DIR ||= path.join(os.tmpdir(), 'balta-uret'); // üretici gerçek veritabanına dokunmaz
const { trainingRecord } = await import('../src/ai.js');

const N = Number(process.argv[2] || 600);
let seed = 20261211;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const cap = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
const K = (tur, konu, o = {}) => ({ tur, konu, durum: null, miktar: null, birim: null, no: null, son_tarih: null, onem: null, ...o });
// Küçük harf + bazen Türkçe karakterleri at + bazen harf hatası (WhatsApp gerçekçiliği)
const ascii = (s) => s.replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
const noisy = (s) => {
  let t = rnd() < 0.7 ? s.toLocaleLowerCase('tr-TR') : s;
  if (rnd() < 0.3) t = ascii(t);
  if (rnd() < 0.15) t = t.replace(/yor(?!\p{L})/gu, 'yo');
  if (rnd() < 0.1) t = t + pick([' abi', ' hocam', ' arkadaşlar', ' 🙏', '!!', ' ya']);
  return t;
};

const KISI = ['Ali', 'Zeynep', 'Mehmet', 'Can', 'Ece', 'Efe', 'Ayşe', 'Deniz', 'Kerem', 'Elif', 'Mert', 'Selin', 'Burak', 'Yusuf', 'Duru'];
// [ad, birim, mesajda geçen biçim (akuzatif/çekim için)]
const PARCA = [
  ['NEO motor', 'adet', 'neo motor'], ['Falcon motor', 'adet', 'falcon motor'], ['M3 vida', 'adet', 'm3 vida'], ['M4 vida', 'adet', 'm4 vida'],
  ['M5 somun', 'adet', 'm5 somun'], ['Kablo bağı', 'paket', 'kablo bağı'], ['İzole bant', 'rulo', 'izole bant'], ['Lehim teli', 'makara', 'lehim teli'],
  ['Filament', 'makara', 'filament'], ['LiPo pil', 'adet', 'lipo pil'], ['12V akü', 'adet', 'akü'], ['Rulman', 'adet', 'rulman'],
  ['Alüminyum profil', 'metre', 'alüminyum profil'], ['Polikarbon levha', 'levha', 'polikarbon'], ['Pop perçin', 'kutu', 'pop perçin'],
  ['Matkap ucu', 'adet', 'matkap ucu'], ['Makaron', 'paket', 'makaron'], ['Jumper kablo', 'paket', 'jumper kablo'], ['Sigorta', 'adet', 'sigorta'],
  ['Zımpara', 'adet', 'zımpara'], ['Kayış', 'adet', 'kayış'], ['Dişli', 'adet', 'dişli'], ['Encoder', 'adet', 'encoder'], ['Silikon', 'adet', 'silikon'],
];
const MAKINE = ['CNC', '3D yazıcı', 'Torna', 'Lazer kesim', 'Sütunlu matkap', 'Robot', 'Şasi', 'Elevatör', 'Intake', 'Sürüş sistemi', 'Kompresör', 'Lehim istasyonu', 'Pnömatik sistem', 'Shooter', 'Klima'];
const DURUM_IFADE = [
  ['Arızalı', (m) => pick([`${m} bozuldu`, `${m} yine çalışmıyor`, `${m} garip ses yapıyor kimse kullanmasın`, `${m} arıza verdi`, `${m} açılmıyor`])],
  ['Çalışıyor', (m) => pick([`${m} tamir edildi`, `${m} düzeldi çalışıyor`, `${m} sorunsuz çalışıyor artık`, `${m} sorununu hallettik çalışıyor`])],
  ['Hazır', (m) => pick([`${m} tamamen hazır`, `${m} testi geçti hazır`, `${m} hazır sayılır`])],
  ['Tamamlandı', (m) => pick([`${m} montajı bitti`, `${m} tamamlandı`])],
  ['Devam ediyor', (m) => pick([`${m} montajına devam ediyoruz`, `${m} üzerinde çalışıyoruz yarısı bitti`])],
  ['Bekliyor', (m) => pick([`${m} parça bekliyor`, `${m} beklemede kargo gelmedi`])],
];
// [mesaj içi ifade, kayıt konusu, yapıldı ifadesi]
const GOREV = [
  ['şasi kaynaklarını bitirmemiz lazım', 'Şasi kaynaklarını bitir', 'şasi kaynakları bitti'],
  ['elektronik panoyu toparlamak gerek', 'Elektronik panoyu topla', 'elektronik pano toparlandı'],
  ['otonom kodunu test etmemiz lazım', 'Otonom kodunu test et', 'otonomu test ettik çalışıyor'],
  ['sponsor sunumunu hazırlamak lazım', 'Sponsor sunumunu hazırla', 'sponsor sunumu hazır'],
  ['atölye temizlenmeli', 'Atölyeyi temizle', 'atölyeyi temizledik'],
  ['robotu tartmamız lazım', 'Robotu tart', 'robotu tarttık 52 kilo'],
  ['bumperları dikmek gerekiyor', 'Bumperları dik', 'bumperlar dikildi'],
  ['yedek pilleri şarj edin', 'Yedek pilleri şarj et', 'piller şarj oldu'],
  ['CAD çizimini güncellemek lazım', 'CAD çizimini güncelle', 'CAD güncellendi'],
  ['pit standını hazırlamamız gerek', 'Pit standını hazırla', 'pit standı hazır'],
  ['biri CNC ye baksın', "CNC'ye bakılacak", 'CNC ye baktım'],
  ['mühendislik defterini yazmamız lazım', 'Mühendislik defterini yaz', 'defter yazıldı'],
];
const ZAMAN = ['yarın', 'pazartesiye kadar', 'cumaya kadar', 'haftaya salı', 'perşembe günü', 'bu akşam', '3 gün içinde', 'hafta sonu', 'cumartesi', 'yarın sabah', 'çarşambaya kadar', '20 aralığa kadar', 'ay sonuna kadar', 'iki hafta içinde'];
// [yalın, belirtme hâli, kayıt konusu]
const ETKINLIK = [
  ['sponsor toplantısı', 'sponsor toplantısını', 'Sponsor toplantısı'], ['mentor ziyareti', 'mentor ziyaretini', 'Mentor ziyareti'],
  ['takım toplantısı', 'takım toplantısını', 'Takım toplantısı'], ['okul sunumu', 'okul sunumunu', 'Okul sunumu'],
  ['robot demo gösterimi', 'robot demo gösterimini', 'Robot demo gösterimi'], ['bölge yarışması kaydı', 'bölge yarışması kaydını', 'Bölge yarışması kaydı'],
];
const ACIL = [
  [(k) => `${k} matkapla elini yaraladı kan duruyor değil`, (k) => `${k} elini yaraladı, kanama`, 'kritik'],
  [() => 'atölyede yangın çıktı herkes dışarı', () => 'Atölyede yangın', 'kritik'],
  [() => 'lehim istasyonundan duman çıkıyor', () => 'Lehim istasyonundan duman', 'yuksek'],
  [() => 'tavandan su akıyor elektrik panosunun üstüne', () => 'Tavandan elektrik panosuna su akıyor', 'yuksek'],
  [(k) => `${k} bayıldı biri gelsin`, (k) => `${k} bayıldı`, 'kritik'],
  [() => 'lipo pil şişmiş yanık kokusu var kimse yaklaşmasın', () => 'Şişmiş LiPo pil, yanık kokusu', 'yuksek'],
  [(k) => `elektrik çarptı ${k} yerde`, (k) => `${k} elektrik çarpması geçirdi`, 'kritik'],
  [() => 'kompresörün hortumu patladı her yer hava kaçırıyor', () => 'Kompresör hortumu patladı', 'orta'],
  [() => 'depoyu su bastı', () => 'Depoyu su bastı', 'yuksek'],
];
const COZUM = ['tamam hallettik sorun kalmadı', 'söndürdük sorun yok', 'iyi şimdi merak etmeyin', 'kontrol altında herkes iyi', 'tamir edildi geçti'];
const SOHBET = ['günaydın ekip', 'kim pizza istiyo', 'akşam maç var mı', 'hahaha 😂', 'tamamdır', 'nerdesiniz', 'abi şarjım bitti arayamıyorum', 'kafam bitti bugün',
  'robot çok güzel olmuş ya', 'cnc ne zaman geliyor?', 'vidalar nerede?', 'ben 10 dakikaya ordayım', 'teşekkürler herkese', 'kimse var mı atölyede', 'harika iş çıkardınız',
  'bugün kaçta toplanıyoruz?', 'ok', 'eyvallah', 'fotoğrafları gruba atar mısın', 'servis kaçta kalkıyor', 'bitti mi toplantı?', 'iyi geceler'];

function listText(items) { return items.length ? items.join('\n') : '(yok)'; }
function ctxOf(now, c, sender, msg) {
  const hm = (d) => `${String(d.getUTCHours() + 3).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return [
    `TAKVİM:\n${calendarText(now)}`,
    `AÇIK ACİL DURUMLAR:\n${listText(c.acil || [])}`,
    `AÇIK YAPILACAKLAR:\n${listText(c.gorev || [])}`,
    `ALINACAKLAR:\n${listText(c.alinacak || [])}`,
    `STOK:\n${listText(c.stok || [])}`,
    `BU GRUBUN DURUMLARI:\n${listText(c.durum || [])}`,
    `ÖNCEKİ MESAJLAR:\n${listText(c.once || [])}`,
    `YENİ MESAJ (${sender}, ${hm(now)}): ${msg}`,
  ].join('\n\n');
}
// Arka plan gürültüsü: listelere ilgisiz kayıtlar
const bgStock = () => Array.from({ length: int(0, 5) }, () => { const p = pick(PARCA); return `${p[0]}: ${int(1, 40)} ${p[1]}`; });
const bgDurum = () => Array.from({ length: int(0, 3) }, () => `${pick(MAKINE)}: ${pick(['Çalışıyor', 'Arızalı', 'Hazır'])}`);

const SABLON = [
  // durum
  [5, (now) => { const m = pick(MAKINE); const [st, f] = pick(DURUM_IFADE); const msg = f(m.toLocaleLowerCase('tr-TR'));
    return { msg, anlam: `${m} şu an: ${st}.`, out: [K('durum', m, { durum: st })] }; }],
  // görev + zaman
  [6, (now) => { const [ifade, konu] = pick(GOREV); const z = pick(ZAMAN); const msg = `${z} ${ifade}`;
    const due = dueString(parseDeadline(msg, now)); return { msg, anlam: `${konu} işi${due ? ' ' + z : ''} yapılmalı.`, out: [K('gorev', konu, { son_tarih: due })] }; }],
  // görev, zamansız
  [2, () => { const [ifade, konu] = pick(GOREV); return { msg: ifade, anlam: `${konu} işi yapılmalı.`, out: [K('gorev', konu)] }; }],
  // etkinlik / randevu
  [4, (now) => { const [e, eAcc, konu] = pick(ETKINLIK); const z = pick(['yarın', 'cuma', 'pazartesi', 'perşembe', 'haftaya salı', 'cumartesi']); const h = pick([10, 11, 14, 15, 16, 17]);
    const msg = pick([`${e} ${z} saat ${h}:00 da`, `${eAcc} ${z} saat ${h}:00 a ayarladık`, `${z} ${e} var saat ${h}:00`]);
    const due = dueString(parseDeadline(msg, now)); return { msg, anlam: `${konu} ${z} saat ${h}:00 olarak planlandı.`, out: [K('gorev', konu, { son_tarih: due })] }; }],
  // görev yapıldı
  [4, (now) => { const gs = [...GOREV].sort(() => rnd() - 0.5).slice(0, int(1, 3)); const id0 = int(3, 40); const g = gs[0];
    return { c: { gorev: gs.map((x, i) => `${id0 + i}) ${x[1]}`) }, msg: g[2], anlam: `${g[1]} işi yapıldı.`, out: [K('gorev_yapildi', g[1], { no: id0 })] }; }],
  // ertelendi
  [3, (now) => { const [, eAcc, konu] = pick(ETKINLIK); const id = int(3, 40); const z = pick(['cumaya', 'pazartesiye', 'perşembeye', 'haftaya salıya']);
    const msg = `${eAcc} ${z} erteledik`; const due = dueString(parseDeadline(msg, now));
    return { c: { gorev: [`${id}) ${konu} (son tarih ${dueString(parseDeadline('yarın', now))})`] }, msg, anlam: `${konu} ${z} ertelendi.`, out: [K('gorev_tarih', konu, { no: id, son_tarih: due })] }; }],
  // acil
  [5, () => { const [f, t, o] = pick(ACIL); const k = pick(KISI); return { msg: f(k), anlam: `Acil durum: ${t(k)}.`, out: [K('acil', t(k), { onem: o })] }; }],
  // acil çözüldü
  [3, () => { const [, t] = pick(ACIL); const k = pick(KISI); const id = int(1, 20); return { c: { acil: [`${id}) ${t(k)}`] }, msg: pick(COZUM), anlam: `${t(k)} olayı çözüldü.`, out: [K('acil_cozuldu', t(k), { no: id })] }; }],
  // stok kaldı
  [4, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 60); return { msg: pick([`${n} ${b} ${m} kaldı`, `${m} sadece ${n} ${b} kalmış`, `elimizde ${n} ${b} ${m} var`]), anlam: `Stokta ${n} ${b} ${ad} kaldı.`, out: [K('stok_miktar', ad, { miktar: n, birim: b })] }; }],
  // stok bitti
  [4, () => { const [ad, , m] = pick(PARCA); return { msg: pick([`${m} bitti`, `${m} kalmamış`, `hiç ${m} yok`, `${m} tükendi`]), anlam: `${ad} bitti.`, out: [K('stok_bitti', ad)] }; }],
  // kullanıldı
  [3, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 20); return { msg: pick([`${n} ${b} ${m} kullandık`, `bugün ${n} ${b} ${m} harcadık`]), anlam: `${n} ${b} ${ad} kullanıldı.`, out: [K('stok_kullanildi', ad, { miktar: n, birim: b })] }; }],
  // geldi
  [3, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 50); return { msg: pick([`kargodan ${n} ${b} ${m} çıktı`, `${m} geldi ${n} ${b}`, `${n} ${b} ${m} teslim aldık`]), anlam: `${n} ${b} ${ad} geldi.`, out: [K('stok_geldi', ad, { miktar: n, birim: b })] }; }],
  // alınacak
  [5, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 30); const withN = rnd() < 0.6;
    return { msg: pick(withN ? [`${n} ${b} ${m} lazım`, `${n} ${b} ${m} sipariş edelim`, `${n} ${b} daha ${m} almamız gerek`] : [`${m} eksik`, `${m} sipariş edelim`, `biri ${m} alabilir mi`, `${m} şart`]),
      anlam: `${ad} alınmalı.`, out: [K('alinacak', ad, withN ? { miktar: n, birim: b } : {})] }; }],
  // alındı (listede)
  [4, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 30); const id = int(2, 40);
    return { c: { alinacak: [`${id}) ${ad} (${n} ${b})`] }, msg: pick([`${n} ${b} ${m} aldım`, `${m} aldık ${n} ${b}`, `siparişteki ${m} işini hallettim ${n} ${b} aldım`]), anlam: `${ad} satın alındı.`,
      out: [K('alindi', ad, { no: id, miktar: n, birim: b }), K('stok_geldi', ad, { miktar: n, birim: b })] }; }],
  // bitti + lazım (çoklu)
  [3, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 30); return { msg: `${m} bitti ${n} ${b} lazım`, anlam: `${ad} bitti, ${n} ${b} alınmalı.`, out: [K('stok_bitti', ad), K('alinacak', ad, { miktar: n, birim: b })] }; }],
  // önceki mesaja atıf
  [3, () => { const [ad, b, m] = pick(PARCA); const n = int(2, 20); const k = pick(KISI);
    return { c: { once: [`[14:5${int(0, 9)}] ${k}: dolapta ${n} ${b} ${m} buldum`] }, msg: pick(['onu da stoğa yazın', 'bunu stoğa ekleyin', 'stoğa işleyin onu']), anlam: `${k}'in bulduğu ${n} ${b} ${ad} stoğa eklenmeli.`, out: [K('stok_geldi', ad, { miktar: n, birim: b })] }; }],
  [2, () => { const [ad, , m] = pick(PARCA); const k = pick(KISI);
    return { c: { once: [`[14:4${int(0, 9)}] ${k}: ${m} de azalıyor galiba`] }, msg: pick(['onu listeye yaz', 'alınacaklara ekleyin bunu']), anlam: `${ad} alınacaklara eklenmeli.`, out: [K('alinacak', ad)] }; }],
  // sohbet / soru: kayıt yok
  [8, () => { const msg = pick(SOHBET); return { msg, anlam: 'Sohbet ya da soru; kaydedilecek bilgi yok.', out: [] }; }],
];
const TOTAL = SABLON.reduce((s, [w]) => s + w, 0);
const choose = () => { let r = rnd() * TOTAL; for (const [w, f] of SABLON) { if ((r -= w) < 0) return f; } return SABLON[0][1]; };

const lines = [];
for (let i = 0; i < N; i++) {
  const now = new Date(Date.UTC(2026, int(0, 11), int(1, 28), int(5, 17), int(0, 59))); // 08:00-20:59 İstanbul
  const ex = choose()(now);
  const c = { stok: bgStock(), durum: bgDurum(), ...(ex.c || {}) };
  const msg = noisy(ex.msg);
  lines.push(trainingRecord(ctxOf(now, c, pick(KISI), msg), { anlam: ex.anlam, kayitlar: ex.out }));
}
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'baslangic.jsonl');
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(`${lines.length} örnek yazıldı: ${out}`);
