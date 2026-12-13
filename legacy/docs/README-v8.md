# c0detnr Flight Systems · V8.2

WebGL 2 destekli masaüstü tarayıcısında v8.html dosyasını aç. Radyo için MP4 dosyalarını radio/ klasörüne ekleyip proje dizininde `./start.sh --version 8` çalıştır. Windows'ta `python server.py --version 8 --open` kullan. Python 3 yeterli. Başka bir sunucu 8000 portunu kullanıyorsa komuta `--port 8058` ekleyebilirsin.

## İlk deneme

Free flight menüsünden **Rooftop** seçip Enter'a bas. Uçak H işaretli bir çatının üzerinde askıda başlar. **2** ile dış kameraya geç. Ok tuşlarıyla yatay hareket et. Tuşları bıraktığında uçak yavaşlayıp durur. Shift ile küçük düzeltmeler yap. S ile alçal, W ile yüksel. A ve D burnu çevirir. Yatay hareket uçağın baktığı yöne göredir. Fareyle uçuşta hareketi kesmek için imleci merkeze getir.

**Carrier** seçeneği uçak gemisinde motor kapalı başlar. K ile hızlı başlat. Manuel başlangıçta O ile kanopiyi kapat. 9 ile sol konsola bak ve BAT, BUS, AVION, FUEL, APU, START kontrollerini kullan. Kontrol listesi CHECK sayfasındadır. P park frenini açar. W ve S normal uçuşta gazı kontrol eder.

## Kumandalar

| Tuş | İşlev |
| --- | --- |
| 1 / 2 / 3 / 4 | Kokpit, takip, kanat, sinematik kamera |
| Shift + 2 / 3 / 4 / 8 | Sol ön panel, ekranlar, sağ ön panel, bacaklar ve yedek göstergeler |
| 9 / 0 | Motor ve elektrik, radyo ve aydınlatma |
| M / Tab | Uçuş ve tıklama arasında geç, geçici olarak etkileşime gir |
| Sağ sürükle / orta tık | Etrafa bak, panele odaklan veya geri dön |
| V | 90° ve 0° arasında hızlı geçiş |
| Page Up / Page Down | VTOL açısını 5° artır veya azalt |
| H | Havadayken 90° konumunda otomatik pozisyon tutmayı aç veya kapat |
| G / [ / ] | İniş takımı, flap azalt, flap artır |
| F / F1 / F2 / F3 | Arayüzü gizle, yardım, performans, harita |
| ESC | Uçuş, arayüz, ortam ve kontrol menüleri |
| R | Gemiye dönerek uçuşu sıfırla |

Mavi VECTOR kolunu sürükleyerek 1° hassasiyetle açı seç. Tekerlek ve VTOL ekranındaki − / + düğmeleri 5° adımlıdır. Seçilen açı ile mekanizmanın gerçek açısı geçiş sırasında farklıdır. 90° konumundan çıkınca pozisyon tutma kapanır. Fiziksel gaz kolunu sürüklemek de manuel güce geçirir. Beyaz FLAPS koluna tıklayabilir, kolu sürükleyebilir veya tekerleği kullanabilirsin.

ESC → Interface menüsünde Adaptive, Full, Minimal ve Cinematic seçenekleri ile pilot görünürlüğü bulunur. Environment bölümünde saat, yağmur, rüzgâr, yakıt ve uçuş yardımlarını ayarlayabilirsin. RD ekranı radyoyu korur. MP4 dosyaları güncelleme paketine dahil edilmedi.

## Doğrulama ve kapsam

`node tests-v8.cjs` ile fizik, Three.js geometrisi, kontrol erişimi ve arayüz durumlarını doğrula. Tarayıcı içindeki kısa test için v8.html#test aç. Başlangıç menüsünü atlamak için ?start=deck, ?start=roof, ?start=road, ?start=river, ?start=bay, ?start=high veya ?start=snow eklenebilir.

Bu sürüm serbest uçuş, kokpit, pilot, VTOL ve arayüz güncellemesidir. V8.3 için seçilen arızalar hasara, yanlış kullanıma ve aşırı zorlamaya bağlı olacak. Görevler ve kapsamlı arızalar sonraki sürümlere aittir. Uçuş modeli ve ara açı modları oyun için tasarlandı.
