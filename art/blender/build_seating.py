"""Builds Club Nova's seating in Blender and renders their sprites.

Run from the repo root with a Python that has the `bpy` module and pillow:
    python art/blender/build_seating.py                    # everything
    python art/blender/build_seating.py couch stool        # only some
    python art/blender/build_seating.py --preview DIR couch
        # facing 0 only (whole, back and front layers), written to DIR

Seating is drawn in two layers, and seated patrons are drawn between them:
'front' always goes on top. Seats, arms and tables are always in front.
Parts whose name starts with "Back" (backrests) are behind the patrons
unless, at that facing, they are nearer the camera than the seat they
belong to (the closest one); so a backrest moves to the front layer when
its seat faces away.

Parts whose name starts with "Canopy" (roofs, arches overhead) are always
behind the patrons.

Each piece also lists its seats: where a patron sits, in Blender units at
facing 0 relative to the model's centre, optionally with a third number,
the way that patron faces in degrees (0 = the piece's front, 90 = +X,
270 = -X, like the piece's own facings), and `sitLift`, how far a seated
patron is raised (bar stools lift them so their legs dangle). These are
added to <name>.json for the game.

Front faces -Y at rest; seated patrons face that way. For scale: a bar
counter is 1.0 tall and a patron about 1.5.
"""

import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import iso_rig  # noqa: E402
import build_bar as bb  # noqa: E402
from build_bars import plain, srgb  # noqa: E402
from build_decor import sphere  # noqa: E402

box, cylinder, cone = bb.box, bb.cylinder, bb.cone
principled, neon = bb.principled, bb.neon


