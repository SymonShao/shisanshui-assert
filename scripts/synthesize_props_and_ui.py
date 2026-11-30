#!/usr/bin/env python3
"""
High-Resolution PBR & Digital Painting Asset Synthesizer for Fuzhou Shisanshui
Generates photorealistic / semi-realistic 2.5D game props with unified 38° camera perspective
and top-center warm chandelier lighting (3800K) + right-side twilight cool rim bounce:
  1. poker_table.png       (1760x760 RGBA) - Carved walnut wood rim, brass inlay, emerald velvet felt, bamboo & Fuzhou pagoda watermarks
  2. bottom_console.png    (1920x185 RGBA) - Curved foreground mahogany console rail with golden trim & chandelier reflection
  3. chair_top.png         (460x230 RGBA)  - Front-view luxury espresso leather armchair backrest with brass frame
  4. chair_left.png        (390x260 RGBA)  - 3/4 left perspective leather armchair backrest
  5. chair_right.png       (390x260 RGBA)  - 3/4 right perspective leather armchair backrest with cool river rim light
  6. chips_cluster.png     (260x180 RGBA)  - 3D stacked ceramic poker chips (purple, red, magenta) with contact shadow
  7. card_back.png         (240x336 RGBA)  - Royal sapphire blue filigree Chinese playing card back
  8. title_plaque.png      (450x145 RGBA)  - Dark ebony cloud-scroll plaque with red "福州" seal & golden "十三水" calligraphy
  9. UI & VFX sprites      (buttons, crown, chip coin, tier laurel badge, card glow, curved drag arrow, pointer hand, dust particle)
"""
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

ROOT = Path(__file__).resolve().parent.parent
OUT_STANDALONE = ROOT / "raw_assets" / "synthesized_standalone"
OUT_ATLAS_SRC = ROOT / "raw_assets" / "synthesized_atlas"
OUT_STANDALONE.mkdir(parents=True, exist_ok=True)
OUT_ATLAS_SRC.mkdir(parents=True, exist_ok=True)


def find_cjk_font(size: int, bold: bool = True):
    candidates = [
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/Supplemental/Songti.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            try:
                idx = 1 if bold and p.endswith(".ttc") else 0
                return ImageFont.truetype(p, size, index=idx)
            except Exception:
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def find_serif_font(size: int):
    candidates = [
        "/System/Library/Fonts/Supplemental/Songti.ttc",
        "/System/Library/Fonts/Supplemental/STSong.ttf",
        "/System/Library/Fonts/PingFang.ttc",
    ]
    for p in candidates:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size, index=0)
            except Exception:
                pass
    return find_cjk_font(size)


