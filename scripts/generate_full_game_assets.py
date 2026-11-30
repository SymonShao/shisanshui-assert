#!/usr/bin/env python3
"""
Full Game UI, Rank Badges, Card-Back Skins, Stamps, and Shootout/Homerun VFX Generator
Expands the asset library with every sprite needed for a complete, playable Fuzhou Shisanshui Web Game:
  1. `modal_panel_frame.png` (Standalone 1160x740 ornate ebony-and-gold modal window frame)
  2. `card_back_gold.png` (240x336 Imperial Crimson-Gold alternate card back skin -> `cards_atlas`)
  3. Additional UI & Prop sprites (`game_ui_atlas`):
     - `btn_emerald_action.png`, `btn_crimson_danger.png`
     - `card_slot_highlight.png`, `card_slot_error.png`
     - `chip_purple_single.png`, `chip_red_single.png`, `chip_gold_single.png` (flying payout chips)
     - `stamp_ready.png` ("已理好"), `stamp_thinking.png` ("理牌中"), `stamp_winner.png` ("大赢家"), `stamp_daoshui.png` ("倒水")
     - `avatar_active_halo.png` (golden turn/showdown halo)
  4. Dedicated Hand-Rank Badges & Combat VFX sprites (`raw_assets/synthesized_vfx_badges/` -> `vfx_badges_atlas`):
     - 9 Standard Rank Badges: `rank_wulong`, `rank_pair`, `rank_twopair`, `rank_trips`, `rank_straight`,
       `rank_flush`, `rank_fullhouse`, `rank_quads`, `rank_straightflush`
     - 5 Special Hand Dragon Badges: `special_santonghua`, `special_sanshunzi`, `special_liuduiban`,
       `special_yitiaolong`, `special_qinglong`
     - Shootout ("打枪") & Homerun ("全垒打") VFX:
       `vfx_shoot_gun`, `vfx_muzzle_flash`, `vfx_bullet_hole`, `vfx_crosshair`,
       `vfx_homerun_banner`, `vfx_win_burst`, `vfx_spark_star`
"""
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_STANDALONE = ROOT / "raw_assets" / "synthesized_standalone"
OUT_UI_ATLAS = ROOT / "raw_assets" / "synthesized_atlas"
OUT_VFX_ATLAS = ROOT / "raw_assets" / "synthesized_vfx_badges"

OUT_STANDALONE.mkdir(parents=True, exist_ok=True)
OUT_UI_ATLAS.mkdir(parents=True, exist_ok=True)
OUT_VFX_ATLAS.mkdir(parents=True, exist_ok=True)


def find_cjk_font(size: int, bold: bool = True):
    for p in [
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
    ]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size, index=1 if bold and p.endswith(".ttc") else 0)
            except Exception:
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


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
    return find_cjk_font(size)


