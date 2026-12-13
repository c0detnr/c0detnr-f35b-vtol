# c0detnr Flight Systems · V8.9

WebGL 2 destekli masaüstü tarayıcısında index.html dosyasını aç. Radyo için MP4 dosyalarını radio/ klasörüne ekleyip proje dizininde `./start.sh` çalıştır. Yerel radyo sunucusu için Linux ve Python 3 kullan. Windows'ta sunucu olmadan HTML dosyasını doğrudan açabilirsin. Başka bir sunucu 8000 portunu kullanıyorsa komuta `--port 8058` ekleyebilirsin.

## Deniz ve yeni uçuşlar

Denizi yakından görmek için **Flight → Red Strait** seç. Su deseni dünya koordinatlarına sabitlenir. Dalga ayrıntısı mesafeye ve uçuş hızına göre azalır. Düşük irtifada güneş yansıması, köpük ve VTOL etkisi belirginleşir. Dalga hareketi görseldir. Çarpışma yüzeyi deniz seviyesinde kalır. Kamera hareketini tamamen kapatmak için **Esc → Interface → Motion** ayarını kullan.

| Flight seçimi | Başlangıç |
| --- | --- |
| Red Strait | Kayalık boğazda trafiği olan asma köprünün önünde alçak geçiş |
| Ember Island | Volkan, krater gölü ve duman sütununun güneyinde |
| Körfez Airport | Pist, hangarlar ve terminal boyunca uçuş |
| F-16 Flight | Türk F-16 eşliğinde adalar üzerinde serbest uçuş |
| Carrier | Uçak gemisinde motor kapalı başlangıç |

### Air Bridge · Havada ikmal

**Missions → Air Bridge → Enter** ile başla. Motor çalışırken serbest uçuşta **F10** aynı görevin seçim ekranını açar. Esc ile uçuşuna dönersin. Enter yeni görevi havada, %25 yakıtla başlatır. Bu seçim önceki serbest uçuşun yerini alır.

Oyuncu M.E.T.'i kontrol eder. Türk F-16 sol kanatta bilgisayar kontrolünde eşlik eder. C-130 tipi tanker ve F-16 oyun için çizilmiş modellerdir. Görevde otomatik yön ve hız desteği vardır. Normal uçuş kontrolleri yerine aşağıdaki oyun kontrolleri geçerlidir.

1. **W** ile GAP değerini azalt, **S** ile artır. **Ok tuşları** ile sol üstteki noktayı ortala. **Shift** hassas hareket sağlar.
2. **Space** ikmal probunu açar veya kapatır. **F8** yakın kamera ile takip kamerası arasında geçiş yapar.
3. GAP sıfıra yaklaşınca W'yi bırak. Noktayı halkanın içinde tut. **TRANSFERRING** sırasında yakıt artar. Bağlantı kesilirse aldığın yakıt korunur, tekrar hizalanarak devam edebilirsin.
4. Depo dolduğunda **S** ile geriye çık. Sonuç ekranında **Free Flight / 100%** seçerek dolu depoyla serbest uçuşa devam edebilirsin.

Görev sesleri, tarayıcıda yerel İngilizce ses bulunduğunda ve VOICE açıkken çalar. Arayüzdeki göstergeler ses kapalıyken de çalışır.

## Hover hızları

Hover modunda **ok tuşları** ile dört yönde ilerle. **W** ile yüksel, **S** ile alçal. Normal hızdan hassas harekete geçmek için hareket tuşunu bırakmadan sağ veya sol **Shift** tuşuna basılı tut.

| Hareket | Normal | Shift |
| --- | ---: | ---: |
| İleri, geri ve yanlara | 12 m/s | 1,05 m/s |
| Skyhook’ta yükle yatay uçuş | 10 m/s | 1,05 m/s |
| Yükselme ve alçalma | 5 m/s | 0,45 m/s |

Çapraz ilerlerken de yatay hız sınırı aynı kalır. Tuşu bıraktığında uçak frenleyip konumunu tutar. İnmek için son 10 metrede Shift tuşuna geç. A ve D ile burnu çevirebilirsin.

## EOTS · Pulse Arcade

Ana menüde **F9** tuşuna bas veya **EOTS • PULSE ARCADE** düğmesine tıkla. Uçuş sırasında ekran ve aviyonikler açıkken F9 ile doğrudan açabilirsin. Kokpitte F4 ile EOTS sayfasına geçip **F9 PULSE** düğmesine de dokunabilirsin.

