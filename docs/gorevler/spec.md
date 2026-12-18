# VX-35 · Görev uçuşları ve yaşayan dünya

**Durum** — Godot V10 için ürün şartnamesi. Bu belge hedeflenen davranışları tanımlar. Uygulama ve test sonuçları ayrıca kaydedilir.

## Problem Statement

Pilot bugün bir başlangıç noktası seçip uçabiliyor. Brifing bir hedef önerse de oyun farklı şehirlerdeki aşamaları, hedeflerin sonucunu ve başka bir üsse güvenli dönüşü tek görev olarak izlemiyor. NAV üzerinde görünen uzak pistler gemiler gibi seçilemiyor. Bu yüzden pilotun büyük dünyada uçuş planlaması, rotasını değiştirmesi ve inişten sonra aynı dünyada devam etmesi zor.

## Solution

Pilot ister serbest uçuşa çıkar, ister hazır bir operasyon seçer, ister yeni bir görev oluşturur. Brifingden itibaren aynı rota dünya haritasında ve kokpitte izlenir. Uçuş sırasında yerel hava, trafik ve telsiz bilgileri değişir. Pilot uygun bir dost üsse veya gemiye dönüp raporunu inceleyebilir, ikmal yapabilir ve ana menüye dönmeden yeni göreve çıkabilir.

**Örnek uçuş · Black Horizon** — Pilot A üssünden kalkar. İki farklı kurgusal şehirde belirlenmiş askerî tesislerle ilgili görev aşamalarını tamamlar. Dönüş sırasında A kapanır. Pilot brifingde seçtiği B yerine uygun bir dost C üssüne iner. Rapor iki hedefin tamamlandığını, uçağın kurtarıldığını ve gerçek iniş yerinin C olduğunu gösterir. Üs değişikliği puan kaybettirmez.

## User Stories

### Hazırlık ve seyir

1. As a pilot, I want to choose free flight, a written operation or a dynamic mission, so that I can decide how structured my flight will be.
2. As a pilot, I want a briefing with estimated duration, weather and friendly forces, so that I can choose a flight that fits my session.
3. As a pilot, I want to select departure, planned recovery and alternate airfields separately, so that I can plan a one-way sortie.
4. As a pilot, I want to choose fuel and a finite loadout, so that my preparation affects the flight.
5. As a pilot, I want to inspect runway dimensions, availability and ownership, so that I can select a suitable destination.
6. As a pilot, I want to zoom and pan across borders, cities, mission areas and weather, so that I can understand the route.
7. As a pilot, I want to add, move and remove waypoints, so that I can revise the plan in flight.
8. As a pilot, I want NAV and the world map to agree on route, distance and remaining time, so that I can fly from the cockpit.
9. As a pilot, I want existing mouse flight and cockpit map controls to remain accessible, so that opening a map never unexpectedly changes control mode.

### Dünya ve görevler

10. As a pilot, I want missions spanning multiple cities, so that the large world matters during a typical 10–20 minute session.
11. As a pilot, I want to identify designated fictional military objectives through cockpit sensors, so that I can distinguish each objective from its surrounding city.
12. As a pilot, I want the aircraft to track remaining stores and confirmed results separately, so that a release alone never counts as success.
13. As a pilot, I want airborne and ground threats to vary by mission, so that encounters remain uncertain.
14. As a pilot, I want a confirmed hostile hit to end the flight and open the report, so that I understand the outcome.
15. As a pilot, I want wingmen, patrols, airborne controllers, tankers and ships to be present where relevant, so that I can recognise friendly activity.
16. As a pilot, I want mission updates, cancellation notices and optional requests for help, so that I can react to changes in flight.
17. As a free-flight pilot, I want independent aircraft, ships and patrols, so that the world stays active without a mission.
18. As a pilot, I want distinctive fictional countries, independent cities and landmarks, so that I can recognise regions visually.
19. As a pilot, I want local rain, snow, fog, storms, wind and turbulence, so that conditions may differ between departure and arrival.
20. As a pilot, I want recognisable runway numbers, approach lights and taxiways, so that I can find the correct surface by day or night.
21. As a pilot, I want flight deck and runway markings to match the actual landing surface, so that a visually valid touchdown is judged consistently.
22. As a pilot, I want cockpit Flood to start at minimum and remain adjustable, so that I can control night lighting.

### İletişim, dönüş ve süreklilik

23. As a pilot, I want distinct English voices for different stations, so that I can tell who is speaking.
24. As a pilot, I want to reply through a radio menu, so that I can take part in the conversation.
25. As a pilot, I want adjustable background traffic tied to my frequency and region, so that routine chatter does not drown out my calls.
26. As a pilot, I want optional taxi, takeoff, holding, landing and parking instructions, so that I can choose how much procedure to follow.
27. As a pilot, I want to divert to any suitable friendly base or carrier, so that a closed home runway does not force a failed mission.
28. As a pilot, I want emergency civilian landings recorded separately, so that the report reflects where I actually landed.
29. As a pilot, I want a landing report with touchdown speed, descent rate and accuracy, so that I can improve my next landing.
30. As a pilot, I want objective completion and aircraft recovery reported independently, so that completed objectives remain visible after aircraft loss.
31. As a pilot, I want to taxi, shut down, refuel, replenish stores and accept another mission, so that I can keep flying from my current base.
32. As a returning pilot, I want my aircraft, fuel, mission and persistent world changes restored, so that I can continue the same flight after closing the game.
33. As a desktop player, I want the current visual style and smooth regional transitions, so that new scenery does not compromise flight controls.
34. As a web player, I want a lighter presentation with consistent flight outcomes, so that I can complete the same core scenarios in a browser.

