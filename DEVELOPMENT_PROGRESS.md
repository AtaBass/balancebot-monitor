# Geliştirme durumu

## 2026-11-11 — İzleme ekranını gerçek veri akışına uyarlama

- Otomatik model dönüşü, sürükleme, yön tuşları, görünümü sıfırlama ve animasyon kontrolleri kaldırıldı.
- Model yalnızca sağlayıcıdan gelen eğim/şarj bilgisiyle güncellenir; sürekli render yerine değişiklik olduğunda render edilir.
- Sabit örnek eğim, batarya, şarj ve grafik verileri kaldırıldı. Bağlantı yokken ölçüm gösterilmez; modelin nötr duruşunun ölçüm olmadığı belirtilir.
- İzleme ekranındaki testlere yönlendirme kartı kaldırıldı. Testler kendi sekmesinde kaldı.
- Ayarlardaki örnek veri ve animasyon anahtarları kaldırıldı. Simülasyon mimarisi korunur; etiket ileride yalnızca gerçek bir simülasyon sağlayıcısının verisi geldiğinde gösterilir.
- Donanım bağlantısı, sürekli simülasyon ve kamera kalibrasyonu henüz uygulanmadı. Native cihaz doğrulaması yapılmadı.

## Kamera kalibrasyonu — önerilen yaklaşım (henüz uygulanmadı)

1. Seçilen telefon kamerası, çözünürlük ve lens/zoom için boyutları bilinen dama veya ChArUco deseni farklı açılardan görüntülenir. Kamera iç parametreleri ve lens bozulması hesaplanır.
2. Telefon deney sırasında sabitlenir. Zemindeki ölçüsü bilinen referans işaretleriyle dünya koordinatları ve zemin dönüşümü tanımlanır.
3. Robot üzerindeki işaretin yerden yüksekliği ve gövdeye göre konumu hesaba katılır; gövde üzerindeki piksel hareketine doğrudan zemin dönüşümü uygulanmaz. Gerekirse kalibre kamera ve bilinen marker boyutuyla 3B poz kestirimi kullanılır.
4. Ölçüsü bilinen bağımsız mesafelerle doğrulama yapılır. Hata sınırları şartname ve deneylere göre belirlenir; bu aşamada zorunlu eşik uydurulmaz.
5. Kamera konumu değişirse zemin referansı yeniden kurulur; lens/zoom/çözünürlük değişirse ilgili kalibrasyon yeniden değerlendirilir. Geçerli kalibrasyon olmadan metre cinsinden ölçüm raporlanmaz.

Robot telemetrisindeki eğimin 3B modelde gösterilmesi kamera kalibrasyonuna bağlı değildir.

