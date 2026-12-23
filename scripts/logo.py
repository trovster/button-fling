"""The logo: stuffed letters sewn to a cream backing, with a button that has just knocked the N over.
blender -b --factory-startup --python-exit-code 1 -P scripts/logo.py -- <Grandstander 700 as a .ttf> [width] -> brand/logo.png
docs/artwork.md says how to make the .ttf from the npm package."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
args = sys.argv[sys.argv.index('--') + 1:]
WIDTH = int(args[1]) if len(args) > 1 else 1200
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
font = bpy.data.fonts.load(args[0])


def rgb(h):
    return [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def felt(color, tile=0.55, kind='felt', bump=1.0):
    m = bpy.data.materials.new(kind + color)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = 1
    b.inputs['Sheen Weight'].default_value = 0.35
    b.inputs['Sheen Roughness'].default_value = 0.5
    b.inputs['Specular IOR Level'].default_value = 0.1
    at, scale = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    scale.inputs['Scale'].default_value = (tile,) * 3
    l.new(at.outputs['Object'], scale.inputs['Vector'])

    def image(suffix):
        i = n.new('ShaderNodeTexImage')
        i.image = bpy.data.images.load(str(ROOT / f'public/assets/textures/{kind}{suffix}.webp'), check_existing=True)
        if suffix:
            i.image.colorspace_settings.name = 'Non-Color'
        i.projection, i.projection_blend = 'BOX', 0.3
        l.new(scale.outputs['Vector'], i.inputs['Vector'])
        return i
    mix = n.new('ShaderNodeMix'); mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[6].default_value = (*rgb(color), 1)
    l.new(image('').outputs['Color'], mix.inputs[7]); l.new(mix.outputs[2], b.inputs['Base Color'])
    fuzz, rough = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump')
    fuzz.inputs['Scale'].default_value, fuzz.inputs['Detail'].default_value = 38, 6
    rough.inputs['Strength'].default_value, rough.inputs['Distance'].default_value = 0.35 * bump, 0.03
    l.new(at.outputs['Object'], fuzz.inputs['Vector']); l.new(fuzz.outputs['Fac'], rough.inputs['Height']); l.new(rough.outputs['Normal'], b.inputs['Normal'])
    return m


def shiny(color, rough=0.25):
    m = bpy.data.materials.new('shiny' + color); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb(color), 1); b.inputs['Roughness'].default_value = rough
    return m


def text(body, size, offset=0.0, depth=0.0, bevel=0.0, spin=0.0, at=(0, 0, 0), material=None, spacing=1.0, shear=0.0):
    d = bpy.data.curves.new(body, 'FONT')
    d.body, d.font, d.size, d.align_x, d.space_character = body, font, size, 'CENTER', spacing
    d.shear = shear
    d.offset, d.extrude, d.bevel_depth, d.bevel_resolution, d.resolution_u = offset, depth, bevel, 6, 24
    o = bpy.data.objects.new(body, d); scene.collection.objects.link(o)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(spin, 4, 'Z')
    if material:
        d.materials.append(material)
    return o


thread = None
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1)
BALL = bpy.context.object.data
BALL.shade_smooth()
bpy.data.objects.remove(bpy.context.object)


def ball(at, scale, material, turn=0.0):
    o = bpy.data.objects.new('ball', BALL)
    o.location, o.scale, o.rotation_euler = at, scale, (0, 0, turn)
    scene.collection.objects.link(o)
    if not BALL.materials:
        BALL.materials.append(None)
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = material


def stitches(points, z, long, gap, thick, closed=True):
    """Running stitches along a line of points."""
    pts = points + ([points[0]] if closed else [])
    lengths = [(b - a).length for a, b in zip(pts, pts[1:])]
    total = sum(lengths); count = max(3 if closed else 1, round(total / (long + gap)))
    for s in ((i + 0.5) * total / count for i in range(count)):
        for (a, b), k in zip(zip(pts, pts[1:]), lengths):
            if s <= k:
                break
            s -= k
        p, way = a.lerp(b, s / max(k, 1e-6)), (b - a)
        ball((p.x, p.y, z), (long / 2, thick, thick * 0.9), thread, math.atan2(way.y, way.x))


def outline(o):
    """The outside line of a letter, as points in the scene. The holes are left plain."""
    bpy.context.view_layer.update()
    mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    edges = {}
    for poly in mesh.polygons:
        for k in poly.edge_keys:
            edges[k] = edges.get(k, 0) + 1
    near = {}
    for a, b in (k for k, n in edges.items() if n == 1):
        near.setdefault(a, []).append(b); near.setdefault(b, []).append(a)
    loops, seen = [], set()
    for start in near:
        if start in seen:
            continue
        loop, at = [], start
        while at is not None and at not in seen:
            seen.add(at); loop.append(o.matrix_world @ mesh.vertices[at].co)
            at = next((v for v in near[at] if v not in seen), None)
        loops.append(loop)
    size = lambda loop: (max(p.x for p in loop) - min(p.x for p in loop)) * (max(p.y for p in loop) - min(p.y for p in loop))
    return max(loops, key=size)


def inset(loop, by):
    """The same line, further in. Blender's own offset crosses itself in the notches of an N."""
    pts = [p for p, before in zip(loop, loop[-1:] + loop) if (p - before).length > 1e-4]
    way = 1 if sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1])) > 0 else -1
    out = []
    for a, p, b in zip(pts[-1:] + pts, pts, pts[1:] + pts[:1]):
        u, v = (p - a).normalized(), (b - p).normalized()
        n, m = Vector((-u.y, u.x, 0)) * way, Vector((-v.y, v.x, 0)) * way
        out.append(p + (n + m) * by / max(1 + n.dot(m), 0.35))
    return out