def generate_modal_frame():
    W, H = 1160, 740
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Soft ambient shadow
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([24, 26, W - 24, H - 18], radius=28, fill=(0, 0, 0, 210))
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    im = Image.alpha_composite(im, sh)

    # Rich dark rosewood-ebony gradient panel
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle([22, 20, W - 22, H - 22], radius=24, fill=255)

    top_glow = np.exp(-(((yy - 40.0) / 160.0) ** 2)) * np.exp(-(((xx - W * 0.5) / (W * 0.42)) ** 2))
    r = 28 + 26 * top_glow
    g = 18 + 16 * top_glow
    b = 13 + 9 * top_glow

    panel = Image.fromarray(np.dstack([
        np.clip(r, 0, 255).astype(np.uint8),
        np.clip(g, 0, 255).astype(np.uint8),
        np.clip(b, 0, 255).astype(np.uint8),
        (np.asarray(mask, dtype=np.float32) * 0.96).astype(np.uint8),
    ]), "RGBA")
    im = Image.alpha_composite(im, panel)

    d = ImageDraw.Draw(im)
    gold_bright = (232, 192, 112, 250)
    gold_mid = (168, 128, 64, 195)
    d.rounded_rectangle([22, 20, W - 22, H - 22], radius=24, outline=gold_bright, width=3)
    d.rounded_rectangle([32, 30, W - 32, H - 32], radius=18, outline=gold_mid, width=1)

    # Traditional Chinese auspicious corner fretwork (回纹角花)
    corners = [(38, 36, 1, 1), (W - 38, 36, -1, 1), (38, H - 36, 1, -1), (W - 38, H - 36, -1, -1)]
    for cx, cy, sx, sy in corners:
        d.line([(cx, cy), (cx + sx * 38, cy), (cx + sx * 38, cy + sy * 14), (cx + sx * 14, cy + sy * 14), (cx + sx * 14, cy + sy * 38), (cx, cy + sy * 38)], fill=gold_bright, width=2)

    # Top header ribbon bar
    d.rounded_rectangle([W // 2 - 210, 6, W // 2 + 210, 58], radius=24, fill=(46, 26, 16, 255), outline=gold_bright, width=3)
    im.save(OUT_STANDALONE / "modal_panel_frame.png")
    print("[Full Assets] Saved modal_panel_frame.png", im.size)


def generate_gold_card_back():
    SS = 2
    W, H = 240 * SS, 336 * SS
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    d.rounded_rectangle([2 * SS, 2 * SS, W - 2 * SS, H - 2 * SS], radius=15 * SS, fill=(250, 245, 236, 255), outline=(212, 192, 152, 255), width=2 * SS)
    pad = 12 * SS
    d.rounded_rectangle([pad, pad, W - pad, H - pad], radius=9 * SS, fill=(136, 28, 28, 255))

    c_gold = (242, 204, 122, 230)
    d.rounded_rectangle([pad + 5 * SS, pad + 5 * SS, W - pad - 5 * SS, H - pad - 5 * SS], radius=6 * SS, outline=c_gold, width=2 * SS)
    d.rounded_rectangle([pad + 11 * SS, pad + 11 * SS, W - pad - 11 * SS, H - pad - 11 * SS], radius=4 * SS, outline=(218, 168, 82, 170), width=SS)

    mcx, mcy = W // 2, H // 2
    d.ellipse([mcx - 54 * SS, mcy - 72 * SS, mcx + 54 * SS, mcy + 72 * SS], fill=(112, 20, 22, 225), outline=c_gold, width=2 * SS)
    for k in range(8):
        ang = math.radians(k * 45)
        px = mcx + 24 * SS * math.cos(ang)
        py = mcy + 30 * SS * math.sin(ang)
        d.ellipse([px - 15 * SS, py - 15 * SS, px + 15 * SS, py + 15 * SS], outline=(252, 222, 148, 215), width=2 * SS)
    d.ellipse([mcx - 18 * SS, mcy - 18 * SS, mcx + 18 * SS, mcy + 18 * SS], fill=(168, 42, 34, 255), outline=(255, 238, 178, 245), width=2 * SS)
    d.polygon([(mcx, mcy - 10 * SS), (mcx + 10 * SS, mcy), (mcx, mcy + 10 * SS), (mcx - 10 * SS, mcy)], fill=(255, 236, 168, 245))

    im.resize((240, 336), Image.Resampling.LANCZOS).save(OUT_UI_ATLAS / "card_back_gold.png")
    print("[Full Assets] Saved card_back_gold.png")


def make_pill_button(out_path: Path, top_rgb, bot_rgb, border_rgb, w=250, h=70):
    SS = 2
    bw, bh = w * SS, h * SS
    im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    yy = np.linspace(0, 1, bh, dtype=np.float32)[:, None]
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([6 * SS, 6 * SS, bw - 6 * SS, bh - 6 * SS], radius=28 * SS, fill=255)
    rgb = np.zeros((bh, bw, 4), dtype=np.uint8)
    for c in range(3):
        rgb[:, :, c] = np.clip(top_rgb[c] * (1 - yy) + bot_rgb[c] * yy, 0, 255).astype(np.uint8)
    rgb[:, :, 3] = np.asarray(mask)
    im = Image.alpha_composite(im, Image.fromarray(rgb, "RGBA"))

    sheen = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    sd.rounded_rectangle([10 * SS, 9 * SS, bw - 10 * SS, int(bh * 0.48)], radius=20 * SS, fill=(255, 255, 255, 42))
    sd.rounded_rectangle([6 * SS, 6 * SS, bw - 6 * SS, bh - 6 * SS], radius=28 * SS, outline=(*border_rgb, 238), width=2 * SS)
    im = Image.alpha_composite(im, sheen)
    im.resize((w, h), Image.Resampling.LANCZOS).save(out_path)


def generate_extra_ui_and_stamps():
    SS = 2
    # Action buttons
    make_pill_button(OUT_UI_ATLAS / "btn_emerald_action.png", (28, 118, 86), (14, 68, 49), (156, 232, 186))
    make_pill_button(OUT_UI_ATLAS / "btn_crimson_danger.png", (162, 42, 38), (96, 20, 18), (242, 176, 132))

    # Highlight & Error Card Slot Boxes (116x108)
    for name, fill_c, out_c in [
        ("card_slot_highlight.png", (22, 112, 78, 175), (255, 228, 132, 245)),
        ("card_slot_error.png", (128, 24, 24, 185), (255, 112, 96, 248)),
    ]:
        sl = Image.new("RGBA", (116 * SS, 108 * SS), (0, 0, 0, 0))
        ImageDraw.Draw(sl).rounded_rectangle([3 * SS, 3 * SS, 113 * SS, 105 * SS], radius=8 * SS, fill=fill_c, outline=out_c, width=3 * SS)
        sl.resize((116, 108), Image.Resampling.LANCZOS).save(OUT_UI_ATLAS / name)

    # Flying single payout chips (56x56)
    for cname, col in [("chip_purple_single.png", (98, 44, 152)), ("chip_red_single.png", (206, 42, 46)), ("chip_gold_single.png", (218, 158, 36))]:
        cw = 56 * SS
        ch_im = Image.new("RGBA", (cw, cw), (0, 0, 0, 0))
        cd = ImageDraw.Draw(ch_im)
        cd.ellipse([4 * SS, 4 * SS, cw - 4 * SS, cw - 4 * SS], fill=(*col, 255), outline=(255, 238, 178, 255), width=2 * SS)
        for deg in range(0, 360, 60):
            rad = math.radians(deg)
            px, py = cw * 0.5 + 20 * SS * math.cos(rad), cw * 0.5 + 20 * SS * math.sin(rad)
            cd.ellipse([px - 4 * SS, py - 4 * SS, px + 4 * SS, py + 4 * SS], fill=(252, 248, 240, 245))
        cd.ellipse([14 * SS, 14 * SS, cw - 14 * SS, cw - 14 * SS], fill=(col[0] + 22, col[1] + 22, min(255, col[2] + 22), 255), outline=(255, 232, 156, 245), width=2 * SS)
        ch_im.resize((56, 56), Image.Resampling.LANCZOS).save(OUT_UI_ATLAS / cname)

    # Status Jade/Gold Tags ("已理好", "理牌中", "大赢家", "倒水相公") - crisp vector emblems, zero missing emoji glyphs!
    stamps = [
        ("stamp_ready.png", "已理好", "check", (18, 92, 66, 238), (146, 236, 182, 248), (236, 255, 242, 255)),
        ("stamp_thinking.png", "理牌中", "dots", (58, 38, 18, 234), (228, 182, 96, 244), (255, 236, 188, 255)),
        ("stamp_winner.png", "大赢家", "crown", (156, 28, 24, 248), (255, 216, 108, 255), (255, 244, 198, 255)),
        ("stamp_daoshui.png", "倒水相公", "warn", (138, 22, 26, 245), (255, 132, 118, 252), (255, 228, 224, 255)),
    ]
    font_s = find_cjk_font(21 * SS, bold=True)
    for fname, label, icon_kind, bg_c, border_c, txt_c in stamps:
        sw, sh = 148 * SS, 44 * SS
        st = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        sd = ImageDraw.Draw(st)
        sd.rounded_rectangle([3 * SS, 3 * SS, sw - 3 * SS, sh - 3 * SS], radius=18 * SS, fill=bg_c, outline=border_c, width=2 * SS)
        ix, iy = 26 * SS, sh // 2
        if icon_kind == "check":
            sd.line([(ix - 7 * SS, iy), (ix - 2 * SS, iy + 6 * SS), (ix + 8 * SS, iy - 6 * SS)], fill=border_c, width=3 * SS)
        elif icon_kind == "dots":
            for dx in (-6, 0, 6):
                sd.ellipse([ix + dx * SS - 2 * SS, iy - 2 * SS, ix + dx * SS + 2 * SS, iy + 2 * SS], fill=border_c)
        elif icon_kind == "crown":
            sd.polygon([(ix - 8 * SS, iy + 6 * SS), (ix - 9 * SS, iy - 5 * SS), (ix - 3 * SS, iy + 1 * SS), (ix, iy - 7 * SS), (ix + 3 * SS, iy + 1 * SS), (ix + 9 * SS, iy - 5 * SS), (ix + 8 * SS, iy + 6 * SS)], fill=border_c)
        elif icon_kind == "warn":
            sd.polygon([(ix, iy - 8 * SS), (ix + 8 * SS, iy + 7 * SS), (ix - 8 * SS, iy + 7 * SS)], outline=border_c, width=2 * SS)
        sd.text((sw // 2 + 12 * SS, sh // 2 - 1 * SS), label, font=font_s, fill=txt_c, anchor="mm")
        st.resize((148, 44), Image.Resampling.LANCZOS).save(OUT_UI_ATLAS / fname)

    # Active Player Golden Halo (196x196)
    hw = 196
    halo = Image.new("RGBA", (hw, hw), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse([14, 14, hw - 14, hw - 14], outline=(255, 212, 88, 255), width=8)
    halo = halo.filter(ImageFilter.GaussianBlur(6))
    ImageDraw.Draw(halo).ellipse([16, 16, hw - 16, hw - 16], outline=(255, 245, 190, 235), width=2)
    halo.save(OUT_UI_ATLAS / "avatar_active_halo.png")
    print("[Full Assets] Saved extra UI buttons, slot states, flying chips, status stamps & avatar halo")


def generate_rank_badges():
    SS = 2
    # 9 Standard Hand Rank Badges (184x52)
    standard_ranks = [
        ("rank_wulong", "乌 龙", (52, 56, 64), (172, 178, 188), (232, 236, 242)),
        ("rank_pair", "一 对", (34, 68, 92), (138, 196, 235), (228, 245, 255)),
        ("rank_twopair", "两 对", (28, 86, 78), (132, 224, 198), (228, 255, 246)),
        ("rank_trips", "三 条", (76, 46, 116), (196, 152, 248), (245, 232, 255)),
        ("rank_straight", "顺 子", (98, 64, 22), (238, 188, 98), (255, 242, 205)),
        ("rank_flush", "同 花", (22, 88, 118), (112, 216, 252), (228, 250, 255)),
        ("rank_fullhouse", "葫 芦", (128, 46, 28), (248, 168, 108), (255, 238, 212)),
        ("rank_quads", "铁 支", (148, 24, 42), (255, 196, 98), (255, 244, 196)),
        ("rank_straightflush", "同花顺", (162, 22, 22), (255, 222, 112), (255, 248, 208)),
    ]
    f_std = find_serif_font(26 * SS)
    for key, text, bg_rgb, border_rgb, txt_rgb in standard_ranks:
        bw, bh = 176 * SS, 50 * SS
        im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        # Ornate ribbon plaque with diamond tips
        d.rounded_rectangle([12 * SS, 5 * SS, bw - 12 * SS, bh - 5 * SS], radius=18 * SS, fill=(*bg_rgb, 242), outline=(*border_rgb, 250), width=2 * SS)
        for dx in (12 * SS, bw - 12 * SS):
            d.polygon([(dx, bh // 2 - 7 * SS), (dx + 7 * SS, bh // 2), (dx, bh // 2 + 7 * SS), (dx - 7 * SS, bh // 2)], fill=(*border_rgb, 255))
        d.text((bw // 2 + SS, bh // 2 + SS), text, font=f_std, fill=(0, 0, 0, 185), anchor="mm")
        d.text((bw // 2, bh // 2 - SS), text, font=f_std, fill=(*txt_rgb, 255), anchor="mm")
        im.resize((176, 50), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / f"{key}.png")

    # All 13 Authentic Fujian Shisanshui Special Hand Dragon Scroll Badges (310x76)
    specials = [
        ("special_santonghua", "三同花 · +3水", (24, 84, 128)),
        ("special_sanshunzi", "三顺子 · +3水", (32, 98, 68)),
        ("special_liuduiban", "六对半 · +3水", (98, 38, 128)),
        ("special_wuduisantiao", "五对三条 · +6水", (86, 46, 136)),
        ("special_sitaosantiao", "四套三条 · +8水", (112, 52, 28)),
        ("special_couyise", "凑一色 · +10水", (28, 92, 98)),
        ("special_quanxiao", "全 小 · +10水", (38, 72, 128)),
        ("special_quanda", "全 大 · +10水", (138, 64, 22)),
        ("special_sanfentianxia", "三分天下 · +16水", (142, 28, 64)),
        ("special_santonghuashun", "三同花顺 · +18水", (152, 32, 38)),
        ("special_shierhuangzu", "十二皇族 · +24水", (146, 86, 18)),
        ("special_yitiaolong", "一条龙 · +26水", (158, 34, 24)),
        ("special_qinglong", "至尊清龙 · +52水", (178, 22, 28)),
    ]
    f_sp = find_serif_font(27 * SS)
    for key, text, core_rgb in specials:
        bw, bh = 310 * SS, 76 * SS
        im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        glow = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        ImageDraw.Draw(glow).rounded_rectangle([14 * SS, 10 * SS, bw - 14 * SS, bh - 10 * SS], radius=28 * SS, fill=(255, 196, 68, 155))
        glow = glow.filter(ImageFilter.GaussianBlur(6 * SS))
        im = Image.alpha_composite(im, glow)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([16 * SS, 12 * SS, bw - 16 * SS, bh - 12 * SS], radius=24 * SS, fill=(*core_rgb, 248), outline=(255, 228, 132, 255), width=3 * SS)
        d.rounded_rectangle([22 * SS, 18 * SS, bw - 22 * SS, bh - 18 * SS], radius=18 * SS, outline=(255, 242, 188, 140), width=SS)
        for sx in (38 * SS, bw - 38 * SS):
            sy = bh // 2
            d.polygon([(sx, sy - 8 * SS), (sx + 6 * SS, sy), (sx, sy + 8 * SS), (sx - 6 * SS, sy)], fill=(255, 232, 142, 245))
        d.text((bw // 2 + 2, bh // 2 + 2), text, font=f_sp, fill=(20, 6, 2, 220), anchor="mm")
        d.text((bw // 2, bh // 2 - 1), text, font=f_sp, fill=(255, 246, 204, 255), anchor="mm")
        im.resize((310, 76), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / f"{key}.png")

    print("[Full Assets] Generated 9 standard rank badges + 5 special hand badges")


def generate_combat_vfx():
    SS = 2

    # 1. `vfx_shoot_gun.png` (190x120 ornate golden flintlock/revolver pointing right for "打枪!" animation)
    gw, gh = 190 * SS, 120 * SS
    gun = Image.new("RGBA", (gw, gh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gun)
    # Walnut grip
    gd.polygon([(22 * SS, 98 * SS), (52 * SS, 98 * SS), (68 * SS, 56 * SS), (42 * SS, 48 * SS)], fill=(96, 48, 24, 255), outline=(232, 186, 96, 255), width=2 * SS)
    # Golden receiver & cylinder
    gd.rounded_rectangle([48 * SS, 34 * SS, 106 * SS, 66 * SS], radius=8 * SS, fill=(218, 168, 58, 255), outline=(255, 236, 164, 255), width=2 * SS)
    gd.rounded_rectangle([64 * SS, 38 * SS, 96 * SS, 60 * SS], radius=4 * SS, fill=(168, 122, 36, 255), outline=(255, 232, 152, 220), width=SS)
    # Gleaming golden octagonal barrel
    gd.rectangle([102 * SS, 36 * SS, 174 * SS, 52 * SS], fill=(242, 198, 84, 255), outline=(255, 244, 186, 255), width=2 * SS)
    gd.rectangle([102 * SS, 52 * SS, 158 * SS, 59 * SS], fill=(176, 132, 44, 255))
    # Hammer & trigger guard
    gd.polygon([(44 * SS, 36 * SS), (56 * SS, 22 * SS), (60 * SS, 36 * SS)], fill=(242, 198, 84, 255))
    gd.arc([56 * SS, 58 * SS, 84 * SS, 82 * SS], start=0, end=180, fill=(238, 192, 78, 255), width=3 * SS)
    gun.resize((190, 120), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / "vfx_shoot_gun.png")

    # 2. `vfx_muzzle_flash.png` (140x140 fiery golden star burst)
    mw = 140 * SS
    mf = Image.new("RGBA", (mw, mw), (0, 0, 0, 0))
    md = ImageDraw.Draw(mf)
    cx, cy = mw // 2, mw // 2
    pts = []
    for i in range(16):
        ang = math.radians(i * 22.5)
        rad = (62 if i % 2 == 0 else 24) * SS
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    md.polygon(pts, fill=(255, 186, 42, 235))
    mf = mf.filter(ImageFilter.GaussianBlur(3 * SS))
    md2 = ImageDraw.Draw(mf)
    pts_in = []
    for i in range(12):
        ang = math.radians(i * 30)
        rad = (38 if i % 2 == 0 else 14) * SS
        pts_in.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    md2.polygon(pts_in, fill=(255, 248, 208, 255))
    mf.resize((140, 140), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / "vfx_muzzle_flash.png")

    # 3. `vfx_bullet_hole.png` (110x110 dramatic dark impact crater with golden-amber shock cracks)
    bw = 110 * SS
    bh_im = Image.new("RGBA", (bw, bw), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bh_im)
    bc = bw // 2
    # Radial cracks
    crack_angles = [15, 58, 108, 152, 205, 254, 308]
    for deg in crack_angles:
        a = math.radians(deg)
        mid_x = bc + 24 * SS * math.cos(a + 0.12)
        mid_y = bc + 24 * SS * math.sin(a + 0.12)
        end_x = bc + 46 * SS * math.cos(a - 0.08)
        end_y = bc + 46 * SS * math.sin(a - 0.08)
        bd.line([(bc, bc), (mid_x, mid_y), (end_x, end_y)], fill=(255, 202, 92, 220), width=2 * SS)
        bd.line([(bc, bc), (mid_x, mid_y)], fill=(28, 16, 10, 245), width=3 * SS)
    bd.ellipse([bc - 16 * SS, bc - 16 * SS, bc + 16 * SS, bc + 16 * SS], fill=(18, 10, 8, 248), outline=(245, 184, 72, 235), width=2 * SS)
    bd.ellipse([bc - 9 * SS, bc - 9 * SS, bc + 9 * SS, bc + 9 * SS], fill=(6, 4, 4, 255))
    bh_im.resize((110, 110), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / "vfx_bullet_hole.png")

    # 4. `vfx_crosshair.png` (120x120 crimson-gold target reticle)
    cw = 120 * SS
    ch = Image.new("RGBA", (cw, cw), (0, 0, 0, 0))
    cd = ImageDraw.Draw(ch)
    cc = cw // 2
    cd.ellipse([14 * SS, 14 * SS, cw - 14 * SS, cw - 14 * SS], outline=(238, 52, 42, 235), width=3 * SS)
    cd.ellipse([28 * SS, 28 * SS, cw - 28 * SS, cw - 28 * SS], outline=(255, 208, 92, 215), width=2 * SS)
    for dx1, dy1, dx2, dy2 in [(-54, 0, -20, 0), (20, 0, 54, 0), (0, -54, 0, -20), (0, 20, 0, 54)]:
        cd.line([(cc + dx1 * SS, cc + dy1 * SS), (cc + dx2 * SS, cc + dy2 * SS)], fill=(255, 72, 58, 245), width=3 * SS)
    cd.ellipse([cc - 4 * SS, cc - 4 * SS, cc + 4 * SS, cc + 4 * SS], fill=(255, 224, 112, 255))
    ch.resize((120, 120), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / "vfx_crosshair.png")

    # 5. `vfx_homerun_banner.png` (560x130 grand "🔥 全垒打 · 通杀全场 🔥" crimson-gold banner)
    hw, hh = 560 * SS, 130 * SS
    hr = Image.new("RGBA", (hw, hh), (0, 0, 0, 0))
    hg = Image.new("RGBA", (hw, hh), (0, 0, 0, 0))
    ImageDraw.Draw(hg).rounded_rectangle([24 * SS, 20 * SS, hw - 24 * SS, hh - 20 * SS], radius=42 * SS, fill=(255, 168, 36, 185))
    hg = hg.filter(ImageFilter.GaussianBlur(10 * SS))
    hr = Image.alpha_composite(hr, hg)
    hd = ImageDraw.Draw(hr)
    hd.rounded_rectangle([28 * SS, 24 * SS, hw - 28 * SS, hh - 24 * SS], radius=38 * SS, fill=(168, 22, 22, 250), outline=(255, 224, 118, 255), width=4 * SS)
    hd.rounded_rectangle([36 * SS, 32 * SS, hw - 36 * SS, hh - 32 * SS], radius=30 * SS, outline=(255, 242, 182, 175), width=2 * SS)
    f_hr = find_serif_font(44 * SS)
    hd.text((hw // 2 + 3, hh // 2 + 3), "全垒打 · 通杀全场", font=f_hr, fill=(32, 4, 2, 235), anchor="mm")
    hd.text((hw // 2, hh // 2 - 2), "全垒打 · 通杀全场", font=f_hr, fill=(255, 244, 188, 255), anchor="mm")
    hr.resize((560, 130), Image.Resampling.LANCZOS).save(OUT_VFX_ATLAS / "vfx_homerun_banner.png")

    # 6. `vfx_win_burst.png` (260x260 golden sunburst rays) & `vfx_spark_star.png` (64x64 4-point star)
    rw = 260
    yy, xx = np.mgrid[0:rw, 0:rw].astype(np.float32)
    dx, dy = xx - rw * 0.5, yy - rw * 0.5
    dist = np.sqrt(dx ** 2 + dy ** 2) / (rw * 0.48)
    ang = np.arctan2(dy, dx)
    rays = 0.5 + 0.5 * np.cos(ang * 16.0)
    falloff = np.clip(1.0 - dist, 0.0, 1.0) ** 1.6
    burst_a = np.clip(falloff * (0.35 + 0.65 * rays), 0.0, 1.0)
    burst = np.dstack([
        np.full((rw, rw), 255, dtype=np.uint8),
        np.clip(215 + 40 * (1 - dist), 0, 255).astype(np.uint8),
        np.clip(95 + 120 * (1 - dist), 0, 255).astype(np.uint8),
        (burst_a * 220).astype(np.uint8),
    ])
    Image.fromarray(burst, "RGBA").save(OUT_VFX_ATLAS / "vfx_win_burst.png")

    sw = 64
    star = Image.new("RGBA", (sw, sw), (0, 0, 0, 0))
    sd = ImageDraw.Draw(star)
    sc = sw // 2
    sd.polygon([(sc, 2), (sc + 7, sc - 7), (sw - 2, sc), (sc + 7, sc + 7), (sc, sw - 2), (sc - 7, sc + 7), (2, sc), (sc - 7, sc - 7)], fill=(255, 245, 190, 255))
    star = star.filter(ImageFilter.GaussianBlur(1.2))
    star.save(OUT_VFX_ATLAS / "vfx_spark_star.png")
    print("[Full Assets] Saved shootout gun, muzzle flash, bullet hole, crosshair, homerun banner & sunburst VFX")


if __name__ == "__main__":
    generate_modal_frame()
    generate_gold_card_back()
    generate_extra_ui_and_stamps()
    generate_rank_badges()
    generate_combat_vfx()
