#!/usr/bin/env python3
"""
Simplified ID Card OCR Extractor for LU Scheduler
Extracts: Name, File Number, Department from student ID cards
"""

import sys
import json
import os
import re
from PIL import Image, ImageEnhance, ImageFilter

try:
    import pytesseract
except ImportError:
    print(json.dumps({"error": "pytesseract not installed. Run: pip install pytesseract Pillow"}))
    sys.exit(1)


MAX_DIMENSION = 2400  # cap before OCR to avoid Tesseract crashes on large photos

def cap_image(img):
    """Downscale if either dimension exceeds MAX_DIMENSION, preserving aspect ratio."""
    w, h = img.size
    if w <= MAX_DIMENSION and h <= MAX_DIMENSION:
        return img
    ratio = min(MAX_DIMENSION / w, MAX_DIMENSION / h)
    return img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)

def preprocess(img, contrast=1.5, scale=2):
    """Prepare image for OCR"""
    img = cap_image(img)
    if scale > 1:
        img = img.resize(
            (img.width * scale, img.height * scale),
            Image.NEAREST,
        )
    img = img.convert("L")
    img = img.filter(ImageFilter.SHARPEN)
    img = ImageEnhance.Contrast(img).enhance(contrast)
    return img


def clean_arabic(text):
    """Strip Latin characters and digits"""
    text = re.sub(r"[A-Za-z0-9\u200e\u200f\u202a-\u202e]", "", text)
    return " ".join(text.split())


def find_line(lines, keyword):
    """Find first line containing keyword"""
    for line in lines:
        if keyword in line:
            return line
    return ""


def after_colon(text):
    """Extract text after colon"""
    if ":" in text:
        return text.split(":", 1)[1].strip()
    return text.strip()


def extract_fields(raw_text):
    """Extract name, file number, and department from OCR text"""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]

    # Extract Name (الاسم)
    name = ""
    line = find_line(lines, "الاسم")
    if line:
        name = clean_arabic(after_colon(line))

    # Extract File Number (رقم الملف)
    file_number = ""
    for kw in ("رقم الملف", "رقم"):
        line = find_line(lines, kw)
        if line:
            nums = re.findall(r"\b\d{3,10}\b", line)
            if nums:
                file_number = nums[0]
                break

    # Extract Department (القسم)
    department = ""
    for kw in ("القسم", "الكلية", "الفرع", "الاختصاص"):
        line = find_line(lines, kw)
        if line:
            department = clean_arabic(after_colon(line))
            break

    # Fallback: look for "علم" (common in department names)
    if not department:
        for ln in lines:
            if "علم" in ln and "الاسم" not in ln:
                department = clean_arabic(ln.replace(":", " "))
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

    # Split full name into first / father's / family parts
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
    """Process ID card image and extract fields"""
    if not os.path.isfile(image_path):
        return {"error": f"File not found: {image_path}"}

    try:
        raw_img = Image.open(image_path)

        # Try multiple preprocessing configurations
        configs = [
            (1.5, 1),  # standard
            (1.5, 2),  # 2x upscale
            (2.0, 3),  # 3x high contrast
        ]

        merged = {}

        for contrast, scale in configs:
            img = preprocess(raw_img, contrast=contrast, scale=scale)

            # Run OCR with Arabic + English
            raw_text = pytesseract.image_to_string(
                img,
                lang="ara+eng",
                config="--psm 4"
            )

            fields = extract_fields(raw_text)

            # Merge non-empty values
            if not merged:
                merged = {k: "" for k in fields}

            for key, val in fields.items():
                if val and not merged.get(key):
                    merged[key] = val

            # Stop if all fields are filled
            if all(merged.get(k) for k in fields):
                break

        return merged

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
