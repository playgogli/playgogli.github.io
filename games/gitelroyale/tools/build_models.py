"""בונה את כל המודלים של GitelRoyale ב-Blender ומייצא ל-GLB.
הרצה:  <python עם bpy> tools/build_models.py
יוצא:  assets/map.glb, assets/soldier.glb, assets/weapons.glb

ב-Blender: X ימינה, Y קדימה, Z למעלה. בייצוא ל-glTF: Blender +Y הופך ל- -Z של three.js (קדימה),
ולכן נשקים ודמויות "מסתכלים" ל-+Y כאן.
מיקום במפה: three (x, y, z)  ->  Blender (x, -z, y).
"""
import bpy, bmesh, json, math, os, random
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX = os.path.join(ROOT, "assets", "tex")
OUT = os.path.join(ROOT, "assets")
random.seed(3)

# ------------------------------------------------------------------ כלים
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

_mats = {}
def mat(name, color=(0.5, 0.5, 0.5), rough=0.7, metal=0.0, tex=None, emit=None, emit_strength=3.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if tex:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(TEX, tex), check_existing=True)
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    _mats[name] = m
    return m

def activate(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

def apply_all(o):
    activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

def bevel(o, w=0.02, seg=1):
    if w <= 0:
        return
    m = o.modifiers.new("bev", "BEVEL")
    m.width = w; m.segments = seg; m.limit_method = "ANGLE"
    activate(o); bpy.ops.object.modifier_apply(modifier=m.name)

def box_uv(o, scale=1.0, fit=False, vscale=None, v0=0.0):
    """מיפוי UV לפי הכיוון של כל פאה (קוביה). fit=True: כל פאה מקבלת 0..1 (לארגזים)."""
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify()
    mw = o.matrix_world
    co = [mw @ v.co for v in bm.verts]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    size = mx - mn
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = mw @ l.vert.co
            if ax == 2:      a, b, sa, sb, ma, mb = p.x, p.y, size.x, size.y, mn.x, mn.y
            elif ax == 1:    a, b, sa, sb, ma, mb = p.x, p.z, size.x, size.z, mn.x, mn.z
            else:            a, b, sa, sb, ma, mb = p.y, p.z, size.y, size.z, mn.y, mn.z
            if fit:
                l[uv].uv = ((a - ma) / max(sa, 1e-4), (b - mb) / max(sb, 1e-4))
            else:
                vb = (b - v0) / vscale if (vscale and ax != 2) else b / scale
                l[uv].uv = (a / scale, vb)
    bm.to_mesh(me); bm.free()

def box(name, size, loc, material, bv=0.02, seg=1, rot=None, uv=1.0, fit=False, vscale=None, v0=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    if rot:
        o.rotation_euler = rot
    apply_all(o)
    bevel(o, min(bv, min(size) * 0.45), seg)
    box_uv(o, uv, fit, vscale, v0)
    o.data.materials.append(material)
    return o

def cyl(name, r, depth, loc, material, rot=None, verts=16, smooth=True, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=depth, vertices=verts, location=loc)
    o = bpy.context.active_object
    o.name = name
    if rot:
        o.rotation_euler = rot
    apply_all(o)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = abs(p.normal.z) < 0.9 if not rot else True
    box_uv(o, 0.5)
    o.data.materials.append(material)
    return o

def limb(name, p1, p2, thick, material, bv=0.02):
    """קופסה בין שתי נקודות (לגפיים)."""
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    o = box(name, (thick[0], thick[1], d.length), (p1 + p2) / 2, material, bv)
    q = d.to_track_quat("Z", "Y")
    # הקופסה נבנתה ישרה סביב מרכזה (location = אמצע); מסובבים את הרשת
    o.data.transform(q.to_matrix().to_4x4())
    return o

def join(objs, name):
    objs = [o for o in objs if o]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    return o

def set_origin(o, point):
    bpy.context.scene.cursor.location = point
    activate(o)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e

def parent(child, par):
    mw = child.matrix_world.copy()
    child.parent = par
    child.matrix_world = mw

def text(body, size, loc, rot, material, extrude=0.03):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.active_object
    o.data.body = body
    o.data.size = size
    o.data.extrude = extrude
    o.data.align_x = "CENTER"; o.data.align_y = "CENTER"
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    o.data.materials.clear()
    o.data.materials.append(material)
    return o

def export(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_image_format="AUTO")
    print("exported", path, os.path.getsize(path) // 1024, "KB")

def B(x, z, y=0.0):
    """מיקום three.js -> Blender"""
    return (x, -z, y)

# ------------------------------------------------------------------ חומרים משותפים
def common_mats():
    return dict(
        concrete=mat("Concrete", (1, 1, 1), 0.9, tex="concrete.jpg"),
        asphalt=mat("Asphalt", (1, 1, 1), 0.95, tex="asphalt.jpg"),
        crate=mat("CrateWood", (1, 1, 1), 0.85, tex="crate.jpg"),
        hazard=mat("Hazard", (1, 1, 1), 0.7, tex="hazard.jpg"),
        siding=mat("Siding", (1, 1, 1), 0.55, 0.3, tex="siding.jpg"),
        steel=mat("Steel", (0.18, 0.19, 0.2), 0.45, 0.85),
        dark=mat("DarkMetal", (0.06, 0.06, 0.065), 0.5, 0.6),
        yellow=mat("PaintYellow", (0.85, 0.62, 0.08), 0.55, 0.2),
        red=mat("PaintRed", (0.62, 0.1, 0.08), 0.55, 0.2),
        white=mat("PaintWhite", (0.85, 0.85, 0.82), 0.6),
        lamp=mat("Lamp", (1, 0.8, 0.5), 0.3, emit=(1, 0.72, 0.38), emit_strength=6),
        glass=mat("WindowGlow", (0.25, 0.3, 0.32), 0.2, emit=(0.95, 0.75, 0.45), emit_strength=1.4),
        roofm=mat("RoofMetal", (0.32, 0.33, 0.34), 0.6, 0.5),
        rubber=mat("Rubber", (0.04, 0.04, 0.04), 0.9),
    )

# ------------------------------------------------------------------ מפה
def build_map():
    reset()
    M = common_mats()
    L = json.load(open(os.path.join(OUT, "layout.json")))
    W, D = L["width"], L["depth"]
    parts = []

    # קרקע
    g = box("ground", (W + 60, D + 60, 0.2), (0, 0, -0.1), M["asphalt"], 0, uv=6.0)
    parts.append(g)
    # סימוני צבע על הקרקע: אזורי ספאון וקווי נתיבים
    for sx, m in ((-43, mat("ZoneRed", (0.7, 0.16, 0.12), 0.8)), (43, mat("ZoneBlue", (0.14, 0.32, 0.7), 0.8))):
        for dz in (-8, 8):
            parts.append(box("zone", (8, 0.25, 0.012), B(sx, dz, 0.006), m, 0))
        for dx in (-4, 4):
            parts.append(box("zone", (0.25, 16, 0.012), B(sx + dx, 0, 0.006), m, 0))
    for z in (-21, 21):
        for x in range(-40, 41, 6):
            parts.append(box("lane", (3, 0.18, 0.012), B(x, z, 0.006), M["yellow"], 0))

    for i, it in enumerate(L["items"]):
        t, x, z, w, d, h, y = it["type"], it["x"], it["z"], it["w"], it["d"], it["h"], it["y"]
        c = B(x, z, y + h / 2)
        if t == "wall":
            parts.append(box(f"wall{i}", (w, d, h), c, M["concrete"], 0.05, uv=3.0))
            # כרכוב עליון
            parts.append(box(f"cap{i}", (w + 0.2 if w > d else w + 0.2, d + 0.2, 0.25), B(x, z, y + h + 0.1), M["concrete"], 0.03, uv=3.0))
        elif t == "container":
            along_x = w > d
            tm = mat("Cont_" + it["color"], (1, 1, 1), 0.55, 0.35, tex=f"container_{it['color']}.jpg")
            body = box(f"cont{i}", (w - 0.08, d - 0.08, h - 0.08), c, tm, 0.03, uv=2.6, vscale=h, v0=y)
            parts.append(body)
            # מסגרת: קורות עליונות/תחתונות ופינות יציקה
            L1, L2 = (w, d) if along_x else (d, w)
            for zz in (y + 0.06, y + h - 0.06):
                if along_x:
                    for dz in (-d / 2 + 0.06, d / 2 - 0.06):
                        parts.append(box("rail", (w, 0.12, 0.12), B(x, z + dz, zz), M["dark"], 0.01))
                else:
                    for dx in (-w / 2 + 0.06, w / 2 - 0.06):
                        parts.append(box("rail", (0.12, d, 0.12), B(x + dx, z, zz), M["dark"], 0.01))
            for sx in (-1, 1):
                for sz in (-1, 1):
                    for zz in (y + 0.1, y + h - 0.1):
                        parts.append(box("corner", (0.2, 0.2, 0.2), B(x + sx * (w / 2 - 0.1), z + sz * (d / 2 - 0.1), zz), M["dark"], 0.02))
            # דלתות עם מוטות נעילה בצד אחד
            if along_x:
                ex = x + (w / 2) * (1 if x <= 0 else -1)
                for k in (-0.75, -0.3, 0.3, 0.75):
                    parts.append(cyl("bar", 0.025, h - 0.3, B(ex + (0.04 if x <= 0 else -0.04), z + k * d / 2, y + h / 2), M["steel"], verts=8))
            else:
                ez = z + (d / 2) * (1 if z <= 0 else -1)
                for k in (-0.75, -0.3, 0.3, 0.75):
                    parts.append(cyl("bar", 0.025, h - 0.3, B(x + k * w / 2, ez + (0.04 if z <= 0 else -0.04), y + h / 2), M["steel"], verts=8))
        elif t == "crate":
            parts.append(box(f"crate{i}", (w, d, h), c, M["crate"], 0.03, fit=True))
        elif t == "barrel":
            bm = mat(random.choice(["BarrelBlue", "BarrelRed", "BarrelGreen"]),
                     random.choice([(0.12, 0.25, 0.55), (0.55, 0.1, 0.08), (0.18, 0.35, 0.2)]), 0.5, 0.4)
            parts.append(cyl(f"barrel{i}", w / 2, h, c, bm, verts=20))
            for rz in (0.3, 0.65):
                parts.append(cyl("ring", w / 2 + 0.015, 0.035, B(x, z, y + rz), M["dark"], verts=20))
            parts.append(cyl("lid", w / 2 - 0.02, 0.02, B(x, z, y + h + 0.005), M["dark"], verts=20))
        elif t == "barrier":
            parts.append(jersey(f"barrier{i}", x, z, w, d, h, M))
        elif t == "pillar":
            parts.append(box(f"pillar{i}", (w, d, h), c, M["yellow"], 0.03))
            parts.append(box("base", (w + 0.3, d + 0.3, 0.3), B(x, z, 0.15), M["concrete"], 0.04))
        elif t == "roof":
            parts.append(box("roof", (w, d, h), c, M["roofm"], 0.03))
            for k in (-4, 0, 4):
                parts.append(box("beam", (w, 0.25, 0.3), B(x, z + k, y - 0.15), M["yellow"], 0.02))
            parts.append(box("lampbox", (1.2, 0.4, 0.12), B(x, z, y - 0.36), M["dark"], 0.02))
            parts.append(box("lamp", (1.0, 0.25, 0.04), B(x, z, y - 0.43), M["lamp"], 0.0))
        elif t == "warehouse":
            parts += warehouse(i, x, z, w, d, h, M)

    # פנסי רחוב בפינות
    for lx, lz in ((-46, -34), (46, -34), (-46, 34), (46, 34), (-46, 0), (46, 0)):
        inward = -1 if lx > 0 else 1
        parts.append(cyl("pole", 0.09, 8, B(lx, lz, 4), M["steel"], verts=10))
        parts.append(box("arm", (1.6, 0.12, 0.12), B(lx + inward * 0.8, lz, 8), M["steel"], 0.02))
        parts.append(box("head", (0.7, 0.35, 0.16), B(lx + inward * 1.5, lz, 7.92), M["dark"], 0.03))
        parts.append(box("bulb", (0.55, 0.25, 0.03), B(lx + inward * 1.5, lz, 7.83), M["lamp"], 0))

    # מחוץ לחומות: עגורנים וערימות מכולות (נראים מעל הקירות)
    for cx in (-24, 22):
        parts += crane(cx, -D / 2 - 14, M)
    for k, cx in enumerate(range(-40, 41, 13)):
        n = 3 + (k % 3)
        for j in range(n):
            col = ["red", "blue", "green", "orange", "teal"][(k + j) % 5]
            tm = mat("Cont_" + col, (1, 1, 1), 0.55, 0.35, tex=f"container_{col}.jpg")
            parts.append(box("far", (12.2, 2.44, 2.6), B(cx, D / 2 + 6 + (j % 2) * 0.2, 1.3 + j * 2.6), tm, 0.03, uv=2.6, vscale=2.6, v0=j * 2.6))

    m = join(parts, "Map")
    export(os.path.join(OUT, "map.glb"), [m])

def jersey(name, x, z, w, d, h, M):
    along_x = w > d
    L = max(w, d)
    prof = [(-0.31, 0), (-0.31, 0.25), (-0.12, 0.45), (-0.1, h), (0.1, h), (0.12, 0.45), (0.31, 0.25), (0.31, 0)]
    bm = bmesh.new()
    a = [bm.verts.new((-L / 2, px, pz)) for px, pz in prof]
    b = [bm.verts.new((L / 2, px, pz)) for px, pz in prof]
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(M["concrete"])
    if not along_x:
        o.data.transform(Matrix.Rotation(math.pi / 2, 4, "Z"))
    o.location = B(x, z, 0)
    apply_all(o)
    box_uv(o, 1.5)
    # פס אזהרה בתחתית
    parts = [o]
    for s in (-1, 1):
        if along_x:
            parts.append(box("hz", (L - 0.1, 0.02, 0.16), B(x, z + s * 0.315, 0.14), M["hazard"], 0, uv=0.6))
        else:
            parts.append(box("hz", (0.02, L - 0.1, 0.16), B(x + s * 0.315, z, 0.14), M["hazard"], 0, uv=0.6))
    return join(parts, name)

def warehouse(i, x, z, w, d, h, M):
    p = []
    p.append(box(f"wh{i}", (w, d, h), B(x, z, h / 2), M["siding"], 0.05, uv=4.0, vscale=h, v0=0))
    p.append(box("whbase", (w + 0.12, d + 0.12, 1.0), B(x, z, 0.5), M["concrete"], 0.03, uv=2.0))
    p.append(box("whroof", (w + 0.8, d + 0.8, 0.4), B(x, z, h + 0.2), M["roofm"], 0.04))
    for k in (-0.3, 0.3):
        p.append(box("vent", (1.2, 1.2, 0.8), B(x + k * w, z, h + 0.8), M["steel"], 0.05))
    # הצד שפונה למרכז המפה: דלת גלילה, חלונות ושלט
    face = 1 if x < 0 else -1            # כיוון x לעבר המרכז
    fx = x + face * (w / 2)
    p.append(box("door", (0.1, 4.2, 4.4), B(fx + face * 0.03, z, 2.2), M["steel"], 0.02))
    for k in range(6):
        p.append(box("doorrib", (0.13, 4.2, 0.06), B(fx + face * 0.05, z, 0.5 + k * 0.7), M["dark"], 0))
    for k in (-1, 1):
        p.append(box("win", (0.08, 2.2, 0.7), B(fx + face * 0.02, z + k * 3.2, 6.2), M["glass"], 0.01))
    sign = text("GITEL PORT", 0.9, B(fx + face * 0.08, z, 5.1), (math.pi / 2, 0, face * math.pi / 2), M["white"], 0.04)
    p.append(sign)
    # גם הצד הפונה לנתיב (צפון/דרום של המחסן)
    zf = 1 if z < 0 else -1
    fz = z + zf * (d / 2)
    for k in (-0.25, 0.25):
        p.append(box("win2", (2.4, 0.08, 0.7), B(x + k * w, fz + zf * 0.02, 6.2), M["glass"], 0.01))
    p.append(box("lampw", (0.6, 0.3, 0.12), B(x, fz + zf * 0.2, 5.0), M["lamp"], 0.01))
    return p

def crane(cx, cz, M):
    p = []
    Y = M["yellow"]
    H = 26
    for sx in (-6, 6):
        for sz in (-4, 4):
            p.append(box("leg", (0.8, 0.8, H), B(cx + sx, cz + sz, H / 2), Y, 0.05))
        # חיזוקים אלכסוניים
        p.append(limb("brace", B(cx + sx, cz - 4, 2), B(cx + sx, cz + 4, H - 4), (0.4, 0.4), Y))
        p.append(limb("brace", B(cx + sx, cz + 4, 2), B(cx + sx, cz - 4, H - 4), (0.4, 0.4), Y))
    for sz in (-4, 4):
        p.append(box("top", (14, 1.0, 1.2), B(cx, cz + sz, H), Y, 0.05))
    # זרוע ארוכה מעל המים
    p.append(box("boom", (2.0, 46, 1.6), B(cx, cz + 8, H + 1.4), Y, 0.06))
    p.append(box("cab", (3, 3, 2.4), B(cx + 2.5, cz - 2, H - 1.8), M["white"], 0.08))
    p.append(box("trolley", (2.6, 2.6, 1.2), B(cx, cz + 14, H + 0.1), M["red"], 0.06))
    p.append(cyl("cable", 0.05, 10, B(cx, cz + 14, H - 5.2), M["dark"], verts=6))
    p.append(box("spreader", (2.6, 6.5, 0.4), B(cx, cz + 14, H - 10.4), M["red"], 0.04))
    p.append(box("warn", (0.4, 0.4, 0.3), B(cx, cz - 13, H + 2.4), M["lamp"], 0.05))
    return p

# ------------------------------------------------------------------ חייל
def build_soldier():
    reset()
    fab = mat("Fabric", (0.30, 0.31, 0.29), 0.85, tex="fabric.jpg")
    vest = mat("Vest", (0.38, 0.36, 0.30), 0.8)
    dark = mat("Gear", (0.08, 0.08, 0.08), 0.7)
    boots = mat("Boots", (0.12, 0.10, 0.08), 0.6)
    team = mat("Team", (0.8, 0.15, 0.12), 0.6)
    visor = mat("Visor", (0.02, 0.02, 0.03), 0.08, 0.9)
    helm = mat("Helmet", (0.26, 0.27, 0.24), 0.6)

    root = empty("Soldier")
    # רגליים (ציר במפרק הירך)
    legs = []
    for s, nm in ((-1, "LegL"), (1, "LegR")):
        hx = s * 0.11
        prts = [
            box("thigh", (0.17, 0.19, 0.44), (hx, 0, 0.73), fab, 0.03),
            box("shin", (0.14, 0.16, 0.42), (hx, 0.01, 0.3), fab, 0.03),
            box("knee", (0.15, 0.06, 0.13), (hx, 0.09, 0.5), dark, 0.02),
            box("boot", (0.15, 0.29, 0.13), (hx, 0.05, 0.065), boots, 0.03),
            box("pocket", (0.05, 0.12, 0.14), (hx + s * 0.1, 0, 0.72), fab, 0.02),
        ]
        leg = join(prts, nm)
        set_origin(leg, (hx, 0, 0.95))
        parent(leg, root)
        legs.append(leg)
    pelvis = join([
        box("pelvis", (0.36, 0.22, 0.2), (0, 0, 0.98), fab, 0.03),
        box("belt", (0.38, 0.24, 0.06), (0, 0, 1.06), dark, 0.02),
        box("pouch", (0.1, 0.06, 0.1), (0.14, 0.13, 1.0), vest, 0.02),
        box("pouch", (0.1, 0.06, 0.1), (-0.14, 0.13, 1.0), vest, 0.02),
        box("holster", (0.06, 0.12, 0.2), (0.22, 0.02, 0.92), dark, 0.02),
    ], "Pelvis")
    parent(pelvis, root)

    upper = empty("Upper", (0, 0, 1.05), root)
    torso_parts = [
        box("torso", (0.40, 0.24, 0.48), (0, 0, 1.33), fab, 0.04),
        box("vest", (0.44, 0.31, 0.40), (0, 0, 1.33), vest, 0.03),
        box("teamF", (0.30, 0.02, 0.16), (0, 0.165, 1.40), team, 0.0),
        box("teamB", (0.30, 0.02, 0.16), (0, -0.165, 1.40), team, 0.0),
        box("collar", (0.30, 0.22, 0.06), (0, 0, 1.58), vest, 0.02),
        box("neck", (0.12, 0.12, 0.08), (0, 0, 1.62), fab, 0.02),
        box("pack", (0.32, 0.14, 0.34), (0, -0.23, 1.33), vest, 0.04),
        box("radio", (0.08, 0.06, 0.2), (0.12, -0.3, 1.5), dark, 0.02),
        cyl("antenna", 0.008, 0.35, (0.12, -0.3, 1.75), dark, verts=6),
    ]
    for k in (-0.11, 0, 0.11):
        torso_parts.append(box("mag", (0.08, 0.06, 0.14), (k, 0.18, 1.24), vest, 0.015))
    for s in (-1, 1):
        torso_parts.append(box("patch", (0.02, 0.1, 0.08), (s * 0.27, 0, 1.47), team, 0))
    torso = join(torso_parts, "TorsoMesh")
    parent(torso, upper)

    head_parts = [
        box("headm", (0.21, 0.24, 0.25), (0, 0.01, 1.77), fab, 0.07, seg=3),
        box("goggles", (0.2, 0.05, 0.07), (0, 0.13, 1.8), visor, 0.02),
        box("strap", (0.22, 0.22, 0.03), (0, 0.0, 1.8), dark, 0.01),
        box("mic", (0.03, 0.1, 0.03), (0.08, 0.13, 1.7), dark, 0.01),
    ]
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.155, location=(0, 0, 1.83), segments=16, ring_count=8)
    hm = bpy.context.active_object; hm.scale = (1.0, 1.12, 0.85); apply_all(hm)
    bm = bmesh.new(); bm.from_mesh(hm.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.03], context="VERTS")
    bm.to_mesh(hm.data); bm.free()
    for p in hm.data.polygons:
        p.use_smooth = True
    hm.data.materials.append(helm); box_uv(hm, 0.3)
    head_parts.append(hm)
    for sx in (-1, 1):
        head_parts.append(box("hpatch", (0.03, 0.1, 0.06), (sx * 0.15, -0.01, 1.86), team, 0.01))
    head_parts.append(box("nvg", (0.06, 0.05, 0.05), (0, 0.16, 1.92), dark, 0.01))
    head = join(head_parts, "Head")
    set_origin(head, (0, 0, 1.62))
    parent(head, upper)

    # ידיים בתנוחת אחיזת נשק (קדימה = +Y)
    R_sh, R_el, R_hd = (0.25, 0.0, 1.47), (0.27, 0.12, 1.18), (0.09, 0.36, 1.24)
    L_sh, L_el, L_hd = (-0.25, 0.0, 1.47), (-0.24, 0.26, 1.2), (-0.03, 0.6, 1.28)
    arm_parts = [
        limb("uR", R_sh, R_el, (0.13, 0.13), fab, 0.03), limb("fR", R_el, R_hd, (0.11, 0.11), fab, 0.03),
        limb("uL", L_sh, L_el, (0.13, 0.13), fab, 0.03), limb("fL", L_el, L_hd, (0.11, 0.11), fab, 0.03),
        box("gR", (0.09, 0.1, 0.1), R_hd, dark, 0.03), box("gL", (0.09, 0.1, 0.1), L_hd, dark, 0.03),
        box("shR", (0.16, 0.18, 0.12), (0.25, 0, 1.52), vest, 0.03), box("shL", (0.16, 0.18, 0.12), (-0.25, 0, 1.52), vest, 0.03),
    ]
    arms = join(arm_parts, "Arms")
    parent(arms, upper)
    empty("GunSocket", (0.09, 0.36, 1.24), upper)

    export(os.path.join(OUT, "soldier.glb"), [root])

# ------------------------------------------------------------------ נשקים
def build_weapons():
    reset()
    poly = mat("Polymer", (0.07, 0.07, 0.075), 0.6)
    metal = mat("Gunmetal", (0.13, 0.135, 0.14), 0.35, 0.9)
    tan = mat("TanFurniture", (0.52, 0.45, 0.33), 0.75)
    olive = mat("Olive", (0.27, 0.31, 0.2), 0.7)
    lens = mat("Lens", (0.05, 0.1, 0.12), 0.05, 0.5)
    dot = mat("RedDot", (1, 0.1, 0.05), 0.3, emit=(1, 0.08, 0.04), emit_strength=8)
    glove = mat("Glove", (0.07, 0.07, 0.07), 0.8)
    sleeve = mat("Sleeve", (0.3, 0.31, 0.29), 0.85, tex="fabric.jpg")
    accent = mat("Accent", (0.85, 0.35, 0.08), 0.5)
    X = (math.pi / 2, 0, 0)   # סיבוב צילינדר לכיוון +Y
    roots = []

    def hands(name, grip, fore):
        """כפפות ושרוולים לתצוגת גוף ראשון."""
        hp = [box("gr", (0.065, 0.09, 0.1), grip, glove, 0.03),
              limb("slR", (grip[0] + 0.02, grip[1] - 0.02, grip[2] - 0.02), (grip[0] + 0.1, grip[1] - 0.42, grip[2] - 0.16), (0.085, 0.085), sleeve, 0.03)]
        if fore:
            hp += [box("gl", (0.07, 0.1, 0.08), fore, glove, 0.03),
                   limb("slL", (fore[0] - 0.02, fore[1] - 0.03, fore[2] - 0.03), (fore[0] - 0.16, fore[1] - 0.5, fore[2] - 0.2), (0.085, 0.085), sleeve, 0.03)]
        return join(hp, name + "_hands")

    def finish(name, body_parts, muzzle, grip, fore):
        r = empty(name)
        body = join(body_parts, name + "_body"); parent(body, r)
        h = hands(name, grip, fore); parent(h, r)
        empty(name + "_muzzle", muzzle, r)
        roots.append(r)

    # Rifle "GR-7"
    p = [
        box("recv", (0.055, 0.36, 0.085), (0, 0.12, 0.045), metal, 0.008),
        box("upper", (0.05, 0.36, 0.03), (0, 0.12, 0.1), poly, 0.006),
        box("hguard", (0.06, 0.30, 0.07), (0, 0.45, 0.05), tan, 0.012),
        box("rail", (0.025, 0.5, 0.012), (0, 0.28, 0.122), metal, 0.003),
        cyl("barrel", 0.011, 0.2, (0, 0.68, 0.055), metal, X, 10),
        cyl("brake", 0.018, 0.06, (0, 0.8, 0.055), poly, X, 10),
        box("stock", (0.045, 0.24, 0.09), (0, -0.2, 0.03), tan, 0.015),
        box("butt", (0.05, 0.03, 0.13), (0, -0.33, 0.02), poly, 0.01),
        box("cheek", (0.04, 0.12, 0.03), (0, -0.16, 0.09), tan, 0.008),
        box("tube", (0.03, 0.12, 0.03), (0, -0.04, 0.06), poly, 0.006),
        box("grip", (0.035, 0.05, 0.11), (0, 0.0, -0.045), poly, 0.01, rot=(math.radians(-15), 0, 0)),
        box("mag", (0.03, 0.07, 0.17), (0, 0.17, -0.07), poly, 0.008, rot=(math.radians(12), 0, 0)),
        box("guard", (0.012, 0.06, 0.008), (0, 0.06, -0.012), metal, 0.002),
        box("optbase", (0.03, 0.06, 0.02), (0, 0.15, 0.138), metal, 0.004),
        cyl("opt", 0.022, 0.09, (0, 0.15, 0.17), poly, X, 14),
        cyl("lensf", 0.018, 0.004, (0, 0.196, 0.17), lens, X, 14),
        box("dot", (0.004, 0.002, 0.004), (0, 0.13, 0.17), dot, 0),
        box("stripe", (0.061, 0.02, 0.071), (0, 0.33, 0.05), accent, 0.0),
    ]
    finish("Rifle", p, (0, 0.84, 0.055), (0, 0.0, -0.04), (0, 0.45, 0.0))

    # SMG "Hornet"
    p = [
        box("recv", (0.05, 0.28, 0.08), (0, 0.1, 0.04), poly, 0.01),
        box("top", (0.045, 0.28, 0.02), (0, 0.1, 0.09), metal, 0.004),
        cyl("supp", 0.021, 0.2, (0, 0.34, 0.05), metal, X, 14),
        box("vgrip", (0.03, 0.035, 0.08), (0, 0.2, -0.03), poly, 0.008),
        box("grip", (0.033, 0.045, 0.1), (0, 0.0, -0.04), poly, 0.01, rot=(math.radians(-12), 0, 0)),
        box("mag", (0.025, 0.035, 0.16), (0, 0.06, -0.08), metal, 0.006),
        limb("stockA", (0.015, -0.04, 0.07), (0.015, -0.24, 0.05), (0.012, 0.012), metal, 0.002),
        limb("stockB", (-0.015, -0.04, 0.02), (-0.015, -0.24, 0.0), (0.012, 0.012), metal, 0.002),
        box("butt", (0.04, 0.015, 0.09), (0, -0.25, 0.025), poly, 0.005),
        box("sight", (0.02, 0.03, 0.025), (0, 0.02, 0.112), metal, 0.003),
        box("sightf", (0.01, 0.01, 0.02), (0, 0.22, 0.105), metal, 0.002),
        box("band", (0.051, 0.03, 0.081), (0, 0.16, 0.04), accent, 0.0),
    ]
    finish("SMG", p, (0, 0.45, 0.05), (0, 0.0, -0.035), (0, 0.2, -0.05))

    # Pistol "Viper"
    p = [
        box("slide", (0.03, 0.19, 0.034), (0, 0.06, 0.05), metal, 0.006),
        box("frame", (0.028, 0.15, 0.025), (0, 0.05, 0.022), poly, 0.005),
        box("grip", (0.03, 0.05, 0.11), (0, -0.01, -0.035), poly, 0.01, rot=(math.radians(-14), 0, 0)),
        cyl("muz", 0.007, 0.01, (0, 0.157, 0.05), poly, X, 8),
        box("rsight", (0.022, 0.012, 0.01), (0, -0.025, 0.072), poly, 0.002),
        box("fsight", (0.006, 0.008, 0.009), (0, 0.145, 0.071), dot, 0.0),
        box("serr", (0.031, 0.04, 0.02), (0, -0.01, 0.055), poly, 0.002),
    ]
    finish("Pistol", p, (0, 0.165, 0.05), (0, 0.0, -0.03), None)

    # Sniper "Longshot"
    p = [
        box("recv", (0.05, 0.3, 0.07), (0, 0.08, 0.04), metal, 0.008),
        box("stock", (0.055, 0.62, 0.07), (0, 0.05, 0.0), olive, 0.015),
        box("butt", (0.05, 0.2, 0.14), (0, -0.3, -0.01), olive, 0.02),
        box("cheek", (0.045, 0.16, 0.04), (0, -0.24, 0.07), olive, 0.01),
        cyl("barrel", 0.014, 0.62, (0, 0.6, 0.05), metal, X, 12),
        cyl("brake", 0.02, 0.07, (0, 0.93, 0.05), metal, X, 12),
        cyl("scope", 0.022, 0.28, (0, 0.1, 0.13), poly, X, 16),
        cyl("bellF", 0.032, 0.07, (0, 0.27, 0.13), poly, X, 16, r2=0.022),
        cyl("bellR", 0.026, 0.05, (0, -0.06, 0.13), poly, X, 16),
        cyl("lens", 0.028, 0.004, (0, 0.307, 0.13), lens, X, 16),
        box("mount", (0.02, 0.18, 0.04), (0, 0.1, 0.09), metal, 0.004),
        cyl("turret", 0.012, 0.03, (0, 0.1, 0.16), metal, None, 10),
        limb("bolt", (0.03, -0.02, 0.06), (0.07, -0.03, 0.05), (0.012, 0.012), metal, 0.003),
        cyl("knob", 0.014, 0.02, (0.075, -0.03, 0.05), metal, (0, math.pi / 2, 0), 10),
        box("grip", (0.035, 0.05, 0.1), (0, -0.06, -0.05), olive, 0.01, rot=(math.radians(-18), 0, 0)),
        box("mag", (0.03, 0.07, 0.07), (0, 0.1, -0.05), metal, 0.006),
        limb("bipodA", (0.02, 0.42, 0.02), (0.02, 0.72, 0.0), (0.012, 0.012), poly, 0.002),
        limb("bipodB", (-0.02, 0.42, 0.02), (-0.02, 0.72, 0.0), (0.012, 0.012), poly, 0.002),
    ]
    finish("Sniper", p, (0, 0.97, 0.05), (0, -0.06, -0.04), (0, 0.32, -0.01))

    export(os.path.join(OUT, "weapons.glb"), roots)

if __name__ == "__main__":
    import sys
    which = sys.argv[-1] if len(sys.argv) > 1 and sys.argv[-1] in ("map", "soldier", "weapons") else "all"
    if which in ("all", "weapons"): build_weapons()
    if which in ("all", "soldier"): build_soldier()
    if which in ("all", "map"): build_map()
