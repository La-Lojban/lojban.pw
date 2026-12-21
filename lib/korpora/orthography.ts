// Orthography converters adapted from melbi-zei-lojban/src/lojban-utils.ts (5065143).
export const orthographies = {
  "accented-latin": "Latin accented",
  standard: "Standard",
  zbalermorna: "Zbalermorna",
  tibetan: "Tibetan",
} as const;

export type Orthography = keyof typeof orthographies;
export const defaultOrthography: Orthography = "accented-latin";

/**
 * Rising iV/uV at word start (after ^, space, or pause) bind left-to-right
 * *before* medial VuV → VwV, so "iuuinai" → ɩuwiną (iu+ui+nai), not iwuiną.
 * After a consonant, Ciua still becomes Ciwa via the medial pass.
 */
function applyRisingAndMedialGlides(text: string): string {
  return text
    .replace(/(^|[.\s])u([aeiouy])/g, '$1w$2')
    .replace(/(^|[.\s])i([aeiouy])/g, '$1ɩ$2')
    .replace(/([ptkflscmxbdgvrzjnaeiouy.'])u([aeiouy])/g, '$1w$2')
    .replace(/([ptkflscmxbdgvrzjnaeiouy.'])i([aeiouy])/g, '$1ɩ$2');
}

function applyFallingDiphthongs(text: string): string {
  return text
    .replace(/au/g, 'ḁ')
    .replace(/ai/g, 'ą')
    .replace(/ei/g, 'ę')
    .replace(/oi/g, 'ǫ');
}

export function krulermorna(t: string): string {
  return applyFallingDiphthongs(
    applyRisingAndMedialGlides(
      t.replace(/\./g, '').replace(/^/, '.').toLowerCase()
    )
  ).replace(/\./g, '');
}

export function cohukrulermorna(t: string): string {
  return t
    .replace(/w/g, 'u')
    .replace(/ɩ/g, 'i')
    .replace(/ḁ/g, 'au')
    .replace(/ą/g, 'ai')
    .replace(/ę/g, 'ei')
    .replace(/ǫ/g, 'oi');
}

const UNICODE_START = 0xed80;
const lerfu_index = "ptkflscmx.' 1234bdgvrzjn`-,~    aeiouy    qw    AEIOUY";

export function latinToZbalermorna(c: string): string {
  if ((c.codePointAt(0) ?? 0) >= 0xed80) {
    return c ?? '';
  }
  if (c === ' ') return ' ';
  if (c === 'h' || c === 'H') c = "'";
  if (lerfu_index.includes(c))
    return String.fromCodePoint(UNICODE_START + lerfu_index.indexOf(c));
  else if (lerfu_index.includes(c.toLowerCase()))
    return String.fromCodePoint(
      UNICODE_START + lerfu_index.indexOf(c.toLowerCase())
    );
  if (c === '\n') return '\n';
  if (c === '\t') return '\t';
  return c;
}

// Ported from la sutysisku (`ceha.tibetan`). Runs krulermorna first, then maps
// to Tibetan script with subjoined consonants and vowel signs.

/** krulermorna as used by sutysisku's Tibetan path (glides + falling diphthongs). */
function krulermornaForTibetan(text: string): string {
  return applyFallingDiphthongs(
    applyRisingAndMedialGlides(text.replace(/\./g, ''))
  );
}

/**
 * Convert Lojban Latin text into Tibetan script (utco).
 * Source: `@sutysisku/sutysisku` `ceha.tibetan`, with particle matching
 * and word-initial diphthong carriers applied before/after krulermorna
 * so `sei` / `.au` etc. survive diphthong folding.
 */
export function latinToTibetan(input: string): string {
  let text = ' ' + input.toLowerCase().replace(/h/g, "'");

  // Discourse particles → Tibetan punctuation (before krulermorna folds ei/oi)
  text = text.replace(/\b(?<!')i(?!')\b/g, '།');
  text = text.replace(/\bce'o(?!')\b/g, '༉');
  text = text.replace(/\bni'o(?!')\b/g, '༈');
  text = text.replace(/\bsei(?!')\b/g, '༓');
  text = text.replace(/\btoi(?!')\b/g, '༻');
  text = text.replace(/\bto(?!')\b/g, '༺');
  text = text.replace(/\ble(?!')\b/g, '༼');
  text = text.replace(/\bku(?!')\b/g, '༽');

  text = krulermornaForTibetan(text);

  // Avoid clusters of more than 2 consonants
  text = text.replace(
    /([bdgjvzcfkpstxlmnr][bdgjvzcfkpstxlmnr])([bdgjvzcfkpstxlmnr])/g,
    '$1-$2'
  );

  // Basic consonants (ZWSP marks “open for vowel / subjoin”)
  text = text.replace(/b/g, 'བ\u200b');
  text = text.replace(/c/g, 'ཤ\u200b');
  text = text.replace(/d/g, 'ད\u200b');
  text = text.replace(/f/g, 'ཕ༹\u200b');
  text = text.replace(/g/g, 'ག\u200b');
  text = text.replace(/'/g, 'ཧ\u200b');
  text = text.replace(/ɩ/g, 'ཡ\u200b');
  text = text.replace(/j/g, 'ཞ\u200b');
  text = text.replace(/k/g, 'ཀ\u200b');
  text = text.replace(/l/g, 'ལ\u200b');
  text = text.replace(/m/g, 'མ\u200b');
  text = text.replace(/n/g, 'ན\u200b');
  text = text.replace(/p/g, 'པ\u200b');
  // a-chen carrier for word-initial vowels and folded diphthongs
  text = text.replace(/ (?=[aeiouyąḁęǫ])/g, 'ཨ\u200b');
  text = text.replace(/r/g, 'ར\u200b');
  text = text.replace(/s/g, 'ས\u200b');
  text = text.replace(/t/g, 'ཏ\u200b');
  text = text.replace(/v/g, 'བ༹\u200b');
  text = text.replace(/w/g, 'ཝ\u200b');
  text = text.replace(/x/g, 'ཁ༹\u200b');
  text = text.replace(/z/g, 'ཟ\u200b');

  text = text.replace(/ཏ\u200bཤ\u200b/g, 'ཅ\u200b'); // tc
  text = text.replace(/ད\u200bཞ\u200b/g, 'ཇ\u200b'); // dj
  text = text.replace(/ཏ\u200bས\u200b/g, 'ཙ\u200b'); // ts
  text = text.replace(/ད\u200bཟ\u200b/g, 'ཛ\u200b'); // dz

  // Subjoined forms
  text = text.replace(/\u200bཀ/g, 'ྐ'); // k
  text = text.replace(/\u200bག/g, 'ྒ'); // g
  text = text.replace(/\u200bཅ/g, 'ྕ'); // tc
  text = text.replace(/\u200bཇ/g, 'ྗ'); // dj
  text = text.replace(/\u200bཏ/g, 'ྟ'); // t
  text = text.replace(/\u200bད/g, 'ྡ'); // d
  text = text.replace(/\u200bན/g, 'ྣ'); // n
  text = text.replace(/\u200bཔ/g, 'ྤ'); // p
  text = text.replace(/\u200bབ/g, 'ྦ'); // b
  text = text.replace(/\u200bམ/g, 'ྨ'); // m
  text = text.replace(/\u200bཙ/g, 'ྩ'); // ts
  text = text.replace(/\u200bཛ/g, 'ྫ'); // dz
  text = text.replace(/\u200bཝ/g, 'ྭ'); // w
  text = text.replace(/\u200bཟ/g, 'ྯ'); // z
  text = text.replace(/\u200bཡ/g, 'ྱ'); // ɩ
  text = text.replace(/\u200bར/g, 'ྲ'); // r
  text = text.replace(/\u200bལ/g, 'ླ'); // l
  text = text.replace(/\u200bས/g, 'ྶ'); // s

  // Vowels
  text = text.replace(/\u200ba/g, '');
  text = text.replace(/\u200bi/g, 'ི');
  text = text.replace(/\u200bu/g, 'ུ');
  text = text.replace(/\u200be/g, 'ེ');
  text = text.replace(/\u200bo/g, 'ོ');
  text = text.replace(/\u200bą/g, 'ཱི'); // ai
  text = text.replace(/\u200bḁ/g, 'ཱུ'); // au
  text = text.replace(/\u200bę/g, 'ིེ'); // ei
  text = text.replace(/\u200bǫ/g, 'ིོ'); // oi
  text = text.replace(/\u200by/g, 'ོེ'); // y

  // Mark cmevla / coda endings
  text = text.replace(/\u200b/g, '྄');

  // Exchange tsa-phru and vowel signs
  text = text.replace(/(\u0f39)((\u0f7a|\u0f72|\u0f7c|\u0f74)+)/g, '$2$1');

  text = text.replace(/0/g, '༠');
  text = text.replace(/1/g, '༡');
  text = text.replace(/2/g, '༢');
  text = text.replace(/3/g, '༣');
  text = text.replace(/4/g, '༤');
  text = text.replace(/5/g, '༥');
  text = text.replace(/6/g, '༦');
  text = text.replace(/7/g, '༧');
  text = text.replace(/8/g, '༨');
  text = text.replace(/9/g, '༩');

  text = text.replace(/-/g, '');

  return text.trim();
}

const LOJBAN_WORD = /^[aeiouybcdfghjklmnprstvxz'’,]+$/i;
const CMEVLA_END = /[bcdfgjklmnprstvxz],*$/i;
const VOWEL_NUCLEUS = /[iu][aeiouy]|ai|au|ei|oi|[aeiouy]/gi;

export function isCmevla(word: string): boolean {
  return LOJBAN_WORD.test(word) && CMEVLA_END.test(word);
}

export function latinToAccentedLatin(input: string): string {
  const parts = input.split(/([a-z'’,]+|\.+)/i).filter(Boolean);

  return parts.map((part, i) => {
    if (part.startsWith('.')) {
      const before = parts[i - 1] ?? '';
      const after = parts[i + 1] ?? '';
      const dots = '·'.repeat(part.length);

      if (isCmevla(before) && after && !/^\s/.test(after)) {
        // With two explicit pauses, keep one on each neighboring name.
        if (isCmevla(after) && dots.length > 1) return `${dots.slice(0, -1)} ·`;
        return dots + ' ';
      }
      if (isCmevla(after) && before && !/\s$/.test(before)) return ' ' + dots;
      return dots;
    }

    if (!LOJBAN_WORD.test(part)) return part;
    const accented = part.replace(VOWEL_NUCLEUS, (nucleus) => {
      if (nucleus === nucleus.toLowerCase()) return nucleus;
      // Falling diphthongs stress the first vowel. Rising glides lead into the second.
      const vowel = /^[iu]./i.test(nucleus) ? 1 : 0;
      return nucleus.slice(0, vowel + 1) + '\u0301' + nucleus.slice(vowel + 1);
    }).toLowerCase().normalize('NFC');

    return isCmevla(part) ? accented.replace(/\p{L}/u, (letter) => letter.toUpperCase()) : accented;
  }).join('');
}

export function convertOrthography(text: string, orthography: Orthography): string {
  switch (orthography) {
    case "standard":
      return text;
    case "accented-latin":
      return latinToAccentedLatin(text);
    case "zbalermorna":
      return text.replace(/\S+/g, (word) =>
        [...cohukrulermorna(krulermorna(word))].map(latinToZbalermorna).join("")
      );
    case "tibetan":
      return text.split("\n").map(latinToTibetan).join("\n");
  }
}