- Renkli bir küreye tıklayarak kilitlen. **Tab** kalan hedefler arasında geçiş yapar. İlk seçimle birlikte 45 saniyelik süre başlar.
- **LOCKED** görünürken **Space**, sağ tık veya **FIRE** düğmesiyle ışık atışı yap. Dört dalgada toplam 12 küre var.
- İlk isabet 100 puan verir. 2,5 saniye içinde yeniden isabet ettirirsen seri başına 25 ek puan alırsın. En yüksek değer isabet başına 200 puandır. Rekor tarayıcıda tutulur.
- Tur bitince **Space** ile tekrar oyna. **Esc** veya **F9** ile geri dön.

Pulse oynarken uçuş ve görev saati durur. Kilit ve ışık efektleri yalnızca bu mini oyunun şekilleri üzerinde çalışır. Uçuş dünyasındaki nesneler ve uçak ekipmanı etkilenmez.

## Görev seçimi

**Missions** ekranında bölüm seçip Enter'a bas. Beş görev de havada başlar. Sağdaki çizim rotayı kuşbakışı gösterir. **Flight** sekmesi eski serbest uçuş seçeneklerini açar.

| Görev | Rota | Otomatik uçuş testi |
| --- | --- | --- |
| Air Bridge | Buluşma, bağlantı, ikmal ve ayrılma | 54 sn |
| Skyhook | 3 yük, 3 hareketli mavna, H4, 4 km | 7 dk 40 sn |
| Blackout | 24 kapı, 4 sektör, 358 km | 22 dk 13 sn |
| Lost Signal | 4 sal, 3 şamandıra, H4, 7,9 km | 12 dk 43 sn |
| Jet Stream | 28 kapı, 373 km | 23 dk 17 sn |

Bunlar simülasyon saatine göre ölçülmüş deneme süreleridir. Hızın ve manevraların süreyi değiştirir. Görevler arasında zorunlu sıra yoktur.

- **F7** uçuşu durdurur, rota ve görev durumunu gösterir. Tekrar basınca uçuş sürer. Ayarlara ESC ile ulaşabilirsin.
- **Last Checkpoint** son tamamlanan aşamaya döner. İrtifa, hız, yakıt, hasar ve kalkanlar o andaki değerlerine döner. Her dönüş sonunda toplamdan 100 puan düşülür.
- **Restart Mission** görevi baştan başlatır. **R** görevi sonlandırıp serbest uçuşta gemiye döner.
- Her görev ilk aşama tamamlandığında ayrı bir kayıt oluşturur. Sonraki aşamalarda kayıt güncellenir. Aynı tarayıcı ve adreste **Missions → SAVED işaretli görev → CONTINUE** ile devam et. Bu işlem ek puan kesmez. **Enter** yeni uçuş başlatır ve ilk aşamayı tamamladığında önceki kaydın üzerine yazar. Görev bitince o görevin kaydı silinir.
- İlk bitirişten sonra **VS FASTEST** her aşamada en hızlı tamamladığın uçuşa göre zaman farkını saniye cinsinden gösterir. Eksi süre önde olduğunu gösterir. En hızlı süre ve en yüksek puan ayrı tutulur.
- Tarayıcı depolamayı engellerse yalnızca açık oturumdaki kontrol noktaları kullanılabilir. Kayıtlar için aynı portta ./start.sh kullanman önerilir.
- Uçuşta sol üstteki kutu etkin hedefi, zamanı ve aşamayı gösterir. Dış kameradaki pusula, küçük harita ve kokpitteki NAV aynı hedefi izler. **2** ile takip kamerasına, **1** ile kokpite geç.

### Skyhook

**Missions → Skyhook → Enter** ile başla. Uçak havada asılı durur. Üç tıbbi yardım sandığını sırayla alıp hareket eden mavnalara bırak. Son teslimattan sonra H4’e in.

