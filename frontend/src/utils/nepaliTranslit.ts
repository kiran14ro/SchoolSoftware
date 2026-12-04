/**
 * Best-effort Roman (English) -> Devanagari (Nepali) transliteration.
 *
 * Used by the School Setup form so that typing "Little Angel School" in the
 * School Name field automatically fills the Nepali Name field with
 * "लिटिल एन्जेल स्कूल". Common school words use a small dictionary for a
 * natural result; everything else is handled phonetically (Romanized Nepali
 * keyboard style). Dependency-free and deterministic.
 *
 * The result is a convenience for data entry - the Nepali fields remain
 * editable by hand.
 */

const CONSONANTS: string[] = [
  'kshh', 'ksh', 'gny', 'chh', 'shh', 'ssh', 'tth', 'ddh',
  'kh', 'gh', 'ng', 'ch', 'jh', 'ny', 'tt', 'dd', 'nn',
  'th', 'dh', 'ph', 'bh', 'sh', 'tr', 'gy',
  'k', 'g', 'c', 'j', 't', 'd', 'n', 'p', 'f', 'b', 'm',
  'y', 'r', 'l', 'v', 'w', 'q', 's', 'z', 'h', 'x',
].sort((a, b) => b.length - a.length);

const CONSONANT_VALUE: Record<string, string> = {
  kshh: 'क्ष', ksh: 'क्ष', gny: 'ज्ञ', chh: 'छ', shh: 'ष', ssh: 'ष',
  tth: 'ठ', ddh: 'ढ', kh: 'ख', gh: 'घ', ng: 'ङ', ch: 'च', jh: 'झ',
  ny: 'ञ', tt: 'ट', dd: 'ड', nn: 'ण', th: 'थ', dh: 'ध', ph: 'फ',
  bh: 'भ', sh: 'श', tr: 'त्र', gy: 'ज्ञ',
  k: 'क', g: 'ग', c: 'क', j: 'ज', t: 'त', d: 'द', n: 'न', p: 'प',
  f: 'फ', b: 'ब', m: 'म', y: 'य', r: 'र', l: 'ल', v: 'व', w: 'व',
  q: 'क', s: 'स', z: 'ज', h: 'ह', x: 'क्स',
};

// Independent vowels, longest first so "aa" is not read as "a" + "a".
const VOWELS: [string, string][] = [
  ['aa', 'आ'], ['ai', 'ऐ'], ['au', 'औ'], ['ee', 'ई'], ['ii', 'ई'],
  ['oo', 'ऊ'], ['uu', 'ऊ'], ['ri', 'ऋ'],
  ['a', 'अ'], ['i', 'इ'], ['u', 'उ'], ['e', 'ए'], ['o', 'ओ'],
];

// Dependent vowel signs. '' is the inherent 'a' (no sign).
const MATRAS: [string, string][] = [
  ['aa', 'ा'], ['ai', 'ै'], ['au', 'ौ'], ['ee', 'ी'], ['ii', 'ी'],
  ['oo', 'ू'], ['uu', 'ू'], ['ri', 'ृ'],
  ['a', ''], ['i', 'ि'], ['u', 'ु'], ['e', 'े'], ['o', 'ो'],
];

const VIRAMA = '\u094D'; // ्

