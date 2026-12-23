import type { Channel, Video } from './types';

/**
 * Forgiving search for children: typos, half words, Arabic spelling variants (أ/ا, ة/ه, ى/ي), and names
 * written in the other alphabet ("بيبا بيج" finds "Peppa Pig"). It only ever looks through approved videos.
 */

// ---------- normalising ----------

/** lower case, no accents or tashkeel, one spelling for letters people mix up */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/ٱ/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
}

const words = (s: string) =>
  (fold(s).match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => (/^(وال|بال|ال)/.test(w) && w.replace(/^(وال|بال|ال)/, '').length >= 3 ? w.replace(/^(وال|بال|ال)/, '') : w));

const AR: Record<string, string> = {
  ا: 'a', ب: 'b', ت: 't', ث: 's', ج: 'g', ح: 'h', خ: 'k', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'X', ص: 's', ض: 'd',
  ط: 't', ظ: 'z', ع: 'a', غ: 'g', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'u', ي: 'i', ء: '',
};

/** Roughly how a word sounds, the same for both alphabets: "كوكوميلون" and "cocomelon" both give "kukumilun". */
export function sound(w: string): string {
  const s = /[\u0600-\u06ff]/.test(w)
    ? w.replace(/ه$/, '').replace(/تش/g, 'ش').replace(/[\u0600-\u06ff]/g, (c) => AR[c] ?? '')
    : w
        .replace(/(.{3,})e$/, '$1')
        .replace(/sh|ch/g, 'X')
        .replace(/ph/g, 'f')
        .replace(/th/g, 't')
        .replace(/ck/g, 'k')
        .replace(/oo|ou/g, 'u')
        .replace(/ee|ea|ey/g, 'i')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/x/g, 'ks')
        .replace(/[cq]/g, 'k')
        .replace(/p/g, 'b')
        .replace(/v/g, 'f')
        .replace(/j/g, 'g')
        .replace(/[wo]/g, 'u')
        .replace(/[ye]/g, 'i');
  return s.replace(/(.)\1+/g, '$1');
}

/** Words children ask for in Arabic while the title is in English. */
const MEANS: Record<string, string> = {
  سمسم: 'sesame', اغاني: 'song', اغنيه: 'song', قطه: 'cat', كلب: 'dog', اسد: 'lion', فيل: 'elephant', قرد: 'monkey', حصان: 'horse',
  سمكه: 'fish', قرش: 'shark', بطه: 'duck', ارنب: 'rabbit', ديناصور: 'dinosaur', ديناصورات: 'dinosaur', حيوان: 'animal', حيوانات: 'animal',
  فراشه: 'butterfly', عنكبوت: 'spider', عربيه: 'car', عربيات: 'car', سياره: 'car', قطر: 'train', قطار: 'train', اتوبيس: 'bus', باص: 'bus',
  طياره: 'plane', جرار: 'tractor', شاحنه: 'truck', حفار: 'excavator', مطافي: 'fire', بوليس: 'police', شرطه: 'police', دكتور: 'doctor',
  الوان: 'color', لون: 'color', ارقام: 'number', حروف: 'abc', اشكال: 'shape', رسم: 'draw', تلوين: 'color', قصه: 'story', قصص: 'story',
  نوم: 'sleep', حمام: 'bath', اكل: 'food', فاكهه: 'fruit', تفاح: 'apple', موز: 'banana', كيك: 'cake', لعبه: 'toy', العاب: 'toy',
  بيت: 'house', مدرسه: 'school', بحر: 'sea', فضاء: 'space', قمر: 'moon', شمس: 'sun', نجمه: 'star', مطر: 'rain', تلج: 'snow', ثلج: 'snow',
  عيد: 'birthday', اميره: 'princess', بيبي: 'baby', ماما: 'mommy', بابا: 'daddy', رقص: 'dance', علوم: 'science', تجارب: 'experiment',
  احمر: 'red', ازرق: 'blue', اخضر: 'green', اصفر: 'yellow', حقيقي: 'real', هالوين: 'halloween', كريسماس: 'christmas',
  عمر: 'omar',
};

/** filler that shouldn't decide a match: "عايز فيديو بيبا" is a search for "بيبا" */
const FILLER = new Set('فيديو فيديوهات عايز عايزه عاوز عاوزه هات شغل قناه من في على و يا the a an of and video videos'.split(' '));

// ---------- comparing two words ----------

const VOWEL = /[aiu]/;

