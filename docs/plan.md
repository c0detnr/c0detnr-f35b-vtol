# Geliştirme planı

17 Aralık 2026. Oyunun tek geliştirme sürümü artık Godot'dur. Tarayıcıdaki three.js sürümü (V9.1) prototipti ve yeni özellik almaz.

## Kararlar

| Konu | Karar |
| --- | --- |
| Ana sürüm | Godot 4.7, `godot/` |
| Hedef | Gerçekçilik |
| Yayın | itch.io'da tarayıcıda oynanır, yanında Windows ve Linux indirmesi durur |
| Zorluk | Bugünkü gibi her şey elle yapılır. Yeni kolaylık eklenmez. Tek kısayol K (Quick start) |
| Web'den taşınacak | Yalnızca VX35 kokpiti |
| Silahlar | Godot'da sıfırdan yazılır, web kodu taşınmaz |
| Grafik sınırı | Her efekt tarayıcıda da (Compatibility çizicisi, WebGL 2) çalışır |
| Performans | Orta ayar, 1080p: ortalama 60 FPS, en yavaş %1'de 30 FPS |
| Web ile eşitlik | Aranmaz. Testler Godot'nun kendi doğru değerlerini korur |
| İşi yapan | Claude. Codex ve Gemini kullanılmaz |
| Git | Kullanıcı istemeden commit ve push yapılmaz |

## Başlangıç durumu

- Godot'da hazır: 14 başlangıç, menü, derinlikli HUD ve ana ekran, spot ışıklı iniş farı, dış lambaların parıltısı.
- Kokpit eski modeldir.
- Silahlar yalnızca animasyondur, hiçbir şeye çarpmaz.
- Süspansiyon bütün uçak için tek yaydır ve bacak olduğu gibi gövdeye girer.
- 17 Aralık ölçümü (Intel UHD, orta ayar, 1080p, kokpit, ortalama / en yavaş %1 FPS):

| Sahne | Mobile (bugünkü) | Compatibility (tarayıcının kullandığı) |
| --- | --- | --- |
| Otoyol | 102 / 61 | 98 / 27 |
| Gemi | 119 / 67 | 116 / 77 |

Bu sayılar masaüstünden. Tarayıcıda ölçüm yapılmadı.

## İş sırası

### 1. VX35 kokpiti

1. `godot/tools/export_scene` web'deki VX35 kokpitini `cockpit.glb` olarak aktarır. Araç eski kokpitin parça adlarını bekler (`ctl_`, `socket_`, `pick_`), VX35'in adları farklıdır (`Key_`, `Dial_`, `Switch_`, `Handle_`, `Guard_`). Eşleme güncellenir.
2. `godot/tools/cabin_bake` gölgelenmeyi ve yüzey detayını pişirir. VX35 gövdesinde UV yoktur, araç detay UV'sini kendisi üretir. Yüzeyler web'den iyi olur: pürüz, kenar aşınması, yumuşak gölge.
3. `godot/src/cockpit/` içindeki kod yeni parçalara bağlanır: düğmeler, gaz kolu, lövye, kapaklı anahtarlar, 4 yedek gösterge, lambalar, pilotun elleri, yakın bakış alanları.
4. Derinlikli HUD, VX35'in camına oturur. Derinlikli ana ekran korunur.
5. Eski kokpit modeli ve yalnızca onun kullandığı kod silinir.

Bitti sayılır: her düğme tıklanır ve doğru işi yapar, görüntü `model/VX35/InGame.jpg`, `Left.jpg` ve `Right.jpg` ile eşleşir, yazılar okunur, performans sınırı tutar.

### 2. Klasör düzeni

Hedef: depo kökü doğrudan Godot projesi olur.

```text
project.godot, export_presets.cfg
src/       Oyun kodu
assets/    Oyunun yüklediği model, doku, ses, yazı tipi
native/    C++ arazi üretimi
tests/     Testler
tools/     Dışa aktarma ve pişirme betikleri
art/       Blender kaynakları: uçak, gemi, VX35 kokpiti
docs/      Plan, kullanım kılavuzu, sözlük
README.md
```

| Ne | Nereye |
| --- | --- |
| `godot/` içeriği | Depo kökü |
| `model/` içindeki kaynaklar | `art/` |
| `GLOSSARY.md`, `GODOT-RAPORU.md`, `godot/PORT.md` içinde hâlâ geçerli olanlar | `docs/` |
| Web sürümü: `v91/`, `v91.html`, `index.html`, web'in `src/`, `tests/`, `tools/` klasörleri, `vendor/`, `server.py`, `start.*`, `radio.json` | Kaldırılır. Git geçmişinde kalır (`95a5883`) |
| `legacy/`, `manual/`, `.v9-proof/`, `itch/`, `astra-comms/` | Kaldırılır. Git geçmişinde kalır |
| Git'te olmayanlar: `backups/`, `radio/`, `radio2/`, `shorts/`, V8.x ZIP'leri, `Astra-source.zip`, `world-v5-yedek-*.tar.gz` | `~/Projects/f35-arsiv/` klasörüne taşınır, silinmez |

