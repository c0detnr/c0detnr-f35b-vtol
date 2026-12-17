# V9.1 port denetimi

`node godot/tools/golden_parity.cjs /path/to/REF` (VX35 kokpiti için REF depo köküdür), tarayıcı sayfasını kendi Node harness’iyle yükleyip `tests/golden/parity.json` verisini üretir. Godot testi gerçek `main.tscn` sahnesini açar. Klavye, menü ve fare olaylarını viewport’a gönderir. Fiziksel kumandaların tıklamaları `cockpit_test.gd` içinde, kokpit ışın testiyle sınanır. MFD’de çizilen dokunma bölgelerini kullanır. Altın veride tarayıcı tarafındaki fare eylemlerine semantik hedef verilir. Godot tarafında hedefi gerçek olay ve sahne belirler.

- 49 yardım satırı, 70 klavye senaryosu, 14 menüden başlangıç, 17 kamera görünümü, 73 fiziksel kumanda komutu ve 654 MFD bölgesi karşılaştırılır. Tam ekran EOTS kumandaları ve Pulse’un tuşları, fare düğmeleri, zaman sınırı ve yeniden başlatması ayrıca sınanır.
- `cockpit_test.gd` VX35’in 77 tıklama hedefini (aynı komutu taşıyan ikizler dahil) ekrandaki noktasından gerçek fare olayıyla dener. Kapaklı anahtarları, tekerlekle dönen kumandaları, orta tıkla yakın bakışı ve yalnızca kokpit düğmeleriyle soğuk başlatmayı da kapsar. Parçaların, ibrelerin, ellerin ve HUD’ın yerini `node godot/tools/golden_cockpit.cjs` ile web’deki VX35’ten alınan `cockpit.json` ile karşılaştırır.
- Menü testi ve gerçek sahne senaryoları ayar kaydını, hava seçeneklerini, kaza menüsünü, yeniden başlatmayı ve yerel radyoda oynatma ile duraklatmayı kapsar. Quick start, servis ve hover için zaman örnekleri alınır. Referansın `sound()` çağrıları karşılık gelen oynatıcı klipleriyle karşılaştırılır.
- `endurance_test.gd` 200 km civarında 600 saniye askıda uçuş çalıştırır. Düğüm ve motor nesnesi sayısını, Godot statik belleğini, origin kaydırmasında uçak, kamera, kabin, efekt ve yerel trafik koordinatlarını ölçer. GPU belleği ve hareketli raster görüntü bu ölçümün dışında kalır.

## Düzeltilenler

- **Uçuş önizlemeleri:** Ana menüden çıkarken bekleyen 14 yükleme isteği teslim alınmadığında ObjectDB uyarısı oluşuyordu. İstekler kapanışta tüketiliyor. Headless modda eşzamanlı doku oluşturma atlanıyor.
- **Ses kapanışı:** 21 döngüsel WAV ve oynatma nesneleri kapanışa sarkıyordu. Kapanış aktif oynatıcıları durduruyor, geç tetiklenen efektleri engelliyor ve Godot 4.7’nin ses karıştırıcısının oynatma nesnelerini bırakmasını bekliyor. [Godot ses kapanışı düzeltmesi](https://github.com/godotengine/godot/pull/122742)
- **EOTS fare hedefleri:** Tam ekran EOTS veya Pulse kapanırken önceki katmanın tıklama bölgeleri bir sonraki çizime kadar etkin kalabiliyordu. Geçiş, bölgeleri ve hover durumunu temizliyor.
- **Kontrol listesi:** Park freni çekiliyken START CHECK satırı sürekli WAIT gösteriyor ve tıklama alamıyordu. Godot’ta satır SET gösteriyor ve freni bırakıyor. Bu davranış referanstaki hatadan bilinçli olarak ayrılıyor.
- **Eski kod:** Menüye taşınmış desk ve pause komutlarının kullanılmayan dalları, eskortun desk kontrolü ve overlay’in kullanılmayan dial aktarımı kaldırıldı. İstenen `drawMenu` işlevi başlangıçtaki overlay dosyasında zaten yoktu. Kamera testindeki eski 23 km beklentisi sahnenin 385 km değeriyle güncellendi.
- **Parmak hedefi:** Ana ekrandaki bir düğmeye uzanan el, ekran yerine listedeki ilk kumandaya (harita ölçeği) gidiyordu. Artık ekrana gidiyor.

## Kalan farklar ve dosya sahiplerine notlar

- Ana ekranın derinliği yalnızca Godot’tadır, web’deki VX35 ekranı düzdür. HUD yazıları web’de camla birlikte kayar, Godot’ta sonsuzda durur; baş dönüşü küçük bir gecikmeyle izler. Her lamba kendi anahtarını gösterir, web’de hepsi güçle birlikte yanar. STR tuşu da sayfası açıkken yanar.
- Tarayıcı radyosundaki MP4 video, videodan ekrana odaklanma bölgesi ve video oynatma konumu masaüstünde mevcut ses yoluyla eşlenmiyor. Yerel WAV oynatma sınandı. Referans dokümanındaki eski F5/F6 yerine çalışan V9.1 tuş tablosundaki Shift+I/Shift+G esas alındı. Her iki sürümde rastgele Failure seçimi kapalı.
- `src/aircraft/effects.gd` içindeki `touchdown()`, aktif tekerlek izini güncellerken yerel ucu eski `marks.position` ile hesaplıyor, ardından işaretin konumunu yeni origin’e alıyor. Kaydırma iz çizilirken gerçekleşirse iz bir kare boyunca origin kayması kadar uzayabilir.
- `src/world/environment.gd:63` Compatibility ile ekran alanı kenar yumuşatma uyarısı veriyor. Gizli OpenGL ekranında kokpit görüntüsü yine kaydedildi.