def arc_block(name, cx, cy, r0, r1, a0, a1, z0, z1, mat, bevel=0.02):
    """A curved block: the ring between radii r0 and r1, from angle a0 to a1
    (degrees, 90 = +Y), between heights z0 and z1."""
    import bmesh
    steps = max(4, int(abs(a1 - a0) / 8))
    bm = bmesh.new()
    rings = []
    for k in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * k / steps)
        c, s = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((cx + r * c, cy + r * s, z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for k in range(steps):
        a, b = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return bb._finish(obj, mat, bevel)


def candle(name, x, y, z):
    cylinder(f'{name}Glass', x, y, z, z + 0.07, 0.035, principled(f'{name}Jar', (1.0, 0.75, 0.4), rough=0.1,
             emission=(1.0, 0.55, 0.15), emission_strength=1.5, alpha=0.8), verts=12)
    sphere(f'{name}Flame', x, y, z + 0.09, 0.018, neon(f'{name}Fire', (1.0, 0.7, 0.25), 8), scale=(1, 1, 1.6), segments=8)


# --------------------------------------------------------------------------
# Fabric couch: 2 x 1 tiles, two seats.
# --------------------------------------------------------------------------

def couch(fabric, cushion, leg, buttons=None):
    for x in (-0.86, 0.86):
        for y in (-0.36, 0.3):
            cylinder(f'Leg{x}{y}', x, y, 0, 0.08, 0.035, leg, verts=10)
    box('Base', -0.92, 0.92, -0.4, 0.38, 0.08, 0.3, fabric, bevel=0.04)
    for i, x in enumerate((-0.42, 0.42)):
        box(f'Seat{i}', x - 0.4, x + 0.4, -0.42, 0.18, 0.3, 0.42, cushion, bevel=0.05)
        box(f'BackCushion{i}', x - 0.4, x + 0.4, 0.12, 0.3, 0.42, 0.78, cushion, bevel=0.06)
        if buttons:
            for bx in (-0.2, 0.0, 0.2):
                for z in (0.55, 0.68):
                    sphere(f'BackButton{i}{bx}{z}', x + bx, 0.115, z, 0.016, buttons, segments=8)
    box('BackRest', -0.92, 0.92, 0.26, 0.4, 0.3, 0.84, fabric, bevel=0.05)
    for x in (-0.92, 0.82):
        box(f'Arm{x}', x, x + 0.1, -0.42, 0.4, 0.3, 0.6, fabric, bevel=0.04)
    return {'seats': [[-0.42, -0.05], [0.42, -0.05]], 'sitLift': 0.0}


def build_couch():
    return couch(plain('#6f6a86', rough=0.9), plain('#7f7a98', rough=0.9), plain('#2a2420', rough=0.6))


def build_leather_couch():
    # Matches the Club Chair (seating_designs.py club_chair(); the owner
    # wanted the two to look the same): its black leather and its bright
    # chrome tufting dots, not dark buttons that vanish into the leather.
    leather = principled('Leather', srgb('#1a181e'), rough=0.3)
    cushion = principled('LeatherCushion', srgb('#24222a'), rough=0.3)
    chrome = plain('#cfd4dc', rough=0.15)
    return couch(leather, cushion, chrome, buttons=chrome)


# --------------------------------------------------------------------------
# Wooden stool: 1 tile, one seat, the simple version of the bar stool.
# --------------------------------------------------------------------------

def build_wood_stool():
    oak = bb.wood('StoolOak', (0.2, 0.09, 0.035), (0.36, 0.17, 0.07))
    for k in range(4):
        a = math.radians(45 + k * 90)
        x, y = math.cos(a) * 0.16, math.sin(a) * 0.16
        cone(f'BackLeg{k}', x, y, 0, 0.6, 0.025, 0.022, oak, verts=10)
    box('BackRungX', -0.13, 0.13, -0.012, 0.012, 0.25, 0.28, oak, bevel=0.004)
    box('BackRungY', -0.012, 0.012, -0.13, 0.13, 0.25, 0.28, oak, bevel=0.004)
    cylinder('Seat', 0, 0, 0.6, 0.68, 0.2, oak, verts=32)
    return {'seats': [[0.0, 0.0]], 'sitLift': 0.27}


# --------------------------------------------------------------------------
# Candle table: a low wooden table with candles, to go with couches.
# --------------------------------------------------------------------------

def build_candle_table():
    oak = bb.wood('TableOak', (0.16, 0.07, 0.03), (0.3, 0.14, 0.06))
    for x in (-0.3, 0.3):
        for y in (-0.3, 0.3):
            box(f'Leg{x}{y}', x - 0.035, x + 0.035, y - 0.035, y + 0.035, 0, 0.36, oak, bevel=0.006)
    box('Top', -0.38, 0.38, -0.38, 0.38, 0.36, 0.42, oak, bevel=0.012)
    for i, (x, y) in enumerate([(-0.12, -0.08), (0.1, 0.1), (0.14, -0.14)]):
        candle(f'Candle{i}', x, y, 0.42)
    return {'seats': [], 'sitLift': 0.0}


# --------------------------------------------------------------------------
# Standing table: a tall round cocktail table, bar height, no seats.
# --------------------------------------------------------------------------

def build_standing_table():
    dark = principled('StandBlack', srgb('#1c1a22'), rough=0.35)
    chrome = plain('#c9ccd6', rough=0.2)
    top = bb.wood('StandOak', (0.2, 0.09, 0.035), (0.36, 0.17, 0.07))
    cylinder('Base', 0, 0, 0, 0.04, 0.22, dark, verts=32)
    cylinder('Pole', 0, 0, 0.04, 1.0, 0.035, chrome, verts=16)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.1, minor_radius=0.012, location=(0, 0, 0.32))
    bb._finish(bpy.context.active_object, chrome, 0)
    bpy.context.active_object.name = 'FootRing'
    cylinder('Top', 0, 0, 1.0, 1.05, 0.3, top, verts=40)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.3, minor_radius=0.018, location=(0, 0, 1.025), major_segments=48)
    bb._finish(bpy.context.active_object, chrome, 0)
    bpy.context.active_object.name = 'TopRim'
    candle('Candle', 0.06, 0.04, 1.05)
    drink = principled('StandDrink', srgb('#3de0ff'), rough=0.1, emission=srgb('#3de0ff'), emission_strength=0.6, alpha=0.85)
    cone('Glass', -0.1, -0.08, 1.05, 1.17, 0.03, 0.045, drink, verts=12)
    return {'seats': [], 'sitLift': 0.0}


