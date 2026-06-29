"""
Student University ID Card OCR  –  Windows / Linux / macOS
Uses pytesseract (Tesseract + Arabic language pack).

One-time setup
──────────────
  Windows:
    1. Install Tesseract:
         https://github.com/UB-Mannheim/tesseract/wiki
       During install tick "Additional language data → Arabic".
    2. pip install pytesseract Pillow pandas

  Linux (Debian/Ubuntu):
    sudo apt install tesseract-ocr tesseract-ocr-ara
    pip install pytesseract Pillow pandas

  macOS:
    brew install tesseract tesseract-lang
    pip install pytesseract Pillow pandas

Required companion file
───────────────────────
  lebanese_families.txt   –  Lebanese family-names database
                             (place in same directory as this script)

Usage
─────
  Single image:   python student_id_ocr.py
  Batch folder:   python student_id_ocr.py --folder /path/to/images
"""

import argparse
import os
import re
import shutil
import subprocess
import sys

import pandas as pd
import pytesseract
from PIL import Image, ImageEnhance, ImageFilter


# ────────────────────────────────────────────
# TESSERACT SETUP
# ────────────────────────────────────────────

def _find_tesseract_windows() -> str | None:
    """Return the Tesseract exe path on Windows, or None."""
    candidates = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        os.path.join(
            os.environ.get("LOCALAPPDATA", ""),
            r"Programs\Tesseract-OCR\tesseract.exe",
        ),
        os.path.join(
            os.environ.get("APPDATA", ""),
            r"Tesseract-OCR\tesseract.exe",
        ),
    ]
    for p in candidates:
        if os.path.isfile(p):
            return p
    return None


def _get_tessdata_dir() -> str:
    """
    Cross-platform: return the tessdata directory used by
    the current Tesseract installation.
    """
    tess_cmd = pytesseract.pytesseract.tesseract_cmd

    # If tess_cmd is a full path, try the sibling tessdata/ first
    if os.path.isabs(tess_cmd):
        candidate = os.path.join(os.path.dirname(tess_cmd), "tessdata")
        if os.path.isdir(candidate):
            return candidate

    # Ask Tesseract itself (works on all platforms)
    try:
        result = subprocess.run(
            [tess_cmd, "--print-parameters"],
            capture_output=True, text=True, timeout=10,
        )
        for line in result.stdout.splitlines():
            if "tessdata" in line.lower():
                parts = line.split()
                for part in parts:
                    if os.path.isdir(part):
                        return part
    except Exception:
        pass

    # Common Linux / macOS fallbacks
    fallbacks = [
        "/usr/share/tesseract-ocr/5/tessdata",
        "/usr/share/tesseract-ocr/4.00/tessdata",
        "/usr/share/tessdata",
        "/usr/local/share/tessdata",          # Homebrew
        "/opt/homebrew/share/tessdata",       # Homebrew Apple Silicon
    ]
    for fb in fallbacks:
        if os.path.isdir(fb):
            return fb

    raise FileNotFoundError(
        "Could not locate the Tesseract tessdata directory.\n"
        "Set the TESSDATA_PREFIX environment variable to its path."
    )


def setup_tesseract() -> None:
    """Locate Tesseract, verify it works, ensure Arabic pack is present."""

    # --- locate executable on Windows ---
    if sys.platform == "win32":
        path = _find_tesseract_windows()
        if path:
            pytesseract.pytesseract.tesseract_cmd = path
            print(f"[OK] Tesseract found at: {path}")
        else:
            sys.exit(
                "\n[ERROR] Tesseract executable not found.\n"
                "Install from: https://github.com/UB-Mannheim/tesseract/wiki\n"
                "During installation tick 'Arabic' under Additional language data.\n"
            )
    else:
        # Linux / macOS: make sure `tesseract` is on PATH
        if not shutil.which("tesseract"):
            sys.exit(
                "\n[ERROR] Tesseract not found on PATH.\n"
                "  Debian/Ubuntu:  sudo apt install tesseract-ocr tesseract-ocr-ara\n"
                "  macOS:          brew install tesseract tesseract-lang\n"
            )
        print("[OK] Tesseract found on PATH")

    # --- verify installation ---
    try:
        langs = pytesseract.get_languages()
        print(f"[OK] Installed Tesseract languages: {langs}")
    except pytesseract.TesseractNotFoundError:
        sys.exit("\n[ERROR] Tesseract executable not found.\n")

    # --- ensure Arabic pack ---
    if "ara" in langs:
        return

    print("\n[INFO] Arabic language pack not found. Attempting automatic download...")
    try:
        import urllib.request

        tessdata_dir = _get_tessdata_dir()
        ara_url = (
            "https://github.com/tesseract-ocr/tessdata/raw/main/ara.traineddata"
        )
        ara_dest = os.path.join(tessdata_dir, "ara.traineddata")

        print(f"[INFO] Downloading ara.traineddata to:\n       {ara_dest}")
        urllib.request.urlretrieve(ara_url, ara_dest)
        print("[OK] Arabic language pack downloaded successfully!\n")
    except Exception as e:
        sys.exit(
            f"\n[ERROR] Could not download Arabic pack automatically: {e}\n\n"
            "Manual fix:\n"
            "  1. Download: https://github.com/tesseract-ocr/tessdata/raw/main/ara.traineddata\n"
            "  2. Copy ara.traineddata into your Tesseract tessdata folder.\n"
            "  3. Re-run this script.\n"
        )