def fbm_noise(h: int, w: int, scales=(64, 32, 16, 8), seed=42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    total_w = 0.0
    for i, sc in enumerate(scales):
        gh = max(2, h // sc + 2)
        gw = max(2, w // sc + 2)
        grid = rng.random((gh, gw), dtype=np.float32)
        im = Image.fromarray((grid * 255).astype(np.uint8), mode="L").resize((w, h), Image.Resampling.BICUBIC)
        weight = 0.5 ** i
        acc += (np.asarray(im, dtype=np.float32) / 255.0) * weight
        total_w += weight
    return acc / total_w


def generate_poker_table():
    W, H = 1820, 680
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = W * 0.5, H * 0.515

    # Perspective-foreshortened oval matching reference (sleeker vertical height & stronger foreshortening at top!)
    persp_scale = 1.0 + 0.16 * ((yy - cy) / (H * 0.5))
    nx = (xx - cx) / (W * 0.468 * persp_scale)
    ny = (yy - cy) / (H * 0.435)
    r = np.sqrt(nx ** 2 + ny ** 2 + 0.05 * (nx ** 2) * (ny ** 2))

    # Drop shadow underneath table
    ny_sh = (yy - (cy + 22)) / (H * 0.455)
    nx_sh = (xx - cx) / (W * 0.480 * persp_scale)
    r_sh = np.sqrt(nx_sh ** 2 + ny_sh ** 2)
    shadow_alpha = np.clip((1.05 - r_sh) / 0.11, 0.0, 1.0) ** 1.8 * 0.68

    # Outer wood skirt/bevel: thickness on lower front edge
    skirt_offset_y = (yy - (cy + 18)) / (H * 0.438)
    r_skirt = np.sqrt(nx ** 2 + skirt_offset_y ** 2 + 0.05 * (nx ** 2) * (skirt_offset_y ** 2))
    in_top = r <= 1.0

    # Sleeker wooden rim matching reference (0.882 .. 1.000 instead of bulky 0.845..1.000!)
    wood_grain = fbm_noise(H, W, scales=(96, 48, 16, 4), seed=101)
    angle = np.arctan2(ny, nx)
    ring_grain = 0.5 + 0.5 * np.sin(r * 155.0 + wood_grain * 7.5 + np.sin(angle * 4) * 1.5)

    u_rail = np.clip((r - 0.941) / 0.059, -1.0, 1.0)
    nz_rail = np.sqrt(np.clip(1.0 - u_rail ** 2, 0.05, 1.0))
    nr_rail = u_rail
    norm_x = nr_rail * np.cos(angle)
    norm_y = nr_rail * np.sin(angle)

    # Key light: Top-center warm chandelier (lx=0, ly=-0.42, lz=0.91)
    lx, ly, lz = 0.0, -0.42, 0.907
    ndotl = np.clip(norm_x * lx + norm_y * ly + nz_rail * lz, 0.0, 1.0)
    # Halfway vector for glossy lacquer specular (view = (0, 0.55, 0.83))
    hx, hy, hz = 0.0, 0.08, 0.996
    ndoth = np.clip(norm_x * hx + norm_y * hy + nz_rail * hz, 0.0, 1.0)
    spec_broad = (ndoth ** 18) * 0.55
    spec_sharp = (ndoth ** 85) * 0.65

    # Warm chandelier hotspot strongest at top center & bottom center of rail
    center_x_falloff = np.exp(-((nx * 1.35) ** 2))
    warm_hotspot = (spec_broad + spec_sharp) * (0.45 + 0.85 * center_x_falloff)
    # Cool river rim bounce on far right edge
    cool_rim = np.clip(nx - 0.55, 0.0, 1.0) * np.clip(u_rail, 0.0, 1.0) * 0.35

    # Base mahogany/walnut wood color (rich darker antique walnut matching reference)
    wood_r = (58 + 30 * ring_grain + 42 * ndotl) + warm_hotspot * 175 + cool_rim * 38
    wood_g = (31 + 16 * ring_grain + 23 * ndotl) + warm_hotspot * 124 + cool_rim * 58
    wood_b = (18 + 9 * ring_grain + 12 * ndotl) + warm_hotspot * 64 + cool_rim * 95

    # Lower 3D wooden skirt under front edge
    skirt_shade = np.clip(1.0 - np.abs(nx) * 0.65, 0.25, 1.0)
    skirt_r = (38 + 24 * ring_grain) * skirt_shade + center_x_falloff * 28
    skirt_g = (19 + 13 * ring_grain) * skirt_shade + center_x_falloff * 16
    skirt_b = (11 + 7 * ring_grain) * skirt_shade + center_x_falloff * 8

    # Brass gold inlay ring (0.871 .. 0.884)
    u_gold = np.clip((r - 0.8775) / 0.0065, -1.0, 1.0)
    gold_bevel = np.sqrt(np.clip(1.0 - u_gold ** 2, 0.0, 1.0))
    gold_gleam = 0.55 + 0.45 * np.cos(angle * 2.0 + 0.6) + 0.5 * center_x_falloff
    gold_r = np.clip(185 * gold_bevel * gold_gleam + 55, 110, 255)
    gold_g = np.clip(142 * gold_bevel * gold_gleam + 38, 80, 232)
    gold_b = np.clip(64 * gold_bevel * gold_gleam + 15, 30, 145)

    # Emerald velvet felt tabletop
    felt_micro = fbm_noise(H, W, scales=(16, 8, 4, 2), seed=202)
    spot_dist = np.sqrt(((xx - cx) / (W * 0.30)) ** 2 + ((yy - (cy - 34)) / (H * 0.27)) ** 2)
    spot = np.clip(1.0 - spot_dist * 0.78, 0.0, 1.0) ** 1.35
    inner_ao = np.clip((0.865 - r) / 0.052, 0.28, 1.0) ** 0.75

    felt_r = (11 + 22 * spot + 7 * felt_micro) * inner_ao
    felt_g = (66 + 52 * spot + 14 * felt_micro) * inner_ao
    felt_b = (50 + 36 * spot + 10 * felt_micro) * inner_ao

    # Assemble RGBA image
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    alpha = np.zeros((H, W), dtype=np.float32)

    # 1. Shadow layer
    alpha = np.maximum(alpha, shadow_alpha)

    # 2. Skirt layer
    mask_skirt = np.clip((1.005 - r_skirt) / 0.006, 0.0, 1.0) * (yy > cy)
    for c, ch in enumerate((skirt_r, skirt_g, skirt_b)):
        rgb[:, :, c] = rgb[:, :, c] * (1 - mask_skirt) + ch * mask_skirt
    alpha = np.maximum(alpha, mask_skirt)

    # 3. Top surface smooth AA mask
    aa_top = np.clip((1.002 - r) / 0.004, 0.0, 1.0)
    surf_r = felt_r.copy()
    surf_g = felt_g.copy()
    surf_b = felt_b.copy()

    # Dark inner recess groove (0.858 .. 0.872)
    m_groove = np.clip((r - 0.856) / 0.005, 0.0, 1.0) * np.clip((0.874 - r) / 0.004, 0.0, 1.0)
    surf_r = surf_r * (1 - m_groove) + 6 * m_groove
    surf_g = surf_g * (1 - m_groove) + 26 * m_groove
    surf_b = surf_b * (1 - m_groove) + 19 * m_groove

    # Wood rail (r >= 0.882)
    m_wood = np.clip((r - 0.881) / 0.004, 0.0, 1.0)
    surf_r = surf_r * (1 - m_wood) + wood_r * m_wood
    surf_g = surf_g * (1 - m_wood) + wood_g * m_wood
    surf_b = surf_b * (1 - m_wood) + wood_b * m_wood

    # Gold brass inner ring (0.871 .. 0.884) + subtle outer accent
    m_gold_in = np.clip((r - 0.870) / 0.003, 0.0, 1.0) * np.clip((0.885 - r) / 0.003, 0.0, 1.0)
    m_gold_out = np.clip((r - 0.987) / 0.003, 0.0, 1.0) * np.clip((0.996 - r) / 0.003, 0.0, 1.0) * 0.72
    m_gold = np.clip(m_gold_in + m_gold_out, 0.0, 1.0)

    surf_r = surf_r * (1 - m_gold) + gold_r * m_gold
    surf_g = surf_g * (1 - m_gold) + gold_g * m_gold
    surf_b = surf_b * (1 - m_gold) + gold_b * m_gold

    for c, ch in enumerate((surf_r, surf_g, surf_b)):
        rgb[:, :, c] = rgb[:, :, c] * (1 - aa_top) + np.clip(ch, 0, 255) * aa_top
    alpha = np.maximum(alpha, aa_top)

    rgba = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), np.clip(alpha * 255, 0, 255).astype(np.uint8)])
    img = Image.fromarray(rgba, mode="RGBA")

    # Add subtle artistic felt motifs: Bamboo leaves (left) & Fuzhou White Pagoda + Minjiang waves (right) + Center Cartouche
    motif = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    md = ImageDraw.Draw(motif)

    # Left bamboo branches (adjusted to sleek 680-tall felt)
    bamboo_color = (6, 42, 31, 98)
    md.line([(280, 385), (465, 255), (610, 195)], fill=bamboo_color, width=5)
    md.line([(325, 410), (515, 315), (665, 275)], fill=bamboo_color, width=4)
    leaves = [
        [(425, 282), (400, 232), (438, 250)],
        [(462, 260), (508, 212), (492, 252)],
        [(522, 232), (572, 195), (550, 234)],
        [(482, 332), (538, 298), (522, 336)],
        [(385, 315), (342, 278), (384, 292)],
        [(562, 300), (620, 275), (595, 308)],
        [(350, 368), (302, 338), (345, 348)],
    ]
    for lf in leaves:
        md.polygon(lf, fill=(8, 48, 35, 92))

    # Right Fuzhou Pagoda & classical pavilion silhouette
    pagoda_col = (158, 198, 162, 82)
    px, py = 1235, 286
    md.polygon([(px - 5, py - 88), (px + 5, py - 88), (px, py - 106)], fill=pagoda_col)
    for tier in range(7):
        tw = 11 + tier * 3.4
        ty = py - 84 + tier * 12
        md.rectangle([px - tw * 0.68, ty, px + tw * 0.68, ty + 8], fill=pagoda_col)
        md.polygon(
            [(px - tw - 5, ty + 4), (px + tw + 5, ty + 4), (px + tw * 0.7, ty - 2), (px - tw * 0.7, ty - 2)],
            fill=pagoda_col,
        )
    for rx, rw, rh in [(1155, 36, 20), (1192, 32, 24), (1282, 40, 18)]:
        md.rectangle([rx - rw // 2, py - rh, rx + rw // 2, py + 4], fill=(140, 182, 148, 65))
        md.polygon([(rx - rw // 2 - 8, py - rh + 2), (rx, py - rh - 11), (rx + rw // 2 + 8, py - rh + 2)], fill=pagoda_col)
    for wy, wx1, wx2 in [(292, 640, 1360), (300, 700, 1330)]:
        md.line([(wx1, wy), (wx2, wy)], fill=(152, 195, 158, 52), width=2)

    # Center "十三水" gold filigree cartouche frame on felt
    cart_col = (212, 185, 118, 178)
    cx_f, cy_f = W // 2, 248
    md.rounded_rectangle([cx_f - 150, cy_f - 36, cx_f + 150, cy_f + 36], radius=32, outline=cart_col, width=3)
    md.rounded_rectangle([cx_f - 141, cy_f - 29, cx_f + 141, cy_f + 29], radius=25, outline=(212, 185, 118, 95), width=1)
    for dx in (-128, 128):
        md.polygon([(cx_f + dx, cy_f - 6), (cx_f + dx + 6, cy_f), (cx_f + dx, cy_f + 6), (cx_f + dx - 6, cy_f)], fill=cart_col)
    font_table = find_serif_font(44)
    md.text((cx_f, cy_f - 2), "十三水", font=font_table, fill=(224, 202, 142, 205), anchor="mm")

    # Outer golden play-zone boundary outline
    poly_pts = []
    top_y, bot_y = 304, 588
    top_hw, bot_hw = 510, 665
    steps = 24
    # Top-left corner arc
    for i in range(steps + 1):
        a = math.pi + (math.pi * 0.5) * (i / steps)
        poly_pts.append((cx_f - top_hw + 55 + 55 * math.cos(a), top_y + 55 + 55 * math.sin(a)))
    # Top-right corner arc
    for i in range(steps + 1):
        a = -math.pi * 0.5 + (math.pi * 0.5) * (i / steps)
        poly_pts.append((cx_f + top_hw - 55 + 55 * math.cos(a), top_y + 55 + 55 * math.sin(a)))
    # Bottom-right corner arc
    for i in range(steps + 1):
        a = 0 + (math.pi * 0.5) * (i / steps)
        poly_pts.append((cx_f + bot_hw - 55 + 55 * math.cos(a), bot_y - 55 + 55 * math.sin(a)))
    # Bottom-left corner arc
    for i in range(steps + 1):
        a = math.pi * 0.5 + (math.pi * 0.5) * (i / steps)
        poly_pts.append((cx_f - bot_hw + 55 + 55 * math.cos(a), bot_y - 55 + 55 * math.sin(a)))
    md.polygon(poly_pts, fill=(8, 44, 33, 52), outline=(196, 168, 98, 130), width=2)

    img = Image.alpha_composite(img, motif)
    img.save(OUT_STANDALONE / "poker_table.png")
    print("[Synthesizer] Saved poker_table.png", img.size)


def generate_bottom_console():
    W, H = 1920, 195
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx - W * 0.5) / (W * 0.5)
    # Gentle arch highest in center (y_top = 24 at center, curving down to 78 at screen edges)
    arch_y = 24.0 + 54.0 * (nx ** 2)

    # Soft shadow above the console edge
    shadow = np.clip(1.0 - np.abs(yy - (arch_y - 4.0)) / 18.0, 0.0, 1.0) * (yy < arch_y) * 0.55
    mask = np.clip((yy - arch_y + 1.5) / 2.5, 0.0, 1.0)

    grain = fbm_noise(H, W, scales=(128, 64, 16, 4), seed=303)
    streaks = 0.5 + 0.5 * np.sin((yy - arch_y * 0.6) * 0.28 + grain * 5.0)

    # Warm spotlight reflection at center bottom (matching reference golden glow under confirm button)
    glow_center = np.exp(-(((xx - W * 0.55) / (W * 0.28)) ** 2)) * np.exp(-(((yy - 70.0) / 85.0) ** 2))
    edge_bevel = np.exp(-(((yy - (arch_y + 8.0)) / 10.0) ** 2))

    r = 56 + 28 * streaks + 72 * glow_center + 48 * edge_bevel
    g = 33 + 17 * streaks + 46 * glow_center + 30 * edge_bevel
    b = 20 + 10 * streaks + 18 * glow_center + 14 * edge_bevel

    # Inlaid bright golden brass strip along arch_y + 3..7
    gold_band = np.exp(-(((yy - (arch_y + 4.2)) / 2.2) ** 2))
    gold_sheen = 0.65 + 0.35 * np.exp(-((nx * 1.4) ** 2))
    r = r * (1 - gold_band) + (242 * gold_sheen) * gold_band
    g = g * (1 - gold_band) + (194 * gold_sheen) * gold_band
    b = b * (1 - gold_band) + (102 * gold_sheen) * gold_band

    # Secondary subtle inner gold pinstripe on console deck
    inner_line_y = 58.0 + 95.0 * (nx ** 2)
    inner_band = np.exp(-(((yy - inner_line_y) / 1.4) ** 2)) * 0.55
    r = r * (1 - inner_band) + 215 * inner_band
    g = g * (1 - inner_band) + 166 * inner_band
    b = b * (1 - inner_band) + 84 * inner_band

    rgb = np.zeros((H, W, 3), dtype=np.float32)
    for c, ch in enumerate((r, g, b)):
        rgb[:, :, c] = np.clip(ch, 0, 255) * mask
    alpha = np.clip(mask + shadow * (1 - mask), 0.0, 1.0)

    rgba = np.dstack([rgb.astype(np.uint8), (alpha * 255).astype(np.uint8)])
    im = Image.fromarray(rgba, mode="RGBA")
    im.save(OUT_STANDALONE / "bottom_console.png")
    print("[Synthesizer] Saved bottom_console.png", im.size)


def generate_chairs():
    # 1. Top Front-Facing Luxury Leather Chair Backrest (460x230)
    W, H = 460, 230
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx - W * 0.5) / (W * 0.44)
    # Chair back narrows slightly toward top, curved crest
    taper = 1.0 - 0.14 * ((H - yy) / H)
    nx_t = nx / np.clip(taper, 0.7, 1.2)
    crest_y = 28.0 + 34.0 * (nx_t ** 2)
    bot_y = H - 10.0

    inside = (np.abs(nx_t) <= 1.0) & (yy >= crest_y) & (yy <= bot_y)
    dist_side = (1.0 - np.abs(nx_t)) * (W * 0.44)
    dist_top = yy - crest_y
    dist_edge = np.minimum(dist_side, dist_top)
    mask = np.clip(dist_edge / 2.5, 0.0, 1.0) * np.clip((bot_y - yy) / 6.0, 0.0, 1.0)

    leather_tex = fbm_noise(H, W, scales=(16, 8, 4), seed=404)
    # Cushion puff normal
    puff_z = np.clip(dist_edge / 42.0, 0.0, 1.0) ** 0.6
    top_light = np.exp(-((dist_top - 10.0) / 18.0) ** 2) * np.exp(-(nx_t ** 2) * 0.8)

    # Outer wooden & gold frame along dist_edge < 14
    frame_band = np.clip((15.0 - dist_edge) / 2.5, 0.0, 1.0) * (dist_edge >= 0)
    gold_trim = np.exp(-(((dist_edge - 6.5) / 2.4) ** 2))

    # Rich espresso brown leather
    lr = 58 + 34 * puff_z + 10 * leather_tex + 95 * top_light
    lg = 35 + 20 * puff_z + 6 * leather_tex + 66 * top_light
    lb = 25 + 14 * puff_z + 4 * leather_tex + 42 * top_light

    # Frame dark walnut + bright brass trim
    lr = lr * (1 - frame_band) + (44 + 65 * top_light) * frame_band
    lg = lg * (1 - frame_band) + (25 + 42 * top_light) * frame_band
    lb = lb * (1 - frame_band) + (16 + 22 * top_light) * frame_band

    lr = lr * (1 - gold_trim) + (232 + 22 * top_light) * gold_trim
    lg = lg * (1 - gold_trim) + (184 + 28 * top_light) * gold_trim
    lb = lb * (1 - gold_trim) + (96 + 20 * top_light) * gold_trim

    rgba_top = np.dstack([
        np.clip(lr, 0, 255).astype(np.uint8),
        np.clip(lg, 0, 255).astype(np.uint8),
        np.clip(lb, 0, 255).astype(np.uint8),
        np.clip(mask * 255, 0, 255).astype(np.uint8),
    ])
    Image.fromarray(rgba_top, "RGBA").save(OUT_ATLAS_SRC / "chair_top.png")

    # 2. Angled Side Chairs (chair_left & chair_right, 400x270) with rounded plush armrests
    SW, SH = 400, 270
    yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32)
    ang = math.radians(-24.0)
    ux = (xx - SW * 0.48) * math.cos(ang) - (yy - SH * 0.58) * math.sin(ang)
    uy = (xx - SW * 0.48) * math.sin(ang) + (yy - SH * 0.58) * math.cos(ang)

    # Smooth rounded dome arch distance (super-ellipse top cap for organic luxury leather backrest)
    rx_c, ry_c = 152.0, 96.0
    dom_d = np.sqrt((ux / rx_c) ** 2 + ((uy - 18.0) / ry_c) ** 2)
    sdist_edge = (1.0 - dom_d) * 115.0
    smask = np.clip(sdist_edge / 2.5, 0.0, 1.0) * np.clip((88.0 - uy) / 8.0, 0.0, 1.0) * (dom_d <= 1.02)

    stex = fbm_noise(SH, SW, scales=(16, 8, 4), seed=505)
    spuff = np.clip(sdist_edge / 36.0, 0.0, 1.0) ** 0.65
    stop_light = np.exp(-((sdist_edge - 12.0) / 16.0) ** 2) * (uy < 15.0) * np.exp(-((ux / 135.0) ** 2) * 0.7)
    sframe = np.clip((15.0 - sdist_edge) / 2.5, 0.0, 1.0)
    sgold = np.exp(-(((sdist_edge - 6.5) / 2.3) ** 2))

    slr = 56 + 34 * spuff + 9 * stex + 92 * stop_light
    slg = 33 + 20 * spuff + 5 * stex + 62 * stop_light
    slb = 24 + 14 * spuff + 4 * stex + 40 * stop_light

    slr = slr * (1 - sframe) + (42 + 60 * stop_light) * sframe
    slg = slg * (1 - sframe) + (24 + 38 * stop_light) * sframe
    slb = slb * (1 - sframe) + (15 + 20 * stop_light) * sframe

    slr = slr * (1 - sgold) + (234 + 20 * stop_light) * sgold
    slg = slg * (1 - sgold) + (186 + 24 * stop_light) * sgold
    slb = slb * (1 - sgold) + (96 + 18 * stop_light) * sgold

    chair_left_img = Image.fromarray(np.dstack([
        np.clip(slr, 0, 255).astype(np.uint8),
        np.clip(slg, 0, 255).astype(np.uint8),
        np.clip(slb, 0, 255).astype(np.uint8),
        np.clip(smask * 255, 0, 255).astype(np.uint8),
    ]), "RGBA")
    chair_left_img.save(OUT_ATLAS_SRC / "chair_left.png")

    # Right chair: geometrically mirrored perspective + subtle cool blue river twilight rim reflection on outer right edge
    chair_right_arr = np.array(chair_left_img.transpose(Image.Transpose.FLIP_LEFT_RIGHT), dtype=np.float32)
    rx_norm = np.linspace(0.0, 1.0, SW, dtype=np.float32)[None, :]
    cool_bounce = (rx_norm ** 3) * (chair_right_arr[:, :, 3] / 255.0) * 28.0
    chair_right_arr[:, :, 0] = np.clip(chair_right_arr[:, :, 0] + cool_bounce * 0.45, 0, 255)
    chair_right_arr[:, :, 1] = np.clip(chair_right_arr[:, :, 1] + cool_bounce * 0.75, 0, 255)
    chair_right_arr[:, :, 2] = np.clip(chair_right_arr[:, :, 2] + cool_bounce * 1.35, 0, 255)
    Image.fromarray(chair_right_arr.astype(np.uint8), "RGBA").save(OUT_ATLAS_SRC / "chair_right.png")
    print("[Synthesizer] Saved chair_top.png, chair_left.png, chair_right.png")


def draw_single_chip(draw: ImageDraw.ImageDraw, cx: float, cy: float, rx: float, ry: float, thickness: float, base_rgb, stripe_rgb=(244, 240, 234)):
    r0, g0, b0 = base_rgb
    # Cylinder side wall
    draw.ellipse([cx - rx, cy - ry + thickness, cx + rx, cy + ry + thickness], fill=(int(r0 * 0.52), int(g0 * 0.52), int(b0 * 0.55), 255))
    draw.rectangle([cx - rx, cy, cx + rx, cy + thickness], fill=(int(r0 * 0.58), int(g0 * 0.58), int(b0 * 0.62), 255))
    # Edge vertical white casino stripes along front rim
    for deg in (-145, -105, -65, -25, 15, 55, 100, 145):
        rad = math.radians(deg)
        if math.sin(rad) > -0.15:  # visible front edge
            sx1 = cx + rx * math.cos(rad - 0.11)
            sx2 = cx + rx * math.cos(rad + 0.11)
            sy1 = cy + ry * math.sin(rad - 0.11)
            sy2 = cy + ry * math.sin(rad + 0.11)
            draw.polygon(
                [(sx1, sy1), (sx2, sy2), (sx2, sy2 + thickness), (sx1, sy1 + thickness)],
                fill=(stripe_rgb[0] - 28, stripe_rgb[1] - 28, stripe_rgb[2] - 24, 255),
            )
    # Top face
    draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(r0, g0, b0, 255), outline=(min(255, r0 + 48), min(255, g0 + 48), min(255, b0 + 48), 255), width=1)
    # Top radial white stripes
    for deg in range(0, 360, 60):
        for sub in (-8, 8):
            a1 = math.radians(deg + sub - 5)
            a2 = math.radians(deg + sub + 5)
            pts = [
                (cx + rx * 0.68 * math.cos(a1), cy + ry * 0.68 * math.sin(a1)),
                (cx + rx * 0.97 * math.cos(a1), cy + ry * 0.97 * math.sin(a1)),
                (cx + rx * 0.97 * math.cos(a2), cy + ry * 0.97 * math.sin(a2)),
                (cx + rx * 0.68 * math.cos(a2), cy + ry * 0.68 * math.sin(a2)),
            ]
            draw.polygon(pts, fill=(*stripe_rgb, 245))
    # Inner golden brass ring & glossy center medallion
    draw.ellipse([cx - rx * 0.62, cy - ry * 0.62, cx + rx * 0.62, cy + ry * 0.62], fill=(int(r0 * 0.88), int(g0 * 0.88), int(b0 * 0.90), 255), outline=(235, 198, 118, 235), width=2)
    draw.ellipse([cx - rx * 0.42, cy - ry * 0.42, cx + rx * 0.42, cy + ry * 0.42], fill=(246, 236, 218, 235))
    draw.ellipse([cx - rx * 0.28, cy - ry * 0.28, cx + rx * 0.28, cy + ry * 0.28], fill=(r0, g0, b0, 225))


def generate_chips_cluster():
    # Render 2x supersampled then Lanczos downsample for razor-sharp anti-aliasing
    SS = 2
    W, H = 280 * SS, 185 * SS
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Soft contact shadows on felt
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([32 * SS, 112 * SS, 128 * SS, 166 * SS], fill=(0, 12, 8, 155))
    sd.ellipse([96 * SS, 92 * SS, 186 * SS, 145 * SS], fill=(0, 12, 8, 145))
    sd.ellipse([152 * SS, 110 * SS, 250 * SS, 166 * SS], fill=(0, 12, 8, 155))
    sh = sh.filter(ImageFilter.GaussianBlur(8 * SS))
    canvas = Image.alpha_composite(canvas, sh)

    d = ImageDraw.Draw(canvas)
    rx, ry, th = 39 * SS, 22 * SS, 7.5 * SS

    # Back-center stack: Crimson Red (6 chips)
    for i in range(6):
        jx = (141 + (i % 2 - 0.5) * 1.4) * SS
        jy = (106 - i * 7.2) * SS
        draw_single_chip(d, jx, jy, rx, ry, th, (198, 38, 44))

    # Front-left stack: Royal Deep Purple (6 chips)
    for i in range(6):
        jx = (82 + ((i + 1) % 2 - 0.5) * 1.6) * SS
        jy = (126 - i * 7.2) * SS
        draw_single_chip(d, jx, jy, rx, ry, th, (88, 38, 138))

    # Front-right stack: Magenta-Plum (6 chips)
    for i in range(6):
        jx = (198 + (i % 2 - 0.5) * 1.5) * SS
        jy = (125 - i * 7.2) * SS
        draw_single_chip(d, jx, jy, rx, ry, th, (148, 36, 112))

    out = canvas.resize((280, 185), Image.Resampling.LANCZOS)
    out.save(OUT_ATLAS_SRC / "chips_cluster.png")
    print("[Synthesizer] Saved chips_cluster.png", out.size)


def generate_card_back():
    SS = 2
    W, H = 240 * SS, 336 * SS
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Outer ivory-white card border
    d.rounded_rectangle([2 * SS, 2 * SS, W - 2 * SS, H - 2 * SS], radius=15 * SS, fill=(248, 246, 242, 255), outline=(202, 198, 190, 255), width=2 * SS)
    # Royal sapphire blue background panel
    pad = 12 * SS
    d.rounded_rectangle([pad, pad, W - pad, H - pad], radius=9 * SS, fill=(42, 78, 146, 255))

    # Subtle diagonal lattice background inside blue panel
    pat = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pat)
    step = 18 * SS
    for k in range(-H, W + H, step):
        pd.line([(k, pad), (k + H, H - pad)], fill=(76, 116, 188, 52), width=SS)
        pd.line([(k, H - pad), (k + H, pad)], fill=(76, 116, 188, 52), width=SS)
    # Mask lattice to blue inner rectangle
    mask_inner = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask_inner).rounded_rectangle([pad + 6 * SS, pad + 6 * SS, W - pad - 6 * SS, H - pad - 6 * SS], radius=6 * SS, fill=255)
    im.paste(pat, (0, 0), mask_inner)

    d = ImageDraw.Draw(im)
    # Classical double silver-blue frame & corner fretwork
    c_line = (168, 198, 242, 225)
    d.rounded_rectangle([pad + 5 * SS, pad + 5 * SS, W - pad - 5 * SS, H - pad - 5 * SS], radius=6 * SS, outline=c_line, width=2 * SS)
    d.rounded_rectangle([pad + 11 * SS, pad + 11 * SS, W - pad - 11 * SS, H - pad - 11 * SS], radius=4 * SS, outline=(140, 178, 232, 165), width=SS)

    # Corner floral knots
    for cx, cy in [(pad + 22 * SS, pad + 22 * SS), (W - pad - 22 * SS, pad + 22 * SS), (pad + 22 * SS, H - pad - 22 * SS), (W - pad - 22 * SS, H - pad - 22 * SS)]:
        d.ellipse([cx - 8 * SS, cy - 8 * SS, cx + 8 * SS, cy + 8 * SS], outline=c_line, width=2 * SS)
        d.ellipse([cx - 3 * SS, cy - 3 * SS, cx + 3 * SS, cy + 3 * SS], fill=c_line)

    # Center ornate 8-petal floral medallion (matching reference blue card backs)
    mcx, mcy = W // 2, H // 2
    d.ellipse([mcx - 54 * SS, mcy - 72 * SS, mcx + 54 * SS, mcy + 72 * SS], fill=(34, 66, 130, 215), outline=c_line, width=2 * SS)
    for k in range(8):
        ang = math.radians(k * 45)
        px = mcx + 24 * SS * math.cos(ang)
        py = mcy + 30 * SS * math.sin(ang)
        d.ellipse([px - 15 * SS, py - 15 * SS, px + 15 * SS, py + 15 * SS], outline=(188, 214, 250, 210), width=2 * SS)
    d.ellipse([mcx - 18 * SS, mcy - 18 * SS, mcx + 18 * SS, mcy + 18 * SS], fill=(56, 98, 174, 255), outline=(218, 234, 255, 240), width=2 * SS)
    d.polygon([(mcx, mcy - 10 * SS), (mcx + 10 * SS, mcy), (mcx, mcy + 10 * SS), (mcx - 10 * SS, mcy)], fill=(224, 238, 255, 240))

    out = im.resize((240, 336), Image.Resampling.LANCZOS)
    out.save(OUT_ATLAS_SRC / "card_back.png")
    print("[Synthesizer] Saved card_back.png", out.size)


