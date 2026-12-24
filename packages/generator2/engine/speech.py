"""Spelling for the ear. The voice reads Devanagari by Hindi rules, so English words written the usual way
come out wrong (फॉर्मूला as "phormula", हाफ as "haaph", सेंटर with a swallowed n). clear() respells a line
just before it is spoken; captions never change. Entries were kept only where speech
recognition understood the new sound better; tempting ones for square, pressure, rocket and angle made it worse."""
import re, unicodedata
nfd = lambda s: unicodedata.normalize("NFD", s)             # one form for ज़ फ़ ड़, however they were typed

# whole words, or the start of a word when the key ends in *
WORDS = {nfd(k): nfd(v) for k, v in {
    # symbols and units
    "एम": "ऐम", "एन": "ऐन", "एल": "ऐल", "एस": "ऐस", "एक्स": "ऐक्स", "एफ": "ऐफ़",
    # physics, chemistry, maths
    "काइनेटिक": "काइनैटिक", "वेक्टर*": "वैक्टर",
    "टेम्परेचर": "टेम्प्रेचर", "टेंपरेचर": "टेम्प्रेचर", "प्रोबेबिलिटी": "प्रोबैबिलिटी",
    "वेलोसिटी": "वेलॉसिटी", "हाइट*": "हाईट", "इंटीग्रेशन": "इन्टिग्रेशन",
    "आंसर*": "आन्सर", "फ्रीक्वेंसी": "फ़्रीक्वेन्सी", "रेज़िस्टेंस": "रेज़िस्टेन्स",
    # already clearest as they are
    "कमेंट*": "कमेंट", "स्टूडेंट*": "स्टूडेंट", "कॉन्स्टेंट*": "कॉन्स्टेंट", "एंट्रॉपी": "एंट्रॉपी",
    # often typed without the dot
    "जीरो": "ज़ीरो", "ज्यादा*": "ज़्यादा", "पिज्जा": "पिज़्ज़ा", "इज": "इज़", "रेजिस्टेंस": "रेज़िस्टेन्स", "कंजर्व*": "कंज़र्व", "हर्ट्ज": "हर्ट्ज़",
}.items()}
# Hindi words that really have the "ph" sound; every other फ is an English or Urdu f
PH = re.compile("^(फिर|फल|फूल|फुला|फुली|फें|फैल|फँस|फंस|फट|फाड़|फोड़|फूट|फूँक|फेर|फिसल|फीक|फड़|सफल|असफल|विफल|गुफा)".replace("ड़", nfd("ड़")))
HINDI_NG = re.compile("ेंग[ेी]$")                           # करेंगे, होंगी

def word(w):
    for k, v in WORDS.items():
        if w == k: return v
        if k[-1] == "*" and w.startswith(k[:-1]): return v + w[len(k) - 1:]
    if PH.match(w) or HINDI_NG.search(w): return w
    w = re.sub("फ(?!़)", "फ़", w)
    w = re.sub("ें(?=[टसथ])", "ैन्", w)                      # percent, element, distance, center, momentum
    return re.sub("िं(?=[कग])", "िङ्", w)                    # link, reading

def clear(text):
    return re.sub("[\u0900-\u0963\u0970-\u097f]+", lambda m: word(m[0]), nfd(text))
