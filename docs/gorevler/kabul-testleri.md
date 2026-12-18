# Kabul testleri · VX-35

[Tasarım özeti](../gorev-ucuslari.md) · [Şartname](spec.md) · [İş paylaşımı](is-paylasimi.md)

**Durum** — Test planı. Buradaki senaryolar bu belge hazırlanırken çalıştırılmadı. Gelecekteki özellikler için yazılmış adımlar bugünkü sürümde çalışmayabilir.

## T05 · Ana kabul uçuşu

Üç farklı dost üs seç. A kalkış ve planlanan dönüş üssü, B alternatif meydan, C ise uçuş sırasında seçilecek başka bir açık üs olsun. Aynı senaryoyu önce hazır operasyon, ardından aynı koşullara sahip dinamik görev olarak çalıştır.

| Aşama | Pilotun işlemi | Beklenen gözlem |
| --- | --- | --- |
| 1 | İki kurgusal şehirde iki zorunlu hedef içeren görev seç. Yakıt ve yükü belirle. | Brifing iki hedefi, seçilen üsleri ve rota süresini gösterir. Normal seyirde örnek uçuş 10–20 dakika sürer. |
| 2 | A'dan kalk, ilk rota noktasını geç ve NAV ile dünya haritasını karşılaştır. | Hedef, kalan mesafe ve sıradaki nokta eşleşir. |
| 3 | Bir kez isabetsiz bırakma yap, ardından iki hedefi tamamla. | İlk denemede yük azalır, hedef tamamlanmaz. Doğrulanan sonuçlar birer kez sayılır. |
| 4 | Dönüşte A'yı hava nedeniyle kapatan senaryoyu tetikle. B yerine C'yi seç. | Telsiz ve harita A için aynı bilgiyi verir. C'ye rota çizilir. Önceki hedefler korunur. |
| 5 | C'ye güvenli iniş yap, yavaşla ve park alanına geç. | İki hedef tamamlanmış, uçak kurtarılmış, gerçek iniş yeri C ve sonuç tam başarıdır. Taksi hızı rapordaki temas hızını değiştirmez. |
| 6 | Motoru kapat, ikmal yap ve yeni görev al. | Uçak ana menüye dönmeden C'de kalır. Yeni görev yenilenmiş yakıt ve yükle başlar. |

Kanıt olarak brifing, yön değiştirme ve rapor görüntülerini, gerçek süreyi, oyun sürümünü ve varsa yeniden üretim için görev kimliğini kaydet.

## Diğer kabul senaryoları

| Kimlik | İşlem | Kabul koşulu |
| --- | --- | --- |
| T01 | Yeni uçuş başlat. Gece kokpitinde Flood'u artır, yeni bir uçuş başlat. Mevcut başlangıçları ve İngilizce arayüzü kontrol et. | Her yeni uçuş minimum Flood ile başlar. Düğme çalışır, panel aydınlatması bağımsız kalır. |
| T02 | Her pist tipinde eşik, merkez, karşı eşik ve iki kenarın hemen içi ile dışını sınayarak gündüz ve gece yaklaş. | Ölçüler, yön ve işaretler tutarlıdır. Dışarıdaki yüzey pist sayılmaz. Taksi yolundan aprona geçişte görünmez basamak veya havada asılı uçak yoktur. |
| T03 | Uzak bir meydana yaklaş, bölgeden çık ve tekrar gir. Aynı isimdeki diğer şehirle karşılaştır. | Doğru meydan yüklenir. Pist ve binalar kaymaz, çift çizilmez, arazi pistin içinden geçmez. |
| T04 | Haritada nokta ekle, taşı ve sil. Uzak bir meydan seç. Fareyle uçuşu ve kokpit harita komutunu dene. | NAV ve dünya haritası aynı rotayı kullanır. Menüden harita açmak uçuş modunu değiştirmez. |
| T06 | T05'i dost gemiye dönüş, iki hedef sonrası düşman isabeti, sivil acil iniş ve iptal ile ayrı ayrı tekrarla. | Gemiye uygun iniş tam başarıdır. İsabet uçuşu bir kez bitirir ve kısmi başarı gösterir. İniş yoksa iniş verisi üretilmez. Sivil acil iniş ve iptal ayrı kaydedilir. |
| T07 | Birinci hedeften sonra kaydet ve uygulamayı kapat. Yeniden açıp devam et. Park ve ikmal sonrasında da tekrarla. | Konum, yakıt, yük, rota, hedefler ve kalıcı dünya değişiklikleri geri gelir. Bitmiş bir hedef ikinci kez ödüllendirilmez. |
| T08 | Serbest uçuşta iki hava bölgesi arasında uç. Frekans değiştir, arka plan konuşmasını kıs ve bir görev çağrısı al. | Yerel hava ve trafik değişir. Telsiz bölgeyi ve frekansı izler. Öncelikli mesaj anlaşılır kalır. |
| T09 | Kule prosedürleri açıkken dolu piste yaklaş. Sonra basitleştirilmiş ayarla tekrarla. | İlkinde bekleme ve izin mesajları uygun sırayla gelir. İkincisinde zorunlu yanıt ilerlemeyi kilitlemez. |
| T10 | Sabit turu ve yeni meydan yaklaşmasını aynı makinede önce ve sonra ölç. Masaüstü ile web sonuçlarını ayrı kaydet. | Aşağıdaki hedefler ve görsel kontroller raporlanır. Sonuçlar donanım ve koşullarla birlikte değerlendirilir. |

