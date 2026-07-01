#!/usr/bin/env python3
"""
Name verification: compare OCR-extracted Arabic name against user-entered English name.
Uses transliteration + Jaro-Winkler similarity.
"""

import sys
import io
import json
import re

sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8')
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')


# ── Arabic normalisation ──

def normalize_arabic(text):
    text = re.sub(r"[ً-ٰٟ]", "", text)
    text = re.sub(r"[أإآٱ]", "ا", text)
    text = text.replace("ة", "ه")
    text = text.replace("ى", "ي")
    text = text.replace("ـ", "")
    text = re.sub(r"[^؀-ۿ\s]", "", text)
    return " ".join(text.split()).strip()


def normalize_latin(text):
    import unicodedata
    nfkd = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    stripped = re.sub(r"[^a-zA-Z\s\-]", "", stripped)
    return " ".join(stripped.lower().split())


# ── Transliteration ──

_AR_TO_LAT = {
    "ا": "a", "أ": "a", "إ": "i", "آ": "aa",
    "ب": "b", "ت": "t", "ث": "th", "ج": "j",
    "ح": "h", "خ": "kh", "د": "d", "ذ": "dh",
    "ر": "r", "ز": "z", "س": "s", "ش": "sh",
    "ص": "s", "ض": "d", "ط": "t", "ظ": "dh",
    "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
    "ك": "k", "ل": "l", "م": "m", "ن": "n",
    "ه": "h", "ة": "a", "و": "u", "ي": "i",
    "ى": "a", "ء": "", "ئ": "i", "ؤ": "u",
}

_NAME_DICT = {
    "جوليا": ["julia", "joulia", "julya"],
    "فاطمه": ["fatima", "fatma", "fatimah"],
    "عائشه": ["aisha", "aysha", "aicha"],
    "مريم": ["mariam", "maryam", "meryem"],
    "زينب": ["zainab", "zaynab", "zeinab"],
    "نور": ["nour", "noor", "nur"],
    "سارا": ["sara", "sarah"],
    "لينا": ["lina", "leena", "lyna"],
    "رنا": ["rana", "ranna"],
    "هبه": ["hiba", "heba", "hibah"],
    "ديما": ["dima", "deema"],
    "ريم": ["reem", "rim"],
    "دانيا": ["dania", "daniya", "danya"],
    "دانا": ["dana", "danna"],
    "لارا": ["lara"],
    "ميا": ["mia", "mya"],
    "ياسمين": ["yasmin", "yasmine", "yasmeen"],
    "سلمى": ["salma", "selma"],
    "جنى": ["jana", "janna"],
    "ليان": ["liyan", "layan", "lian"],
    "رزان": ["razan", "razane"],
    "محمد": ["mohammad", "muhammad", "mohammed", "mohamad", "mohamed"],
    "احمد": ["ahmad", "ahmed"],
    "علي": ["ali", "aly"],
    "حسين": ["hussein", "hussain", "hossein", "houssein"],
    "حسن": ["hassan", "hasan"],
    "عمر": ["omar", "omer"],
    "خالد": ["khaled", "khalid"],
    "يوسف": ["youssef", "yousef", "yousuf", "yusuf", "joseph"],
    "ابراهيم": ["ibrahim", "abraham"],
    "كريم": ["karim", "kareem", "kerim"],
    "سامي": ["sami", "samy"],
    "طارق": ["tarek", "tariq", "tarik"],
    "بلال": ["bilal", "belal"],
    "رامي": ["rami", "ramy"],
    "ادم": ["adam"],
    "جاد": ["jad", "jadd"],
    "ريان": ["ryan", "rayan", "rayane"],
    "وليد": ["walid", "waleed"],
    "فادي": ["fadi", "fady"],
    "ايلي": ["elie", "eli", "ely"],
    "جورج": ["george", "georges"],
    "بيار": ["pierre", "pier"],
    "انطوان": ["antoine", "antwan"],
    "مارك": ["marc", "mark"],
    "السيد": ["al-sayed", "alsayed", "al sayed", "el-sayed", "elsayed",
              "el sayed", "al-sayyid", "el-sayyid"],
    "قاسم": ["kassem", "kasem", "qasem", "qassem", "qasim", "kassim"],
    "عبدالله": ["abdallah", "abdullah", "abd allah"],
    "عبدالرحمن": ["abdelrahman", "abdulrahman", "abd al-rahman"],
    "الحاج": ["al-hajj", "alhaj", "el-hajj"],
    "الدين": ["al-din", "aldin", "el-din", "eddine", "eddin"],
    "الشيخ": ["al-sheikh", "el-cheikh", "el-sheikh"],
    "حرب": ["harb"],
    "نصر": ["nasr", "nasser"],
    "سعد": ["saad", "sadd"],
    "خليل": ["khalil", "khaleel"],
    "ملحم": ["melhem", "malham"],
    "شاهين": ["chahine", "shaheen", "shahin"],
    "جبران": ["jebran", "gibran", "jubran"],
    "درغام": ["dergham", "dargham", "durgham"],
}


