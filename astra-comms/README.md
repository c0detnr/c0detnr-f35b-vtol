# ASTRA • English radio
Linux, Python 3.10+ ve libvorbis destekli FFmpeg gerekir. Ek Python paketi gerekmez.

Proje kökünde çalıştır

    python3 astra-comms/generate.py

Program yeni OpenRouter anahtarını terminalde gizli ister. OPENROUTER_API_KEY ayarlıysa onu kullanır. Anahtarı kaynak koda yazma. Geçerli kredi gerekir. Seçilen model google/gemini-2.5-pro-tts. Temiz çalıştırmada 40 bütün replik ve 17 değişken parçası için 57 ayrı ücretli ses isteği gönderir. Yalnızca replikler, ses seçimi ve yönetmen talimatları gönderilir. Bağlantı veya biçim hatasında otomatik ücretli tekrar yoktur.

- --check ile ücretsiz bağlantı ve model kontrolü
- --demo ile sekiz replik ve 17 parça (25 istek). Sonraki tam çalıştırmada kalan 32 kayıt üretilir.
- --offline ile ağ kullanmadan mevcut ham kayıtları yeniden işle.

output/reel.wav dinleme kopyasıdır. Bazı sözler alternatif kalkış ve hava durumu sahneleridir. output/reel.json repliklerin başlangıç saniyesini, rolünü ve süresini içerir. Oyunda kullanmak için her repliğin ayrı OGG dosyası vardır. Demo çıktısı demo.wav ve demo.json adını alır. Bu paket oyuna otomatik bağlanmaz.

Ham PCM kayıtlarını raw/ altında sakla. Metin veya ses değişirse yeni kayıt üretilir. Hatalı bir kaydı yenilemek için yalnızca ilgili raw dosyasını taşı ve tekrar çalıştır. Sessiz veya beklenenden uzun kayıt üretimi durdurur. Hatalı dosyayı FFplay ile dinleyebilirsin.

    ffplay -f s16le -ar 24000 -ch_layout mono raw/DOSYA.pcm

ASTRA-FX-test dosyaları yerel eSpeak NG ile yapılmış teknik denemedir. Bunlar OpenRouter kaydı değildir. Ayrı klasörde tut.


## Hibrit oynatma
Üretimden sonra output/reel.html dosyasını Chromium'da aç. Ayrı sunucu gerekmez. Demo için output/demo.html kullan. Sesler sayfanın içinde, API anahtarı sayfaya eklenmez. --fixed-only ile parçaları atla. --demo --fixed-only sadece sekiz istek yapar. Önceki sürüme göre oyunculuk yönergeleri değiştiği için eski telsiz kayıtları otomatik kullanılmaz.

Her sabit replik tek kayıttır. Cümle içi nefes ve vurgu modele bırakılır. Konuşmaların arasına oynatıcı 0,95–1,60 saniye ekler. WAV derlemesinde sahne geçişlerinde ek 0,85 saniye bulunur. Uçuş evreleri alternatifler içerir.

Değişkenler kontrolörün sesiyle okunur. Rakam arası 85–140 ms, ondalık noktasının çevresinde 180 ms, enlem ve boylam arasında 630 ms eklenir. Kayıttaki sessizlik nedeniyle gerçek aralık biraz daha uzun olabilir. Her rakamda ayrı mikrofon tıklaması yoktur.

radio.js içindeki AstraRadio, AudioContext ve kimlikten base64 OGG verisine eşleme alır. Aynı kanalda say('check'), number('007') ve coordinates(38.425,27.14) sırayla çalışır. Ondalık koordinatlar üç haneye yuvarlanır. Test için node astra-comms/test.cjs çalıştır.
