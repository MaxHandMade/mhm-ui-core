# mhm/ui-core — Türkçe özet

> Bu dosya hatırlatma amaçlıdır. Sözleşmenin resmi ve güncel hâli [README.md](README.md)
> (İngilizce); ikisi çelişirse **İngilizce olan geçerlidir**.

## Bu paket ne işe yarar?

MHM WordPress eklentilerinin **ortak arayüz altyapısı**. Eklenti değildir, **Composer
paketidir**: kendi başına kurulmaz, eklentilerin içine gömülür. Tek cümleyle: **bir sonraki
eklenti sıfırdan başlamasın diye.**

Üç sorumluluğu var ve üçü de v0.8.0'dan itibaren pakette:

1. **Bileşen fabrikası** — bir bileşen **bir kez** tanımlanır (her parça Sabit / Veri / Ayar),
   paket ondan **dört yüzey** türetir: shortcode, Gutenberg bloğu, Elementor widget'ı ve Layout
   adapter'ı. Elle yazılan tek şey renderer'dır. `wp mhm-ui make:component` iskeleti açar.
2. **React yönetici kiti** — her yönetici ekranının enqueue işi tek çağrıda; paylaşılan JS
   modülleri (REST istemci fabrikası, `useApi`, para biçimlendirme, hata sınırı) ve görsel
   bileşenler (istatistik kartı, KPI kutusu, durum rozeti, sayfalama, Pro kilidi, bildirim,
   panel); tek token kaynağından üretilen `--mhmui-*` paleti.
3. **Lite/Pro dikişi** — ücretsiz çekirdek boş **yuvalar** ilan eder ve **yetenekler** tanımlar,
   Pro eklentisi doldurur; `wp mhm-ui check:purity` çekirdeğin PHP ve JS yüzeyini okur ve üç
   cevaptan biriyle biter: temiz · bulgu · **karar veremediği yerler** — kapsamı ve sınırı aşağıda
   yazılı. WordPress.org'un crippleware yasağına uyum, sonradan kazı değil doğuştan.

Altında duran tesisat: **sürüm farkındalıklı yükleyici** (bir sitede kaç eklenti taşırsa taşısın
en yüksek sürüm boot eder) ve **Layout motorunun saf çekirdeği** (`src/Layout/`, manifest →
markup; veritabanına yazan kalıcı katman bilerek üründe).

İçinde **iş mantığı, lisans kodu ve dış HTTP çağrısı yoktur.** İçine gömüldüğü her WordPress
eklentisi gibi GPL'dir.

## Kapsam — üç sorumluluk, üçü de pakette

Paketi tanımlayan şey faz sayacı değil **sözleşmesi**. Tasarım dokümanı (2026-07-14) üç
sorumluluk tanımlıyor; **2026-09-03**'te (v0.8.0) üçü de koda döküldü ve gerçek WordPress'e
karşı ölçüldü:

| # | Sorumluluk | Pakette | Kanıt |
|---|---|---|---|
| 1 | **Bileşen fabrikası** — bir sözleşme (Sabit/Veri/Ayar), dört yüzey: shortcode · Gutenberg bloğu · Elementor widget'ı · Layout adapter'ı | `src/Component/` · `wp mhm-ui make:component` | Rentiva'nın `featured-vehicles` bloğu sözleşmeye geri çevrilip **bayt bayt yeniden üretildi** (`FeaturedVehiclesReproductionTest`) · dört yüzey aynı girdiye **aynı** tipli ayarları veriyor (`SurfacesTest`) |
| 2 | **React yönetici kiti** — sayfa yükleyici + REST istemcisi + görsel bileşenler + tek token kaynağı | `bootstrap.php` · `src-react/` · `src-react/tokens.json` → `npm run tokens:build` | `kit.test.jsx` · `tokens.test.js` (kaynak ile CSS arasında sürüklenme kapısı, mutasyonla sınandı) |
| 3 | **Lite/Pro dikişi** — çekirdek boş **yuva** ilan eder, Pro doldurur; **yetenek** verir; **saflık kapısı** çekirdekte HTTP/lisans/yapay limit olmadığını kanıtlar | `src/Seam/` · `wp mhm-ui check:purity` | `PilotSeamTest` — gerçek WP'de iki fixture eklenti (çekirdek + Pro): shortcode ve blok Pro'nun dolgusunu yuvadan alıyor, tarayıcı çekirdeği **temiz**, Pro'yu **kirli** buluyor (negatif kontrol) |

Bunların altındaki tesisat (yükleyici hakemliği · Layout motorunun saf çekirdeği · `--mhmui-*`
isim uzayı kapıları) daha önce vardı ve olduğu gibi duruyor.

### Bileşen fabrikası nasıl çalışır

```php
// contracts/hero.php — tek tasarım kararı: her parça Sabit / Veri / Ayar
return array(
    'slug'     => 'hero',
    'title'    => __( 'Hero', 'my-plugin' ),        // ürün çevirir, paket değil
    'settings' => array(                            // AYAR → shortcode attr + block attr + Elementor kontrolü
        'title'      => array( 'type' => 'string',  'default' => '' ),
        'showButton' => array( 'type' => 'boolean', 'default' => true ),
        'columns'    => array( 'type' => 'integer', 'default' => 3 ),
        'layout'     => array( 'type' => 'enum',    'enum' => array( 'grid', 'slider' ), 'default' => 'grid' ),
    ),
    'data'     => array( 'items' ),                 // VERİ → renderer sorgular
);

// Elle yazılan TEK şey: renderer (SABİT parçalar burada yaşar)
final class HeroRenderer implements \MHMUiCore\Component\ComponentRenderer {
    public function render( array $settings, array $context ): string { /* … */ }
}

// Ürün kimliği bir kez, sonra her bileşen tek satır
$factory = mhmuicore_component_factory( array(
    'prefix' => 'myplugin', 'block_namespace' => 'my-plugin', 'text_domain' => 'my-plugin',
    // 🔴 Bunu geç: WordPress block.json'u yalnız register_block_type()'a bir YOL
    // verildiğinde açar. Yoksa iskeletin yazdığı dosya hiç okunmaz ve kaydedilen
    // blok, dosyanın tarif ettiği blok olmaz.
    'blocks_dir' => __DIR__ . '/' . \MHMUiCore\Component\ComponentFactory::BLOCKS_DIRNAME,
) );
$hero = $factory->register( new ComponentContract( require 'contracts/hero.php' ), new HeroRenderer() );
// → [myplugin_hero …] · <!-- wp:my-plugin/hero --> · Elementor widget (Elementor yüklüyse) · $hero->layout_adapter()
```

🔴 **Ayar allowlist'i sözleşmenin kendisidir:** bildirilmemiş bir attribute renderer'a hiç ulaşmaz,
bildirilen her biri **tipli** gelir — `'1'`/`'0'` (shortcode), `true`/`false` (blok), `'yes'`/`''`
(Elementor) hepsi aynı `bool`'a iner. Dört yüzey bu yüzden asla ayrışamaz.

**Scaffold:** `wp mhm-ui make:component hero --prefix=myplugin --block-namespace=my-plugin
--text-domain=my-plugin --php-namespace='MyPlugin\Components'` → sözleşme dosyası, renderer
iskeleti, `block.json`, test iskeleti. Var olan dosyanın üstüne **yazmaz**.

🔴 **`blocks_dir` geçilirse dosya bloğun kendisi olur:** kayıt `block.json` üzerinden yapılır ve
geriye tek argüman kalır — render callback. Sebebi çekirdeğin `array_merge( $settings, $args )`
yapması: her argüman dosyanın o anahtardaki cevabını **ezer**, birleştirmez. Bu yüzden sözleşmenin
başlığını/desteklerini dosyanın yanına koymak iki tarif bırakırdı ve argüman kazanırdı. Artık
`block.json`'u açıp geniş hizalamayı açmak **işe yarar**; dosya fabrikadan farklı bir blok adı
taşıyorsa kayıt sessizce başkasını kaydetmez, **yüksek sesle reddeder**. `blocks_dir` geçilmezse blok
yine kaydolur (başlık, destekler, attribute'lar, asset handle'ları, renderer — hepsi sözleşmeden),
ama metadata dosyası olmadığı için beyan edecek bir `apiVersion`'ı da olmaz. Kanıt: `PilotSeamTest`
**gerçek WordPress'e** ne kaydettiğini sorar; `ComponentScaffolderTest` de o fixture'ı fabrikanın
ürettiğine eşit tutar.

### Dikiş nasıl çalışır

```php
// Ücretsiz çekirdek: yuvayı ADIYLA ilan eder, sonra render eder
$seam = mhmuicore_slot_registry( 'myplugin' );
$seam->declare_slot( 'hero_after', 'Hero markup sonrasına eklenecek şey.' );
// … renderer içinde:
$html = $seam->apply( 'hero_after', $html, $settings );

// Pro eklentisi: doldurur ve ne eklediğini söyler
$seam->fill( 'hero_after', fn( $html ) => $html . '<div class="upsell">…</div>' );
mhmuicore_capabilities( 'myplugin' )->grant( 'pro_badge' );
```

İlan edilmemiş bir yuvayı doldurmak **fırlatır** — sessizce boşa düşmez. Her yuva ayrıca
`{prefix}_{slot}` WordPress kancasına köprülenir; üçüncü taraf sınıfı bilmeden takılabilir.
🔴 **Köprü adında infix yoktur ve varsayılanı budur:** o ad tüketicinin *kamu* yüzeyidir ve
WP.org incelemecisinin grep'lediği şeydir. Eskiden `_seam_` taşıyordu — bu paketin sözlüğünden
bir kelimeyi her tüketicinin kamu API'sine ekiyordu, üstelik evin WP.org kaydında bir redde
bağlanan kelimeyi. Kendi konvansiyonu olan ürün yapıcıya infix geçer.

🔴 **Ücretsiz çekirdek HİÇ SORMAZ.** `Capabilities` ücretli katmanın ve onunla eşgüdüm kuran
uzantıların aletidir: `grant()` Pro eklentisinde, `has()` ücretsiz çekirdek OLMAYAN kodda. Ücretsiz
çekirdekteki bir `mhmuicore_capabilities()` çağrısı gömleğini değiştirmiş `Mode::isPro()`'dur —
grep'lenebilir, ve WP.org incelemecisi dalın ne yaptığından bağımsız olarak **edition check** okur.
Bu evin kaydı tam da o şekilde bir redde bağlandı. Yani kural "yetenek bir yapabilirdir" değil:
**ücretsiz çekirdeğin soracağı bir şey yoktur.** Yuvayı ilan eder ve render eder; ücretli katman
doldurur.

📌 Ayrım ücretli tarafta hâlâ geçerli: `if ( $caps->has('x') ) { fazlasını yap }` dikiştir,
`if ( ! $caps->has('x') ) { çekirdeğin yapabildiğini reddet }` nerede yazılırsa yazılsın
crippleware'dir.

**Saflık kapısı:** `wp mhm-ui check:purity <çekirdek-dizini>` — çekirdeğin PHP ve JavaScript
yüzeyini okur; PHP'nin tarayıcıya verdiği JavaScript de dahil (`wp_add_inline_script`, heredoc,
`<script>`). **Üç** cevaptan biriyle biter: **temiz** · **bulgu** · **karar veremediği yerler**.
🔴 Üçüncüsü geçiş değildir; okuyacak dosya bulamadığı ağaç da, açamadığı dosya da öyle. Sonda her
koşumdan önce iki dilde fixture koşar ve yarısı koşmamışsa kendini bozuk ilan eder.

**PHP tarafı:** `wp_remote_get/post/request/head` + `wp_safe_` biçimleri · `curl_init` · `curl_exec` ·
`fsockopen` · `stream_socket_client` — düz ya da tam nitelikli (`\wp_remote_get`) yazılsın. İkinci bir
liste yalnız **kanıtla** konuşur: `wp_enqueue_script/style` · `wp_register_script/style` ·
`download_url` · `wp_remote_fopen` · `file_get_contents` · `fopen` · `get_headers` ·
`simplexml_load_file` — bunlara **mutlak URL** verildiğinde bulgu, verilmediğinde sessizdir; CDN'den
font çekmek WP.org'un reddettiği şekildir, yerel dosya okumak ise bu fonksiyonların işi. Lisans ve
yapay limit sözcükleri tanımlayıcı, değişken ve katar literallerinde (interpolasyonlu olanlar dahil),
`snake_case`/`camelCase` ayrımı gözetilmeden aranır.

**JS tarafı:** karar **çağrının kendi hedef argümanında** verilir — çevresindeki blokta değil, argüman
listesinin geri kalanında da değil: `fetch` · `sendBeacon` · `XMLHttpRequest.open` · `axios` ·
`jQuery.ajax/get/post/getJSON` · `WebSocket` · `EventSource` · `importScripts` · `import()` ·
`window.open`, ayrıca `location`/`src`/`action`'a atanan ve `setAttribute`'a verilen URL'ler. Hedef
argüman bir seçenek nesnesiyse hedef onun `url`/`path`/`src` özelliğidir; yükün geri kalanı başkasının
işidir. Mutlak URL'ye çözülen hedef — doğrudan ya da dosyanın **tam bir kez** bağladığı bir ad
üzerinden — bulgudur; aynı siteye çözülen temizdir, `ajaxurl` ve `wpApiSettings` de öyle (WordPress'in
kendisinin doldurduğu iki global). Gerisi **karar verilemedi**'dir: yüksek sesle söylenir, yutulmaz.