def transliterate_ar_to_lat(arabic_name):
    normalised = normalize_arabic(arabic_name)
    parts = normalised.split()
    result_parts = []

    for part in parts:
        if part in _NAME_DICT:
            result_parts.append(_NAME_DICT[part][0])
            continue

        if part.startswith("ال") and len(part) > 2:
            stem = part[2:]
            if stem in _NAME_DICT:
                result_parts.append("al-" + _NAME_DICT[stem][0])
                continue
            mapped = "".join(_AR_TO_LAT.get(ch, "") for ch in stem)
            result_parts.append("al-" + mapped)
            continue

        mapped = "".join(_AR_TO_LAT.get(ch, "") for ch in part)
        result_parts.append(mapped)

    return " ".join(result_parts)


def generate_name_variants(transliterated, arabic_parts):
    normalised_parts = [normalize_arabic(p) for p in arabic_parts]
    variants = {transliterated.lower()}

    variant_parts_list = []
    for ar_part, lat_part in zip(normalised_parts, transliterated.lower().split()):
        part_variants = {lat_part}

        if ar_part in _NAME_DICT:
            part_variants.update(_NAME_DICT[ar_part])

        if ar_part.startswith("ال") and ar_part[2:] in _NAME_DICT:
            stem_variants = _NAME_DICT[ar_part[2:]]
            for sv in stem_variants:
                part_variants.update({sv, f"al-{sv}", f"al {sv}", f"el-{sv}", f"el {sv}"})

        swaps = [
            ("q", "k"), ("q", "g"), ("k", "c"), ("k", "q"),
            ("j", "g"), ("j", "dj"), ("dh", "z"), ("th", "s"),
            ("ou", "u"), ("ee", "i"), ("oo", "u"), ("ei", "ay"),
            ("ai", "ay"), ("y", "i"), ("y", "ie"), ("ph", "f"),
            ("ch", "sh"), ("ss", "s"), ("mm", "m"), ("dd", "d"),
        ]
        for old, new in swaps:
            for pv in list(part_variants):
                if old in pv:
                    part_variants.add(pv.replace(old, new, 1))
                if new in pv:
                    part_variants.add(pv.replace(new, old, 1))

        variant_parts_list.append(list(part_variants))

    from itertools import product as cartesian
    for combo in cartesian(*variant_parts_list):
        variants.add(" ".join(combo))
        if len(variants) > 500:
            break

    parts = transliterated.lower().split()
    if len(parts) >= 2:
        variants.add(" ".join(reversed(parts)))

    return list(variants)


# ── Similarity metrics ──

