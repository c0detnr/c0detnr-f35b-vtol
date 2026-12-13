# ASTRA COMBAT V4.2 · ZM144

Proje klasöründe `./start.sh --version 4` çalıştır. Sunucu zaten açıksa [V4](http://127.0.0.1:8000/v4.html) sekmesine geç. Çevrimdışı kullanım için `v4.html` açılabilir. Radyo için sunucu ve `radio/` içindeki yerel MP4 dosyaları gerekir.

İlk denemede **Shift+5** ile sol gövde paneline bak. **T** ile PULSE-25’i seçip **Y** tuşuna basılı tut. Kapak otomatik açılıp kapanır. **2** ile takip kamerasına, **1** ile kokpite dön.

| Kontrol | İşlev |
| --- | --- |
| T / Shift+T | Sonraki / önceki ekipman. OFF da sıraya dahildir. |
| Y | Seçili efekti kullan. PULSE-25 için basılı tut. |
| U | Bölmeyi aç veya kapat. İç ekipman seçiliyken kapatmak seçimi OFF yapar. |
| Shift+5 | PULSE-25 yakın çekimi. |
| Shift+F | Flare efektini başlat. STORES ekranındaki FLARE düğmesi de aynı işlevi görür. |
| Shift+6 | Bölme kamerası. Sağ tuşla döndür, tekerlekle yaklaş. |
| I | Sağ MFD'de STORES sayfasını aç. |
| STR / SEL / ACT | Kokpit ekranlarının altındaki fiziksel sayfa, seçim ve kullanım düğmeleri. |
| F1 / F2 / Q | Yardım, performans, grafik kalitesi. |

Kokpitte elektrik ve aviyonik için **K** ile hızlı başlat. **Shift+3** ile ekranlara dön, **I** ile STORES sayfasını aç. Orta tıkla büyüt. Şemadan veya listeden seçip ACTIVATE ile kullan. Fare uçuş modunda etkileşim için Tab'a basılı tut.

Kanat altında içten dışa COMET, TALON ve VIPER bulunur. TITAN ve NOVA gövde içinde taşınır. Uçuşta TITAN’ı seçip **Shift+6** ile alt bölmeye bak ve **Y** ile kapsülü bırak. Kapsül aşağı düşer. Flare seçili ekipmanı değiştirmez.

Turuncu çubuk ısıyı, mavi çubuk yenilenmeyi gösterir. COOLING durumunda sistem soğuyunca otomatik olarak hazır olur. Kullanım sınırsızdır. Efektler uçuş fiziğine ve çevreye etki etmez.

## Doğrulama

`node tests-v4.cjs` ortak uçuş testlerini ve V4 ekipman kontrollerini çalıştırır. V3'e özgü eski sayaç testi yalnızca `node tests-v3.cjs` ile çalışır. [Tarayıcı sistem testi](http://127.0.0.1:8000/v4.html#test) uçuş, MFD ve düğme kontrollerini doğrular.

V4, V3.6'nın gömülü ZM144 modelini ve ortak modüllerini kullanır. Eski deneme sürümü proje dizinindeki `backups/pre-combat/` içinde korunur. Taşınabilir paket radyo medyasını, Blender kaynaklarını, eski denemeyi ve ayrı dünya projesini içermez.
