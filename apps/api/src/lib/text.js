// Small helpers for messy shop text.

// "Parle-G  Biscuit" -> "parle g biscuit". Keeps Hindi letters too.
export const normalise = (text) =>
  text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}.]+/gu, ' ').trim();

// Hinglish number words. Spelling changes from person to person, so we list the common ones.
export const NUMBER_WORDS = {
  aadha: 0.5, adha: 0.5, half: 0.5, dedh: 1.5, dhai: 2.5,
  ek: 1, one: 1, do: 2, two: 2, teen: 3, tin: 3, three: 3, char: 4, chaar: 4, four: 4,
  paanch: 5, panch: 5, five: 5, chhe: 6, che: 6, chhah: 6, six: 6, saat: 7, seven: 7,
  aath: 8, aat: 8, eight: 8, nau: 9, nine: 9, das: 10, dus: 10, ten: 10, bees: 20, pachas: 50, sau: 100,
};

export const numbersIn = (text) =>
  normalise(text)
    .split(' ')
    .map((word) => NUMBER_WORDS[word] ?? Number.parseFloat(word))
    .filter(Number.isFinite);

// Find "maggy" in ["Maggi", "Parle G"]. Returns null when nothing is close enough,
// because a wrong match is worse than no match.
export function findByName(name, list) {
  const wanted = normalise(name);
  if (!wanted) return null;

  const exact = list.find((x) => normalise(x.name) === wanted);
  if (exact) return exact;

  // "Dipak" and "Deepak", "ata" and "Atta": the same sound, written in two ways.
  const alike = list.filter((x) => soundOf(x.name) === soundOf(name));
  if (alike.length === 1) return alike[0];

  // "maggi" fits "Maggi Noodles 70g", but only if exactly ONE name fits.
  const words = wanted.split(' ');
  const containing = list.filter((x) => {
    const have = normalise(x.name).split(' ');
    return words.every((w) => have.includes(w));
  });
  if (containing.length === 1) return containing[0];
  if (containing.length > 1) return null;

  // Spelling mistakes: 1 wrong letter in a short name, 2 in a long one.
  const allowed = wanted.length <= 3 ? 0 : wanted.length <= 7 ? 1 : 2;
  const close = list
    .map((x) => ({ x, distance: editDistance(wanted, normalise(x.name)) }))
    .filter((c) => c.distance <= allowed)
    .sort((a, b) => a.distance - b.distance);
  if (!close.length || close[1]?.distance === close[0].distance) return null;
  return close[0].x;
}

// deepak -> dipak, atta -> ata, poonam -> punam
const soundOf = (name) =>
  normalise(name).replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/(.)\1+/g, '$1');

// How many letters must change to turn a into b? (Levenshtein distance)
function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
