# VX-35 görev uçuşları

Bu belge Godot V10 için kararlaştırılan tasarımı açıklar. Özelliklerin geliştirme durumunu göstermez.

| Belge | İçerik |
| --- | --- |
| [Teknik şartname](gorevler/spec.md) | Oyuncu beklentileri, sistem davranışları ve kapsam |
| [İş paylaşımı](gorevler/is-paylasimi.md) | Codex ve Opus 5.5 için önerilen sorumluluklar, bağımlılıklar ve açık kararlar |
| [Kabul testleri](gorevler/kabul-testleri.md) | Godot testleri, görsel karşılaştırma, performans ve uçtan uca görev |
| [Terimler](../GLOSSARY.md) | Görev, dönüş üssü, alternatif meydan ve raporlar |

## Hazırlık ve seyir

İlk sürümün arayüzü, brifingleri ve telsiz konuşmaları İngilizcedir. Diğer diller ve Türkçe altyazı sonraki aşamaya bırakılmıştır. Ana menüde Free Flight, Operations, Dynamic Mission, World Map, Resume Flight, Settings, About ve Exit bulunur.

Pilot kokpite geçmeden önce etkileşimli haritada brifingi, hava raporunu, dost birlikleri ve tahmini uçuş süresini inceler. Kalkış üssünü, alternatif meydanı, rota noktalarını, yakıt miktarını ve mühimmat yükünü seçer.

Dünya haritası kokpitin NAV ekranıyla aynı rotayı gösterir. Pilot haritayı yakınlaştırıp uzaklaştırabilir, meydan ve pist bilgilerini inceleyebilir, ülke sınırlarını, hava katmanını ve görev bölgelerini görebilir. Rota düzenlendiğinde kalan mesafe ve tahmini varış süresi güncellenir. İstenen M kısayolu mevcut fareyle uçuş komutuyla çakışıyor. Geçiş önerisi teknik şartnamede yer alır.

## Görev akışı

Pilot, önceden yazılmış bir operasyon veya dinamik olarak oluşturulan bir görev seçebilir. Tipik bir uçuş 10–20 dakika sürer. Süre tahmini brifingde gösterilir. Farklı şehirlerde birden fazla görev aşaması bulunabilir.

Pilot uçuşta kokpit ekranları ve sensörler üzerinden hedef seçer. Mühimmat sınırlıdır. Hava savunmaları ve yapay zekânın yönettiği düşman uçakları görev sırasında karşılaşılabilecek tehditlerdir. Ayrıntılı hasar sistemi gelene kadar düşman isabeti uçuşu sonlandırır ve görev raporunu açar.

Bazı uçuşlarda görev değişebilir, iptal edilebilir veya pilota ek bir görev teklif edilebilir. Hava nedeniyle meydan kapanması ve dost uçakların yardım çağrıları da olası gelişmelerdir.

Dost kuvvetler arasında kanat arkadaşları, devriyeler, erken ihbar ve kontrol uçakları, tankerler, gemiler ve hava üsleri bulunur. Telsiz menüsü pilotun yanıt vermesini sağlar. Kule, yer kontrolü, erken ihbar, kanat arkadaşı, komuta ve gemi kontrolü için ayırt edilebilir İngilizce sesler ve telsiz efektleri planlanır.

Pilot bulunduğu bölgeye ve dinlediği frekansa göre diğer uçakların telsiz konuşmalarını da duyar. Arka plandaki konuşmaların yoğunluğu ayarlanabilir.

## Dünya ve meydanlar

Serbest uçuşta da uçaklar kalkar, gemiler seyreder, devriyeler dolaşır ve hava değişir. Önemli şehirler, üsler ve doğal bölgeler özel olarak tasarlanır. Aradaki geniş araziler prosedürel olarak oluşturulur.

Kurgusal ülkelerin sınırları, dost ve düşman bölgeleri ile bağımsız şehirler haritada ayırt edilebilir. Arazi, mimari ve bitki örtüsü bölgeye göre değişir. Hava sistemi yereldir. Aynı uçuşta açık bir bölgeden yağmur, kar, sis veya fırtına görülen bir bölgeye geçilebilir. Rüzgâr, türbülans, bulutlar ve görüş mesafesi uçuşu etkiler.

Yeni meydanlar kokpit haritasından seçilebilir. Meydan türüne göre taksi yolları, pist numaraları, yaklaşma açısı ışıkları, gece aydınlatması, hangarlar, kule, park alanları, yer hizmetleri ve hareketli trafik kullanılır.

| Meydan türü | Oyunda hedeflenen pist ölçüsü |
| --- | --- |
| Küçük bölgesel | 1.500 × 30 m |
| Bölgesel | 2.200 × 45 m |
| Askerî üs | 3.000 × 45 m |
| Uluslararası | 3.600 × 60 m |
| Büyük uluslararası | 4.000 × 60 m |

## Dönüş ve değerlendirme

Pilot herhangi bir uygun dost üsse veya uçak gemisine dönebilir. Tek başına üs değişikliği başarı derecesini düşürmez. Sivil meydana acil iniş ayrıca değerlendirilir.

Pilot inişten sonra park alanına veya hangara taksi yapabilir, motoru kapatabilir, yakıt ve mühimmat ikmali yapabilir. Ana menüye dönmeden yeni görev alıp aynı meydandan tekrar kalkabilir.

İsteğe bağlı kule prosedürleri taksi, kalkış ve iniş izinlerini, dolu pist için beklemeyi ve park yönlendirmesini kapsar. Pilot basitleştirilmiş kullanımı seçebilir.

Kayıtlı uçuş uçağın konumunu, yakıtını, görevini ve dünyadaki kalıcı değişiklikleri içerir.

Görev raporu hedeflerin durumunu ve uçağın akıbetini ayrı ayrı gösterir. İki hedefi de tamamlayıp dönüşte uçağı kaybeden pilot kısmi başarı alır. Raporda süre, mesafe, kalan yakıt ve varsa iniş raporu yer alır. İniş raporu temas hızı, alçalma hızı ve iniş hassasiyetini içerir.

## Görüntü ve platformlar

Mevcut görsel stil ve yüksek kare hızı önceliklidir. Çevre iyileştirmeleri meydanların ayrıntılarına, bölgesel çeşitliliğe ve hareketli trafiğe odaklanır. Masaüstü tam deneyimi, tarayıcı ise daha hafif bir sürümü sunar.

Performans hedefleri Windows ve Linux için en az 60 FPS, web için 30–60 FPS ve düşük donanım için 30 FPS olarak belirlenmiştir. Uzaktaki trafik ve dünya simülasyonu yakındaki bölgelere göre daha seyrek güncellenir.

## Kapsam

Kokpit genel aydınlatması (Flood) en düşük seviyede başlar. Hasar sistemi sonraki aşamaya bırakılmıştır. Kariyer ve tekrar oynatma kapsam dışıdır.
