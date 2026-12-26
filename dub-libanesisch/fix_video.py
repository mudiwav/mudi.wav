#!/usr/bin/env python3
"""Bildbearbeitung fuer die libanesische Fassung:
1. tuerkische Flaggen/Abzeichen -> libanesische Flagge (Zeder), Position per CSRT-Tracking verfolgt,
   Licht und Falten des Originals bleiben erhalten (Schattierung wird uebernommen)
2. die alten deutschen Einzelwort-Untertitel in der Bildmitte werden entfernt (Inpainting)

    python fix_video.py video.mp4 ausgabe.mp4 [vorschau.jpg]
"""
import subprocess, sys
import cv2
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
preview = sys.argv[3] if len(sys.argv) > 3 else None

# (Szene von, bis, Referenzzeit, Box x,y,w,h im 576x1048-Original)
OBJECTS = [
    (0.00, 3.93, 0.1, (120, 322, 72, 126)),   # Wimpel links
    (0.00, 3.93, 0.1, (320, 488, 48, 50)),    # Abzeichen Vater
    (0.00, 3.93, 3.6, (532, 130, 44, 260)),   # Flagge rechter Rand
    (3.93, 8.63, 4.5, (22, 298, 70, 105)),    # Wimpel (Sofa-Szene)
    (3.93, 8.63, 4.5, (378, 568, 30, 30)),    # Abzeichen Yusuf
    (8.63, 11.5, 9.0, (418, 462, 46, 46)),    # Abzeichen Vater
    (11.5, 14.17, 12.0, (352, 522, 82, 80)),  # Abzeichen Vater gross
    (14.17, 16.97, 14.5, (168, 12, 130, 80)), # Wandflagge
    (14.17, 16.97, 14.5, (328, 468, 36, 34)), # Abzeichen Rami
    (16.97, 22.5, 17.5, (133, 72, 110, 70)),  # Wandflagge
    (16.97, 22.5, 17.5, (355, 472, 52, 62)),  # Abzeichen Rami
    (22.5, 24.9, 23.0, (20, 322, 40, 40)),    # Kuehlschrank-Faehnchen
    (26.7, 31.83, 28.0, (20, 322, 40, 40)),   # Kuehlschrank-Faehnchen
    (26.7, 31.83, 28.0, (480, 572, 28, 28)),  # Abzeichen Rami
    (31.83, 36.5, 33.0, (463, 698, 30, 32)),  # Abzeichen Rami
    (36.5, 37.37, 36.9, (462, 518, 32, 34)),  # Abzeichen Rami
]
CAPTION_BAND = (670, 745)   # y-Bereich der alten Untertitel
CAPTION_END = 37.3          # danach Abspann (nicht anfassen)


