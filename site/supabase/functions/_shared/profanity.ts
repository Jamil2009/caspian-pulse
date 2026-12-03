/**
 * First line of moderation: obscene words and slurs in Azerbaijani, Russian, English and
 * Chinese. Shared by the website (instant feedback) and the server function (the check
 * that counts), so both always agree. It only blocks the unambiguous; everything subtler
 * (insults without swear words, spam, nonsense, off-topic) is judged by the AI step.
 *
 * Matching is done on a normalised copy of the text: lower case, look-alike characters
 * and digits mapped to letters (x→х in Cyrillic words, 0→o, @→a…), stretched letters
 * collapsed ("fuuuck"), and separators inside a word removed ("f.u.c.k"). Most roots
 * match only at the start of a word, because they also occur inside ordinary words
 * (рубля contains бля; götürmək starts like göt).
 */

/** Roots that start a word, per language (after normalisation). */
const WORD_START: readonly string[] = [
  // Russian
  'хуй',
  'хуе',
  'хуё',
  'хуя',
  'хуи',
  'пизд',
  'бля',
  'ебат',
  'ебан',
  'ебал',
  'ебу',
  'ёб',
  'еби',
  'заеб',
  'наеб',
  'проеб',
  'уеб',
  'выеб',
  'отъеб',
  'долбоеб',
  'долбоёб',
  'мудак',
  'мудил',
  'пидор',
  'пидар',
  'залуп',
  'гандон',
  'шлюх',
  'дроч',
  'сучк',
  'сука',
  'суки',
  'суку',
  'ублюд',
  'мандавош',
  'пиздец',
  // English
  'fuck',
  'motherfuck',
  'shit',
  'bullshit',
  'bitch',
  'cunt',
  'asshole',
  'dickhead',
  'bastard',
  'slut',
  'whore',
  'faggot',
  'nigger',
  'nigga',
  'wanker',
  // Azerbaijani (Latin and common Cyrillic/Russian-keyboard spellings)
  'sikim',
  'sikdir',
  'sikər',
  'sikir',
  'sikdi',
  'sikmək',
  'sikiş',
  'amcıq',
  'amcix',
  'qəhbə',
  'qehbe',
  'gehbe',
  'orospu',
  'peysər',
  'peyser',
  'dalbayob',
  'gijdıllaq',
  'gijdillaq',
  'götvərən',
  'gotveren',
  'pezeveng',
  'pezəvəng',
];

/** Whole words only (they are ordinary syllables inside longer words). */
const WHOLE_WORD: readonly string[] = ['хер', 'сук', 'sik', 'göt', 'dick', 'ass'];

/** Chinese has no spaces between words: these are matched anywhere. */
const CHINESE: readonly string[] = [
  '操你',
  '肏',
  '傻逼',
  '傻b',
  '煞笔',
  '他妈的',
  '你妈',
  '妈的',
  '草泥马',
  '鸡巴',
  '屌',
  '婊子',
  '贱人',
  '王八蛋',
  '狗日',
  '日你',
  '去死',
];

/** Look-alikes and leetspeak, applied before matching. */
const LATIN_TO_CYRILLIC: Record<string, string> = {
  a: 'а',
  b: 'в',
  c: 'с',
  e: 'е',
  h: 'н',
  k: 'к',
  m: 'м',
  o: 'о',
  p: 'р',
  t: 'т',
  x: 'х',
  y: 'у',
};
const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const CYRILLIC = /[а-яё]/;

/** Lower case, leetspeak and look-alikes mapped, stretched letters collapsed. */
export function normalise(text: string): string[] {
  const lower = text.toLowerCase().normalize('NFC');
  // Split into words; keep letters of every script, digits and the leet symbols.
  const words = lower.split(/[^\p{L}\p{N}@$!.*_-]+/u).filter(Boolean);
  return words.map((raw) => {
    // "f.u.c.k" / "f*ck" style: drop separators inside the word.
    let w = raw.replace(/[.*_-]+/g, '');
    w = w.replace(/./gu, (ch) => LEET[ch] ?? ch);
    // A word written mostly in Cyrillic with a few Latin look-alikes ("xуй"): convert them.
    if (CYRILLIC.test(w)) w = w.replace(/./gu, (ch) => LATIN_TO_CYRILLIC[ch] ?? ch);
    // Stretched letters: three or more of the same letter count as one ("fuuuck").
    return w.replace(/(\p{L})\1{2,}/gu, '$1');
  });
}

export interface BannedHit {
  word: string;
}

/** The first obscene word found, or null if the text is clean. */
export function findBanned(text: string): BannedHit | null {
  for (const c of CHINESE) if (text.includes(c)) return { word: c };
  for (const w of normalise(text)) {
    if (WHOLE_WORD.includes(w)) return { word: w };
    for (const root of WORD_START) {
      if (w.startsWith(root)) return { word: w };
    }
  }
  return null;
}
