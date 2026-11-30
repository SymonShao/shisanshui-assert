#!/usr/bin/env python3
"""
Generates dedicated Login & Lobby visual assets matching the Fuzhou Shisanshui Guofeng art style:
  1. `public/assets/standalone/lobby_emblem.webp` (520x240 RGBA) - Ornate golden dragon-cloud crest with fanned poker Aces & chips for Login/Lobby header
  2. `public/assets/standalone/room_table_icon.webp` (320x180 RGBA) - Miniature 38°-perspective emerald & walnut tea-table icon with seat indicators for Lobby room cards
  3. `public/assets/avatars/avatar_{ajie|sanfang|laolin|hero}.webp` (168x168 RGBA) - Standalone WebP circular gold-framed avatars for crisp DOM rendering in Login, Lobby & Chat
"""
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_ATLAS = ROOT / "raw_assets" / "synthesized_atlas"
RAW_CARDS = ROOT / "raw_assets" / "generated_cards"
OUT_STANDALONE = ROOT / "public" / "assets" / "standalone"
OUT_AVATARS = ROOT / "public" / "assets" / "avatars"

OUT_STANDALONE.mkdir(parents=True, exist_ok=True)
OUT_AVATARS.mkdir(parents=True, exist_ok=True)


def find_serif_font(size: int):
    for p in [
        "/System/Library/Fonts/Supplemental/Songti.ttc",
        "/System/Library/Fonts/Supplemental/STSong.ttf",
        "/System/Library/Fonts/PingFang.ttc",
    ]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size, index=0)
            except Exception:
                pass
    return ImageFont.load_default()


def build_lobby_emblem():
    SS = 2
    W, H = 560 * SS, 240 * SS
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Warm golden aura behind crest
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([90 * SS, 20 * SS, W - 90 * SS, H - 20 * SS], fill=(255, 184, 56, 95))
    glow = glow.filter(ImageFilter.GaussianBlur(22 * SS))
    canvas = Image.alpha_composite(canvas, glow)

    # Fanned Aces behind the plaque
    fan_specs = [
        ("card_spade_A.png", -24, -76 * SS, 6 * SS),
        ("card_heart_A.png", -10, -34 * SS, -6 * SS),
        ("card_diamond_K.png", 10, 34 * SS, -6 * SS),
        ("card_club_K.png", 24, 76 * SS, 6 * SS),
    ]
    for fname, deg, dx, dy in fan_specs:
        cp = RAW_CARDS / fname
        if cp.exists():
            card = Image.open(cp).convert("RGBA").resize((96 * SS, 134 * SS), Image.Resampling.LANCZOS)
            rot = card.rotate(-deg, expand=True, resample=Image.Resampling.BICUBIC)
            px = W // 2 + dx - rot.width // 2
            py = H // 2 - 22 * SS + dy - rot.height // 2
            canvas.alpha_composite(rot, (px, py))

    # Ornate carved ebony & gold plaque in foreground
    d = ImageDraw.Draw(canvas)
    cx, cy = W // 2, H // 2 + 26 * SS
    ebony = (34, 19, 12, 250)
    gold_b = (246, 206, 118, 255)
    gold_m = (182, 136, 62, 220)

    for ex in (cx - 196 * SS, cx + 196 * SS):
        d.ellipse([ex - 26 * SS, cy - 26 * SS, ex + 26 * SS, cy + 26 * SS], fill=ebony, outline=gold_b, width=3 * SS)
    d.rounded_rectangle([cx - 198 * SS, cy - 46 * SS, cx + 198 * SS, cy + 46 * SS], radius=32 * SS, fill=ebony, outline=gold_b, width=3 * SS)
    d.rounded_rectangle([cx - 189 * SS, cy - 38 * SS, cx + 189 * SS, cy + 38 * SS], radius=24 * SS, outline=gold_m, width=2 * SS)

    # Red cinnabar seal "福州"
    sx = cx - 148 * SS
    d.rounded_rectangle([sx - 16 * SS, cy - 26 * SS, sx + 16 * SS, cy + 26 * SS], radius=14 * SS, fill=(188, 36, 28, 255), outline=(238, 176, 108, 230), width=2 * SS)
    f_seal = find_serif_font(18 * SS)
    d.text((sx, cy - 11 * SS), "福", font=f_seal, fill=(255, 240, 212, 255), anchor="mm")
    d.text((sx, cy + 11 * SS), "州", font=f_seal, fill=(255, 240, 212, 255), anchor="mm")

    f_main = find_serif_font(56 * SS)
    d.text((cx + 18 * SS + 2, cy + 3), "十三水茶楼", font=f_main, fill=(16, 6, 2, 235), anchor="mm")
    d.text((cx + 18 * SS, cy - 1), "十三水茶楼", font=f_main, fill=(255, 234, 172, 255), anchor="mm")

    out = canvas.resize((560, 240), Image.Resampling.LANCZOS)
    out.save(OUT_STANDALONE / "lobby_emblem.webp", "WEBP", quality=94)
    print("[Lobby Assets] Saved lobby_emblem.webp", out.size)


def build_room_table_icon():
    SS = 2
    W, H = 300 * SS, 165 * SS
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    cx, cy = W // 2, H // 2 + 4 * SS
    # 4 mini leather chairs around oval table
    chair_col = (74, 44, 28, 245)
    gold_trim = (224, 182, 98, 235)
    d.rounded_rectangle([cx - 38 * SS, 10 * SS, cx + 38 * SS, 36 * SS], radius=10 * SS, fill=chair_col, outline=gold_trim, width=2 * SS)
    d.rounded_rectangle([cx - 38 * SS, H - 32 * SS, cx + 38 * SS, H - 8 * SS], radius=10 * SS, fill=chair_col, outline=gold_trim, width=2 * SS)
    d.ellipse([14 * SS, cy - 26 * SS, 52 * SS, cy + 26 * SS], fill=chair_col, outline=gold_trim, width=2 * SS)
    d.ellipse([W - 52 * SS, cy - 26 * SS, W - 14 * SS, cy + 26 * SS], fill=chair_col, outline=gold_trim, width=2 * SS)

    # Oval mahogany rim + emerald felt
    d.ellipse([34 * SS, 24 * SS, W - 34 * SS, H - 20 * SS], fill=(88, 48, 28, 255), outline=(238, 194, 106, 255), width=3 * SS)
    d.ellipse([48 * SS, 35 * SS, W - 48 * SS, H - 31 * SS], fill=(16, 86, 64, 255), outline=(212, 174, 92, 225), width=2 * SS)

    f_mid = find_serif_font(22 * SS)
    d.text((cx, cy), "十三水", font=f_mid, fill=(218, 198, 142, 185), anchor="mm")

    out = im.resize((300, 165), Image.Resampling.LANCZOS)
    out.save(OUT_STANDALONE / "room_table_icon.webp", "WEBP", quality=92)
    print("[Lobby Assets] Saved room_table_icon.webp", out.size)


def export_standalone_avatars():
    for cid in ("ajie", "sanfang", "laolin", "hero"):
        src = RAW_ATLAS / f"avatar_{cid}_normal.png"
        if src.exists():
            im = Image.open(src).convert("RGBA")
            im.save(OUT_AVATARS / f"avatar_{cid}.webp", "WEBP", quality=94)
    print("[Lobby Assets] Exported 4 standalone character avatars to public/assets/avatars/")


if __name__ == "__main__":
    build_lobby_emblem()
    build_room_table_icon()
    export_standalone_avatars()