def generate_title_plaque():
    SS = 2
    W, H = 430 * SS, 136 * SS
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Drop shadow
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle([18 * SS, 20 * SS, 395 * SS, 118 * SS], radius=38 * SS, fill=(0, 0, 0, 175))
    sh = sh.filter(ImageFilter.GaussianBlur(7 * SS))
    im = Image.alpha_composite(im, sh)

    d = ImageDraw.Draw(im)
    # Ornate cloud lobes on left & right ends
    ebony = (38, 23, 16, 248)
    gold_out = (218, 176, 102, 255)
    gold_in = (165, 126, 68, 210)

    # Cloud ears
    for ex, ey, er in [(36 * SS, 68 * SS, 26 * SS), (384 * SS, 68 * SS, 26 * SS), (62 * SS, 34 * SS, 22 * SS), (358 * SS, 34 * SS, 22 * SS), (62 * SS, 100 * SS, 22 * SS), (358 * SS, 100 * SS, 22 * SS)]:
        d.ellipse([ex - er, ey - er, ex + er, ey + er], fill=ebony, outline=gold_out, width=3 * SS)

    # Main carved plaque body
    d.rounded_rectangle([38 * SS, 20 * SS, 382 * SS, 114 * SS], radius=32 * SS, fill=ebony, outline=gold_out, width=3 * SS)
    d.rounded_rectangle([46 * SS, 28 * SS, 374 * SS, 106 * SS], radius=25 * SS, outline=gold_in, width=2 * SS)

    # Red cinnabar oval seal "福州"
    sx, sy = 76 * SS, 66 * SS
    d.rounded_rectangle([sx - 18 * SS, sy - 30 * SS, sx + 18 * SS, sy + 30 * SS], radius=16 * SS, fill=(186, 38, 28, 255), outline=(232, 162, 98, 220), width=2 * SS)
    f_seal = find_cjk_font(20 * SS, bold=True)
    d.text((sx, sy - 12 * SS), "福", font=f_seal, fill=(255, 238, 210, 255), anchor="mm")
    d.text((sx, sy + 13 * SS), "州", font=f_seal, fill=(255, 238, 210, 255), anchor="mm")

    # Golden beveled calligraphy "十三水"
    f_title = find_serif_font(66 * SS)
    # Shadow text
    d.text((226 * SS, 70 * SS), "十三水", font=f_title, fill=(18, 8, 2, 235), anchor="mm")
    # Gold gradient text mask
    txt_mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(txt_mask).text((223 * SS, 66 * SS), "十三水", font=f_title, fill=255, anchor="mm")
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    grad = np.zeros((H, W, 4), dtype=np.uint8)
    grad[:, :, 0] = np.clip(255 - yy * 38, 200, 255).astype(np.uint8)
    grad[:, :, 1] = np.clip(240 - yy * 82, 145, 245).astype(np.uint8)
    grad[:, :, 2] = np.clip(195 - yy * 115, 70, 205).astype(np.uint8)
    grad[:, :, 3] = np.asarray(txt_mask)
    im = Image.alpha_composite(im, Image.fromarray(grad, "RGBA"))

    out = im.resize((430, 136), Image.Resampling.LANCZOS)
    out.save(OUT_ATLAS_SRC / "title_plaque.png")
    print("[Synthesizer] Saved title_plaque.png", out.size)