/** Words that read better translated than spelled out phonetically. */
const WORD_MAP: Record<string, string> = {
  school: 'स्कूल', schools: 'स्कूलहरू',
  secondary: 'माध्यमिक', higher: 'उच्च', primary: 'प्राथमिक', basic: 'आधारभूत',
  english: 'अङ्ग्रेजी', nepali: 'नेपाली',
  academy: 'एकेडेमी', college: 'कलेज', institute: 'इन्स्टिच्युट', university: 'विश्वविद्यालय',
  international: 'अन्तर्राष्ट्रिय', public: 'सार्वजनिक', private: 'निजी',
  community: 'सामुदायिक', model: 'मोडेल', modern: 'आधुनिक',
  sunshine: 'सनशाइन', metropolitan: 'महानगरपालिका', city: 'सहर',
  education: 'शिक्षा', educational: 'शैक्षिक', board: 'बोर्ड',
  little: 'लिटिल', angel: 'एन्जेल', angels: 'एन्जेल्स',
  bright: 'ब्राइट', future: 'फ्युचर', dream: 'ड्रिम', happy: 'ह्याप्पी',
  nepal: 'नेपाल', kathmandu: 'काठमाडौं', dang: 'दाङ', lumbini: 'लुम्बिनी',
  bagmati: 'बागमती', ghorahi: 'घोराही', tulsipur: 'तुल्सिपुर',
  shrestha: 'श्रेष्ठ', thapa: 'थापा', singh: 'सिंह',
  and: 'र',
};

const isLatinLetter = (c: string) => /[a-z]/.test(c);

function matchMatra(input: string, i: number): { token: string; value: string } | null {
  for (const [token, value] of MATRAS) {
    if (input.startsWith(token, i)) return { token, value };
  }
  return null;
}

/** True for a bare Devanagari consonant that can still take a matra. */
const isBareConsonant = (c: string) => /[\u0915-\u0939\u0958-\u095F]/.test(c);

/** Phonetic transliteration of a single (mostly lowercased) word. Latin
 *  letters are converted; existing Devanagari characters are kept as-is, so
 *  this also works while typing Roman characters into a Nepali field. */
function transliterateWord(word: string): string {
  let out = '';
  let i = 0;
  let bareConsonant = false;
  while (i < word.length) {
    const ch = word[i];
    if (!isLatinLetter(ch)) {
      out += ch;
      bareConsonant = isBareConsonant(ch);
      i += 1;
      continue;
    }

    const consonant = CONSONANTS.find(token => word.startsWith(token, i));
    if (consonant) {
      out += CONSONANT_VALUE[consonant];
      i += consonant.length;
      bareConsonant = true;

      const matra = matchMatra(word, i);
      if (matra) {
        out += matra.value;
        i += matra.token.length;
        bareConsonant = false;
      } else if (i < word.length && isLatinLetter(word[i]) && CONSONANTS.some(token => word.startsWith(token, i))) {
        out += VIRAMA; // consonant cluster, e.g. "school" -> स्कूल
        bareConsonant = false;
      }
      continue;
    }

    const vowel = VOWELS.find(([token]) => word.startsWith(token, i));
    if (vowel) {
      // After an existing Devanagari consonant, use a dependent matra
      // ("का"), otherwise an independent vowel ("अ").
      const matra = matchMatra(word, i);
      out += bareConsonant && matra ? matra.value : vowel[1];
      i += vowel[0].length;
      bareConsonant = false;
      continue;
    }

    out += ch;
    bareConsonant = false;
    i += 1;
  }
  return out;
}

/** Convert a Roman/English string to its Devanagari approximation. */
export function toNepali(input: string): string {
  if (!input || !input.trim()) return '';

  // Split into words and separators so spaces, digits and punctuation survive.
  return input.split(/(\s+|[-–—_,.()]+)/).map(part => {
    if (!part || !/[a-zA-Z]/.test(part)) return part;

    const lower = part.toLowerCase();
    if (!/[\u0900-\u097F]/.test(part)) {
      const key = lower.replace(/[^a-z]/g, '');
      const dictionaryWord = WORD_MAP[key];
      if (dictionaryWord) return dictionaryWord;
    }
    return transliterateWord(lower);
  }).join('');
}

/**
 * Auto-fill helper: returns the Nepali value a field should hold after the
 * English source changed. The Nepali field is only overwritten while it is
 * empty or still equals the transliteration of the previous English value, so
 * a hand-edited Nepali value is never clobbered.
 */
export function autoNepali(
  prevEnglish: string,
  nextEnglish: string,
  currentNepali: string,
): string {
  const untouched = !currentNepali || currentNepali === toNepali(prevEnglish);
  return untouched ? toNepali(nextEnglish) : currentNepali;
}
