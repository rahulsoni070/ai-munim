// Hindi letters -> Hinglish.   "रमेश को दो मैगी अट्ठाईस उधार"  ->  "ramesh ko 2 maggi 28 udhaar"
//
// Why? When someone SPEAKS Hindi, the browser writes देवनागरी. But the shop's register says "Ramesh" and "Maggi".
// Without this step "रमेश" would become a second, new customer.
//
//   1. words we know     चाय -> chai, उधार -> udhaar
//   2. numbers           अट्ठाईस -> 28, एक सौ बीस -> 120
//   3. everything else   letter by letter: रमेश -> ramesh
//
// It is simple on purpose and not perfect. The person always sees the words before using them.

const list = (text) => text.trim().split(/\s+/);
const nfc = (text) => text.normalize('NFC');

// Words where letter-by-letter gives an unusual spelling.
const WORDS = new Map(
  Object.entries({
    'पारले जी': 'parle g', 'गुड डे': 'good day', 'सर्फ एक्सेल': 'surf excel', 'फॉर्च्यून': 'fortune', 'अमूल': 'amul',
    'मैगी': 'maggi', 'मैग्गी': 'maggi', 'आटा': 'atta', 'चाय': 'chai', 'दूध': 'doodh', 'ब्रेड': 'bread', 'मिल्क': 'milk', 'ऑयल': 'oil',
    'पेप्सी': 'pepsi', 'बिस्किट': 'biscuit', 'बिस्कुट': 'biscuit', 'चीनी': 'chini', 'साल्ट': 'salt', 'अंडा': 'anda', 'अंडे': 'anda',
    'उधार': 'udhaar', 'उधारी': 'udhaar', 'खाता': 'khata', 'खाते': 'khate', 'बाकी': 'baaki', 'नकद': 'nakad', 'कैश': 'cash',
    'यूपीआई': 'upi', 'फोनपे': 'phonepe', 'पेटीएम': 'paytm', 'ऑनलाइन': 'online', 'जीएसटी': 'gst', 'टैक्स': 'tax',
    'रुपये': 'rupaye', 'रुपए': 'rupaye', 'रूपये': 'rupaye', 'रूपए': 'rupaye', 'रुपया': 'rupaye',
    'किलो': 'kilo', 'ग्राम': 'gram', 'लीटर': 'litre', 'पैकेट': 'packet', 'पीस': 'piece', 'दर्जन': 'dozen', 'बोतल': 'bottle',
    'आज': 'aaj', 'हफ्ते': 'hafte', 'हफ़्ते': 'hafte', 'महीने': 'mahine', 'ज्यादा': 'zyada', 'ज़्यादा': 'zyada', 'बिका': 'bika', 'बेचा': 'becha',
    'दिए': 'diye', 'दिये': 'diye', 'आया': 'aaya', 'आए': 'aaye', 'आये': 'aaye', 'और': 'aur', 'याद': 'yaad', 'दिलाओ': 'dilao', 'स्टॉक': 'stock', 'बिल': 'bill', 'सेल': 'sale',
    'सब': 'sab', 'सबको': 'sabko', 'हटाओ': 'hatao', 'डिलीट': 'delete', 'रिमाइंडर': 'reminder', 'पर': 'par', 'है': 'hai', 'हैं': 'hain', 'में': 'mein', 'नहीं': 'nahi',
  }).map(([hindi, latin]) => [nfc(hindi), latin]),
);

// The place in the list is the number: शून्य = 0, एक = 1 ... Hindi has its own word for every number up to 99.
const NUMBERS = new Map(
  list(`शून्य एक दो तीन चार पांच छह सात आठ नौ
    दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
    बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस
    तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
    चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास
    पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
    साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर
    सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी
    अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी
    नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`).map((word, n) => [nfc(word), n]),
);
// Other common spellings
for (const [word, n] of Object.entries({
  'पाँच': 5, 'छः': 6, 'छ': 6, 'छे': 6, 'पन्द्रह': 15, 'अट्ठारह': 18, 'बाइस': 22, 'तेइस': 23, 'सत्ताइस': 27, 'अट्ठाइस': 28, 'अठ्ठाईस': 28, 'अठाईस': 28,
  'इकत्तीस': 31, 'चवालीस': 44, 'उनासी': 79, 'पंचानवे': 95, 'आधा': 0.5, 'आधी': 0.5, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5,
})) NUMBERS.set(nfc(word), n);

