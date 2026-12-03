import { describe, expect, it } from 'vitest';
import { findBanned, normalise } from '../../supabase/functions/_shared/profanity';

const clean = [
  // Ordinary words that contain or start like a banned root.
  'Нужно 100 рублей и рубля на мешки для мусора',
  'Сукно и сукровица — обычные слова',
  'Мандарины и мандат депутата',
  'Tullantıları götürmək üçün könüllülər lazımdır',
  'Sikkə toplamaq üçün qutu qoyaq',
  'Amma bu fikir yaxşıdır',
  'I am sure we got this, the class can help',
  'Let us pass the class assignment about the Caspian',
  'Scunthorpe and Essex schools can join',
  'Dickens wrote about the sea',
  'Shiitake farms and fire retardant near the coast',
  '我们可以组织学生清理海滩',
  'Hər yaz çimərliyi ölçən məktəb layihəsi',
];

const dirty = [
  'это пиздец какой-то',
  'бля, море уходит',
  'xуй вам', // Latin x inside a Cyrillic word
  'f.u.c.k the oil companies',
  'fuuuuck',
  'what a sh1t idea',
  'you are a b!tch',
  'sikim bu fikri',
  'qəhbə',
  '傻逼',
  '你他妈的',
  'сука',
];

describe('profanity filter', () => {
  it.each(clean)('lets through: %s', (text) => {
    expect(findBanned(text)).toBeNull();
  });

  it.each(dirty)('blocks: %s', (text) => {
    expect(findBanned(text)).not.toBeNull();
  });

  it('normalises look-alikes, leetspeak and stretched letters', () => {
    expect(normalise('Xуй')).toEqual(['хуй']);
    expect(normalise('Sh1t')).toEqual(['shit']);
    expect(normalise('nooooo')).toEqual(['no']);
  });
});
