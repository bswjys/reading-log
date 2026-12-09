#!/usr/bin/env python3
"""검증용 가짜 표지 이미지 생성 — testdata/covers/ 에 저장한다.

    python3 testdata/make_covers.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "covers")
os.makedirs(OUT, exist_ok=True)

FONT_SERIF = "/workspace/.fonts/NotoSerifKR-Regular.ttf"
FONT_SANS = "/workspace/.fonts/NotoSansKR-Regular.ttf"

W, H = 300, 450

BOOKS = [
    ("cover1.jpg", "경성 활자 미스터리", "김설아", (176, 44, 52), (243, 232, 214), "horizontal"),
    ("cover2.jpg", "달까지 가자", "장류진", (28, 48, 92), (245, 226, 168), "vertical"),
    ("cover3.jpg", "파리대왕", "윌리엄 골딩", (18, 74, 62), (236, 244, 226), "vertical"),
    ("cover4.jpg", "토지", "박경리", (32, 62, 58), (226, 238, 226), "horizontal"),
    ("cover5.jpg", "정의란 무엇인가", "마이클 샌델", (222, 214, 198), (44, 42, 38), "vertical"),
    ("cover6.jpg", "어른의 기분", "한수영", (232, 196, 190), (58, 40, 44), "horizontal"),
    ("cover7.jpg", "총, 균, 쇠", "재레드 다이아몬드", (44, 46, 52), (235, 232, 224), "vertical"),
]


def wrap(draw, text, font, max_w):
    lines, line = [], ""
    for ch in text:
        test = line + ch
        if draw.textlength(test, font=font) > max_w and line:
            lines.append(line)
            line = ch
        else:
            line = test
    if line:
        lines.append(line)
    return lines


for name, title, author, bg, fg, mode in BOOKS:
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)

    # 질감 — 아주 옅은 세로 줄
    for x in range(0, W, 6):
        d.line([(x, 0), (x, H)], fill=tuple(min(255, c + 5) for c in bg), width=1)

    if mode == "horizontal":
        d.rectangle([0, 250, W, H], fill=tuple(max(0, c - 12) for c in bg))
        d.rectangle([0, 246, W, 250], fill=fg)

    f_title = ImageFont.truetype(FONT_SERIF, 34)
    f_author = ImageFont.truetype(FONT_SANS, 17)
    f_small = ImageFont.truetype(FONT_SANS, 12)

    lines = wrap(d, title, f_title, W - 64)
    y = 64 if mode == "vertical" else 70
    for ln in lines[:4]:
        d.text((32, y), ln, font=f_title, fill=fg)
        y += 46

    d.text((32, H - 78), author, font=f_author, fill=fg)
    d.text((32, H - 44), "READING LOG", font=f_small, fill=tuple(min(255, c + 40) for c in bg))
    if mode == "horizontal":
        d.text((32, H - 44), "READING LOG", font=f_small, fill=tuple(max(0, c - 60) for c in bg))

    img.save(os.path.join(OUT, name), "JPEG", quality=88)
    print("saved", name)