# --------------------------------------------------------------------------
# Chrome bar stool: 1 tile, one seat; patrons perch with legs dangling.
# --------------------------------------------------------------------------

def build_stool():
    chrome = plain('#d6d9e2', rough=0.18)
    white = principled('StoolWhite', srgb('#f4f2ee'), rough=0.3)
    red = principled('StoolRed', srgb('#c8142c'), rough=0.6)
    cylinder('BackBase', 0, 0, 0, 0.04, 0.2, chrome, verts=32)
    cylinder('BackPole', 0, 0, 0.04, 0.62, 0.03, chrome, verts=12)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.012, location=(0, 0, 0.3))
    bb._finish(bpy.context.active_object, chrome, 0)
    bpy.context.active_object.name = 'BackFootRing'
    cylinder('SeatShell', 0, 0, 0.6, 0.68, 0.2, white, verts=32)
    cylinder('SeatCushion', 0, 0, 0.68, 0.74, 0.19, red, verts=32)
    return {'seats': [[0.0, 0.0]], 'sitLift': 0.3}


# --------------------------------------------------------------------------
# Velvet, black leather and gold VIP booths: 3 x 3 tiles, a square U.
# --------------------------------------------------------------------------

def booth(seat_mat, back_mat, trim, table_top, seat_angles=None, extras=None):
    """A square U booth: a sofa along the back and one down each side, the
    front open, round a square table. (They were round horseshoes, then
    round with their back corners filled square; the owner liked the square
    look and asked for the circle to go, October 2026.) Tufted buttons and
    piping in the trim colour, in panels so each backrest can go in front
    of or behind the guests on its own (see layers_at())."""
    base = plain('#1e161a', rough=0.6)
    box('PlinthBack', -1.05, 1.05, 0.4, 1.05, 0, 0.1, base, bevel=0.01)
    for x0, x1 in ((-1.05, -0.42), (0.42, 1.05)):
        box(f'PlinthSide{x0}', x0, x1, -1.0, 0.4, 0, 0.1, base, bevel=0.01)
    box('SeatBack', -1.03, 1.03, 0.42, 1.03, 0.1, 0.42, seat_mat, bevel=0.04)
    for x0, x1 in ((-1.03, -0.44), (0.44, 1.03)):
        box(f'SeatSide{x0}', x0, x1, -0.98, 0.42, 0.1, 0.42, seat_mat, bevel=0.04)
    for k, (x0, x1) in enumerate(((-1.05, -0.35), (-0.35, 0.35), (0.35, 1.05))):
        box(f'BackRestB{k}', x0, x1, 0.87, 1.05, 0.42, 1.0, back_mat, bevel=0.02)
        box(f'BackPipingB{k}', x0, x1, 0.865, 1.055, 1.0, 1.03, trim, bevel=0)
        for j in range(3):
            bx = x0 + (x1 - x0) * (j + 0.5) / 3
            for z in (0.6, 0.82):
                sphere(f'BackButtonB{k}{j}{z}', bx, 0.865, z, 0.018, trim, segments=8)
    for side in (-1, 1):
        x0, x1 = (-1.05, -0.87) if side < 0 else (0.87, 1.05)
        face = x1 + 0.005 if side < 0 else x0 - 0.005
        for k, (y0, y1) in enumerate(((-1.0, -0.3), (-0.3, 0.87))):
            box(f'BackRestS{side}{k}', x0, x1, y0, y1, 0.42, 1.0, back_mat, bevel=0.02)
            box(f'BackPipingS{side}{k}', x0 - 0.005, x1 + 0.005, y0, y1, 1.0, 1.03, trim, bevel=0)
            for j in range(2):
                by = y0 + (y1 - y0) * (j + 0.5) / 2
                for z in (0.6, 0.82):
                    sphere(f'BackButtonS{side}{k}{j}{z}', face, by, z, 0.018, trim, segments=8)
    cylinder('TableFoot', 0, -0.2, 0, 0.04, 0.2, trim, verts=24)
    cylinder('TableStem', 0, -0.2, 0.04, 0.52, 0.035, trim, verts=12)
    box('Table', -0.32, 0.32, -0.5, 0.1, 0.52, 0.56, table_top, bevel=0.02)
    box('TableRim', -0.33, 0.33, -0.51, 0.11, 0.51, 0.525, trim, bevel=0.005)
    if extras:
        extras()
    return {'seats': [[-0.42, 0.66, 0], [0.42, 0.66, 0], [-0.7, -0.35, 90], [0.7, -0.35, 270]], 'sitLift': 0.0}