CREAM, RED = '#fff0d2', '#ec2440'
thread = felt('#fffaf0', 2, bump=0.4)
backing = felt('#fffaf0', 0.5, bump=0.6)


def flat(points, z, depth, soft, material):
    d = bpy.data.curves.new('strip', 'CURVE'); d.dimensions, d.fill_mode = '2D', 'BOTH'
    s = d.splines.new('POLY'); s.points.add(len(points) - 1); s.use_cyclic_u = True
    for p, (x, y) in zip(s.points, points):
        p.co = (x, y, 0, 1)
    d.extrude, d.bevel_depth, d.bevel_resolution = depth, soft, 5
    d.materials.append(material)
    o = bpy.data.objects.new('strip', d); o.location.z = z; scene.collection.objects.link(o)


def letter(char, size, x, y, spin, material, shear, z=0.0):
    at = Vector((x, y, z))
    text(char, size, 0.14, 0.05, 0.07, spin, at + Vector((0, 0, -0.16)), backing, shear=shear)
    soft = 0.028 if char == 'B' else 0.07  # a round edge sticks out of a sharp notch
    text(char, size, 0, 0.17 - soft, soft, spin, at + Vector((0, 0, 0.12)), material, shear=shear)
    line = text(char, size, 0, 0, 0, spin, at, shear=shear)
    points = inset(outline(line), 0.06); n = len(points); bpy.data.objects.remove(line)
    # Each side is sewn by itself, so that no stitches cross in a corner.
    corners = [i for i in range(n) if (points[i] - points[i - 1]).angle(points[(i + 1) % n] - points[i], 0) > 0.6]
    if not corners:
        return stitches(points, z + 0.3, 0.14, 0.1, 0.024)
    for a, b in zip(corners, corners[1:] + [corners[0] + n]):
        side = [points[i % n] for i in range(a, b + 1)]
        if sum((q - p).length for p, q in zip(side, side[1:])) > 0.2:
            stitches(side, z + 0.3, 0.14, 0.1, 0.024, False)


def width(char, size):
    o = text(char, size); bpy.context.view_layer.update(); w = o.dimensions.x; bpy.data.objects.remove(o)
    return w


def row(name, size, middle, y, materials, gap, bend, shear=0.0):
    """Sets a word along a gentle arch."""
    wide = [width(c, size) for c in name]
    x = -(sum(wide) + gap * (len(name) - 1)) / 2
    for i, (c, w) in enumerate(zip(name, wide)):
        at = x + w / 2
        letter(c, size, middle + at, y - bend * at * at, -2 * bend * at + (0 if shear else 0.035 if i % 2 else -0.035), materials[i], shear)
        x += w + gap


def disc(at, r, deep, material, sx=1.0, sy=1.0, turn=0.0):
    ball(at, (r * sx, r * sy, deep), material, turn)


def wire(points, r, material):
    d = bpy.data.curves.new('wire', 'CURVE'); d.dimensions, d.bevel_depth, d.bevel_resolution, d.use_fill_caps = '3D', r, 8, True
    s = d.splines.new('NURBS'); s.points.add(len(points) - 1); s.use_endpoint_u, s.order_u, s.resolution_u = True, 4, 16
    for p, at in zip(s.points, points):
        p.co = (*at, 1)
    d.materials.append(material); scene.collection.objects.link(bpy.data.objects.new('wire', d))


red = felt(RED, 0.7)
berry = felt('#5a1f2a', 2, bump=0.4)

# BUTTON, with a real one for its O. It has just landed, so the N is on its way over.
SIZE, GAP = 2.95, 0.29
colours = [felt('#35a89c'), felt('#f08a35', 0.7, 'cord'), felt('#5b8fe0', 0.75, 'knit'), felt('#6cbb3a')]
x = -5.08
for i, c in enumerate('BUTT'):
    w = width(c, SIZE); at = x + w / 2
    letter(c, SIZE, at, 0.5 - 0.012 * at * at, -0.024 * at + (0.04 if i % 2 else -0.04), colours[i], 0, 0.04 * (i % 2))
    x += w + GAP
