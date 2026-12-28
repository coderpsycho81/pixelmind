import type { View } from '../../app/router';
import { useLang, type Lang } from '../../i18n';

export type Both = Record<Lang, string>;
const t = (en: string, tr: string): Both => ({ en, tr });
export const useBoth = () => { const lang = useLang((s) => s.lang); return (text: Both) => text[lang]; };

export interface TourStep { view: View; /** `data-tour` name of the part to point at. */ target?: string; title: Both; body: Both }

export const TOUR: TourStep[] = [
  { view: 'canvas', title: t('This is a project', 'Bu bir proje'), body: t('PIXELMIND has already measured the screenshot and turned it into elements you can edit. This tour shows each part of the screen in about two minutes.', 'PIXELMIND ekran görüntüsünü ölçtü ve düzenleyebileceğin ögelere dönüştürdü. Bu tur, ekranın her bölümünü yaklaşık iki dakikada gösterir.') },
  { view: 'canvas', target: 'canvas', title: t('The canvas', 'Tuval'), body: t('Click any part of the page to select it. Drag to move it, or pull a corner to resize. Ctrl and the mouse wheel zoom. A yellow dashed outline means the evidence is weak, so check that one.', 'Seçmek için sayfanın herhangi bir yerine tıkla. Taşımak için sürükle, boyutlandırmak için köşesinden çek. Ctrl ile fare tekerleği yakınlaştırır. Sarı kesikli çerçeve kanıtın zayıf olduğunu gösterir, o ögeyi kontrol et.') },
  { view: 'canvas', target: 'tools', title: t('Tools', 'Araçlar'), body: t('Select, pan, draw a new element, pick a region straight from the pixels, and measure distances. Hover over a button to see its name and shortcut.', 'Seç, kaydır, yeni öge çiz, doğrudan piksellerden bölge al ve mesafe ölç. Adını ve kısayolunu görmek için düğmenin üzerine gel.') },
  { view: 'canvas', target: 'layer-view', title: t('Source, Blend, Design', 'Kaynak, Karışım, Tasarım'), body: t('Source shows your screenshot. Design shows the version rebuilt from the elements. Blend puts one over the other, so mistakes stand out.', 'Kaynak, ekran görüntünü gösterir. Tasarım, ögelerden yeniden kurulan hâlidir. Karışım ikisini üst üste koyar, böylece hatalar göze çarpar.') },
  { view: 'canvas', target: 'layers', title: t('Layers', 'Katmanlar'), body: t('Every element is listed here. Double-click to rename, drag to reorder, and use the lock and eye to protect or hide.', 'Tüm ögeler burada listelenir. Yeniden adlandırmak için çift tıkla, sıralamak için sürükle, korumak veya gizlemek için kilidi ve gözü kullan.') },
  { view: 'canvas', target: 'inspector', title: t('Inspector', 'Denetçi'), body: t('Select an element and its size, colour, corners, text and spacing appear here. Change any value and the design updates. The last section explains why the element was detected.', 'Bir öge seçince boyutu, rengi, köşeleri, metni ve boşlukları burada görünür. Bir değeri değiştirdiğinde tasarım güncellenir. En alttaki bölüm ögenin neden algılandığını açıklar.') },
  { view: 'color', target: 'tab-color', title: t('Colour', 'Renk'), body: t('The palette, contrast checks and design tokens. Changing a token recolours every element that uses exactly that colour.', 'Palet, kontrast denetimi ve tasarım değişkenleri. Bir değişkeni değiştirdiğinde tam olarak o rengi kullanan tüm ögeler yeniden boyanır.') },
  { view: 'type', target: 'tab-type', title: t('Type', 'Yazı'), body: t('Text is found and measured but not read. Look at the crop from the screenshot and type the words you see. You also choose the font here.', 'Metin bulunur ve ölçülür ama okunmaz. Ekran görüntüsünden alınan kesite bak ve gördüğün kelimeleri yaz. Yazı tipini de burada seçersin.') },
  { view: 'responsive', target: 'tab-responsive', title: t('Responsive', 'Duyarlı'), body: t('See the design at desktop, tablet and phone widths. On the right you decide what stacks and what is hidden.', 'Tasarımı masaüstü, tablet ve telefon genişliğinde gör. Sağ tarafta nelerin alt alta geleceğine ve gizleneceğine karar verirsin.') },
  { view: 'compare', target: 'tab-compare', title: t('Compare', 'Karşılaştır'), body: t('Check your version against the screenshot: side by side, overlaid, with a swipe, or as a difference map.', 'Kendi sürümünü ekran görüntüsüyle karşılaştır: yan yana, üst üste, kaydırarak veya fark haritası olarak.') },
  { view: 'board', target: 'tab-board', title: t('Pages', 'Sayfalar'), body: t('Add more screenshots of the same site here and see which measurements and colours they share.', 'Aynı sitenin başka ekran görüntülerini buraya ekle, hangi ölçülerin ve renklerin ortak olduğunu gör.') },
  { view: 'code', target: 'tab-code', title: t('Code', 'Kod'), body: t('Download your design as HTML and CSS. “Project file” saves everything in one file, which you can use as a backup or open on another computer.', 'Tasarımını HTML ve CSS olarak indir. “Proje dosyası” her şeyi tek dosyada saklar. Yedek olarak kullanabilir veya başka bir bilgisayarda açabilirsin.') },
  { view: 'report', target: 'tab-report', title: t('Report', 'Rapor'), body: t('A summary of the page’s visual language, which you can download as PDF or HTML.', 'Sayfanın görsel dilinin özeti. PDF veya HTML olarak indirebilirsin.') },
  { view: 'canvas', target: 'history', title: t('Nothing gets lost', 'Hiçbir şey kaybolmaz'), body: t('Your work is saved as you go. Undo reverses a step, and Project history holds snapshots you can return to.', 'Çalışman sen ilerledikçe kaydedilir. Geri al bir adımı geri çevirir. Proje geçmişinde dönebileceğin anlık kopyalar durur.') },
  { view: 'canvas', target: 'help', title: t('Help is always here', 'Yardım hep burada'), body: t('This button opens the full guide, the shortcuts and this tour. Now try it: click something on the canvas.', 'Bu düğme rehberi, kısayolları ve bu turu açar. Şimdi dene: tuvalde bir şeye tıkla.') },
];

