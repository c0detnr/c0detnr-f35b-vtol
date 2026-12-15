# itch.io'da yayınlama · V9.1

Oyunda değişiklik yaptıysan önce `node tests/game.test.cjs`, ardından `sh itch/build.sh` çalıştır. Paket `v91.html` dosyasından üretilir ve `index.html` adıyla girer.

Görselleri yenilemek için `python tools/itch_shots.py` çalıştır (Chrome ve Python Playwright gerekir, ekran kartıyla görünür bir pencere açar). Tek kare için adını ver: `python tools/itch_shots.py cover screenshot-3`.

Yeni sayfa için https://itch.io/game/new adresini aç. Önceki sürümün sayfası varsa yenisini açma: sayfanı düzenle, eski zip'i silip yenisini yükle ve aşağıdaki alanları güncelle.

| Alan | Değer |
| --- | --- |
| Title | c0detnr Flight Systems |
| Short description | Fly a jump jet over islands, snow and cities. Land on carriers, pads and rooftops. Plays in your browser. |
| Classification | Games |
| Kind of project | HTML |
| Uploads | `f35-vtol-v91-web.zip`, ardından "This file will be played in the browser" kutusunu işaretle |
| Embed options | Embed in page, 1280 × 720 |
| Frame options | Yalnızca "Fullscreen button" açık. "Mobile friendly" ve "SharedArrayBuffer" kapalı |
| Description | Editörü HTML görünümüne al, `page.html` içeriğini yapıştır. Sonra metindeki her resmi editörün resim düğmesiyle `images/` içindeki aynı dosyayla değiştir; itch yerel yolları göremez |
| Genre | Simulation |
| Tags | flight, 3d, vtol, aircraft, singleplayer, threejs, open-world |
| Cover image | `images/cover.png` (1260 × 1000, 630 × 500 oranında) |
| Screenshots | `images/screenshot-1.jpg` … `screenshot-8.jpg` |
| Visibility | Önce Draft. Sayfada deneyip Public yap |

Kaydettikten sonra Edit theme: BG `#101A24`, BG2 `#172532`, Text `#E6EDF0`, Link `#FFC458`, Banner `images/banner.png` (1920 × 480).

itch.io içeriğin nasıl üretildiğini (yapay zekâ kullanımı) da sorar. Bunu kendi üretim sürecine göre yanıtla.

Draft sayfasında dene: oyuna tıkla (ses gelmeli), K → V → P → W ile kalkış, 1/2/3/4 kameralar, Q grafik ayarı, tam ekran düğmesi.

## V9.1 devlog metni

**c0detnr Flight Systems V9.1: Performance Edition**

- Graphics adjust themselves to keep the flight smooth. Press Q to lock LOW, MED or HIGH
- New screenshots from the islands, snowfields, the canyon, the city and the cockpit
- F2 shows an FPS counter

V7 sayfasının metni ve görselleri git geçmişindedir (`git show HEAD:itch/page.html`).
