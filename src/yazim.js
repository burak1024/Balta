// Balta - yazım hatası toleransı
// WhatsApp'ta yazılanlar hızlı ve hatalı olur: "stoga eklensn", "5 tanew vida alindi", "yangin vaaar".
// Mesajı yapay zekâya vermeden önce anahtar kelimelerdeki hataları düzeltir.
// (Ürün adları burada düzeltilmez; onları ai.js mevcut kayıtlarla benzerliğe bakarak eşleştirir.)

// Türkçe karakterleri sadeleştir: "stoğa" ~ "stoga", "çözüldü" ~ "cozuldu"
export const fold = (s) => (s || '').toLocaleLowerCase('tr-TR')
  .replace(/[çc]/g, 'c').replace(/[ğg]/g, 'g').replace(/[ıi]/g, 'i').replace(/[öo]/g, 'o')
  .replace(/[şs]/g, 's').replace(/[üu]/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');

// İki kelime arasındaki harf farkı (silme, ekleme, değiştirme, yan yana iki harfin yer değiştirmesi)
export function lev(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// Balta'nın anladığı anahtar kelimeler (doğru yazımları)
const WORDS = `
alındı aldım aldık aldı aldılar alınacak alınsın alınmalı alalım almamız lazım gerek gerekiyor gerekli sipariş siparişi eksik ihtiyaç getirdim getirdik getirin getirsin
bitti bitmiş bitecek kalmadı kaldı tükendi geldi gelen kullandık kullanıldı kullandım harcandı harcadık
stok stoğa stoktan stoğu depoya depoda envanter ekle ekleyin eklensin eklendi kaydet kaydedin kaydedilsin listeye listeden yaz yazın yazılsın işle işleyin
çözüldü halloldu hallettik tamir edildi düzeldi giderildi söndürüldü toparlandı
acil acele imdat yangın kaza yaralı yaralandı yaralanan ambulans itfaiye bastı basıyor patladı patlama kaçak kaçağı kaçıyor düştü düşdü duman kokusu
bayıldı baygın tehlike tehlikeli girmeyin girmesin yaklaşmayın sıkıştı kanıyor
çalışmıyor çalışıyor arızalı arıza arızalandı bozuldu bozuk tamamlandı tamamladık bitirdik söküldü döküldü başladı başlandı bekliyor durdu hazır
yapılacak yapılacaklar yapılacaklara yapılsın yapılmalı yapıldı yaptık yapın unutmayın unutma hatırlat hatırlatma bakılsın baksın halledilsin halledin temizlensin kurulsun sökülsün
tane adet torba koli paket kutu metre litre kilo gram rulo palet çuval bidon şişe teneke kova kamyon
bir iki üç dört beş altı yedi sekiz dokuz yirmi otuz kırk elli altmış yetmiş seksen doksan yüz bin
`.trim().split(/\s+/);
// Hiç değiştirilmeyecek günlük kelimeler (bunlara benzeyen anahtar kelime olsa da dokunma)
const KEEP = `
yarın bugün dün akşam sabah öğle gece şimdi hemen sonra önce lütfen kanka abi abla hocam usta tamam evet hayır var yok daha gibi için ama
çok biraz olsun oldu olur olmaz burada orada şurada yine artık kadar hepsi herkes kimse bunu şunu onu bunlar şunlar onlar bizim sizin
neyse sadece belki galiba hadi haydi gelin gidin gitti gittim geldim geliyor gidiyor yazın kışın
`.trim().split(/\s+/);
const DICT = WORDS.map((w) => ({ w, f: fold(w) }));
const EXACT = new Set([...WORDS, ...KEEP].map((w) => w.toLocaleLowerCase('tr-TR')));
const FOLDED = new Map([...KEEP.map((w) => [fold(w), w]), ...DICT.map((d) => [d.f, d.w])]);

// Tek kelimeyi düzelt: önce Türkçe karakter farkı, sonra 1-2 harflik yazım hatası
function fixWord(word) {
  const low = word.toLocaleLowerCase('tr-TR');
  if (low.length < 3 || EXACT.has(low)) return word;
  const squeezed = low.replace(/(\p{L})\1{2,}/gu, '$1');        // "acillll" -> "acil", "vaaar" -> "var"
  if (EXACT.has(squeezed)) return squeezed;
  const f = fold(squeezed);
  if (FOLDED.has(f)) return FOLDED.get(f);                      // "stoga" -> "stoğa", "yangin" -> "yangın"
  if (f.length < 4) return squeezed === low ? word : squeezed;
  const max = f.length >= 8 ? 2 : 1;
  let best = null, bestD = max + 1;
  for (const d of DICT) {
    if (d.f[0] !== f[0] || Math.abs(d.f.length - f.length) > max) continue;
    const dist = lev(f, d.f, max);
    if (dist < bestD) { best = d.w; bestD = dist; }
  }
  return best ?? (squeezed === low ? word : squeezed);
}

// Mesajın tamamını düzelt ("5 tanew vida alindi stoga eklensn" -> "5 tane vida alındı stoğa eklensin")
export function fixTypos(text) {
  return String(text || '').replace(/\p{L}+/gu, (w) => fixWord(w));
}
