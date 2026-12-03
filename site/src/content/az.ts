import type { HelpContent, MethodContent } from './types';

export const helpAz: HelpContent = {
  title: 'Nə edə bilərik',
  lead: 'Heç bir insan Xəzəri təkbaşına yenidən doldura bilməz. Amma insanlar dənizdə həyatı qoruya, çəkilən sahildə özlərini təhlükəsiz saxlaya və vacib qərarların qəbul olunmasına çalışa bilərlər. Burada nəyin işə yaradığını və nəyin yaramadığını yazmışıq.',
  why: {
    title: 'Dəniz niyə dayazlaşır',
    points: [
      'Xəzərin suyunun təxminən 80%-i bir çaydan — Volqadan gəlir. Yuxarı axında bəndlər, su anbarları və suvarma hər onillikdə ondan daha çox su götürür.',
      'İstiləşən iqlimdə dənizin səthindən daha çox su buxarlanır. 2026-cı il tədqiqatına görə, bu itkinin təxminən 40%-dir.',
      'Xəzərin okeana çıxışı yoxdur, ona görə də axan suyun hər dəyişikliyi birbaşa onun səviyyəsində görünür.',
    ],
    honest:
      'Açığını desək: Bakıda evdə su qənaəti dənizin səviyyəsini qaldırmayacaq. Onun gələcəyini ölkələr arasında çaylarla bağlı razılaşmalar, iqlim siyasəti və Tehran Konvensiyası çərçivəsində 2026–2036-cı illər üçün regional plan dəyişir. Məhz buna görə insanların bu barədə danışması vacibdir.',
  },
  groups: [
    {
      id: 'everyone',
      title: 'Hər kəs üçün',
      intro: 'Hər kəsin elə bu ay edə biləcəyi işlər.',
      tips: [
        {
          title: 'Çimərlik təmizliyinə qoşulun',
          body: 'Su çəkildikcə dibdəki zibil yeni sahildə qalır. IDEA kimi könüllü qruplar hər il Xəzər çimərliklərini, o cümlədən Bilgəhi təmizləyir.',
        },
        {
          title: 'Brakonyer kürüsü və nərə balığı almayın',
          body: 'Xəzər nərə balıqları nəsli kəsilmək təhlükəsi altındadır. Yalnız rəsmi CITES etiketli, fermada qanuni yetişdirilmiş kürü alın, ya da heç almayın.',
        },
        {
          title: 'Gördüyünüzü bildirin',
          body: 'Ölü və ya sahilə atılmış suiti, çoxlu ölü balıq, neft ləkəsi: yeri və vaxtı ilə şəklini çəkin və Ekologiya Nazirliyinə bildirin. Suitilərə toxunmayın.',
        },
        {
          title: 'Plastik qoymayın',
          body: 'Dayaz su daha tez isinir və onda oksigen azdır; plastik və zibil onu balıqlar, quşlar və suitilər üçün daha da təhlükəli edir.',
        },
        {
          title: 'Xəritəni paylaşın və bu barədə danışın',
          body: 'Çimərliyinizin rəqəmlərini dostlarınıza, müəllimlərə və yerli rəsmilərə göstərin. Ölkənizin Tehran Konvensiyası çərçivəsində nə etdiyini soruşun. İctimai diqqət qərarları hərəkətə gətirir.',
        },
        {
          title: 'Karbon izinizi azaldın',
          body: 'İstiləşmə buxarlanmanı artırır. Piyada getmək, ictimai nəqliyyat, elektrik qənaəti kiçik addımlardır, amma həllin iqlim hissəsidir.',
        },
      ],
    },
    {
      id: 'coast',
      title: 'Sahildə yaşayırsınızsa və ya istirahət edirsinizsə',
      intro: 'Dayazlaşan dəniz ayağınızın altındakı sahili dəyişir.',
      tips: [
        {
          title: 'Yeni dibdə ehtiyatlı olun',
          body: 'Bir neçə il əvvəl su altında olan torpaq yumşaq lil ola bilər, içində köhnə beton, metal və ya borular gizlənə bilər. Üstünə maşınla çıxmayın və uşaqları yanınızda saxlayın.',
        },
        {
          title: 'Quru olması əbədi deyil',
          body: 'Xəzri kimi güclü külək suyu bir neçə saatlıq düz sahilə uzaqlara qədər qova bilər, 1977–1995-ci illərdə isə Xəzər 2 m-dən çox qalxıb. Bu gün quru olduğu üçün yeni dibdə tikinti etməyin.',
        },
        {
          title: 'Tikməzdən və ya pul qoymazdan əvvəl yoxlayın',
          body: 'Bu gün suyun kənarında olan kafe, körpü və ya su qəbuledicisi 2030-cu ilə qədər sudan 40 m uzaqda qala bilər. Əvvəlcə bu saytda çimərliyinizin proqnozuna baxın.',
        },
        {
          title: 'Qayıqlar və balıqçılıq',
          body: 'Kanallar və kiçik limanlar hər il dayazlaşır. Dənizə çıxmazdan əvvəl dərinliyi yoxlayın və qayıq enişlərinin uzadılmalı olacağını nəzərə alın.',
        },
      ],
    },
    {
      id: 'community',
      title: 'Məktəblər, bələdiyyələr və biznes üçün',
      intro: 'Planlaşdırmanın ən çox fayda verdiyi yerlər.',
      tips: [
        {
          title: 'Proqnozla planlaşdırın',
          body: 'Çimərlik obyektlərini, su qəbuledicilərini və yeni körpüləri yerləşdirəndə 2030-cu ilin sahil xəttini nəzərə alın. Yerini dəyişmək və ya uzatmaq mümkün olan tikililərə üstünlük verin.',
        },
        {
          title: 'Bataqlıqları və çay mənsəblərini qoruyun',
          body: 'Kür kimi deltalar nərə balıqlarının balalarının böyüdüyü və quşların dincəldiyi yerlərdir. Onları sulu və qorunan saxlamaq dənizdəki həyatın aşağı səviyyəyə dözməsinə kömək edir.',
        },
        {
          title: 'Dərsdə danışın',
          body: 'Sayt pulsuzdur və internetsiz işləyir. «Bu, 1995-ci ildə bizim çimərliyimizdir» sözləri ilə başlayan dərs yadda qalır.',
        },
      ],
    },
  ],
  orgs: {
    title: 'Qoşula biləcəyiniz təşkilatlar',
    lead: 'Hər keçid yoxlanılıb. Təşkilat könüllü qəbul edirsə, bu düymənin üzərində yazılıb.',
    visit: 'Aç',
    items: [
      {
        id: 'idea',
        where: 'Azərbaycan',
        what: 'Xəzər sahilində gənclərin çimərlik təmizliyi, nərə balıqlarının qorunması və Qızılağac dəniz qoruğu.',
        action: 'Könüllü ol',
      },
      {
        id: 'savecaspian',
        where: 'Qazaxıstan · bütün region',
        what: '2024-cü ildə başlayan Xəzər uğrunda vətəndaş hərəkatı: tədqiqatlar, tədbirlər və petisiya.',
        action: 'Hekayəni paylaş',
      },
      {
        id: 'unv',
        where: 'Bütün dünya, onlayn',
        what: 'BMT və tərəfdaş layihələrində, o cümlədən ekoloji və iqlim layihələrində uzaqdan könüllülük.',
        action: 'Tapşırıq tap',
      },
      {
        id: 'bluemarine',
        where: 'Azərbaycan, Türkmənistan, Qazaxıstan',
        what: 'Xəzər nərə balıqlarının xilası: Xəzərdə ilk dəniz qoruğu, qəlsəmə torlarına qadağa, balaların dənizə buraxılması.',
        action: 'Layihə haqqında oxu',
      },
      {
        id: 'tehran',
        where: 'Xəzərin beş ölkəsi',
        what: 'Xəzərin qorunması haqqında hüquqi cəhətdən məcburi olan yeganə müqavilə; BMT Ətraf Mühit Proqramı ilə birgə işləyir.',
        action: 'Nə qərar verildiyini öyrən',
      },
      {
        id: 'kaspika',
        where: 'Qazaxıstan',
        what: 'Başqa heç yerdə yaşamayan, nəsli kəsilməkdə olan Xəzər suitisinin xilası və öyrənilməsi.',
        action: 'Suitilər haqqında öyrən',
      },
    ],
  },
  sources: 'Mənbələr',
};