def jaro_winkler(s1, s2, winkler_prefix=0.1):
    if s1 == s2:
        return 1.0
    len1, len2 = len(s1), len(s2)
    if len1 == 0 or len2 == 0:
        return 0.0

    match_dist = max(len1, len2) // 2 - 1
    if match_dist < 0:
        match_dist = 0

    s1_matches = [False] * len1
    s2_matches = [False] * len2
    matches = 0
    transpositions = 0

    for i in range(len1):
        start = max(0, i - match_dist)
        end = min(i + match_dist + 1, len2)
        for j in range(start, end):
            if s2_matches[j] or s1[i] != s2[j]:
                continue
            s1_matches[i] = True
            s2_matches[j] = True
            matches += 1
            break

    if matches == 0:
        return 0.0

    k = 0
    for i in range(len1):
        if not s1_matches[i]:
            continue
        while not s2_matches[k]:
            k += 1
        if s1[i] != s2[k]:
            transpositions += 1
        k += 1

    jaro = (matches / len1 + matches / len2 +
            (matches - transpositions / 2) / matches) / 3

    prefix = 0
    for i in range(min(4, len1, len2)):
        if s1[i] == s2[i]:
            prefix += 1
        else:
            break

    return jaro + prefix * winkler_prefix * (1 - jaro)


def levenshtein(s1, s2):
    if len(s1) < len(s2):
        return levenshtein(s2, s1)
    if len(s2) == 0:
        return len(s1)
    prev = list(range(len(s2) + 1))
    for i, c1 in enumerate(s1):
        curr = [i + 1]
        for j, c2 in enumerate(s2):
            cost = 0 if c1 == c2 else 1
            curr.append(min(curr[j] + 1, prev[j + 1] + 1, prev[j] + cost))
        prev = curr
    return prev[-1]


def levenshtein_similarity(s1, s2):
    max_len = max(len(s1), len(s2))
    if max_len == 0:
        return 1.0
    return 1.0 - levenshtein(s1, s2) / max_len


def token_similarity(name1, name2):
    t1 = name1.lower().split()
    t2 = name2.lower().split()
    if not t1 or not t2:
        return 0.0

    short, long_ = (t1, t2) if len(t1) <= len(t2) else (t2, t1)
    scores = []
    used = set()

    for s_tok in short:
        best_score = 0.0
        best_idx = -1
        for idx, l_tok in enumerate(long_):
            if idx in used:
                continue
            sim = jaro_winkler(s_tok, l_tok)
            if sim > best_score:
                best_score = sim
                best_idx = idx
        if best_idx >= 0:
            used.add(best_idx)
        scores.append(best_score)

    unmatched = len(long_) - len(short)
    penalty = unmatched * 0.1
    avg = sum(scores) / len(scores) if scores else 0.0
    return max(0.0, avg - penalty)


def verify_name(ocr_arabic, entered_english):
    norm_ocr_ar = normalize_arabic(ocr_arabic)
    transliterated = transliterate_ar_to_lat(norm_ocr_ar)
    norm_entered = normalize_latin(entered_english)

    arabic_parts = norm_ocr_ar.split()
    variants = generate_name_variants(transliterated, arabic_parts)

    best_jw = 0.0
    best_lev = 0.0
    best_tok = 0.0

    for variant in variants:
        jw = jaro_winkler(variant, norm_entered)
        lev = levenshtein_similarity(variant, norm_entered)
        tok = token_similarity(variant, norm_entered)
        score = 0.50 * jw + 0.25 * lev + 0.25 * tok

        if score > (0.50 * best_jw + 0.25 * best_lev + 0.25 * best_tok):
            best_jw, best_lev, best_tok = jw, lev, tok

    confidence = 0.50 * best_jw + 0.25 * best_lev + 0.25 * best_tok

    if confidence >= 0.75:
        return {"match": True, "confidence": round(confidence, 4)}
    else:
        return {"match": False, "confidence": round(confidence, 4)}


def main():
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"error": "No input provided"}))
        sys.exit(1)

    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        print(json.dumps({"error": "Invalid JSON input"}))
        sys.exit(1)

    ocr_arabic = data.get("nameAr", "")
    entered_english = data.get("nameEn", "")

    if not ocr_arabic or not entered_english:
        print(json.dumps({"error": "Both nameAr and nameEn are required"}))
        sys.exit(1)

    result = verify_name(ocr_arabic, entered_english)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