# ────────────────────────────────────────────
# IMAGE PRE-PROCESSING
# ────────────────────────────────────────────

def preprocess(img: Image.Image, contrast: float = 1.5,
               scale: int = 1, binarize: bool = False) -> Image.Image:
    """
    Prepare an ID-card image for OCR.

    Pipeline: upscale → grayscale → sharpen → contrast → (optional) binarize.

    Parameters
    ----------
    contrast : float   – contrast enhancement factor (1.0 = no change)
    scale    : int     – upscale factor (2 or 3 helps with small / low-DPI text)
    binarize : bool    – convert to pure black & white after contrast boost
    """
    # Upscale (nearest-neighbour keeps edges sharp)
    if scale > 1:
        img = img.resize(
            (img.width * scale, img.height * scale),
            Image.NEAREST,
        )

    img = img.convert("L")                              # grayscale
    img = img.filter(ImageFilter.SHARPEN)                # sharpen edges
    img = ImageEnhance.Contrast(img).enhance(contrast)   # boost contrast

    if binarize:
        img = img.point(lambda px: 255 if px > 140 else 0, "1")

    return img


# ────────────────────────────────────────────
# HELPERS
# ────────────────────────────────────────────

def _find_line(ocr_lines: list[str], keyword: str) -> str:
    """Return the first OCR line containing *keyword*, or ''."""
    for line in ocr_lines:
        if keyword in line:
            return line
    return ""


def _after_colon(text: str) -> str:
    if ":" in text:
        return text.split(":", 1)[1].strip()
    return text.strip()


def _clean_arabic(text: str) -> str:
    """Strip Latin characters, digits, and Unicode direction marks."""
    text = re.sub(r"[A-Za-z0-9\u200e\u200f\u202a-\u202e]", "", text)
    return " ".join(text.split())


# ────────────────────────────────────────────
# LEBANESE FAMILY NAMES DATABASE
# ────────────────────────────────────────────

# Global family-name database – loaded once at startup
_FAMILY_DB: dict = {"arabic": [], "latin": [], "arabic_normalized": {}}


