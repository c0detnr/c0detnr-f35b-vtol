# Godot sürümü: sabah raporu (16 Aralık 2026)

Çalıştır: `./start-godot.sh`. Görüntüler: `backups/godot-onizleme.jpg`. Ayrıntılar: `godot/README.md`.

Aynı bilgisayarda 1920x1080 pencerede, MED kalitede ve aynı 3D çözünürlükte ölçüldü (ortalama FPS / en yavaş %1):

| Sahne | Tarayıcı | Godot |
| --- | --- | --- |
| Kokpit, otoyol | 44 / 5 | 85 / 48 |
| Kokpit, şehir üstü | 28 / 11 | 90 / 26 |
| Kokpit, güverte | 96 / 9 | 99 / 71 |
| Dış görünüm, otoyol | 162 / 23 | 88 / 59 |
| Dış görünüm, adalar | 147 / 21 | 85 / 62 |

60 saniyelik karma tur ortalaması: LOW 172 (son grafik turundan önce ölçüldü), MED 94, HIGH 54 FPS. Oyun, tarayıcı sürümündeki gibi HIGH ile açılır. Akıcılık için Settings > Graphics > MED seç.

Bilinen eksikler
- Radyo MP4 ve video oynatamaz. `godot/tools/radio_convert.sh` klipleri OGG sesine çevirir.
- "Rooftop" başlangıcına geçişte bir kez yaklaşık 80-90 ms takılma olur.
- Windows sürümü derlendi ama Windows'ta hiç çalıştırılmadı.
- Sesler kulakla dinlenmedi, yalnızca formül ve dosya testlerinden geçti. Gerçek oyun kolu denenmedi.
- Hiçbir şey commit edilmedi. Tarayıcı sürümüne dokunulmadı.