def lebanon_flag(w, h):
    """Libanesische Flagge: rot 1/4, weiss 1/2, rot 1/4, gruene Zeder in der Mitte (BGR)."""
    s = 4  # Supersampling fuer saubere Kanten
    W, H = max(w, 4) * s, max(h, 4) * s
    f = np.full((H, W, 3), (36, 28, 237), np.uint8)
    f[H // 4: H - H // 4] = (255, 255, 255)
    cx, top, bot = W / 2, H * 0.22, H * 0.78
    ch = bot - top
    cw = min(W * 0.42, ch * 1.25)
    green = (81, 166, 0)
    tiers = 5
    for i in range(tiers):                          # Zeder: gestapelte, breiter werdende Ebenen
        y0 = top + ch * (i / (tiers + 0.6))
        y1 = top + ch * ((i + 1.6) / (tiers + 0.6))
        half = cw * (0.18 + 0.82 * (i + 1) / tiers) / 2
        pts = np.array([[cx, y0], [cx - half, y1], [cx - half * 0.45, y1 - (y1 - y0) * 0.18],
                        [cx, y1 - (y1 - y0) * 0.05], [cx + half * 0.45, y1 - (y1 - y0) * 0.18],
                        [cx + half, y1]], np.int32)
        cv2.fillPoly(f, [pts], green, lineType=cv2.LINE_AA)
    tw = cw * 0.09
    cv2.rectangle(f, (int(cx - tw / 2), int(bot - ch * 0.16)), (int(cx + tw / 2), int(bot)), green, -1)
    return cv2.resize(f, (w, h), interpolation=cv2.INTER_AREA)


def red_mask(hsv):
    H, S, V = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    return (((H <= 10) | (H >= 167)) & (S > 95) & (V > 45)).astype(np.uint8)


def is_badge(box):
    x, y, w, h = box
    return 0.75 < w / h < 1.33 and w < 90 and y > 400


def replace(frame, box, badge):
    fh, fw = frame.shape[:2]
    x, y, w, h = [int(round(v)) for v in box]
    px, py = int(w * 0.2) + 2, int(h * 0.2) + 2
    x0, y0, x1, y1 = max(0, x - px), max(0, y - py), min(fw, x + w + px), min(fh, y + h + py)
    if x1 - x0 < 6 or y1 - y0 < 6:
        return
    roi = frame[y0:y1, x0:x1]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    m = cv2.morphologyEx(red_mask(hsv), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2:
        return
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    if st[k, cv2.CC_STAT_AREA] < 25:
        return
    comp = (lab == k).astype(np.uint8)
    H_, S_, V_ = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    skin = ((H_ >= 9) & (H_ <= 28) & (S_ > 45) & (V_ > 70)).astype(np.uint8)
    filled = np.zeros_like(comp)
    if badge:
        # duenne Kordeln/Streifen abtrennen, dann sauberen Kreis/Ellipse einpassen
        r = max(3, int(min(st[k, 2], st[k, 3]) * 0.35)) | 1
        core = cv2.morphologyEx(comp, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)))
        n2, lab2, st2, _ = cv2.connectedComponentsWithStats(core)
        if n2 < 2:
            return
        k2 = 1 + int(np.argmax(st2[1:, cv2.CC_STAT_AREA]))
        cnts, _ = cv2.findContours((lab2 == k2).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnts, key=cv2.contourArea)
        if len(c) >= 5:
            (ex, ey), (ea, eb), ang = cv2.fitEllipse(c)
            cv2.ellipse(filled, ((ex, ey), (ea * 1.04, eb * 1.04), ang), 1, -1)
        else:
            cv2.drawContours(filled, [c], -1, 1, -1)
        # Haende davor nicht uebermalen: nur Haut, die von ausserhalb ins Abzeichen ragt
        outside = 1 - cv2.dilate(filled, np.ones((5, 5), np.uint8))
        ns, labs = cv2.connectedComponents(skin)
        occ = np.zeros_like(skin)
        for j in range(1, ns):
            cj = (labs == j)
            if (cj & (outside == 1)).sum() > 15 and (cj & (filled == 1)).sum() > 0:
                occ[cj] = 1
        filled &= (1 - occ)
    else:
        cnts, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        hull = cv2.convexHull(np.vstack(cnts))        # Halbmond auch am Bildrand einschliessen
        cv2.drawContours(filled, [hull], -1, 1, -1)
    if filled.sum() < 20:
        return
    bx, by, bw, bh = cv2.boundingRect(filled)
    tex = lebanon_flag(bw, bh).astype(np.float32)
    # Licht des Originals: Helligkeit ohne Halbmond (Median), relativ zum hellen Rot
    V = hsv[..., 2].astype(np.float32)
    red_px = V[(comp == 1)]
    ref = np.percentile(red_px, 80) if red_px.size else 200.0
    Vred = np.where(comp == 1, V, ref).astype(np.float32)
    ksz = max(3, (min(bw, bh) // 3) | 1)
    shade = cv2.medianBlur(np.clip(Vred, 0, 255).astype(np.uint8), min(ksz, 31)).astype(np.float32) / max(ref, 1)
    shade = np.clip(shade, 0.35, 1.15)[by:by + bh, bx:bx + bw, None]
    new = np.clip(tex * shade, 0, 255)
    alpha = cv2.GaussianBlur(filled.astype(np.float32), (3, 3), 0)[by:by + bh, bx:bx + bw, None]
    sub = roi[by:by + bh, bx:bx + bw].astype(np.float32)
    roi[by:by + bh, bx:bx + bw] = (sub * (1 - alpha) + new * alpha).astype(np.uint8)


def remove_caption(frame):
    y0, y1 = CAPTION_BAND
    band = frame[y0:y1]
    hsv = cv2.cvtColor(band, cv2.COLOR_BGR2HSV)
    white = ((hsv[..., 1] < 70) & (hsv[..., 2] > 200)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(white)
    m = np.zeros_like(white)
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if 8 <= h <= 34 and w <= 60 and a >= 6 and 60 <= x <= 516:
            m[lab == i] = 1
    if m.sum() < 40:
        return
    m = cv2.dilate(m, np.ones((9, 9), np.uint8))     # schwarze Kontur mitnehmen
    frame[y0:y1] = cv2.inpaint(band, m, 7, cv2.INPAINT_TELEA)


cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS)
frames = []
while True:
    ok, f = cap.read()
    if not ok:
        break
    frames.append(f)
N = len(frames)
print(f"{N} Bilder, {fps:.2f} fps")

tracks = [dict() for _ in OBJECTS]
for oi, (t0, t1, tr, box) in enumerate(OBJECTS):
    f0, f1, fr = int(round(t0 * fps)), min(N - 1, int(round(t1 * fps)) - 1), int(round(tr * fps))
    tracks[oi][fr] = box
    for step in (1, -1):
        tk = cv2.TrackerCSRT_create()
        tk.init(frames[fr], box)
        i = fr + step
        while f0 <= i <= f1:
            ok, b = tk.update(frames[i])
            if not ok:
                break
            tracks[oi][i] = b
            i += step

# TikTok-Wasserzeichen (Logo + Username): springt bei 5,0 s von links nach rechts unten.
# Maske = Pixel, die im jeweiligen Abschnitt fast immer weiss sind, plus Rand/Schatten.
WM_SWITCH = int(round(5.0 * fps))
WM_END = int(round(37.4 * fps))   # bis zum Abspann


def wm_mask(a, b, region):
    y0, y1, x0, x1 = region
    acc = np.zeros(frames[0].shape[:2], np.float32)
    for f in frames[a:b]:
        hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
        acc += ((hsv[..., 1] < 60) & (hsv[..., 2] > 200))
    m = np.zeros_like(acc, np.uint8)
    m[y0:y1, x0:x1] = (acc[y0:y1, x0:x1] / (b - a) > 0.8)
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))


