# itch.io'da yayınlama · V7

Oyunda değişiklik yaptıysan önce `node legacy/tests-v7.cjs`, ardından `itch/build.sh` çalıştır. Paket `legacy/v7.html` dosyasından üretilir.

Yeni sayfa için https://itch.io/game/new adresini aç. Önceki sürümün sayfası varsa yenisini açma: sayfanı düzenle, eski zip'i silip yenisini yükle ve aşağıdaki alanları güncelle.

| Alan | Değer |
| --- | --- |
| Title | F35 VTOL |
| Short description | Fly a jump jet over cities and sea. Land on carriers, roads and rooftops. Plays in your browser. |
| Classification | Games |
| Kind of project | HTML |
| Uploads | `f35-vtol-v7-web.zip`, ardından "This file will be played in the browser" kutusunu işaretle |
| Embed options | Embed in page, 1280 × 720 |
| Frame options | Yalnızca "Fullscreen button" açık. "Mobile friendly" ve "SharedArrayBuffer" kapalı |
| Description | Editörü HTML görünümüne al, `page.html` içeriğini yapıştır |
| Genre | Simulation |
| Tags | flight, 3d, vtol, aircraft, singleplayer, threejs, open-world |
| Cover image | `images/cover.png` |
| Screenshots | `images/screenshot-1.jpg` … `screenshot-8.jpg` |
| Visibility | Önce Draft. Sayfada deneyip Public yap |

Kaydettikten sonra Edit theme: BG `#101A24`, BG2 `#172532`, Text `#E6EDF0`, Link `#FFC458`, Banner `images/banner.png`.

itch.io içeriğin nasıl üretildiğini (yapay zekâ kullanımı) da sorar. Bunu kendi üretim sürecine göre yanıtla.

Draft sayfasında dene: oyuna tıkla (ses gelmeli), L ve ok tuşları, F4, R → K, tam ekran düğmesi.

## V7 devlog metni

**F35 VTOL V7: a camera under the nose**

- New EOTS camera (F4) with zoom, stabilization, night vision and two thermal-style filters
- It works on any cockpit display or in full view

V3 paketinin metinleri ve görselleri `backups/itch-v3/` içindedir.
