# Deney ve kayıt kılavuzu

## Robot olmadan

1. Web önizlemesi için proje kökünde `npm ci` ve `npm run web` çalıştırın. Kamerayı ve kayıt anahtarını kullanmak için localhost veya HTTPS gerekir.
2. Testler → Deney provası bölümünde Normal akış ve Hatalı akış seçeneklerini sırayla deneyin. Dört görevin kuralları sanal saat ve sentetik gözlemlerle çalışır. Hatalı prova sırasıyla gövde teması, kısa yol, şarj gecikmesi ve kutu düşmesi içerir. Provalar kalıcı deney oluşturmaz.
3. Kamera ve rapor akışı için Bağlantı → Simülasyonu başlat seçeneğini kullanın. Siyah gövdeli ve iki sarı tekerlekli bir maketi kameraya gösterin. Statik Denge seçin, takibin başlamasını bekleyin ve testi erken bitirin. Raporlar bölümünde kaynağın Simülasyon ve sonucun Başarısız olduğunu kontrol edin. Bu yöntem robotla eşzamanlı gerçek ölçüm oluşturmaz.

## Sahada

- RobotVision ve kayıt modülleri için uygulamayı yeniden derleyin. Expo Go özel modülleri içermez. İnternetsiz robot ağına katılın. Bağlantı sekmesinde gerçek Wi-Fi kaynağını ve paket zamanlarını kontrol edin.
- Telefonu sabitleyin. Testler içinden görevi açın. Yönlendirmede dikdörtgen zemini dört noktayla kalibre edin ve ön yönü işaretleyin. Bilinen bir mesafede ölçüm hatasını sınayın. Kamera konumu değişirse yeniden kalibre edin.
- Robot dururken İlaç kutusu seçeneğiyle kutunun ayırt edici bölümünün çapraz iki köşesine dokunun. Eşleştirme, gövdeye göre ölçeklenen küçük bir renk örneği kullanır. Dönüş, yansıma, benzer yüzeyler ve örtülme hataya yol açabilir. Kaybolma tek başına düşme sayılmaz.
- Şarjda İstasyon, bütünleşik görevde ayrıca Hedef alanını iki köşeyle işaretleyin. Alanları ayrı tutun. İki tekerleğin alt kenarlarının görüntüdeki orta noktası esas alınır. Bu yaklaşık konum elektriksel temas kanıtı sağlamaz.
- Statik deney 30 saniyede kapanır. Diğer deneyleri hareket tamamlandıktan sonra bitirin. Yönlendirmede seçilen yön ve 80–120 cm incelenir. Bütünleşik görevde hedefte kesintisiz 5 saniye beklenir. Şarj penceresi istasyondaki ilk uygun duruştan başlar. İlk şarj paketinin telefon alım zamanı kullanılır. Örnekleme nedeniyle sınırdaki geçiş belirsiz kalabilir. Bilinen başarısızlıklar korunur. Kesinti, belirsiz gözlem veya eksik bilgi otomatik başarı sağlamaz.
- Her deneme bağımsız kaydedilir. Bütünleşik görevi dört ayrı oturumda uygulayın. Jüri kronometresi, yaklaşma geometrisi, IR kontrolü, şarj ışığı ve istasyondan ayrılmayı ayrıca sahada doğrulayın.

## Ek doğrulama verileri

Mevcut CSV kayıtları tek başına tüm fiziksel şartları kanıtlamaz. Aşağıdaki alanlar uygulamanın desteklediği bir **öneridir**. Mevcut robot yazılımında bulundukları varsayılmaz. Yeni bir şartname maddesi oluşturmazlar.

JSON v2 içindeki isteğe bağlı `dogrulama` nesnesi gerçek mantıksal değerler veya bilinmiyorsa null içerir.

| Alan           | Anlam                                                |
| -------------- | ---------------------------------------------------- |
| kutu_dustu     | Kutu düşmesi bildirildi                              |
| govde_temasi   | Tekerlek dışı zemin teması bildirildi                |
| mudahale       | Denge kaybına neden olan insan müdahalesi bildirildi |
| eldiven_komutu | Hareket komutu eldivenden geldi                      |
| otonom         | Yaklaşma otonom yürütülüyor                          |
| yanasti        | Doğru yanaşma doğrulandı                             |

Kesin başarı için kutu eşleşmesi ve ilk üç ihlalin bulunmadığına dair veri aranır. Yönlendirmede eldiven, şarjda otonom yaklaşma ve doğru yanaşma, bütünleşik görevde her ikisi doğrulanmalıdır. Şarj kontrolünde pil yüzdesi ve şarj geçişi de aranır. Eksik alanları sabit değerle doldurmayın. Hangi bilgilerin donanımdan veya bağımsız gözlemden güvenilir biçimde alınabileceği ekiple netleştirilmelidir.

## Kanıt ve sınırlar

Gözlem ve paket zamanları oturum başlangıcına göre milisaniyedir. İlk paket testten hemen önce alınmış olabilir. Görüntüler ses içermez. En uzun kenar 256 piksel, oturum başına en çok 120 JPEG karedir. Uzun oturumlarda örnekler seyreltilir. Kamera kareleri üretilemezse yalnız zaman damgalı ölçümler saklanır. Test sırasında uygulamayı kapatmayın. Kayıt deney sonunda yazılır.

Yerel kayıt HMAC-SHA256 ile denetlenir. Anahtar webde IndexedDB içinde dışarı aktarılamayan bir CryptoKey, mobilde SecureStore içindedir. Uygulama kayıtlı sonucu değiştirme seçeneği sunmaz. Eski kayıtlar doğrulanmamış olarak gösterilir. Bu mekanizma silmeyi, anahtar kaybını veya cihazı kontrol eden bir kişinin müdahalesini bütünüyle önlemez. Çıktılar bağımsız imzalı belge değildir. PDF örnek kareler ve özet ölçümler, CSV tüm gözlem satırlarını içerir. Webde PDF için yazdırma penceresinden PDF olarak kaydet seçilir. Kayıtlar bu cihazda kalır. Görüntü alanını deney parkuruyla sınırlandırın.