## Implementation Decisions

### Ortak dünya ve harita

- Meydanın adı, kimliği, konumu, tarafı ve kullanılabilirliği harita, NAV, brifing, dünya ve görev raporunda tutarlı olmalı. Aynı adı taşıyan iki şehir ayrı seçilebilmeli.
- Pist geometrisi eşik konumları, yön, yükseklik ve kullanılabilir genişlik üzerinden tanımlanmalı. Görüntü, zemin teması ve harita bu ortak ölçüleri kullanmalı. Taksi yolu, apron ve pist birbirinden ayırt edilmeli.
- Önemli bölgeler özel tasarım ile prosedürel araziyi birleştirir. Bölge geçişi görev durumunu, meydan kimliğini veya kalıcı dünya değişikliklerini sıfırlamaz.
- Dünya haritası için M istendi. V10'da M fareyle uçuşu değiştirir, F3 orta ekranı NAV sayfasına geçirir. Öneri, ilk aşamada ana menüden World Map erişimi sağlamak ve mevcut kısayolları korumaktır. M yeniden atanırsa fareyle uçuşa erişim ve Controls metni birlikte güncellenir.
- Yeni uçuşun Flood seviyesi minimumdur. Pilot uçuş sırasında yükseltebilir. Kayıtlı uçuşu sürdürme ile yeni uçuş başlatma ayrı davranışlardır.

### Görev ve değerlendirme

- Hazır ve dinamik görevler aynı sonuç kurallarını kullanır. Olağan süre 10–20 dakikadır. Tahmin rota ve uçuş aşamalarından gelir. Süre dolması tek başına başarısızlık yaratmaz.
- Brifingdeki alternatif meydan bir öneridir. Dönüşte pilotun seçebileceği uygun dost meydanlarını sınırlamaz. Kapanan bir meydan haritada ve telsiz mesajında aynı durumu göstermelidir.
- Görev aşamasının sonucu, kalan mühimmat ve uçağın akıbeti ayrı izlenir. Düşman isabeti uçuşu bir kez bitirir. Başarıyla tamamlanmış aşamalar korunur.
- İniş raporu temas anındaki değerleri kullanır. Taksi sırasında hızın düşmesi rapordaki temas hızını değiştirmez. Görev raporu süre, mesafe, kalan yakıt, hedefler, uçak durumu, gerçek iniş yeri ve varsa iniş raporunu içerir.

| Durum | Beklenen sonuç |
| --- | --- |
| Tüm zorunlu hedefler tamamlandı, uygun dost üsse veya gemiye güvenli iniş | Tam başarı. Kalkış ve iniş üsleri farklı olabilir. |
| Tüm hedefler tamamlandı, uçak dönüşte kaybedildi | Kısmi başarı. Uçak kaybı ve tamamlanan hedefler birlikte görünür. |
| Sivil meydana acil iniş | Acil iniş ayrı kaydedilir. Nihai başarı derecesi açık karardır. |
| Görev iptal edildi veya hedeflerin bir kısmı tamamlandı | Gerçekleşen aşamalar korunur. Nihai derece açık karardır. |

### İletişim, kayıt ve performans

- İlk sürümün tüm oyuncu metinleri ve telsiz konuşmaları İngilizcedir. Yerel müzik radyosu ile görev telsizi birbirinden bağımsız yönetilir.
- Telsiz akışı istasyona, bölgeye ve frekansa göre değişir. Görev çağrılarına arka plan konuşmalarından önce yer verilir. Basitleştirilmiş kullanımda zorunlu kule yanıtı ilerlemeyi kilitlemez.
- Kayıtlı uçuş, uçağın durumunu, etkin görevi, rotayı ve dünyadaki kalıcı değişiklikleri birlikte geri yükler. Yeni göreve geçiş konumu veya ikmal sonucunu sıfırlamaz.
- Mevcut görsel stil korunur. Masaüstünde tam deneyim, web sürümünde daha seyrek uzak trafik ve düşük çevre ayrıntısı hedeflenir. Yakındaki iniş yüzeyleri ve görev sonuçları aynı kalır.

## Testing Decisions

Birincil kabul testi pilotun ana menüden başlattığı ve farklı bir üste bitirdiği uçuştur. Aynı senaryonun alternatif sonuçları, mevcut Godot uçuş, dünya, kokpit, hava, mühimmat ve uzun uçuş testleriyle sınanır. Testler ekrandaki değerleri, uçuş sonucunu ve kaydı doğrular. Özel fonksiyonların çağrı sırasına bağlanmaz.

Görsel değişiklikler aynı kamera, hava, donanım ve kalite ayarlarında karşılaştırılır. Performans değerlendirmesi ortalama FPS, en yavaş yüzde birlik kareler ve p99 kare süresini birlikte içerir. Başsız testler görüntü veya FPS kanıtı sayılmaz.

## Out of Scope

Ayrıntılı hasar modeli, kariyer, rütbe ilerlemesi, replay ve ilk sürümde çoklu dil desteği kapsam dışındadır. Mevcut görsel stili değiştirecek kapsamlı bir grafik yenilemesi planlanmamıştır.

## Further Notes

Başlangıç modu tercihi yanıtlanmadı. Mevcut başlangıç seçenekleri korunur. Ülke ve şehir sayıları ile örnek operasyon adları tasarım örnekleridir. Bunlar için sabit adet veya teslim tarihi belirlenmedi.
