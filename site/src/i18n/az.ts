import type { Dict } from './en';

/**
 * Azerbaijani ordinal suffix for a year: 1995-ci, 2030-cu, 2010-cu, 2003-cü, 2006-cı.
 * It follows the vowel of the last spoken number word (vowel harmony).
 */
export function azOrdinal(n: number): string {
  const ones = n % 10;
  const tens = Math.floor(n / 10) % 10;
  const hundreds = Math.floor(n / 100) % 10;
  // The last spoken word decides: ones if present, else tens, else hundreds, else thousands.
  const byOnes = ['', 'ci', 'ci', 'cü', 'cü', 'ci', 'cı', 'ci', 'ci', 'cu'];
  const byTens = ['', 'cu', 'ci', 'cu', 'cı', 'ci', 'cı', 'ci', 'ci', 'cı'];
  if (ones) return byOnes[ones] ?? 'ci';
  if (tens) return byTens[tens] ?? 'ci';
  if (hundreds) return 'cü'; // yüz
  return 'ci'; // min
}

const y = (n: number) => `${n}-${azOrdinal(n)}`;

export const az: Dict = {
  langName: 'Azərbaycanca',
  nav: { map: 'Sahil', ideas: 'İdeyalar', help: 'Xəzərə kömək' },
  hero: {
    kicker: 'Xəzər dənizi · 1985-ci ildən peyk müşahidələri',
    title: 'Xəzər geri çəkilir.',
    lead: (drop: string, year: number) =>
      `${y(year)} ildən bəri dəniz ${drop} aşağı düşüb. Peyklər bunun hər metrini görüb. Bu sayt hər çimərlik üzrə suyun hara çəkildiyini və 2030-cu ildə harada olacağını ölçür.`,
    cta: 'Sahilə bax',
    chartLabel: 'Xəzər dənizinin səviyyəsi illər üzrə',
    chartHint: 'İstənilən ili görmək üçün qrafik üzərində gəzdirin.',
    chartNote: 'İllik orta səviyyə, okean səviyyəsinə nisbətən metrlə. NASA peyk altimetriyası.',
    now: 'indi',
  },
  dive: {
    hint: 'Yaxınlaşmaq üçün aşağı sürüşdürün',
    earth: 'Yer',
    sea: 'Xəzər',
    alt: 'Hündürlük',
    km: 'km',
    skip: 'Birbaşa sahilə',
    space: {
      title: 'Bu, Xəzərdir',
      body: 'Yer üzündə ən böyük qapalı su hövzəsi, beş ölkənin ortaq dənizi. Peyklər onu 1985-ci ildən hər yay çəkir.',
    },
    absheron: {
      title: 'Abşeron',
      body: 'Bakının yerləşdiyi yarımada. Dənizin geri çəkilməsi onun çimərliklərində daha aydın görünür.',
    },
    bilgah: (m: string) =>
      `1995-ci ildən bəri dəniz burada təxminən ${m} geri çəkilib. İl-il necə olduğuna baxın.`,
  },
  facts: {
    title: 'Rəqəmlərlə Xəzər',
    level: 'Xəzərin səviyyəsi 1995-ci ildən bəri düşüb',
    beach: 'Bilgəh çimərliyində dəniz geri çəkilib',
    ahead: 'indiki templə 2030-a qədər daha çəkiləcək',
    years: 'il peyk şəkilləri, 1985–2025',
  },
  areas: {
    title: 'Sahil seçin',
    bilgah: { name: 'Bilgəh', place: 'Abşeronun şimal sahili, Bakı' },
    shikhov: { name: 'Şıxov', place: 'Bakı buxtasının cənubu' },
    north: { name: 'Şimali Xəzər', place: 'Atıraudan Komsomolets körfəzinə qədər, Qazaxıstan' },
    soon: 'Hesablanır',
  },
  beach: {
    modeCompare: 'Əvvəl və indi',
    modeTimeline: 'İlbəil',
    compareHint: 'Xətti sürüşdürün',
    compareLabel: (a: number, b: number) => `${a} və ${b} illərinin müqayisəsi`,
    year: 'İl',
    play: 'Oynat',
    pause: 'Dayandır',
    coastThen: (n: number) => `${y(n)} ildə sahil`,
    coastNow: (n: number) => `${y(n)} ildə sahil`,
    forecast: '2030 proqnozu',
    scenario: { slow: 'ildə 10 sm', trend: 'ildə 20 sm', fast: 'ildə 30 sm' },
    scenarioLabel: 'Dəniz düşməyə davam etsə:',
    measurements: 'Ölçmələri göstər',
    showNewLand: 'Quruya çevrilən dibi göstər',
    newLand: (area: string, from: number) => `${y(from)} ildə dəniz olan ${area} dib`,
    newLandNote: 'Tikinti zamanı doldurulmuş torpaq da daxildir.',
    legendRate: 'Dənizin geri çəkilməsi, m/il',
    legendFixed: 'Divar və ya sahil bəndi',
    legendArtificial: 'Liman, körpü',
    picture: (n: number, sensor: string) => `Peyk şəkli, ${y(n)} ilin yayı (${sensor})`,
    stat: {
      rate: 'ildə dəniz sahildən uzaqlaşır',
      net: (from: number) => `çimərlik ${y(from)} ildən bəri açılıb`,
      forecast: (n: number) => `${y(n)} ilə qədər indiki templə daha`,
      slope: 'dəniz dibinin mailliyi',
      netCoast: (from: number) => `sahil ${y(from)} ildən bəri bu qədər irəlilədi`,
    },
    honestOverview: (px: number, n: number) =>
      `Çox düz sahilin icmalı, piksel başına ${px} m (${n} ölçmə xətti, hər 2 km-dən bir). Qamışlıqlar, şoranlıqlar və küləyin qovduğu su ayrı-ayrı illəri bir neçə yüz metr qeyri-dəqiq edir; çoxillik meyil isə aydın görünür.`,
    honest: (gap: number, n: number) =>
      `Yalnız qumlu çimərliklər hesablanır (${n} ölçmə xətti). Divarlar, limanlar və körpülər xəritədə göstərilir, amma hesaba alınmır. İki peykin nəticələri təxminən ${gap} m fərqlənir.`,
  },
  ideas: {
    title: 'Xəzər üçün ideyalar',
    lead: 'Xəzərə necə kömək edərdiniz? İdeyanızı paylaşın, bəyəndiklərinizi dəstəkləyin, şərhlərdə onları tamamlayın.',
    moderated:
      'Hər yazı yoxlanılır: əvvəlcə söz filtri, sonra moderator dərc olunmazdan əvvəl onu təsdiqləyir.',
    label: 'İdeyanız',
    placeholder: 'Məsələn: hər yaz çimərliyimizi ölçən məktəb layihəsi…',
    nameLabel: 'Ad (istəyə görə)',
    submit: 'Paylaş',
    sending: 'Yoxlanılır…',
    posted: 'Təşəkkür edirik! İdeyanız divardadır.',
    pending: 'Təşəkkür edirik! İdeyanız moderatorun yoxlamasını gözləyir və tezliklə görünəcək.',
    rejected: 'İdeya yoxlamadan keçmədi. Zəhmət olmasa, nəzakətli və Xəzər mövzusunda yazın.',
    tooShort: (min: number) => `Ən azı ${min} simvol yazın.`,
    tooLong: (max: number) => `Zəhmət olmasa, ${max} simvoldan çox yazmayın.`,
    wait: 'Dəqiqədə yalnız bir yazı. Bir az sonra yenidən cəhd edin.',
    banned: 'Zəhmət olmasa, kobud sözlər işlətməyin.',
    failed: 'İndi paylaşmaq alınmadı. İnterneti yoxlayıb yenidən cəhd edin.',
    left: (n: number) => `${n} qaldı`,
    like: 'Bəyən',
    liked: 'Bəyəndiniz',
    likes: (n: number) => `${n} bəyənmə`,
    report: 'Şikayət et',
    reported: 'Şikayət göndərildi',
    actionFailed: 'Alınmadı. İnterneti yoxlayıb yenidən cəhd edin.',
    empty: 'Hələ ideya yoxdur. İlk siz olun.',
    demo: 'Demo rejimi: ümumi divar hələ qoşulmayıb, ona görə yazılar yalnız bu brauzerdə saxlanılır.',
    sortNew: 'Yeni',
    sortTop: 'Ən çox bəyənilən',
    anonymous: 'Anonim',
    loading: 'İdeyalar yüklənir…',
    showComments: (n: number) => (n === 0 ? 'Şərh yaz' : `${n} şərh`),
    hideComments: 'Şərhləri gizlət',
    commentLabel: 'Şərhiniz',
    commentPlaceholder: 'İdeyanı tamamlayın və ya sual verin…',
    commentSubmit: 'Cavab ver',
    noComments: 'Hələ şərh yoxdur.',
    commentPosted: 'Şərh əlavə edildi.',
    commentPending: 'Şərhiniz moderatorun yoxlamasını gözləyir.',
    commentRejected: 'Şərh yoxlamadan keçmədi.',
    teaserLead: (n: number) =>
      n > 0
        ? `İnsanlardan artıq ${n} ideya var. Oxuyun, bəyənin, öz ideyanızı əlavə edin.`
        : 'Xəzərə necə kömək etməyi ilk siz təklif edin.',
    open: 'İdeyaları oxu',
    calloutKicker: 'Sizin səsiniz',
    calloutTitle: 'Xəzər üçün siz nə edərdiniz?',
    calloutLead:
      'İdeyanızı və ya sadəcə fikrinizi paylaşın. Başqaları onu bəyənə və tamamlaya bilər, ən yaxşı ideyalar yuxarı qalxır.',
    calloutStart: 'Necə başlayacağınızı bilmirsiniz? Bir başlanğıc seçin:',
    starters: [
      'Məktəbimizdə biz edə bilərdik…',
      'Evimizin yaxınlığındakı çimərlikdə gördüm ki…',
      'Bakıda hər kəs edə bilərdi…',
    ],
    calloutShare: 'İdeyanı paylaş',
  },
  mod: {
    title: 'Moderasiya',
    email: 'Email',
    password: 'Şifrə',
    signIn: 'Daxil ol',
    signingIn: 'Daxil olunur…',
    signInFailed: 'Email və ya şifrə səhvdir, ya da bu hesab moderator deyil.',
    notConfigured: 'Ümumi divar hələ qoşulmayıb, yoxlanılacaq bir şey yoxdur.',
    signOut: 'Çıxış',
    pending: 'Yoxlama gözləyir',
    reported: 'Şikayətlər',
    reports: (n: number) => `${n} şikayət`,
    keep: 'Saxla',
    remove: 'Saytdan sil',
    recent: 'Son qərarlar',
    empty: 'Burada heç nə yoxdur.',
    approve: 'Təsdiqlə',
    reject: 'Rədd et',
    idea: 'İdeya',
    comment: 'Şərh',
    refresh: 'Yenilə',
  },
  units: { m: 'm', mYr: 'm/il', km: 'km', ha: 'ha', km2: 'km²' },
  footer: {
    made: 'Müəllif: Jamil Faraj, Bakı.',
    data: 'Məlumatlar: Landsat (NASA/USGS); dəyişdirilmiş Copernicus Sentinel məlumatları 2015–2025 (ESA); Xəzərin səviyyəsi: NASA Global Water Monitor; körpülər və limanlar © OpenStreetMap iştirakçıları.',
    media:
      'Planet: NASA Blue Marble Next Generation; bütün dənizin şəkli: MODIS MCD43A4 (NASA). Mənbə:',
  },
};