def drinks(colors):
    spots = [(-0.18, -0.08), (0.17, -0.32), (0.15, -0.05), (-0.14, -0.36)]
    for i, ((x, y), c) in enumerate(zip(spots, colors)):
        drink = principled(f'Drink{i}', srgb(c), rough=0.1, emission=srgb(c), emission_strength=0.6, alpha=0.85)
        cone(f'Glass{i}', x, y, 0.56, 0.68, 0.03, 0.045, drink, verts=12)


def build_velvet_booth():
    def extras():
        candle('Candle', 0.0, -0.2, 0.56)
        drinks(['#ff4d8d', '#3de0ff'])
    return booth(principled('Velvet', srgb('#b0102a'), rough=0.85), principled('VelvetDark', srgb('#7c0a1e'), rough=0.85),
                 principled('BoothGold', srgb('#e2b23a'), rough=0.25), principled('TableTop', srgb('#1a1418'), rough=0.15),
                 (150, 90, 30), extras)


def build_black_booth():
    def extras():
        candle('Candle', 0.0, -0.2, 0.56)
        drinks(['#ffd23d', '#ff4d8d', '#7dff9a'])
    return booth(principled('BlackLeather', srgb('#26232a'), rough=0.3), principled('BlackLeatherBack', srgb('#1a181e'), rough=0.3),
                 plain('#c9ccd6', rough=0.2), principled('GlassTop', srgb('#10141c'), rough=0.05),
                 (150, 90, 30), extras)


def build_gold_booth():
    gold = principled('VipGold', srgb('#f0c24a'), rough=0.2, emission=srgb('#a87000'), emission_strength=0.2)

    def extras():
        # Champagne in an ice bucket, flutes, and a warm glow under the seat.
        cylinder('Bucket', 0.0, -0.18, 0.56, 0.72, 0.075, plain('#d8dbe4', rough=0.2), verts=20)
        cylinder('Bottle', 0.0, -0.18, 0.6, 0.86, 0.03, principled('Champagne', srgb('#1f4a2a'), rough=0.15), verts=12)
        cylinder('Foil', 0.0, -0.18, 0.86, 0.9, 0.018, gold, verts=10)
        drinks(['#ffe9a8', '#ffe9a8', '#ffe9a8'])
        glow = neon('VipGlow', (1.0, 0.75, 0.3), 6)
        box('UnderGlowB', -1.06, 1.06, 1.05, 1.06, 0.02, 0.05, glow, bevel=0)
        for x0, x1 in ((-1.06, -1.05), (1.05, 1.06)):
            box(f'UnderGlowS{x0}', x0, x1, -1.0, 1.06, 0.02, 0.05, glow, bevel=0)
        box('UnderGlowF', -1.06, -0.42, -1.01, -1.0, 0.02, 0.05, glow, bevel=0)
        box('UnderGlowF2', 0.42, 1.06, -1.01, -1.0, 0.02, 0.05, glow, bevel=0)
    return booth(principled('Cream', srgb('#f2e6d0'), rough=0.35), principled('CreamBack', srgb('#e6d6b8'), rough=0.35),
                 gold, principled('VipTop', srgb('#f8f4ec'), rough=0.15), (160, 115, 65, 20), extras)

SEATING = {
    'woodStool': build_wood_stool,
    'couch': build_couch,
    'candleTable': build_candle_table,
    'standingTable': build_standing_table,
    'stool': build_stool,
    'leatherCouch': build_leather_couch,
    'velvetBooth': build_velvet_booth,
    'blackBooth': build_black_booth,
    'goldBooth': build_gold_booth,
}