Kaynaklar: [OpenCV kalibrasyon](https://docs.opencv.org/doc/doxygen/html/d4/d94/tutorial_camera_calibration.html), [düzlemsel dönüşüm](https://github.com/opencv/opencv/blob/5.x/doc/tutorials/features/homography/homography.markdown).

## İzleme görünümü düzeltmesi

- Ekran başlıklarının altındaki açıklama metinleri ve robot türü alt başlığı kaldırıldı.
- Fare/dokunma ile yatay sürükleme ve sağ/sol okları geri getirildi. Bu kontrol yalnızca modelin inceleme açısını değiştirir, telemetri eğimini değiştirmez.
- Otomatik dönüş, sıfırlama ve örnek ölçümler geri eklenmedi.
- Pil gerilimi mevcut zorunlu telemetri sözleşmesinde bulunmadığı için eklenmedi.

## Bluetooth bağlantı sekmesi

- Ayarlar yerine Bağlantı sekmesi eklendi; eski /settings adresi /connection adresine yönlenir.
- Uygulama bilgileri ve sabit ayarlar dişli düğmesinden açılır.
- Bluetooth LE için cihaz alanı, gerçek telemetri özeti ve açıkça hedef olarak belirtilen 1 Hz / >2 saniye koşulları gösterilir.
- Tarama düğmesi açıklamasıyla devre dışıdır. Gerçek BLE sağlayıcısı, izin akışı, cihaz kimliği, servis/karakteristik UUID'leri ve paket protokolü henüz tanımlanmadı. Bu ekran başarılı bağlantı testi iddia etmez.
- Yeni bağımlılık veya sahte cihaz/telemetri eklenmedi.

## Bağlantı durum ayrıntıları

- Robot bağlantısı, veri alımı, son bildirilen hata, telefon Bluetooth durumu ve izin durumu ayrı gösterilir. Telefon durumu/izinler henüz sorgulanmadığından “Kontrol edilmedi” olarak belirtilir.
- Bluetooth özelliklerine cihaz adı/kimliği, RSSI, servis yapılandırması ve veri içeriği eklendi. Donanımdan gelmeyen bilgiler “Veri yok” olarak gösterilir.
- Batarya sekmesi eklenmedi; ayrı ekran ihtiyacı değerlendiriliyor.

## 2026-11-30 — Bluetooth LE'den Wi-Fi (WebSocket) geçişi

- Bağlantı sekmesi (`app/connection.tsx`) ve `Icon.tsx` Bluetooth LE yer tutucusundan ESP32 Wi-Fi WebSocket (`ws://192.168.4.1:81/telemetry`) bağlantı arayüzüne geçirildi.
- `WifiTelemetryProvider` (`src/services/telemetry/WifiTelemetryProvider.ts`) eklendi: salt okunur WebSocket bağlantısı, URL doğrulama (`ws://` / `wss://`), bağlantı zaman aşımı, otomatik yeniden bağlanma ve `isRobotTelemetry` doğrulaması uygular.
- `monitorStore` ve `wifiSession.ts` üzerinden `1 Hz` telemetri akışı ile `2 saniye` üzeri kesinti takibi (`freshness`) bağlandı; bağlantı kesildiğinde veya kesinti oluştuğunda arayüzde açıkça gösterilir.
- ESP32 tarafı için harici kütüphanesiz RFC 6455 WebSocket sunucusu (`Esp32WifiTelemetry.h`) eklendi; `CDTP_G84` SoftAP veya mevcut Wi-Fi arayüzü üzerinden `1 Hz` JSON (`timestamp`, `tiltAngleDeg`, `charging`, isteğe bağlı `batteryLevelPercent`) yayınlar.

## 2026-11-30 — Kamera izni isteme akışı

- `expo-camera` (~58.0.12) kuruldu ve [app.json](app.json) içine Türkçe kamera erişim açıklaması eklendi.
- [app/camera.tsx](app/camera.tsx) ekranı izin yoksa otomatik olarak kamera erişimi ister; reddedilirse yeniden isteme düğmesi, kalıcı olarak kapatıldıysa cihaz ayarlarını açma düğmesi ve izin verildiğinde canlı `CameraView` önizlemesi gösterir.

## 2026-12-07 — Açık şasi ve eklemli eldiven görselleştirmesi

- Robot, kullanıcı çizimine göre iki büyük mavi tekerlek, açık metal şasi ve üst taşıma bölmesiyle yeniden modellendi. Geometri temsili; fiziksel ölçüler henüz verilmedi.
- İzleme ekranına ayrı, eklemli 3B eldiven eklendi. Bilek ve parmak açıları için sunum sözleşmesi hazır; gerçek eldiven verisi veya hareket sınıflandırması bağlanmadı.
- Masaüstünde modeller yan yana, dar ekranlarda alt alta yerleşir. Her model bağımsız sürükleme ve yön düğmeleriyle incelenebilir. Otomatik veya sahte hareket yoktur.
- Robot gövdesi tekerlek mili etrafında eğilir; donanımın eğim işareti ve eksen eşlemesi fiziksel entegrasyonda doğrulanacaktır.
- TypeScript ve ESLint geçti; web export başarılı. Fiziksel cihaz ve tarayıcıda görsel çalışma bu değişiklik için doğrulanmadı.

## 2026-12-07 — Yatay eldiven modeli

- Eldivenin platformu kaldırıldı; nötr el formu yatay ve havada sabit duracak şekilde düzenlendi.
- Avuç, bilek ve başparmak geometrisi referanslara göre yumuşatıldı; dört parmak üç, başparmak iki bölümlü modellendi.
- Bilek dönüşü ile parmak bükülmesi ayrıdır. Parmak açıları isteğe bağlıdır; bilekteki IMU'nun parmak eklemlerini ölçtüğü varsayılmaz. Komut eşikleri veya sahte hareket eklenmedi.

## 2026-12-08 — Wi-Fi veri güvenilirliği

Branch: `fix/wifi-telemetry-reliability`.

- Güncel olmayan telemetri izleme/bağlantı ekranlarından ve 3D model girdilerinden çıkarılır. Yeniden bağlantıda eski örnekler temizlenir; yeni paket beklenir.
- WebSocket açıldıktan veya son geçerli paket alındıktan 2001 ms sonra veri yoksa soket kapatılır. Hatalı paketler süreyi uzatmaz. Varsayılan 2 saniye yeniden deneme gecikmesi korunur. Elle ayırma/dispose tüm zamanlayıcıları temizler.
- Bağlantı ekranına geçerli paket sayısı ve son en fazla 10 paket aralığından ölçülen Hz eklendi. İki geçerli örnek olmadan veya veri güncel değilken sıklık gösterilmez; sayaçlar bağlantı başına sıfırlanır. Bu ölçüm donanım uygunluk onayı değildir.
- Kesinti/yeniden bağlantı sırasında hata açıklaması izleme ekranında görünür; ilk geçerli pakette temizlenir.
- Regresyon testleri: sessiz soket, hatalı paket akışı, 1 Hz akışı, yeniden bağlantıda veri temizliği, zamanlayıcı temizliği ve 3D modele eski veri aktarılmaması.
- Gerçek robot/telefon, firmware paket uyumu ve arka plan çalışma davranışı henüz doğrulanmadı.

## 2026-12-16 — Robot-ESP32 veri sözleşmesi

Varsayılan kaynak 1 Hz GET /api oldu. Açılış süresi, z vektörü, motor ve sensör
verileri ayrıştırılıyor. Sabit akü değeri yok sayılıyor. Önerilen v2 /durum
ve WebSocket mesajları destekleniyor. Şarj, eldiven ve duruş alanları donanım
gönderdiğinde kullanılacak. Fiziksel doğrulama, eksen kalibrasyonu ve UDP kaydı
ayrı işler. Ayrıntılar docs/hardware-integration-contract.md dosyasında.

## 2026-12-16 — Numaralı oturumlar, robot, el ve kamera takibi

Her gerçek bağlantı ilk geçerli paketle ayrı kayıt açar. Yeniden bağlantı yeni
numara alır. Loglar sekmesinde başlığa dokunarak paketleri inceleyin.
El modeli sağlanan GLB dosyasını ve bilek yönelimini kullanır. Parmak iskeleti yoktur.

[BB-01](docs/BB-01.svg) işaretini %100 ölçekte yazdırın. Üç büyük kareden ikisinin
bulunduğu üst kenarı öne bakacak şekilde robotun üstünde, aks merkezinin üzerinde
sabitleyin. Telefonu tepeden dik bakacak şekilde sabitleyin. Kamera sekmesinde
beyaz boşluğu hariç tutarak ölçtüğünüz QR genişliğini mm cinsinden girin
(varsayılan 84 mm). Ölçümü başlatın. Turuncu çizgi ön yönü gösterir.

Web tarafında jsQR, mobilde Expo Camera QR tarayıcısı kullanılır. İşaret kaybı
(1,25 saniye), belirgin perspektif bozulması ve %15 üzeri boyut değişimi
ölçümü sıfırlar. Bunlar takip ayarlarıdır, görev geçme ölçütleri değildir.
Ölçüm işaret merkezinin düzlemsel hareketini yaklaşık verir. Lens bozulması,
robotun yerinde eğilmesi ve kamera hareketi düzeltilmez. Yeniden dengeleme
sınıflandırması ve gerçek parkur doğrulaması yapılmadı. Kamera yalnızca sekme
açıkken çalışır. Wi-Fi logları kamera gözlemlerinden bağımsızdır.

## 2026-12-22 · Robot-ESP32

- Added native RBT1 subscription, HTTP recovery-mode handling, per-session CSV pages and source-aware 3D pitch, yaw and wheel rotation. [Field checklist](docs/robot-wifi.md).
- Repacked 169,653 field rows from six CSVs and checked all 32 columns against the decoder. Tested the Swift socket logic on macOS loopback and the web UI with HTTP fixtures derived from real rows.
- Expo autolinking found both modules. Physical network routing, native builds, permission dialogs and actual sensor signs still require phone and ESP32 tests.

## İşaretsiz kamera takibi

- Kamera sekmesinde robotun koyu üst gövdesine dokunarak takibi başlatın. Açık renkli, düz bir zemin ve sabit, tepeden bakan kamera kullanın. Başlangıçta robotun önü ekranın üstüne bakmalı. Takip sırasında 180° yön belirsizliği önceki kareye göre çözülür.
- Görüntüdeki uzun kenar robotun enini temsil eder. Çerçeve doğruysa tekerlekler hariç gövde genişliğini mm olarak girerek ölçümü başlatın. Kalibrasyon tek ölçeklidir. Perspektif, gölge, benzer koyu nesneler, ilaç kutusunun gövdeyi örtmesi ve hızlı dönüşler hata kaynağıdır. Kareye yakın veya ayırt edilemeyen gövdeler reddedilir. 1,25 saniye gözlem alınamazsa yeniden seçim gerekir.
- Web sürümü video karelerini tarayıcıda işler. Mobilde RobotVision modülü için uygulamayı yeniden derleyin. Expo Go yalnızca kamera önizlemesini destekler. Mobil prototip görüntüleri diske kaydetmeden sırayla örnekler. Kare hızı, kadraj uyumu ve performans fiziksel cihazda doğrulanmalıdır.
- Yapay web kamerasında seçim, ölçek, öteleme, dönüş ve takip kaybı sınandı. Gerçek robot üzerinde ölçüm doğruluğu henüz belirlenmedi.

## 2026-12-22 — İzleme arayüzü

- Açık tema, gri paneller ve siyah seçim düğmeleri tüm sekmelere uygulandı. Geniş ekranda üst menü, telefonda alt menü kullanılıyor.
- Eğim, hız, yön ve şarj kartları veri yokken çizgi gösteriyor. Simülasyon etiketi, denge uyarıları ve model döndürme kontrolleri korundu.

## 2026-12-23 — QR kodsuz otomatik kamera takibi

- Kamera izni verildiğinde uygulama siyah gövdeyi ve yakınındaki bir veya iki sarı tekerleği arar. İki tutarlı kareden sonra takip başlar. Benzer adaylarda gövdeye dokunarak seçim yapılabilir.
- Eğik ve yan görünümler için döndürülmüş gövde çerçevesi ve görünüyorsa tekerlek ekseni kullanılır. Sarı halkalar tekerlek adaylarıdır. Sabit kamerada hareket ve dönüş görüntü düzleminde tahmin edilir. Ön ve arka simetrisini çözmek için “Ön yönü seç” düğmesinden sonra robotun ön tarafına dokunulur.
- Takip kaybında eski ölçümler gizlenir. 1,25 saniye sonra ölçek ve yön sıfırlanır, tüm karede yeniden arama başlar. Takip için fiziksel ölçek gerekmez. Tek genişliğe dayalı mesafe tahmini yalnızca yaklaşık üstten görünüm içindir.
- Web ve yerel uygulama aynı renk sınıflandırmasını kullanır. RobotVision modülü değiştiği için Android ve iOS uygulamaları yeniden derlenmelidir. Expo Go bu özel modülü içermez.
- Gerçek robotla farklı mesafe, kamera eğimi, arka plan ve aydınlatmalarda doğrulama bekleniyor. Tekerlekler görünmüyorsa otomatik ilk tespit yapılamayabilir. Görüntüdeki dönüş açısı zemindeki fiziksel açı olarak kullanılamaz.

## Dört noktalı zemin kalibrasyonu ve tek robot takibi

- Kamera ekranında Takip ve Kalibrasyon alt sekmeleri aynı önizlemeyi kullanır. Sarı kutu tek robotun gövdesini ve görünen tekerleklerini kapsar.
- Sabit kamerada düz zemindeki dikdörtgeni sol üstten başlayarak saat yönünde işaretleyin. AB genişliğini ve AD uzunluğunu santimetre cinsinden girin. Kamera konumu veya yakınlaştırma değişirse işlemi tekrarlayın. Kamera ekranından çıkınca ya da görüntü boyutu değişince kalibrasyon silinir.
- Perspektif dönüşümü sarı tekerlek bölgelerinin alt kenarlarını ayrı ayrı zemine taşır. İki noktanın ortasından yol, yer değiştirme, hız ve öteleme süresi, ekseninden net dönüş tahmin edilir. Son 240 rota noktası görüntülenir. Ölçüm iki tekerleğin aynı anda alan içinde görünmesini gerektirir. Ölçüm kesilirse kalibrasyon korunur ve sonraki geçerli konumdan yeni rota başlar.
- Sarı alan lastik temas noktasına tam karşılık gelmeyebilir. Gerçek parkurda bilinen mesafelerde doğrulama yapılmadan bu tahminler deney başarı ölçütü olarak kullanılmamalıdır.

## 2026-12-23 — Deney ekranı ve gözlem kayıtları

- Testler ana sekmesinde görev seçimi, kamera, kalibrasyon ve telemetri aynı ekranda çalışır. Kamera sekmesi bağımsız takip içindir. Kamera görüntüsü 3B modele aktarılmaz.
- Kamera gözlemleri telefonun monoton saatiyle en son geçerli telemetri örneğine bağlanır. Test sırasında sekmeden ayrılma deneyi keser. Tamamlanan veya kesilen oturumların zaman damgalı ölçümleri yerel Raporlar geçmişinde tutulur. Video dosyası oluşturulmaz.
- Statik Denge için 30 saniye, Robot Yönlendirme için seçilen yönde 80–120 cm kontrol edilir. Bunlar kısmi değerlendirmelerdir. Kutu, zemin teması, istasyon ve otonom yaklaşma doğrulanmadan kesin başarı verilmez. Şarj ve Bütünleşik Görev ölçüm kaydı sağlar. Simülasyon raporları ayrıca işaretlenir.

## 2026-12-23 — Görev değerlendirmesi ve kanıt arşivi

- Dört görev aynı değerlendirme modülünü kullanıyor. Testler ekranındaki iki prova akışı, gerçek oturum oluşturmadan başarı ve ihlal örneklerini çalıştırıyor.
- Kutu şablonu, hedef ve istasyon seçimi, hedefte bekleme, şarj geçişi ve eksik kanıt durumları eklendi. Koşulların tamamı doğrulanamıyorsa kesin başarı üretilmiyor.
- Zaman damgalı JPEG kareleri ve ölçümler yerel kayda ekleniyor. Raporlar açılırken bütünlük kontrol ediliyor. PDF özeti ve CSV çıktısı eklendi.
- 86 otomatik test geçti. Chromium sanal kamerasında erken bitirme, geçmişi yeniden açma, kareler, CSV, yazdırma görünümü ve değiştirilmiş kayıt reddi sınandı. Üç platformun Expo paketleri üretildi. Yerel derleme ve fiziksel doğrulama bekleniyor.
- [Kullanım ve henüz doğrulanmamış donanım alanları](docs/deneyler.md)
