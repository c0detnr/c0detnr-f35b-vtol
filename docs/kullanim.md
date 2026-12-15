# c0detnr Flight Systems · V9.0

ZIP’i bir klasöre çıkar ve WebGL 2 destekli masaüstü tarayıcısında `index.html` dosyasını aç. Uçuş doğrudan Ford güvertesinde, motor kapalı ve park freni çekili başlar. **K** ile otomatik başlatmayı dene. **R** aynı güverteye döndürür. Saat ve yağmur sayfayı açarken seçilir. R ile sıfırladığında mevcut hava korunur.

Başka bir yerde başlamak için **Esc → Flight → Flight Select** yolunu izle. Bir konum seç ve **Enter** tuşuna bas. Ford Approach, geminin 640 metre gerisinde askıda başlar.

**M** ile fareyi uçuş ve kokpit etkileşimi arasında değiştir. Fareyle uçuşta imlecin nerede olduğu önemli değil. Çubuk fare hareketi kadar sapar ve bıraktığın konumda kalır. **Sol tık** trime dokunmadan çubuğu ortalar. Sağ alttaki eşkenar dörtgen fare komutunu, halka ise kokpitteki çubuğun hareketini gösterir. FWD ileri, AFT geri, L sol, R sağ demektir. **Tab** basılıyken kokpit düğmelerine erişebilirsin.

Kokpitte imleci kenarlara yaklaştırdığında bakışın döner. Geniş açı için sağ tuşla sürükle. İmleci ortaya götürerek takibe dön. **1** tüm bakış ayarlarını merkezler. **Z** basılıyken yakınlaştırır. Bir kumandayı incelemek için orta tuşa bas.

Dış kamerada sol alt göstergede hız knot, irtifa feet, dikey hız feet/dakika cinsindendir. Pusulanın altındaki satır seçilen geminin adını, yönünü ve mesafesini gösterir. **N** ile gemiyi değiştir.

Kendi MP4 dosyalarını `radio/` klasörüne koy. Python 3 kuruluysa Windows’ta `start.bat`, Linux’ta `./start.sh` ile aç. Radyo listesi için yerel sunucu gerekir.

## Deniz ve yeni uçuşlar

Denizi yakından görmek için **Flight → Red Strait** seç. Su deseni dünya koordinatlarına sabitlenir. Dalga ayrıntısı mesafeye ve uçuş hızına göre azalır. Düşük irtifada güneş yansıması, köpük ve VTOL etkisi belirginleşir. Dalga hareketi görseldir. Çarpışma yüzeyi deniz seviyesinde kalır. Kamera hareketini tamamen kapatmak için **Esc → Interface → Motion** ayarını kullan.

| Flight seçimi | Başlangıç |
| --- | --- |
| Red Strait | Kayalık boğazda trafiği olan asma köprünün önünde alçak geçiş |
| Ember Island | Volkan, krater gölü ve duman sütununun güneyinde |
| Körfez Airport | Pist, hangarlar ve terminal boyunca uçuş |
| F-16 Flight | Türk F-16 eşliğinde adalar üzerinde serbest uçuş |
| Carrier | Uçak gemisinde motor kapalı başlangıç |

## Hover hızları

Hover modunda **ok tuşları** ile dört yönde ilerle. **W** ile yüksel, **S** ile alçal. Normal hızdan hassas harekete geçmek için hareket tuşunu bırakmadan sağ veya sol **Shift** tuşuna basılı tut.

| Hareket | Normal | Shift |
| --- | ---: | ---: |
| İleri, geri ve yanlara | 12 m/s | 1,05 m/s |
| Yükselme ve alçalma | 5 m/s | 0,45 m/s |

Çapraz ilerlerken de yatay hız sınırı aynı kalır. Tuşu bıraktığında uçak frenleyip konumunu tutar. İnmek için son 10 metrede Shift tuşuna geç. A ve D ile burnu çevirebilirsin.

## EOTS · Pulse Arcade

Uçuş sırasında ekranlar ve aviyonikler açıkken **F9** ile açabilirsin.

