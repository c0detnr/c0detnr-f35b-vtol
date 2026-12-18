# Önerilen iş paylaşımı

[Tasarım özeti](../gorev-ucuslari.md) · [Şartname](spec.md) · [Kabul testleri](kabul-testleri.md)

Kullanıcı görsel etkisi yüksek, büyük veya teknik açıdan zor işleri Codex'e ayırdı. Kalan işleri Opus 5.5 ile yürütmeyi planlıyor. Aşağıdaki dağılım bir öneridir. İşlerin tamamlandığı veya başka bir araca gönderildiği anlamına gelmez.

## İlk teslim önerisi

Körfez ile yeni bir dost meydan arasında uçulabilen, iki ucunda da iniş yapılabilen bir rota kur. Önce gündüz ve gece görünümünü, temas yüzeyini, NAV konumunu ve performansı doğrula. Aynı ölçüleri kullanan yeni meydanlar daha sonra eklenebilir. Tam görev sisteminin bitmesi bu uçuşu denemek için önkoşul değildir.

### Codex

| İş | Beklenen çıktı | Doğrulama |
| --- | --- | --- |
| Meydanlar ve pistler | Pist, taksi yolu, apron, yaklaşma ışıkları, hangar ve kule. Görüntü ile temas yüzeyinin ortak geometrisi | T01, T02, T03 |
| Bölge geçişleri ve çevre | Ayırt edilebilir şehirler, kıyılar ve bitki örtüsü. Uzak ayrıntının kademeli yüklenmesi | T03, T10 |
| Kokpit ve NAV | Flood minimumu, yeni meydanların doğru konumu, harita ve NAV arasında ortak rota | T01, T04 |
| Dünya simülasyonu | Bölgesel hava, trafik, dost ve düşman uçaklarının davranışları, uzaktaki hareketlerin daha düşük sıklıkla güncellenmesi | T05, T08, T10 |
| Görev ve kayıt kuralları | Hazır ve dinamik görevlerin ortak sonuçları, sınırlı mühimmat, uçuşa kaldığı yerden devam etme | T05, T06, T07 |

### Opus 5.5

| İş | Beklenen çıktı | Doğrulama |
| --- | --- | --- |
| İngilizce menüler | Ana menü seçenekleri, mevcut başlangıçlara erişim, ayarlar ve kontrol açıklamaları | T01, T04 |
| Brifing ve görev içeriği | İngilizce operasyon metinleri, seçim ekranları, değişiklik ve iptal mesajları | T05, T06 |
| Telsiz ve kule | İstasyonlara göre İngilizce sesler, yanıt menüsü, trafik yoğunluğu ve isteğe bağlı izin akışı | T08, T09 |
| Rapor ve yer hizmetleri | İniş ve görev raporları, ikmal ve sonraki görevi seçme ekranları | T05, T06, T07 |
| Platform kontrolü | Windows, Linux ve web paketlerinde aynı örnek uçuşun sonuçları ve ölçüm kayıtları | T10 |

## İki tarafın paylaşacağı veriler

| Konu | Sağlanacak bilgiler | Kullanım |
| --- | --- | --- |
| Meydan | Kalıcı kimlik, görünen ad, taraf, tür, açık veya kapalı oluşu, pistler ve hizmetler | Harita, brifing, kule ve dönüş kararı |
| Pist | İki eşik konumu, yön, yükseklik, kullanılabilir uzunluk ve genişlik | Görüntü, zemin, yaklaşma ve iniş raporu |
| Uçuş planı | Kalkış, planlanan dönüş, alternatif, sıralı rota noktaları, etkin nokta, mesafe ve süre | Brifing, dünya haritası ve NAV |
| Görev | Görev kimliği, aşamaların durumu, olaylar, kalan yük, uçak durumu ve gerçek iniş yeri | Telsiz, kayıt ve görev raporu |
| İniş | Temas anı, meydan veya gemi, pist ya da güverte, hız, alçalma ve hedefe göre sapma | İniş raporu ve görev değerlendirmesi |

Meydanlar adlarıyla eşleştirilmemeli. Mevcut dünyada aynı adlı şehirler var. Dünya konumu kalıcı olmalı. Görüntüleme sırasında yerel koordinatların yeniden merkezlenmesi kayıtları veya rota noktalarını taşımamalı.

## Mevcut durum ve açık kararlar

- V10 şehir pistleri aynı 2.780 × 78 m ölçüsünü kullanıyor. Yeni tiplerin hedef ölçüleri [tasarım özetinde](../gorev-ucuslari.md) yer alır. Boya çizgilerini değiştirmek tek başına iniş yüzeyini değiştirmez.
- NAV haritası şehir pistlerini gösteriyor. Seçilebilir seyir hedefleri şu anda beş gemiyle sınırlı. Kapsama alanının dışındaki bir meydana yön gösterebilmek gerekli.
- Başlangıç modu kararı verilmedi. Mevcut seçenekler korunmalı. M tuşu için dünya haritası ile fareyle uçuş arasındaki çakışma çözülmeli. F3 kokpitin NAV sayfasını açmaya devam etmeli.
- Sivil acil inişin, iptalin ve eksik hedeflerin nihai derecesi açık. Arayüz bunlar için uydurma puan göstermemeli.
- Telsiz kayıtlarının üretim yöntemi kesinleşmedi. Dağıtım izni, kaynak ve ses örnekleri doğrulanmadan ücretli üretim veya yayımlama yapılmamalı.
- Önceki sürüm numaraları ve tarihler teslim taahhüdü değildir. Bu plan oyun kodunun değiştirildiğini göstermez.