🔴 **Kapının sınırları iddianın parçasıdır.** Değişken fonksiyon adıyla yapılan PHP çağrısı ve iki
listede adı geçmeyen bir kütüphanenin isteği görülmez. Çalışma anında kurulan JS hedefi temiz değil,
karar verilemedi sayılır — ve REST kökünü `wp_localize_script` ile tarayıcıya veren bir eklenti her
istek için bir "karar verilemedi" toplar, çünkü bu kapı bir değeri PHP'den localize yüküne kadar
**izlemez**. Verbi çalışma anında olan `xhr.open( method, url )` sink olarak okunur: yalnız literal URL
varken konuşur. jQuery'nin `.attr( 'src', … )`'i, `axios.create({ baseURL })` ve `$.getScript`
yukarıdaki biçimler arasında **değildir**. Üretilmiş paket — satırı 2000 karakteri aşan dosya —
okunmaz, karar verilemedi olur; kapıyı paketin üretildiği **kaynaklara** doğrult. `vendor/`,
`node_modules/`, `tests/`, `.git/` hiç okunmaz — ZIP'e giren vendor'lanmış lisans istemcisi bu koşumun
dışındadır. PHP'nin içinde kapı kodu düzyazıdan ayıramaz; oradaki JavaScript yalnız kanıtla raporlanır.

Gerçek bir 475 dosyalık Lite çekirdeğinde ölçüldü: **3 bulgu, 29 dosyada 58 karar verilemedi** —
50'si yükü PHP'den gelen tek bir `$.ajax({ url: vars.ajax_url })` deyimi, 4'ü üretilmiş paket, 4'ü
gerçek çalışma-anı hedefi. Cevabın dürüst şekli budur: **okunacak kısa bir liste**, temiz kâğıdı değil.

## Ücretsiz çekirdek ZIP'inden neyi çıkarmalı

Bu paket `vendor/mhm/ui-core`'a **bütün** kurulur ve orada bütün kalmalıdır:
loader sürüm hakemliği yapar, yani paketi bundle eden iki eklentinin bulunduğu
bir sitede **tek kopya ikisine birden hizmet eder**. Kendi kopyasından PHP sınıfı
silen bir tüketici, kazanan kopya kendisi olduğunda **öteki eklentiyi kırar** —
teori değil, ölçüldü: `^0.8` taşıyan bir Lite, `^0.7` taşıyan kardeşinden hem
alfabetik olarak önce yüklenir hem daha yüksek sürümdür, ve kardeşin silinmiş
sınıfa yaptığı çağrı **fatal**dir.

🔴 **Bu yüzden `vendor/`den hiçbir şey budanmaz.** WordPress.org'a giden bir
ücretsiz çekirdeğin buduyacağı yer kendi **ZIP'idir** ve yalnız şunlar — hiçbirine
çalışma zamanında dokunulmaz:

| ZIP'ten çıkar | Neden |
|---|---|
| `src/Cli/` · `src/Component/ComponentScaffolder.php` | `wp mhm-ui` komutları geliştirme aracıdır; scaffolder `make:component`'in motorudur ve başka hiçbir yerden çağrılmaz. Kayıt, komut sınıfının varlığına bağlıdır; dışarıda bırakmak yalnız komutlara mal olur. İkisini birlikte çıkar: yalnız scaffolder'ı çıkarmak kayıtlı ama çalıştırılınca ölen bir komut bırakır. |
| `src/Seam/PurityScanner.php` | Saflık kapısı. Sözlüğü, incelemecinin **grep'lediği listenin ta kendisidir** — `license_key`, `activate_license`, `upgrade_to_pro`, `pro_only` — yani önlemek için var olduğu şey gibi okunur. CI onu `vendor/`den çağırır, orada kalır; çalışma zamanı yolu yoktur. |
| `src/Kit/IconConceptScanner.php` | İkon-kavram yakınsama kapısının motoru (aşağıda "İkon kavramları"). Çalışma zamanı yolu olmayan geliştirme aracıdır — bir tüketicinin kendi CI'ı onu doğrudan `vendor/mhm/ui-core`'dan `require` eder, bu yüzden orada sevk edilmek zorundadır, ama bir WordPress.org incelemecisi sevk edilen ağacı grep'ler ve sınıf adı + docblock'u `PurityScanner.php`'nin okunduğu şekilde okunur, kapı makinesi gibi. |
| `src-react/` (**dizinin tamamı**) | Paketin JSX ve token **kaynağı**. Build girdisidir; kullanıcının sitesinde onu okuyan hiçbir şey yoktur — WordPress JSX çalıştırmaz, yüklenen şey senin build'inin ürettiği bundle'dır. Ayrıca katman kilidi bileşenini de barındırır; incelemeci onun sınıfını ücretli-özellik kilidi olarak okur. |
| `assets/react/pro.css` | Aynı şeyin stil yarısı. Ücretsiz çekirdek yalnız `react/admin.css` enqueue eder. |
| `README.md` · `README-tr.md` · `package.json` | Geliştirici dokümanı ve build meta verisi. |

🔴 **`src-react/`'i bir bütün olarak çıkar — ve kendi kaynaklarını da onunla birlikte.**
Yalnız kilit bileşenini çıkarmak gerçek bir tüketicide denendi ve **iki kere** yanlıştı:
`src-react/index.js` onu yeniden ihraç ediyor, yani ZIP hem adı incelemecinin grep'inde
tuttu hem **kırık bir import** kazandı. Sonra dizin gidince, o tüketicinin **kendi** sevk
ettiği kaynakları hâlâ oradan import ediyordu — modülsüz importer'lar. Eklentin kendi React
kaynaklarını sevk ediyorsa onlar da ZIP'ten çıkmalı, aynı gerekçeyle: **PHP'nin enqueue
ettiği stil dosyalarını tut, webpack'in yalnız okuduğu `.js`/`.jsx`'i çıkar.** O tüketicide
ölçüldü; iki hatanın her biri birer sürüm turuna mal oldu.

Gerisi sevk edilir ve gerisi **PHP'dir**: `bootstrap.php`, `register.php`,
`src/VersionSelector.php`, `src/Layout/`, `src/Component/`,
`src/Seam/SlotRegistry.php`, `src/Seam/Capabilities.php`. Bunlar çalışma zamanı
kodudur; yukarıdaki hakemlik de zaten bu yüzden birlikte yolculuk etmelerini gerektirir.

🔴 **React modülleri bu listede DEĞİL** — bu sayfanın önceki sürümü *"ürünün gerçekten
import ettiği React modülleri çalışma zamanı kodudur"* diyordu ve bu **yanlıştı**. Ürün
onları **build** zamanında import eder; tarayıcıya ulaşan şey webpack'in ürettiği ve ürünün
kendi `assets/`i altında duran bundle'dır. Bir tüketicinin ZIP'i, derleyemeyeceği JSX'i tam
da bu tek yanlış cümle yüzünden taşıdı.

🔴 **Loader'ı registry üzerinden bağla, bootstrap'ı doğrudan require ederek değil:**

```php
require_once __DIR__ . '/vendor/mhm/ui-core/register.php';
mhmuicore_register( '0.30.0', __DIR__ . '/vendor/mhm/ui-core/bootstrap.php' );
```

`bootstrap.php`'yi doğrudan require etmek `MHMUICORE_VERSION`'ı anında tanımlar
ve başka her kopyanın bootstrap'ını no-op yapar: **en yüksek sürüm değil, ilk
yüklenen eklenti kazanır.** Literal, paketin kendi sürümüyle aynı olmalı — mevcut
tüketicinin yaptığı gibi kendi kapınla kilitle.

#### 🔴 `plugins_loaded` önceliği **0**'da bu pakete DOKUNMA

Boot önceliği 0'dır, dolayısıyla **senin kodun orada olmamalı.** Bu paketin bir
sınıfına uzanan her şey — `new SlotRegistry(...)`, bir `Capabilities` sorgusu,
bir enqueue yardımcısı — **öncelik 1 veya sonrasına** aittir.

Eşit öncelikte WordPress geri çağrıları **kayıt sırasına** göre çağırır ve kayıt
sırası *dosya yükleme* sırasını izler; o da ne açıktır ne de senin kontrolünde.
WordPress etkinleştirmede `active_plugins`'i **sıralar**, bu yüzden
`urun-pro/urun-pro.php`, `urun/urun.php`'den **önce** gelir — `-` `0x2D`, `/`
`0x2F`. Eklentinin dosyası önce yüklenir, `plugins_loaded` geri çağrısı önce
kaydolur ve öncelik 0'da ücretsiz çekirdek henüz hiçbir şey ilan etmemişken koşar.

🔴 **Bu hayal edilmedi, gerçek bir tüketicide ölçüldü:** öncelik 0'da yuva
dolduran bir Pro eklentisi, ücretsiz çekirdeğin henüz açmadığı registry'ye çarptı
ve `InvalidArgumentException` fırlattı — ödeyen müşterinin sitesinde beyaz ekran.
Eklenti `is_declared()` ile korunsaydı **sessizce ölürdü**, ki o daha kötüdür.

İki sonuç ayrı ayrı yazılmayı hak ediyor:

- **Ücretsiz çekirdek yuvalarını tembel ilan etmeli** — registry'yi veren
  erişimciden, bir kancadan değil. O zaman ilk soran açık bir registry bulur ve
  kanca sırası sözleşmeden çıkar.
- **Kendi kopyasını paketlemeyen bir eklenti** sınıflara ancak paketi *paketleyen*
  eklentinin `register.php`'si koştuktan sonra ulaşır. Öncelik 0'da, eklentinin
  dosyası önce yüklenmişken bu olmamıştır — oradaki hata `Class not found`'dur ve
  hiçbir şey açıklamaz. Öncelik 1 veya sonrasında doldur, sorun doğmaz.

### React kiti ve token kaynağı

`src-react/index.js`: `StatCard` · `StatsGrid` · `StatusBadge` · `Pagination` ·
`ProLock` · `Notice` · `Widget` · `Tabs` · `PageHeader` · `DetailList` ·
`DetailLayout` · `ConfirmButton` · `Button` · `DataTable` · `SortHeader` ·
`SelectAll` · `RowSelect` · `SettingRow` (+ önceki `ErrorBoundary`,
`createApiClient`, `useApi`, `createFormatter`). **Her dize prop'tur** — paketin text domain'i yok, çeviriyi ürün yapar.

Tek token kaynağı `src-react/tokens.json`: `npm run tokens:build` `assets/react/admin.css`'teki
`--mhmui-*` bloğunu yeniden üretir, `npm run tokens:check` CI'da sürüklenmeyi kırmızı yapar.
JS tarafında `import { tokens } from '…/src-react'` ile aynı değerler.

### PHP kiti (0.11.0+)

İki fonksiyon, anahtar rakam kartını sunucu tarafında `StatCard` / `StatsGrid` ile aynı DOM
ve sınıf kümesiyle üretir (gate 6 ikisini karşılaştırır):

```php
if ( function_exists( 'mhmuicore_stats_grid_html' ) ) {
	echo mhmuicore_stats_grid_html(
		array(
			array( 'label' => __( 'Pending', 'my-plugin' ), 'value' => number_format_i18n( $pending ), 'tone' => 'warning', 'icon' => 'clock' ),
			array( 'label' => __( 'Balance', 'my-plugin' ), 'value' => $balance_formatted, 'emphasis' => true, 'data' => array( 'stat' => 'balance' ) ),
		),
		4
	);
}
```

Prop'lar: `label`, `value` (zaten biçimlendirilmiş), `icon` (Dashicons soneki — yalnız yönetici
ekranı), `tone` (`success|warning|danger|info|neutral`, başka her şey düşürülür), `sub`,
`delta` (`{direction: up|down|flat, text, label?}`), `emphasis` (bool), `data` (`anahtar => değer` →
`data-anahtar`, anahtarlar `^[a-z0-9]+(?:-[a-z0-9]+)*$`, en çok 32 karakter). İkinci argüman sütun **tavanıdır**; ızgara
CSS'te sarar. Kendi `data` haritanızda `direction` anahtarından kaçının — kit zaten delta
satırında her tanınan yön için `data-direction` basıyor; çakışma imkânsız (farklı elemanlar)
ama bir `[data-direction]` sorgusu ikisiyle de eşleşir.