- Renkli bir küreye tıklayarak kilitlen. **Tab** kalan hedefler arasında geçiş yapar. İlk seçimle birlikte 45 saniyelik süre başlar.
- **LOCKED** görünürken **Space**, sağ tık veya **FIRE** düğmesiyle ışık atışı yap. Dört dalgada toplam 12 küre var.
- İlk isabet 100 puan verir. 2,5 saniye içinde yeniden isabet ettirirsen seri başına 25 ek puan alırsın. En yüksek değer isabet başına 200 puandır. Rekor tarayıcıda tutulur.
- Tur bitince **Space** ile tekrar oyna. **Esc** veya **F9** ile geri dön.

Pulse oynarken uçuş saati durur. Kilit ve ışık efektleri yalnızca bu mini oyunun şekilleri üzerinde çalışır. Uçuş dünyasındaki nesneler ve uçak ekipmanı etkilenmez.

## Körfez ve adalar

**Harbour** seçiliyken Enter'a bas. **1** ile kokpite geç. Uçak H4 platformunun 336 metre gerisinde ve güverteden 92 metre yüksekte askıda başlar. Rıhtımın önündeki sarı kenarlı platforma inebilirsin. Yanındaki kuleye ve vincin kollarına dikkat et.

1. **↑** ile ilerle. Sol üstteki dairede nokta platformun yerini uçağın burnuna göre gösterir. İlk değer yatay mesafe, Δ ise güverteye göre yüksekliktir.
2. Noktayı iç halkaya getir. Hızı azaltmak için ok tuşunu bırak. **Shift + oklar** ile ince ayar yap.
3. **ALIGNED** yazısı göründüğünde **S** ile alçal. Son 10 metrede **Shift + S** ile yavaşla. Başarılı inişte **ON DECK** görünür. Yatay hız yüksekse veya çok sert inersen uçuş biter.

Kıyı kentlerinde H4 denizde, H1–H3 şehirdeki çatılardadır. İç bölgelerde üç çatı bulunur. NAV üzerinde isimlerini görmek için menzili 8 km veya altına indir. Askıda ya da yerde en yakın platform 610 metre içine girdiğinde yaklaşma yardımcısı devreye girer. ESC → Environment → Guide ile kapatabilirsin.

**Islands** güneyden Körfez'e doğru uçuşla başlar. Doğu adasındaki deniz fenerini ve dar geçidi görebilirsin. **Gulf** liman ve şehir merkezine doğrudan yaklaşır. **High Altitude** geniş alanı görmek için uygundur. Bunlar serbest uçuş başlangıçlarıdır.

Dört şehir planı farklı merkezler, mahalle yoğunlukları ve cadde uzunlukları üretir. Sokaklar ızgara tabanlıdır. Çatı ve yapı çarpışmaları yaklaşık hacimlerle hesaplanır. Hareketli trafik, ince korkuluklar ve kablolar görsel ayrıntılardır. Tohumu değiştirmek için örneğin `index.html?start=port&seed=25` aç. Körfez'in başlangıç noktaları korunur.

## İkazlar ve bakım

Serbest uçuşta rastgele arıza oluşmaz. Sürekli yüksek güç motoru ısıtır. Erken güç azaltmak sıcaklığı düşürür. Uzun süre aşırı sıcak kullanım itki kaybına ve motorun durmasına yol açar. Yüksek hızda açık kalan flaplar, iniş takımı ve VTOL mekanizması yıpranabilir. Aşırı G ve sert inişler hidrolik tepkileri yavaşlatabilir. Elektrik arızasında sol ekran devreden çıkar. Yakıt kaçağı serbest uçuşta Free Fuel açıkken de görünür, ancak yakıt düşmez.

**F5** sağ ekranı büyütür. Tekrar basınca önceki kameraya dönersin. Üç ekranda da **SYS** sekmesini kullanabilirsin.