def load_family_names(filepath: str | None = None) -> dict:
    """
    Load the Lebanese family-names database from the companion file.

    The file format is one entry per line:
        NAME|SCRIPT      (ar = Arabic, la = Latin)
    Lines starting with '#' are comments.

    Returns a dict with keys:
        arabic             – list of original Arabic-script names
        latin              – list of original Latin-script names
        arabic_normalized  – dict mapping normalised Arabic → original
        latin_lower        – dict mapping lowercased Latin → original
    """
    if filepath is None:
        # Look next to this script
        script_dir = os.path.dirname(os.path.abspath(__file__))
        filepath = os.path.join(script_dir, "lebanese_families.txt")

    if not os.path.isfile(filepath):
        print(f"[WARN] Family-names file not found: {filepath}")
        print("       Family-name matching will be disabled.")
        return {"arabic": [], "latin": [],
                "arabic_normalized": {}, "latin_lower": {}}

    arabic, latin = [], []

    with open(filepath, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if "|" in line:
                name, script = line.rsplit("|", 1)
                name = name.strip()
                if script.strip() == "ar":
                    arabic.append(name)
                else:
                    latin.append(name)
            else:
                # Auto-detect script
                if any("\u0600" <= ch <= "\u06FF" for ch in line):
                    arabic.append(line)
                else:
                    latin.append(line)

    # Build normalised lookup for fast matching
    arabic_normalized = {}
    for name in arabic:
        norm = normalize_arabic(name)
        if norm:
            arabic_normalized[norm] = name

    latin_lower = {}
    for name in latin:
        latin_lower[name.lower()] = name

    db = {
        "arabic": arabic,
        "latin": latin,
        "arabic_normalized": arabic_normalized,
        "latin_lower": latin_lower,
    }

    print(f"[OK] Loaded {len(arabic)} Arabic + {len(latin)} Latin family names")
    return db


def match_family_name(ocr_name: str, family_db: dict,
                      threshold: float = 0.70) -> dict:
    """
    Extract the family name from an OCR'd Arabic name and match it
    against the Lebanese family-names database.

    Strategy:
      1. Take the LAST word of the OCR name as the candidate family name
      2. Try exact match (normalised Arabic)
      3. Try fuzzy match (Jaro-Winkler) against all Arabic names
      4. Transliterate and try against Latin names
      5. Return best match with confidence

    Returns:
        {"family_name": str, "matched_to": str, "confidence": float,
         "script": str, "method": str}
    """
    empty = {"family_name": "", "matched_to": "", "confidence": 0.0,
             "script": "", "method": "none"}

    if not ocr_name or not ocr_name.strip():
        return empty

    # Split name into parts — family name is typically the last token
    parts = ocr_name.strip().split()
    if not parts:
        return empty

    candidate = parts[-1]
    norm_candidate = normalize_arabic(candidate)

    if not norm_candidate:
        return empty

    ar_db = family_db.get("arabic_normalized", {})
    lat_db = family_db.get("latin_lower", {})

    # ── 1. Exact Arabic match (normalised) ──
    if norm_candidate in ar_db:
        return {
            "family_name": candidate,
            "matched_to": ar_db[norm_candidate],
            "confidence": 1.0,
            "script": "Arabic",
            "method": "exact",
        }

    # Also try with/without ال prefix
    if norm_candidate.startswith("ال") and norm_candidate[2:] in ar_db:
        return {
            "family_name": candidate,
            "matched_to": ar_db[norm_candidate[2:]],
            "confidence": 0.98,
            "script": "Arabic",
            "method": "exact (stripped ال)",
        }
    if not norm_candidate.startswith("ال") and ("ال" + norm_candidate) in ar_db:
        return {
            "family_name": candidate,
            "matched_to": ar_db["ال" + norm_candidate],
            "confidence": 0.98,
            "script": "Arabic",
            "method": "exact (added ال)",
        }

    # ── 2. Fuzzy Arabic match ──
    best_score = 0.0
    best_match = ""

    for db_norm, db_orig in ar_db.items():
        score = jaro_winkler(norm_candidate, db_norm)
        if score > best_score:
            best_score = score
            best_match = db_orig

    if best_score >= threshold:
        return {
            "family_name": candidate,
            "matched_to": best_match,
            "confidence": round(best_score, 4),
            "script": "Arabic",
            "method": "fuzzy",
        }

    # ── 3. Transliterate and try Latin match ──
    transliterated = transliterate_ar_to_lat(norm_candidate).lower()

    # Exact Latin match
    if transliterated in lat_db:
        return {
            "family_name": candidate,
            "matched_to": lat_db[transliterated],
            "confidence": 0.95,
            "script": "Latin (transliterated)",
            "method": "transliterated exact",
        }

    # Fuzzy Latin match
    best_score_lat = 0.0
    best_match_lat = ""

    for db_low, db_orig in lat_db.items():
        score = jaro_winkler(transliterated, db_low)
        if score > best_score_lat:
            best_score_lat = score
            best_match_lat = db_orig

    if best_score_lat >= threshold:
        return {
            "family_name": candidate,
            "matched_to": best_match_lat,
            "confidence": round(best_score_lat, 4),
            "script": "Latin (transliterated)",
            "method": "transliterated fuzzy",
        }

    # ── 4. No confident match ──
    # Return the raw candidate with the best score we found
    best_overall = max(best_score, best_score_lat)
    best_overall_match = best_match if best_score >= best_score_lat else best_match_lat

    return {
        "family_name": candidate,
        "matched_to": best_overall_match if best_overall > 0.5 else "",
        "confidence": round(best_overall, 4),
        "script": "unconfirmed",
        "method": "below threshold",
    }


# ────────────────────────────────────────────
# FIELD EXTRACTION
# ────────────────────────────────────────────

def extract_fields(raw_text: str) -> dict:
    """
    Parse structured fields from Arabic university ID card OCR text.
    Returns a dict with the extracted values (empty string if not found).
    """
    ocr_lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]

    # --- Name (الاسم) ---
    name = ""
    line = _find_line(ocr_lines, "الاسم")
    if line:
        name = _clean_arabic(_after_colon(line))

    # --- File number (رقم الملف) ---
    file_number = ""
    for kw in ("رقم الملف", "رقم"):
        line = _find_line(ocr_lines, kw)
        if line:
            nums = re.findall(r"\b\d{3,10}\b", line)
            if nums:
                file_number = nums[0]
                break
    # (no greedy whole-text fallback — too error-prone)

    # --- Date of birth (تاريخ الولادة) ---
    dob = ""
    for kw in ("تاريخ الولادة", "الولادة"):
        line = _find_line(ocr_lines, kw)
        if line:
            m = re.search(r"\d{1,2}/\d{1,2}/\d{4}", line)
            if m:
                dob = m.group()
                break

    # --- Place of birth (محل الولادة) ---
    # Cards may use separate lines  (محل الولادة / تاريخ الولادة)
    # or a single combined line     (محل وتاريخ الولادة: place dd/mm/yyyy)
    place_of_birth = ""
    for kw in ("محل وتاريخ", "محل الولادة"):
        line = _find_line(ocr_lines, kw)
        if line:
            break
    else:
        # Last resort: any الولادة line that isn't purely a date line
        for ln in ocr_lines:
            if "الولادة" in ln and "تاريخ" not in ln:
                line = ln
                break
    if line:
        raw = _after_colon(line)
        raw = re.sub(r"\d{1,2}/\d{1,2}/\d{4}", "", raw).strip()
        place_of_birth = _clean_arabic(raw)

    # --- Department (القسم / الكلية / الفرع / الاختصاص) ---
    department = ""
    for kw in ("القسم", "الكلية", "الفرع", "الاختصاص"):
        line = _find_line(ocr_lines, kw)
        if line:
            department = _clean_arabic(_after_colon(line))
            break

    # Fallback: Tesseract often garbles the القسم label but still reads
    # the value.  Look for علم (common department prefix like علم البيانات)
    # on any line that doesn't belong to another field.
    if not department:
        other_kws = ("الاسم", "الملف", "الولادة", "السنة",
                     "الجنسية", "العام", "المكننة", "رمز")
        for ln in ocr_lines:
            if "علم" in ln and not any(k in ln for k in other_kws):
                department = _clean_arabic(ln.replace(":", " "))
                break

    # Resolve partial reads against known departments.
    # Tesseract may only read the first word (e.g. "علم" instead of
    # "علم البيانات").  Match partial text to the full name.
    if department:
        known_departments = [
            "علم البيانات",
            "الإعلان والاتصال التسويقي",
            "صحافة وعلوم الإعلام",
            "علاقات عامة واتصال المؤسسات",
            "إدارة المعلومات",
        ]
        for full_name in known_departments:
            if department in full_name and department != full_name:
                department = full_name
                break

    # --- Academic level (السنة المنهجية) ---
    academic_year = ""
    for kw in ("السنة المنهجية", "السنة"):
        line = _find_line(ocr_lines, kw)
        if line:
            academic_year = _clean_arabic(_after_colon(line))
            break

    # --- University year (العام الجامعي: 2025 / 2026) ---
    # This line often shares space with the library code, e.g.
    #   العام الجامعي: 2026 / 2025 رمز المكننة : 202303824
    university_year = ""
    line = _find_line(ocr_lines, "العام الجامعي")
    if not line:
        line = _find_line(ocr_lines, "العام")
    if line:
        m = re.search(r"(\d{4})\s*/\s*(\d{4})", line)
        if m:
            # Normalise to earlier/later order (e.g. 2025/2026)
            y1, y2 = int(m.group(1)), int(m.group(2))
            university_year = f"{min(y1, y2)}/{max(y1, y2)}"

    # --- Nationality (الجنسية) ---
    # Tesseract frequently garbles الجنسية  →  الجد ية / الجن ية / etc.
    # Try exact match first, then fuzzy fallbacks.
    nationality = ""
    for kw in ("الجنسية", "الجد", "الجن"):
        line = _find_line(ocr_lines, kw)
        if line:
            nationality = _clean_arabic(_after_colon(line))
            break

    # --- Library / mechanisation code (المكننة) ---
    library_code = ""
    for kw in ("المكننة", "رمز"):
        line = _find_line(ocr_lines, kw)
        if line:
            nums = re.findall(r"\b\d{6,12}\b", line)
            if nums:
                library_code = nums[0]
                break

    return {
        "Name":           name,
        "File_Number":    file_number,
        "Department":     department,
    }