def layers_at(root, seats):
    """Returns a function of the facing giving the back/front layers."""
    from mathutils import Vector
    bpy.context.view_layer.update()
    meshes = [o for o in root.children_recursive if o.type in ('MESH', 'CURVE', 'FONT')]
    centre = {o: sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8 for o in meshes}

    def at(facing):
        # Direction to the camera in the model's own space at this facing.
        a = math.radians(-45 - facing)
        to_cam = (math.cos(a), math.sin(a))
        depth = lambda x, y: x * to_cam[0] + y * to_cam[1]
        def nearer_than_its_seat(o):
            # A backrest goes in front when it is nearer the camera than the
            # seat it belongs to (the closest one), so with two rows facing
            # each other the near row's backs hide the guests sitting there.
            x, y = centre[o].x, centre[o].y
            sx, sy = min(seats, key=lambda s: (s[0] - x) ** 2 + (s[1] - y) ** 2)[:2]
            return depth(x, y) > depth(sx, sy) + 0.02
        front = [o for o in meshes if not o.name.startswith(('Back', 'Canopy'))
                 or (o.name.startswith('Back') and nearer_than_its_seat(o))]
        return {'back': [o for o in meshes if o not in front], 'front': front}
    return at


# How far in front of a seat (toward where the guest faces, in game tiles)
# the guest's body reaches: their knees when facing the camera.
REACH = 0.4


# The newer pieces have one picture per facing and no layers (guests sit on
# top of it and the cut-outs cover them), and their own bench never covers a
# guest facing the camera (own_bench()). Older ones can join when they're
# rendered again. The number is how far from the middle their side and back
# walls start, in game tiles.
LEGS_CLEAR = {'goldBooth': 1.17}
GUEST_HALF = 36     # game pixels: half the widest guest (a ponytail or a hat), and a bit


def own_bench(d, meta, gx, gy, fx, fy, wall):
    """Which pixels are the bench and backrest a guest at gx, gy (facing
    fx, fy) sits on: whatever is beside or behind their knees, but not the
    wall at the end of it. By gx + gy alone its far end counts as nearer the
    camera than they are, and it cut into their shins and hair."""
    import numpy as np
    h, w = d.shape
    px = np.arange(w)[None, :] + 0.5
    across = (px - meta['originX'] * w) / (iso_rig.SUPERSAMPLE * iso_rig.TILE_W / 2)    # gx - gy
    x, y = (d + across) / 2, (d - across) / 2
    ahead = (x - gx) * fx + (y - gy) * fy
    end_wall = np.abs(x * fy - y * fx) > wall
    own_back = x * fx + y * fy < -wall
    return (ahead < REACH) & (~end_wall | own_back)


def occluders(base, meta, depth_dir, name=None):
    """For each facing and seat, the part of the piece that is nearer the
    camera than a guest sitting there (from the depth map), as its own
    image, <base>_occ<seat>_<facing>.png. The game draws it over that
    guest, so a backrest or bench in front of them hides them as it would.
    Returns {facing: [[x, y] offset in the piece's image, or None if
    nothing's in front, per seat]}."""
    import numpy as np
    from PIL import Image, ImageFilter
    out = {}
    for facing in iso_rig.FACINGS:
        full = Image.open(os.path.join(bb.SPRITE_DIR, f'{base}_{facing}.png')).convert('RGBA')
        d, solid = iso_rig.decode_depth(Image.open(os.path.join(depth_dir, f'{base}_depth_{facing}.png')))
        f = math.radians(facing)
        row = []
        for i, seat in enumerate(meta['seats']):
            bx, by, turn = seat[0], seat[1], (seat[2] if len(seat) > 2 else 0)
            x = bx * math.cos(f) - by * math.sin(f)
            y = bx * math.sin(f) + by * math.cos(f)
            look = math.radians(facing + turn)
            fx, fy = math.sin(look), math.cos(look)             # where the guest faces, game gx / gy
            plane = (x - y) + REACH * (fx + fy)                  # gx + gy of the front of their body
            hides = (d > plane) & solid
            if name in LEGS_CLEAR and fx + fy > 0:
                hides &= ~own_bench(d, meta, x, -y, fx, fy, LEGS_CLEAR[name])
            if name in LEGS_CLEAR:
                # Only as wide as a guest, or it covers the other guests' legs.
                k = iso_rig.SUPERSAMPLE
                mid = meta['originX'] * full.width + (x + y) * k * iso_rig.TILE_W / 2
                px = np.arange(full.width)
                hides &= (np.abs(px - mid) < GUEST_HALF * k)[None, :]
            mask = Image.fromarray(hides.astype(np.uint8) * 255)
            mask = mask.filter(ImageFilter.MaxFilter(5))         # take the edge lines along
            alpha = np.minimum(np.asarray(full.getchannel('A')), np.asarray(mask))
            if alpha.max() < 8:
                row.append(None)
                continue
            img = full.copy()
            img.putalpha(Image.fromarray(alpha))
            box = img.getchannel('A').getbbox()
            img.crop(box).save(os.path.join(bb.SPRITE_DIR, f'{base}_occ{i}_{facing}.png'), optimize=True)
            row.append([box[0], box[1]])
        out[str(facing)] = row
    return out


