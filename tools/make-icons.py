#!/usr/bin/env python3
"""Craft Iron Front app icons (RGB, no alpha) + dark metallic splash preview.
Master is 1024x1024 full-bleed square (iOS masks corners). Brand: navy #0c1420,
shield cyan #4da3ff, gold tank #ffd06a, red star #ff3b3b."""
from PIL import Image, ImageDraw, ImageFilter
import math, os

ROOT = os.path.join(os.path.dirname(__file__), '..')
ICONS = os.path.join(ROOT, 'icons')
APPICON = os.path.join(ROOT, 'ios-plugin', 'AppIcon.appiconset')
SPLASH = os.path.join(ROOT, 'app-store', 'splash')
os.makedirs(ICONS, exist_ok=True)
os.makedirs(APPICON, exist_ok=True)
os.makedirs(SPLASH, exist_ok=True)

NAVY = (12, 20, 32)
NAVY_EDGE = (6, 10, 18)
CYAN = (77, 163, 255)
CYAN_DIM = (40, 90, 160)
GOLD = (255, 208, 106)
GOLD_DK = (180, 130, 40)
RED = (255, 59, 59)
RED_DK = (160, 30, 30)

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def star_pts(cx, cy, r_out, r_in, n=5, rot=-math.pi / 2):
    pts = []
    for i in range(n * 2):
        ang = rot + i * math.pi / n
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts

def shield_pts(cx, cy, w, h):
    # classic heater shield: flat top, pointed bottom
    hw, hh = w / 2, h / 2
    return [
        (cx - hw, cy - hh * 0.85),
        (cx + hw, cy - hh * 0.85),
        (cx + hw, cy + hh * 0.15),
        (cx, cy + hh),
        (cx - hw, cy + hh * 0.15),
    ]