# ────────────────────────────────────────────
# PROCESS ONE IMAGE
# ────────────────────────────────────────────

def process_image(image_path: str, *, psm: int = 4, contrast: float = 1.5,
                  verbose: bool = True) -> dict:
    """
    Run OCR on a single ID-card image and return extracted fields.

    Uses a multi-pass strategy that varies both the Tesseract page-
    segmentation mode AND the image preprocessing (normal → upscaled →
    upscaled + binarized).  For each preprocessing variant the primary
    PSM mode is tried first, then fallbacks.  The first non-empty value
    for every field wins.
    """
    if not os.path.isfile(image_path):
        print(f"[ERROR] File not found: {image_path}")
        return {}

    raw_img = Image.open(image_path)

    # Preprocessing variants to try, in order:
    #   (label,  contrast, scale, binarize)
    preprocess_configs = [
        ("standard",            contrast, 1, False),
        ("2× upscale",         contrast, 2, False),
        ("2× upscale + binarize", contrast, 2, True),
        ("3× high-contrast",   2.0,      3, True),
    ]

    # PSM modes: primary first, then fallbacks
    psm_modes = [psm] + [m for m in (3, 4, 6, 11) if m != psm]

    merged_fields: dict = {}
    is_first = True

    for label, ctr, scale, binar in preprocess_configs:
        img = preprocess(raw_img, contrast=ctr, scale=scale, binarize=binar)

        for mode in psm_modes:
            raw_text = pytesseract.image_to_string(
                img,
                lang="ara+eng",
                config=f"--psm {mode}",
            )

            # Print OCR lines only for the very first pass
            if verbose and is_first:
                print(f"\n──── OCR output for: {os.path.basename(image_path)} "
                      f"(psm {mode}, {label}) ────")
                for i, line in enumerate(raw_text.splitlines()):
                    if line.strip():
                        print(f"  {i:>3} | {line}")
                is_first = False

            fields = extract_fields(raw_text)

            # Seed every key on the first pass so CSV columns always exist
            if not merged_fields:
                merged_fields = {k: "" for k in fields}

            # Merge: keep the first non-empty value for each key
            for key, val in fields.items():
                if val and not merged_fields.get(key):
                    merged_fields[key] = val

            # Stop early if every field is filled
            if all(merged_fields.get(k) for k in fields):
                if verbose:
                    print(f"  [OK] All fields filled (psm {mode}, {label})")
                break
        else:
            continue       # inner loop exhausted → try next preprocess config
        break              # inner loop broke early (all filled) → done

    # ── Word-level pass: bypass block segmentation entirely ──
    # Tesseract's image_to_string skips lines it classifies as "image"
    # blocks.  image_to_data with PSM 11 (sparse text) detects words
    # individually regardless of blocks, then we reassemble them into
    # lines by y-coordinate and re-extract fields.
    empty = [k for k, v in merged_fields.items() if not v]
    if empty:
        if verbose:
            print("  [INFO] Trying word-level sparse detection...")

        # Try on the original image and a photo-cropped version
        variants = [
            ("full image",  raw_img),
            ("photo-cropped", raw_img.crop((
                int(raw_img.width * 0.30), 0,
                raw_img.width, raw_img.height,
            ))),
        ]

        for vlabel, src_img in variants:
            img = preprocess(src_img, contrast=contrast, scale=2, binarize=False)

            data = pytesseract.image_to_data(
                img, lang="ara+eng", config="--psm 11",
                output_type=pytesseract.Output.DICT,
            )

            # Group words into lines by y-position (within tolerance)
            words = []
            for i in range(len(data["text"])):
                txt = data["text"][i].strip()
                conf = int(data["conf"][i])
                if txt and conf > 0:
                    words.append({
                        "text": txt,
                        "top": data["top"][i],
                        "left": data["left"][i],
                        "conf": conf,
                    })

            if not words:
                continue

            # Sort by vertical position, then group into lines
            words.sort(key=lambda w: (w["top"], w["left"]))
            lines = []
            current_line = [words[0]]

            for w in words[1:]:
                # Same line if within 20px vertically
                if abs(w["top"] - current_line[0]["top"]) < 20:
                    current_line.append(w)
                else:
                    lines.append(current_line)
                    current_line = [w]
            lines.append(current_line)

            # Reconstruct text (sort each line right-to-left by x for Arabic)
            reconstructed = []
            for line_words in lines:
                line_words.sort(key=lambda w: w["left"])
                line_text = " ".join(w["text"] for w in line_words)
                reconstructed.append(line_text)

            combined = "\n".join(reconstructed)

            if verbose:
                print(f"  Word-level lines ({vlabel}):")
                for i, t in enumerate(reconstructed):
                    print(f"    {i:>3} | {t}")

            fields = extract_fields(combined)
            for key, val in fields.items():
                if val and not merged_fields.get(key):
                    merged_fields[key] = val

            if all(merged_fields.get(k) for k in merged_fields):
                if verbose:
                    print(f"  [OK] All fields filled via word-level ({vlabel})")
                break

    # ── Family-name matching ──
    ocr_name = merged_fields.get("Name", "")
    if ocr_name and _FAMILY_DB.get("arabic"):
        fm = match_family_name(ocr_name, _FAMILY_DB)
        merged_fields["Family_Name"] = fm["family_name"]
        merged_fields["Family_Match"] = fm["matched_to"]
        merged_fields["Family_Confidence"] = fm["confidence"]

        if verbose and fm["family_name"]:
            conf_pct = fm["confidence"] * 100
            print(f"\n  ── Family name lookup ──")
            print(f"    Candidate    : {fm['family_name']}")
            if fm["matched_to"]:
                print(f"    Matched to   : {fm['matched_to']}")
            print(f"    Confidence   : {conf_pct:.0f}%")
            print(f"    Method       : {fm['method']}")
    else:
        merged_fields["Family_Name"] = ""
        merged_fields["Family_Match"] = ""
        merged_fields["Family_Confidence"] = 0.0

    if verbose:
        empty = [k for k, v in merged_fields.items() if not v]
        if empty:
            print(f"  [INFO] Still empty after all passes: {empty}")
        print("\n  Extracted fields:")
        for k, v in merged_fields.items():
            print(f"    {k:<20}: {v}")

    return merged_fields


