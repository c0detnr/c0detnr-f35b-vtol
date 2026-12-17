# c0detnr Flight Systems · Godot

F-35B uçuş simülatörünün Godot 4.7.2 ile çalışan masaüstü sürümü.

## Çalıştırma

Dağıtım ZIP’ini aç. Linux’ta `f35-astra.x86_64` dosyasını, Windows’ta `f35-astra.exe` dosyasını çalıştır. Paketteki `libastra` kütüphanesini çalıştırılabilir dosyayla aynı klasörde tut.

Linux’ta depo kökünden `./start-godot.sh` komutunu da kullanabilirsin. Betik önce dışa aktarılan Linux sürümünü arar, bulamazsa projeyi kurulu Godot ile çalıştırır. Kaynaktan ilk çalıştırma öncesinde depo kökünden varlıkları içe aktar.

```bash
godot --headless --path godot --import
./start-godot.sh
```

Tuşlar ve fare hareketleri için oyun menüsündeki **Controls** sayfasına bak. Uçuş ve kamera işlevleri için [kullanım kılavuzu](../docs/kullanim.md) tarayıcı sürümünü temel alır.

## Yerel radyo

`.ogg`, `.mp3` veya `.wav` dosyalarını uygulamanın veri dizinindeki `radio/` klasörüne ya da çalıştırılabilir dosyanın yanındaki `radio/` klasörüne koy. Oyun ilk açılışta veri dizinindeki klasörü oluşturur.

- Linux’ta `${XDG_DATA_HOME:-~/.local/share}/godot/app_userdata/c0detnr Flight Systems/radio/`
- Windows’ta `%APPDATA%\Godot\app_userdata\c0detnr Flight Systems\radio\`

Tarayıcı sürümünden kalan MP4 ve M4A dosyalarının sesini OGG’ye çevirmek için FFmpeg kurulu bir ortamda depo kökünden `./godot/tools/radio_convert.sh "/radyo/klasörü"` komutunu kullan. Betik kaynak dosyaları korur ve mevcut OGG dosyalarının üzerine yazmaz.

## Klasör yapısı

| Klasör | İçerik |
| --- | --- |
| `src/` | Uçuş simülasyonu, dünya, uçak, kokpit, arayüz ve ses |
| `assets/` | Modeller, dokular, yazı tipleri ve sesler |
| `native/` | C++ GDExtension ve `bin/` altındaki platform kütüphaneleri |
| `tests/` | Başsız testler ve karşılaştırma verileri |
| `tools/` | Varlık, radyo ve dağıtım betikleri |
| `export/` | Dışa aktarılan çalıştırılabilir dosyalar ve ZIP’ler |

## Native derleme

Arazi ve dünya üretimini yapan GDExtension’ı yeniden derlemek için Linux’ta Git, `uv` ve bir C++ derleyicisi gerekir. Betik sabitlenmiş `godot-cpp` sürümünü ve SCons’u hazırlar. Windows için çapraz derleme Zig kullanır. Depo kökünden çalıştır.

```bash
./godot/native/build.sh
./godot/native/build.sh --windows
```

## Testler

İçe aktarmadan sonra depo kökünden bütün başsız testleri veya tek bir testi çalıştırabilirsin.

```bash
./godot/tests/run_all.sh
godot --headless --audio-driver Dummy --path godot --script res://tests/flight_test.gd
```

## Dışa aktarma

Godot 4.7.2 sürüm şablonları, `zip` ve her iki platformun `native/bin/` kütüphaneleri gerekir. Linux’ta şablon dizini `${XDG_DATA_HOME:-~/.local/share}/godot/export_templates/4.7.2.stable/` altındadır.

```bash
./godot/tools/export.sh
```

Betik varlıkları içe aktarır ve gömülü PCK ile iki x86_64 sürüm üretir. Her ZIP, uygulamayı ve ona eşlik eden native kütüphaneyi içerir.

| Platform | Çalıştırılabilir dosya | ZIP |
| --- | --- | --- |
| Linux | `godot/export/linux/f35-astra.x86_64` | `godot/export/linux.zip` |
| Windows | `godot/export/windows/f35-astra.exe` | `godot/export/windows.zip` |

## Komut satırı seçenekleri

Oyun seçeneklerini `--` ayırıcısından sonra ver. Örnekler depo kökünden çalıştırılır.

```bash
./start-godot.sh -- --shot=/tmp/road.png --start=road --view=5 --after=1
./start-godot.sh -- --bench=10 --start=road --view=5 --quality=med
./start-godot.sh -- --tour
```

- `--shot=YOL` bir PNG kaydeder ve oyunu kapatır. `--after` simülasyon saniyesidir. Görüntü üreten bir ekran sürücüsü gerekir.
- `--bench=SANİYE` seçilen uçuşta kare sürelerini ölçer ve sonuçları terminale yazar.
- `--tour` birden fazla başlangıç noktası ve kameradan oluşan sabit rotada performans ölçer.

## Tarayıcı sürümünden bilinçli farklar

- Masaüstü sürümü Godot’un 3B çizicisini, tek bir 3B dünyayı ve uçağa bağlı kokpiti kullanır. Arazi üretimi Godot GDExtension içinde işçi iş parçacıklarında çalışır.
- Oyun ayarları tarayıcı deposu yerine uygulamanın veri dizinindeki `settings.cfg` dosyasına yazılır. Başlangıç ve kamera komut satırından seçilebilir.
- Radyo yerel ses dosyalarını çalar. MP4 kliplerindeki video görüntüsü masaüstü radyosunda gösterilmez.
