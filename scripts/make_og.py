#!/usr/bin/env python3
"""Generate the 1200x630 Open Graph image for Good Morning, World."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "og.png"
SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
SERIF_IT = "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

W, H = 1200, 630
CREAM = (248, 243, 232, 255)
GREEN = (23, 59, 45, 255)
INK = (28, 39, 35, 255)
CORAL = (240, 106, 74, 255)
GOLD = (238, 183, 76, 255)
SAGE = (176, 202, 166, 255)


def f(path, size):
    return ImageFont.truetype(path, size)


def main():
    img = Image.new("RGBA", (W, H), CREAM)
    d = ImageDraw.Draw(img)
    # sun rising behind hills (right side)
    d.ellipse((790, 70, 1110, 390), fill=GOLD)
    for i, (r, col) in enumerate([(250, (247, 207, 120, 255)), (330, (247, 224, 166, 255))]):
        pass
    # subtle horizon bands
    d.rectangle((0, 430, W, H), fill=(232, 237, 219, 255))
    d.ellipse((-160, 360, 700, 900), fill=SAGE)
    d.ellipse((380, 410, 1280, 980), fill=(150, 184, 144, 255))
    d.ellipse((940, 360, 1500, 800), fill=(93, 139, 105, 255))
    # birds in front of the sun
    d.arc((852, 150, 892, 180), 200, 340, fill=INK, width=4)
    d.arc((894, 136, 934, 166), 200, 340, fill=INK, width=4)
    # text block
    d.text((68, 58), "EVERY MORNING · ONLY GOOD THINGS", font=f(SANS_B, 20), fill=CORAL)
    d.text((62, 92), "Good morning,", font=f(SERIF, 100), fill=GREEN)
    d.text((62, 190), "world.", font=f(SERIF, 132), fill=GREEN)
    d.text((70, 346), "Real, sourced good news — refreshed all day.", font=f(SERIF_IT, 34), fill=INK)
    d.text((70, 398), "No account. No doom. Just proof that good things happen.", font=f(SANS, 23), fill=(56, 74, 62, 255))
    # bottom label bar
    d.rounded_rectangle((66, 520, 760, 584), radius=32, fill=GREEN)
    d.text((96, 536), "miprojt-ui.github.io/good-morning-world", font=f(MONO, 20), fill=(248, 243, 232, 255))
    d.text((804, 538), "POIDH BOUNTY #1627", font=f(SANS_B, 19), fill=GREEN)
    d.text((804, 566), "Open source · MIT", font=f(SANS, 17), fill=(56, 74, 62, 255))
    img.convert("RGB").save(OUT, optimize=True)


if __name__ == "__main__":
    main()
    print("wrote", OUT)