# ────────────────────────────────────────────
# CSV OUTPUT
# ────────────────────────────────────────────

def save_csv(records: list[dict], csv_path: str = "student_data.csv") -> None:
    """Append records to CSV (create with header if new)."""
    df = pd.DataFrame(records)
    write_header = not os.path.isfile(csv_path)
    df.to_csv(csv_path, mode="a", index=False, encoding="utf-8-sig",
              header=write_header)
    mode = "Created" if write_header else "Appended to"
    print(f"\n[OK] {mode}: {csv_path}  ({len(records)} record(s))")


# ════════════════════════════════════════════
# NAME VERIFICATION PIPELINE
# ════════════════════════════════════════════

# ── Script detection ──

def is_arabic(text: str) -> bool:
    """True if the majority of alphabetic chars are Arabic."""
    arabic = sum(1 for ch in text if "\u0600" <= ch <= "\u06FF")
    latin = sum(1 for ch in text if ch.isascii() and ch.isalpha())
    return arabic > latin


# ── Arabic normalisation ──

def normalize_arabic(text: str) -> str:
    """
    Normalise an Arabic name for comparison:
    - Strip diacritics (tashkeel)
    - Unify alef variants  (أ إ آ ا → ا)
    - Unify ta marbuta      (ة → ه)
    - Unify alef maqsura    (ى → ي)
    - Remove tatweel         (ـ)
    - Collapse whitespace
    """
    # Remove diacritics (U+064B–U+065F, U+0670)
    text = re.sub(r"[\u064B-\u065F\u0670]", "", text)
    # Alef variants → bare alef
    text = re.sub(r"[أإآٱ]", "ا", text)
    # Ta marbuta → ha
    text = text.replace("ة", "ه")
    # Alef maqsura → ya
    text = text.replace("ى", "ي")
    # Remove tatweel
    text = text.replace("ـ", "")
    # Strip non-Arabic, non-space
    text = re.sub(r"[^\u0600-\u06FF\s]", "", text)
    return " ".join(text.split()).strip()


def normalize_latin(text: str) -> str:
    """Normalise a Latin name: lowercase, strip accents, collapse spaces."""
    import unicodedata
    # Decompose → strip combining marks → recompose
    nfkd = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    stripped = re.sub(r"[^a-zA-Z\s\-]", "", stripped)
    return " ".join(stripped.lower().split())


# ── Arabic → Latin transliteration ──