- `godot/`, web'in `src/`, `tests/` ve `tools/` klasörleriyle aynı adları kullanır. Bu yüzden önce web kaldırılır, sonra Godot köke taşınır.
- `README.md`, `GLOSSARY.md`, `skills-lock.json` ve `tools/package_itch.py` dosyalarında kullanıcının commit edilmemiş değişiklikleri var. Taşınırken veya kaldırılırken önce bunlar korunur.

Bitti sayılır: oyun kökten açılır, bütün testler geçer, dışa aktarma çalışır, git'te olmayan hiçbir dosya silinmemiştir.

### 3. Süspansiyon

- Üç tekerleğin her biri ayrı temas, yay ve amortisör kullanır.
- Kuvvet tekerlekten gövdeye geçer: frende burun çöker, gazda kalkar, dönüşte yana yatar, tek teker önce değebilir, sert iniş sektirir.
- Yakıt ve silah ağırlığı çökmeyi değiştirir.
- Hasar ve kaza, tekerleğe binen yüke göre hesaplanır.
- Uçağın Blender dosyasında üç bacak gövde ve piston olarak ikiye ayrılır. Piston içeri girer, teker yerde kalır.

Bitti sayılır: park halindeki uçak gemide, pistte, çatıda ve eğimli arazide titremez ve kaymaz. 14 başlangıç dengede başlar.

### 4. Silahlar

- Her mühimmat uçağın hızını alır, gerçek yolunu uçar ve karaya, denize veya gemiye çarpar.
- Füzeler ayrılır, ateşlenir, yakıtı bitince süzülür. GBU-32 balistik düşer. AGM-154 motorsuz süzülür. GAU-22/A seri atar.
- Karada ateş, toz ve yanık izi; denizde su sütunu ve köpük olur. Duman rüzgârla sürüklenir.
- Patlama sesi uzaklığa göre gecikir ve boğulur.
- Mühimmat sınırlıdır, gemide veya pistte ikmalle dolar. Bırakılan silah uçağı hafifletir.

Bitti sayılır: sonuç kare hızından bağımsızdır, hızlı mermi yüzeyin içinden geçmez, altı silah da karada, denizde ve gemide doğru çarpar.

### 5. Dış ışıklar

Godot'daki lambalar ve iniş farı geliştirilir.

- Seyir ışıkları: sol kırmızı, sağ yeşil, kuyruk beyaz. Yakındaki gövdeyi boyar.
- Çakarlar: üstte ve altta, gece çevreyi anlık aydınlatır.
- Formasyon şeritleri: gövdede ve kuyrukta soluk yeşil.
- İniş farı: gemiyi, araziyi ve denizi aydınlatır, yağmurda huzmesi görünür.

Bitti sayılır: NAV, STROBE ve LAND düğmeleri ile elektrik sistemi bugünkü gibi çalışır, gece gemi inişi performans sınırını tutar.

### 6. Tarayıcı sürümü

- Arazi üreten C++ eklentisi tarayıcı için derlenir (Emscripten, iş parçacıklı).
- Tarayıcı dışa aktarma ayarı ve itch.io paketi eklenir.
- Oyun gerçek tarayıcıda ölçülür, yavaş yerler düzeltilir.
- Windows sürümü gerçek bir Windows bilgisayarda denenir.

Bitti sayılır: oyun itch.io'da açılır, Chrome ve Firefox'ta oynanır, performans sınırı tutar.

## Çalışma kuralları

- İşler sırayla yapılır. Bir adım bitmeden sonraki başlamaz.
- Her adımda ilgili test yazılır, bütün testler geçer ve oyunun ekran görüntüsüne bakılır.
- Her adımda hem Mobile hem Compatibility çizicisiyle görüntü ve FPS kontrol edilir.
- Oyun içi metin İngilizcedir.
- Yeni bağımlılık ve kullanılmayan dosya eklenmez.

## Riskler

- **Tarayıcı sürümü denenmedi.** Godot tarayıcıda yalnızca Compatibility çizicisiyle çalışır. C++ eklentisinin iş parçacıklarıyla Chrome dışında sorun çıkardığına dair eski (2023) bir kayıt var. Kullanıcı erken deneme istemedi, risk 6. adımda görülecek.
- **Yedek yok.** Godot sürümü git'te değil ve yalnızca bu bilgisayarda. Tek kopya aynı diskteki `backups/godot-final.tgz` dosyasıdır (16 Aralık).
- **Süspansiyon dengeyi bozabilir.** Kalkış, iniş ve hover her başlangıçta yeniden denenir.

## Varsayımlar

Kullanıcıya ayrıca sorulmadı, yanlışsa değiştirilir:

- New Flight'taki yardımlar (Assist, Level, Damp, Auto brake) bugünkü gibi kapalı gelir ve kaldırılmaz.
- Sınırlı mühimmat ve güvertede ikmal gerçekçilik hedefinin parçasıdır.
- Arızalar, checklist sayfaları, kayıtlı uçuş, eğitim, hedefler ve görevler bu planda yoktur.
