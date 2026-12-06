import sys, cv2, numpy as np
from rembg import remove, new_session
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
w, h = im.size
H = 1080; W = 1920
# cut-out (anime model), on the original
rgba = remove(im, session=new_session("isnet-anime"), post_process_mask=True)
a = np.array(rgba)[:, :, 3]
a = a.copy()
for sh in (sys.argv[3].split(";") if len(sys.argv) > 3 else []):
    t, v = sh.split(":"); v = list(map(int, v.split(",")))
    if t == "e": cv2.ellipse(a, (v[0], v[1]), (v[2], v[3]), v[4], 0, 360, 255, -1)
    if t == "l": cv2.line(a, (v[0], v[1]), (v[2], v[3]), 255, v[4])
n, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] < 3000: a[lab == i] = 0
Image.fromarray(a).save(out + "/mask_raw.png")
rgb = np.array(im)[:, :, ::-1]
# 16:9 canvas: scale to H, reflect-pad the sides, blur + darken the padding
k = H / h; nw = round(w * k)
rgb = cv2.resize(rgb, (nw, H), interpolation=cv2.INTER_AREA)
a = cv2.resize(a, (nw, H), interpolation=cv2.INTER_AREA)
pl = (W - nw) // 2; pr = W - nw - pl
pad = cv2.copyMakeBorder(rgb, 0, 0, pl, pr, cv2.BORDER_REFLECT)
blur = cv2.GaussianBlur(pad, (0, 0), 18) * 0.55
ramp = np.ones(W, np.float32)
fade = 60
ramp[:pl] = 0; ramp[pl + nw:] = 0
ramp = cv2.GaussianBlur(ramp.reshape(1, -1), (0, 0), fade).reshape(-1)
full = (pad * ramp[None, :, None] + blur * (1 - ramp[None, :, None])).astype(np.uint8)
A = cv2.copyMakeBorder(a, 0, 0, pl, pr, cv2.BORDER_CONSTANT, value=0)
cv2.imwrite(out + "/full.jpg", full, [cv2.IMWRITE_JPEG_QUALITY, 86])
# background plate: remove the character (dilated mask), inpaint at half size
hole = (cv2.dilate((A > 40).astype(np.uint8) * 255, np.ones((27, 27), np.uint8)))
valid = (hole == 0).astype(np.float32)
inp = np.zeros_like(full, np.float32)
for sg in (60, 25):
    num = cv2.GaussianBlur(full.astype(np.float32) * valid[:, :, None], (0, 0), sg)
    den = cv2.GaussianBlur(valid, (0, 0), sg)[:, :, None]
    est = num / np.maximum(den, 1e-4)
    inp = est if sg == 60 else np.where(den > .25, est, inp)
inp = inp * 0.85
m = cv2.GaussianBlur(hole.astype(np.float32) / 255, (0, 0), 6)[:, :, None]
plate = (inp * m + full * (1 - m)).astype(np.uint8)
cv2.imwrite(out + "/bg.jpg", plate, [cv2.IMWRITE_JPEG_QUALITY, 86])
# foreground: character only
fg = np.dstack([full[:, :, ::-1], A])
Image.fromarray(fg, "RGBA").save(out + "/fg.webp", quality=88, method=6)
Image.fromarray(fg, "RGBA").resize((W // 3, H // 3)).save(out + "/fg_preview.png")
print("ok", W, H, pl)