1. **Oklarla** sarı işareti sol üst göstergenin merkezine getir. **W / S** ile ALT satırındaki ikinci sayıya yaklaş. İnce ayar için **Shift** tuşunu basılı tut. **F8** aşağı bakan kamerayı açar. Tekrar basınca takip kamerasına dönersin. Bu kamera Lost Signal görevinde de çalışır.
2. **PICKUP** platformuna 14 metre yaklaş. İrtifa farkı en fazla 5 metre olmalı. Yavaşla ve **HOLD SPACE** göründüğünde 5 saniye boyunca boşluk tuşunu basılı tut.
3. Yük bağlanınca hızın düşer. Ani yön değişimlerinde sandık sallanır. Taşıma sırasında 26 metrenin üzerinde kal. 16 metrenin altına inersen yükü kaybedersin. Güverteye yükle fazla yaklaşmak da görevi bitirir.
4. **BARGE** işaretini takip et. Mavnaya yatayda 11 metre yaklaş. İrtifa farkını 5 metrenin altında tut. **Space** sallanmayı azaltır. Salınım 1,8 metrenin altına düştüğünde ve hızın yeterince düşük olduğunda teslimat başlar. Tuşu 6 saniye basılı tut. Alanın dışına çıkarsan ilerleme azalır.
5. Son yükü bıraktıktan sonra H4’ün merkezine gel. İniş takımını açık tut ve son metrelerde **Shift + S** ile yavaşça in.

Her yükleme 300, teslimat 650 puan kazandırır. İşlem bittiği anda yatay fark en fazla 5 metre ve irtifa farkı en fazla 2,5 metre ise 150 ek puan alırsın. İniş 500 puan, yumuşak iniş bonusu en fazla 500 puandır.

### Uçuş kaydı

Beş görevde de **F7** ile uçuşu durdurabilir, sonuç ekranında da aynı kaydı inceleyebilirsin. Gri çizgi planlanan rotayı, yeşil çizgi uçtuğun yolu gösterir. Sağ üstteki mesafe planlanan rotaya aittir.

- **PLAY ROUTE** harita üzerinde uçuşu 30 kat hızla oynatır. **PAUSE REPLAY** kaydı durdurur. Simülasyon bu sırada ilerlemez.
- İrtifa grafiğine tıklayarak istediğin ana git. Dikey çizgiler tamamlanan aşamaları gösterir. **LATEST** son konuma döner.
- Kayıt normalde iki saniyede bir örnek alır. Çok uzun uçuşlarda bellek kullanımını sınırlamak için örnekleme aralığı artar. Son kontrol noktasına dönerken o noktadan sonraki uçuş izi silinir.
- Aynı tarayıcı, adres ve portta V8.6 kayıtlarına devam edebilirsin. Eski bir kayıttan başladıysan uçuş izi devam ettiğin noktada başlar. Tamamlanan uçuşun izi sonuç ekranından ayrılana kadar görüntülenebilir.

### Blackout

Kalkanın sekiz hücresi var. **← →** ile sıradaki turkuaz kapıya yönel. İrtifa tutma başlangıçta açıktır. Drone dalgası yaklaşırken ekranın altındaki göstergeyi izle. Yeşil **PULSE NOW** yazısını görünce **Space** tuşuna bir kez bas. Erken basarsan 2,5 saniye beklemen gerekir. Tuşu basılı tutmak tekrarlayan darbe üretmez.

Kaçan her dalga bir hücre götürür. Altı kapıda bir iki hücre yenilenir. Hücreler tükenirse görev biter. Kapı 100, iç halkadan geçiş 100 ek puan verir. İki kapı arasında ilk üç başarılı savunma ayrı ayrı 75 puan getirir. Bitirişte kalan her hücre 60 puandır.

### Lost Signal

Sal ve şamandıralara sırayla git. Sol üstteki noktayı iç halkaya taşı. **Oklar** uçağa göre yatay hareketi, **W / S** yüksekliği kontrol eder. **Shift** hassas hareket sağlar. Sol üstteki ALT değerleri metre cinsindendir.

- **RAFT** yazıyorsa salın merkezine 23 metre yaklaş. 38 ± 10 metre yüksekte sabitlen. **HOLD SPACE** görününce 8 saniye basılı tutarak ekibi al. Her kurtarma 600 puan.
- **BUOY** için şamandıranın 40 metre içinde, 72 ± 15 metre yüksekte sabitlen. **Space** tuşunu 5 saniye tut. Her bağlantı 350 puan.
- Hedef alanının dışına çıkarsan ilerleme azalır. Son ekibi alınca H4'e yönel. Güverte 26 metre yüksekte. İniş takımını açık tut ve son metrelerde **Shift + S** ile yavaşça in. İniş 500 puan, yumuşak iniş en fazla 500 ek puan getirir.

### Jet Stream

