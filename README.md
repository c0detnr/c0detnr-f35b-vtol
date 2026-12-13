# c0detnr Flight Systems · V8.5

`./start.sh` ile [görev seçimini](http://127.0.0.1:8000/v85.html) aç. [Blackout](http://127.0.0.1:8000/v85.html?start=blackout) · [Lost Signal](http://127.0.0.1:8000/v85.html?start=signal) · [Jet Stream](http://127.0.0.1:8000/v85.html?start=stream) · [Kontroller ve puanlama](README-v85.md)

# c0detnr Flight Systems · V8.4

`./start.sh --version 84` ile [uçuş seçimi](http://127.0.0.1:8000/v84.html) açılır. [H4 platformuna yaklaşma](http://127.0.0.1:8000/v84.html?start=port) · [Güney adaları](http://127.0.0.1:8000/v84.html?start=isles) · [Kılavuz](README-v84.md)

# c0detnr Flight Systems · V8.3

`./start.sh --version 83` ile [V8.3](http://127.0.0.1:8000/v83.html) açılır. [Return to Ford](http://127.0.0.1:8000/v83.html?start=return) kısa acil durum uçuşudur. [Arızalar, bakım ve kontroller](README-v83.md)

# c0detnr Flight Systems · V8.2

`./start.sh --version 8` [V8.2](http://127.0.0.1:8000/v8.html) açar. [Kullanım ve kontroller](README-v8.md) · [Önceki sürüm](http://127.0.0.1:8000/v7.html)

# F35B VTOL · V3.5 ZM144

V3 için `./start.sh --version 3` çalıştır. Sunucu [V3](http://127.0.0.1:8000/v3.html) sayfasını açar. V4 için `./start.sh --version 4` kullan. Python 3 ve WebGL 2 destekli bir tarayıcı yeterli. Port doluysa `--port 8080` ekle. Durdurmak için Ctrl+C tuşlarına bas. V3’ü çevrimdışı açmak için v3.html dosyasını da çift tıklayabilirsin. Radyo klasörünün taranması için yerel sunucu gerekir.

VX-35 kurgusal bir oyun uçağıdır. ZM144 dış görünüşü ve M.E.T. kuyruk işaretleri sanatsal bir yorumdur. Uçuş fiziği ve gösterge değerleri oyuna özgüdür.

## V3.5 kokpit

| Kısayol | Ne gösterir? |
| --- | --- |
| Shift + 2 | Sol ön panelde güç, motor ve iniş kontrolleri. Manuel başlatmada sıradaki anahtar sarı yanar. |
| Shift + 3 | Harita, uçuş ve motor ekranları. Orta tıkla tek ekranı büyüt. |
| Shift + 4 | Sağ ön panelde ışıklar, ekranlar, navigasyon ve ses. |
| Shift + 8 | Hız, irtifa, dikey hız, motor devri, yakıt ve G yükü. İbreler elektrik kesilse de çalışır. |
| 9 | Sol yan panelde ekran kısayolları, GUIDE rehberi, TIME kronometresi ve harita ölçeği. HOME ilk üç ekranı geri getirir. |
| 0 | Sağ yan panelde radyo ve aydınlatma. MODE ile kapalı, beyaz, yeşil veya kırmızı seç. PANEL yazıların, FLOOD kabinin parlaklığını ayarlar. |

Kronometre oyun süresini ölçer. TIME ile başlatıp durdurabilir, RESET ile sıfırlayabilirsin. İkazı gördüğünde MASTER CAUT alanına tıklayabilirsin. İlgili ışık, sorun devam ettiği sürece yanar.

## Dış modeli düzenleme

Blender kaynağı `model/ZM144.blend`, dokuları içeren taşınabilir model `model/ZM144.glb`. Oyunu çalıştırmak için Blender veya MCP gerekmez. Düzenleme sonrasında proje dizininde `blender -b model/ZM144.blend --python model/export.py` çalıştır. Bu işlem GLB dosyasını ve oyunun kullandığı gömülü geometriyi (`v3-model.js`) yeniler. Parça adlarını, yerel dönme merkezlerini ve düz nesne yapısını koru. V3, kaplamaları `v3-airframe.js` içinde oluşturur.

## USS Gerald R. Ford (V7)

V7’de başlangıç gemisi CVN-78’dir. Oyundayken **R** ile güverteye dön. Doğrudan güvertede başlamak için [bu bağlantıyı](http://127.0.0.1:8000/v7.html?start=deck) aç. Kalkış hattı düz ileridedir. Açılı piste inerken rotayı yaklaşık 352° tut. Diğer dört gemi eski modeli kullanır.

Gemiyi `model/ford.py` üretir. Blender gerekir, oyunu oynamak için gerekmez.

- `blender -b --python model/ford.py` gemiyi betikten yeniden kurar ve `model/Ford.blend` dosyasının üzerine yazar.
- `blender -b model/Ford.blend --python model/ford.py` elle düzenlediğin Blender dosyasını oyuna aktarır.

İki komut da `model/Ford.glb` ile `v7.html` içindeki gömülü modeli yeniler. Güverte boyaları, çarpışma sınırları ve ışıklar `v7.html` içindeki `v7-ford.js` bölümündedir. Park uçaklarının yeri `fordParked` listesindedir. Değişiklikten sonra `node tests-v7.cjs` çalıştır.

Uçağın sistemleri, usulleri, sınırları ve performansı [VX-35 Uçuş El Kitabı](http://127.0.0.1:8000/manual/index.html) sayfasındadır. `manual/index.html` dosyasını çift tıklayarak da açabilirsin.

## Kokpitte müzik ve video

1. MP4 kliplerini doğrudan `radio/` klasörüne kopyala. Dosya adı ekranda parça adı olarak görünür.
2. K ile otomatik başlatmayı çalıştır ve ekranlar açılana kadar bekle. Shift + 3 ile ekranlara yaklaş. Fareyle uçuyorsan Tab tuşunu basılı tut veya M ile tıklama moduna dön.
3. Üç ekrandan birinin sağ üstündeki RD sekmesini aç. PLAY ile başlat. LIST ile parça seç. RD görünürken liste 12 saniyede bir yenilenir. Hemen yenilemek için LIST → SCAN kullan.
4. Üst çubuk videoda ileri veya geri sarar. Alt çubuk radyo sesini ayarlar. LOOP tek parçayı tekrarlar. MUTE yalnızca radyoyu susturur. Dış görünümde ses kısılır. Ekranlar tek oynatıcıyı paylaşır.
5. Klip görüntüsüne tıklayarak kamerayı o ekrana yaklaştır. Tekrar tıklayarak geri dön. Esc veya yardım ekranı klibi de duraklatır. Oyuna dönünce yalnızca önceden çalan klip devam eder.

NO MEDIA görünüyorsa klasörü kontrol et. UNSUPPORTED MEDIA görünüyorsa başka bir klip seç. MP4 içindeki görüntü ve ses kodeklerinin tarayıcı tarafından desteklenmesi gerekir. Dosyayı çift tıklayarak açtığında tarayıcı klasörü tarayamaz. Radyo için başlatma betiğini kullan.

## Kamera ve kontroller

- 1 kokpit, 2 takip, 3 kanat, 4 sinematik, 5 dış yörünge, 6 iniş takımları, 7 motor, 8 fan. C ile iç ve dış görünüm arasında geç. Sağ tuşla sürükle, çift sağ tıkla ortala. Z basılıyken geçici yakınlaştır. Tekerlek yakınlaştırmayı değiştirir.
- Shift + 2, 3, 4 ve 8 sırasıyla sol konsol, ekranlar, sağ konsol ve alt paneli gösterir. 9 sol yan paneli, 0 sağ yan paneli açar.
- M kalıcı fare modunu değiştirir. Tab basılıyken geçici olarak kokpiti kullan. Orta tuşla ekrana, konsola veya göstergeye odaklan. Tekrar basınca ya da Tab bırakılınca önceki görünüme dönersin. Kumandayı geri almak için fareyi uçuş halkasının ortasına getir. Döner düğmeleri sürükle veya tekerleği kullan.
- Esc menüsünde grafik kalitesi, görüş açısı, fare hassasiyeti, ters eksen, ekran ve HUD parlaklığı, otomatik parlaklık ve %100–180 HUD boyutu bulunur. HUD, uçuşa göre FLIGHT, VTOL ve LANDING arasında geçer.
- T ile 25 MM, COMET, CAPSULE ve kapalı durumları arasında geç. Y görsel önizlemeyi oynatır. İlk efekt Y basılıyken tekrarlanır. Deneme sayaçları R ile oyun başa alındığında yenilenir. Bu efektler çarpışma, hedefleme veya hasar üretmez.
- Her ekranın sağ altındaki WX ile DAY, SUNSET, PINK veya NIGHT seç. AUTO, manuel seçimden önceki saatten devam eder. Varsayılan gün 90 saniye sürer. RAIN bütün modlarda çalışır.
- F arayüzü gizler. Q grafik kalitesini değiştirir. F2 performans verilerini gösterir. Esc duraklatır. R gemiye döner. F1 yardım ekranını açar.
- Ses, hava, kamera ve tam gaz alevi ayarlarını `config.js` üzerinden değiştirip sayfayı yenile. Motor ve radyo seviyeleri ayrıdır. Ana ses düğmesi ikisini de etkiler.

## İlk uçuş

1. Hızlı başlatmak için K tuşuna bas. Manuel başlatmak için Shift + 2 ile sol panele bak. GUIDE açıkken sarı ışığı takip et. Sıra CANOPY, BAT, BUS, AVION, FUEL, APU ve START şeklinde ilerler.
2. Dikey kalkış için V ile dönüşü başlat. Motorun hazır olmasını ve göstergenin 90° olmasını bekle. P ile freni bırak. W ile gücü yükselt. Gaz tepkisi gecikmelidir. H ileri ve yan hareketi sönümleyerek askıda kalmanı sağlar. W veya S ile tekrar dikey kumandaya dön. Az miktarda S ile alçal.
3. Pist kalkışı için dikey modu kapalı tut. P ile freni bırak, W ile tam gaz ver. ASSIST açıkken burun otomatik kalkar. M ile uçuşa geç. A ve D yön verir. G iniş takımını, X hava frenini, L irtifa tutmayı değiştirir.
4. N ile hedef gemiyi değiştir. NAV ekranında RANGE menzili, NEAR en yakın gemiyi seçer. İnerken tekerleri indir ve güverteye yumuşak temas et. Oyun başarılı temasta gazı kesip otomatik fren uygular.

## Uçuş modeli ve testler

Fizik saniyede 120 sabit adımda çalışır. Gövde yönelimi kuaterniyonla, hareket üç eksenli hız ve kuvvetlerle hesaplanır. Rüzgâr, hava yoğunluğu, hücum açısı, yönlendirilmiş itki, kaldırma, sürükleme, yer etkisi ve tekerlek frenlemesi hesaba katılır. ASSIST kapalıyken ileri uçuşta kumanda açısal hız ister. Katsayılar oyun için seçilmiştir. İniş teması ve süspansiyon sadeleştirilmiştir.

V3 için `node tests-v3.cjs` ve `python3 -B test_server.py` çalıştır. İlk komut gerçek Three.js geometrisiyle tıklamaları ve fiziği, simüle edilmiş oynatıcıyla RD kontrollerini doğrular. İkincisi HTTP isteklerini bellekte sınar. Eski sürümün testleri `node tests.cjs` komutuyla çalışır. Tarayıcı içi test için [V3 sistem testini](http://127.0.0.1:8000/v3.html#test) aç. Ses kalitesi ve performans için gerçek donanımda kontrol gerekir. Three.js'in MIT lisansı vendor klasöründedir.