# Someone perched on a stool facing the camera has their legs in front of all
# of it, so nothing of it goes over them (the cut-out sliced their knee).
STOOLS = ('woodStool', 'stool', 'blackStool')


def uncover_front(base, meta):
    for facing in ('0', '90'):
        meta['occluders'][facing] = [None] * len(meta['seats'])
        for i in range(len(meta['seats'])):
            path = os.path.join(bb.SPRITE_DIR, f'{base}_occ{i}_{facing}.png')
            if os.path.exists(path):
                os.remove(path)


def build(name, preview_dir=None):
    scene = iso_rig.reset_scene()
    cam = iso_rig.add_camera(scene)
    iso_rig.add_lighting(scene)
    bb.M.clear()
    root = bpy.data.objects.new(f'Seat_{name}', None)
    scene.collection.objects.link(root)
    bb.ROOT = root
    info = SEATING[name]()
    # A piece nobody sits on (a table) is one layer, like a decoration.
    layers = layers_at(root, info['seats']) if info['seats'] and name not in LEGS_CLEAR else (lambda facing: {})
    base = f'seat_{name}'
    if preview_dir:
        os.makedirs(preview_dir, exist_ok=True)
        origin = iso_rig.check_projection(scene, cam)
        iso_rig.add_outlines(scene, root)
        iso_rig.apply_model_scale(root)
        everything = list(root.children_recursive)
        for lname, objs in [('all', everything)] + list(layers(0).items()):
            keep = set(objs)
            for o in everything:
                o.hide_render = o not in keep
            scene.render.filepath = os.path.join(preview_dir, f'{base}_{lname}.png')
            bpy.ops.render.render(write_still=True)
        print(f'{base} origin_px:', origin, flush=True)
        return
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'{base}.blend'))
    depth_dir = os.path.join(HERE, '..', 'build', 'depth')
    meta = iso_rig.render_facings(scene, cam, root, base, bb.SPRITE_DIR, layers=layers,
                                  depth_dir=depth_dir if info['seats'] else None)
    # Seats are modelled at the original scale; the game wants them in tiles.
    s = iso_rig.MODEL_SCALE
    meta['seats'] = [[round(seat[0] * s, 4), round(seat[1] * s, 4), *seat[2:]] for seat in info['seats']]
    meta['sitLift'] = round(info['sitLift'] * s, 4)
    if info['seats']:
        meta['occluders'] = occluders(base, meta, depth_dir, name)
        if name in STOOLS:
            uncover_front(base, meta)
    meta.pop('crop', None)
    with open(os.path.join(bb.SPRITE_DIR, f'{base}.json'), 'w') as f:
        json.dump(meta, f, indent=2)
        f.write('\n')
    print(f'{base}:', meta, flush=True)


def main():
    from seating_designs import DESIGNS
    SEATING.update(DESIGNS)
    args = sys.argv[1:]
    preview = None
    if args[:1] == ['--preview']:
        preview, args = args[1], args[2:]
    for name in args or list(SEATING):
        build(name, preview)


if __name__ == '__main__':
    main()