**← →** ile dön. İrtifa tutma açıkken **↑ ↓** ile hedef irtifayı değiştir. İnce ayar için **Shift** basılı tut. İrtifa tutmayı **L** ile açıp kapatabilirsin. **W / S** ile gazı ayarla. Sol üstte ALT satırı seçilen ve istenen irtifayı, M/S satırı gerçek ve istenen hızı gösterir. Dış hız bandı knot birimindedir.

Her kapı 100 puandır. İç halkadan geçmek ve istenen hızın ±15 m/s aralığında kalmak ayrı ayrı 100 puan daha getirir. İkisini aynı anda yaparsan seri başlar. Seri her adımda 20 ek puan kazandırır ve kapı başına 100 ek puana kadar çıkar. 25 dakikanın altında bitirirsen en fazla 750 zaman puanı alırsın. Bir kapıyı kaçırırsan dönüp tekrar dene veya son kontrol noktasına dön.

## Körfez ve adalar

**Flight** sekmesinde **Harbour** seçiliyken Enter'a bas. Uçak H4 platformunun 336 metre gerisinde ve güverteden 92 metre yüksekte askıda başlar. Rıhtımın önündeki sarı kenarlı platforma inebilirsin. Yanındaki kuleye ve vincin kollarına dikkat et.

1. **↑** ile ilerle. Sol üstteki dairede nokta platformun yerini uçağın burnuna göre gösterir. İlk değer yatay mesafe, Δ ise güverteye göre yüksekliktir.
2. Noktayı iç halkaya getir. Hızı azaltmak için ok tuşunu bırak. **Shift + oklar** ile ince ayar yap.
3. **ALIGNED** yazısı göründüğünde **S** ile alçal. Son 10 metrede **Shift + S** ile yavaşla. Başarılı inişte **ON DECK** görünür. Yatay hız yüksekse veya çok sert inersen uçuş biter.

Kıyı kentlerinde H4 denizde, H1–H3 şehirdeki çatılardadır. İç bölgelerde üç çatı bulunur. NAV üzerinde isimlerini görmek için menzili 8 km veya altına indir. Askıda ya da yerde en yakın platform 610 metre içine girdiğinde yaklaşma yardımcısı devreye girer. ESC → Environment → Guide ile kapatabilirsin. Return to Ford sırasında yardımcının yerini görev bilgileri alır.

**Islands** güneyden Körfez'e doğru uçuşla başlar. Doğu adasındaki deniz fenerini ve dar geçidi görebilirsin. **Gulf** liman ve şehir merkezine doğrudan yaklaşır. **High Altitude** geniş alanı görmek için uygundur. Bunlar serbest uçuş başlangıçlarıdır.

Dört şehir planı farklı merkezler, mahalle yoğunlukları ve cadde uzunlukları üretir. Sokaklar ızgara tabanlıdır. Çatı ve yapı çarpışmaları yaklaşık hacimlerle hesaplanır. Hareketli trafik, ince korkuluklar ve kablolar görsel ayrıntılardır. Tohumu değiştirmek için örneğin `index.html?start=port&seed=25` aç. Körfez'in başlangıç noktaları korunur.

## Return to Ford

Flight select menüsünde **Return to Ford** satırını seçip Enter'a bas. Uçak gemiden 640 metre uzakta askıda başlarsın. Daha önce yaşanmış bir sert inişin izlerini taşıyan uçakta yakıt kaçağı, hidrolik basınç kaybı, iniş takımı ve kanopi hasarı var. Bu kısa antrenmanda yakıt yüzde 18'den başlar. Sol üstteki süre anlık tüketime göre değişen bir tahmindir. F5 ile sistemi incelerken zaman akmaya devam eder.

1. **2** ile takip kamerasına geç. **↑** ile Ford'a yaklaş. Okları bıraktığında uçak yavaşlayarak durur.
2. **LAND ON DECK** göründüğünde güvertenin açık bir bölümünün üzerine gel. **Shift + oklar** küçük düzeltmeler yapar.
3. **S** ile alçal. Son birkaç metrede **Shift + S** kullan. **W** ile tekrar yükselebilirsin.
4. Uçak durunca park frenini kontrol et. Otomatik fren devreye girmemişse **P** kullan. Gazı rölantide tut ve **F6** ile bakım ekibini çağır. Sekiz saniye sonra süre, iniş hızı ve puan görünür.

