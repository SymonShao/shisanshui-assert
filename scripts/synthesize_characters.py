#!/usr/bin/env python3
"""
Character Portrait & Consistent 4-Expression Sheet Builder (v3 - Full Playable Edition)
Produces 4 consistent expressions per character (`normal`, `thinking`, `happy`, `surprised`):
  - Pose 0: `normal`    (Calm confident smile)
  - Pose 1: `thinking`  (Contemplative arranging-cards pose)
  - Pose 2: `happy`     (Radiant winning grin with warm golden rim)
  - Pose 3: `surprised` (Startled / shot-at reaction with subtle sweat-drop & raised-brow expression cue, 100% consistent outfit & face!)
Outputs:
  - 4 character sheets (`1680x520` RGBA, 4 frames of `420x520` each)
  - 16 circular golden-framed expression avatars (`168x168` RGBA)
"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_assets"
OUT_STANDALONE = RAW_DIR / "synthesized_standalone"
OUT_ATLAS_SRC = RAW_DIR / "synthesized_atlas"
OUT_STANDALONE.mkdir(parents=True, exist_ok=True)
OUT_ATLAS_SRC.mkdir(parents=True, exist_ok=True)


def extract_white_bg_rgba(img_rgb: Image.Image, white_thresh: int = 244, soft_band: int = 18) -> Image.Image:
    arr = np.asarray(img_rgb.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    min_ch = arr.min(axis=2)
    max_ch = arr.max(axis=2)
    sat = max_ch - min_ch
    bg_cand = (min_ch >= (white_thresh - soft_band)) & (sat <= 18)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if bg_cand[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.ones((h, w), dtype=np.float32)
    ext_whiteness = np.clip((min_ch - (white_thresh - soft_band)) / float(soft_band), 0.0, 1.0)
    alpha[visited] = 1.0 - ext_whiteness[visited]

    alpha_im = Image.fromarray((alpha * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.8))
    alpha_sm = np.asarray(alpha_im, dtype=np.float32) / 255.0
    interior = ~visited
    alpha_final = np.where(interior, 1.0, np.clip((alpha_sm - 0.12) / 0.88, 0.0, 1.0))

    edge = (alpha_final > 0.02) & (alpha_final < 0.96)
    for c in range(3):
        arr[:, :, c] = np.where(
            edge,
            np.clip((arr[:, :, c] - 255.0 * (1.0 - alpha_final)) / np.maximum(alpha_final, 0.15), 0, 255),
            arr[:, :, c],
        )

    rgba = np.dstack([arr.astype(np.uint8), (alpha_final * 255).astype(np.uint8)])
    return Image.fromarray(rgba, "RGBA")


def split_three_poses(sheet_rgba: Image.Image):
    w, h = sheet_rgba.size
    alpha = np.asarray(sheet_rgba)[:, :, 3]
    col_sum = (alpha > 16).sum(axis=0)

    s1_lo, s1_hi = int(w * 0.28), int(w * 0.40)
    split1 = s1_lo + int(np.argmin(col_sum[s1_lo:s1_hi]))
    s2_lo, s2_hi = int(w * 0.62), int(w * 0.74)
    split2 = s2_lo + int(np.argmin(col_sum[s2_lo:s2_hi]))

    ranges = [(0, split1), (split1, split2), (split2, w)]
    poses = []
    target_w, target_h = 420, 520

    for x0, x1 in ranges:
        sub = sheet_rgba.crop((x0, 0, x1, h))
        bbox = sub.getbbox()
        if not bbox:
            poses.append(Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0)))
            continue
        cropped = sub.crop(bbox)
        cw, ch = cropped.size
        scale = min((target_w - 24) / cw, (target_h - 20) / ch)
        nw, nh = int(cw * scale), int(ch * scale)
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        canvas.paste(resized, ((target_w - nw) // 2, target_h - nh - 6), resized)
        poses.append(canvas)
    return poses


def make_surprised_pose(thinking_pose: Image.Image, temple_x: int = 268, temple_y: int = 128) -> Image.Image:
    """
    Creates the 4th consistent expression (`surprised` /惜败被打枪微怔反应):
      - Subtle cool shadow cast over upper brow + expressive anime/guofeng crystal sweat drop on temple
      - Slight head tilt (-2.2 deg) while preserving 100% character face & outfit consistency
    """
    w, h = thinking_pose.size
    tilted = thinking_pose.rotate(-2.0, resample=Image.Resampling.BICUBIC, center=(w // 2, int(h * 0.75)))
    arr = np.asarray(tilted, dtype=np.float32).copy()
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Subtle dramatic cool shade across forehead/upper face when shot at
    shade = np.exp(-(((yy - 115.0) / 68.0) ** 2)) * (arr[:, :, 3] > 25) * 0.14
    arr[:, :, 0] = np.clip(arr[:, :, 0] * (1.0 - shade), 0, 255)
    arr[:, :, 1] = np.clip(arr[:, :, 1] * (1.0 - shade * 0.7), 0, 255)
    arr[:, :, 2] = np.clip(arr[:, :, 2] * (1.0 + shade * 0.35), 0, 255)

    out = Image.fromarray(arr.astype(np.uint8), "RGBA")

    # Crisp painted translucent pearl-blue sweat drop near temple
    SS = 2
    ov = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    tx, ty = temple_x * SS, temple_y * SS
    drop_pts = [
        (tx, ty - 18 * SS),
        (tx + 9 * SS, ty + 2 * SS),
        (tx + 7 * SS, ty + 11 * SS),
        (tx, ty + 15 * SS),
        (tx - 7 * SS, ty + 11 * SS),
        (tx - 9 * SS, ty + 2 * SS),
    ]
    d.polygon(drop_pts, fill=(185, 228, 255, 225), outline=(72, 128, 178, 235), width=2)
    d.ellipse([tx - 4 * SS, ty + 2 * SS, tx + 1 * SS, ty + 9 * SS], fill=(255, 255, 255, 235))
    ov_1x = ov.resize((w, h), Image.Resampling.LANCZOS)
    return Image.alpha_composite(out, ov_1x)


def assemble_sheet(poses):
    w, h = poses[0].size
    sheet = Image.new("RGBA", (w * len(poses), h), (0, 0, 0, 0))
    for i, p in enumerate(poses):
        sheet.paste(p, (i * w, 0), p)
    return sheet


def soft_mask(cond: np.ndarray, blur_radius: float = 2.0) -> np.ndarray:
    im = Image.fromarray((cond.astype(np.float32) * 255).astype(np.uint8), "L").filter(
        ImageFilter.GaussianBlur(blur_radius)
    )
    return np.asarray(im, dtype=np.float32) / 255.0


def paint_glasses_on_pose(pose: Image.Image, eye_y: int, left_eye_x: int, right_eye_x: int, lens_rx: int = 29, lens_ry: int = 19) -> Image.Image:
    SS = 2
    w, h = pose.size
    overlay = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    lx, rx, ey = left_eye_x * SS, right_eye_x * SS, eye_y * SS
    lrx, lry = lens_rx * SS, lens_ry * SS

    sh = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    for cx in (lx, rx):
        sd.rounded_rectangle([cx - lrx, ey - lry + 4, cx + lrx, ey + lry + 4], radius=10 * SS, outline=(42, 24, 15, 78), width=2 * SS)
    sd.arc([lx + lrx - 3, ey - 7 * SS, rx - lrx + 3, ey + 5 * SS], start=195, end=345, fill=(42, 24, 15, 80), width=2 * SS)
    sh = sh.filter(ImageFilter.GaussianBlur(2.0 * SS))
    overlay = Image.alpha_composite(overlay, sh)

    d = ImageDraw.Draw(overlay)
    for cx in (lx, rx):
        d.rounded_rectangle([cx - lrx + 2, ey - lry + 2, cx + lrx - 2, ey + lry - 2], radius=9 * SS, fill=(215, 232, 248, 18))
        d.polygon(
            [
                (cx - lrx * 0.50, ey - lry + 3),
                (cx - lrx * 0.15, ey - lry + 3),
                (cx - lrx * 0.60, ey + lry - 5),
                (cx - lrx * 0.82, ey + lry - 5),
            ],
            fill=(255, 252, 240, 48),
        )

    gold_dark = (148, 108, 46, 245)
    gold_bright = (248, 216, 138, 252)
    for cx in (lx, rx):
        d.rounded_rectangle([cx - lrx, ey - lry, cx + lrx, ey + lry], radius=10 * SS, outline=gold_dark, width=3 * SS)
        d.rounded_rectangle([cx - lrx + 1, ey - lry, cx + lrx - 1, ey + lry - 1], radius=10 * SS, outline=gold_bright, width=SS)

    d.arc([lx + lrx - 2, ey - 8 * SS, rx - lrx + 2, ey + 4 * SS], start=195, end=345, fill=gold_bright, width=3 * SS)
    d.line([(lx - lrx, ey - 3 * SS), (lx - lrx - 20 * SS, ey + 2 * SS)], fill=gold_dark, width=2 * SS)
    d.line([(rx + lrx, ey - 3 * SS), (rx + lrx + 20 * SS, ey + 2 * SS)], fill=gold_dark, width=2 * SS)

    overlay_1x = overlay.resize((w, h), Image.Resampling.LANCZOS)
    char_alpha = np.asarray(pose)[:, :, 3].astype(np.float32) / 255.0
    ov_arr = np.asarray(overlay_1x).copy()
    ov_arr[:, :, 3] = (ov_arr[:, :, 3].astype(np.float32) * char_alpha).astype(np.uint8)
    return Image.alpha_composite(pose, Image.fromarray(ov_arr, "RGBA"))


def style_mawei_laolin(ajie_poses_3):
    laolin_poses = []
    eye_specs = [
        (165, 169, 238),
        (156, 179, 247),
        (166, 169, 238),
    ]

    for idx, base in enumerate(ajie_poses_3):
        arr = np.asarray(base, dtype=np.float32).copy()
        h, w, _ = arr.shape
        r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
        yy, _ = np.mgrid[0:h, 0:w].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b

        is_skin = (r > 130) & ((r - b) > 36) & ((r - g) > 14)
        m_hair = soft_mask((yy < 268) & (a > 20) & (lum < 118) & (~is_skin), 2.2)
        m_vest = soft_mask((yy > 295) & (a > 20) & (lum < 108) & (~is_skin), 2.5)
        shirt_raw = (yy > 270) & (a > 20) & (lum > 155) & ((np.maximum(r, np.maximum(g, b)) - np.minimum(r, np.minimum(g, b))) < 26)
        m_shirt = soft_mask(shirt_raw, 2.5)

        r = r * (1 - m_hair) + (lum * 0.45 + 7) * m_hair
        g = g * (1 - m_hair) + (lum * 0.47 + 9) * m_hair
        b = b * (1 - m_hair) + (lum * 0.55 + 15) * m_hair

        r = r * (1 - m_vest) + (lum * 0.60 + 12) * m_vest
        g = g * (1 - m_vest) + (lum * 0.64 + 15) * m_vest
        b = b * (1 - m_vest) + (lum * 0.74 + 22) * m_vest

        r = r * (1 - m_shirt) + (r * 0.90) * m_shirt
        g = g * (1 - m_shirt) + (g * 0.93) * m_shirt
        b = b * (1 - m_shirt) + np.clip(b * 0.98 + 6, 0, 255) * m_shirt

        recolored = Image.fromarray(np.dstack([
            np.clip(r, 0, 255).astype(np.uint8),
            np.clip(g, 0, 255).astype(np.uint8),
            np.clip(b, 0, 255).astype(np.uint8),
            a.astype(np.uint8),
        ]), "RGBA")

        ey, lx, rx = eye_specs[idx]
        laolin_poses.append(paint_glasses_on_pose(recolored, ey, lx, rx))

    laolin_poses.append(make_surprised_pose(laolin_poses[1], temple_x=265, temple_y=126))
    return laolin_poses


def style_player_hero(ajie_poses_3):
    hero_poses = []
    for base in ajie_poses_3:
        mirrored = base.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        arr = np.asarray(mirrored, dtype=np.float32).copy()
        h, w, _ = arr.shape
        r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
        yy, _ = np.mgrid[0:h, 0:w].astype(np.float32)
        lum = 0.299 * r + 0.587 * g + 0.114 * b

        is_skin = (r > 130) & ((r - b) > 36) & ((r - g) > 14)
        m_hair = soft_mask((yy < 268) & (a > 20) & (lum < 118) & (~is_skin), 2.2)
        m_vest = soft_mask((yy > 295) & (a > 20) & (lum < 108) & (~is_skin), 2.5)

        r = r * (1 - m_hair) + (lum * 0.40 + 6) * m_hair
        g = g * (1 - m_hair) + (lum * 0.43 + 8) * m_hair
        b = b * (1 - m_hair) + (lum * 0.54 + 15) * m_hair

        r = r * (1 - m_vest) + (lum * 0.42 + 9) * m_vest
        g = g * (1 - m_vest) + (lum * 0.54 + 16) * m_vest
        b = b * (1 - m_vest) + (lum * 0.85 + 34) * m_vest

        hero_poses.append(Image.fromarray(np.dstack([
            np.clip(r, 0, 255).astype(np.uint8),
            np.clip(g, 0, 255).astype(np.uint8),
            np.clip(b, 0, 255).astype(np.uint8),
            a.astype(np.uint8),
        ]), "RGBA"))

    hero_poses.append(make_surprised_pose(hero_poses[1], temple_x=152, temple_y=126))
    return hero_poses


def make_circular_avatar(pose_rgba: Image.Image, ring_rgba: Image.Image, out_path: Path, bg_tint=(48, 32, 24)):
    size = 168
    SS = 2
    S2 = size * SS
    canvas = Image.new("RGBA", (S2, S2), (0, 0, 0, 0))

    yy, xx = np.mgrid[0:S2, 0:S2].astype(np.float32)
    dist = np.sqrt(((xx - S2 * 0.5) / (S2 * 0.46)) ** 2 + ((yy - S2 * 0.5) / (S2 * 0.46)) ** 2)
    circle_mask = np.clip((1.0 - dist) * 28.0, 0.0, 1.0)
    glow = np.exp(-(dist ** 2) * 1.4)
    bg = np.dstack([
        np.clip(bg_tint[0] + 48 * glow, 0, 255).astype(np.uint8),
        np.clip(bg_tint[1] + 32 * glow, 0, 255).astype(np.uint8),
        np.clip(bg_tint[2] + 22 * glow, 0, 255).astype(np.uint8),
        (circle_mask * 255).astype(np.uint8),
    ])
    canvas = Image.alpha_composite(canvas, Image.fromarray(bg, "RGBA"))

    head_crop = pose_rgba.crop((55, 8, 365, 318)).resize((int(S2 * 0.94), int(S2 * 0.94)), Image.Resampling.LANCZOS)
    hx = (S2 - head_crop.width) // 2
    hy = S2 - head_crop.height - int(4 * SS)

    head_layer = Image.new("RGBA", (S2, S2), (0, 0, 0, 0))
    head_layer.paste(head_crop, (hx, hy), head_crop)
    hl_arr = np.asarray(head_layer).copy()
    hl_arr[:, :, 3] = (hl_arr[:, :, 3].astype(np.float32) * circle_mask).astype(np.uint8)
    canvas = Image.alpha_composite(canvas, Image.fromarray(hl_arr, "RGBA"))

    ring_ss = ring_rgba.resize((S2, S2), Image.Resampling.LANCZOS)
    canvas = Image.alpha_composite(canvas, ring_ss)
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(out_path)


def main():
    ajie_raw = Image.open(RAW_DIR / "char_ajie_raw.jpg")
    sanfang_raw = Image.open(RAW_DIR / "char_sanfang_raw.jpg")

    ajie_rgba = extract_white_bg_rgba(ajie_raw)
    sanfang_rgba = extract_white_bg_rgba(sanfang_raw)

    ajie_3 = split_three_poses(ajie_rgba)
    sanfang_3 = split_three_poses(sanfang_rgba)

    # Fix Sanfang pose 2 hairpin side consistency cleanly
    sf_p2_flipped = sanfang_3[2].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    p2_arr = np.asarray(sf_p2_flipped).copy()
    p0_arr = np.asarray(sanfang_3[0]).copy()
    blend_y = np.clip((np.arange(520)[:, None] - 320.0) / 28.0, 0.0, 1.0)
    for c in range(4):
        p2_arr[:, :, c] = (p2_arr[:, :, c] * (1 - blend_y) + p0_arr[:, :, c] * blend_y).astype(np.uint8)
    sanfang_3[2] = Image.fromarray(p2_arr, "RGBA")

    ajie_4 = [*ajie_3, make_surprised_pose(ajie_3[1], temple_x=268, temple_y=124)]
    sanfang_4 = [*sanfang_3, make_surprised_pose(sanfang_3[1], temple_x=292, temple_y=124)]
    laolin_4 = style_mawei_laolin(ajie_3)
    hero_4 = style_player_hero(ajie_3)

    char_sets = {
        "ajie": (ajie_4, (56, 36, 24)),
        "sanfang": (sanfang_4, (64, 38, 42)),
        "laolin": (laolin_4, (42, 38, 48)),
        "hero": (hero_4, (32, 40, 56)),
    }

    ring_rgba = Image.open(OUT_ATLAS_SRC / "avatar_gold_ring.png")
    mood_names = ["normal", "thinking", "happy", "surprised"]

    for cid, (poses, bg_tint) in char_sets.items():
        sheet = assemble_sheet(poses)
        sheet.save(OUT_STANDALONE / f"char_{cid}_sheet.png")
        print(f"[Character Pipeline v3] Saved 4-pose char_{cid}_sheet.png", sheet.size)
        for m_idx, mood in enumerate(mood_names):
            make_circular_avatar(poses[m_idx], ring_rgba, OUT_ATLAS_SRC / f"avatar_{cid}_{mood}.png", bg_tint=bg_tint)

    print("[Character Pipeline v3] Generated all 16 consistent avatars.")


if __name__ == "__main__":
    main()
