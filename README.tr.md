<div align="center">

# PIXELMIND

**Bir web sitesinin ekran görüntüsünü düzenleyebileceğiniz, ölçebileceğiniz ve dışa aktarabileceğiniz bir tasarıma dönüştürün.**

[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-36bcd6)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)

### [Canlı demoyu deneyin](https://pixelmind-pink.vercel.app)

[English](README.md) · **Türkçe**

</div>

![Örnek sayfa editörde: solda algılanan katmanlar, tuvalde seçili bir kart, sağda ölçüleri](docs/images/canvas.tr.png)

PIXELMIND, web sitesi ekran görüntülerini parçalarına ayıran ücretsiz ve açık kaynaklı bir stüdyodur. Kutuları, renkleri, metinleri ve boşlukları sıradan görüntü işleme yöntemleriyle bulur, sonucu tuval üzerinde düzeltmenizi sağlar; HTML, CSS, tasarım değişkenleri ve rapor olarak dışa aktarır. Tamamen tarayıcınızda, Türkçe ve İngilizce çalışır. Hesap gerekmez, görüntüleriniz hiçbir yere yüklenmez.

## İçindekiler

- [Neden PIXELMIND](#neden-pixelmind)
- [Özellikler](#özellikler)
- [Başlarken](#başlarken)
- [Adım adım kullanım](#adım-adım-kullanım)
- [Dışa aktarma biçimleri](#dışa-aktarma-biçimleri)
- [Klavye kısayolları](#klavye-kısayolları)
- [Nasıl çalışır](#nasıl-çalışır)
- [Teknoloji](#teknoloji)
- [Gizlilik ve güvenlik](#gizlilik-ve-güvenlik)
- [Bilinen sınırlar](#bilinen-sınırlar)
- [Katkı](#katkı)
- [Yapımcı](#yapımcı)

## Neden PIXELMIND

Ekran görüntüsü bir sayfanın nasıl göründüğünü gösterir, nasıl kurulduğunu göstermez. PIXELMIND piksellerin söyleyebildiklerini ölçer:

| Soru | Nereye bakılır |
| --- | --- |
| Bu sayfada ne var, boyutları ne? | Tuval |
| Hangi renkler kullanılmış, metinler okunuyor mu? | Renk |
| Hangi yazı boyutları ve kalınlıkları var? | Yazı |
| Tablete veya telefona nasıl uyarlanabilir? | Duyarlı |
| Benim sürümüm özgün hâline ne kadar yakın? | Karşılaştır |
| Görsel dili tek sayfada nasıl özetlenir? | Rapor |

Algılanan her öge, kanıtını ve puanını gösterir. Zayıf algılamalar sarıyla, tahminler “Tahmin” diye işaretlenir. Aynı görüntü her zaman aynı sonucu verir.

## Özellikler

### Algılananları düzenleyin

- Ögeleri seçin, taşıyın, boyutlandırın, gruplayın, kilitleyin, gizleyin ve adlandırın. Yapışma, kılavuzlar ve cetveller yardımcı olur.
- Atlanan bir bölgeyi doğrudan piksellerden alın veya elle çizin.
- Mesafeleri piksel cetveliyle ölçün; yoğun alanları, boşlukları, hizalamayı ve dengeyi ısı haritasında görün.
- Geri alma, anlık kopyalar ve otomatik kayıtla istediğiniz an geri dönün.

### Renkler, kontrast ve tasarım değişkenleri

![Örnek sayfanın paleti ve her rengin kapladığı alan](docs/images/color.tr.png)

- Ana renkleri kapladıkları alana göre HEX, RGB veya HSL olarak okuyun ya da tek bir pikseli örnekleyin.
- Her metni WCAG kontrast düzeylerine göre denetleyin.
- Renk, boşluk, köşe ve yazı değişkenlerini düzenleyin. Bir renk, köşe veya yazı değişkeni değişince tam olarak o değeri kullanan bütün ögeler güncellenir.

### Üç ekran için düzen

![Aynı tasarım masaüstü, tablet ve telefon genişliğinde](docs/images/responsive.tr.png)

Her öge için içindekilerin ne zaman alt alta geleceğine ve nerede gizleneceğine siz karar verirsiniz. Önizleme, indireceğiniz kodun aynısını gösterir. Tek bir ekran görüntüsü özgün duyarlılık kurallarını gösteremez, bu yüzden düzenler sizin tasarımınızdan üretilir.

### Özgün hâliyle karşılaştırın

![Ekran görüntüsü ve yeniden oluşturulan tasarım yan yana](docs/images/compare.tr.png)

İkisini yan yana görün, üst üste koyun, kaydırarak geçiş yapın veya fark haritasına bakın.

### Temiz HTML ve CSS

![Dışa aktarılan dosyalar ve örnek sayfanın anlamsal HTML kodu](docs/images/code.tr.png)

Anlamsal HTML, CSS değişkenleri, ortak sınıflar ve duyarlı kırılma noktaları düzenli dosyalar hâlinde ZIP olarak iner.

### Tasarım DNA’sı

![Rapor: palet, boşluk ritmi, köşeler, yoğunluk, hizalama ve hiyerarşi](docs/images/report.tr.png)

Palet, boşluk ritmi, köşe yarıçapları, yoğunluk, hizalama ve hiyerarşi tek sayfada özetlenir. PDF veya HTML olarak indirebilirsiniz.

### İki dakikada öğrenin

![Katmanlar panelini gösteren rehberli tur](docs/images/tour.tr.png)

İlk girişte rehberli tur örnek bir proje açar ve ekranın her bölümünü gösterir. Ayrıntılı rehber, iyi bir ekran görüntüsü almaktan kodu indirmeye kadar bütün yolu anlatır.

### Her ekran için

<img src="docs/images/phone.tr.png" alt="Telefon genişliğinde tuval" width="260">

Arayüz dar pencerelere uyum sağlar, klavyeyle kullanılabilir ve azaltılmış hareket ayarına uyar.

## Başlarken

En hızlı yol [canlı demo](https://pixelmind-pink.vercel.app). Kurulum gerekmez, projeleriniz tarayıcınızda kalır.

PIXELMIND’ı kendi bilgisayarınızda çalıştırmak için [Node.js](https://nodejs.org) 22.22.2 veya daha yenisi ve [Git](https://git-scm.com) gerekir.

```sh
git clone https://github.com/coderpsycho81/pixelmind.git
cd pixelmind
npm install
npm run dev
```

Ekranda yazan adresi açın.

Statik siteyi derleyip kendi bilgisayarınızda denemek için:

```sh
npm run build
npm run preview
```

`dist/` klasörü her statik sunucuda, kök dizinde veya alt klasörde çalışır. Çevrimdışı kullanım için HTTPS veya `localhost` gerekir. `dist/index.html` dosyasını doğrudan diskten açmak işe yaramaz.

## Adım adım kullanım

Elinizde ekran görüntüsü yoksa ilk sayfada **Örneği aç** düğmesine basın.

1. PNG, JPEG veya WebP dosyanızı **içe aktarın**. Kırpın; yüksek yoğunluklu bir ekrandan geliyorsa 2× veya 3× seçin.
2. Algılanan ögeleri tuvalde **düzeltin**. Sarı kesikli çerçevelerden başlayın.
3. **Metinleri yazın.** Metin bulunur ve ölçülür ama okunmaz, siz yazana kadar çubuk olarak görünür.
4. Renkleri, yazı tiplerini ve değişkenleri **ayarlayın**.
5. Duyarlı düzenleri **kontrol edin** ve özgün hâliyle karşılaştırın.
6. Kodu ve raporu **dışa aktarın**.

Bir sitenin birden çok sayfasıyla mı çalışıyorsunuz? Hepsini aynı projeye ekleyin, ölçülerini ve renklerini **Sayfalar** bölümünde karşılaştırın.

## Dışa aktarma biçimleri

| Biçim | İçerik |
| --- | --- |
| ZIP | HTML, CSS, tasarım değişkenleri ve kesilen görseller |
| CSS ve JSON | Yalnızca tasarım değişkenleri |
| PDF ve HTML | Tasarım çözümleme raporu |
| Proje dosyası | Yedek almak veya başka bilgisayara taşımak için projenin tamamı (JSON). Yeniden içe aktarılabilir |

## Klavye kısayolları

| Kısayol | İşlem |
| --- | --- |
| <kbd>V</kbd> <kbd>H</kbd> <kbd>R</kbd> <kbd>W</kbd> <kbd>M</kbd> | Seç, kaydır, çiz, akıllı seçim, piksel cetveli |
| <kbd>Ctrl</kbd> + tekerlek | Yakınlaştır |
| <kbd>S</kbd> | Kaynak, karışım ve tasarım arasında geç |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd>, <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> | Geri al, yinele |
| <kbd>Ctrl</kbd> + <kbd>G</kbd> | Grupla |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> | 1px taşı, <kbd>Shift</kbd> ile 10px |
| <kbd>?</kbd> | Yardım ve bütün kısayollar |

macOS’te Ctrl yerine Command kullanın.

## Nasıl çalışır

```mermaid
flowchart LR
  image[Ekran görüntüsü] --> palette[Palet<br>kesin ve gruplanmış renkler]
  palette --> regions[Bölgeler<br>kutular, kenarlıklar, köşeler]
  regions --> content[İçerik<br>metinler, görseller, çizgiler]
  content --> tree[(Düzenlenebilir tasarım)]
  tree --> canvas[Tuval]
  tree --> code[HTML, CSS, değişkenler]
  tree --> report[Rapor]
```

Çözümleme arka planda çalışır, ilerlemesini bildirir ve iptal edilebilir. Tuval, kod ve rapor aynı tasarımı okur, bu yüzden düzeltmeleriniz her yerde görünür. Adımların ayrıntısı [mimari belgesinde](docs/ARCHITECTURE.md) (İngilizce).

## Teknoloji

| Bölüm | Kullanılanlar |
| --- | --- |
| Arayüz | React, TypeScript, Tailwind CSS, Zustand, Lucide simgeleri |
| Çözümleme | TypeScript ile yazılmış kendi algoritmaları, Web Worker içinde |
| Depolama | IndexedDB, çevrimdışı kullanım için service worker |
| Dışa aktarma | Kendi HTML, CSS ve PDF yazıcıları, ZIP için `fflate` |
| Derleme ve testler | Vite, Vitest, Testing Library, ESLint |

```text
src/domain       Projeler, sayfalar, ögeler, değişkenler ve kontrast
src/vision       Renk ve piksel algoritmaları
src/analysis     Çözümleme adımları ve arka plan iş parçacığı
src/editor       Editör durumu, geçmiş ve geometri
src/persistence  Yerel depolama, otomatik kayıt, anlık kopyalar, proje dosyaları
src/render       Tasarımı tuvale çizme
src/export       HTML, CSS, değişkenler ve raporlar
src/features     Ekranlar, rehber ve tur
src/i18n         İngilizce ve Türkçe metinler
tests            Birim, depolama ve etkileşim testleri
docs             Mimari, gizlilik ve özellik listesi
```

## Gizlilik ve güvenlik

- **Görüntüleriniz sizde kalır.** Çözümleme, saklama ve dışa aktarma tarayıcıda yapılır.
- **Takip yoktur.** Hesap, kullanım analizi, uzak yazı tipi veya dış betik kullanılmaz.
- **Dış bağlantılar engellidir.** Yayımlanan sürüm, tarayıcıya başka sitelere bağlanmayı reddetmesini söyler.
- İlk sayfadaki tek düğmeyle **her şeyi silebilirsiniz.**

Ayrıntılar [gizlilik belgesinde](docs/PRIVACY.md) (İngilizce).

## Bilinen sınırlar

- **Metin okunmaz.** Kelimeleri siz yazarsınız, özgün yazı tipi de geri getirilemez.
- **Fotoğrafların üzerindeki metin** fotoğrafın parçası olarak kalır.
- **Boyutlar, kalınlıklar, köşe yarıçapları ve gölgeler tahmindir.** PNG, JPEG’den daha iyi sonuç verir.
- **Döndürülmüş veya üst üste binen çizimler** çevreleyen kutuya indirgenir.
- **Dosyalar** en fazla 50 MB, 60 megapiksel ve kenar başına 16.384px olabilir.
- **Projeler tek tarayıcıda durur.** Site verilerini temizlemek onları siler, yedek olarak proje dosyasını indirin.
- **Chromium tabanlı tarayıcılarda denendi.** Firefox, Safari ve gerçek dokunmatik cihazlarda elle test edilmedi.

[Özellik listesi](docs/FEATURES.md) her bölümün nasıl denetlendiğini gösterir (İngilizce).

## Katkı

Hata bildirimleri, fikirler, çeviriler ve kod katkıları memnuniyetle karşılanır. Pull request açmadan önce bütün kontrolleri çalıştırın:

```sh
npm run check
```

Bu komut tip denetimini, ESLint’i, testleri ve üretim derlemesini çalıştırır. Türkçe arayüz metinleri `src/i18n/tr.ts` dosyasındadır; eksik çeviri olursa test başarısız olur.

## Yapımcı

**coderpsycho** tarafından geliştirildi: [GitHub](https://github.com/coderpsycho81) · [LinkedIn](https://www.linkedin.com/in/coderpsycho/)

## Lisans

[MIT](LICENSE)
