#!/usr/bin/env python3
"""
Refines `teahouse_bg` framing so ALL architectural & decorative landmarks from the reference
are unobstructed above the poker table:
  1. Lifts twilight river, ancient pavilion, lit arch bridge, and wooden balustrade into upper-right (Y=80..340)
  2. Extracts the pine bonsai & ceramic pot and places a warm rosewood display cabinet + bonsai at upper-left
     (X=430..660, Y=18..255, right between the title plaque and top player, exactly matching the reference!)
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW_BG = ROOT / "raw_assets" / "teahouse_bg.jpg"
OUT_BG = ROOT / "raw_assets" / "teahouse_bg_framed.png"


def extract_bonsai_rgba(base_1080: Image.Image) -> Image.Image:
    # In original 1920x1080 resized image, the pine bonsai + blue-white pot + cabinet top is at x=110..430, y=380..695
    crop = base_1080.crop((110, 380, 435, 700)).convert("RGBA")
    arr = np.asarray(crop, dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    h, w, _ = arr.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Green pine needles: g significantly higher than b and r/g ratio moderate
    is_green = (g > 42) & ((g - b) > 16) & (g >= r * 0.86)
    # Trunk & ceramic pot directly below foliage center (x=85..245, y=155..305)
    pot_ellipse = (((xx - 165.0) / 72.0) ** 2 + ((yy - 245.0) / 48.0) ** 2) <= 1.05
    trunk_zone = (((xx - 168.0) / 42.0) ** 2 + ((yy - 185.0) / 48.0) ** 2) <= 1.0
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    is_pot_or_trunk = (pot_ellipse | trunk_zone) & (lum > 32)

    raw_mask = (is_green | is_pot_or_trunk).astype(np.float32)
    mask_im = Image.fromarray((raw_mask * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(2.2))
    arr[:, :, 3] = np.asarray(mask_im, dtype=np.float32)
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def main():
    src = Image.open(RAW_BG).convert("RGB")
    base = src.resize((1920, 1080), Image.Resampling.LANCZOS)
    bonsai_rgba = extract_bonsai_rgba(base)

    arr = np.asarray(base, dtype=np.float32)
    H, W, _ = arr.shape
    yy = np.arange(H, dtype=np.float32)

    # Smooth vertical warp lifting distant river, bridge, and pavilions into upper half
    t = yy / (H - 1.0)
    lift = 185.0 * np.sin(np.pi * (t ** 0.72))
    src_y = np.clip(yy + lift, 0, H - 1.001)

    y0 = np.floor(src_y).astype(np.int32)
    y1 = np.minimum(y0 + 1, H - 1)
    wy = (src_y - y0)[:, None, None]
    warped = arr[y0] * (1.0 - wy) + arr[y1] * wy

    # Brighten twilight river & interior lantern warmth
    xx = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    yy_n = (yy / H)[:, None]
    upper_boost = np.exp(-((yy_n - 0.20) / 0.24) ** 2)
    river_cool = upper_boost * np.clip((xx - 0.60) / 0.36, 0.0, 1.0)
    indoor_warm = upper_boost * np.clip((0.55 - xx) / 0.45, 0.0, 1.0)

    warped[:, :, 0] = np.clip(warped[:, :, 0] * (1.0 + 0.07 * indoor_warm) + 8 * river_cool, 0, 255)
    warped[:, :, 1] = np.clip(warped[:, :, 1] * (1.0 + 0.06 * indoor_warm + 0.06 * river_cool), 0, 255)
    warped[:, :, 2] = np.clip(warped[:, :, 2] * (1.0 + 0.16 * river_cool), 0, 255)

    canvas = Image.fromarray(warped.astype(np.uint8), "RGB").convert("RGBA")

    # Paint a subtle warm carved rosewood credenza/cabinet behind the upper-left bonsai (X=435..665, Y=175..275)
    cab = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cab)
    cd.rounded_rectangle([435, 184, 675, 285], radius=6, fill=(68, 39, 24, 235), outline=(128, 78, 45, 220), width=2)
    cd.rectangle([428, 178, 682, 188], fill=(92, 54, 32, 245), outline=(168, 112, 62, 210), width=1)
    # Drawer panels & brass pulls
    cd.rectangle([452, 198, 550, 232], outline=(112, 68, 38, 190), width=2)
    cd.rectangle([560, 198, 658, 232], outline=(112, 68, 38, 190), width=2)
    cd.ellipse([497, 211, 505, 219], fill=(215, 168, 88, 215))
    cd.ellipse([605, 211, 613, 219], fill=(215, 168, 88, 215))
    # Warm wall-lamp glow behind the upper-left bonsai matching reference golden bokeh
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([415, 15, 695, 245], fill=(255, 178, 76, 58))
    glow = glow.filter(ImageFilter.GaussianBlur(36))
    canvas = Image.alpha_composite(canvas, glow)
    canvas = Image.alpha_composite(canvas, cab)

    # Composite the scaled pine bonsai cleanly on top of the upper-left cabinet (X=440, Y=-8)
    bonsai_scaled = bonsai_rgba.resize((248, 218), Image.Resampling.LANCZOS)
    canvas.paste(bonsai_scaled, (436, -6), bonsai_scaled)

    out_im = ImageEnhance.Contrast(canvas.convert("RGB")).enhance(1.05)
    out_im.save(OUT_BG)
    print("[Reframe BG v2] Saved teahouse_bg_framed.png with upper-left bonsai & open river view", out_im.size)


if __name__ == "__main__":
    main()
