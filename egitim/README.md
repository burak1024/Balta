# Balta Hive'ı eğitmek

Balta Hive iki yoldan öğrenir:

## 1. Her gün: panelden öğretme (GPU gerekmez, hemen etkili)

Bilgisayardaki panelde **Mesajlar** sekmesini açın. Her mesajın altında Balta'nın ne anladığı yazar (🧠 satırı).

- **👍 Doğru:** Balta doğru anladıysa basın. Bu mesaj iyi örnek olarak saklanır.
- **✎ Düzelt:** Yanlış anladıysa basın, doğru kayıtları seçin (tür, konu, miktar, son tarih...) ve **Öğret** deyin.

Balta yeni bir mesajı işlerken öğretilen örnekler arasından en benzer 4 tanesine bakar ve onları örnek alır. Yani bir hatayı bir kez düzeltmeniz, benzer mesajlarda aynı hatayı yapmaması için genelde yeterli olur. Bu işlemi sadece **Admin** ve **Workshop Admin** yapabilir.

Öğretilen her örnek aynı zamanda gerçek eğitim verisine de girer.

## 2. Ara sıra: modeli gerçekten eğitmek (LoRA ince ayarı)

Bu adım modelin kendisini Balta Hive işine göre değiştirir. Model daha isabetli ve daha hızlı olur, çünkü uzun örnek listesine ihtiyacı azalır.

**Ne zaman?** Panelden ~300 örnek öğretildiğinde iyi bir zamandır. Başlangıç seti (`baslangic.jsonl`, 600 örnek) zaten hazır; ilk eğitimi hemen de yapabilirsiniz, ama ekibin gerçek mesajlarıyla yapılan eğitim çok daha iyi sonuç verir.

**Ne gerekir?** NVIDIA ekran kartı. İki seçenek:

### A) Ücretsiz Google Colab (önerilen, kurulum yok)
1. Panelde **Mesajlar → eğitim verisini indir** ile `balta-hive-egitim.jsonl` dosyasını indirin.
2. https://colab.research.google.com adresinde yeni bir defter açın. **Çalışma zamanı → Çalışma zamanı türünü değiştir → T4 GPU** seçin.
3. Soldaki dosyalar bölmesine `balta-hive-egitim.jsonl` ve bu klasördeki `egit.py` dosyasını sürükleyin.
4. Bir hücreye şunu yazıp çalıştırın (~20-40 dakika):
   ```
   !pip install unsloth
   !python egit.py balta-hive-egitim.jsonl
   ```
5. Bitince oluşan `balta-hive-gguf` klasörünü indirin (sağ tık → İndir; büyükse önce `!zip -r model.zip balta-hive-gguf`).

Varsayılan olarak Balta Hive'ın kullandığı `qwen2.5:7b` ile aynı model eğitilir; eğitilen model 6 GB kartta aynı hızda çalışır.

### B) RTX 3050 / 3060 olan bir bilgisayar
Linux'ta ya da Windows'ta WSL2 (Ubuntu) içinde:
```
pip install unsloth
BASE=unsloth/Qwen2.5-3B-Instruct-bnb-4bit python egit.py balta-hive-egitim.jsonl
```
6 GB kart 7B modeli eğitmeye yetmez, bu yüzden 3B eğitilir (~1 saat). Daha iyi sonuç için Colab'ı (7B) tercih edin.

### Eğitilen modeli kullanmak
`balta-hive-gguf` klasörünü Balta Hive'ın çalıştığı bilgisayara kopyalayın ve:
```
cd balta-hive-gguf
ollama create balta-hive -f Modelfile
```
Sonra `C:\Balta\.env` dosyasında `OLLAMA_MODEL=balta-hive` yazın ve `windows\yeniden-baslat.bat` çalıştırın.

Beğenmezseniz `OLLAMA_MODEL=qwen2.5:7b` yazıp yeniden başlatmanız yeterli; hiçbir kayıt kaybolmaz.

## Başlangıç setini yeniden üretmek
```
node egitim/uret.mjs 600
```
Bu, atölyede geçebilecek Türkçe mesajları (acil durumlar, arızalar, görevler, tarihler, stok, alımlar, sohbet) doğru etiketleriyle üretir.

## Gizlilik
Eğitim verisi izinli grupların mesajlarını içerir. Dosyayı sadece eğitim için kullanın, paylaşmayın; Colab'da işiniz bitince oturumu silin.