**0.22.0'dan itibaren** sütun tavanı PHP `is_numeric()` semantiğiyle ayrıştırılır, StatsGrid'in
iki ikizinde aynı (DetailList'in yalnız JSX ikizi var, aynı ayrıştırmayı kullanır): sayı ya da
sayısal dize (`'3'`, `' 3 '`, `'1e1'`, `'.5'`; çevre boşluğu PHP'nin ASCII kümesidir, bölünmez
boşluk sayılmaz) `max( 1, trunc( n ) )` olur; sonlu olmayan sayısal değer (`NaN`, `Infinity`,
`'1e400'`) 1 olur; başka her şey (`'3cats'`, `'0x10'`, `''`, `true`, `null`) üyenin varsayılanına
düşer (StatsGrid'de 4, DetailList'te 2). 0.22.0'dan önce JSX ikizi `'3cats'`'i 3 okuyordu, PHP ise
varsayılana düşüyordu. Bire bir eşlenmeyen tek uç: PHP tamsayı aralığını aşan sonlu değer
(`'1e20'`); PHP onu kırpar, JS korur.

**0.21.0'dan itibaren: "4 ya da 2, asla 3."** Kartlar tavanı 4 ya da 6 olan bir ızgaranın tam
satırlarını dolduruyorsa (tavan 4'te 4, 8, 12… kart; tavan 6'da 6, 12… kart) iki ikiz de
`mhmui-stats-grid--pairs` basar. Izgara o zaman N ya da N/2 sütun çizer, alt satırda tek kart kalan
N−1 dizilimini çizmez. N/2 sütunun sığmadığı darlıkta card-min alt sınırı devreye girer (2 ya da 1
sütun, yetim bırakmaz). Dört kart, tavan 4, 16px kök: 740px ve üstü → 4 · 364–739px → 2+2 (eskiden
552px'ten itibaren 3+1) · daha dar → 1. Eşik `--mhmui-card-min`, `--mhmui-gap` ve tavandan türer;
büyük kök yazı boyutunu (20px kökte 4 sütun 916px'ten itibaren, hesaplanmış; ölçülen: 740px'te 2+2, 920px'te 4) ya da kendi card-min değerinizi
kendiliğinden izler. Diğer sayı ve tavanlarda devreye girmez: tavan 4'te 3 kart bugünkü dizilimini
korur (kural 2+1 çizerdi), tavan 4'te 6 kart da korur (3+3, sonra 4+2), tavan 8 ve üstü hiç
etkilenmez (yarım satır sığmayınca ızgara yine ara sayılara düşer). Prop yok, kararı kart sayısı
verir. Aynı kuralı dört kart için elle yazmış tüketici (Rentiva Pro satıcı paneli, K9) aynı
dizilimi alır. Ama kitin ön yüz kuralı (0,3,0) onun (0,2,0) kuralını geçer; o kopya artık
uygulanmaz ve kaldırılabilir.

**0.12.0'dan itibaren** yön ipucunu artık kit'in kendisi çiziyor — metinden önce `aria-hidden`
bir işaret — çünkü renk tek başına bir eğilimi iletmemelidir (WCAG 1.4.1) ve yön sözlüğünü
yalnız kit bilir. Bu yüzden `delta.text` artık **düz** olmalı: ok yok, işaret yok, o zamandan
beri değişmedi. **<=0.11.x'ten kırıcı değişiklik:** o sürümlerde `delta.text`'in kendi
okunu/işaretini taşıması beklenirdi (kit hiçbir şey eklemiyordu); güncelledikten sonra hâlâ
öyle yazan bir tüketici iki işaret gösterir.

**`flat` de kendi satırını alır, yalnız `up`/`down` değil (0.13.0):** işaret `up` için ↑,
`down` için ↓, `flat` için →  — "veri yok" (`sub` satırı) ile "değişim yok" (`flat` delta'sı)
farklı olgulardır; sıfır bir eğilim sessizce `sub`'a düşüp sayısını kaybetmemeli. `flat` her
iki stil dosyasında da kendi rengini taşımaz (temel delta rengi zaten nötr) — → işareti tek
ipucudur. **<=0.12.x'ten davranış değişikliği:** `flat` bir delta eskiden hiç satır basmazdı,
`sub` verilmişse ona düşerdi. **`flat` bir delta'yı `sub` ile birlikte veren bir kart artık
`sub` satırını sessizce kaybeder** — `delta.direction` tanındığı an delta satırı `sub`'ın
önüne geçer, `up`/`down`'ın zaten sahip olduğu önceliğin aynısı. `sub`'ın bir `flat` delta'nın
arkasından göründüğüne güveniyorsanız, o `delta`'yı artık geçmeyin (ya da aynı metni tek
başına `sub`'a taşıyın).

**0.13.0'dan itibaren** `delta.label`, bu yön ipucuna erişilebilir bir ad kazandırmanın yolu:
isteğe bağlı bir dize, TÜKETİCİ tarafından zaten çevrilmiş (örn. `"artış"` / `"azalış"` /
`"rose 5% this month"`) — bu paketin text domain'i yok, kendisi bir dize uyduramaz. Verildiğinde
her iki render de onu `aria-hidden` işaretten hemen sonra, görsel olarak gizli bir
`<span class="mhmui-stat-card__delta-sr">` içine koyar; ekran okuyucu etiket + metni birlikte
okur (örn. "artış 3 this month"). **`delta.label` yoksa yukarı/aşağı ekran okuyucuda hâlâ aynı
seslenir** — 0.12.0'ın işareti `aria-hidden`, `data-direction` de erişilebilir ad değil —
davranış tam olarak 0.12.0'daki gibidir, kit varsayılan bir metin uydurmaz. Diğer her metin
prop'u gibi escape edilir (PHP'de `esc_html`; React metin çocuklarını kendisi escape eder).

**0.13.1'de düzeltildi** — ön yüzdeki `StatCard`'ın değer/etiket hiyerarşisi (sayının
etiketine baskın gelmesi, bir KPI kartını KPI kartı yapan şey) gerçek bir temanın kendi
CSS reset'ine kaybediyordu. Bildirimler `assets/react/front.css`'in sıfır özgüllükteki
`:where(...)` skin bloğunun içindeydi, ve tipik bir tema reset'i (`p, … { font-size: 100%;
font-weight: inherit }`, özgüllük 0-0-1 — kasıtlı bir tema tipografisi bile değil) onu
yeniyor, değer etiketiyle aynı boyut ve ağırlıkta render ediliyordu. Hiyerarşi bildirimleri
(değerde `font-size`, `font-weight`, `line-height`, `font-variant-numeric`; etikette
`font-size`, `letter-spacing`, `text-transform`; `sub`/`delta`'da `font-size`) artık
sarmalanmamış bir kuralda 0-2-0 özgüllükte duruyor — bu stil dosyasının yapı kurallarının
zaten kullandığı özgüllük — böylece tek elemanlık bir reset'i yeniyorlar. Renk hâlâ
`:where(...)` içinde: o kısım kasıtlı olarak sıfır özgüllükte kalıyor, böylece bir tema
0-0-0'ı herhangi gerçek, **katmansız** bir seçiciyle yenerek onu restyle edebilir (aşağıda
*Kademe katmanları*'na bakın). Admin tarafında hiçbir
şey değişmedi (`admin.css` bunu hiç `:where()` içine sarmamıştı). **Temanız eski 0-0-0
kuralını gerçek bir seçiciyle yenerek ön yüz değer/etiket tipografisini kasıtlı olarak
restyle ediyorduysa**, seçiciniz artık kitin 0-2-0'ını en az yakalamalı ya da geçmeli.
İkisi de çalışır:

- **aynı 0-2-0 seçici, kitin `front.css`'inden sonra yüklenerek** — ör. kitin handle'ına
  bağımlı bir stil dosyasında `.mhmui-front .mhmui-stat-card__value { … }`; eşit
  özgüllükteki çekişmeyi sonra gelen kuralınız kazanır; ya da
- **daha yüksek özgüllüklü bir seçici**, yükleme sırasından bağımsız kazanır — ör.
  `.temaniz .mhmui-front .mhmui-stat-card__value` (0-3-0) ya da
  `.mhmui-front p.mhmui-stat-card__value` (0-2-1).

Tek başına `.mhmui-stat-card__value` ya da `.mhmui-stat-card__label` yalnızca 0-1-0'dır
ve ne kadar geç yüklenirse yüklensin kitin kuralını **ezemez**.

**Kademe katmanları ve `!important`.** Yukarıdakilerin hepsi **normal** bildirimlerle
ilgilidir ve geçersiz kılmanızın **katmansız** olduğunu varsayar. Kitin stil dosyaları
bilerek katmansızdır ve hiçbir şeyi `!important` bildirmez (`tests/Gate/layout.test.js`'teki
bir kapı bunu böyle tutar). CSS kademesi size bundan sonra tam olarak iki kazanma yolu bırakır:

1. **Katmansız, normal bir bildirim** — 0-2-0'ı yakalayan ya da geçen; yukarıdaki iki yol.
   `@layer` içindeki normal bir bildirim kite **her zaman kaybeder** — daha özgül olsa ve
   sonra yüklense bile, sıfır özgüllükteki renk kurallarına karşı bile: normal bildirimlerde
   katmansız, özgüllüğe bakılmadan önce katmanlıyı yener.
2. **Herhangi bir `!important` bildirim** — katmanlı ya da değil, hangi özgüllükte olursa
   olsun. Kademe, `!important` için katman önceliğini tersine çevirir ve her `!important`
   her normal bildirimi yener; kitte hiç olmadığı için sizinki kazanır. Geçersiz kılmalarını
   bilerek bir katman içinde tutan tasarım sistemleri için kaçış kapısı budur.

0.13.1 yüklü canlı bir sayfada ölçüldü; her geçersiz kılma 40px / kırmızı veriyor:

| Geçersiz kılma | Sonuç |
|---|---|
| normal, katmansız, kitten sonra yüklenen aynı 0-2-0 seçici | kazanır |
| normal, katmansız, daha yüksek özgüllüklü seçici | kazanır |
| normal, **`@layer` içinde**, çok daha özgül bir seçici bile | **kaybeder** |
| normal, `@layer` içinde, 0-0-0 skin'e karşı etiket rengi | **kaybeder** |
| **`@layer` içinde `!important`**, değer boyutu ve etiket rengi | kazanır |
| **katmansız `!important`**, tek başına 0-1-0 bir sınıf bile | kazanır |

Kit katman tuzağını kendisini bir katmana taşıyarak kaldıramaz: o zaman temanın katmansız
CSS reset'i kitin hiyerarşisini yeniden yener — 0.13.1'in düzelttiği kusurun ta kendisi.

Bu 0.11.0 bileşenleri 0.11.0 stil dosyasını ister — `mhmuicore_enqueue_kit()` üzerinden
enqueue edin ki yükleyici kazanan kopyayı sunsun; daha eski bir stil dosyasının altında
ızgaranın sütunu olmaz.

Şeridi yüzey kapsamına sarın ve stil dosyasını enqueue edin:
`<div class="mhmui-admin">…</div>` + `mhmuicore_enqueue_kit( 'admin', $your_vendor_ui_core_root )`
(ön yüz: `mhmui-front` / `'front'`).

Escape'i echo'da yapın — sarmalayıcılar escape edilmiş HTML döndürür, ama hiçbir kural
dosyanız bunu WordPress.org incelemecisine söyleyemez:

```php
if ( function_exists( 'mhmuicore_stats_grid_html' ) ) { // yükleyiciyi daha eski bir ui-core kopyası kazanmış olabilir
	echo wp_kses_post( mhmuicore_stats_grid_html( $cards, 4 ) );
}
```

**Eklentiniz WordPress.org'dan geçiyorsa (ya da Plugin Check koşuyorsa), sarmalayıcıları
`phpcs.xml`'inizde `customEscapingFunctions` altına yazmayın.** Bu yalnız yerel WPCS
koşumunuzu susturur: Plugin Check kendi `WordPress` standardını koşar ve sizin kural
dosyanızı hiç okumaz, aynı echo ona göre hâlâ `EscapeOutput.OutputNotEscaped`'dır. Açık,
kabul kapısı koşana kadar görünmez (ölçüldü: bir tüketicinin CI'ında altı hata, 2026-09-19).
Plugin Check'le hiç karşılaşmayan bir eklenti bu girdiyi kullanabilir, ama echo'da escape
etmek sevk ettiğiniz her ağaçta tek bir çıta tutar.

`wp_kses_post()`'un koruduğu: çekirdeğin varsayılan izin listeleriyle, kitin çizdiği her dal
(dashicon span'ı, ton/vurgu sınıfları, `aria-hidden`, `data-*` kancaları, delta işareti ve
erişilebilir adı, ızgaranın `style="--mhmui-columns:N"`'i) **WordPress 7.0+** üzerinde onu
bayt bayt geçer. Satır içi stilde özel özellik ataması `safecss_filter_attr()` tarafından
6.1.0'dan beri kabul edilir. `data` anahtarları tire ile ayrılmış `[a-z0-9]` öbekleridir
(0.22.0'da sıkılaştı: başta, sonda ya da art arda tire WordPress ≤ 6.5'te kses tarafından
siliniyordu, kit artık bunu üretmez). `wp_kses_allowed_html` ya da `safe_style_css`
filtreleyen bir eklenti bunları yine silebilir. Entegrasyon takımı bunu CI'ın koştuğu
her WordPress sürümünde (7.0, 7.1 ve 7.2) sabitler: `tests/Integration/KitEscapingTest.php`; kses'in sileceği
bir kit değişikliği önce orada düşer.

### Sayfa düzeni (0.11.0+)

| Yüzey | Markup | Kural |
|---|---|---|
| admin | `<div class="mhmui-admin mhmui-admin-page">` | tam genişlik akar; `mhmui-measure`'ı bir **form sütununa** koy, sayfaya asla |
| front | `<div class="mhmui-front mhmui-front-page">` | ortalanır, `--mhmui-page-max`'te sınırlanır; adlandırılmış sorgu konteyneri `mhmui-page` |

**Her iki kabuk sınıfı da üzerinde bulunduğu elemanın başka HİÇBİR yerden
yatay margin taşımamasını şart koşar** — ne tema sarmalayıcısının marginini,
ne bir sayfa oluşturucu bölümünün marginini, ne de satır içi
`style="margin:…"`'i. İkisi de kutusunu konteynerinin `width: 100%`'ü olarak
hesaplar; bu paketin bilmediği bir margin (yönetici tarafında WP
çekirdeğinin kendi `.wrap`'i, ön yüzde bir tema/sayfa oluşturucu
sarmalayıcısı) kutuyu konteynerinden tam o margin kadar taşırır. Yönetici
tarafında ölçüldü (2026-09-18): `.mhmui-admin-page`, WP çekirdeğinin
`.wrap`'iyle (`margin: 10px 20px 0 2px`) aynı elemanın üzerinde durur; o
sabit marginin üstüne `width: 100%` zorlamak sayfanın dördüncü KPI kartını
kesti ve yatay kaydırma çubuğu büyüttü. `.mhmui-front-page` de aynı ölçüde
açıktır — onu temanızdan ya da bir sayfa oluşturucu bölümünden margin alan
bir elemana koyarsanız aynı taşma orada da tekrarlanır.

Ön yüz düzenleri viewport'u değil konteyneri sorgular:
`@container mhmui-page (width < 40rem) { … }`. Eşikler sabit sayılardır (özel özellikler bir
konteyner koşulunda kullanılamaz): **narrow < 40rem ≤ medium < 64rem ≤ wide**. `position: fixed`
kaplamaları kabuğun dışında tutun.

### İkon kavramları (0.14.0+)

`icon` bir KAVRAM alır; bilinmeyen bir değer yine de ham bir Dashicon soneki
olarak basılır, yani her 0.13 çağrı yeri çalışmaya devam eder. Hiçbir kavram
adı bir Dashicon adı **değildir** — bu kural kapıyla zorlanır
(`tests/Integration/IconVocabularyTest.php`), çünkü gerçek bir ikonu gölgeleyen
bir kavram, mevcut bir çağrı yerinin ne çizdiğini sessizce değiştirirdi.

| Kavram | Dashicon | Kavram | Dashicon |
|---|---|---|---|
| `revenue` | `money-alt` | `pending` | `clock` |
| `total` | `chart-bar` | `active` | `yes-alt` |
| `count` | `list-view` | `new` | `plus-alt` |
| `rate` | `chart-line` | `returning` | `update` |
| `customers` | `admin-users` | `time` | `calendar-alt` |
| `items` | `products` | `place` | `location-alt` |

**İkonlar nerede çalışır:** yalnız yönetici ekranı. `mhmuicore_enqueue_kit('front')`
`dashicons` bağımlılığı bildirmez ve `front.css` hiçbir ikon kaynağı sevk etmez,
yani ön yüzde span render edilir ama glif çizilmez. Bilerek böyle: ücretsiz bir
çekirdeğin her sayfası tek bir kart için çekirdeğin ikon fontunu taşımamalı.
Ön yüz ikonları satır içi SVG katmanıyla gelecek.

**Kendi kavramlarınızı kaydetmek** — `plugins_loaded` önceliği >= 1'de (paket
0'da boot eder) ve **her bundle'da ayrı ayrı**:

```php
\MHMUiCore\Kit\Icons::register( array( 'vehicles' => 'car', 'bookings' => 'calendar' ) );
```

```js
import { registerIcons } from '@mhm/ui-core';
registerIcons( { vehicles: 'car', bookings: 'calendar' } );
```

🔴 **Kendi kavram adınız da bir Dashicon adı olamaz.** Yukarıdaki tablonun
üstünde verilen kural — hiçbir kavram adı bir Dashicon adı değildir —
`IconVocabularyTest` tarafından `Icons::map()` gezilerek zorlanır, ama bu
paketin kendi CI'ında `$registered` boştur: kapı yalnız tohum tabloyu ölçer,
sizinkini değil. `array( 'calendar' => 'calendar-alt' )` kaydederseniz —
`.dashicons-calendar` gerçek bir Dashicon sonekidir — o andan sonra hâlâ
`'icon' => 'calendar'` yazan her ham-sonek çağrı yeri sessizce başka bir ikon
(`calendar-alt`) çizer, çünkü `resolveIcon()` ham soneke düşmeden önce sizin
kaydınıza bakar. Bu, iki bağımsız denetimin `location` için bloke edici saydığı
kırılmanın aynı sınıfı. **Kendi ağacınızda nasıl ölçersiniz:**
`IconVocabularyTest`'i koşturmadan önce kendi `register()` çağrınızı
(bootstrap'ınızdan ya da bir CI fixture'ından) yükleyin — test `Icons::map()`'i
gezdiği için o an kayıtlı olanı da ölçer, yalnız tohumu değil.

PHP registry'si kazanan ui-core kopyasına aittir ve sitedeki her eklenti
tarafından paylaşılır. JS'inki **öyle değil**: onu import eden bundle'da yaşar,
yani ikinci bir eklentinin bundle'ının kendi `registerIcons` çağrısına ihtiyacı
vardır.

**Yakınsama kapısı** — tarayıcı sevk edilir, `bin/` sevk edilmez:

```php
<?php // KENDİ deponuzdaki bin/check-icon-concepts.php
require 'vendor/mhm/ui-core/src/Kit/Icons.php';
require 'vendor/mhm/ui-core/src/Kit/IconConceptScanner.php';
\MHMUiCore\Kit\Icons::register( require 'config/icon-concepts.php' );

// KENDİ sarmalayıcı adlarınıza çıpalayın: bu paketin kendi fonksiyon adları,
// kiti sarmalayan bir üründe sıfır çağrı yeri bulur (Rentiva'da ölçüldü, 2026-09-20).
$r = ( new \MHMUiCore\Kit\IconConceptScanner( array( 'YourPlugin\\Kit::grid', 'ui-core/src-react/components/Stat' ) ) )
	->scan( array( 'src', 'src-react' ) );

if ( 0 === $r['files'] || 0 === $r['concepts'] + count( $r['raw'] ) + count( $r['unknown'] ) ) {
	fwrite( STDERR, "EMPTY-SET: the gate measured nothing\n" );
	exit( 2 );
}
exit( array() === $r['raw'] ? 0 : 1 );
```

**WordPress.org'a gönderiyorsanız:** tarayıcıyı son ZIP'ten çıkarın — o
geliştirme aracıdır ve bir incelemeci sevk edilen ağacı grep'ler:

```
/vendor/mhm/ui-core/src/Kit/IconConceptScanner.php
```

Kör noktalar (tarayıcının kendi docblock'unda da var): bir değişkendeki ikon
adı, `sprintf()` ile kurulmuş biri, dinamik bir JSX prop'u, çok satırlı bir
nesne literali, bir template literal, tırnaklı bir anahtar ve hiçbir çıpadan
söz etmeyen her dosya.

### Dikey ritim (0.14.0+)

`.mhmui-stats-grid` artık `margin-top` taşımıyor. Sayfa kabuğu
(`.mhmui-admin-page` / `.mhmui-front-page`) kit üyesi çocuklarını
`--mhmui-space-3` ile aralıyor. Çekirdeğin başlık, paragraf ve bildirim
aralaması dokunulmadan kalıyor. Kabuğu kullanmayan bir yüzey ritim almaz;
bir sarmalayıcı içine yerleşmiş bir ızgara kendi sarmalayıcısı tarafından
aralanır.

Ritim üyeleri: `.mhmui-stats-grid`, `.mhmui-widget`, `.mhmui-pagination`, `.mhmui-notice`, `.mhmui-tabs`, `.mhmui-page-header`, `.mhmui-detail-layout`, `.mhmui-toolbar`, `.mhmui-table-card`, `.mhmui-tabs-bar`, `.mhmui-section`

**0.24.0 varsayılan değişikliği:** kabuğun doğrudan çocuğu olan ve öncesinde
bir kardeşi bulunan DataTable (`.mhmui-table-card`) artık üstünden 12px alır
(önce: 0). Yükleyici en yeni kopyayı site genelinde servis eder; yani bu,
yeniden derlemeden görünür. Onu zaten kendisi aralayan bir ekran -- örneğin
kendi `gap`'i olan bir flex sütunu da olan bir kabuk -- kendi boşluğunu
düşürmeli, yoksa ikisi toplanır.

Yalnız kabuğun bu sınıflardan birini taşıyan DOĞRUDAN çocuğu aralanır. Kendi
bloğunuz (kendi sınıfınızla bir süzgeç çubuğu, bir düğme satırı) kabuktan
boşluk almaz -- yalnız kendi taşıdığı dış boşluk kalır, düz bir `div` için bu
sıfırdır. Bir üye sınıfa koyun ya da bir üyenin içine alın -- kendi
bloğunuz için o sınıf `.mhmui-section`'dır (0.27.0+, aşağıda).

**0.24.0: `.mhmui-toolbar`**, iki blok arasındaki eylem satırıdır (KPI bandının
altındaki, tablonun üstündeki düğmeler): 8px boşluklu (`--mhmui-space-2`),
satır kıran bir flex satırı; kendi dış boşluğu yok, iki kitte de var (ön yüzde
sarmalayıcı `mhmui-front mhmui-front-page`'dir ve çekirdeğin `.button`
sınıfları yalnız yöneticide biçimlenir -- orada temanızın düğmelerini
kullanın). Yalnız işaretleme, bileşen yok:

```html
<div class="mhmui-admin mhmui-admin-page">
	<!-- StatsGrid -->
	<div class="mhmui-toolbar">
		<a class="button button-primary" href="…">Yeni ekle</a>
		<a class="button" href="…">Dışa aktar</a>
	</div>
	<!-- DataTable (.mhmui-table-card) -->
</div>
```

**Alt sayfalar geri bağlantı taşır.** Bir listeden açılan ekran (ayrıntı,
düzenle, ekle), kabuğun ilk çocuğu olarak `back`'i o listeyi gösteren bir
`PageHeader` ile başlar. Üst düzey bir ekranın (listenin kendisi, bir ayar
sayfası) geri bağlantısı yoktur: dönüş yolu yönetici menüsüdür.

```jsx
<div className="mhmui-admin mhmui-admin-page">
	<PageHeader
		back={ { label: __( 'All bookings', 'my-plugin' ), href: listUrl } }
		title={ booking.title }
		level={ 1 }
	/>
	{ /* … */ }
</div>
```

`back.label` ya da `back.href` boşsa `PageHeader` bağlantı çizmez; yani adresi
eksik geçen bir alt sayfa dönüş yolunu sessizce kaybeder -- alt sayfalarınızın
`.mhmui-page-header__back` çizdiğini test edin. Paket yalnız kendi yarısını
denetleyebilir: ritim listesi iki kitte ve bu README'de aynıdır, `PageHeader`
bağlantıyı `back`'ten çizer (`tests/Gate/layout.test.js`,
`PageHeader.test.jsx`). Hangi ekranınızın alt sayfa olduğunu yalnız siz
bilirsiniz.

### Detay görünümleri (0.15.0+)

0.15.1: ConfirmButton'ın kuralları WordPress çekirdeğinin `.wp-core-ui .button`
(0,2,0) ve `:hover/:focus/:active` (0,3,0) kurallarını geçiyor -- 0.15.0'da
wp-admin'de kaybediyordu (40px hedef, odakta dolgusunu kaybeden birincil onay).
Görünür değişiklik: kilitli ya da meşgul birincil onay, soluk accent dolgu
yerine yüzey renginde ve çekirdeğin gri metniyle çizilir; artık hiçbir şey
soluklaştırılmaz.

0.15.2: 44px hedefler liste tablosunun `.tablenav`'ında ve bir
`.button-group.button-small` içinde de korunur; kilitli danger onay kırmızı
kenarlığını da bırakır. `PageHeader`, `back.label` yoksa, boolean ise ya da
boş/boşluk dizgeyse geri bağlantı çizmez; `id`'siz `Tabs` öğeleri artık React
anahtarı paylaşmaz; `DetailList`, `columns` sayıyla başlamıyorsa 2 sütuna
düşer ve boolean değerde `emptyText` gösterir -- boolean'ı kendiniz
biçimlendirin.

Bir detay ekranı için beş üye: `Tabs` (sayfa bölümleri gerçek bağlantılar,
`aria-current="page"`; rozetin rakamı `aria-hidden`, anlamı `badgeLabel`),
`PageHeader` (geri bağlantısı; varsayılan `h2` — sayfanın `h1`'i WordPress'in),
`DetailList` (`<dl>`; `''`/`null`/`undefined` `emptyText` gösterir, `0` bir
değerdir; ton metni boyamaz, önüne nokta koyar), `DetailLayout` (ana sütun +
dar kapta alta inen yapışkan yan sütun) ve `ConfirmButton` (`window.confirm`
yerine sayfa içi iki adımlı onay; hatayı tüketici `onConfirm` içinde yakalar,
red yutulmaz). Kabuğun ritmi artık `.mhmui-tabs`, `.mhmui-page-header` ve
`.mhmui-detail-layout`'u da aralıyor.

`Tabs`'ın PHP ikizi var: `mhmuicore_tabs_html( array $props )`. Daha eski bir
kopya yükleyiciyi kazanabildiği sürece çağrıyı `function_exists()` ile koru ve
çıktıyı `wp_kses_post()` ile bas. 0.11.0'daki gibi yeni JSX yeni stil dosyasını
ister — `mhmuicore_enqueue_kit()` ile yükle.

### Bilerek yapılmayanlar

- **Rentiva göç etmedi.** Paket ikinci bir tüketicinin sınamasından geçmeden Rentiva'nın 16 bloğunu
  ve widget'larını fabrikaya taşımak, tek örneğe karşı yeniden yazım olurdu. Fabrika Rentiva'nın en
  büyük bloğunu **yeniden üretebildiğini** test olarak kanıtladı; taşıma, Rentiva'nın kendi
  penceresinde ve kendi sırasında.
- **Layout kalıcılığı (AtomicImporter, rollback, audit) üründe.** Hiçbir ürünün ikinci bir kopyaya
  ihtiyacı yok; ihtiyaç doğduğunda taşınır.
- **npm registry'ye yayın yok.** `package.json` artefakt olarak hazır (`main`, `exports`,
  `peerDependencies`); tüketiciler bugün `vendor/mhm/ui-core/src-react` yolundan import ediyor.

## Nerede kullanılıyor?

| Eklenti | Nasıl geliyor |
|---|---|
| `mhm-rentiva` (ücretsiz, WP.org) | `composer.json` → `mhm/ui-core`, ZIP'e dahil |
| `mhm-rentiva-pro` (lisanslı) | aynı sürüm zorunlu — `check-uicore-parity` kapısı bunu kilitler |

🔴 **İki eklenti de kendi kopyasını taşır ve kendi kopyasını kaydeder.** Aynı sitede ikisi
birden varsa, `plugins_loaded` önceliği 0'da **en yüksek sürüm** kazanır ve yalnız o boot eder.
Kaydetmeyen eklenti bu yarışa hiç girmez — bu, 2026-08-27'ye kadar Pro'nun durumuydu ve Pro'yu
sessizce Lite'ın boot etmesine bağımlı kılıyordu.

## Yeni bir eklentiye nasıl eklenir?

🔴 **Paket yeni bir ürüne kendiliğinden girmez.** Dört elle adım ister ve her adımın kayıtlı bir
kırılma biçimi vardır. Aşağıdaki değerler 2026-09-03'te v0.8.0'a karşı ölçüldü.

**1. Composer — depo + require.** Paket Packagist'te **değil**, o yüzden `require` tek başına
yetmez; VCS deposu da tanıtılır:

```jsonc
"repositories": [
    { "type": "vcs", "url": "https://github.com/MaxHandMade/mhm-ui-core" }
],
"require": { "mhm/ui-core": "^0.7" }
```

🔴 `^0.x` **yamayı** kendiliğinden alır, **minörü almaz**. Bu bilinçlidir: sevk yüzeyi değişince
minör bump edilir ve alım kararı tüketicinin olur.

**2. Kayıt + sürüm literali.** `## Nasıl kullanılır?` bölümündeki iki satır. Sürüm dizesi elle
yazılır ve kurulu paketle aynı olmak zorundadır — düşük yazmak eski bir kopyanın yarışı
kazanmasına yol açar ve **sessizdir**. Bu yüzden `bin/check-uicore-version.php` kapısı da
kopyalanır; ölçüldü ki bu literal üç sürüm boyunca sürüklenmiş ve hiçbir kapı görmemişti.

**3. `.distignore` — beş satır, yirmi sekiz değil.** Composer kurulumu paketin `export-ignore`
kurallarına uyar: `tests/` · `bin/` · `docker/` · `.github/` ve linter yapılandırmaları
tüketicinin ağacına **hiç inmez** (ölçüldü: `vendor/mhm/ui-core` 28 dosya taşıyor, hepsi sevk
yüzeyi). Dolayısıyla onları tek tek dışlayan satırlar ölü koddur. Gereken yalnız bu:

```gitignore
/vendor/*
!/vendor/mhm/
/vendor/mhm/ui-core/README.md
/vendor/mhm/ui-core/README-tr.md
/vendor/mhm/ui-core/package.json
```

🔴 **Sıra anlamlıdır:** `/vendor/*` + negation bilinçli — `/vendor/` dizini toptan dışlanırsa
içindeki hiçbir şey geri alınamaz. Ve üç dışlama satırı `!/vendor/mhm/`'den **sonra** gelmek
zorundadır; son eşleşen kazanır.

🔴 **`package.json` neden vendor'da kalıp ZIP'ten çıkıyor:** içinde `"sideEffects": false` var
ve webpack `src-react/` modüllerini bundle ederken onu okur. Paketten `export-ignore` ile
atılsaydı tree shaking sessizce kapanırdı. ZIP'e girmemesinin sebebi ayrı: o noktada derleme
çoktan bitmiştir. İki mekanizma birbirinin yedeği değil, iki farklı ana ait.

📌 README'ler ZIP'e girmez ama vendor'da kalır; birçok eklentinin kendi `.distignore`'unda
çapasız bir `README.md` deseni vardır ve ui-core'unkini de tesadüfen yakalar. Yukarıdaki satırlar
o tesadüfe güvenmez.

**4. Pro'su olan üründe beşinci adım.** Lite ve Pro **aynı** ui-core sürümünü istemek zorundadır;
parite kapısı eşitlik arar, uyumluluk değil.

## Nasıl kullanılır?

**1. Kayıt** — tüketici eklentinin ana dosyasında, `plugins_loaded`'dan önce:

```php
require_once __DIR__ . '/vendor/mhm/ui-core/register.php';
mhmuicore_register( '0.30.0', __DIR__ . '/vendor/mhm/ui-core/bootstrap.php' );
```

🔴 Sürüm dizesi **elle yazılır** (kayıt, herhangi bir bootstrap yüklenmeden önce koşar) ve
kurulu paketle aynı olmak zorundadır. Düşük yazmak, eski bir kopyanın yarışı kazanmasına yol
açar ve **sessizdir** — o yüzden her iki eklentide de `bin/check-uicore-version.php` kapısı var.
Ölçüldü: bu literal üç sürüm boyunca sürüklenmiş ve hiçbir kapı görmemişti.

**2. React yönetici sayfası** — dört adımı tek çağrı yapar (REST nonce middleware'i istek
başına bir kez, `wp-components` stili, `@wordpress/scripts`'in ürettiği bağımlılık listesi ve
sürümüyle bundle, ve JSON çeviri katalogları):

```php
if ( function_exists( 'mhmuicore_enqueue_react_page' ) ) {
    mhmuicore_enqueue_react_page( array(
        'page'          => 'dashboard',        // build/admin/dashboard.js
        'base_dir'      => MY_PLUGIN_DIR,      // sonunda taksim
        'base_url'      => MY_PLUGIN_URL,
        'handle_prefix' => 'my-plugin-react-', // handle = önek + page
        'version'       => MY_PLUGIN_VERSION,  // yalnız yedek
        'text_domain'   => 'my-plugin',
    ) );
}
```

🔴 **`function_exists()` ile koru:** sitede kazanan kopya daha eski olabilir, o zaman bu
fonksiyon yoktur. Üç şeyi bilerek yapmaz: altı zorunlu anahtarın **varsayılanı yoktur**
(paketin text domain'i ve sabitleri yok, boş dize de reddedilir — tanımsız bir sabitin çöktüğü
şekil budur) · çağıranın `version`'ı **manifest'i ezmez** (o bir içerik hash'idir; tersi, eski
cache anahtarıyla yeni bayt sevk eder) · dizi argüman alır, çünkü paket API'sine **yalnız
ekleme** yapabilir.

**3. Varlık bulucular** — `mhmuicore_version()` · `mhmuicore_asset_path()` ·
`mhmuicore_asset_url()`. Hepsi **boot eden kopyaya** göre çözülür.

**4. Paylaşılan JS** (`src-react/`) — `createFormatter` · `createApiClient( ns, apiFetch )` ·
`useApi` · `ErrorBoundary`. Göreli yolla import edilir:
`../../vendor/mhm/ui-core/src-react/...` (çıplak `@mhm/ui-core` **kullanılamaz**).

🔴 **Uç haritası pakete AİT DEĞİLDİR.** Paylaşılan olan **fabrikadır**; her eklenti kendi REST
uç haritasını kendi taşır. Bu kural 2026-08-27'de pahalıya öğrenildi: Pro'nun beş yönetici
ekranı Lite'ın haritasını okuyordu, WP.org ayrıştırması o haritadan ücretli bölümleri sildi ve
beş ekran birden kırıldı.

## Değişmez kurallar

- **Sürüm yalnız EKLER.** Kaldırılan veya yeniden adlandırılan API, sahadaki eski tüketiciyi
  kırar. `0.2.0` bilinçli olarak geriye uyumluluk takma adı bırakmadı (gerekçesi README.md'de).
- **Locator'lar `bootstrap.php`'de, `register.php`'de değil.** İkisi **farklı kurallarla**
  seçilir: `register.php` → `function_exists()`, yani **ilk yükleyen** kazanır; `bootstrap.php`
  → **en yüksek sürüm** kazanır. Karıştırmak, varlık yolunun eski bir kopyadan gelmesi demektir.
- **Tag = dağıtım, ama yalnız aralık içindeyse.** `^0.3`'e sabitlenmiş bir tüketiciye `v0.4.x`
  **inmez**; ancak constraint bilerek yükseltilince gelir.
- **Paket, içine gireceği ağaçtan daha gevşek denetlenemez.** PHPCS burada `WordPress-Extra`
  koşar; daha dar bir setle "temiz" görünüp tüketicinin kapısını kırmıştı (v0.4.0 → v0.4.1).

### Tasarım çizimi varyantları (0.16.0+)

Aşağıdakilerin hepsi opt-in; tek istisna uyarı rozetinin mürekkebi. Bir
tüketicinin `^0.15`'ten `^0.16`'ya geçmesi minör bir yükseltmedir; yeni
proplardan hiçbirini vermeyen çağrı 0.15.2 işaretlemesini bayt bayt korur.

**Tek varsayılan değişiklik.** `.mhmui-status--warning` metni artık 4.5:1'in
altında kalan `#b08000` yerine `--mhmui-warning-ink` (`#8a6100`, açık uyarı
dolgusu üstünde 4.5:1) tokenını okur. Uyarı rozetleri her yerde koyulaşır; eski
rengi ezen sayfa kendi ezmesini silebilir.

**Yeni tokenlar** (eklemeli, admin ve front kapsamı): `--mhmui-warning-ink`,
`--mhmui-border-divider` (`#dcdcde`), `--mhmui-text-secondary` (`#50575e`),
`--mhmui-danger-ink` (`#b32d2e`), `--mhmui-border-strong` (`#8c8f94`).

**Yeni `Button` bileşeni** (`variant` primary | secondary | danger | plain |
neutral; `size` md 36px | sm 32px; ikisi de 782px ve altında 44px). Etiket
`children`, isteğe bağlı dekoratif `icon` önüne gelir, `href` verilirse `<a>`
çizilir. `disabled`, `aria-disabled`'dır: öğe odağını korur, devre dışı bir
bağlantı `href`'ini kaybeder. **0.23.0'dan itibaren** bağlantı `target` ve `rel` de
alır (ör. `target="_blank" rel="noopener noreferrer"`); düğme ikisini de yok sayar.

**Mevcut üyelerde opt-in proplar:**

- `Tabs`: `variant="underline"`, `showZero` (0 sayısı için de rozet çizer) ve
  öğe başına `badgeTone` (success | warning | danger | info | neutral). PHP
  ikizi `mhmuicore_tabs_html()` aynı üçünü alır. Yalnız CSS'ten oluşan
  `.mhmui-tabs-bar`, sekmeleri ve sondaki bir denetimi sarar.
- `Pagination`: `variant="footer"` (tablo kartı alt bilgisi), `summary` (solda
  aralık metni, yalnız footer) ve `labels.page`.
- `Widget`: `level={2}` ve `variant="plain"` (başlık bandı yok; kartın kendisi
  boşluk taşır).
- `ConfirmButton`: `size="compact"` (36px, 782px ve altında 44px).
- `PageHeader`: `badges[]` (`{ text, tone? }`, `badge`'den sonra daha fazla
  rozet) ve `level={1}` için sayfa düzeyi stil (`h1.mhmui-page-header__title`);
  varsayılan `h2`/`h3` 0.15.x ağırlığını korur.

0.11.0'daki gibi yeni JSX ve CSS birlikte gelir: stil dosyasını
`mhmuicore_enqueue_kit()` ile yükleyin.

### Katlanabilir Widget (0.17.0+)

Bir tüketicinin `^0.16`'dan `^0.17`'ye geçmesi minör bir yükseltmedir. Aşağıdakilerin
hepsi opt-in; istisna iki varsayılan görünüm değişikliği. Yeni proplardan hiçbirini
vermeyen bir `Widget` çağrısı 0.16.0 işaretlemesini bayt bayt korur.

**İki varsayılan görünüm değişikliği.**

1. Sayfa düzeyindeki `h1.mhmui-page-header__title` artık WordPress çekirdeğinin
   `.wrap h1` dolgusunu (`9px 0 4px`) devralmaz. Bu dolguyu dengelemek için ezme
   yazmış sayfa onu silebilir.
2. `Tabs variant="underline"` şeridi dar kaplarda taşmak yerine kendi çubuğunun
   içinde kayar ve odak halkası içeri çizilir.

**`Widget` katlanabilir** (opt-in): `collapsible`, `defaultOpen` (varsayılan true),
`storageKey`, `open` (kontrollü) ve `onToggle( next )`. Başlığın içinde
`aria-expanded` / `aria-controls` taşıyan bir aç/kapa düğmesi durur; gövde monte
kalır (`hidden`), yazılan girdi kaybolmaz; `actions` yalnız açıkken çizilir; tüm
başlık satırı tıklanabilir; kart odak gövdedeyken ya da başlık eylemlerindeyken kapanırsa odak düğmeye döner.
Düğme 782px ve altında 44px'tir, ok `prefers-reduced-motion` altında animasyonsuzdur.
Yeni sınıflar: `mhmui-widget--collapsible`, `mhmui-widget--collapsed`. Gövde kimliği
React `useId()`'den gelir ve `:` içerir; bu kimlikle yapılan CSS seçici ya da
`querySelector` aramaları kaçışlanmalıdır (`CSS.escape()`).

**Yeni adlandırılmış dışa aktarımlar:** `usePersistentOpen( storageKey, defaultOpen )`
(`'1'` / `'0'` olarak `localStorage`'a yazar, depolama yoksa sessizce düşer) ve
`useContainerWidth( threshold = 600 )` → `[ setRef, layout, measured ]`; `measured` ilk sıfır olmayan genişliğe kadar false kalır (ResizeObserver yoksa hemen true), yerleşime bağlı bir durum onu bekleyebilir. Kap hiç yerleşime girmezse (örneğin `display: none` içinde) `measured` false kalır; bu durumda bir yedek görünüm çizin. Eşikle karşılaştırılan genişlik kabın içerik kutusudur (dolgu hariç).

**Düzeltmeler:**

- `Button`: çağıranın `aria-disabled`'ı artık hesaplanan devre dışı durumu
  ezemez.
- `PageHeader`: ne `badge` ne de herhangi bir `badges` öğesi metin taşıyorsa
  rozet sarmalayıcısı çizilmez.

0.17.1: katlanabilir `Widget` artık odağı sayfadan geri çekmez. Odak kartın
gövdesinden ya da başlık eylemlerinden sayfanın boş bir yerine geçtikten sonra
gelen bir kapanış (kontrollü `open` değişimi -- aynı tıklamanın yaptığı dahil --
ya da `storageKey` değişimi) odağı düğmeye taşıyor ve sayfayı oraya kaydırıyordu;
odak artık kullanıcının bıraktığı yerde kalır. Odak hâlâ gövdedeyken ya da bir
eylemdeyken kapanış, tarayıcı penceresi arka plandayken kapanış ve tıklanan
düğmeye odak vermeyen tarayıcılarda (Safari) düğme tıklaması odağı yine düğmeye
verir; başka bir yerde bırakılan ya da başka bir fare düğmesiyle yapılan basış
tıklama sayılmaz. Tasarım sistemindeki Tabs kartı artık `variant="underline"`'ı
bir `.mhmui-tabs-bar` içinde, şeridin kaydığı dar bir kap örneğiyle birlikte
gösterir.
Yeni prop ya da sınıf yok; `^0.17` bunu alır.

### ConfirmButton ek prop'ları (0.18.0+)

`ConfirmButton`'ın kendisinin adlandırmadığı her prop (`data-*`, `aria-*`, `id`,
...) artık **tetikleyici** düğmeye iner. `.mhmui-confirm` köküne ve onay kutusunun
iki düğmesine asla gitmez; bu yüzden bir anahtar ya da id iki kez görünmez. Onay
kutusu açıkken tetikleyici DOM'da yoktur; bu durumda odağı izleyen bir tüketici
`.mhmui-confirm` kökünü aramalıdır. Kitin kendi `type`, `className`,
`aria-disabled`, `aria-describedby` (`describedBy` kullanın), `onClick` ve `ref`
değerleri geçilen değeri ezer (`ref` iletilmez). Bir `aria-label` görünen `label`'ı içermelidir (WCAG 2.5.3).

`Tabs` ve `PageHeader` artık tek bir iç sol tık denetimini paylaşır
(`src-react/plain-left-click.js`, index'ten dışa aktarılmaz); tıklama davranışları
değişmedi. Yeni sınıf yok, CSS değişikliği yok. Başvurulabilir bir yüzey eklendiği
için bu bir minördür: `^0.17` bunu almaz; tüketici `^0.18` ile katılır.

### Tablolar (0.19.0+)

Erişilebilir bir yönetici tablosu için dört parça ve isteğe bağlı bir hook.
Satırlar ve hücreler sizin; kart, başlık (caption), sıralanabilir başlık hücresi
ve seçim kutuları kitin. Örnek için İngilizce README'deki "Tables (0.19.0+)"
bölümüne bakın; kurallar aynı:

- `caption` tabloyu adlandırır ve zorunludur. Boş caption boş çizilir ve **hiçbir
  kit kapısı bunu yakalamaz**; metnini kendi testinizde doğrulayın.
  `captionHidden`, sayfa başlığı tabloyu zaten adlandırıyorsa onu görsel olarak
  gizler; hiçbir zaman silmez.
- `SortHeader`, `aria-sort`'u **yalnız sıralanan sütuna** yazar; diğer
  başlıklarda bu öznitelik yoktur. `onSort( sortKey )` yalnız tıklamayı bildirir:
  yön, veri ve sayfayı başa almak sizin (`nextSort` aynı sütunda yönü çevirir,
  başka sütunu `firstDirection` ile başlatır).
- `SelectAll` / `RowSelect` düz prop alır. `SelectAll`'ın `label`'ı dar düzende
  görünür olur, kısa tutun ("Tümünü seç"). Seçili satırı kit boyar; bunun için
  sınıf eklemeyin. Seçim hücresine WP'nin `check-column` sınıfını vermeyin:
  çekirdeğin list-tables.css'i `.check-column label`'ı hücreye yayar
  (`position: absolute`) ve kitin tıklama alanını bozar.
- `useTableSelection( ids )` sayfaya bağlıdır: kimlikler değişince listeden
  çıkanlar seçimden düşer ve geri gelmez. Kimlikler `===` ile karşılaştırılır;
  türlerini tutarlı tutun (bir REST yanıtı bir kez `7`, bir kez `"7"` gönderirse
  hiçbir şey seçilmez). `toggle`, `setAll` ve `clear` kimliklerini korur;
  `isSelected` her çizimde yenidir. Toplu istek sırasında kilitlemek sizin.
- `layout="scroll"` (varsayılan) dar kapta yana kayar. `layout="stack"` 40rem
  altındaki kapta, 64rem'e kadar olan kapta da satırlar sığmadığında (0.28.0)
  satırları karta çevirir: her hücreye bir `data-label` verin
  (sütun adı; görünür ve okunur), başlık hücresini `mhmui-table__primary`, eylem
  hücresini `mhmui-table__actions` ile işaretleyin. Ekran okuyucunun her satırı
  bu hücreyle duyurmasını istiyorsanız `<th scope="row">` kullanın. Kendi
  başlıklarınızda `scope="col"` kullanın. Bu düzende kit, rol vermediğiniz
  yerlere açık tablo rolleri yazar.
  Kart düzenindeki değer hücresi esnek bir satırdır (etiket başta, değer sonda):
  içine **tek** çocuk koyun. Birkaç parçayı (tutar ve rozet, iki span) tek bir
  öğeye sarın, yoksa satır onları birbirinden uzaklaştırır.
- Tablo mantıksal yönlerle yazılır (0.20.2): `dir="rtl"` altında RTL stil
  dosyası olmadan aynalanır. İçindeki soldan sağa bir değer (telefon numarası,
  IBAN, kod) yine de satır içi bir sarmalayıcıya alınmalıdır (`<span dir="ltr">`
  ya da `<bdi>`; `dir` hücrenin kendisine verilmez, o hücrenin hizası
  döner), yoksa tarayıcı rakam gruplarını yeniden dizer
  (`+90 532 000 11 22` → `22 11 000 532 90+`).
  Bu, değerin kendi yönüdür, kitin değil.
- Sütun genişlikleri `<colgroup>`'a yazılır. `DataTable` ve `SortHeader`'daki
  `className` kendi sınıfınızı tabloya ve başlığa ekler.

Bu, başvurulabilir yüzey ekler (`src-react/` altında yeni dosyalar), bu yüzden
minördür: `^0.18` bunu almaz; tüketici `^0.19` ile katılır. Mevcut hiçbir sınıf,
token ya da prop değişmedi.

### Sunucu listeleri (0.20.0+)

`useServerList` sunucuda sayfalanan bir listenin durumunu tutar: sorgu, sayfa,
son kabul edilen yanıt ve `Pagination` için hazır `pagination`. Hiçbir şey
çizmez; tablo, filtre ve metinler sizindir. Örnek için İngilizce README'deki
"Server lists (0.20.0+)" bölümüne bakın.

- `setQuery( patch )` yamayı birleştirir ve **tek** güncellemede 1. sayfaya
  döner: filtre, arama ya da sıralama değişimi tam bir istek gönderir. Bütün
  değerleri mevcutlarla eşit olan yama hiçbir şey değiştirmez; bağlamada
  `setQuery( { search: '' } )` çağıran gecikme efekti bu yüzden ikinci istek
  göndermez.
- Sorgu değerleri **ilkel** olmalı. Dizi her çizimde yeni başvurudur ve sayfayı
  her seferinde sıfırlar; birden fazla değeri virgüllü dize olarak gönderin
  (`status: 'failed,retry'`) ve sunucuda bölün.
- `''`, `null` ve `undefined` isteğe girmez; başka hiçbir değer ayıklanmaz:
  `'all'`, `0` ve `false` gönderilir, anlamları sunucunuzundur. Sorgudaki
  `page` ve `per_page` anahtarları yok sayılır; sayfa yalnız `setPage` ile değişir.
- Yalnız en yeni istek kabul edilir. Eski yanıt, başarılı ya da hatalı, atılır;
  söküldüğünde uçuştaki her şey atılır. İsteğin kendisi iptal edilmez.
- Yanıt geçerli sayfadan az sayfa bildirirse (son sayfanın son satırı silindi,
  sonra `refetch()`) sayfa bir istekle son sayfaya çekilir. `totalPages` 1'in
  altına inmez; `pages: 0` döndüren boş liste de "1 / 1" gösterir.
- İstek sürerken `data` son kabul edilen yanıtı tutar ve `loading` `true`'dur;
  tabloyu gizlemeyin, ekranda tutun. `range` ekrandaki satırlara aittir,
  istenen sayfaya değil; ilk yanıt kabul edilene kadar ve `perPage` yokken
  `null`'dır — kullanmadan önce denetleyin.
- Geri çekiş isteği başarısız olursa `page` son sayfayı gösterir, `data` ve
  `range` ekrandaki satırları tutmaya devam eder, `error` dolar. Hatayı
  gösterin; `refetch()` o son sayfayı yeniden ister.
- Gecikme efektinde `const { setQuery } = list;` alın ve bağımlılığa onu
  yazın: kararlıdır, efekti yeniden tetiklemez, lint kuralı da susar.
- `error` ham red değeridir (`Error` ya da `{ code, message }`): çizmeden önce
  metne çevirin. Bildirim, seçim ve toplu eylem hataları sizindir.
- `readTotals` varsayılanı `( res ) => ( { total: res.total, pages: res.pages } )`.
  Tam, negatif olmayan sayı olmayan değerler 0 okunur; hata fırlatan
  `readTotals` ret sayılır.
- `fetchPage` ve seçenekler son commit edilen çizimden okunur; `useCallback`
  gerekmez, yalnız onları değiştirmek istek göndermez.
- React StrictMode (geliştirme) bağlama efektini iki kez koşar: iki istek gider,
  yalnız ikincisi kabul edilir.
- `useDebouncedValue( value, delay = 300 )`: son değişimden `delay` ms sonraki
  değer; arama kutusu kendi durumunu tutar, istek bunu okur.
- `useApi` (0.20.0): bağımlılık değişince ya da `refetch`'te eski isteğin
  yanıtı artık atılır.

Bu, başvurulabilir yüzey ekler (`src-react/hooks/` altında yeni dosyalar), bu
yüzden minördür: `^0.19` bunu almaz; tüketici `^0.20` ile katılır. Mevcut hiçbir
sınıf, token ya da prop değişmedi.

### Bir değer kısa koda girebilir mi? (0.25.0+)

`MHMUiCore\Layout\ShortcodeMarkup::to_shortcode()` her değeri yazar, ama bazı
değerler kısa kodun geri çağrısına her WordPress sürümünde eksiksiz ulaşamaz.
`ShortcodeMarkup::can_carry( string $value ): bool` bunu gönderi içeriğini
yazmadan önce söyler. Şunlarda false döner:

- `]`: kısa kod her sürümde orada biter. `&#93;` / `&#x5d;` de bozar, çünkü
  WordPress 7.2'nin kses'i bunları gönderi metninde çözer;
- aynı değerde çift tırnak VE kesme işareti: 7.2'den itibaren kses ikisini de
  çözer ve bir özniteliğin kendi sınırlayıcısı için kaçışı yoktur (tek türü
  sorun değil);
- ters eğik çizgi: öznitelik ayrıştırıcısı onu kaçış olarak çözer (`\t` sekme
  olarak gelir);
- BÖLÜNMEZ BOŞLUK ya da SIFIR GENİŞLİKLİ BOŞLUK: ayrıştırıcı düz boşluğa
  çevirir; yani bölünmez boşlukla yazılmış `10 000 TL` düz boşlukla gelir;
- sekme ve satır sonu dışındaki bir denetim karakteri ve satır başı: kses
  onları siler ya da (7.2) `\r\n`'yi `\n`'ye katlar;
- DEL'e ya da 128-159'a giden bir referans (`&#127;`, `&#128;`): 7.2 DEL'i
  siler, 128-159'u Windows-1252 olarak okur (`&#128;` `€` olarak gelir);
- `esc_attr()`'ın boşalttığı geçersiz UTF-8.

Her kural karakterin referanslarını da sayar (`&#92;`, `&nbsp;`, `&#13;` ...),
çünkü 7.2'nin kses'i `esc_attr()`'ın koruduğu referansları çözer; onun
etkisizleştirdiği bir referans (ör. `&rsqb;`) olduğu gibi gelir ve sorun
değildir.

7.1 ve 7.2-RC2'de `wp_kses_post()` sonrası `do_shortcode()` ile ölçüldü
(`tests/Integration/ShortcodeMarkupRoundTripTest.php`). `to_shortcode()`'un
kendisi değişmedi; bugün yazdığınız değerler aynı baytlarla yazılır. Değeri
reddedin ya da öznitelik dışında saklayın. Yükleyiciyi eski bir kopya hâlâ
kazanabilir, çağrıyı koruyun:

```php
use MHMUiCore\Layout\ShortcodeMarkup;

if ( method_exists( ShortcodeMarkup::class, 'can_carry' ) && ! ShortcodeMarkup::can_carry( $title ) ) {
	return new WP_Error( 'my_plugin_title_unsafe', __( 'This title cannot be stored in a shortcode.', 'my-plugin' ) );
}
```

Yeni bir genel metot ekler, bu yüzden minördür: `^0.24` bunu almaz; tüketici
`^0.25` ile katılır.

### İkiz eşitliği ve küçük düzeltmeler (0.26.0+)

- **PHP bir `json_decode()` satırını dizi gibi okur.** `mhmuicore_stats_grid_html()`
  ve `mhmuicore_tabs_html()`, `stdClass` olan bir kartı ya da sekmeyi
  atlıyordu; JSX ikizleri ise çiziyordu. Kartın `delta` ve `data` alanları da
  aynı biçimde okunur. Başka nesneler (Closure, istisna, `ArrayObject`) ve ne
  dizi ne `stdClass` olan her şey yine sessizce atlanır: yer tutucu yok, uyarı
  yok.
- **`Tabs`, `href`, `id` ve `current`'ı PHP ikizi gibi okur.** Tam sayı ondalık
  dizgesidir; yani `href: 5` çizilir ve `id: 2`, `current: '2'` için güncel
  sekmedir. `true` `'1'`dir; `null`, `false`, nesneler ve diziler boştur;
  `href`'i boş öğe atlanır. Ondalıklı sayılar iki ikizde farklı yazılabilir
  (`1e21`, `0.1 + 0.2`), dizge geçin. `onSelect` `id`'yi yine verildiği gibi
  alır.
- **`Pagination` bir kez uyarır.** `onChange` bir işlev değilken bir sayfa
  düğmesine tıklanırsa takılı her bileşen için tek bir `console.warn` yazılır
  (yanlış yazılmış bir prop adı önceden sessizdi). Çizimde hiçbir şey yazılmaz.
  `@wordpress/jest-console` altında `onChange`'siz Pagination'a tıklayan bir
  tüketici testi artık bunu beklemeli: `expect( console ).toHaveWarned()`.
- **Sunucu tarafı render sessiz.** DataTable, SelectAll ve Widget yerleşim
  efektini yalnız `window` olan yerde kullanır; Node'da `renderToString`
  artık React 18'in "useLayoutEffect does nothing on the server" uyarısını
  basmaz (`window`'un bulunduğu jsdom altında yine basar).
- CI entegrasyon takımını WordPress 6.6'da da koşar; yukarıdaki kses cümlesinin
  söz verdiği sürüm budur.

Hangi yarı kime ulaşır: JSX değişiklikleri (`Tabs`, `Pagination`, yerleşim
efekti) her tüketicinin kendi paketinde gider; tüketici `^0.26`'ya geçip
yeniden derleyince alır. PHP değişikliğini yükleyici servis eder: bir sitedeki
herhangi bir eklenti 0.26'yı taşıdığı an oradaki her tüketici, `^0.25`
olanlar dahil, onu alır. Çıktıyı yalnız `stdClass` girdide değiştirir: önceden
atlanan bir `stdClass` kart ya da sekme artık çizilir; `mhmuicore_stat_card_html()`
dahil, bir `stdClass` `delta` 0.25'in `sub`'a düştüğü yerde delta satırını
çizer ve bir `stdClass` `data` kendi `data-*` özniteliklerini ekler.

### Bölüm ritmi ve PHP sayfa başlığı (0.27.0+)

**İki ritim üyesi eklendi.** `.mhmui-tabs-bar` (sekmeler + sağdaki denetim) ve
`.mhmui-section` kabuk tarafından diğerleri gibi aralanır: `.mhmui-admin-page` /
`.mhmui-front-page`'in doğrudan çocuğu olup öncesinde bir kardeşi varsa
üstünden `--mhmui-space-3` (12px) alır.

`.mhmui-section` kendi kuralı olmayan bir kancadır -- dış/iç boşluk, kenarlık,
`display` yok. Kendi bloğunuza (KPI satırı, iki sütunlu düzen, süzgeç çubuğu,
kart, alt bilgi) yerel bir `margin` vermek yerine onu koyun:

```html
<div class="mhmui-admin mhmui-admin-page">
	<!-- PageHeader -->
	<div class="mhmui-section my-plugin-filters">…</div>
	<div class="mhmui-section my-plugin-two-columns">…</div>
</div>
```

Kabuğun kuralı (0,2,0)'dır; tek sınıflı bir `margin-top`'unuzu ezer, kalan bir
`margin-bottom` ise yine eklenir. **Varsayılan değişikliği:** kabuğun doğrudan
çocuğu olan `.mhmui-tabs-bar` artık yükleyicinin CSS'inden, site genelinde ve
yeniden derlemeden üstünden 12px alır; onu kendisi aralayan bir ekran (daha
ağır bir seçiciyle ya da kabukta flex `gap` ile) kendi boşluğunu düşürmeli.

**`mhmuicore_page_header_html( array $props ): string`** -- `PageHeader`'ın PHP
ikizi; PHP ile çizilen alt sayfalar (ayrıntı, düzenle, ekle) için. İşaretleme
ve sınıflar JSX ile aynı (kapı 6 karşılaştırır); `function_exists()` ile
koruyun ve `wp_kses_post()` ile basın:

```php
if ( function_exists( 'mhmuicore_page_header_html' ) ) {
	echo wp_kses_post(
		mhmuicore_page_header_html(
			array(
				'back'    => array(
					'label' => __( 'All customers', 'my-plugin' ),
					'href'  => admin_url( 'admin.php?page=my-plugin-customers' ),
				),
				'title'   => $customer->name,
				'badge'   => array( 'text' => __( 'Active', 'my-plugin' ), 'tone' => 'success' ),
				'meta'    => sprintf( '#%d', $customer->id ),
				'actions' => '<a class="button" href="' . esc_url( $edit_url ) . '">' . esc_html__( 'Edit', 'my-plugin' ) . '</a>',
				'level'   => 1,
			)
		)
	);
}
```

Prop'lar JSX'teki gibi, şu farklarla: `title`, etiketler, rozet metni ve `meta`
metindir; `actions` bir HTML dizesidir ve fonksiyonun içinde `wp_kses_post()`'tan
geçer (içindeki `<input>` sökülür -- form denetimlerini başlığın
altına koyun; kses'in tamamen sildiği eylemler sarmalayıcı çizmez); `back`'in
`onClick`'i yok. `back.href` `esc_url()`'den geçer: onun boşalttığı bir `href`
(`javascript:`, boş dize) geri bağlantı çizmez; `/`, `?`, `#` ya da bir `*.php`
dosyasıyla başlamayan göreli yolun önüne `http://` eklenir (`customers/list` →
`http://customers/list`) -- `admin_url( … )` ya da bir `?page=…` sorgusu verin.
JSX'teki gibi `back.label` eksik, mantıksal ya da boşsa veya `back.href` boşsa
bağlantı çizilmez; `stdClass` satır dizi gibi okunur. `tone` olarak bir rol adı,
metin olarak düz dize verin. 0.27.2'den beri ikizler şu uçlarda da aynı
çizer; bunu iki test takımının birlikte okuduğu tek bir korpus tutar
(`tests/Fixtures/page-header-twin-edges.json`): `null` ton nötrdür, mantıksal
rozet metni rozet çizmez, tamsayı değerli ondalıklı `level` (`json_decode()`'dan
gelen `1.0`) o seviyedir, sayı, boş ya da boş liste olan `actions` sarmalayıcı
çizmez, yalnız JS anlamında boşluktan (bölünmez ve diğer Unicode boşlukları)
oluşan `back.label` bağlantı çizmez. Rol adı olmayan bir `tone`'da (PHP onu
`sanitize_html_class()`'tan geçirir), PHP ikizinin metin beklediği yerde düğüm
ya da boş olmayan liste verildiğinde, ya da metin olarak 1e15 ve üstü bir
ondalık sayıda (farklı yazılır) hâlâ ayrışabilirler.

### SettingRow (0.30.0)

`<SettingRow id label help? group?>` bir ayar ekranının tek ayarını çizer:
solda etiket ve açıklama, sağda 230px'lik sütunda denetim (`children`); 782px
ve altında tek sütun. PHP ikizi yok.

Tek sütuna geçiş kapsayıcıya değil görünüm genişliğine bakar: 782px üstünde
denetim sütunu, kart ne kadar dar olursa olsun 230px kalır; satırı orada
yaklaşık 480px ve daha geniş kartlarda kullanın.

| Prop | |
|---|---|
| `id` | Zorunlu. Denetimin kimliği; etiketinki `${ id }-label`, açıklamanınki `${ id }-help`. `group` ile hiçbir öğeyi adlandırmaz, yalnız bu önektir. |
| `label` | Zorunlu, çevirisini tüketici yapar. |
| `help` | İsteğe bağlı; boşsa paragraf çizilmez. |
| `group` | Birden çok denetimden oluşan ayar için: `<label>` yok; satır, adını etiketten, açıklamasını yardım metninden alan bir `role="group"` olur. |

- Denetimi tüketici çizer. Ona `id`'yi, açıklama varsa
  `aria-describedby="<id>-help"` değerini verin: satır çocuklarına dokunmaz.
  `group` kullanırken her denetimi kendiniz adlandırın.
- Üst öğesinin son çocuğu olmayan her satırın altına çizgi çekilir; satırları
  doğrudan kardeş olarak basın. Son satırdan sonra gelen bir şey (bir `Notice`,
  bir kaydet çubuğu) ondan da çizgiyle ayrılır; her satırı ayrı sarmalamak
  çizgileri kaldırır.
- 782px ve altında denetim sütunundaki `select`, `textarea` ile onay kutusu ve
  radyo dışındaki her `input` türü en az 44px yüksekliğinde, 16px yazılıdır.
  Onay kutuları ve radyo düğmeleri çekirdek boyutunda kalır.
- `select`, `input` ve `textarea` denetim sütunundan geniş olmaz. `input` ve
  `textarea` için bu yalnız varsayılandır: kendi genişlik sınırınız ya da
  çekirdeğin `.small-text` sınıfı onu geçer.

### Yığılan DetailLayout sabitlenmez; ön yüz StatCard değeri ölçeklenir (0.29.4)

- **`DetailLayout`:** düzen bir kapsayıcıdır (`container: mhmui-detail /
  inline-size`); sütunların alt alta geçtiği yerde -- 800px altında: ana
  sütunun 420px tabanı + 20px boşluk + yan sütunun 360px tabanı -- yan sütun
  her görünüm genişliğinde normal akar (`position: static`, görünüm
  yüksekliği sınırı yok), yalnız 782px ve altında değil. Önceden orada ana
  sütundan önce konan yan sütun sabit kalıp altından kayanı örtüyor, uzun bir
  yan sütun kendi içinde kayıyordu. Düzenin içerik genişliğini soran bir
  ebeveynde (`fit-content`, `inline-block`, tablo hücresi, büyümeyen bir
  flex öğesi) düzen artık 360px'tir, yani yan sütunun tabanı, ve yığılır;
  0.29.3 onu içeriğine göre boyutluyordu (küçük içerikle 115px; 800px ve
  üstü genişlikte içerik orada yan yanaydı, şimdi yığılır). Düzenin
  üstündeki `min-width: 0`, düzen flex ya da grid öğesinin kendisiyse
  360px'in altına inmesine izin verir (600px flex, grid, fit-content,
  inline-block ve tablo hücresi ebeveynleri, 240px kenar çubuklu 900px
  kabuklar ölçüldü: taşma yok). Öğe olan bir sarmalayıcının içindeyse
  sarmalayıcının en küçük genişliği 360px'tir: o sarmalayıcıya
  `min-width: 0` (ya da izine `minmax( 0, 1fr )`) verin, yoksa 360px'ten
  dar bir içerik sütunu taşar. 800px kitin varsayılan tabanlarıdır:
  bir tabanı değiştiren tüketicide (Rentiva Pro'nun mesajlar ekranı yan
  sütunu 340px yapar, sütunlar 780px'te alt alta geçer) bir bant kalır --
  orada 780-799px'te sütunlar yan yanadır ve yan sütun sabitlenmez.
- **Ön yüz `StatCard` (`front.css`):** değer kart gövdesinin genişliğine göre
  1rem ile 1.75rem arasında ölçeklenir (`clamp( 1rem, 13cqi, 1.75rem )`;
  gövde, admin.css'teki gibi `--mhmui-card-min` içsel genişlikli bir
  inline-size kapsayıcı). Sabit 1.75rem, "₺1.234.567,89"u 176px kartın 25px
  dışına itiyor ve "R$ 1.234.567,89"u simgesinden sonra bölüyordu; artık
  176px'ten itibaren hiçbiri taşmaz ya da bölünmez, değer 240px karttan
  itibaren 1.75rem'dir (232px kart -- 720px'te dörtlü ızgara -- 26.8px
  ölçülür). Chrome'da ölçüldü, 2026-11-30.
- Yalnız CSS; yükleyici servis eder.

### Kilitli secondary ConfirmButton kilitli görünür (0.29.3)

- WordPress çekirdeği `aria-disabled` bir `.button`'un yalnız yazısını
  griye çevirir (`buttons.css`, `#8a8a8a !important`); mavi çerçevesi kalır. Bu yüzden `<ConfirmButton variant="secondary" disabled>`
  aynı ekrandaki kilitli kit `Button`'ının yanında etkin görünüyordu. Artık
  kitin doldurmadığı düğmeler -- secondary tetik ve onay ile varsayılan
  boydaki iptal (kilitli ya da meşgulken) -- kit `Button`'ının kilitli görünüşünü alır:
  `--mhmui-neutral-soft` zemin, `--mhmui-border-divider` çerçeve (odaktayken
  çerçeve çekirdeğin mavi odak çerçevesi kalır). Compact
  iptal çizimdeki görünüşünü korur. Yalnız CSS; kapı `tests/Gate/layout.test.js`.

### WordPress.org ZIP'inde kalan dosyalarda nötr dil (0.29.2)

- **Yalnız yorumlar, davranış değişmedi.** `src/Seam/` (`Capabilities`,
  `SlotRegistry`), `bootstrap.php`, `admin.css`, `src/Kit/Icons.php`
  docblock'ları ve `composer.json` açıklaması artık ücretli sürüm adı yerine
  "core plugin" ve "extension" diyor. WordPress.org'a yeniden gönderilen bir
  tüketicide Guideline 5, 0.29.1'deki "The Pro add-on calls this." satırını
  işaretledi: inceleyici ham metni tarar, yorum da sayılır.
- **Yeni kapı `tests/ShippedWordingTest.php`:** `tests/shipped-files.txt`
  içinde, yukarıdaki "free core ZIP'inden ne çıkar" tablosunun dışlamadığı her
  dosyayı okur; sürüm sözcüğü (pro, add-on, free core, paid, premium,
  upgrade, unlock, lite, tier, licence...) bulursa kırılır. `'pro'` kit
  yüzeyi ve `mhmuicore-pro` tutamacı genel API'dir, kalır; kapı bu iki
  sabiti eşleştirmeden önce siler. 0.29.1'e karşı 38 satır bulur, şimdi 0.
- **`DetailLayout` yan sütunu `z-index: 2`** (önceden 1): açılır-kapanır
  Widget'ın eylemleri ana sütunda `z-index: 1` taşır; bu eşitlikte sonra
  gelen kutu, önce yazılmış sabit yan sütunun üstüne boyanıyordu.
- Yükleyici sunar, yeniden derleme gerekmez. WordPress.org ZIP'i yeniden
  üreten tüketici bu sürümü alıp öyle derlemeli.

### Pagination altbilgisi dar kartta satır kırar (0.29.1)

- **`variant="footer"` şeridi sıkışmak yerine satır kırar.** Düğmeler
  daralmadığı için tek satırda baskıyı özet ve durum metni alıyordu --
  320px'te "1–20 / 1.284" dört satır -- ve İspanyolca etiketlerle
  ("Siguiente") Sonraki düğmesi şeritten 320px'te 64px, 360px'te 24px
  taşıyordu (Almanca 7px, Türkçe 15px; WP yönetimine benzeyen bir
  sayfada uzun çevrilmiş özetle, "Mostrando 1–20 de 1.284 clientes", ölçüldü
  -- rakamlar kartın genişliğine ve özetin uzunluğuna bağlıdır). Artık kontroller sona hizalı kendi
  satırına geçer, özet tek satırda kalır. Chrome'da 320–1280px, Almanca,
  İspanyolca, Türkçe ve sağdan sola ölçüldü: taşma yok; 500px'ten itibaren
  (İspanyolca, uzun özetle "Mostrando 1–20 de 1.284 clientes": 580px'ten) şerit eskisi gibi tek satır.
- 320px'te durum metni ("Página 1 de 65") düğmelerin arasında iki-üç satır
  alabilir. `inline` türü değişmedi (sığıyordu).
- Yükleyiciyle gelir, yeniden derleme gerekmez.

### Tek uzun değer için bölünen hücre (0.29.0)

- **Yeni hücre sınıfı `mhmui-table__break`**: tek parça uzun bir değer
  taşıyan hücre için (e-posta, adres, IBAN, kimlik). Değer her yerden
  bölünebilir, sütun artık değerin tam uzunluğunu tutmaz; birkaç harfe
  düşmemesi için `10em` tabanı var. Chrome'da bir müşteri tablosunda
  ölçüldü (Almanca etiketler, en kötü veri): 64 karakterlik bir e-posta
  sütununu 324px'te tutuyor, tablo 1100px'te 6px, 1024px'te 82px, 961px'te
  145px, 783px'te 199px kayıyordu; sınıfla 0, 0, 0 ve 28px.
- **İsteğe bağlı, hücre başına.** Her hücreye uygulamak zararlı: tabloda
  hücrenin en dar genişliğini yalnız `overflow-wrap: anywhere` düşürür
  (`break-word` düşürmez); sıradan veride 360px'te kısa e-postaları üç-dört
  satıra bölerken tablo yine kayıyordu. Sınıfı böyle değerleri taşıyan
  sütuna koyun; ada, tutara, durum rozetine değil (yığılmış kartta sayı hücresinin `overflow-wrap: normal` kuralı kazanır, uzun değer kartı taşırır).
- Taban, değerlerin hepsi kısa olsa da geçerlidir: sütun en az `10em` artı
  hücre dolgusu genişliktedir (13px'te 154px) ve boş alandan daha büyük pay
  alır (ölçüldü: 900px'te 108px'ten 206px'e). Yığılmış kartta yığılmış hücrenin `min-width: 0` kuralı
  kazanır (sınıf `:where( .mhmui-table ) .mhmui-table__break`), kart `10em`'de
  tutulmaz.
- Yükleyiciyle gelir. Sınıfı tüketici kendi hücrelerine ekler; işaretleme
  onu taşıdığında görünür.

### Satır içi DetailList satırı adil paylaşır (0.28.1)

- **`DetailList layout="inline"` her çifti iki izli bir ızgarada çizer**
  (`minmax( 0, auto ) minmax( 0, auto )`), esnek satırda değil. Sığdığında
  iki taraf da doğal genişliğini korur, sığmadığında boş alan eşit
  paylaşılır. Esnek satırda uzun bir değer (e-posta, adres) satırı alıyor,
  etiket en dar hâline iniyordu: 320px'te "E-Mail-Adresse" 42px genişlikte
  iki satır; artık tek satır, 80px.
- Kısa bir değerin ("0", "—") yanındaki uzun etiket eskisi gibi satırını
  korur; satırdan uzun etiket kelime arasından kırılır, izine sığmayan tek
  bir kelime kendi içinden bölünür (esnek satırda satırı taşırıyordu,
  160px'te 92px).
- Chrome'da 320–1280px, İngilizce, Almanca ve sağdan sola ölçüldü: taşma ve
  örtüşme yok. 160px'te (320px'te %200 yakınlaştırma) uzun bir değerin
  yanındaki etiket satırın yarısını alır ve kelime içinden kırılabilir.
- Satır içi düzenin `.mhmui-detail-list__item`'ı artık esnek kap değil:
  orada `flex`'e dayanan tüketici kuralı (çocuklarda `order`, `flex-grow`)
  artık uygulanmaz. Yığılmış düzen (varsayılan) değişmedi. Yükleyiciyle
  gelir, yeniden derleme gerekmez.

### Sığmayan yığın tablosu yığılır (0.28.0)

- **`layout="stack"` artık satırlar sığmadığında da yığılır**, yalnız 40rem
  altındaki kapta değil. `DataTable` tablonun doğal genişliğini kutusuyla
  ölçer (ilk çizimde, her çizimde ve kutunun genişliği değişince); kap
  **64rem**'e kadarsa ve tablo daha genişse kutuya
  `.mhmui-table-wrap--no-fit` koyar. Chrome'da dokuz sütunlu bir tabloda
  ölçüldü (Rentiva Pro ödemeleri, Almanca etiketler): 783–1024px ekranlarda
  11–431px yana kayıyordu, artık orada kart çizer. 64rem'den geniş kapta
  sığmayan tablo yine kayar (o genişlikte kart, etiketle değerini bir ekran
  uzağa koyar).
- **40rem tabanı değişmedi** ve kap sorgusu olarak kalır: orada tablo
  betiksiz de yığılır, eski bir `DataTable` derleyen tüketici (`--no-fit`
  koymaz) bu stil dosyasıyla tam eskisi gibi davranır. Yeni davranış
  tüketicinin paketinde `^0.28` ister; **yalnız yükleyiciyle gelmez.**
- `admin.css` yığılmış bloğu `--no-fit` için kural kural,
  `:where( .mhmui-table-wrap--no-fit )` altında tekrarlar; her seçicinin
  özgüllüğü ikiziyle aynı kalır: yığılmış bir kuralı yenen koşulsuz
  tüketici kuralı onu yine yener. Bir kapı testi iki bloğu birebir eşit tutar.
- **Göç -- tüketicinin kendi `@container mhmui-table (max-width: 40rem)`
  bloğu `--no-fit`'e uygulanmaz.** Kendi kart tasarımı yalnız 40rem altında
  görünür; 40rem ile 64rem arasında o tablo kit'in genel kartını alır.
  `^0.28`'e geçerken bloğu `.mhmui-table-wrap--no-fit` altında da tekrarlayın
  (kit gibi, özgüllüğü korumak için `:where()` ile). Rentiva Pro'nun
  `payouts.css`'inde böyle bir blok var.
- `layout="scroll"` (varsayılan) değişmedi: ölçmez, yığılmaz.
- **Yeniden ölçülmez:** `DataTable` yeniden çizilmeden büyüyen hücre içeriği
  (boyutsuz görsel, kendi state'i olan çocuk, geç yüklenen yazı tipi) ancak
  bir sonraki çizimde ya da genişlik değişince yeniden ölçülür.

### Dar StatCard'da uzun tutar (0.27.5)

- **`fmtMoney` simge ile sayıyı bölünmez boşlukla birleştirir** (U+00A0):
  `left_space` ve `right_space` için, WooCommerce'in kendi fiyat biçimi gibi
  (`&nbsp;`, `get_woocommerce_price_format()`). Düz boşluk kullanıyordu; dar
  kartta simge kendi satırına düşüyordu. Çıktıyı düz boşluklu bir dizeyle
  karşılaştıran tüketici testi orada U+00A0 ister.
- **Dar `StatCard` değeri içinde tutar.** Kart sarılır: gövde simgenin
  yanında `8rem` tutamazsa simgenin altında kendi satırına geçer, değer de
  gövdeyle birlikte ölçeklenir (`clamp( 16px, 14cqi, 24px )`; 172px gövdeden
  itibaren 24px). Chrome'da ölçüldü: 390px'te iki sütunlu ızgara gövdeye 94px
  bırakıyordu ve "152.050,00 ₺" 24px taşıyordu (yalnız bölünmez boşlukla
  44px); şimdi 320px'ten 1920px'e 0. Geniş kartlar (dört sütunda 1280px ve
  üstü) eskisi gibi görünür. Aynı işaretleme olduğu için PHP ikizine de
  uygulanır.
- **Simge yoksa ayırıcı da yok:** `fmtMoney( n, '' )` (ya da `null` /
  `undefined`) her konumda yalnız tutarı basar.
- **`StatsGrid` dışında** (genişliği verilmemiş flex satır öğesi,
  inline-block, float, `fit-content`) gövde içeriği kadar değil
  `--mhmui-card-min` kadar geniştir (11rem; değer 24px çizilir): gövde
  `contain-intrinsic-inline-size: var( --mhmui-card-min )` taşır. Bu
  gövdeden uzun bir değer orada taşabilir; böyle bir karta genişlik ver ya
  da onu bir `StatsGrid` içine koy.
- **Kapsam dışı:** ön yüz kartı (`front.css`) sabit `1.75rem` değerli tek
  sütunlu bir ızgaradır; bu değişiklik yalnız admin içindir.
- Yükleyiciden servis edilir; ikisi de yeniden derlemeden görünür.

### Yığılmış tablo kartları: uzun değerler ve başlık satırı (0.27.4)

- **Bölünmeyen uzun değer kartın içinde bölünür.** Yığılmış gövde hücreleri
  artık `overflow-wrap: anywhere` ve `min-width: 0` taşır. Tiresiz bir
  e-posta ya da uzun bir URL hücresinden taşıyordu (320px'te 118px) ve bütün
  yığılmış kart yana kayıyordu. Tüketicinin yığılmış hücrelere yazdığı kendi
  `overflow-wrap` yaması kaldırılabilir. Etiketler (`data-label`), sayı
  hücreleri (`.mhmui-table__num`) ve durum hapları `overflow-wrap: normal`
  kalır; kelime ortasından ya da rakamlar arasından bölünmezler. Karta
  sığmayan bir sayı bölünmek yerine taşar; bu yüzden uzun bir kodu ya da
  kimliği `.mhmui-table__num` hücresine koyma. Geniş (kaydırmalı) düzen
  değişmedi.
- **Başlık hücresi, hücre sırası ne olursa olsun checkbox'ın yanındadır.**
  `.mhmui-table__primary` kartın ilk satırına sabitlendi. Sıraya göre
  yerleşince ondan önce yazılmış etiketli bir hücre 2. satırı alıyor, başlığı
  3. satıra itiyordu; checkbox 1. satırda yalnız kalıyordu. Tüketicinin daha
  özgül `grid-row` kuralları yine kazanır. **Satır başına tek başlık
  hücresi:** bir satırdaki iki `.mhmui-table__primary` artık ilk satırı
  paylaşır ve üst üste biner.
- Yükleyiciden servis edilir; ikisi de yeniden derlemeden görünür.

### Geniş tablolar ve yığılmış ayrıntı yan sütunu (0.27.3)

- **`DataTable` kaydırma kutusu:** `.mhmui-table-wrap` artık
  `position: relative`; içinde mutlak konumlanan şey -- başlık hücresindeki WP
  çekirdeğinin `.screen-reader-text`'i -- kaydırma kutusunun içinde kalır.
  Ekrandan geniş bir tablo önceden bütün sayfayı yatay kaydırıyordu (360px'te
  45px ölçüldü). Tüketici için iki sonuç: hücre içindeki kendi mutlak konumlu
  öğesi (konumlu atası olmayan bir açılır menü) artık o da kutunun içinde kalır
  -- sayfanın üstüne değil, kutuyla birlikte kırpılır ya da kayar; ona portal
  ya da konumlu bir çapa verin. Kutu artık konumlu katmanda boyanır; kendinden
  önce gelen katmansız bir sticky ya da relative öğenin üstüne çıkar.
- **`DetailLayout`:** 782px ve altında yan sütun artık sabitlenmez
  (`position: static`, görünüm yüksekliği sınırı yok). Yığılmış düzende ana
  sütundan önce konan yan sütun yapışık kalıyor ve altından kayanı örtüyordu.
  782px üstünde yan sütun hâlâ sabitlenir ve artık `z-index: 1` (0.29.2’den beri 2) taşır; altındaki
  tablo onun üstüne boyanmaz. Tüketicinin yerel `position: static` yaması
  kaldırılabilir.
- **Bilinen sınır (0.29.4'te kalktı):** 782px üstünde de kapsayıcı yaklaşık 800px'ten darsa
  (katlanmış menü, AdminShell kenar çubuğu) sütunlar yığılır; yan sütun orada
  hâlâ sabitleniyordu. `DetailLayout`'un kendisi yan sütunu her zaman ana sütundan
  sonra basar; bu yalnız yan sütunu öne koyan elle yazılmış işaretlemede çıkar.
- Yükleyici servis eder, yani ikisi de yeniden derlemeden görünür.

### PageHeader ikiz uçları ve sayı başlık hücreleri (0.27.2)

- **`PageHeader` (JSX):** `null` rozet tonu nötrdür (`mhmui-status--null`
  basıyordu); mantıksal rozet metni rozet çizmez (boş bir hap çiziyordu);
  sayı, boş dize ya da boş liste olan `actions` sarmalayıcı çizmez --
  `actions={ 0 }` çıplak bir `0` basıyordu.
- **`mhmuicore_page_header_html()` (PHP):** tamsayı değerli ondalıklı `level`
  o seviyedir (`1.0` h2 çiziyordu); yalnız bölünmez ya da diğer Unicode
  boşluklarından oluşan `back.label` veya `actions`, JS'nin `trim()`'i gibi boş
  sayılır (bölünmez boşluklu etiket adsız bir bağlantı çiziyordu).
- **`DataTable`:** `className="mhmui-table__num"` taşıyan düz bir başlık
  hücresi artık rakamlarının üstünde, sonda durur. Sıralanabilir başlık hâlâ
  `SortHeader align="end"` ile hizalanır. Yükleyici servis eder.

### Tablo başlık yüksekliği ve tipli prop'lar (0.27.1)

- **Varsayılan değişikliği:** `DataTable` başlığındaki düz bir `th` artık
  sıralanabilir olan kadar yüksek (40px; 782px ve altında 44px). `SortHeader`'ı
  olmayan bir tablo önceden metni kadar kısa bir başlık çiziyordu (ölçülen:
  16px). Yükleyici servis eder, yani yeniden derlemeden görünür.
  `layout="stack"` bir tablo yalnız geniş çizildiğinde değişir; yığıldığında
  başlık yüksekliği eskisi gibi serbesttir.
- `src-react/components.json`, `StatsGrid.cards`, `Tabs.items` ve
  `DetailList.items`'ı `array` yerine öğe biçimleriyle, `StatCard.delta.direction`'ı
  da `up|down|flat` olarak tipler. Çizimde değişen bir şey yok.