const HUNDRED = nfc('सौ');
const THOUSAND = new Set(['हजार', 'हज़ार'].map(nfc));
const HALF_MORE = new Set(['साढ़े', 'साढे'].map(nfc)); // साढ़े तीन = 3.5
const RUPEES = /^(रु|रू)/;
// "लिख दो", "बता दो": here दो means "please do it", not 2.
const VERB_BEFORE_DO = new Set(list('लिख कर बता दे बना दिला भेज जोड़ हटा डाल रख').map(nfc));

export function toHinglish(text) {
  let clean = nfc(text).replace(/[०-९]/g, (digit) => digit.charCodeAt(0) - 0x0966).replace(/[।॥]/g, ' ');
  if (!/[\u0900-\u097F]/.test(clean)) return clean;

  for (const [hindi, latin] of WORDS) if (hindi.includes(' ')) clean = clean.replaceAll(hindi, latin);

  // Keep commas and spaces as they are: split into words and "everything between words".
  const parts = clean.split(/([\u0900-\u097F]+)/);
  const words = parts.filter((_, i) => i % 2 === 1);
  const between = parts.filter((_, i) => i % 2 === 0);

  let result = between[0];
  for (let i = 0; i < words.length; i++) {
    const number = readNumber(words, between, i);
    if (number) {
      result += number.value;
      i += number.used - 1;
    } else {
      result += WORDS.get(words[i]) ?? spell(words[i]);
    }
    result += between[i + 1];
  }
  return result;
}

// Reads one number that starts at word i. Returns { value, used } or null.
function readNumber(words, between, i) {
  const near = (n) => (between[n]?.trim() === '' ? words[n] : undefined); // the next word, if only a space is between
  if (words[i] === nfc('दो') && i > 0 && VERB_BEFORE_DO.has(words[i - 1])) return null;

  let value = NUMBERS.get(words[i]);
  let used = 1;
  if (HALF_MORE.has(words[i]) && NUMBERS.has(near(i + 1))) [value, used] = [NUMBERS.get(words[i + 1]) + 0.5, 2];
  if (words[i] === HUNDRED) value = 100;
  else if (THOUSAND.has(words[i])) value = 1000;
  else if (value === undefined) return null;
  else if (near(i + used) === HUNDRED) [value, used] = [value * 100, used + 1];
  else if (THOUSAND.has(near(i + used))) [value, used] = [value * 1000, used + 1];
  else return { value, used };

  // "एक सौ बीस" = 120. But in "मैगी एक सौ दो पारले" the दो starts the next item, so a small number only joins before रुपये or at the end.
  const more = NUMBERS.get(near(i + used));
  const after = (between[i + used + 1] + (words[i + used + 1] ?? '')).trim();
  if (more >= 1 && (more > 10 || after === '' || after.startsWith(',') || RUPEES.test(after))) [value, used] = [value + more, used + 1];
  return { value, used };
}

// ---- Letter by letter ----

const CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
};
const WITH_DOT = { ज: 'z', फ: 'f', ड: 'd', ढ: 'dh', क: 'q', ख: 'kh', ग: 'g' }; // ज़ = z
const VOWELS = { अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऋ: 'ri' };
const SIGNS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ृ': 'ri', 'ॅ': 'e' };

function spell(word) {
  // Each part: a sound, and whether its "a" is only the silent one that every Hindi letter carries.
  const parts = [];
  for (const letter of word) {
    const last = parts.at(-1);
    if (CONSONANTS[letter]) parts.push({ letter, sound: CONSONANTS[letter], vowel: 'a', silent: true });
    else if (letter === '़' && last) last.sound = WITH_DOT[last.letter] ?? last.sound;
    else if (SIGNS[letter] && last) Object.assign(last, { vowel: SIGNS[letter], silent: false });
    else if (letter === '्' && last) Object.assign(last, { vowel: '', silent: false });
    else if (VOWELS[letter]) parts.push({ sound: '', vowel: VOWELS[letter], silent: false });
    else if (letter === 'ं' || letter === 'ँ') parts.push({ sound: 'n', vowel: '', silent: false });
  }
  // Drop the silent "a" at the end (रमेश = ramesh) and in the middle when a vowel stands on both sides (सबसे = sabse).
  for (let i = parts.length - 1; i > 0; i--) {
    if (!parts[i].silent) continue;
    const isLast = i === parts.length - 1;
    if (isLast || (parts[i - 1].vowel && parts[i + 1].sound && parts[i + 1].vowel)) parts[i].vowel = '';
  }
  return parts.map((p) => p.sound + p.vowel).join('');
}