ball((-3.98, 1.17, -0.1), (0.27, 0.27, 0.07), backing)  # behind the notch of the B, where its backing has a nick
R = 1.02
OX, OY = x + R + 0.02, 1.4
letter('N', SIZE, OX + R + 0.98, 0.3, -0.24, felt('#f0597f', 0.7), 0, 0.05)


def dish(points, material, z):
    """A round thing, turned on a lathe: its outline from the middle to the edge."""
    bm = bpy.data.meshes.new('dish'); n = 96; verts, faces = [], []
    for k in range(n):
        a = k / n * math.tau
        verts += [(math.cos(a) * r, math.sin(a) * r, h) for r, h in points]
    m = len(points)
    for k in range(n):
        for q in range(m - 1):
            a, b = k * m + q, (k + 1) % n * m + q
            faces.append((a, a + 1, b + 1, b))
    bm.from_pydata(verts, [], faces); bm.materials.append(material); bm.shade_smooth()
    o = bpy.data.objects.new('dish', bm); o.location, o.rotation_euler = (OX, OY, z), (0.12, -0.2, 0.3); scene.collection.objects.link(o)


bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=R + 0.2, depth=0.14, location=(OX, OY, -0.2))
o = bpy.context.object; o.data.materials.append(backing)
b = o.modifiers.new('soft', 'BEVEL'); b.width, b.segments = 0.06, 6; bpy.ops.object.shade_smooth()
dish([(0, 0.02), (0.66, 0.02), (0.72, 0.1), (0.78, 0.2), (0.86, 0.24), (0.95, 0.22), (1.01, 0.12), (1.02, 0), (0.98, -0.12), (0, -0.14)], shiny('#ffbe1f', 0.22), 0.34)
for a in (0.3, 0.3 + math.pi / 2):
    dx, dy = math.cos(a + math.pi / 4), math.sin(a + math.pi / 4)
    for k in (-1, 1):
        ball((OX + dx * 0.3 * k, OY + dy * 0.3 * k, 0.37), (0.13, 0.13, 0.05), shiny('#5a2a10', 0.6))
    wire([(OX - dx * 0.31, OY - dy * 0.31, 0.3), (OX - dx * 0.24, OY - dy * 0.24, 0.5), (OX + dx * 0.24, OY + dy * 0.24, 0.52), (OX + dx * 0.31, OY + dy * 0.31, 0.3)], 0.062, thread)

# FLING, in a hurry.
x = -4.3
for i, c in enumerate('FLING'):
    w = width(c, 3.55); at = x + w / 2
    letter(c, 3.55, at, -2.14, 0.03 if c == 'G' else 0, red, 0.18, 0.04 * (i % 2))
    x += w + 0.34

# The rest of the name, on a strip of felt.
strip = [(-4.95, -2.26), (4.95, -2.26), (4.62, -2.73), (4.95, -3.2), (-4.95, -3.2)]
flat(strip, 0.5, 0.03, 0.05, felt('#ffc02e'))
thread = berry
for y in (-2.36, -3.1):
    stitches([Vector((-4.7, y, 0)), Vector((4.7, y, 0))], 0.58, 0.15, 0.1, 0.022, False)
text("A FLINGIN' GOOD YARN", 0.72, 0.0, 0.02, 0.013, 0, (-0.05, -2.98, 0.62), berry, 1.06)

# One warm lamp, up and to the left, and a cool one to fill the shadows.
for kind, place, size, power, color in (('AREA', (-7, 9, 13), 5, 4300, '#ffe9c8'), ('AREA', (9, -3, 12), 9, 900, '#a9c4ff'), ('AREA', (0, -10, 7), 8, 380, '#ffc0d0')):
    light = bpy.data.lights.new('lamp', kind); light.size, light.energy, light.color = size, power, rgb(color)
    o = bpy.data.objects.new('lamp', light); o.location = place; scene.collection.objects.link(o)
    o.rotation_euler = (Vector((0, -0.4, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
scene.world = bpy.data.worlds.new('room'); scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.32, 0.34, 0.45, 1); scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
cam = bpy.data.cameras.new('camera'); cam.type, cam.ortho_scale = 'ORTHO', 11.0
o = bpy.data.objects.new('camera', cam); o.location = (0, -0.18, 20); scene.collection.objects.link(o); scene.camera = o

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'METAL'
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = 'GPU', 128 if WIDTH > 800 else 24, True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = WIDTH, WIDTH * 3 // 5
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
scene.render.filepath = str(ROOT / 'brand/logo.png')
bpy.ops.render.render(write_still=True)
