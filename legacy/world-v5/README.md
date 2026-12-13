# V5 · Körfez

Proje kökünden çalıştır. İlk uçuş için aşağıdaki komut körfezde 570 metre yüksekte başlatır. Uçak kuzeye giderken irtifayı tutar. Yaklaşık 10 saniye sonra sahile ulaşırsın.

```bash
python3 legacy/world-v5/start.py --start bay --free-fuel
```

| Başlangıç seçeneği | Konum |
| --- | --- |
| `--start deck` | Gemide, motor kapalı. Varsayılan seçenek |
| `--start bay` | Şehre yaklaşma, dış kamera |
| `--start roof` | H işaretli çatının 50 metre üstünde askıda |
| `--start high` | 10.600 metrede seyir |
| `--start road` | Doğudaki şehre giden otoyolun üstü |
| `--start river` | Körfeze dökülen nehrin üstü |
| `--start snow` | Kuzeydeki karlı bölge, kar yağışı |

**1** kokpit, **2** takip kamerası, **Q** görüntü kalitesi, **F2** performans göstergesi. **R** gemiye döner. Kokpitte NAV ekranı araziyi, şehir merkezini ve pisti gösterir. 8 km ve altındaki menzillerde H işaretleri görünür. Çatıya iniş için işaretin merkezine yaklaş, iniş takımını aç ve yavaşça alçal. Rüzgâr havadaki üç başlangıçta kapalıdır.

## Sürüm ve çalıştırma

- Başlatıcı varsayılan olarak V3'ü her istekte yeniden okur ve bağlantıları bellekte ekler. Model güncellendiğinde önizleme sayfasını yenile. V4 için komuta `--base v4` ekle.
- Yerel sunucu 8055 portunu kullanır. Başka bir port için `--port 8056`, tarayıcı açmamak için `--no-open` ekle. Sunucuyu Ctrl+C ile durdur.
- `--offline` seçeneği bu klasördeki `preview.html` dosyasını yeniler. Bu sayfa aynı proje dizinindeki model ve Three.js dosyalarını kullanır. V3 HTML'i veya dünya üreticisi değiştiğinde yeniden oluştur. Yerel dosya modunda radyo klasörü taranamaz.
- URL'de `?start=bay&fuel=free&seed=3517` örneğindeki gibi başlangıç, sınırsız yakıt ve dünya tohumu seçebilirsin.
- Standart başlatıcı, sunucu, model ve oyun dosyaları korunur. V3 ya da V4 içindeki bağlantı noktaları değişirse başlatıcı eşleşmeyen bölümü bildirir.

## Şehirler arası

- **Otoyol ve demiryolu:** Her şehir doğu ve güney komşusuna bağlanır. Rota dağlardan, denizden ve dik yamaçlardan kaçınır. Gerektiğinde viyadük, köprü, asma köprü veya tünel kurulur. Yol kenarında tabelalar, elektrik hattı ve dinlenme tesisleri bulunur.
- **Nehirler:** Denize doğru hep aşağı akar. Çoğu bir gölden doğar. Soğuk bölgelerde donar.
- **Kar:** Yüksek dağların tepesi karlıdır. Kuzeydeki komşu şehir ve çevresi tamamen kar altındadır. Başka soğuk bölgeler de vardır.
- **Yerler:** Yaklaşık 6 km'lik her karede en fazla bir yer bulunur: köy, çiftlik, kale, antik tapınak, rüzgâr veya güneş santrali, fabrika, verici kulesi ya da deniz feneri. Bazılarının üstünde balonlar uçar.
- **NAV ekranı:** Otoyol sarı, demiryolu kesikli beyaz, nehir mavi, köy bej, diğer yerler mor görünür. 4 km ve altında köy adları yazar.

Otoyola inebilirsin. Köprülerin altından uçabilirsin, ancak ayaklara ve kulelere çarparsan uçuş biter. Trenler, araçlar, balonlar, ağaçlar ve elektrik telleri çarpışmaya dahil değildir.

## Kapsam

Şehir merkezleri yaklaşık 39–60 km aralıklı bir ızgarada değişken konumlara yerleşir. Her bölgede bir kasaba da bulunur. Uçuş yönünde yaklaşık iki saniye ilerisi dikkate alınır. Dünya parçaları arka planda üretilir. Uzak arazi daha seyrek üçgenlerle çizilir. Hava ve irtifa görüş mesafesini değiştirir.

Bina teması basitleştirilmiş kutularla hesaplanır. Araziye ve işaretsiz yapılara temas uçuşu sonlandırır. Gemi güvertesi, pist, otoyol ve üç H işaretli çatı inişe açıktır. Trafik görseldir. Tren, tekneler ve sivil uçaklar belirlenmiş güzergâhları izler. Araçlarla çarpışma ve hava trafik kontrolü modellenmez.

## Test

```bash
python3 legacy/world-v5/start.py --offline --no-open --start bay
node legacy/world-v5/test.cjs bay
LONG_FLIGHT=1 node legacy/world-v5/test.cjs high
```

Test, projedeki Three.js test ortamını kullanır. Uzun rota testi konumları örnekleyerek yükleme, kaynakların bırakılması ve aynı geometriyle geri dönüşü denetler. Gerçek tarayıcı performansı için F2 ile ölçüm gerekir.