_AR_TO_LAT = {
    "ا": "a",  "أ": "a",  "إ": "i",  "آ": "aa",
    "ب": "b",  "ت": "t",  "ث": "th", "ج": "j",
    "ح": "h",  "خ": "kh", "د": "d",  "ذ": "dh",
    "ر": "r",  "ز": "z",  "س": "s",  "ش": "sh",
    "ص": "s",  "ض": "d",  "ط": "t",  "ظ": "dh",
    "ع": "a",  "غ": "gh", "ف": "f",  "ق": "q",
    "ك": "k",  "ل": "l",  "م": "m",  "ن": "n",
    "ه": "h",  "ة": "a",  "و": "u",  "ي": "i",
    "ى": "a",  "ء": "",   "ئ": "i",  "ؤ": "u",
}

# Common Arabic names → known Latin spellings (normalised Arabic → Latin variants)
# Each entry maps a normalised Arabic name part to its most common transliterations.
_NAME_DICT: dict[str, list[str]] = {
    # ── Common female names ──
    "جوليا": ["julia", "joulia", "julya"],
    "فاطمه": ["fatima", "fatma", "fatimah"],
    "عائشه": ["aisha", "aysha", "aicha"],
    "مريم":  ["mariam", "maryam", "meryem"],
    "زينب":  ["zainab", "zaynab", "zeinab"],
    "نور":   ["nour", "noor", "nur"],
    "سارا":  ["sara", "sarah"],
    "لينا":  ["lina", "leena", "lyna"],
    "رنا":   ["rana", "ranna"],
    "هبه":   ["hiba", "heba", "hibah"],
    "ديما":  ["dima", "deema"],
    "ريم":   ["reem", "rim"],
    "دانيا": ["dania", "daniya", "danya"],
    "لارا":  ["lara"],
    "ميا":   ["mia", "mya"],
    "ياسمين":["yasmin", "yasmine", "yasmeen"],
    "سلمى":  ["salma", "selma"],
    "جنى":   ["jana", "janna"],
    "ليان":  ["liyan", "layan", "lian"],
    "رزان":  ["razan", "razane"],
    # ── Common male names ──
    "محمد":  ["mohammad", "muhammad", "mohammed", "mohamad", "mohamed"],
    "احمد":  ["ahmad", "ahmed"],
    "علي":   ["ali", "aly"],
    "حسين":  ["hussein", "hussain", "hossein", "houssein"],
    "حسن":   ["hassan", "hasan"],
    "عمر":   ["omar", "omer"],
    "خالد":  ["khaled", "khalid"],
    "يوسف":  ["youssef", "yousef", "yousuf", "yusuf", "joseph"],
    "ابراهيم":["ibrahim", "abraham"],
    "كريم":  ["karim", "kareem", "kerim"],
    "سامي":  ["sami", "samy"],
    "طارق":  ["tarek", "tariq", "tarik"],
    "بلال":  ["bilal", "belal"],
    "رامي":  ["rami", "ramy"],
    "ادم":   ["adam"],
    "جاد":   ["jad", "jadd"],
    "ريان":  ["ryan", "rayan", "rayane"],
    "وليد":  ["walid", "waleed"],
    "فادي":  ["fadi", "fady"],
    "ايلي":  ["elie", "eli", "ely"],
    "جورج":  ["george", "georges"],
    "بيار":  ["pierre", "pier"],
    "انطوان":["antoine", "antwan"],
    "مارك":  ["marc", "mark"],
    # ── Family-name / middle-name parts ──
    "السيد": ["al-sayed", "alsayed", "al sayed", "el-sayed", "elsayed",
              "el sayed", "al-sayyid", "el-sayyid"],
    "قاسم":  ["kassem", "kasem", "qasem", "qassem", "qasim", "kassim"],
    "عبدالله":["abdallah", "abdullah", "abd allah"],
    "عبدالرحمن":["abdelrahman", "abdulrahman", "abd al-rahman"],
    "الحاج": ["al-hajj", "alhaj", "el-hajj"],
    "الدين": ["al-din", "aldin", "el-din", "eddine", "eddin"],
    "الشيخ": ["al-sheikh", "el-cheikh", "el-sheikh"],
    "حرب":   ["harb"],
    "نصر":   ["nasr", "nasser"],
    "سعد":   ["saad", "sadd"],
    "خليل":  ["khalil", "khaleel"],
    "ملحم":  ["melhem", "malham"],
    "شاهين": ["chahine", "shaheen", "shahin"],
    "جبران": ["jebran", "gibran", "jubran"],
}


def transliterate_ar_to_lat(arabic_name: str) -> str:
    """
    Arabic → Latin transliteration for names.
    Uses a known-name dictionary first, then falls back to
    character-level mapping for unknown parts.
    """
    normalised = normalize_arabic(arabic_name)
    parts = normalised.split()
    result_parts = []

    for part in parts:
        # Dictionary lookup (returns first / most common variant)
        if part in _NAME_DICT:
            result_parts.append(_NAME_DICT[part][0])
            continue

        # Handle ال prefix: strip it, transliterate stem, re-add "al-"
        if part.startswith("ال") and len(part) > 2:
            stem = part[2:]
            if stem in _NAME_DICT:
                result_parts.append("al-" + _NAME_DICT[stem][0])
                continue
            # Character-level fallback on stem
            mapped = "".join(_AR_TO_LAT.get(ch, "") for ch in stem)
            result_parts.append("al-" + mapped)
            continue

        # Pure character-level fallback
        mapped = "".join(_AR_TO_LAT.get(ch, "") for ch in part)
        result_parts.append(mapped)

    return " ".join(result_parts)