def draw_icon(size=1024):
    im = Image.new('RGB', (size, size), NAVY)
    px = im.load()
    cx = cy = size / 2
    # radial vignette
    for y in range(size):
        for x in range(size):
            dx = (x - cx) / (size * 0.72)
            dy = (y - cy) / (size * 0.72)
            d = math.sqrt(dx * dx + dy * dy)
            t = min(1.0, d)
            # subtle blue→navy metallic gradient + faint red tint bottom-right
            base = lerp(NAVY, NAVY_EDGE, t * t)
            if dx > 0.15 and dy > 0.2:
                base = lerp(base, (28, 14, 18), 0.12 * min(1, (dx + dy - 0.35)))
            if dx < -0.1 and dy < -0.1:
                base = lerp(base, (18, 36, 58), 0.18 * min(1, (-dx - dy)))
            px[x, y] = base

    # soft glow under shield
    glow = Image.new('RGB', (size, size), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = int(size * 0.38)
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(30, 70, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=size * 0.08))
    im = Image.blend(im, glow, 0.22)
    d = ImageDraw.Draw(im)

    # shield outline (double stroke for crispness)
    sh = shield_pts(cx, cy - size * 0.02, size * 0.62, size * 0.72)
    for w, col in ((size * 0.055, CYAN_DIM), (size * 0.028, CYAN)):
        d.line(sh + [sh[0]], fill=col, width=max(2, int(w)), joint='curve')
    # inner shield fill tint
    fill = Image.new('RGB', (size, size), (0, 0, 0))
    fd = ImageDraw.Draw(fill)
    fd.polygon(sh, fill=(20, 40, 70))
    im = Image.blend(im, fill, 0.35)
    d = ImageDraw.Draw(im)
    d.line(sh + [sh[0]], fill=CYAN, width=max(2, int(size * 0.028)), joint='curve')

    # red star behind tank turret
    sx, sy = cx - size * 0.02, cy - size * 0.12
    star = star_pts(sx, sy, size * 0.145, size * 0.058)
    d.polygon(star, fill=RED)
    # dark edge on star
    d.line(star + [star[0]], fill=RED_DK, width=max(1, size // 256))

    # gold tank silhouette
    tx, ty = cx + size * 0.02, cy + size * 0.06
    # hull
    hw, hh = size * 0.28, size * 0.11
    hull = [
        (tx - hw, ty - hh * 0.2),
        (tx + hw * 0.85, ty - hh * 0.35),
        (tx + hw, ty + hh * 0.55),
        (tx - hw * 0.95, ty + hh * 0.7),
    ]
    d.polygon([
        (tx - hw, ty),
        (tx + hw * 0.75, ty - hh * 0.15),
        (tx + hw * 0.9, ty + hh * 0.55),
        (tx - hw * 0.95, ty + hh * 0.7),
    ], fill=GOLD)
    # turret
    tw, th = size * 0.14, size * 0.09
    d.rounded_rectangle([tx - tw * 0.55, ty - th * 1.55, tx + tw * 0.45, ty - th * 0.15],
                        radius=max(2, size // 80), fill=GOLD)
    # barrel
    bw = size * 0.22
    bh = size * 0.028
    d.rounded_rectangle([tx + tw * 0.35, ty - th * 1.05, tx + tw * 0.35 + bw, ty - th * 1.05 + bh],
                        radius=max(1, size // 200), fill=GOLD)
    # muzzle tip
    d.ellipse([tx + tw * 0.35 + bw - bh, ty - th * 1.05 - bh * 0.15,
               tx + tw * 0.35 + bw + bh * 0.55, ty - th * 1.05 + bh * 1.15], fill=GOLD_DK)
    # road wheels
    n_w = 5
    for i in range(n_w):
        wx = tx - hw * 0.72 + i * (hw * 1.35 / (n_w - 1))
        wy = ty + hh * 0.72
        wr = size * 0.032
        d.ellipse([wx - wr, wy - wr, wx + wr, wy + wr], fill=(8, 10, 14))
        d.ellipse([wx - wr * 0.45, wy - wr * 0.45, wx + wr * 0.45, wy + wr * 0.45], fill=GOLD_DK)
    # track bar
    d.rounded_rectangle([tx - hw * 0.85, ty + hh * 0.35, tx + hw * 0.75, ty + hh * 0.95],
                        radius=max(1, size // 128), fill=(20, 16, 10))

    # Full-bleed square: iOS / Android apply the mask. Do not draw rounded corners.
    assert im.mode == 'RGB'
    return im

def resize_rgb(im, size):
    out = im.resize((size, size), Image.Resampling.LANCZOS)
    if out.mode != 'RGB':
        out = out.convert('RGB')
    return out

def draw_splash(w=2732, h=2048):
    """Dark metallic launch preview — atmosphere only, no logo/text (Apple launch guidance)."""
    im = Image.new('RGB', (w, h), (5, 8, 12))
    px = im.load()
    for y in range(h):
        for x in range(w):
            nx, ny = x / w, y / h
            # horizontal metallic bands
            band = 0.5 + 0.5 * math.sin((ny * 18 + nx * 2) * math.pi)
            base = lerp((5, 8, 12), (14, 22, 34), band * 0.35 + ny * 0.15)
            # blue glow left, red glow right (teams)
            blue = max(0, 1 - abs(nx - 0.22) * 3.2) * (0.55 - abs(ny - 0.5))
            red = max(0, 1 - abs(nx - 0.78) * 3.2) * (0.55 - abs(ny - 0.5))
            blue = max(0, blue)
            red = max(0, red)
            c = (
                min(255, int(base[0] + red * 90 + blue * 10)),
                min(255, int(base[1] + blue * 35 + red * 8)),
                min(255, int(base[2] + blue * 90 + red * 12)),
            )
            # vignette
            dx, dy = (nx - 0.5) * 2, (ny - 0.5) * 2
            v = min(1.0, math.sqrt(dx * dx + dy * dy) * 0.85)
            c = lerp(c, (3, 5, 8), v * 0.55)
            px[x, y] = c
    # subtle center horizon line
    d = ImageDraw.Draw(im)
    mid = h // 2
    for i in range(-2, 3):
        col = lerp((30, 50, 70), (5, 8, 12), abs(i) / 3)
        d.line([(0, mid + i), (w, mid + i)], fill=col)
    return im

def main():
    master = draw_icon(1024)
    master.save(os.path.join(ICONS, 'icon-1024.png'), 'PNG', optimize=True)
    master.save(os.path.join(APPICON, 'icon-1024.png'), 'PNG', optimize=True)
    # PWA / web
    for s in (180, 192, 512):
        resize_rgb(master, s).save(os.path.join(ICONS, f'icon-{s}.png'), 'PNG', optimize=True)
    # extra apple-touch sizes
    for s in (120, 152, 167):
        resize_rgb(master, s).save(os.path.join(ICONS, f'icon-{s}.png'), 'PNG', optimize=True)
    # Mac Catalyst set
    for s in (16, 32, 64, 128, 256, 512, 1024):
        resize_rgb(master, s).save(os.path.join(APPICON, f'icon-mac-{s}.png'), 'PNG', optimize=True)
    # splash previews (iPad 13 landscape + iPhone 6.9 landscape) — kit only, not in Xcode storyboard
    draw_splash(2752, 2064).save(os.path.join(SPLASH, 'launch-ipad13.png'), 'PNG', optimize=True)
    draw_splash(2868, 1320).save(os.path.join(SPLASH, 'launch-iphone69.png'), 'PNG', optimize=True)
    # solid colour reference matching LaunchScreen.storyboard #05080c
    for name, wh in (('solid-ipad13.png', (2752, 2064)), ('solid-iphone69.png', (2868, 1320))):
        Image.new('RGB', wh, (5, 8, 12)).save(os.path.join(SPLASH, name), 'PNG', optimize=True)
    print('ICONS OK')
    for p in [os.path.join(ICONS, 'icon-1024.png'), os.path.join(APPICON, 'icon-1024.png')]:
        im = Image.open(p)
        assert im.mode == 'RGB' and im.size == (1024, 1024), (p, im.mode, im.size)
        print(p, im.mode, im.size)

if __name__ == '__main__':
    main()
