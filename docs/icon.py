"""More Action's icon, "Velocidad" (from 1.3.1): MORE / ACTION in a heavy italic, red speed trails on the left and a
red stroke that speeds up between the two words. Same colours as the 1.3.0 icon (docs/icon-1.3.0.png).

    python -I f1m-more-action/docs/icon.py [out.png] [--preview]

Writes icon.png (512x512) next to swofty.json by default; --preview also writes icon-preview.png in docs/ with the icon
at 512, 128, 64 and 48 px. Drawn at 4x and scaled down for clean edges.
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ADDON = os.path.dirname(HERE)
FONT = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts", "ariblk.ttf")  # Arial Black

BG = (22, 24, 29, 255)        # #16181d
WHITE = (242, 242, 242, 255)  # #f2f2f2
RED = (232, 64, 47, 255)      # #e8402f

SIZE = 512
K = 4                          # supersampling
SLANT = math.tan(math.radians(14))


def text_layer(S):
    """MORE and ACTION upright on a transparent layer, with each word's box; slanted later with the trails."""
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    boxes = {}
    for word, target_w, top in (("MORE", 0.64, 0.26), ("ACTION", 0.73, 0.54)):
        size = 200
        font = ImageFont.truetype(FONT, size)
        w = d.textbbox((0, 0), word, font=font)[2]
        font = ImageFont.truetype(FONT, int(size * target_w * S / w))
        x0, y0, x1, y1 = d.textbbox((0, 0), word, font=font)
        x = (S - (x1 - x0)) / 2 - x0
        y = S * top - y0
        d.text((x, y), word, font=font, fill=WHITE)
        boxes[word] = (x + x0, y + y0, x + x1, y + y1)
    return layer, boxes


def slant(img):
    """Lean everything forward by SLANT around the centre line."""
    S = img.size[0]
    c = S / 2
    # PIL's affine maps output -> input: x_in = x_out + SLANT * (y_out - c)
    return img.transform(img.size, Image.AFFINE, (1, SLANT, -SLANT * c, 0, 1, 0), resample=Image.BICUBIC)


def draw(size=SIZE):
    S = size * K
    art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    words, boxes = text_layer(S)
    d = ImageDraw.Draw(art)
    more, action = boxes["MORE"], boxes["ACTION"]
    # speed trails on the left, at the height of each word, fading out
    for (y, length, alpha) in ((more[1] + (more[3] - more[1]) * 0.22, 0.15, 255),
                               (more[1] + (more[3] - more[1]) * 0.58, 0.10, 190),
                               (action[1] + (action[3] - action[1]) * 0.40, 0.075, 140)):
        h = S * 0.022
        x1 = min(more[0], action[0]) - S * 0.035
        d.rounded_rectangle([x1 - S * length, y - h / 2, x1, y + h / 2], radius=h / 2, fill=RED[:3] + (alpha,))
    # the stroke between the words: thin at the left, thick at the right, a touch rising
    gap_mid = (more[3] + action[1]) / 2
    left, right = more[0] - S * 0.01, max(more[2], action[2]) - S * 0.015
    t0, t1 = S * 0.010, S * 0.030
    d.polygon([(left, gap_mid + t0 * 0.3), (right, gap_mid - t1 * 0.6), (right - S * 0.02, gap_mid + t1 * 0.5),
               (left, gap_mid + t0 * 1.3)], fill=RED)
    art.alpha_composite(words)
    art = slant(art)
    # centre the whole drawing (trails, stroke and words) in the square
    x0, y0, x1, y1 = art.getbbox()
    centred = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    centred.alpha_composite(art, (int((S - (x1 - x0)) / 2 - x0), int((S - (y1 - y0)) / 2 - y0)))
    art = centred
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=64 * K * size / SIZE, fill=255)
    bg = Image.new("RGBA", (S, S), BG)
    bg.alpha_composite(art)
    out.paste(bg, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def preview(icon):
    sizes = (512, 128, 64, 48)
    sheet = Image.new("RGBA", (sum(sizes) + 40 * (len(sizes) + 1), 512 + 80), (13, 15, 19, 255))
    x = 40
    for s in sizes:
        sheet.alpha_composite(icon.resize((s, s), Image.LANCZOS), (x, 40 + 512 - s))
        x += s + 40
    return sheet


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(ADDON, "icon.png")
    icon = draw()
    icon.save(out)
    print("icono:", out)
    if "--preview" in sys.argv:
        p = os.path.join(HERE, "icon-preview.png")
        preview(icon).save(p)
        print("vista previa:", p)


if __name__ == "__main__":
    main()
