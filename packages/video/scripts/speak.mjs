/**
 * Pronunciation layer for Hindi/Hinglish narration of JEE content (ElevenLabs multilingual v2).
 * Tested by voicing and transcribing back:
 *   "JEE Main" -> heard "जी, मैं"; written "जे ई ई मेन" -> correct
 *   "PYQ" -> unreliable; "पी वाई क्यू" -> correct
 *   "k q² by r²" -> "k q2 बाय r2"; "k q square by r square" -> correct
 *   "2T sin 22.5° = F" -> garbage; "two T sine twenty two point five degree" -> correct
 * The caption keeps the real text; only what the voice reads is rewritten.
 */

// whole words (case-sensitive acronyms), spelled the way an Indian teacher says them
const WORDS = {
  JEE: "जे ई ई", "JEE-Main": "जे ई ई मेन", PYQ: "पी वाई क्यू", PYQs: "पी वाई क्यूज़", NCERT: "एन सी ई आर टी", NTA: "एन टी ए", IIT: "आई आई टी", NIT: "एन आई टी",
  SHM: "एस एच एम", EMF: "ई एम एफ", emf: "ई एम एफ", AC: "ए सी", DC: "डी सी", LCR: "एल सी आर", COM: "सी ओ एम", KE: "के ई", PE: "पी ई", SI: "एस आई", MCQ: "एम सी क्यू",
  IUPAC: "आई यू पी ए सी", NMR: "एन एम आर", pH: "पी एच", pKa: "पी के ए", DNA: "डी एन ए", "sp3": "एस पी थ्री", "sp2": "एस पी टू", sp: "एस पी",
  "Main": "मेन", "Advanced": "एडवांस्ड",
  // seed mantras (devotional reels share this layer)
  "ॐ": "ओम्", "ओं": "ओम्", "ओ३म्": "ओम्", "श्रीं": "श्रीम्", "ह्रीं": "ह्रीम्", "क्लीं": "क्लीम्", "ऐं": "ऐम्", "क्रीं": "क्रीम्", "स्त्रीं": "स्त्रीम्",
  "हूं": "हूम्", "हुं": "हुम्", "गं": "गम्", "दुं": "दुम्", "ग्लौं": "ग्लौम्", "हौं": "हौम्", "क्ष्रौं": "क्ष्रौम्", "भ्रां": "भ्राम्", "भ्रीं": "भ्रीम्", "भ्रौं": "भ्रौम्",
  "प्रां": "प्राम्", "प्रीं": "प्रीम्", "प्रौं": "प्रौम्", "बुं": "बुम्", "रां": "राम्", "रीं": "रीम्",
};

const GREEK = { "π": " pie ", "θ": " theta ", "α": " alpha ", "β": " beta ", "γ": " gamma ", "δ": " delta ", "Δ": " delta ", "μ": " mu ", "λ": " lambda ", "ω": " omega ", "Ω": " ohm ", "σ": " sigma ", "ρ": " rho ", "φ": " phi ", "ε": " epsilon ", "τ": " tau ", "η": " eta ", "∞": " infinity " };
const SUP = { "²": " square", "³": " cube", "⁴": " to the power four", "⁻¹": " inverse", "⁻²": " to the power minus two", "⁻³": " to the power minus three" };
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function maths(t) {
  let s = t;
  // units first
  s = s.replace(/\bm\/s²|\bm\/s\^2|\bm s⁻²/g, " meter per second square").replace(/\bm\/s\b/g, " meter per second").replace(/\bkm\/h\b/g, " kilometre per hour");
  s = s.replace(/(\d)\s*°\s*C\b/g, "$1 degree celsius").replace(/°/g, " degree");
  s = s.replace(/√\s*\(?([\w.]+)\)?/g, " root $1 ");
  for (const [k, v] of Object.entries(SUP)) s = s.split(k).join(v);
  s = s.replace(/\^\s*2\b/g, " square").replace(/\^\s*3\b/g, " cube").replace(/\^\s*\(?(-?\d+)\)?/g, " to the power $1");
  for (const [k, v] of Object.entries(GREEK)) s = s.split(k).join(v);
  // operators only between maths-looking tokens, so ordinary prose is untouched
  s = s.replace(/([\w)²³])\s*\/\s*([\w(])/g, "$1 by $2");
  s = s.replace(/\s*≈\s*/g, " approximately ").replace(/\s*≠\s*/g, " not equal to ").replace(/\s*≤\s*/g, " less than or equal to ").replace(/\s*≥\s*/g, " greater than or equal to ");
  s = s.replace(/\s*×\s*/g, " into ").replace(/\s*÷\s*/g, " divided by ").replace(/\s*±\s*/g, " plus minus ");
  s = s.replace(/([\w)])\s*=\s*([\w(-])/g, "$1 equals $2");
  s = s.replace(/(\s|^)\+\s*([a-zA-Z]\b)/g, "$1plus $2").replace(/(\s|^)[-−]\s*([a-zA-Z]\b)/g, "$1minus $2");
  s = s.replace(/([\w)])\s+[-−]\s+([\w(])/g, "$1 minus $2").replace(/([\w)])\s+\+\s+([\w(])/g, "$1 plus $2");
  // 2T -> two T ; 3kq -> three k q (coefficient glued to a symbol)
  s = s.replace(/\b(\d{1,2})([A-Za-z])(?=\b|[A-Za-z])/g, (_, n, l) => `${NUM[Number(n)] ?? n} ${l}`);
  // products of symbols are read letter by letter (kq -> k q, mgh -> m g h)
  s = s.replace(/\b(kq|kqq|mg|mgh|ma|mv|mu|kx|qE|qB|qvB|nRT|PV|IR|VI|LI|CV|RC|LC|mr|mω|Iω|qV|eV)\b/g, (m) => m.split("").join(" "));
  // sin/cos/tan read as words
  s = s.replace(/\bsin\b/g, "sine").replace(/\bcos\b/g, "cos").replace(/\btan\b/g, "tan");
  // subscripts written as _ : v_0 -> v naught? keep simple: "v zero"
  s = s.replace(/([A-Za-z])_\{?(\w+)\}?/g, "$1 $2");
  return s.replace(/[{}$\\]/g, " ").replace(/\s{2,}/g, " ").trim();
}

export function speakable(t) {
  const words = t
    .split(/(\s+)/)
    .map((tok) => {
      const m = tok.match(/^(["“'(]*)(.*?)([,।.!?;:"”')]*)$/u);
      if (!m) return tok;
      return m[1] + (WORDS[m[2]] ?? m[2]) + m[3];
    })
    .join("");
  return maths(words);
}