WM = [(0, WM_SWITCH, wm_mask(0, WM_SWITCH, (430, 600, 0, 220))),
      (WM_SWITCH, WM_END, wm_mask(WM_SWITCH, WM_END, (740, 900, 380, 576)))]


def remove_watermark(f, m):
    ys, xs = np.nonzero(m)
    y0, y1, x0, x1 = max(0, ys.min() - 12), ys.max() + 13, max(0, xs.min() - 12), xs.max() + 13
    f[y0:y1, x0:x1] = cv2.inpaint(f[y0:y1, x0:x1], m[y0:y1, x0:x1], 6, cv2.INPAINT_TELEA)


for i, f in enumerate(frames):
    t = i / fps
    for a_, b_, m in WM:
        if a_ <= i < b_:
            remove_watermark(f, m)
    for oi in range(len(OBJECTS)):
        if i in tracks[oi]:
            replace(f, tracks[oi][i], is_badge(OBJECTS[oi][3]))
    if t < CAPTION_END:
        remove_caption(f)

h, w = frames[0].shape[:2]
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}",
                      "-r", str(fps), "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "medium",
                      "-pix_fmt", "yuv420p", dst], stdin=subprocess.PIPE)
for f in frames:
    p.stdin.write(f.tobytes())
p.stdin.close()
p.wait()

if preview:
    ts = [0.5, 3.6, 4.5, 9.0, 12.0, 14.5, 17.5, 21.5, 23.0, 28.0, 33.0, 36.9]
    tiles = [cv2.resize(frames[min(N - 1, int(t * fps))], (288, 524)) for t in ts]
    cv2.imwrite(preview, np.vstack([np.hstack(tiles[:6]), np.hstack(tiles[6:])]))
print("fertig:", dst)