export const methodAz: MethodContent = {
  title: 'Necə işləyir',
  lead: 'Pulsuz peyk şəkilləri, bir az fizika və çoxlu yoxlama. Hər şey açıq məlumatlar üzərində qurulub, kod da açıqdır.',
  steps: [
    {
      title: '1. Kosmosdan şəkillər',
      body: 'Landsat peykləri (NASA/USGS) 1984-cü ildən hər 16 gündən bir Xəzəri piksel başına 30 m dəqiqliklə çəkir; Sentinel-2 (ESA) isə 2015-ci ildən, 10 m. Hər beş illik nöqtə üçün bütün təmiz yay şəkillərini götürürük — 23-dən 130-a qədər.',
    },
    {
      title: '2. Su haradadır',
      body: 'Su yaxın infraqırmızı işığı udur, quru isə onu əks etdirir. NDWI su indeksi = (yaşıl − İQ) / (yaşıl + İQ) suyun üzərində yüksək, qurunun üzərində aşağı olur. Buludlar maska ilə çıxarılır, bütün şəkillərin medianı isə dalğaları və küləyin təsirini aradan qaldırır.',
    },
    {
      title: '3. Sahil xətti',
      body: 'Sahil indeksin ən kəskin dəyişdiyi yerdən, pikseldən də dəqiq çəkilir. Qurudakı göllər və gölməçələr çıxarılır.',
    },
    {
      title: '4. Hər 100 m-dən bir ölçmə',
      body: 'ABŞ Geoloji Xidmətinin metodunda (DSAS) olduğu kimi, hər 100 m-dən bir sahilə perpendikulyar xətt çəkilir. Hər xətt üzrə düz xətt modeli geri çəkilmə sürətini və onun xətasını verir.',
    },
    {
      title: '5. Çimərlik olmayanı saymırıq',
      body: 'Körpülər və limanlar OpenStreetMap-dən götürülür. Divarları və sahil bəndlərini fizika tapır: dəniz metrlərlə düşüb, su kənarı isə demək olar ki, yerindən tərpənməyibsə, deməli orada betondur. Bilgəhdə bu, sonra yerində təsdiqləndi.',
    },
    {
      title: '6. 2030 proqnozu',
      body: 'Hər xətt üzrə model dəniz bir metr düşəndə sahilin neçə metr çəkildiyini öyrənir — bu, Δx = Δh / tan α düsturundakı dəniz dibinin mailliyidir. 2030-cu il üçün səviyyə ssenariləri gələcək sahili verir.',
    },
  ],
  checks: {
    title: 'Bunun düzgün olduğunu haradan bilirik',
    points: [
      'Proqrama dənizin tarixini heç kim deməyib, amma o, 1995-ci il ətrafındakı zirvəni və ondan sonrakı düşüşü özü tapıb.',
      'Fizika ilə üst-üstə düşür: 2,5% mailli dibdə 2,4 m düşüş təxminən 96 m geri çəkilmə deməkdir; ölçülən 93 m-dir.',
      'İki müstəqil peyk eyni sahili təxminən 13–15 m dəqiqliklə çəkir.',
      'Landsat şəkillərinin yarım piksel (15 m) sürüşməsi yerindən tərpənə bilməyən beton divarda aşkar edilib və düzəldilib.',
    ],
  },
  limits: {
    title: 'Məhdudiyyətlər',
    points: [
      'Piksel 10–30 m-dir, ona görə ayrıca bir il təxminən bir piksel dəqiqliklə məlumdur; çoxillik sürət isə xeyli dəqiqdir.',
      'Proqnoz dənizin seçilmiş sürətlə düşməyə davam edəcəyini fərz edir; bu, ssenaridir, kəhanət deyil.',
      'Növbəti yoxlama — yerində GPS ilə su kənarı boyunca gəzməkdir.',
    ],
  },
};