def generate_ui_and_vfx():
    SS = 2

    # 1. Primary Glowing Amber-Gold Button ("确认摆牌" base skin, 390x86)
    bw, bh = 390 * SS, 86 * SS
    btn = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    # Outer warm golden bloom
    glow = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    ImageDraw.Draw(glow).rounded_rectangle([10 * SS, 10 * SS, bw - 10 * SS, bh - 10 * SS], radius=34 * SS, fill=(255, 178, 48, 145))
    glow = glow.filter(ImageFilter.GaussianBlur(7 * SS))
    btn = Image.alpha_composite(btn, glow)

    yy, xx = np.mgrid[0:bh, 0:bw].astype(np.float32)
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([14 * SS, 12 * SS, bw - 14 * SS, bh - 14 * SS], radius=30 * SS, fill=255)
    t = np.clip((yy - 12 * SS) / (bh - 26 * SS), 0.0, 1.0)
    cx_g = np.exp(-(((xx - bw * 0.5) / (bw * 0.38)) ** 2))
    r = 255 - 24 * t + 12 * cx_g
    g = 224 - 68 * t + 22 * cx_g
    b = 128 - 84 * t + 26 * cx_g
    fill_im = Image.fromarray(np.dstack([
        np.clip(r, 0, 255).astype(np.uint8),
        np.clip(g, 0, 255).astype(np.uint8),
        np.clip(b, 0, 255).astype(np.uint8),
        np.asarray(mask),
    ]), "RGBA")
    btn = Image.alpha_composite(btn, fill_im)
    sheen = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    sh_d = ImageDraw.Draw(sheen)
    sh_d.rounded_rectangle([18 * SS, 15 * SS, bw - 18 * SS, int(bh * 0.48)], radius=20 * SS, fill=(255, 252, 232, 68))
    sh_d.rounded_rectangle([14 * SS, 12 * SS, bw - 14 * SS, bh - 14 * SS], radius=30 * SS, outline=(255, 244, 196, 248), width=3 * SS)
    btn = Image.alpha_composite(btn, sheen)
    btn.resize((390, 86), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "btn_primary_gold.png")

    # 2. Secondary Dark Translucent Bronze Pill Button (250x70)
    sw, sh = 250 * SS, 70 * SS
    sbtn = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sbtn)
    sd.rounded_rectangle([6 * SS, 6 * SS, sw - 6 * SS, sh - 6 * SS], radius=28 * SS, fill=(32, 20, 12, 208), outline=(206, 164, 92, 225), width=2 * SS)
    sd.rounded_rectangle([10 * SS, 10 * SS, sw - 10 * SS, sh - 10 * SS], radius=24 * SS, outline=(255, 224, 156, 70), width=SS)
    sbtn.resize((250, 70), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "btn_secondary_dark.png")

    # 3. Circular Top-Right HUD Button (76x76) & Round Chat Button (72x72)
    cw = 76 * SS
    cbtn = Image.new("RGBA", (cw, cw), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cbtn)
    cd.ellipse([4 * SS, 4 * SS, cw - 4 * SS, cw - 4 * SS], fill=(28, 34, 48, 192), outline=(198, 178, 138, 195), width=2 * SS)
    cd.arc([8 * SS, 8 * SS, cw - 8 * SS, cw - 8 * SS], start=200, end=340, fill=(255, 245, 220, 95), width=2 * SS)
    cbtn.resize((76, 76), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "btn_circle_hud.png")

    # 4. Host Golden Crown Icon (96x76)
    kw, kh = 96 * SS, 76 * SS
    crown = Image.new("RGBA", (kw, kh), (0, 0, 0, 0))
    kd = ImageDraw.Draw(crown)
    pts = [(16 * SS, 58 * SS), (10 * SS, 24 * SS), (32 * SS, 40 * SS), (48 * SS, 14 * SS), (64 * SS, 40 * SS), (86 * SS, 24 * SS), (80 * SS, 58 * SS)]
    kd.polygon(pts, fill=(248, 198, 68, 255), outline=(255, 238, 168, 255), width=2 * SS)
    kd.rounded_rectangle([15 * SS, 55 * SS, 81 * SS, 66 * SS], radius=4 * SS, fill=(222, 162, 42, 255), outline=(255, 232, 152, 255), width=2 * SS)
    for px, py in [(10 * SS, 22 * SS), (48 * SS, 12 * SS), (86 * SS, 22 * SS)]:
        kd.ellipse([px - 5 * SS, py - 5 * SS, px + 5 * SS, py + 5 * SS], fill=(255, 244, 196, 255), outline=(212, 152, 38, 255), width=SS)
    # Ruby center jewel
    kd.ellipse([44 * SS, 44 * SS, 52 * SS, 52 * SS], fill=(220, 38, 48, 255), outline=(255, 225, 160, 255), width=SS)
    crown.resize((96, 76), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "icon_crown.png")

    # 5. Score Bar Mini Casino Chip Icon (44x44)
    mw = 44 * SS
    mchip = Image.new("RGBA", (mw, mw), (0, 0, 0, 0))
    md = ImageDraw.Draw(mchip)
    md.ellipse([3 * SS, 3 * SS, mw - 3 * SS, mw - 3 * SS], fill=(208, 62, 32, 255), outline=(252, 212, 118, 255), width=2 * SS)
    for deg in range(0, 360, 60):
        rad = math.radians(deg)
        cx, cy = mw * 0.5 + 15 * SS * math.cos(rad), mw * 0.5 + 15 * SS * math.sin(rad)
        md.ellipse([cx - 3 * SS, cy - 3 * SS, cx + 3 * SS, cy + 3 * SS], fill=(255, 244, 218, 255))
    md.ellipse([11 * SS, 11 * SS, mw - 11 * SS, mw - 11 * SS], fill=(238, 168, 54, 255), outline=(255, 238, 180, 255), width=SS)
    mchip.resize((44, 44), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "icon_chip_coin.png")

    # 6. Golden Laurel Wreath Pair Badge for Tier Labels ("头墩 / 中墩 / 尾墩", 230x56)
    lw, lh = 230 * SS, 56 * SS
    laurel = Image.new("RGBA", (lw, lh), (0, 0, 0, 0))
    ld = ImageDraw.Draw(laurel)
    lcol = (218, 184, 98, 225)
    # Left & right curved laurel branches
    ld.arc([8 * SS, 6 * SS, 52 * SS, 50 * SS], start=115, end=245, fill=lcol, width=2 * SS)
    ld.arc([lw - 52 * SS, 6 * SS, lw - 8 * SS, 50 * SS], start=-65, end=65, fill=lcol, width=2 * SS)
    for side in (-1, 1):
        bx = 22 * SS if side == -1 else lw - 22 * SS
        for ky, dx in [(14, 4), (22, 0), (30, -1), (38, 2), (44, 6)]:
            px = bx + side * dx * SS
            py = ky * SS
            ld.ellipse([px - 5 * SS, py - 3 * SS, px + 5 * SS, py + 3 * SS], fill=lcol)
    laurel.resize((230, 56), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "badge_tier_laurel.png")

    # 7. Card Slot Box on Felt (116x108)
    slw, slh = 116 * SS, 108 * SS
    slot = Image.new("RGBA", (slw, slh), (0, 0, 0, 0))
    sld = ImageDraw.Draw(slot)
    sld.rounded_rectangle([3 * SS, 3 * SS, slw - 3 * SS, slh - 3 * SS], radius=8 * SS, fill=(9, 48, 36, 148), outline=(202, 178, 112, 175), width=2 * SS)
    slot.resize((116, 108), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "card_slot_box.png")

    # 8. VFX: Selected Card Golden Outer Glow Frame (284x380)
    gw, gh = 284, 380
    cglow = Image.new("RGBA", (gw, gh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(cglow)
    gd.rounded_rectangle([20, 20, gw - 20, gh - 20], radius=20, outline=(255, 206, 78, 255), width=10)
    cglow = cglow.filter(ImageFilter.GaussianBlur(9))
    gd2 = ImageDraw.Draw(cglow)
    gd2.rounded_rectangle([22, 22, gw - 22, gh - 22], radius=16, outline=(255, 240, 175, 245), width=3)
    cglow.save(OUT_ATLAS_SRC / "vfx_card_glow.png")

    # 9. VFX: Luminous Curved Drag Arrow (160x190) matching reference drag hint
    aw, ah = 160 * SS, 190 * SS
    arr = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
    ad = ImageDraw.Draw(arr)
    # Quadratic Bezier curve from bottom-right (125, 168) curving up-left to (38, 28)
    p0, p1, p2 = (122 * SS, 168 * SS), (96 * SS, 82 * SS), (44 * SS, 34 * SS)
    for pass_blur, col, w_mult in [(True, (255, 184, 48, 195), 1.9), (False, (255, 238, 168, 250), 1.0)]:
        layer = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
        ld_a = ImageDraw.Draw(layer)
        N = 48
        for i in range(N):
            t1 = i / N
            t2 = (i + 1) / N
            x1 = (1 - t1) ** 2 * p0[0] + 2 * (1 - t1) * t1 * p1[0] + t1 ** 2 * p2[0]
            y1 = (1 - t1) ** 2 * p0[1] + 2 * (1 - t1) * t1 * p1[1] + t1 ** 2 * p2[1]
            x2 = (1 - t2) ** 2 * p0[0] + 2 * (1 - t2) * t2 * p1[0] + t2 ** 2 * p2[0]
            y2 = (1 - t2) ** 2 * p0[1] + 2 * (1 - t2) * t2 * p1[1] + t2 ** 2 * p2[1]
            alpha_seg = int(col[3] * (0.15 + 0.85 * t2))
            width_seg = max(2, int((4 + 8 * t2) * w_mult * SS * 0.5))
            ld_a.line([(x1, y1), (x2, y2)], fill=(col[0], col[1], col[2], alpha_seg), width=width_seg)
        # Arrowhead at p2 pointing up-left
        head = [
            (26 * SS, 18 * SS),
            (68 * SS, 28 * SS),
            (50 * SS, 38 * SS),
            (42 * SS, 58 * SS),
        ]
        ld_a.polygon(head, fill=col)
        if pass_blur:
            layer = layer.filter(ImageFilter.GaussianBlur(6 * SS))
        arr = Image.alpha_composite(arr, layer)
    arr.resize((160, 190), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "vfx_drag_arrow.png")

    # 10. VFX: Crisp Gloved Pointer Hand Cursor (88x96)
    hw, hh = 88 * SS, 96 * SS
    hand = Image.new("RGBA", (hw, hh), (0, 0, 0, 0))
    # Drop shadow
    hsh = Image.new("RGBA", (hw, hh), (0, 0, 0, 0))
    hd_s = ImageDraw.Draw(hsh)
    poly_hand = [
        (26 * SS, 12 * SS), (36 * SS, 12 * SS), (42 * SS, 40 * SS),
        (50 * SS, 36 * SS), (58 * SS, 40 * SS), (66 * SS, 44 * SS),
        (74 * SS, 52 * SS), (72 * SS, 76 * SS), (52 * SS, 86 * SS),
        (32 * SS, 82 * SS), (16 * SS, 62 * SS), (14 * SS, 50 * SS),
        (24 * SS, 52 * SS), (28 * SS, 58 * SS),
    ]
    hd_s.polygon([(x + 3 * SS, y + 5 * SS) for x, y in poly_hand], fill=(0, 0, 0, 145))
    hsh = hsh.filter(ImageFilter.GaussianBlur(3 * SS))
    hand = Image.alpha_composite(hand, hsh)
    hd = ImageDraw.Draw(hand)
    hd.polygon(poly_hand, fill=(252, 250, 246, 255), outline=(42, 38, 35, 255), width=3 * SS)
    # Finger creases
    hd.line([(42 * SS, 40 * SS), (45 * SS, 54 * SS)], fill=(58, 54, 50, 220), width=2 * SS)
    hd.line([(54 * SS, 40 * SS), (57 * SS, 55 * SS)], fill=(58, 54, 50, 220), width=2 * SS)
    hd.line([(65 * SS, 45 * SS), (67 * SS, 58 * SS)], fill=(58, 54, 50, 220), width=2 * SS)
    hand.resize((88, 96), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "vfx_hand_cursor.png")

    # 11. VFX: Soft Warm Gold Bokeh Dust Particle (64x64)
    pw = 64
    yy, xx = np.mgrid[0:pw, 0:pw].astype(np.float32)
    dist = np.sqrt(((xx - 31.5) / 30.0) ** 2 + ((yy - 31.5) / 30.0) ** 2)
    core = np.exp(-(dist ** 2) * 5.5)
    halo = np.clip(1.0 - dist, 0.0, 1.0) ** 2.2
    pa = np.clip(core * 0.75 + halo * 0.45, 0.0, 1.0)
    part = np.dstack([
        np.full((pw, pw), 255, dtype=np.uint8),
        np.clip(218 + 37 * core, 0, 255).astype(np.uint8),
        np.clip(125 + 95 * core, 0, 255).astype(np.uint8),
        (pa * 255).astype(np.uint8),
    ])
    Image.fromarray(part, "RGBA").save(OUT_ATLAS_SRC / "vfx_gold_particle.png")

    # 12. Circular Metallic Gold Avatar Ring Overlay (168x168)
    aw_r = 168 * SS
    ring = Image.new("RGBA", (aw_r, aw_r), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse([4 * SS, 4 * SS, aw_r - 4 * SS, aw_r - 4 * SS], outline=(245, 208, 128, 255), width=6 * SS)
    rd.ellipse([8 * SS, 8 * SS, aw_r - 8 * SS, aw_r - 8 * SS], outline=(145, 102, 42, 220), width=2 * SS)
    rd.arc([5 * SS, 5 * SS, aw_r - 5 * SS, aw_r - 5 * SS], start=210, end=330, fill=(255, 248, 214, 245), width=3 * SS)
    ring.resize((168, 168), Image.Resampling.LANCZOS).save(OUT_ATLAS_SRC / "avatar_gold_ring.png")
    print("[Synthesizer] Saved UI buttons, badges, avatar ring, and VFX sprites")


if __name__ == "__main__":
    generate_poker_table()
    generate_bottom_console()
    generate_chairs()
    generate_chips_cluster()
    generate_card_back()
    generate_title_plaque()
    generate_ui_and_vfx()