## Mevcut Godot araçları

[Godot kılavuzundaki](../../godot/README.md) içe aktarma ve platform hazırlıklarını tamamla. Örnekleri depo kökünden çalıştır. Godot PATH üzerinde değilse kurulu çalıştırılabilir dosyanın yolunu kullan. Oyuncu kayıtlarından ayrı bir test profili kullan.

```sh
# Linux üzerinde bütün başsız testler
./godot/tests/run_all.sh

# Seçili testler
godot --headless --audio-driver Dummy --path godot --script res://tests/flight_test.gd
godot --headless --audio-driver Dummy --path godot --script res://tests/world_test.gd
godot --headless --audio-driver Dummy --path godot --script res://tests/endurance_test.gd
```

Mevcut uçuş, dünya, menü, kokpit, hava ve mühimmat testlerinden yararlan. Uzun uçuş testi ana sahneyi yüklediği için T05 otomasyonu için örnek alınabilir. Bu testlerin bugünkü hâli T05'in tamamını doğrulamaz. Çıkış koduna ek olarak günlüklerde betik yükleme hatalarını kontrol et.

## T10 · Görsel ve performans karşılaştırması

Görüntü üreten bir sürücü kullan. Aynı bilgisayar, çözünürlük, grafik sürücüsü, kalite, kamera, hava ve güç ayarlarıyla karşılaştır. İlk turu ısınmaya ayır. Üç ölçümün ortanca değerini ve tekil ölçümleri sakla.

```sh
godot --path godot -- --tour --quality=med
godot --path godot -- --bench=5 --start=runway --view=5 --quality=med
godot --path godot -- --shot=user://runway-before.png --start=runway --view=5 --after=1 --quality=med
godot --path godot -- --shot=user://cockpit-before.png --start=deck --view=1 --after=1 --quality=med
```

Değişiklikten sonra görselleri farklı adlarla kaydet. Sabit turun mevcut duraklarını koru. Yeni meydan için ayrıca aynı konumdan gündüz ve gece yaklaşması kaydet. Pist çizgileri, gölge, ışık, uzak bina geçişleri, kokpit yazıları ve Flood seviyesini yan yana incele. Pist başlangıcı yüksek hızlı alçak geçiştir. Güvenli inişi ayrıca T02 ile doğrula.

| Platform | Ortalama FPS hedefi | Önce / sonra | %1 düşük FPS | p99 kare süresi | Sonuç |
| --- | --- | --- | --- | --- | --- |
| Windows | ≥60 | — | — | — | Ölçülmedi |
| Linux | ≥60 | — | — | — | Ölçülmedi |
| Web | 30–60 | — | — | — | Ölçülmedi |
| Düşük donanım | ≥30 | — | — | — | Ölçülmedi |

Web paketinde aynı kamera ve rota için tarayıcı performans kaydı al. Ortalama FPS hedefe ulaşsa bile bölge geçişlerinde p99 kötüleşirse ilgili konumu, CPU ve GPU sürelerini ve çizim çağrılarını kaydet. Ölçülemeyen alanı boş bırak. Görsel referansları yenilemeden önce farklılıkları incele.