export interface GuideSection { id: string; title: Both; intro: Both; steps?: Both[]; notes?: [Both, Both][] }

export const GUIDE: GuideSection[] = [
  {
    id: 'start', title: t('Quick start', 'Hızlı başlangıç'),
    intro: t('PIXELMIND turns a picture of a website into a design you can edit and export. The whole path has six steps.', 'PIXELMIND bir web sitesinin görüntüsünü, düzenleyip dışa aktarabileceğin bir tasarıma dönüştürür. Bütün yol altı adımdan oluşur.'),
    steps: [
      t('Take a screenshot of a website, preferably as PNG.', 'Bir web sitesinin ekran görüntüsünü al, tercihen PNG olarak.'),
      t('On the first page choose “Choose a screenshot”, or drop the file onto it.', 'İlk sayfada “Ekran görüntüsü seç” düğmesine bas veya dosyayı üzerine bırak.'),
      t('Crop it if needed and choose “Analyse screenshot”. It usually takes a few seconds.', 'Gerekirse kırp ve “Ekran görüntüsünü çözümle” düğmesine bas. Genelde birkaç saniye sürer.'),
      t('On the canvas, check the detected boxes and correct the wrong ones.', 'Tuvalde algılanan kutuları kontrol et ve yanlış olanları düzelt.'),
      t('In Type, enter the wording you see in the picture.', 'Yazı bölümünde görüntüde gördüğün metinleri yaz.'),
      t('In Code, download the HTML and CSS.', 'Kod bölümünden HTML ve CSS’i indir.'),
    ],
  },
  {
    id: 'screenshot', title: t('Taking a good screenshot', 'İyi bir ekran görüntüsü almak'),
    intro: t('A clean picture gives a better result than any correction afterwards.', 'Temiz bir görüntü, sonradan yapılacak her düzeltmeden daha iyi sonuç verir.'),
    steps: [
      t('Use PNG. JPEG blurs thin lines and changes colours slightly.', 'PNG kullan. JPEG ince çizgileri bulanıklaştırır ve renkleri biraz değiştirir.'),
      t('Set the browser zoom to 100% and close pop-ups and cookie banners.', 'Tarayıcı yakınlaştırmasını %100 yap, açılır pencereleri ve çerez bildirimlerini kapat.'),
      t('For a full page, use the browser’s own tool. In Chrome and Edge developer tools press Ctrl Shift P and run “Capture full size screenshot”.', 'Tam sayfa için tarayıcının kendi aracını kullan. Chrome ve Edge geliştirici araçlarında Ctrl Shift P’ye bas ve “Capture full size screenshot” komutunu çalıştır.'),
      t('A file can be up to 50 MB and 60 megapixels. Split longer pages into parts.', 'Dosya en fazla 50 MB ve 60 megapiksel olabilir. Daha uzun sayfaları parçalara böl.'),
    ],
  },
  {
    id: 'import', title: t('Importing', 'İçe aktarma'),
    intro: t('After you choose a file you see it once more before the analysis starts.', 'Dosyayı seçtikten sonra, çözümleme başlamadan önce onu bir kez daha görürsün.'),
    steps: [
      t('Drag the corners to crop, or type exact numbers on the right.', 'Kırpmak için köşeleri sürükle veya sağ tarafa kesin sayıları yaz.'),
      t('Choose 2× or 3× under Screen density if the picture comes from a phone or a high-density laptop. Otherwise every size comes out too large.', 'Görüntü telefondan veya yüksek yoğunluklu bir dizüstünden geliyorsa Ekran yoğunluğu altında 2× ya da 3× seç. Yoksa bütün boyutlar olduğundan büyük çıkar.'),
      t('You can cancel the analysis at any time. Nothing is saved in that case.', 'Çözümlemeyi istediğin an iptal edebilirsin. O durumda hiçbir şey kaydedilmez.'),
    ],
  },
  {
    id: 'canvas', title: t('Working on the canvas', 'Tuvalde çalışmak'),
    intro: t('This is where you check what was found. Five tools sit at the top left.', 'Bulunanları burada kontrol edersin. Sol üstte beş araç durur.'),
    steps: [
      t('Click an element to select it. Hold Shift to select several, and hold Ctrl to select the parent of what you click.', 'Seçmek için ögeye tıkla. Birden çok seçmek için Shift’i, tıkladığın ögenin üst ögesini seçmek için Ctrl’yi basılı tut.'),
      t('Drag to move. It snaps to nearby edges, and Alt turns snapping off while you drag.', 'Taşımak için sürükle. Yakındaki kenarlara yapışır, sürüklerken Alt yapışmayı kapatır.'),
      t('If something was missed, use the smart pick wand and click on it, or draw it by hand.', 'Bir şey atlandıysa akıllı seçim değneğiyle üzerine tıkla veya elle çiz.'),
      t('To measure, use the pixel ruler. Or select one element, hold Alt and point at another.', 'Ölçmek için piksel cetvelini kullan. Ya da bir öge seç, Alt’ı basılı tut ve başka bir ögenin üzerine gel.'),
      t('The heatmap menu shows dense areas, whitespace, alignment lines and visual balance.', 'Isı haritası menüsü yoğun alanları, boşlukları, hizalama çizgilerini ve görsel dengeyi gösterir.'),
    ],
  },
  {
    id: 'correct', title: t('Correcting elements', 'Ögeleri düzeltmek'),
    intro: t('Detection is an estimate. A few minutes of correction improve the exported code a lot.', 'Algılama bir tahmindir. Birkaç dakikalık düzeltme, dışa aktarılan kodu çok iyileştirir.'),
    steps: [
      t('Look at the yellow dashed outlines first. Their evidence is weak.', 'Önce sarı kesikli çerçevelere bak. Onların kanıtı zayıftır.'),
      t('If a button was detected as a card, change it under Component in the inspector.', 'Bir düğme kart olarak algılandıysa denetçideki Bileşen alanından değiştir.'),
      t('Put related elements together: select them and press Ctrl G.', 'İlgili ögeleri bir araya getir: seç ve Ctrl G’ye bas.'),
      t('Delete what you do not need with Delete. Ctrl Z brings it back.', 'Gerekmeyenleri Delete ile sil. Ctrl Z geri getirir.'),
      t('Give important layers a name. Names become the class names in the exported code.', 'Önemli katmanlara ad ver. Adlar, dışa aktarılan kodda sınıf adına dönüşür.'),
    ],
  },
  {
    id: 'type', title: t('Wording and fonts', 'Metinler ve yazı tipleri'),
    intro: t('PIXELMIND measures text but does not read it, and it cannot know the original font.', 'PIXELMIND metni ölçer ama okumaz, özgün yazı tipini de bilemez.'),
    steps: [
      t('Open Type. Each text is shown next to its crop from the screenshot.', 'Yazı bölümünü aç. Her metin, ekran görüntüsündeki kesitinin yanında durur.'),
      t('Type the words. Until then the design shows bars of the same width.', 'Kelimeleri yaz. Yazana kadar tasarımda aynı genişlikte çubuklar görünür.'),
      t('Choose one font for all texts at the top, or change them one by one.', 'Üstten bütün metinler için tek yazı tipi seç veya tek tek değiştir.'),
      t('Values marked “Estimate” were measured. The mark goes away once you set the value yourself.', '“Tahmin” işaretli değerler ölçülmüştür. Değeri kendin girince işaret kalkar.'),
    ],
  },
  {
    id: 'colour', title: t('Colours and design tokens', 'Renkler ve tasarım değişkenleri'),
    intro: t('A token is a named value, such as “accent”, that many elements share.', 'Tasarım değişkeni, “accent” gibi adı olan ve birçok ögenin paylaştığı bir değerdir.'),
    steps: [
      t('Copy a colour from the palette, or sample an exact point from the screenshot.', 'Paletten renk kopyala veya ekran görüntüsünden tam bir noktayı örnekle.'),
      t('The contrast list shows which texts are hard to read under WCAG.', 'Kontrast listesi, WCAG’ye göre hangi metinlerin zor okunduğunu gösterir.'),
      t('Change a token to recolour the whole project at once.', 'Bir değişkeni değiştirerek bütün projeyi tek seferde yeniden boya.'),
      t('Copy the tokens as CSS, or download them as JSON.', 'Değişkenleri CSS olarak kopyala veya JSON olarak indir.'),
    ],
  },
  {
    id: 'responsive', title: t('Phone and tablet layouts', 'Telefon ve tablet düzenleri'),
    intro: t('One screenshot cannot show how a site adapts, so these layouts are generated from your design.', 'Tek bir ekran görüntüsü sitenin nasıl uyarlandığını gösteremez. Bu düzenler senin tasarımından üretilir.'),
    steps: [
      t('Look at the three artboards in Responsive.', 'Duyarlı bölümündeki üç önizlemeye bak.'),
      t('On the right, choose for each box when its children stack.', 'Sağ tarafta her kutu için içindekilerin ne zaman alt alta geleceğini seç.'),
      t('Hide elements that are not needed on small screens.', 'Küçük ekranlarda gerekmeyen ögeleri gizle.'),
    ],
  },
  {
    id: 'export', title: t('Comparing and exporting', 'Karşılaştırma ve dışa aktarma'),
    intro: t('Check the result once before you download it.', 'İndirmeden önce sonucu bir kez kontrol et.'),
    steps: [
      t('In Compare, use Swipe or Difference to find what does not match.', 'Karşılaştır bölümünde uyuşmayan yerleri bulmak için Kaydır veya Fark görünümünü kullan.'),
      t('In Code, “Download HTML and CSS” gives you a ZIP with pages, styles, tokens and images.', 'Kod bölümünde “HTML ve CSS’i indir” sana sayfaları, stilleri, değişkenleri ve görselleri içeren bir ZIP verir.'),
      t('Unzip it and open index.html. Missing wording is marked with data-transcribe in the code.', 'ZIP’i aç ve index.html dosyasını çalıştır. Eksik metinler kodda data-transcribe ile işaretlidir.'),
      t('In Report, download the analysis as PDF or HTML.', 'Rapor bölümünden çözümlemeyi PDF veya HTML olarak indir.'),
    ],
  },
  {
    id: 'save', title: t('Saving and backups', 'Kaydetme ve yedekler'),
    intro: t('Projects are stored in this browser, on this device. There is no account and no copy elsewhere.', 'Projeler bu cihazda, bu tarayıcıda saklanır. Hesap yoktur ve başka yerde kopyası bulunmaz.'),
    steps: [
      t('Every change is saved automatically. You can close the tab at any time.', 'Her değişiklik otomatik kaydedilir. Sekmeyi istediğin an kapatabilirsin.'),
      t('Before a big change, save a snapshot under Project history. You can return to it later.', 'Büyük bir değişiklikten önce Proje geçmişinde anlık kopya kaydet. Sonra ona dönebilirsin.'),
      t('For a backup, or to move to another computer, download the project file in Code. Open it from the first page with “Open project file”.', 'Yedek almak veya başka bilgisayara taşımak için Kod bölümünden proje dosyasını indir. İlk sayfada “Proje dosyası aç” ile açılır.'),
      t('Clearing your browser’s site data deletes the projects too.', 'Tarayıcının site verilerini temizlemek projeleri de siler.'),
    ],
  },
  {
    id: 'questions', title: t('Common questions', 'Sık sorulanlar'), intro: t('If something looks odd, the reason is often here.', 'Bir şey tuhaf görünüyorsa nedeni çoğu zaman buradadır.'),
    notes: [
      [t('Why do I see bars instead of text?', 'Neden metin yerine çubuk görüyorum?'), t('The wording has not been typed yet. Enter it in Type or in the inspector.', 'Metin henüz yazılmadı. Yazı bölümünden veya denetçiden gir.')],
      [t('Why are all sizes twice as large?', 'Neden bütün boyutlar iki kat büyük?'), t('The screenshot comes from a high-density display. Import it again and choose 2×.', 'Ekran görüntüsü yüksek yoğunluklu bir ekrandan geliyor. Yeniden içe aktar ve 2× seç.')],
      [t('Why was text on a photo not found?', 'Neden fotoğraf üzerindeki metin bulunmadı?'), t('Text over pictures cannot be separated reliably. Draw a text element over it by hand.', 'Görsel üzerindeki metin güvenilir biçimde ayrılamaz. Üzerine elle bir metin ögesi çiz.')],
      [t('Too much or too little was detected. What now?', 'Çok fazla veya çok az şey algılandı. Ne yapmalıyım?'), t('Try a PNG at 100% zoom. Then delete the extra elements and add missing ones with smart pick.', '%100 yakınlaştırmada alınmış bir PNG dene. Sonra fazlalıkları sil, eksikleri akıllı seçimle ekle.')],
      [t('Does it work without internet?', 'İnternet olmadan çalışır mı?'), t('Yes, after the first visit. Your pictures are never uploaded.', 'Evet, ilk ziyaretten sonra çalışır. Görüntülerin hiçbir zaman yüklenmez.')],
    ],
  },
];
