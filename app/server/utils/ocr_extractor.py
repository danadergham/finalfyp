#!/usr/bin/env python3
"""
ID Card OCR Extractor for LU Scheduler
Extracts: Name, File Number, Department from student ID cards
"""

import sys
import io
import json
import os
import re
from PIL import Image, ImageEnhance, ImageFilter

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

try:
    import pytesseract
except ImportError:
    print(json.dumps({"error": "pytesseract not installed. Run: pip install pytesseract Pillow"}))
    sys.exit(1)

if sys.platform == "win32":
    for p in [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ]:
        if os.path.isfile(p):
            pytesseract.pytesseract.tesseract_cmd = p
            break


def preprocess(img):
    w, h = img.size
    # Downscale large images to max 1200px on longest side
    max_dim = 1200
    if w > max_dim or h > max_dim:
        ratio = min(max_dim / w, max_dim / h)
        img = img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
    img = img.convert("L")
    img = img.filter(ImageFilter.SHARPEN)
    img = ImageEnhance.Contrast(img).enhance(1.5)
    return img


def clean_arabic(text):
    text = re.sub(r"[A-Za-z0-9‎‏‪-‮]", "", text)
    return " ".join(text.split())


def find_line(lines, keyword):
    for line in lines:
        if keyword in line:
            return line
    return ""


def after_colon(text):
    if ":" in text:
        return text.split(":", 1)[1].strip()
    return text.strip()


def extract_fields(raw_text):
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]

    name = ""
    line = find_line(lines, "الاسم")
    if line:
        name = clean_arabic(after_colon(line))

    file_number = ""
    for kw in ("رقم الملف", "رقم"):
        line = find_line(lines, kw)
        if line:
            nums = re.findall(r"\b\d{3,10}\b", line)
            if nums:
                file_number = nums[0]
                break

    known_departments = [
        "علم البيانات",
        "الإعلان والاتصال التسويقي",
        "صحافة وعلوم الإعلام",
        "علاقات عامة واتصال المؤسسات",
        "إدارة المعلومات",
    ]

    department = ""
    for kw in ("القسم", "الكلية", "الفرع", "الاختصاص"):
        line = find_line(lines, kw)
        if line:
            department = clean_arabic(after_colon(line))
            break

    if not department:
        for ln in lines:
            if "علم" in ln and "الاسم" not in ln:
                department = clean_arabic(ln.replace(":", " "))
                break

    # Fallback: search for any known department name directly in the full text
    if not department:
        full_text = " ".join(lines)
        for dept in known_departments:
            if dept in full_text:
                department = dept
                break
        # Try partial keyword matches (Tesseract may read fragments)
        if not department:
            dept_fragments = ["بيانات", "إعلان", "صحافة", "إعلام", "علاقات", "معلومات", "اتصال"]
            for i, frag in enumerate(dept_fragments):
                if frag in full_text:
                    # Map fragment to full department name
                    frag_map = {
                        "بيانات": "علم البيانات",
                        "إعلان": "الإعلان والاتصال التسويقي",
                        "صحافة": "صحافة وعلوم الإعلام",
                        "إعلام": "صحافة وعلوم الإعلام",
                        "علاقات": "علاقات عامة واتصال المؤسسات",
                        "معلومات": "إدارة المعلومات",
                        "اتصال": "الإعلان والاتصال التسويقي",
                    }
                    department = frag_map.get(frag, "")
                    if department:
                        break

    # Resolve partial reads to full department name
    if department:
        for full_name in known_departments:
            if department in full_name and department != full_name:
                department = full_name
                break

    first_name = ""
    fathers_name = ""
    family_name = ""
    if name:
        parts = name.split()
        if len(parts) >= 3:
            first_name = parts[0]
            fathers_name = " ".join(parts[1:-1])
            family_name = parts[-1]
        elif len(parts) == 2:
            first_name = parts[0]
            family_name = parts[-1]
        elif len(parts) == 1:
            first_name = parts[0]

    return {
        "name": name,
        "first_name": first_name,
        "fathers_name": fathers_name,
        "family_name": family_name,
        "file_number": file_number,
        "department": department
    }


def process_image(image_path):
    if not os.path.isfile(image_path):
        return {"error": f"File not found: {image_path}"}

    try:
        raw_img = Image.open(image_path)
        img = preprocess(raw_img)

        # Single pass — PSM 6 (uniform block of text) is fastest and works well for ID cards
        raw_text = pytesseract.image_to_string(
            img,
            lang="ara+eng",
            config="--psm 6"
        )

        fields = extract_fields(raw_text)

        # If name is still empty, try PSM 4 (column of variable-size text) as fallback
        if not fields.get("name"):
            raw_text2 = pytesseract.image_to_string(
                img,
                lang="ara+eng",
                config="--psm 4"
            )
            fields2 = extract_fields(raw_text2)
            for key, val in fields2.items():
                if val and not fields.get(key):
                    fields[key] = val

        return fields

    except Exception as e:
        return {"error": str(e)}


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: python ocr_extractor.py <image_path>"}))
        sys.exit(0)

    image_path = sys.argv[1]
    try:
        result = process_image(image_path)
    except Exception as e:
        result = {"error": str(e)}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