Puanın 65'i yumuşak inişten, 35'i inişte kalan yakıttan gelir. Duraklatma menüsünde **Retry Flight** ile tekrar dene. **R** serbest uçuşa döndürür.

## İkazlar ve bakım

Serbest uçuşta rastgele arıza oluşmaz. Sürekli yüksek güç motoru ısıtır. Erken güç azaltmak sıcaklığı düşürür. Uzun süre aşırı sıcak kullanım itki kaybına ve motorun durmasına yol açar. Yüksek hızda açık kalan flaplar, iniş takımı ve VTOL mekanizması yıpranabilir. Aşırı G ve sert inişler hidrolik tepkileri yavaşlatabilir. Elektrik arızasında sol ekran devreden çıkar. Yakıt kaçağı serbest uçuşta Free Fuel açıkken de görünür, ancak yakıt düşmez. Return to Ford boyunca sınırlı yakıt geçerlidir.

**F5** sağ ekranı büyütür. Tekrar basınca önceki kameraya dönersin. Üç ekranda da **SYS** sekmesini kullanabilirsin.

- **AIR** gövde şeması, parça durumu ve ısı göstergesidir.
- **ALERTS** etkin ikazları önem sırasına göre gösterir. Kırmızı WARNING, sarı CAUTION ve mavi INFO seviyeleridir.
- **LOG** son 32 olayı uçuş saatiyle kaydeder.
- **Enter / ACK** sıradaki ikazı susturur. MASTER WARN ve MASTER CAUT kendi seviyesindeki ikazı onaylar. Sorun sürüyorsa ekranda kalır. Ağırlaştığında veya giderilip tekrarladığında yeniden duyulur.
- **F6 / SERVICE** dururken ve park freni çekiliyken bakım başlatır. Gaz verirsen veya freni bırakırsan bakım iptal olur. Ekip hasarı giderir, depoyu ve aküyü doldurur. Antrenmanda bakım için Ford'a inmek gerekir.

## Serbest uçuş

Flight select menüsünden **Rooftop** seçip Enter'a bas. Uçak H işaretli bir çatının üzerinde askıda başlar. **2** ile dış kameraya geç. Ok tuşlarıyla yatay hareket et. Tuşları bıraktığında uçak yavaşlayıp durur. Shift ile küçük düzeltmeler yap. S ile alçal, W ile yüksel. A ve D burnu çevirir. Yatay hareket uçağın baktığı yöne göredir. Fareyle uçuşta hareketi kesmek için imleci merkeze getir.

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
| F5 / Enter / F6 | SYS ekranına odaklan veya geri dön, ikazı onayla, bakım ekibini çağır |
| R | Gemiye dönerek uçuşu sıfırla |

Mavi VECTOR kolunu sürükleyerek 1° hassasiyetle açı seç. Tekerlek ve VTOL ekranındaki − / + düğmeleri 5° adımlıdır. Seçilen açı ile mekanizmanın gerçek açısı geçiş sırasında farklıdır. 90° konumundan çıkınca pozisyon tutma kapanır. Fiziksel gaz kolunu sürüklemek de manuel güce geçirir. Beyaz FLAPS koluna tıklayabilir, kolu sürükleyebilir veya tekerleği kullanabilirsin.

ESC → Interface menüsünde Adaptive, Full, Minimal ve Cinematic seçenekleri ile pilot görünürlüğü bulunur. Environment bölümünde saat, yağmur, rüzgâr, yakıt ve uçuş yardımlarını ayarlayabilirsin. RD ekranı radyoyu korur. MP4 dosyaları güncelleme paketine dahil edilmedi.

## Doğrulama ve kapsam

`node tests/game.test.cjs` ile fizik, Three.js geometrisi, kontrol erişimi ve arayüz durumlarını doğrula. Tarayıcı içindeki kısa test için index.html#test aç. Başlangıç menüsünü atlamak için ?start=refuel, ?start=formation, ?start=rift, ?start=ember, ?start=runway, ?start=pulse, ?start=hook, ?start=blackout, ?start=signal, ?start=stream, ?start=port, ?start=isles, ?start=return, ?start=deck, ?start=roof, ?start=road, ?start=river, ?start=bay, ?start=high veya ?start=snow eklenebilir.

Bu sürümdeki arızalar ve performans değerleri oyuna özgüdür. Return to Ford birkaç dakikalık tek bir alıştırmadır. Beş ana görev bağımsızdır.
