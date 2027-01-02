"""The polished redo of Club Nova's furniture (December 2026, the owner's
ask for more polished 3D models): same footprints, sizes and names as the
pieces they replace, so nothing in the game changes but the pictures.

    python art/blender/polish.py --preview DIR [name...]   # facings 0 and 90, for a look
    python art/blender/polish.py [name...]                 # the game's sprites

What makes it look polished, for the next pieces:
  - rendered at 3x (render_scale()), as the game zooms in on sharp screens
  - lacquered wood: deep colour, fine grain, a clear coat, and darker
    toward the floor (grounded()), so pieces sit on the ground
  - metal that reads as metal: the scene has no surroundings to reflect, so
    shiny() paints light and dark bands by the angle of the reflection
  - framed, recessed panels instead of flat slabs
  - showpieces (gold, chrome, marble, leather): real metal with a room to
    reflect (showroom() / surroundings()), cushions with real puffed
    diamonds (quilt()), and darker seams where parts meet (creased())
  - few, chunky details you can read at game size (big records, fat bottles
    with labels, mugs with foam), never many tiny ones
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import iso_rig  # noqa: E402
import build_bar as bb  # noqa: E402
from build_bars import srgb  # noqa: E402

box, cylinder, rod_x, cone = bb.box, bb.cylinder, bb.rod_x, bb.cone


def render_scale(k):
    """Renders at k pixels per game pixel (the older sprites are 2)."""
    iso_rig.SUPERSAMPLE = k
    iso_rig.PX_PER_TILE = iso_rig.TILE_W * k
    iso_rig.PX_PER_UNIT = iso_rig.PX_PER_TILE / math.sqrt(2)
    iso_rig.CANVAS = 384 * k
    iso_rig.OUTLINE_THICKNESS = {'nc': 0.8 * k, 'black': 1.5 * k}


# --- Materials ----------------------------------------------------------------

def _node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def grounded(mat, low=0.5, top=1.0):
    """Darkens a material toward the floor: `low` times its colour at the
    ground, itself from `top` units up."""
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    inp = bsdf.inputs['Base Color']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = 0
    rng.inputs['From Max'].default_value = top
    rng.inputs['To Min'].default_value = low
    rng.inputs['To Max'].default_value = 1
    nt.links.new(sep.outputs['Z'], rng.inputs['Value'])
    mul = nt.nodes.new('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    if inp.is_linked:
        nt.links.new(inp.links[0].from_socket, mul.inputs[0])
    else:
        mul.inputs[0].default_value = tuple(inp.default_value[:3])
    nt.links.new(rng.outputs['Result'], mul.inputs['Scale'])
    nt.links.new(mul.outputs['Vector'], inp)
    return mat


def lacquer(name, dark, light, coat=0.5, low=0.5):
    """Polished wood between two hex colours."""
    mat = bb.wood(name, srgb(dark), srgb(light))
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_WAVE':
            n.inputs['Scale'].default_value = 2.6
            n.inputs['Distortion'].default_value = 7.0
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.35
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = 0.12
    return grounded(mat, low)


def paint(name, color, rough=0.5, coat=0.0, low=None, **kw):
    mat = bb.principled(name, srgb(color), rough=rough, **kw)
    mat.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = coat
    return grounded(mat, low) if low else mat


def shiny(name, dark, mid, light):
    """Metal: bands of dark and light by which way the surface reflects."""
    mat = bb.principled(name, srgb(mid), rough=0.25)
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Coat Weight'].default_value = 0.8
    tex = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tex.outputs['Reflection'], sep.inputs[0])
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = -1
    nt.links.new(sep.outputs['Z'], rng.inputs['Value'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.12, (*srgb(dark), 1)
    cr.elements[1].position, cr.elements[1].color = 1.0, (*srgb(light), 1)
    for pos, c in ((0.4, mid), (0.52, dark), (0.62, light), (0.8, mid)):
        cr.elements.new(pos).color = (*srgb(c), 1)
    nt.links.new(rng.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def glow(name, color, strength=2.0):
    return bb.neon(name, srgb(color), strength)


# --- Parts --------------------------------------------------------------------

def framed_panel(name, x0, x1, y, z0, z1, frame, panel, w=0.05, out=0.03):
    """A moulded panel on a face at y (facing -Y): a raised frame round a
    sunk board with a raised field in the middle."""
    box(f'{name}Board', x0 + w * 0.5, x1 - w * 0.5, y - out * 0.3, y, z0 + w * 0.5, z1 - w * 0.5, panel, bevel=0)
    box(f'{name}L', x0, x0 + w, y - out, y, z0, z1, frame, bevel=0.01)
    box(f'{name}R', x1 - w, x1, y - out, y, z0, z1, frame, bevel=0.01)
    box(f'{name}T', x0 + w, x1 - w, y - out, y, z1 - w, z1, frame, bevel=0.01)
    box(f'{name}B', x0 + w, x1 - w, y - out, y, z0, z0 + w, frame, bevel=0.01)
    if x1 - x0 > w * 4.5:
        box(f'{name}F', x0 + w * 1.7, x1 - w * 1.7, y - out * 0.8, y, z0 + w * 1.7, z1 - w * 1.7, panel, bevel=0.016)


def fat_bottle(name, x, y, z, h, r, glass, label, cap, square=False):
    """A bottle that still reads at game size: a body, a cream label, a cap."""
    if square:
        box(f'{name}Body', x - r, x + r, y - r, y + r, z, z + h * 0.62, glass, bevel=r * 0.35)
        box(f'{name}Label', x - r * 0.98, x + r * 0.98, y - r - 0.004, y + r * 0.9, z + h * 0.18, z + h * 0.4, label, bevel=0)
    else:
        cylinder(f'{name}Body', x, y, z, z + h * 0.6, r, glass)
        cylinder(f'{name}Label', x, y, z + h * 0.18, z + h * 0.38, r + 0.004, label)
    cone(f'{name}Shoulder', x, y, z + h * (0.62 if square else 0.6), z + h * 0.74, r * 0.95, r * 0.36, glass)
    cylinder(f'{name}Neck', x, y, z + h * 0.73, z + h * 0.92, r * 0.36, glass, verts=16)
    cylinder(f'{name}Cap', x, y, z + h * 0.9, z + h, r * 0.44, cap, verts=16)


def mug(name, x, y, z, beer, foam):
    cylinder(f'{name}Beer', x, y, z, z + 0.13, 0.06, beer)
    cylinder(f'{name}Foam', x, y, z + 0.13, z + 0.165, 0.066, foam)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.04, minor_radius=0.012, location=(x + 0.065, y, z + 0.07), rotation=(math.pi / 2, 0, 0))
    bb._finish(bpy.context.active_object, beer, 0)


def torus(name, x, y, z, r, thick, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=48, location=(x, y, z), rotation=rot)
    o = bpy.context.active_object
    o.name = name
    bpy.ops.object.shade_smooth()
    return bb._finish(o, mat, 0)


def rod(name, a, b, r, mat, verts=16):
    """A round bar between two points."""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=(b - a).length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    bpy.ops.object.shade_smooth()
    return bb._finish(o, mat, 0)


def turntable(name, x, y, z, r, label, plinth=None):
    """A big record deck: brushed plinth, a black record with grooves and a
    coloured label, and a tonearm lying across it."""
    silver = shiny(f'{name}Silver', '#3c414e', '#7d8494', '#c3cad8')
    black = paint(f'{name}Vinyl', '#0c0c10', rough=0.22, coat=1)
    groove = paint(f'{name}Groove', '#34343e', rough=0.3)
    dark = paint(f'{name}Dark', '#1c1d24', rough=0.4, coat=0.4)
    box(f'{name}Foot', x - r - 0.07, x + r + 0.07, y - r - 0.05, y + r + 0.05, z, z + 0.03, dark, bevel=0.008)
    box(f'{name}Plinth', x - r - 0.08, x + r + 0.08, y - r - 0.06, y + r + 0.06, z + 0.025, z + 0.075, plinth or silver, bevel=0.014)
    cylinder(f'{name}Rim', x - 0.02, y, z + 0.07, z + 0.09, r + 0.012, silver, verts=48)
    cylinder(f'{name}Record', x - 0.02, y, z + 0.09, z + 0.1, r, black, verts=48)
    for k in (0.86, 0.68, 0.52):
        torus(f'{name}Groove{k}', x - 0.02, y, z + 0.1, r * k, 0.0035, groove)
    cylinder(f'{name}Label', x - 0.02, y, z + 0.1, z + 0.106, r * 0.38, label, verts=32)
    cylinder(f'{name}Pin', x - 0.02, y, z + 0.1, z + 0.125, 0.012, silver, verts=12)
    px, py = x + r + 0.02, y + r - 0.01
    cylinder(f'{name}Pivot', px, py, z + 0.075, z + 0.14, 0.036, silver)
    rod(f'{name}Arm', (px, py, z + 0.135), (px - 0.03, y - r * 0.35, z + 0.125), 0.011, silver)
    rod(f'{name}Head', (px - 0.03, y - r * 0.35, z + 0.125), (px - 0.09, y - r * 0.62, z + 0.115), 0.018, dark)


# --- Pieces -------------------------------------------------------------------

def common():
    return dict(
        body=lacquer('Mahogany', '#5c2a16', '#743820'),
        frame=lacquer('MahoganyFrame', '#79391e', '#94502c', coat=0.8),
        panel=lacquer('MahoganyPanel', '#451b10', '#582616', coat=0.6),
        top=lacquer('Walnut', '#28130c', '#371b10', coat=1.0, low=1.0),
        kick=paint('Kick', '#120b0a', rough=0.6),
        brass=shiny('PolishedBrass', '#6b3d0c', '#d99a35', '#ffeeb0'),
        chrome=shiny('PolishedChrome', '#4a5060', '#b4bccb', '#ffffff'),
        cream=paint('Cream', '#f3e6c8', rough=0.6),
        black=paint('SatinBlack', '#17171d', rough=0.35, coat=0.5),
    )


def saloon_bar():
    """The rich one: too flashy for a starter (the owner), kept for a higher
    level."""
    m = common()
    # The counter: two framed panels, a thick rounded top on a brass bead.
    box('CounterBody', -0.5, 0.5, -1.27, -0.82, 0.08, 0.95, m['body'], bevel=0.004)
    box('CounterKick', -0.5, 0.5, -1.22, -0.84, 0, 0.09, m['kick'], bevel=0)
    for i, (a, b) in enumerate(((-0.485, -0.01), (0.01, 0.485))):
        framed_panel(f'CPanel{i}', a, b, -1.27, 0.13, 0.87, m['frame'], m['panel'], w=0.07, out=0.035)
    box('CounterBead', -0.5, 0.5, -1.335, -0.8, 0.9, 0.945, m['brass'], bevel=0.01)
    box('CounterTop', -0.5, 0.5, -1.41, -0.75, 0.945, 1.05, m['top'], bevel=0.035)
    rod_x('FootRail', -0.5, 0.5, -1.4, 0.2, 0.03, m['brass'])
    rod('RailArm', (0, -1.4, 0.2), (0, -1.27, 0.2), 0.022, m['brass'])
    cylinder('RailBoss', 0, -1.4, 0.165, 0.235, 0.045, m['brass'])
    # On top: a brass beer tower with three taps, and two beers.
    cylinder('TowerFoot', 0.17, -0.98, 1.05, 1.075, 0.09, m['brass'])
    cylinder('TowerPost', 0.17, -0.98, 1.07, 1.3, 0.045, m['brass'])
    rod_x('TowerBar', -0.04, 0.38, -0.98, 1.33, 0.055, m['brass'])
    for i, c in enumerate(('#c8202c', '#f2ead8', '#1f7a4a')):
        x = 0.02 + i * 0.15
        rod(f'Spout{i}', (x, -1.03, 1.32), (x, -1.09, 1.25), 0.018, m['chrome'])
        cylinder(f'TapStem{i}', x, -0.99, 1.37, 1.42, 0.016, m['chrome'], verts=12)
        cone(f'TapHandle{i}', x, -0.99, 1.41, 1.6, 0.022, 0.04, paint(f'Tap{i}', c, rough=0.25, coat=1))
    beer = paint('Beer', '#f0a21a', rough=0.1, coat=1, emission=srgb('#e08a10'), emission_strength=0.25)
    foam = paint('Foam', '#fff6e0', rough=0.8)
    mug('MugA', -0.33, -1.16, 1.05, beer, foam)
    mug('MugB', -0.2, -0.95, 1.05, beer, foam)

    # The floor behind it: duckboards.
    for i in range(6):
        y0 = -0.72 + i * 0.255
        box(f'Board{i}', -0.47, 0.47, y0, y0 + 0.225, 0, 0.018, paint(f'Board{i % 2}', ('#4a2a1a', '#573220')[i % 2], rough=0.7), bevel=0.004)

    # The back cabinet and its hutch.
    box('BackCabinet', -0.5, 0.5, 0.9, 1.44, 0.08, 0.86, m['body'], bevel=0.004)
    box('BackKick', -0.5, 0.5, 0.93, 1.44, 0, 0.09, m['kick'], bevel=0)
    for i, (a, b) in enumerate(((-0.485, -0.01), (0.01, 0.485))):
        framed_panel(f'Door{i}', a, b, 0.9, 0.12, 0.8, m['frame'], m['panel'], w=0.065, out=0.03)
        x = -0.045 if i == 0 else 0.045
        cylinder(f'Knob{i}', x, 0.85, 0.45, 0.53, 0.026, m['brass'])
    box('BackBead', -0.5, 0.5, 0.865, 1.44, 0.83, 0.86, m['brass'], bevel=0.006)
    box('BackTop', -0.5, 0.5, 0.82, 1.45, 0.86, 0.94, m['top'], bevel=0.025)
    box('HutchBack', -0.48, 0.48, 1.4, 1.45, 0.94, 1.94, paint('HutchDark', '#2c1009', rough=0.6), bevel=0)
    for x in (-0.47, 0.47):
        box(f'HutchSide{x}', x - 0.03, x + 0.03, 1.1, 1.45, 0.94, 1.9, m['frame'], bevel=0.008)
    box('HutchHead', -0.45, 0.45, 1.1, 1.14, 1.8, 1.9, m['frame'], bevel=0.008)
    box('CrownBead', -0.5, 0.5, 1.085, 1.45, 1.885, 1.91, m['brass'], bevel=0.005)
    box('Crown', -0.5, 0.5, 1.05, 1.46, 1.905, 2.0, m['top'], bevel=0.025)
    glasses = [paint(f'Glass{c}', c, rough=0.08, coat=1, emission=srgb(c), emission_strength=0.15)
               for c in ('#12702e', '#b8500c', '#9fb4c8', '#7d0f22', '#cc9210', '#1846a0')]
    caps = [m['brass'], paint('CapRed', '#c8202c', rough=0.4), m['black']]
    k = 0
    for j, z in enumerate((0.94, 1.38)):
        if j:
            box('Shelf', -0.44, 0.44, 1.12, 1.4, z - 0.035, z, m['frame'], bevel=0.006)
        for i in range(4):
            fat_bottle(f'B{j}{i}', -0.325 + i * 0.217, 1.24, z, (0.36, 0.4, 0.33, 0.38)[(i + j) % 4], 0.078,
                       glasses[(k * 5 + j) % 6], m['cream'], caps[k % 3], square=k % 3 == 1)
            k += 1


def saloon_booth():
    """The rich one, to go with saloon_bar()."""
    m = common()
    H = 1.0
    # The desk: a wide framed front with two speakers let into it.
    box('Body', -0.95, 0.95, -0.34, 0.3, 0.08, H - 0.06, m['body'], bevel=0.006)
    box('Kick', -0.92, 0.92, -0.31, 0.28, 0, 0.09, m['kick'], bevel=0)
    framed_panel('Mid', -0.4, 0.4, -0.34, 0.13, H - 0.12, m['frame'], m['panel'], w=0.07, out=0.04)
    cone_mat = paint('Cone', '#2b2c36', rough=0.45, coat=0.3)
    for i, x in enumerate((-0.68, 0.68)):
        framed_panel(f'Bay{i}', x - 0.25, x + 0.25, -0.34, 0.13, H - 0.12, m['frame'], m['black'], w=0.055, out=0.04)
        back = (math.pi / 2, 0, 0)
        for (z, r) in ((0.42, 0.165), (0.73, 0.08)):
            for part, (rr, d, mat) in enumerate(((r, 0.05, m['black']), (r * 0.86, 0.058, cone_mat), (r * 0.34, 0.07, m['chrome']))):
                rod(f'Spk{i}{z}{part}', (x, -0.34, z), (x, -0.34 - d, z), rr, mat, verts=40)
            torus(f'SpkRing{i}{z}', x, -0.395, z, r * 0.95, 0.017, m['brass'], rot=back)
    # A brass star on the middle panel.
    star('Star', 0, -0.37, 0.505, 0.17, 0.072, 0.03, m['brass'])
    # Corner posts, the brass bead and the thick top.
    for x in (-0.94, 0.94):
        box(f'Post{x}', x - 0.03, x + 0.03, -0.37, -0.31, 0.06, H - 0.06, m['frame'], bevel=0.01)
    box('Bead', -0.965, 0.965, -0.4, 0.32, H - 0.1, H - 0.055, m['brass'], bevel=0.01)
    box('Top', -1.0, 1.0, -0.45, 0.36, H - 0.055, H + 0.045, m['top'], bevel=0.035)
    z = H + 0.045
    turntable('DeckL', -0.62, -0.04, z, 0.24, paint('LabelRed', '#e0263a', rough=0.4, coat=0.5))
    turntable('DeckR', 0.62, -0.04, z, 0.24, paint('LabelGold', '#f6b42a', rough=0.4, coat=0.5))
    # The mixer: a sloped black box with fat knobs, faders and level lights.
    box('Mixer', -0.21, 0.21, -0.3, 0.24, z, z + 0.09, m['black'], bevel=0.018)
    for i in range(3):
        x = -0.12 + i * 0.12
        for j, y in enumerate((0.15, 0.04)):
            cylinder(f'Knob{i}{j}', x, y, z + 0.09, z + 0.125, 0.034, m['chrome'] if j else paint(f'K{i}', ('#ff4f6d', '#ffd23f', '#37d0ff')[i], rough=0.3, coat=0.6))
        box(f'Slot{i}', x - 0.008, x + 0.008, -0.25, -0.06, z + 0.09, z + 0.093, paint('Slot', '#050507'), bevel=0)
        box(f'Fader{i}', x - 0.035, x + 0.035, (-0.2, -0.12, -0.17)[i] - 0.02, (-0.2, -0.12, -0.17)[i] + 0.02, z + 0.092, z + 0.12, m['cream'], bevel=0.005)


def star(name, x, y, z, r1, r2, depth, mat):
    """A five-pointed star standing on a face at y, sticking out toward -Y."""
    pts = [(math.sin(k * math.pi / 5) * (r2 if k % 2 else r1), math.cos(k * math.pi / 5) * (r2 if k % 2 else r1)) for k in range(10)]
    verts = [(x + a, y, z + b) for a, b in pts] + [(x + a, y - depth, z + b) for a, b in pts]
    faces = [tuple(range(19, 9, -1)), tuple(range(10))] + [(k, (k + 1) % 10, 10 + (k + 1) % 10, 10 + k) for k in range(10)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return bb._finish(o, mat, 0)


# The starter pair (the owner: starter items shouldn't be too flashy): the
# same clean modelling, but plain worn planks, iron and a few basic bottles.

PLANKS = (('#5e4028', '#6f4e33'), ('#523721', '#634429'), ('#694a30', '#79583b'), ('#583b25', '#6a4a30'))


def humble():
    m = {f'plank{i}': lacquer(f'Plank{i}', a, b, coat=0.0, low=0.6) for i, (a, b) in enumerate(PLANKS)}
    for i in range(4):
        m[f'plank{i}'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.75
    m.update(
        body=lacquer('PlainBody', '#4a3220', '#59402a', coat=0.0, low=0.6),
        top=lacquer('PlainTop', '#38261a', '#483223', coat=0.12, low=1.0),
        kick=paint('PlainKick', '#17110d', rough=0.8),
        iron=paint('Iron', '#2c2d31', rough=0.5, coat=0.15),
        steel=shiny('Steel', '#3c4048', '#80868f', '#c9ced6'),
        paper=paint('Kraft', '#b89f78', rough=0.8),
        black=paint('PlainBlack', '#1b1c20', rough=0.55),
    )
    return m


def planks(name, x0, x1, y, z0, z1, count, m, out=0.025, shift=0):
    """Upright boards, no two neighbours the same shade, on a face at y."""
    w = (x1 - x0) / count
    for i in range(count):
        box(f'{name}{i}', x0 + i * w + 0.004, x0 + (i + 1) * w - 0.004, y - out, y, z0, z1, m[f'plank{(i * 3 + shift) % 4}'], bevel=0.008)


def wood_bar():
    m = humble()
    box('CounterBody', -0.5, 0.5, -1.27, -0.82, 0.07, 0.96, m['body'], bevel=0.004)
    box('CounterKick', -0.5, 0.5, -1.24, -0.84, 0, 0.08, m['kick'], bevel=0)
    planks('Front', -0.5, 0.5, -1.27, 0.09, 0.93, 5, m)
    box('CounterTop', -0.5, 0.5, -1.36, -0.76, 0.96, 1.05, m['top'], bevel=0.016)
    rod_x('FootRail', -0.5, 0.5, -1.36, 0.2, 0.02, m['iron'])
    rod('RailArm', (0, -1.36, 0.2), (0, -1.27, 0.2), 0.016, m['iron'])
    # One simple tap and one beer.
    cylinder('TapPost', 0.2, -0.98, 1.05, 1.32, 0.036, m['steel'])
    rod('Spout0', (0.2, -1.0, 1.27), (0.2, -1.1, 1.22), 0.018, m['steel'])
    cone('TapHandle', 0.2, -0.98, 1.32, 1.48, 0.02, 0.032, m['black'])
    mug('MugA', -0.24, -1.1, 1.05, paint('PlainBeer', '#c9851c', rough=0.2, coat=0.5), paint('PlainFoam', '#efe3c8', rough=0.9))
    for i in range(4):
        y0 = -0.72 + i * 0.385
        box(f'Board{i}', -0.47, 0.47, y0, y0 + 0.36, 0, 0.014, m[f'plank{(i * 3) % 4}'], bevel=0.003)
    # A plain cupboard with two plank doors, and two open shelves.
    box('BackCabinet', -0.5, 0.5, 0.9, 1.44, 0.07, 0.88, m['body'], bevel=0.004)
    box('BackKick', -0.5, 0.5, 0.93, 1.44, 0, 0.08, m['kick'], bevel=0)
    for i, (a, b) in enumerate(((-0.48, -0.01), (0.01, 0.48))):
        planks(f'Door{i}', a, b, 0.9, 0.12, 0.83, 2, m, shift=i)
        cylinder(f'Knob{i}', -0.05 if i == 0 else 0.05, 0.86, 0.46, 0.52, 0.02, m['iron'])
    box('BackTop', -0.5, 0.5, 0.84, 1.45, 0.88, 0.94, m['top'], bevel=0.012)
    box('HutchBack', -0.48, 0.48, 1.41, 1.45, 0.94, 1.93, paint('HutchPlain', '#33231a', rough=0.8), bevel=0)
    for i, x in enumerate((-0.475, 0.475)):
        box(f'HutchSide{i}', x - 0.025, x + 0.025, 1.12, 1.45, 0.94, 1.93, m[f'plank{i}'], bevel=0.006)
    box('Crown', -0.5, 0.5, 1.1, 1.46, 1.93, 1.98, m['plank3'], bevel=0.008)
    glasses = [paint(f'PlainGlass{c}', c, rough=0.2, coat=0.6) for c in ('#5b3413', '#2f5130', '#8f9a99', '#7a4a16')]
    k = 0
    for j, z in enumerate((0.94, 1.4)):
        if j:
            box('Shelf', -0.45, 0.45, 1.14, 1.41, z - 0.03, z, m['plank2'], bevel=0.005)
        for x in ((-0.3, 0.0, 0.27), (-0.26, 0.06, 0.3))[j]:
            fat_bottle(f'B{j}{k}', x, 1.25, z, (0.36, 0.32, 0.38)[k % 3], 0.07, glasses[k % 4], m['paper'], m['black'])
            k += 1


def wood_booth():
    m = humble()
    H = 1.0
    box('Body', -0.95, 0.95, -0.34, 0.3, 0.07, H - 0.05, m['body'], bevel=0.006)
    box('Kick', -0.92, 0.92, -0.31, 0.28, 0, 0.08, m['kick'], bevel=0)
    planks('Front', -0.95, 0.95, -0.34, 0.09, H - 0.06, 8, m)
    box('Rail', -0.95, 0.95, -0.385, -0.35, H - 0.2, H - 0.09, m['plank1'], bevel=0.008)
    box('Top', -0.99, 0.99, -0.43, 0.35, H - 0.05, H + 0.03, m['top'], bevel=0.016)
    z = H + 0.03
    for side, x, c in (('L', -0.6, '#a8443a'), ('R', 0.6, '#b98a3a')):
        turntable(f'Deck{side}', x, -0.04, z, 0.22, paint(f'PlainLabel{side}', c, rough=0.7), plinth=paint('DeckGrey', '#4a4c54', rough=0.55))
    box('Mixer', -0.18, 0.18, -0.24, 0.18, z, z + 0.07, m['black'], bevel=0.014)
    pale = paint('PlainKnob', '#b4b2ac', rough=0.5)
    for i in range(2):
        x = -0.08 + i * 0.16
        cylinder(f'Knob{i}', x, 0.08, z + 0.07, z + 0.1, 0.034, pale)
        box(f'Slot{i}', x - 0.008, x + 0.008, -0.2, -0.02, z + 0.07, z + 0.073, m['kick'], bevel=0)
        box(f'Fader{i}', x - 0.032, x + 0.032, (-0.16, -0.1)[i] - 0.018, (-0.16, -0.1)[i] + 0.018, z + 0.072, z + 0.096, pale, bevel=0.004)


def round_boards(name, z0, z1, r, m, count=4):
    """A round top sawn from boards, no two neighbours the same shade."""
    w = 2 * r / count
    for i in range(count):
        x0, x1 = -r + i * w + 0.004, -r + (i + 1) * w - 0.004
        n = 10
        xs = [x0 + (x1 - x0) * k / n for k in range(n + 1)]
        edge = [(x, math.sqrt(max(0, r * r - x * x))) for x in xs]
        ring = [(x, -y) for x, y in edge] + [(x, y) for x, y in reversed(edge)]
        ring = [p for k, p in enumerate(ring) if math.dist(p, ring[k - 1]) > 1e-4]
        q = len(ring)
        mesh = bpy.data.meshes.new(f'{name}{i}')
        mesh.from_pydata([(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring], [],
                         [tuple(range(q - 1, -1, -1)), tuple(range(q, 2 * q))] + [(k, (k + 1) % q, q + (k + 1) % q, q + k) for k in range(q)])
        mesh.update()
        o = bpy.data.objects.new(f'{name}{i}', mesh)
        bpy.context.scene.collection.objects.link(o)
        bb._finish(o, m[f'plank{(i * 3 + 1) % 4}'], 0.006)
    # What shows in the gaps.
    cylinder(f'{name}Under', 0, 0, z0 + 0.004, z1 - 0.012, r - 0.006, m['kick'], verts=48)


def wood_stool():
    """A plain bar stool: a board seat on four splayed legs, an iron foot ring."""
    m = humble()
    for k in range(4):
        a = math.radians(45 + k * 90)
        c, d = math.cos(a), math.sin(a)
        rod(f'BackLeg{k}', (c * 0.2, d * 0.2, 0.012), (c * 0.125, d * 0.125, 0.61), 0.027, m['plank1'])
    torus('BackFootRing', 0, 0, 0.235, 0.182, 0.013, m['iron'])
    round_boards('Seat', 0.605, 0.68, 0.205, m, count=3)
    return {'seats': [[0.0, 0.0]], 'sitLift': 0.27}


def standing_table():
    """A tall table: a board top with an iron band, on an iron post."""
    m = humble()
    cylinder('Base', 0, 0, 0, 0.035, 0.225, m['iron'], verts=48)
    cone('BaseCone', 0, 0, 0.035, 0.1, 0.11, 0.045, m['iron'])
    cylinder('Pole', 0, 0, 0.08, 0.98, 0.038, m['iron'], verts=24)
    cone('PoleHead', 0, 0, 0.9, 0.98, 0.04, 0.13, m['iron'])
    round_boards('Top', 0.98, 1.05, 0.305, m, count=4)
    cylinder('Band', 0, 0, 0.995, 1.032, 0.314, m['iron'], verts=64)
    # A beer, and a candle in a jar.
    mug('MugA', -0.1, -0.1, 1.05, paint('PlainBeer', '#c9851c', rough=0.2, coat=0.5), paint('PlainFoam', '#efe3c8', rough=0.9))
    cylinder('Jar', 0.12, 0.07, 1.05, 1.15, 0.05, paint('JarGlass', '#8a4a24', rough=0.2, coat=0.6, emission=srgb('#ff9a3a'), emission_strength=0.35), verts=24)
    cylinder('Wax', 0.12, 0.07, 1.15, 1.156, 0.042, paint('Wax', '#f3e2b8', rough=0.6), verts=24)
    cone('Flame', 0.12, 0.07, 1.156, 1.225, 0.017, 0.002, glow('Flame', '#ffb84a', 3), verts=12)
    return {'seats': [], 'sitLift': 0.0}


# --- Showpieces: real materials in a room with something to reflect -----------

def surroundings(scene):
    """Gives shiny things a room to reflect (image based lighting, drawn with
    nodes): only reflections see it, so the light on everything else stays
    the same as the other furniture's. Without it metal=1 renders black."""
    nt = scene.world.node_tree
    bg = nt.nodes['Background']
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_WORLD')
    tex = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tex.outputs['Generated'], sep.inputs[0])
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = -1
    nt.links.new(sep.outputs['Z'], rng.inputs['Value'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    # Upright faces reflect the floor (the camera looks down), tops the room.
    cr.elements[0].position, cr.elements[0].color = 0.0, (0.05, 0.045, 0.05, 1)
    cr.elements[1].position, cr.elements[1].color = 1.0, (1.3, 1.25, 1.2, 1)
    for pos, v in ((0.14, 0.12), (0.22, 0.75), (0.3, 0.9), (0.38, 0.16), (0.5, 0.1), (0.58, 0.95), (0.7, 1.3), (0.8, 0.35)):
        cr.elements.new(pos).color = (v, v * 0.96, v * 0.92, 1)
    nt.links.new(rng.outputs['Result'], ramp.inputs['Fac'])
    room = nt.nodes.new('ShaderNodeBackground')
    nt.links.new(ramp.outputs['Color'], room.inputs['Color'])
    path = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(path.outputs['Is Glossy Ray'], mix.inputs['Fac'])
    nt.links.new(bg.outputs[0], mix.inputs[1])
    nt.links.new(room.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def showroom(scene):
    """light_up() plus the surroundings, with shadows nearer grey than blue."""
    light_up(scene)
    surroundings(scene)
    scene.cycles.samples = 48    # denoised, no visible difference, half the wait
    lamps = {o.name.split('.')[0]: o.data for o in scene.objects if o.type == 'LIGHT'}
    lamps['Fill'].color = (0.84, 0.88, 1.0)
    lamps['Rim'].color = (1.0, 0.62, 0.8)


def creased(mat, reach=0.1, dark=0.35):
    """Ambient occlusion in the colour: darker where parts meet, so cushions
    look pressed together and seams show at game size."""
    nt = mat.node_tree
    inp = nt.nodes['Principled BSDF'].inputs['Base Color']
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = reach
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value = 0.25
    rng.inputs['From Max'].default_value = 0.95
    rng.inputs['To Min'].default_value = dark
    nt.links.new(ao.outputs['AO'], rng.inputs['Value'])
    mul = nt.nodes.new('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    if inp.is_linked:
        nt.links.new(inp.links[0].from_socket, mul.inputs[0])
    else:
        mul.inputs[0].default_value = tuple(inp.default_value[:3])
    nt.links.new(rng.outputs['Result'], mul.inputs['Scale'])
    mat.diffuse_color = (*mul.inputs[0].default_value, 1)    # for its edge lines
    nt.links.new(mul.outputs['Vector'], inp)
    return mat


def leather(name, color, rough=0.38):
    """Leather: a soft sheen that varies a little, and dark seams."""
    mat = bb.principled(name, srgb(color), rough=rough)
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Coat Weight'].default_value = 0.25
    bsdf.inputs['Coat Roughness'].default_value = 0.3
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 9
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['To Min'].default_value = rough - 0.1
    rng.inputs['To Max'].default_value = rough + 0.14
    nt.links.new(noise.outputs['Fac'], rng.inputs['Value'])
    nt.links.new(rng.outputs['Result'], bsdf.inputs['Roughness'])
    return creased(mat)


def metal(name, color, rough=0.2):
    """Real metal; needs surroundings(). Flat tops all reflect one spot of
    the room, so soft light and dark streaks run along it as well."""
    mat = bb.principled(name, srgb(color), rough=rough, metal=1.0)
    mat.diffuse_color = (*srgb(color), 1)
    nt = mat.node_tree
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (1.0, 0.62, 0.9)
    nt.links.new(geo.outputs['Position'], dot.inputs[0])
    wave = nt.nodes.new('ShaderNodeMath')
    wave.operation = 'SINE'
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 4.2
    nt.links.new(dot.outputs['Value'], mul.inputs[0])
    nt.links.new(mul.outputs['Value'], wave.inputs[0])
    ramp = nt.nodes.new('ShaderNodeMapRange')
    ramp.inputs['From Min'].default_value = -1
    ramp.inputs['To Min'].default_value = 0.62
    ramp.inputs['To Max'].default_value = 1.35
    nt.links.new(wave.outputs['Value'], ramp.inputs['Value'])
    sc = nt.nodes.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    sc.inputs[0].default_value = srgb(color)
    nt.links.new(ramp.outputs['Result'], sc.inputs['Scale'])
    nt.links.new(sc.outputs['Vector'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return mat


def flutes(name, a, b, face, axis, z0, z1, mat, step=0.1):
    """Upright padded channels along a wall from a to b; `axis` is the way
    the wall runs, `face` where its surface is."""
    n = max(1, round((b - a) / step))
    w = (b - a) / n
    for k in range(n):
        c = a + (k + 0.5) * w
        x, y = (c, face) if axis == 'x' else (face, c)
        cylinder(f'{name}Flute{k}', x, y, z0, z1, w * 0.56, mat, verts=20)
        # No end caps: smoothed with the sides they darken the ends like a stain.
        import bmesh
        mesh = bpy.context.active_object.data
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context='FACES_ONLY')
        bm.to_mesh(mesh)
        bm.free()
        for poly in mesh.polygons:
            poly.use_smooth = True


def marble(name, base, vein):
    mat = bb.principled(name, srgb(base), rough=0.12)
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexCoord')
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.bands_direction = 'DIAGONAL'
    for k, v in (('Scale', 1.5), ('Distortion', 11), ('Detail', 3), ('Detail Scale', 1.4)):
        wave.inputs[k].default_value = v
    nt.links.new(tex.outputs['Object'], wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.0, (*srgb(vein), 1)
    cr.elements[1].position, cr.elements[1].color = 0.16, (*srgb(base), 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def quilt(name, corner, along, out, width, height, mat, button, cols=3, rows=2, puff=0.055):
    """A deep-buttoned panel standing up from `corner`: real puffed diamonds
    (not dots on a flat board), running `along` and bulging `out`."""
    fine = 14
    nu, nv = cols * 2 * fine // 2, rows * 2 * fine // 2
    verts, faces = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            a, b = u * cols + v * rows, u * cols - v * rows
            d = (abs(math.sin(math.pi * a / 1)) * abs(math.sin(math.pi * b / 1))) ** 0.42
            edge = min(1.0, min(u, 1 - u) * width / 0.035) * min(1.0, min(v, 1 - v) * height / 0.035)
            h = puff * d * (edge ** 0.5)
            verts.append((corner[0] + along[0] * u * width + out[0] * h,
                          corner[1] + along[1] * u * width + out[1] * h, corner[2] + v * height))
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i
            faces.append((k, k + 1, k + nu + 2, k + nu + 1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    bb._finish(obj, mat, 0)
    obj.name = f'{name}Quilt'
    from build_decor import sphere
    for j in range(1, rows * 2):
        for i in range(1, cols * 2):
            if (i + j) % 2 == 0 and (i % 2 == (rows * 0 + j) % 2):
                u, v = i / (cols * 2), j / (rows * 2)
                sphere(f'{name}Pin{i}{j}', corner[0] + along[0] * u * width + out[0] * 0.012,
                       corner[1] + along[1] * u * width + out[1] * 0.012, corner[2] + v * height, 0.017, button, segments=10)


def gold_booth():
    """The Gold VIP Booth as a showpiece: deep-buttoned cream leather, real
    gold, a marble table and a champagne bucket. Same size and seats."""
    cream = leather('CreamLeather', '#f0e0c4')
    back = leather('CreamBack', '#e6d1ab')
    pad = creased(bb.principled('CreamPad', srgb('#f0e0c4'), rough=0.45), reach=0.05, dark=0.62)
    shell = paint('Shell', '#2a1c16', rough=0.25, coat=0.6)
    gold = metal('Gold', '#f2b53c', rough=0.2)
    silver = metal('Silver', '#dfe3ea', rough=0.16)
    warm = glow('WarmStrip', '#ffb84a', 4)
    # Dark plinth with a strip of light under the seats, on the open side too.
    box('PlinthBack', -1.02, 1.02, 0.44, 1.02, 0, 0.09, shell, bevel=0.01)
    for k, (x0, x1) in enumerate(((-1.02, -0.47), (0.47, 1.02))):
        box(f'PlinthSide{k}', x0, x1, -0.96, 0.44, 0, 0.09, shell, bevel=0.01)
    box('StripB', -0.47, 0.47, 0.432, 0.44, 0.045, 0.08, warm, bevel=0)
    for k, x in enumerate((-0.47, 0.462)):
        box(f'StripS{k}', x, x + 0.008, -0.96, 0.44, 0.045, 0.08, warm, bevel=0)
    for k, (x0, x1) in enumerate(((-1.02, -0.47), (0.47, 1.02))):
        box(f'StripF{k}', x0, x1, -0.968, -0.96, 0.045, 0.08, warm, bevel=0)
    # Seat: a boxed base with a gold line, then separate puffed cushions.
    box('BaseB', -1.03, 1.03, 0.43, 1.03, 0.09, 0.26, cream, bevel=0.015)
    for k, (x0, x1) in enumerate(((-1.03, -0.45), (0.45, 1.03))):
        box(f'BaseS{k}', x0, x1, -0.98, 0.43, 0.09, 0.26, cream, bevel=0.015)
        box(f'LineF{k}', x0, x1, -0.988, -0.975, 0.255, 0.285, gold, bevel=0)
    box('LineB', -0.45, 0.45, 0.42, 0.435, 0.255, 0.285, gold, bevel=0)
    for k, (x0, x1) in enumerate(((-0.455, -0.44), (0.44, 0.455))):
        box(f'LineS{k}', x0, x1, -0.98, 0.43, 0.255, 0.285, gold, bevel=0)
    def cushion(name, x0, x1, y0, y1):
        o = box(name, x0, x1, y0, y1, 0.28, 0.425, cream, bevel=0.05)
        o.modifiers['Bevel'].segments = 5
        for poly in o.data.polygons:
            poly.use_smooth = True
    for k, (x0, x1) in enumerate(((-0.44, -0.004), (0.004, 0.44))):
        cushion(f'SeatB{k}', x0, x1, 0.425, 0.92)
    for side in (-1, 1):
        x0, x1 = sorted((side * 0.445, side * 0.92))
        for k, (y0, y1) in enumerate(((-0.975, -0.285), (-0.278, 0.42), (0.428, 0.92))):
            cushion(f'SeatS{side}{k}', x0, x1, y0, y1)
    # Backs: a dark polished shell, buttoned leather inside, a gold rail on top.
    for k, (x0, x1) in enumerate(((-1.05, -0.35), (-0.35, 0.35), (0.35, 1.05))):
        box(f'BackRestB{k}', x0, x1, 0.925, 1.02, 0.1, 1.0, back, bevel=0)
        box(f'BackFootB{k}', x0, x1, 0.925, 1.05, 0.0, 0.1, shell, bevel=0)
        flutes(f'BackOutB{k}', x0, x1, 1.0, 'x', 0.1, 1.0, pad)
        box(f'BackRailB{k}', x0, x1, 0.895, 1.06, 1.0, 1.05, gold, bevel=0.022)
        a, b = max(x0, -0.9), min(x1, 0.9)
        quilt(f'BackB{k}', (a, 0.93, 0.43), (1, 0), (0, -1), b - a, 0.565, back, gold, cols=2 if b - a < 0.6 else 3)
        box(f'BackSkirtB{k}', x0, x1, 1.0, 1.062, 0.085, 0.125, gold, bevel=0)
    for side in (-1, 1):
        for k, (y0, y1) in enumerate(((-1.0, -0.3), (-0.3, 0.93))):
            x0, x1 = sorted((side * 0.925, side * 1.02))
            box(f'BackRestS{side}{k}', x0, x1, y0, y1, 0.1, 1.0, back, bevel=0)
            f0, f1 = sorted((side * 0.925, side * 1.05))
            box(f'BackFootS{side}{k}', f0, f1, y0, y1, 0.0, 0.1, shell, bevel=0)
            flutes(f'BackOutS{side}{k}', y0, y1 if k == 0 else 1.04, side * 1.0, 'y', 0.1, 1.0, pad)
            r0, r1 = sorted((side * 0.895, side * 1.06))
            box(f'BackRailS{side}{k}', r0, r1, y0 - (0.01 if k == 0 else 0), y1, 1.0, 1.05, gold, bevel=0.022)
            quilt(f'BackS{side}{k}', (side * 0.93, y0, 0.43), (0, 1), (-side, 0), y1 - y0, 0.565, back, gold, cols=3 if k == 0 else 5)
            s0, s1 = sorted((side * 1.0, side * 1.062))
            box(f'BackSkirtS{side}{k}', s0, s1, y0, y1 if k == 0 else 1.06, 0.085, 0.125, gold, bevel=0)
        x0, x1 = sorted((side * 0.905, side * 1.055))
        box(f'BackPost{side}', x0, x1, -1.012, -0.995, 0.0, 1.0, gold, bevel=0.004)
    # Marble table on a gold trumpet foot.
    cylinder('TableFoot', 0, -0.2, 0, 0.03, 0.21, gold, verts=48)
    cone('TableFlare', 0, -0.2, 0.03, 0.16, 0.16, 0.045, gold)
    cylinder('TableStem', 0, -0.2, 0.1, 0.5, 0.042, gold, verts=24)
    box('TableRim', -0.335, 0.335, -0.535, 0.135, 0.5, 0.53, gold, bevel=0.008)
    box('Table', -0.325, 0.325, -0.525, 0.125, 0.53, 0.56, marble('Marble', '#f6f2ec', '#a8977f'), bevel=0.01)
    # Champagne in a silver bucket with ice, and three flutes.
    cone('Bucket', 0.0, -0.17, 0.56, 0.73, 0.07, 0.098, silver)
    torus('BucketLipTorus', 0.0, -0.17, 0.73, 0.098, 0.011, silver)
    ice = paint('Ice', '#dff3ff', rough=0.1, coat=0.8)
    for k, (dx, dy) in enumerate(((-0.05, 0.02), (0.045, 0.04), (0.02, -0.055), (-0.04, -0.05))):
        box(f'IcePin{k}', dx - 0.024, dx + 0.024, dy - 0.194, dy - 0.146, 0.715, 0.76, ice, bevel=0.008)
    green = paint('BottleGreen', '#1f6a38', rough=0.1, coat=1.0)
    rod('Bottle', (0.0, -0.17, 0.66), (0.03, -0.15, 0.86), 0.037, green)
    rod('BottleFoil', (0.03, -0.15, 0.85), (0.047, -0.139, 0.97), 0.019, gold)
    fizz = paint('Fizz', '#ffd566', rough=0.1, coat=1.0, emission=srgb('#ffb52e'), emission_strength=0.35)
    clear = paint('FluteGlass', '#f4f0e4', rough=0.08, coat=1.0)
    for k, (x, y) in enumerate(((-0.2, -0.05), (0.2, -0.33), (-0.17, -0.38))):
        cylinder(f'FluteFootPin{k}', x, y, 0.56, 0.568, 0.032, clear, verts=20)
        cylinder(f'FluteStemPin{k}', x, y, 0.568, 0.62, 0.007, clear, verts=10)
        cone(f'FluteBowlPin{k}', x, y, 0.62, 0.73, 0.014, 0.032, fizz)
    return {'seats': [[-0.42, 0.66, 0], [0.42, 0.66, 0], [-0.7, -0.35, 90], [0.7, -0.35, 270]], 'sitLift': 0.0}


PIECES = {
    # name: (builder, sprite name, kind)
    'woodBar': (wood_bar, 'bar_wood', 'bar'),
    'woodBooth': (wood_booth, 'dj_wood', 'booth'),
    'woodStool': (wood_stool, 'seat_woodStool', 'seat'),
    'standingTable': (standing_table, 'seat_standingTable', 'seat'),
    'goldBooth': (gold_booth, 'seat_goldBooth', 'seat'),
    # Drafts, not in the game yet.
    'saloonBar': (saloon_bar, 'bar_saloon', 'bar'),
    'saloonBooth': (saloon_booth, 'dj_saloon', 'booth'),
}


def no_lines(root, *words):
    """Leaves small round parts without edge lines: at this size the lines
    break up and eat them."""
    hidden = bpy.data.collections.get('NoOutline') or bpy.data.collections.new('NoOutline')
    for o in root.children_recursive:
        if o.type == 'MESH' and any(w in o.name for w in words) and o.name not in hidden.objects:
            hidden.objects.link(o)


SMALL = ('SpkRing', 'Groove', 'Pin', 'Label', 'Knob', 'Fader', 'Slot', 'Spout', 'TapStem', 'Torus', 'Quilt', 'Flute', 'SeatB', 'SeatS')
# Pieces lit with a room to reflect (showroom()).
SHOWPIECES = ('goldBooth',)


ADD_LIGHTING = iso_rig.add_lighting


def light_up(scene):
    """The usual rig with a stronger key and a crisper, less washed look."""
    ADD_LIGHTING(scene)
    lamps = {o.name.split('.')[0]: o.data for o in scene.objects if o.type == 'LIGHT'}
    lamps['Key'].energy = 1500
    lamps['Key'].size = 2.5
    lamps['Fill'].energy = 420
    lamps['Rim'].energy = 300


def build(name, preview=None):
    make, sprite, kind = PIECES[name]
    render_scale(3)
    if kind == 'seat':  # build_seating.py knows about seats, layers and what hides a guest
        import build_seating as bs

        def made():
            info = make()
            no_lines(bb.ROOT, *SMALL)
            return info
        bs.SEATING[name] = made
        iso_rig.add_lighting = showroom if name in SHOWPIECES else light_up
        bs.build(name, preview)
        iso_rig.add_lighting = ADD_LIGHTING
        return
    scene = iso_rig.reset_scene()
    cam = iso_rig.add_camera(scene)
    light_up(scene)
    bb.M.clear()
    root = bpy.data.objects.new(name, None)
    scene.collection.objects.link(root)
    bb.ROOT = root
    make()
    no_lines(root, *SMALL)
    if kind == 'bar':
        iso_rig.make_bar_piece(root)
    else:
        from build_booths import BOOTH_SCALE
        root.scale = (BOOTH_SCALE,) * 3
        bpy.context.view_layer.update()
    if preview:
        iso_rig.check_projection(scene, cam)
        iso_rig.add_outlines(scene, root)
        iso_rig.apply_model_scale(root)
        scene.cycles.samples = 48
        os.makedirs(preview, exist_ok=True)
        for facing in (0, 90):
            root.rotation_euler = (0, 0, math.radians(facing))
            scene.render.filepath = os.path.join(preview, f'{sprite}_{facing}.png')
            bpy.ops.render.render(write_still=True)
        return
    layers = iso_rig.split_counter(root) if kind == 'bar' else None
    print(sprite, iso_rig.render_facings(scene, cam, root, sprite, bb.SPRITE_DIR, layers=layers), flush=True)


def main():
    args = sys.argv[1:]
    preview = None
    if args[:1] == ['--preview']:
        preview, args = args[1], args[2:]
    for name in args or ('woodBar', 'woodBooth', 'woodStool', 'standingTable'):
        build(name, preview)


if __name__ == '__main__':
    main()
