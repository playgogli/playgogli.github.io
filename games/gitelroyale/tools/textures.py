"""מייצר טקסטורות פרוצדורליות ל-assets/tex (משמשות את Blender בבניית המודלים)."""
import os, numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "tex")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
N = 512

def noise(n=N, scale=8, octaves=5):
    """רעש fractal שחוזר על עצמו (tileable)."""
    out = np.zeros((n, n))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = scale * 2 ** o
        g = rng.random((s, s))
        img = Image.fromarray((g * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
        # הופכים לרציף: ממצעים עם הזזה
        a = np.asarray(img, float) / 255
        out += amp * a; tot += amp; amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())

def save(name, arr, q=88):
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    Image.fromarray(arr).save(os.path.join(OUT, name), quality=q)

def rgb(gray, c):
    return np.stack([gray * c[0], gray * c[1], gray * c[2]], -1)

# בטון
n = noise(scale=6); f = noise(scale=48, octaves=2)
g = 0.72 + 0.18 * n + 0.08 * f
spots = noise(scale=10) > 0.78
g[spots] *= 0.86
save("concrete.jpg", rgb(g * 255, (1.0, 0.98, 0.94)))

# אספלט של הנמל עם פסי צבע מתקלפים
n = noise(scale=16); f = noise(scale=128, octaves=1)
g = 0.30 + 0.10 * n + 0.10 * f
asp = rgb(g * 255, (1, 1, 1.03))
save("asphalt.jpg", asp)

# פח גלי (לבן-אפור, הצבע מגיע מהחומר), עם חלודה בתחתית
y = np.arange(N)[:, None]; x = np.arange(N)[None, :]
ribs = 0.5 + 0.5 * np.sin(x / N * 2 * np.pi * 16)
ribs = np.repeat(ribs, N, 0)
n = noise(scale=12)
g = 0.70 + 0.22 * ribs + 0.10 * (n - 0.5)
rust = (noise(scale=8) * (y / N) ** 3) > 0.42
base = rgb(g * 255, (1, 1, 1))
base[rust] = base[rust] * np.array([0.75, 0.52, 0.38])
frame = np.broadcast_to((y < 10) | (y > N - 12), (N, N))
base[frame] *= 0.75
save("corrugated.jpg", base)
# גרסאות צבועות למכולות
for name, c in dict(red=(0.72, 0.20, 0.14), blue=(0.16, 0.32, 0.58), green=(0.22, 0.45, 0.30),
                    orange=(0.86, 0.45, 0.12), teal=(0.12, 0.48, 0.50)).items():
    save(f"container_{name}.jpg", base * np.array(c) * 1.25)

# ארגז עץ: לוחות + מסגרת + X
n = noise(scale=4, octaves=3); grain = noise(scale=64, octaves=1)
planks = ((y // 64) % 2) * 0.06
g = 0.62 + 0.18 * n + 0.10 * grain + planks
wood = rgb(g * 255, (0.86, 0.64, 0.40))
gap = np.broadcast_to((y % 64) < 3, (N, N))
wood[gap] *= 0.45
b = 40
frm = (x < b) | (x > N - b) | (y < b) | (y > N - b)
diag = (np.abs(x - y) < b / 1.3) | (np.abs(x + y - N) < b / 1.3)
for m, k in ((frm, 0.78), (diag & ~frm, 0.84)):
    wood[m] = wood[m] * k
edge = (np.abs(x - b) < 3) | (np.abs(x - (N - b)) < 3) | (np.abs(y - b) < 3) | (np.abs(y - (N - b)) < 3)
wood[edge] *= 0.5
save("crate.jpg", wood)

# פסי אזהרה צהוב-שחור (למחסומים)
stripe = (((x + y) // 48) % 2 == 0)
hz = np.zeros((N, N, 3)); hz[:] = (235, 180, 30); hz[stripe] = (35, 32, 30)
n = noise(scale=10)[..., None]
save("hazard.jpg", hz * (0.82 + 0.25 * n))

# קיר מחסן: פח אנכי עם תפרים וחלונות גבוהים
ribs = 0.5 + 0.5 * np.sin(x / N * 2 * np.pi * 10)
g = 0.68 + 0.18 * np.repeat(ribs, N, 0) + 0.08 * (noise(scale=10) - 0.5)
wh = rgb(g * 255, (0.80, 0.84, 0.86))
seam = np.broadcast_to((x % 128) < 3, (N, N))
wh[seam] *= 0.6
dirt = (y / N) ** 3 * noise(scale=6)
wh *= (1 - 0.35 * dirt)[..., None]
save("siding.jpg", wh)

# בד מדים (לחיילים) — רעש עדין
n = noise(scale=32, octaves=3)
save("fabric.jpg", rgb((0.75 + 0.25 * n) * 255, (0.52, 0.53, 0.46)))

# כביש: קווים צהובים לנקודות ספאון וסימונים
print("textures ->", os.path.abspath(OUT), os.listdir(OUT))
