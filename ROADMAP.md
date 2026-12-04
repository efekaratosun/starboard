# Starboard Roadmap

Hedef: Starboard'ı sürekli güncellenen bir ürüne dönüştürmek ve App Store'da yayınlamak.

Başlangıç durumu (11 Kasım 2026): tek dosyalık (yaklaşık 9.000 satır) bir web uygulaması, veriler tarayıcıda `localStorage` içinde, site klasörü `starboard-site/` hazır ama yayında değil.

## Verilen kararlar (11 Kasım 2026)

- **Sıra:** önce web. Uygulama web'de denenip eksikleri giderilir, App Store en son gelir.
- **Pazar ve dil:** uluslararası. Çok dilli altyapı Faz 1'de kurulur, ilk ek dil İngilizce.
- **Gelir modeli:** eğilim tek seferlik ücretli; kesin karar en sona (Faz 4) bırakıldı.

## Verilen kararlar (12 Kasım 2026)

- **Hesap yok (ilk sürüm):** Starboard hesapsız çıkar, veriler cihazda kalır. Gerekçe: "veriler cihazında kalır" vaadi ve App Store'daki temiz gizlilik etiketi korunur; sunucu, maliyet ve bakım yükü olmaz; sağlık verisi özel nitelikli veri sayıldığı için KVKK/GDPR yükü doğmaz; Apple'ın hesap silme ve Apple ile Giriş kuralları gerekmez; kayıt ekranı kullanıcı kaybettirmez. Gelir modeli için hesap gerekmez (Apple'ın ödeme sistemi hesapsız çalışır). Telefon değişimi iCloud cihaz yedeği ve Ayarlar'daki dosyaya yedekle/geri yükle ile karşılanır. iCloud ile eşitleme seçenek değil: kural 5.1.3(ii) sağlık verisinin iCloud'da saklanmasını yasaklıyor. Yayından sonra kullanıcılar eşitleme isterse (şifreli eşitleme ya da isteğe bağlı hesap) yeniden değerlendirilir.
- **Yazı tipi uygulamaya gömülür:** Saira Google Fonts'tan değil uygulamanın içinden yüklenir; dışarıya istek gitmez, internetsiz de aynı görünür.
- **App Store gizlilik etiketi:** bugünkü haliyle "Veri Toplanmıyor". Barkod gelince Open Food Facts'e giden barkod numarası temkinli olarak "Arama Geçmişi – sizinle ilişkilendirilmez – izleme yok – amaç: uygulama işlevi" diye beyan edilir (Open Food Facts kayıtları ne kadar sakladığını belirtmiyor). HealthKit verisi cihazdan çıkmadığı için etikete girmez.
- **Yalnızca iPhone (13 Kasım 2026):** ilk sürüm iPad'i hedeflemez (TARGETED_DEVICE_FAMILY = 1); iPad ekran görüntüsü gerekmez. Apple Sağlık'a yazma izin metni "Starboard Apple Sağlık'a veri yazmaz" oldu (yalnızca okuma kararıyla uyumlu).
- **iCloud cihaz yedeği:** kayıt dosyası yedekte kalır; hesap olmadığı için telefon değişiminde verinin taşınmasının ana yolu bu. Kural 5.1.3(ii) uygulamanın kendisinin iCloud'a yazmasını hedefliyor gibi görünüyor ama metin ayrım yapmıyor; inceleme itiraz ederse dosya yedek dışına alınır.
- **Menü sadeleştirme (13 Kasım 2026 kararları):** antrenman ekranları sadeleşti, Bugün'e kısa yol geldi (1.10.0, yayınlanmadı). (1) Program alt sekmeleri "Bugün · Program"; "Nasıl yapılır" ayrı sekme olmaktan çıktı: hareketin yanındaki "nasıl" bağlantısı kalır, tüm hareket rehberine Program sekmesindeki aranabilir liste ile ulaşılır. (2) Program › Bugün tek kart: antrenman adı, ilerleme, salt okunur hareket listesi ve büyük "Antrenmanı başlat" / "Antrenman moduna dön"; set girişi yalnızca antrenman modunda (ek ağırlıklı tekrar alanı ve onaylı seti düzeltme oraya eklendi). (3) Kişisel rekor panosu Ben › Grafikler'e taşındı; yeni rekor kutlaması aynı. (4) Dinlenme günü tek kart: "Bugün dinlenme · Sıradaki: gün, antrenman" ve küçük "Serbest antrenman ekle" bağlantısı (serbest antrenman kartı bununla açılır); program kapalıyken de aynı sadelik. (5) Bugün ekranında saate ve güne göre tek kısa yol düğmesi: saat 05:00-22:00 arası kullanıcının öğün listesinin sırasına göre eşit dilimlenir ("<öğün> ekle" Beslenme › Günlüğüm'de o öğünün besin panelini açar); yapılmışsa sıradaki olası işe (günün antrenmanı: antrenman modunu açar) geçer, iş kalmadıysa düğme çıkmaz; geçmiş günde çıkmaz. Karar saf `shortcutPick()` işlevindedir ve testlidir. Beslenme ekranlarına dokunulmadı.

## Faz 0: Temel ✓

Amaç: projenin kalıcı bir evi ve canlı bir adresi olsun.

- [x] Projeyi kalıcı bir klasöre taşı
- [x] Git kur, yerel depoyu başlat
- [x] GitHub'da depo aç (sürüm geçmişi ve ileride iOS derlemesi için şart): github.com/efekaratosun/starboard
- [x] Siteyi yayınla; her değişiklik depodan otomatik yayına çıksın: efekaratosun.github.io/starboard
- [x] Artifact'teki verileri taşıma: gerek kalmadı, eski kayıtlar deneme amaçlıydı (12 Kasım 2026)

Bitti sayılır: Starboard herkese açık bir adreste çalışıyor ve bir değişiklik tek adımda yayına çıkıyor.

## Faz 1: Güncellenebilir kod tabanı ✓

Amaç: yeni özellik eklemek mevcut olanı bozmasın.

- [x] Tek dosyayı ayrı dosyalara böl: 3 stil, 37 kod dosyası (`starboard-site/css`, `starboard-site/js`; `js/lang` ve `js/vendor` hariç); ekran çıktısı eskisiyle birebir aynı
- [x] Otomatik testler (`tests/`): her gönderimde çalışır, testler kalırsa site yayınlanmaz
- [x] Hesaplamaları ekran kodundan ayır: ölçüm değerlendirmesi (`assess()`), görev durumu (`taskStatus()`, `goals.js`), grafik verisi (`chartData()`) ve haftalık özet (`weekStats()`) yalnızca sayı ve durum döndürür; ekran kodu bunları metne çevirir. Gün puanı, yıldızlar ve avatar doğrudan hesabı kullanır. Ekran çıktısı Türkçede eskisiyle birebir aynı
- [x] Çok dilli altyapı: `tx()` çeviri işlevi, dil seçimi (Ayarlar), dile göre tarih ve gün adları
- [x] Arayüz metinlerinin İngilizcesi: yaklaşık 1.100 metin çeviriye bağlandı, sözlükte 730 karşılık (`starboard-site/js/lang/en.js`)
- [x] Beslenme içeriğinin İngilizcesi: 320 besin adı, porsiyon ölçüleri, mikro besinler, hazır menüler ve tarifler (`starboard-site/js/lang/en-food.js`, 630 karşılık)
- [x] Antrenman içeriğinin İngilizcesi: 16 program, gün başlıkları, 90 hareketin rehberi (`starboard-site/js/lang/en-workout.js`). Antrenman satırları kodda ve kayıtlarda Türkçe kalır, yalnızca ekranda `exText()` ile çevrilir; böylece dil değişince kayıtlar ve rekorlar kopmaz
- [x] Kullanıcının kendi yazdığı görevler, tekrar eden görevler, öğün ve program adları yazıldığı dilde kalır; hazır öneriler kayıtta Türkçe durur ve ekranda çevrilir
- [x] Kalan arayüz parçaları: Bugün sayfası açıklamaları, grafik notları, rekor ve süre birimleri, ekran okuyucu etiketleri (47 yeni karşılık). Kayıtlı görev başlıkları kayıtta Türkçe kalır, ekranda çevrilir
- [x] Birimler: metrik (kg, cm, ml) ya da imperial (lb, ft·in, fl oz). Ayarlar'da ve ilk girişte seçilir; varsayılan tarayıcının bölgesinden (ABD imperial). Kayıt hep metrik kalır, çeviri yalnızca ekranda (`starboard-site/js/units.js`). İngilizcede ondalık ayırıcı nokta
- [x] İngilizcenin "beta" etiketi kalktı. Yeni kullanıcıda dil tarayıcıdan gelir (Türkçe değilse İngilizce); kaydı olan eski kullanıcı Türkçe kalır; karşılama ekranında dil bağlantısı var
- [x] Sürüm numarası (`APP_VERSION`, `storage.js`) ve değişiklik günlüğü (`CHANGELOG.md`)
- [x] Veri şeması sürümleme: `SCHEMA` ve `MIGRATIONS` (`storage.js`); açılışta ve yedek yüklerken kayıt güncel biçime taşınır
- [x] Test kapsamı genişledi: gün puanı, yıldızlar, haftalık yenileme, veri göçü, dil seçimi (`tests/tests.js` içinde 252 test bloğu)
- [x] Depolama anahtarı `starboard-state` oldu; eski adla duran kayıt ilk açılışta taşınır ve yedek olarak yerinde kalır

Bitti sayılır: testler geçiyor, eski bir yedek dosyası yeni sürümde sorunsuz açılıyor.

**Faz 1 tamamlandı (12 Kasım 2026).**

## Faz 2: Ürün geliştirme (sürekli)

Amaç: App Store'a çıkmaya değer bir ürün.

- [ ] Kullanırken görülen eksikleri `EKSIKLER.md` listesine yaz, önceliklendir (her düzeltme küçük sürümler halinde web'de yayınlanır)
- [x] Hareket animasyonları: "Nasıl yapılır" kartlarında Motion ile oynayan temsili çizgi figür (83 hareket, 78 animasyon)
- [ ] Birkaç gerçek kullanıcıyla web sürümünü dene, geri bildirim topla
- [x] İçeriğin uluslararası uyarlaması (1.6.0): mutfak seçimi (Türk / uluslararası), 42 besin, 17 tarif, 3 hazır menü (`foods-intl.js`); domuz eti yalnızca uluslararası mutfakta; helal ve koşer beslenme
- [x] Kayıtlı öğünler ve haftalık beslenme özeti (1.7.0)
- [x] Alışveriş listesi, dinlenme sayacı, "Neler yeni" penceresi (1.8.0)
- [x] Öğün önerileri denetlendi ve yeniden yazıldı (1.9.1): tabak kalıpları, porsiyon sınırları, her gün farklı menü; denetim [docs/OGUN-DENETIMI.md](docs/OGUN-DENETIMI.md)
- [x] Yazı tipi uygulamaya gömüldü (1.8.1, sonra Saira): `starboard-site/fonts/` altından yüklenir, Google Fonts isteği kalmadı
- [ ] İçerik genişletme (isteğe bağlı): ülkeye özgü ürünler, daha çok uluslararası tarif, alkollü içecekler (alkolün kalorisi ayrı hesap gerektirir)
- [x] Erişilebilirlik ve küçük ekran denetimi (1.5.2): 320–414 px'de taşma yok; kontrast AA; dokunma alanları en az 44 px yükseklik; etiketler ve ekran okuyucu bildirimleri. Denetim aracı `tools/a11y-audit.html`. Gerçek iPhone'da VoiceOver ve büyük yazı denemesi Faz 3'te
- [x] Haftanın takımyıldızı (1.11.0, 14 Kasım kararları): 9 gerçek takımyıldız şekli, hedef baştan belli (önce kazanılmamışlar), günün puanına göre parlaklık, yıldıza dokununca günün hedefleri, hafta şeridine dokununca açılan pencerede gökyüzü atlası, hafta kapanışı; seri aynı
- [ ] Faz 3'te gerçek cihazda: VoiceOver ile bütün akış, iOS büyük yazı boyutu (Dynamic Type), çentik ve ana ekran çubuğu çevresi. Adım adım liste: [GERCEK-CIHAZ-TESTI.md](docs/GERCEK-CIHAZ-TESTI.md#8-erişilebilirlik) (görünüm: [bölüm 7](docs/GERCEK-CIHAZ-TESTI.md#7-görünüm))

Bu faz diğerleriyle paralel yürür ve yayından sonra da sürer.

## Faz 3: iOS uygulaması

Amaç: web sitesini saran bir kabuk değil, gerçek bir iPhone uygulaması. Apple, yalnızca bir web sitesini gösteren uygulamaları reddediyor (kural 4.2), bu yüzden bu fazdaki yerel özellikler isteğe bağlı değil.

- [x] Capacitor ile iOS projesi (mevcut web kodu yeniden kullanılır): Faz 3 başlangıcında kuruldu
- [x] Kalıcı yerel depolama (iOS, web görünümündeki `localStorage` verisini silebilir): iOS'ta kalıcı depo eklendi
- [x] Bildirimler: su, uyku ve antrenman hatırlatmaları: saatleri ayarlanabilir (sabah tartısı ve günü kapat dahil)
- [x] Ortak iOS altyapısı: Türkçe/İngilizce izin metinleri (kamera, Apple Sağlık), yetki dosyası (App.entitlements, HealthKit dalı dolduracak), gizlilik bildirimi (PrivacyInfo.xcprivacy), derleme hattında denetimler
- [x] Apple Sağlık (HealthKit) bağlantısı: adım, uyku, kilo (`health.js`, testler; gerçek cihaz doğrulaması TestFlight bekliyor; deneme listesi: [GERCEK-CIHAZ-TESTI.md](docs/GERCEK-CIHAZ-TESTI.md#4-apple-sağlık))
- [ ] Apple Sağlık'ı gerçek iPhone'da dene (TestFlight): ilk bağlantı, hepsini reddetme, kısmi izin, izni Sağlık'tan geri alma, Watch olan ve olmayan telefon, saat dilimi değişimi, uçak modu, elle girilen değerin korunması, iPad, VoiceOver ile yeni bölüm. App ID'de HealthKit yeteneği açılmalı; simülatörde izin penceresi otomatik onaylanamıyor. Adım adım liste: [GERCEK-CIHAZ-TESTI.md](docs/GERCEK-CIHAZ-TESTI.md#4-apple-sağlık)
- [x] Barkod okuma (1.9.0, kod ve testler hazır; gerçek cihaz denemesi bekliyor, bkz. [GERCEK-CIHAZ-TESTI.md](docs/GERCEK-CIHAZ-TESTI.md#3-barkod)): paketli ürünün barkodu kamerayla okunur, besin değerleri Open Food Facts'ten (ücretsiz, açık veri) gelir ve kendi yiyeceklerine kaydedilir. Dışarıya yalnızca barkod numarası gider; web'de özellik gizli olduğu için oradaki "hiçbir yere gönderilmez" sözü aynen durur, iPhone'daki metinler ve `PrivacyInfo.xcprivacy` (Arama Geçmişi) güncellendi. Uygulamayı web sitesinden ayıran yerel özelliklerden biri olur (kural 4.2). Eklenti: `@capacitor/barcode-scanner` (Apple Vision, SPM uyumlu)
- [ ] Barkod okumayı gerçek iPhone'da dene (TestFlight): kamera izni, tarama, vazgeçme, izni reddetme, uçak modu, bulunamayan ürün, aynı barkodun ikinci kez okutulması, VoiceOver. Simülatörde kamera yok. Adım adım liste: [GERCEK-CIHAZ-TESTI.md](docs/GERCEK-CIHAZ-TESTI.md#3-barkod)
- [x] Dokunsal geri bildirim, güvenli alan ve karanlık mod ayarları: dokunsal geri bildirim, çentik payı; açık/koyu tema zaten vardı, iOS'ta durum çubuğu temaya uyar
- [ ] iPhone ana ekran widget'ı: bu haftanın takımyıldızı (TestFlight kurulunca)
- [x] Mac olmadan derleme: bulutta macOS derleme hattı (GitHub Actions veya Codemagic): simülatör derlemesi Intel macOS makinesine taşındı

Gerekenler: Apple Developer hesabı (yıllık 99 USD) ve test için bir iPhone.

Bitti sayılır: uygulama TestFlight üzerinden kendi telefonunda çalışıyor.

## Faz 4: App Store hazırlığı

- [ ] "Starboard" adının App Store'da uygunluğunu kontrol et
- [x] Gizlilik politikası (1.8.0): `starboard-site/privacy.html`, Türkçe ve İngilizce; uygulamada Ayarlar › Hakkında › Gizlilik
- [ ] Destek sayfası: şimdilik iletişim GitHub Issues üzerinden; App Store için ayrı bir destek adresi (e-posta ya da sayfa) gerekebilir
- [x] Sağlık içeriği (1.8.0): hesaplamaların kaynakları ve "tıbbi tavsiye değildir" uyarısı (kural 1.4.1); Ayarlar › Hakkında ve ilk girişin özeti
- [ ] App Store gizlilik beyanı ve HealthKit kullanım açıklamaları (App Store Connect'te barkod için "Arama Geçmişi – sizinle ilişkilendirilmez – izleme yok – uygulama işlevi" işaretlenir; `PrivacyInfo.xcprivacy` ile aynı. İnceleme notu: "Paketli herhangi bir ürünün barkodunu okutun, örnek: 3017620422003". Not: Open Food Facts'in gizlilik politikası ziyaret kayıtlarını (IP dahil) tuttuğunu yazıyor; 12 Kasım notundaki "ne kadar sakladığını belirtmiyor" kısmı bununla örtüşmüyor, beyan yine temkinli kalır.)
- [x] Kendi yiyeceklerini düzenleme ve silme ekranı (1.9.0): Beslenme › Bugün › Besin ekle › Kendi yiyeceklerim; web ve iPhone'da, barkodsuz yiyecekler de listede. Geçmiş günler bozulmaz (günlük kalemleri değerlerini kendi taşır)
- [ ] Simge, ekran görüntüleri, açıklama metni, anahtar kelimeler
- [ ] TestFlight hattı hazır (anahtarlar girilince çalışır): docs/TESTFLIGHT.md
- [ ] TestFlight ile dış test

## Faz 5: Yayın ve sonrası

- [ ] İncelemeye gönder, ret gelirse gerekçeyi gider ve yeniden gönder
- [ ] Yayın sonrası güncelleme düzeni: web'de dene, sonra App Store sürümü
- [ ] İsteğe bağlı: Google Play (aynı Capacitor projesinden, tek seferlik 25 USD)

## Açık kararlar

- Apple Developer hesabı ne zaman açılacak (Faz 3 başlamadan gerekli)
- Gelir modelinin kesinleşmesi (Faz 4'te; eğilim tek seferlik ücretli)
