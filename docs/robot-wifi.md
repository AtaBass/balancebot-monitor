# Robot-ESP32 saha kontrolü

## Hazırlık

1. İnternet erişimi varken bağımlılıkları kurun. Telefon için [yerel sürümü](../README.md#esp32-field-build) derleyip yükleyin. Uygulamanın Metro sunucusu olmadan açıldığını kontrol edin. Bilgisayardaki UDP kaydedicisini kapatın. Birden fazla alıcı henüz doğrulanmadı.
2. Telefonu Robot-ESP32 ağına bağlayın ve internet olmasa da ağda kalın. Yerel ağ erişimine izin verin. Bağlantı sorununda mobil veriyi ve VPN’i geçici olarak kapatarak telefon tarayıcısında yalnızca http://192.168.4.1/api adresini kontrol edin.
3. Uygulamada simülasyonu durdurun. Bağlantı sekmesinde varsayılan adresle **Robota bağlan** düğmesine dokunun. Ekranı açık, uygulamayı ön planda tutun. Uygulama motor komutu göndermez ve firmware yüklemez.
4. Çalışma modunu, artan robot zamanını ve yaklaşık 1 Hz durum sıklığını kontrol edin. GUVENLI modunda yalnızca durum bilgisi gelebilir. 2 saniyeyi aşan HTTP kesintisinde ölçümler gizlenir, oturum kapanır ve bağlantı yeniden denenir.
5. Hızlı telemetride artan sıra numarasını, yaklaşık 200 Hz örnekleme hızını ve kayıp sayısını kontrol edin. UDP gelmezse HTTP izleme sürer. Soket hatası durumunda diğer alıcıları kapatıp bağlantıyı kesin ve yeniden kurun.
6. Modelin öne eğim ve sola dönüş işaretlerini ve sağ/sol teker eşlemesini ekip ölçümleriyle karşılaştırın. Kamera ölçümü ve robotun işaretli yol tahmini birbirinden bağımsızdır.
7. **Robot bağlantısını kes** düğmesiyle kaydı kapatın. Loglar sekmesinde oturum numarasına dokunup HTTP ayrıntılarını ve UDP varsa CSV satırlarını denetleyin. Yeni bağlantıda yeni numara oluşmalıdır.

## Veri kullanımı

HTTP yanıtında z vektörü metre, m/s, derece ve derece/s birimlerini kullanır. Modelde gövde eğimi için ayar.egimG, yoksa z[2] kullanılır. Yön z[4], sağ ve sol teker dönüşleri y[0] ve y[1] radyandır. Yön açısı modele aktarılırken dereceden radyana çevrilir. Grafikte son 60 durum örneği tutulur.

Yerel alıcı aynı IPv4 soketinden 4210 portunu kullanarak 192.168.4.1 adresinin 4211 portuna saniyede bir MERHABA gönderir. RBT1 başlığı 12 bayt, her örnek 108 bayttır. Paket başına 1–10 örnek kabul edilir. UDP açıları radyandan dereceye çevrilir. Arayüz saniyede en fazla 10 UDP güncellemesi alır. Daha güncel HTTP örneği varsa o kullanılır. UDP kesilirse 2 saniye sonra akışın kesildiği belirtilir.

Kayıtlar cihazda saklanır. Ham CSV bölümleri 200 satırda bir ve oturum kapanırken yazılır. Ani uygulama kapanmasında son tampon kaybolabilir. Uzun kayıt öncesi boş alanı kontrol edin. Ham vbat sütunu sabit ayarı da içerir. Altı saha kaydındaki 11,1 V bir akü ölçümü olarak kullanılmaz. Şarj ve eldiven alanları mevcut firmware'de yoktur.

## Denge göstergesi

Kırmızı gösterge robotun yatik bayrağına dayanır. Bu bayrak olmadan 35° üzerindeki mutlak eğim turuncu tahmin olarak gösterilir. DENGE modunda 25° ve üzeri turuncu, 10° ve üzeri veya dik konumdan uzaklaşma hızı en az 15°/s ise sarı, diğer ölçümler yeşildir. Veri kesildiğinde gösterge griye döner. Bunlar geçici görsel uyarılardır. Otomatik test sonucunu belirlemezler.

Gerçek oturumda turuncu ve kırmızı geçişler telefon zamanı, varsa robot zamanı ve işaretli eğimle kaydedilir. Tekrarlı kayıtları önlemek için yeni olay, yatık sinyali kalkıp mutlak eğim 23° altına indikten sonra kaydedilebilir. Simülasyon oturumları kaydedilmez.
