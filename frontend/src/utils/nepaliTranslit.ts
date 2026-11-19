/**
 * Best-effort phonetic transliteration: Roman (English) -> Devanagari (Nepali).
 *
 * This is intentionally dependency-free and deterministic. It follows the
 * usual "romanized Nepali" typing convention (the way people type on a
 * Hamro/Nepali Unicode keyboard): vowels, consonant digraphs (kh, gh, ch,
 * sh, th, ...), matras and conjuncts are all handled. It is a phonetic
 * approximation for data entry convenience - the user can always edit the
 * Nepali field by hand afterwards.
 *
 *   "Sunshine Secondary School" -> "सुनशिने सेचोन्दरय स्चूल"
 *   "Ramesh Shrestha"           -> "रमेश श्रेष्ठ"
 *   "Kathmandu Metropolitan"    -> "कथ्मन्दु मेत्रोपोलितन"
 */

const CONSONANTS: [string, string][] = [
  ['kshh', 'क्ष'], ['ksh', 'क्ष'], ['gny', 'ज्ञ'],
  ['chh', 'छ'], ['shh', 'ष'], ['ssh', 'ष'],
  ['kh', 'ख'], ['gh', 'घ'], ['ng', 'ङ'], ['ch', 'च'], ['jh', 'झ'],
  ['ny', 'ञ'], ['tt', 'ट'], ['tth', 'ठ'], ['dd', 'ड'], ['ddh', 'ढ'],
  ['nn', 'ण'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'],
  ['sh', 'श'], ['tr', 'त्र'], ['gy', 'ज्ञ'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'],
  ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['f', 'फ'],
  ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'],
  ['v', 'व'], ['w', 'व'], ['q', 'क'], ['s', 'स'], ['z', 'ज'],
  ['h', 'ह'], ['x', 'क्स'],
];

// Independent (standalone) vowel forms.
const VOWELS: [string, string][] = [
  ['aa', 'आ'], ['ai', 'ऐ'], ['au', 'औ'], ['ee', 'ई'], ['ii', 'ई'],
  ['oo', 'ऊ'], ['uu', 'ऊ'], ['A', 'आ'], ['I', 'ई'], ['U', 'ऊ'],
  ['a', 'अ'], ['i', 'इ'], ['u', 'उ'], ['e', 'ए'], ['o', 'ओ'],
  ['ri', 'ऋ'],
];

// Dependent vowel signs (matras). '' means the inherent 'a' (no sign).
const MATRAS: [string, string][] = [
  ['aa', 'ा'], ['ai', 'ै'], ['au', 'ौ'], ['ee', 'ी'], ['ii', 'ी'],
  ['oo', 'ू'], ['uu', 'ू'], ['A', 'ा'], ['I', 'ी'], ['U', 'ू'],
  ['a', ''], ['i', 'ि'], ['u', 'ु'], ['e', 'े'], ['o', 'ो'],
  ['ri', 'ृ'],
];

const VIRAMA = '\u094D'; // ्

const isLetter = (c: string) => /[A-Za-z]/.test(c);

function match(table: [string, string][], input: string, i: number): {
  token: string;
  value: string;
} | null {
  for (const [token, value] of table) {
    if (input.startsWith(token, i)) return { token, value };
  }
  return null;
}

/** Convert a Roman/English string to its Devanagari approximation. */
export function toNepali(input: string): string {
  if (!input) return '';
  let out = '';
  let i = 0;
  while (i < input.length) {
    const ch = input[i];

    if (!isLetter(ch)) {
      out += ch;
      i += 1;
      continue;
    }

    const consonant = match(CONSONANTS, input, i);
    if (consonant) {
      out += consonant.value;
      i += consonant.token.length;

      const matra = match(MATRAS, input, i);
      if (matra) {
        out += matra.value;
        i += matra.token.length;
      } else if (i < input.length && isLetter(input[i]) && match(CONSONANTS, input, i)) {
        // A consonant directly followed by another consonant forms a conjunct.
        out += VIRAMA;
      }
      continue;
    }

    const vowel = match(VOWELS, input, i);
    if (vowel) {
      out += vowel.value;
      i += vowel.token.length;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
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
