"""מפת "נמל גיטל" — מגדיר את כל הקופסאות במפה (מכולות, מחסנים, ארגזים, מחסומים).
הקובץ assets/layout.json משמש גם את Blender (לבניית המודלים) וגם את המשחק (התנגשויות, ניווט בוטים, קו ראייה).
קואורדינטות של המשחק (three.js): x מזרח, y למעלה, z דרום. מטרים.
כל פריט: type, x, z (מרכז), w (רוחב ב-x), d (עומק ב-z), h (גובה), y (תחתית).
המפה סימטרית: מגדירים את הצד המערבי וממראים למזרח.
"""
import json, os

W, D, WALL_H = 96, 72, 7.0
items = []
C20, C40, CH, CW = 6.1, 12.2, 2.6, 2.44   # מכולות 20 ו-40 רגל

def add(t, x, z, w, d, h, y=0.0, **kw):
    items.append(dict(type=t, x=round(x, 3), z=round(z, 3), w=w, d=d, h=h, y=y, **kw))

def container(x, z, along_x=True, length=C40, color="red", stack=1, y=0.0):
    for i in range(stack):
        add("container", x, z, length if along_x else CW, CW if along_x else length, CH, y + i * CH,
            color=color if i == 0 else {"red": "blue", "blue": "orange", "green": "red", "orange": "green", "teal": "red"}[color])

def crate(x, z, s=1.1, y=0.0):
    add("crate", x, z, s, s, s, y)

def barrel(x, z):
    add("barrel", x, z, 0.62, 0.62, 0.95)

def barrier(x, z, along_x=True):
    add("barrier", x, z, 2.2 if along_x else 0.62, 0.62 if along_x else 2.2, 1.0)

west = []
def half():
    """הצד המערבי (x<0). כל קריאה כאן תשוכפל במראה."""
    # מחסנים בפינות
    add("warehouse", -28, -31, 14, 10, 8.5)
    add("warehouse", -28, 31, 14, 10, 8.5)
    # מכולות בשני קומות שמפרידות בין המסלולים
    container(-14, -17.5, True, C40, "red", 2)
    container(-14, 17.5, True, C40, "green", 2)
    # מכולות בודדות — כיסוי באזור הספאון
    container(-29, -9, False, C20, "blue", 1)
    container(-29, 9, False, C20, "orange", 1)
    container(-21.5, -3.2, True, C20, "teal", 1)
    container(-11, 0.8, False, C20, "orange", 1)        # חוסם את קו הראייה באמצע
    container(-41, -27, False, C20, "green", 1)
    container(-41, 27, False, C20, "blue", 1)
    # ארגזים
    crate(-40, -9); crate(-40, 9); crate(-41.1, 9)
    crate(-21, -24); crate(-21, -24, y=1.1); crate(-19.9, -24)
    crate(-21, 24); crate(-19.9, 24); crate(-19.9, 24, y=1.1)
    crate(-16, 3.5); crate(-16, 4.6)
    crate(-9, -30); crate(-9, 30)
    # חביות
    barrel(-37, -21); barrel(-36.3, -21.6); barrel(-37.4, -21.9)
    barrel(-37, 21); barrel(-36.3, 21.6)
    barrel(-24, 0.5)
    # מחסומי בטון
    barrier(-12, -28); barrier(-12, 28)
    barrier(-33, -16, False); barrier(-33, 16, False)
    barrier(-8, -8.5); barrier(-8, 8.5)

half()
for it in list(items):
    m = dict(it); m["x"] = -it["x"]
    if m["type"] == "container":   # צבעים שונים בצד השני
        m["color"] = {"red": "orange", "green": "blue", "blue": "green", "orange": "red", "teal": "teal"}[it["color"]]
    items.append(m)

# מרכז המפה
for px in (-5.5, 5.5):
    for pz in (-5.5, 5.5):
        add("pillar", px, pz, 0.5, 0.5, 4.2)
add("roof", 0, 0, 13, 13, 0.35, 4.2)                     # סככה במרכז
crate(-0.55, 0); crate(0.55, 0); crate(0, 0, y=1.1)        # ארגזים מתחת לסככה
container(0, -24.8, True, C40, "teal", 2)                  # חומות מכולות צפון/דרום
container(0, 24.8, True, C40, "teal", 2)
crate(-3, -31); crate(3, 31)
barrier(0, -14); barrier(0, 14)

# קירות היקפיים
T = 1.0
add("wall", 0, -D / 2 - T / 2, W + 2 * T, T, WALL_H)
add("wall", 0, D / 2 + T / 2, W + 2 * T, T, WALL_H)
add("wall", -W / 2 - T / 2, 0, T, D, WALL_H)
add("wall", W / 2 + T / 2, 0, T, D, WALL_H)

layout = dict(
    name="נמל גיטל", width=W, depth=D,
    spawns=dict(
        raiders=[[-43, z] for z in (-6, -3, 0, 3, 6)],
        wardens=[[43, z] for z in (6, 3, 0, -3, -6)],
    ),
    # נקודות שהבוטים הולכים אליהן
    points=[[x, z] for x in (-30, -18, -6, 6, 18, 30) for z in (-30, -21, -10, 0, 10, 21, 30)],
    items=items,
)
out = os.path.join(os.path.dirname(__file__), "..", "assets", "layout.json")
json.dump(layout, open(out, "w"), ensure_ascii=False, indent=0)
print(len(items), "items ->", out)
