# c0detnr Flight Systems · V8.9

Tarayıcıda çalışan F-35B VTOL uçuş simülatörü. WebGL 2 destekli bir tarayıcı yeterli, kurulum veya derleme gerekmez.

```bash
./start.sh                # http://127.0.0.1:8000 adresini açar
./start.sh --port 8080    # 8000 portu doluysa
```

Radyo olmadan oynamak için `index.html` dosyasını çift tıklaman da yeterli. Yerel radyo sunucusu Linux ve Python 3 ister. MP4 kliplerini `radio/` klasörüne koy.

- [Kontroller, görevler ve puanlama](docs/kullanim.md)
- [VX-35 Uçuş El Kitabı](manual/index.html)
- [Eski sürümler](legacy/README.md)
- [itch.io'da yayınlama](itch/YAYINLAMA.md)

VX-35 kurgusal bir oyun uçağıdır. Uçuş fiziği ve gösterge değerleri oyuna özgüdür.

## Proje yapısı

```text
index.html        Sayfa ve betiklerin yükleme sırası
src/
  config.js       Ses, hava ve kamera ayarları
  core/           Sahne, uçuş fiziği, oyun döngüsü, tarayıcı içi test
  cockpit/        Kokpit, ekranlar, HUD, menüler ve görevler, radyo
  aircraft/       Uçak modeli ve motor efektleri
  ship/           USS Gerald R. Ford
  stores/         Ekipman bölmesi ve görsel efektleri
  world/          Arazi, şehirler, hava durumu
vendor/           Three.js
model/            Blender kaynakları ve dışa aktarma betikleri
tools/            Geliştirme araçları
tests/            Oyun ve sunucu testleri
manual/           Uçuş el kitabı
docs/             Kullanım kılavuzu
itch/             itch.io paketi ve mağaza görselleri
astra-comms/      Telsiz sesi üretimi (oyuna bağlı değildir)
legacy/           V1–V8.8 arşivi
```

## Geliştirme

`src/` içindeki dosyayı düzenle ve sayfayı yenile. Betikler ortak global kapsamı paylaşır, bu yüzden `index.html` içindeki sıra önemlidir. Yeni bir dosya eklersen oraya da `<script>` satırını ekle.

Yeni sürüm için HTML dosyasını kopyalama, commit at ve `git tag v9.0` gibi bir etiket koy.

Aşağıdaki dosyalar üretilir, elle düzenleme:

| Dosya | Kaynak | Komut |
| --- | --- | --- |
| `src/world/worker-source.js` | `geography.js`, `generator.js` | `python3 tools/build_worker.py` |
| `src/aircraft/airframe-model.js` | `model/ZM144.blend` | `blender -b model/ZM144.blend --python model/export.py` |
| `src/ship/ford-model.js` | `model/Ford.blend` | `blender -b model/Ford.blend --python model/ford.py` |

`blender -b --python model/ford.py` gemiyi betikten yeniden kurar ve `model/Ford.blend` dosyasının üzerine yazar.

## Test

```bash
node tests/game.test.cjs
python3 -B tests/test_server.py
```

Tarayıcı içi test için `index.html#test` aç.

Three.js'in MIT lisansı `vendor/THREE-LICENSE` dosyasındadır.