/** Edit distance (swapped neighbours count once). `soft` makes vowels cheap, for comparing sounds. */
function distance(a: string, b: string, soft: boolean): number {
  const cost = (c: string) => (soft && VOWEL.test(c) ? 0.4 : 1);
  let prev2: number[] = [];
  let prev = [0];
  for (let j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + cost(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const row = [prev[0] + cost(a[i - 1])];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      const swap = Math.max(cost(a[i - 1]), cost(b[j - 1]));
      row[j] = Math.min(prev[j] + cost(a[i - 1]), row[j - 1] + cost(b[j - 1]), prev[j - 1] + (same ? 0 : swap));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

/** 0 = no match … 10 = the same word */
export function wordScore(q: string, w: string): number {
  if (q === w) return 10;
  if (q.length >= 2 && w.startsWith(q)) return 8;
  const means = MEANS[q];
  if (means && (w === means || w === means + 's' || (means.length >= 4 && w.startsWith(means)))) return 8;
  if (q.length >= 3 && w.includes(q)) return 6;
  if (w.length >= 4 && q.startsWith(w)) return 6; // "cars" typed, title says "car..."
  if (/^\d+$/.test(q) || q.length < 3 || w.length < 3) return 0;
  if (q.length >= 4 && Math.abs(q.length - w.length) <= 2) {
    const d = distance(q, w, false);
    if (d <= 1 || (q.length >= 7 && d <= 2)) return 6 - d;
  }
  // half a word with a typo in it: "cocomil" for "cocomelon"
  if (q.length >= 5 && w.length > q.length && distance(q, w.slice(0, q.length), false) <= 1) return 4;
  const sq = sound(q);
  const sw = sound(w);
  if (sq.length < 3 || sw.length < 3) return 0;
  if (sq === sw) return 5;
  if (sq.length >= 4 && sw.startsWith(sq)) return 4;
  return distance(sq, sw, true) <= 0.18 * Math.max(sq.length, sw.length) ? 3.5 : 0;
}

// ---------- searching ----------

/** a name's words, plus neighbours joined, so "coco melon" and "cocomelon" are the same */
function nameWords(s: string): string[] {
  const w = words(s);
  return [...w, ...w.slice(1).map((x, i) => w[i] + x)];
}

function matcher(query: string) {
  const all = words(query);
  const useful = all.filter((w) => !FILLER.has(w));
  const terms = useful.length ? useful : all;
  const joined = terms.length > 1 && terms.length <= 3 ? terms.join('') : null;
  const memo = new Map<string, number>();
  const one = (q: string, w: string) => {
    const k = q + ' ' + w;
    let s = memo.get(k);
    if (s === undefined) memo.set(k, (s = wordScore(q, w)));
    return s;
  };
  const best = (q: string, list: string[]) => {
    // "وهنا" is "and Hana": try it without the joined "و" too
    const bare = q.length >= 4 && q.startsWith('و') ? q.slice(1) : null;
    return list.reduce((m, w) => Math.max(m, one(q, w), bare ? one(bare, w) : 0), 0);
  };

  /** fields: [words, weight]; returns 0 unless at least half of what was typed is found */
  return (fields: [string[], number][]) => {
    if (!terms.length) return 0;
    let found = 0;
    let score = 0;
    for (const t of terms) {
      const s = Math.max(...fields.map(([list, weight]) => best(t, list) * weight));
      if (s > 0) found++;
      score += s;
    }
    if (joined) {
      const j = Math.max(...fields.map(([list, weight]) => best(joined, list) * weight));
      if (j >= 3.5) return Math.max(100 + j, found === terms.length ? 100 + score / terms.length : 0);
    }
    if (found * 2 < terms.length || !found) return 0;
    // finding everything that was typed always beats finding part of it
    return (found / terms.length) * 100 + score / terms.length;
  };
}

export type SearchResults = { channels: Channel[]; videos: Video[] };

export function searchLibrary(query: string, channels: Channel[], videos: Video[], limit = 120): SearchResults {
  if (!fold(query).trim()) return { channels: [], videos: [] };
  const score = matcher(query);
  const names = new Map<string, string[]>();
  const nameOf = (id: string, title: string) => {
    let n = names.get(id);
    if (!n) names.set(id, (n = nameWords(title)));
    return n;
  };
  const rank = <T,>(list: T[], f: (x: T) => number) =>
    list
      .map((x, i) => ({ x, i, s: f(x) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((r) => r.x);

  return {
    // a channel is only offered when everything typed fits its name
    channels: rank(channels, (c) => {
      const s = score([[nameWords(`${c.title} ${c.handle}`), 1]]);
      return s >= 100 ? s : 0;
    }),
    videos: rank(videos, (v) => score([[words(v.title), 1], [nameOf(v.channelId, v.channelTitle), 0.85]])).slice(0, limit),
  };
}