- **AIR** gövde şeması, parça durumu ve ısı göstergesidir.
- **ALERTS** etkin ikazları önem sırasına göre gösterir. Kırmızı WARNING, sarı CAUTION ve mavi INFO seviyeleridir.
- **LOG** son 32 olayı uçuş saatiyle kaydeder.
- **Enter / ACK** sıradaki ikazı susturur. MASTER WARN ve MASTER CAUT kendi seviyesindeki ikazı onaylar. Sorun sürüyorsa ekranda kalır. Ağırlaştığında veya giderilip tekrarladığında yeniden duyulur.
- **F6 / SERVICE** dururken ve park freni çekiliyken bakım başlatır. Gaz verirsen veya freni bırakırsan bakım iptal olur. Ekip hasarı giderir, depoyu ve aküyü doldurur. Antrenmanda bakım için Ford'a inmek gerekir.

## Serbest uçuş

Flight select menüsünden **Rooftop** seçip Enter'a bas. Uçak H işaretli bir çatının üzerinde askıda başlar. **2** ile dış kameraya geç. Ok tuşlarıyla yatay hareket et. Tuşları bıraktığında uçak yavaşlayıp durur. Shift ile küçük düzeltmeler yap. S ile alçal, W ile yüksel. A ve D burnu çevirir. Yatay hareket uçağın baktığı yöne göredir. Fareyle uçuşta sol tık çubuğu nötre alır.

**Carrier** seçeneği uçak gemisinde motor kapalı başlar. K ile hızlı başlat. Manuel başlangıçta O ile kanopiyi kapat. 9 ile sol konsola bak ve BAT, BUS, AVION, FUEL, APU, START kontrollerini kullan. Kontrol listesi CHECK sayfasındadır. P park frenini açar. W ve S normal uçuşta gazı kontrol eder.

## Kumandalar

| Tuş | İşlev |
| --- | --- |
| 1 / 2 / 3 / 4 | Kokpit, takip, kanat, sinematik kamera |
| Shift + 2 / 3 / 4 / 8 | Sol ön panel, ekranlar, sağ ön panel, bacaklar ve yedek göstergeler |
| 9 / 0 | Motor ve elektrik, radyo ve aydınlatma |
| M / Tab | Uçuş ve tıklama arasında geç, geçici olarak etkileşime gir |
| Sağ sürükle / orta tık | Serbest bakış, panele odaklan veya geri dön |
| Shift + sağ sürükle / Shift + tekerlek | Başını yatay ve dikey taşı, ileri ve geri yaklaş |
| Alt + tekerlek | Başını yana eğ |
| V | 90° ve 0° arasında hızlı geçiş |
| Page Up / Page Down | VTOL açısını 5° artır veya azalt |
| H | Dış kamerada HUD’ı aç veya kapat. Kokpitte askıda konum tutmayı değiştir |
| Shift + H | Her iki kamerada askıda konum tutmayı değiştir |
| G / [ / ] | İniş takımı, flap azalt, flap artır |
| F / F1 / F2 / F3 | Arayüzü gizle, yardım, performans, orta ekranda NAV |
| ESC | Uçuş, arayüz, ortam ve kontrol menüleri |
| F5 / Enter / F6 | SYS ekranına odaklan veya geri dön, ikazı onayla, bakım ekibini çağır |
| R | Gemiye dönerek uçuşu sıfırla |

Mavi VECTOR kolunu sürükleyerek 1° hassasiyetle açı seç. Tekerlek ve VTOL ekranındaki − / + düğmeleri 5° adımlıdır. Seçilen açı ile mekanizmanın gerçek açısı geçiş sırasında farklıdır. 90° konumundan çıkınca pozisyon tutma kapanır. Fiziksel gaz kolunu sürüklemek de manuel güce geçirir. Beyaz FLAPS koluna tıklayabilir, kolu sürükleyebilir veya tekerleği kullanabilirsin.

Esc → Interface menüsünden dış HUD, pilot ve Head Track seçeneklerini değiştirebilirsin. Environment bölümünde saat, yağmur, rüzgâr, yakıt ve uçuş yardımlarını ayarlayabilirsin.

## Doğrulama ve kapsam

Kaynak depoda `node tests/game.test.cjs` ile fizik ve kumandaları doğrula. Tarayıcı içindeki kısa test için `index.html#test` aç. Uçuş verileri bu oyuna özgüdür.