def generate_name_variants(transliterated: str, arabic_parts: list[str]) -> list[str]:
    """
    Generate spelling variants using the name dictionary + common swaps.
    """
    normalised_parts = [normalize_arabic(p) for p in arabic_parts]
    variants = {transliterated.lower()}

    # Collect per-part variant sets
    variant_parts_list = []
    for ar_part, lat_part in zip(normalised_parts, transliterated.lower().split()):
        part_variants = {lat_part}

        # Add all dictionary variants for this Arabic part
        if ar_part in _NAME_DICT:
            part_variants.update(_NAME_DICT[ar_part])

        # Also check with ال prefix
        if ar_part.startswith("ال") and ar_part[2:] in _NAME_DICT:
            stem_variants = _NAME_DICT[ar_part[2:]]
            for sv in stem_variants:
                part_variants.update({
                    sv, f"al-{sv}", f"al {sv}", f"el-{sv}", f"el {sv}",
                })

        # Common letter swaps on the Latin form
        swaps = [
            ("q", "k"),  ("q", "g"),  ("k", "c"),  ("k", "q"),
            ("j", "g"),  ("j", "dj"), ("dh", "z"), ("th", "s"),
            ("ou", "u"), ("ee", "i"), ("oo", "u"), ("ei", "ay"),
            ("ai", "ay"),("y", "i"),  ("y", "ie"), ("ph", "f"),
            ("ch", "sh"),("ss", "s"), ("mm", "m"), ("dd", "d"),
        ]
        for old, new in swaps:
            for pv in list(part_variants):
                if old in pv:
                    part_variants.add(pv.replace(old, new, 1))
                if new in pv:
                    part_variants.add(pv.replace(new, old, 1))

        variant_parts_list.append(list(part_variants))

    # Build full-name combinations (capped to avoid explosion)
    from itertools import product as cartesian
    for combo in cartesian(*variant_parts_list):
        variants.add(" ".join(combo))
        if len(variants) > 500:
            break

    # Reversed order
    parts = transliterated.lower().split()
    if len(parts) >= 2:
        variants.add(" ".join(reversed(parts)))

    return list(variants)


# ── Similarity metrics ──

def jaro_winkler(s1: str, s2: str, winkler_prefix: float = 0.1) -> float:
    """Jaro-Winkler similarity (0.0 – 1.0)."""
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

    # Winkler boost for common prefix (up to 4 chars)
    prefix = 0
    for i in range(min(4, len1, len2)):
        if s1[i] == s2[i]:
            prefix += 1
        else:
            break

    return jaro + prefix * winkler_prefix * (1 - jaro)


def levenshtein(s1: str, s2: str) -> int:
    """Levenshtein edit distance."""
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


def levenshtein_similarity(s1: str, s2: str) -> float:
    """Normalised Levenshtein similarity (0.0 – 1.0)."""
    max_len = max(len(s1), len(s2))
    if max_len == 0:
        return 1.0
    return 1.0 - levenshtein(s1, s2) / max_len


def token_similarity(name1: str, name2: str, threshold: float = 0.75) -> float:
    """
    Fuzzy token-level similarity.  For each token in name1, find the
    best Jaro-Winkler match in name2.  Average the best scores.
    Handles reordering (Ahmad Julia ≈ Julia Ahmad) and approximate
    matches (qasem ≈ kassem).
    """
    t1 = name1.lower().split()
    t2 = name2.lower().split()
    if not t1 or not t2:
        return 0.0

    # For each token in the shorter list, find best match in the longer
    short, long = (t1, t2) if len(t1) <= len(t2) else (t2, t1)
    scores = []
    used = set()

    for s_tok in short:
        best_score = 0.0
        best_idx = -1
        for idx, l_tok in enumerate(long):
            if idx in used:
                continue
            sim = jaro_winkler(s_tok, l_tok)
            if sim > best_score:
                best_score = sim
                best_idx = idx
        if best_idx >= 0:
            used.add(best_idx)
        scores.append(best_score)

    # Penalise for unmatched tokens in the longer name
    unmatched = len(long) - len(short)
    penalty = unmatched * 0.1
    avg = sum(scores) / len(scores) if scores else 0.0
    return max(0.0, avg - penalty)


# ── Confidence engine ──

def verify_name(ocr_name: str, entered_name: str) -> dict:
    """
    Compare the OCR-extracted Arabic name against a user-entered name.

    Returns a dict with:
      - decision:   "MATCH" / "POSSIBLE_MATCH" / "REJECT"
      - confidence:  0.0 – 1.0
      - details:     per-metric breakdown
    """
    entered_is_arabic = is_arabic(entered_name)

    details = {"script": "Arabic" if entered_is_arabic else "Latin"}

    if entered_is_arabic:
        # ── Arabic branch: direct comparison ──
        norm_ocr = normalize_arabic(ocr_name)
        norm_entered = normalize_arabic(entered_name)

        jw = jaro_winkler(norm_ocr, norm_entered)
        lev = levenshtein_similarity(norm_ocr, norm_entered)
        tok = token_similarity(norm_ocr, norm_entered)

        # Weighted score (Jaro-Winkler primary, token secondary)
        confidence = 0.50 * jw + 0.25 * lev + 0.25 * tok

        details.update({
            "ocr_normalised":     norm_ocr,
            "entered_normalised": norm_entered,
            "jaro_winkler":       round(jw, 4),
            "levenshtein_sim":    round(lev, 4),
            "token_similarity":      round(tok, 4),
            "confidence":         round(confidence, 4),
        })

    else:
        # ── English branch: transliterate then compare ──
        norm_ocr_ar = normalize_arabic(ocr_name)
        transliterated = transliterate_ar_to_lat(norm_ocr_ar)
        norm_entered = normalize_latin(entered_name)

        # Generate variants and find best match
        arabic_parts = norm_ocr_ar.split()
        variants = generate_name_variants(transliterated, arabic_parts)

        best_jw = 0.0
        best_lev = 0.0
        best_tok = 0.0
        best_variant = transliterated

        for variant in variants:
            jw = jaro_winkler(variant, norm_entered)
            lev = levenshtein_similarity(variant, norm_entered)
            tok = token_similarity(variant, norm_entered)
            score = 0.50 * jw + 0.25 * lev + 0.25 * tok

            if score > (0.50 * best_jw + 0.25 * best_lev + 0.25 * best_tok):
                best_jw, best_lev, best_tok = jw, lev, tok
                best_variant = variant

        confidence = 0.50 * best_jw + 0.25 * best_lev + 0.25 * best_tok

        details.update({
            "ocr_arabic":        ocr_name,
            "transliterated":    transliterated,
            "best_variant":      best_variant,
            "entered_normalised": norm_entered,
            "jaro_winkler":      round(best_jw, 4),
            "levenshtein_sim":   round(best_lev, 4),
            "token_similarity":     round(best_tok, 4),
            "confidence":        round(confidence, 4),
        })

    # ── Decision thresholds ──
    if confidence >= 0.85:
        decision = "MATCH ✅"
    elif confidence >= 0.65:
        decision = "POSSIBLE_MATCH ⚠️"
    else:
        decision = "REJECT ❌"

    return {"decision": decision, "confidence": round(confidence, 4), **details}


def print_verification(result: dict) -> None:
    """Pretty-print the verification result."""
    print("\n" + "═" * 50)
    print("  NAME VERIFICATION RESULT")
    print("═" * 50)

    print(f"\n  Decision   : {result['decision']}")
    print(f"  Confidence : {result['confidence']:.1%}")
    print(f"  Script     : {result['script']}")

    print(f"\n  ── Comparison details ──")
    skip = {"decision", "confidence", "script"}
    for k, v in result.items():
        if k not in skip:
            label = k.replace("_", " ").title()
            if isinstance(v, float):
                print(f"  {label:<22}: {v:.4f}")
            else:
                print(f"  {label:<22}: {v}")

    print("═" * 50)


# ────────────────────────────────────────────
# CLI
# ────────────────────────────────────────────

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tiff", ".tif", ".webp"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Extract student data from university ID card images."
    )
    parser.add_argument(
        "--folder",
        help="Process every image in this folder instead of a single file.",
    )
    parser.add_argument(
        "--psm", type=int, default=4,
        help="Tesseract page-segmentation mode (default: 4).",
    )
    parser.add_argument(
        "--contrast", type=float, default=1.5,
        help="Contrast enhancement factor (default: 1.5).",
    )
    parser.add_argument(
        "--output", default="student_data.csv",
        help="Output CSV path (default: student_data.csv).",
    )
    parser.add_argument(
        "--families",
        help="Path to lebanese_families.txt (default: same dir as script).",
    )
    return parser.parse_args()


def main() -> None:
    global _FAMILY_DB

    args = parse_args()
    setup_tesseract()

    # ── Load Lebanese family names ──
    _FAMILY_DB = load_family_names(args.families)

    records: list[dict] = []

    if args.folder:
        # ── batch mode ──
        folder = args.folder
        if not os.path.isdir(folder):
            sys.exit(f"[ERROR] Folder not found: {folder}")

        files = sorted(
            f for f in os.listdir(folder)
            if os.path.splitext(f)[1].lower() in IMAGE_EXTENSIONS
        )
        if not files:
            sys.exit(f"[ERROR] No image files found in: {folder}")

        print(f"\n[INFO] Processing {len(files)} image(s) from: {folder}\n")
        for fname in files:
            fpath = os.path.join(folder, fname)
            fields = process_image(fpath, psm=args.psm, contrast=args.contrast)
            if fields:
                records.append(fields)
    else:
        # ── single-image mode ──
        image_path = input("Enter image path: ").strip().strip('"').strip("'")
        fields = process_image(image_path, psm=args.psm, contrast=args.contrast)
        if fields:
            records.append(fields)

    if records:
        save_csv(records, args.output)

    # ── Name verification ──
    if records:
        ocr_name = records[-1].get("Name", "")
        if ocr_name:
            print(f"\n  OCR extracted name: {ocr_name}")
            entered = input("\n  Enter your name to verify (Arabic or English): ").strip()
            if entered:
                result = verify_name(ocr_name, entered)
                print_verification(result)
            else:
                print("  [SKIP] No name entered, skipping verification.")
        else:
            print("  [SKIP] No name extracted from card, cannot verify.")


if __name__ == "__main__":
    main()