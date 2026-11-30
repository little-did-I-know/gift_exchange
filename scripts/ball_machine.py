"""Build and render the Game Show ball-machine reveal in Blender 5.3."""
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_common import bokeh_light, configure_render, frame_box, make_camera  # noqa: E402


ROOT = Path(__file__).resolve().parents[1]
FPS = 24
rng = random.Random(38)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, roughness=.34, metallic=0, glow=0, coat=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Emission Color'].default_value = (*color, 1)
    shader.inputs['Emission Strength'].default_value = glow
    shader.inputs['Coat Weight'].default_value = coat
    shader.inputs['Coat Roughness'].default_value = .04
    return mat


def assign(obj, name, mat, smooth=False):
    obj.name = name
    obj.data.materials.append(mat)
    if smooth:
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    return obj


def box(name, at, size, mat, bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = assign(bpy.context.object, name, mat)
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = obj.modifiers.new('Rounded edges', 'BEVEL')
    edge.width, edge.segments = bevel, 3
    obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return obj


def cylinder(name, at, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=depth, location=at)
    obj = assign(bpy.context.object, name, mat)
    edge = obj.modifiers.new('Machined edge', 'BEVEL')
    edge.width, edge.segments = .045, 3
    obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return obj


def sphere(name, at, radius, mat, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=at)
    return assign(bpy.context.object, name, mat, True)


def empty(name):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    return obj


def pose(obj, seconds, at, rotation=(0, 0, 0), scale=1):
    frame = round(seconds * FPS) + 1
    obj.location, obj.rotation_euler, obj.scale = at, rotation, (scale,) * 3
    for prop in ('location', 'rotation_euler', 'scale'):
        obj.keyframe_insert(data_path=prop, frame=frame)


def pipe(name, points, mat, width, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth, data.bevel_resolution = width, 4
    line = data.splines.new('POLY')
    line.points.add(len(points) - 1)
    for target, point in zip(line.points, points):
        target.co = (*point, 1)
    line.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    data.materials.append(mat)
    return obj


def aim(obj, at):
    obj.rotation_euler = (Vector(at) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def light(name, at, target, color, power, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = at
    aim(obj, target)


def lettering(name, body, at, size, mat):
    data = bpy.data.curves.new(name, 'FONT')
    data.body, data.align_x, data.align_y = body, 'CENTER', 'CENTER'
    data.size, data.extrude = size, .002
    data.materials.append(mat)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location, obj.rotation_euler = at, (math.pi / 2, 0, 0)
    return obj


violet = material('Purple enamel', (.13, .017, .34), .25, .45)
dark = material('Black plum plastic', (.023, .007, .052), .38)
gold = material('Brushed gold', (.79, .43, .055), .26, .65)
yellow = material('Marquee lamps', (1, .58, .11), .23, glow=2.2)
cyan = material('Globe edge light', (.19, .62, 1), .27, glow=.75)
floor = material('Indigo studio floor', (.030, .010, .070), .16, coat=.6)
cream = material('Porcelain white', (.87, .82, .74), .36)
card_stock = material('Ivory card stock', (.94, .87, .71), .52)
ball_colors = [
    material('Sun yellow', (.96, .54, .045), .25, coat=1),
    material('Tangerine', (.92, .17, .045), .28, coat=1),
    material('Hot pink', (.75, .05, .23), .27, coat=1),
    material('Electric blue', (.07, .36, .89), .24, coat=1),
    material('Turquoise', (.03, .66, .48), .26, coat=1),
]

box('Stage floor', (0, 0, -.13), (200, 200, .24), floor)
cylinder('Low stage platform', (0, .15, .07), 2.79, .16, violet)
cylinder('Gold platform rim', (0, .15, .11), 2.80, .038, gold)
cylinder('Lottery machine lower plinth', (-1.05, .15, .26), 1.53, .26, dark)
cylinder('Gold lower trim', (-1.05, .15, .41), 1.46, .08, gold)
box('Enamel machine base', (-1.05, .15, .79), (2.62, 1.44, .73), violet, .14)
box('Marquee rim', (-1.05, -.583, .78), (1.88, .12, .47), gold, .09)
box('Marquee face', (-1.05, -.653, .78), (1.76, .065, .38), dark, .06)
lettering('Marquee lettering', 'LUCKY DRAW', (-1.05, -.692, .78), .172, cream)
for x in (-2.17, .07):
    for z in (.67, .89):
        sphere('Marquee lamp', (x, -.59, z), .055, yellow, 16, 10)
cylinder('Bowl seat', (-1.05, .15, 1.16), 1.24, .18, gold)

globe = Vector((-1.05, .15, 2.52))
radius = 1.42
angles = [math.tau * index / 96 for index in range(96)]
for y, ring_radius, mat, width in [(.21, radius, gold, .052), (.18, radius - .07, cyan, .015)]:
    pipe('Globe rim', [globe + Vector((ring_radius * math.cos(a), y, ring_radius * math.sin(a)))
                       for a in angles], mat, width, True)
pipe('Globe back seam', [globe + Vector((radius * math.cos(a), radius * math.sin(a), 0))
                         for a in angles if math.sin(a) >= 0], gold, .034)
for side in (-1, 1):
    arc = [math.radians(arc_degree) / 2 + math.radians(23) for arc_degree in range(102)]
    pipe('Curved reflection', [globe + Vector((side * 1.23 * math.cos(a), -.70, 1.23 * math.sin(a)))
                               for a in arc], cyan, .014 if side > 0 else .029)

# This acrylic shell transmits the studio lighting without muting the numbered balls.
acrylic = bpy.data.materials.new('Clear exhibition acrylic')
acrylic.use_nodes = True
nodes = acrylic.node_tree.nodes
links = acrylic.node_tree.links
transparent = nodes.new('ShaderNodeBsdfTransparent')
highlight = nodes.new('ShaderNodeBsdfGlossy')
highlight.inputs['Color'].default_value = (.75, .85, 1, 1)
highlight.inputs['Roughness'].default_value = .03
mix = nodes.new('ShaderNodeMixShader')
fresnel = nodes.new('ShaderNodeFresnel')
fresnel.inputs['IOR'].default_value = 1.5
links.new(fresnel.outputs[0], mix.inputs[0])
links.new(transparent.outputs[0], mix.inputs[1])
links.new(highlight.outputs[0], mix.inputs[2])
links.new(mix.outputs[0], nodes.get('Material Output').inputs['Surface'])
sphere('Clear mixing chamber', globe, radius - .015, acrylic, 48, 32)

for side in (-1, 1):
    pipe('Gold guide rail', [(x, -.55 + side * .27, z) for x, z in
                            [(.0, 1.66), (.38, 1.62), (.77, 1.32), (1.10, 1.02), (1.53, .89)]],
         gold, .047)
box('Pickup tray', (1.72, -.53, .48), (1.52, .96, .36), violet, .14)
box('Pickup tray gold rim', (1.72, -.53, .67), (1.47, .89, .08), gold, .10)
box('Pickup tray insert', (1.72, -.53, .715), (1.35, .79, .055), dark, .08)

positions = [(-.83, -.20, -.72), (-.37, -.52, -.96), (.13, -.49, -1.02),
             (.61, -.38, -.81), (.95, -.20, -.49), (-.66, .16, -.97),
             (0, .11, -1.13), (.59, .19, -.91), (-.80, .19, -.64), (.54, .34, -.64),
             (-.21, -.68, -.59), (.30, -.66, -.58), (-.36, .45, -.65)]
for i, p in enumerate(positions):
    ball = empty(f'Numbered draw ball {i + 1}')
    shell = sphere('Glossy colored shell', (0, 0, 0), .218, ball_colors[i % len(ball_colors)])
    shell.parent = ball
    badge = sphere('White number medallion', (0, -.189, 0), .117, cream)
    badge.scale.y = .31
    badge.parent = ball
    digits = lettering('Ball number', str(i + 1), (0, -.226, 0), .145, dark)
    digits.parent = ball
    rest = globe + Vector(p)
    spin = rng.uniform(-.45, .45)
    pose(ball, 0, rest, (.15, 0, spin))
    pose(ball, .65, rest, (.15, 0, spin))
    for step in range(13):
        t = .87 + step * .23
        angle = i * math.tau / len(positions) + step * (1.01 if i % 2 else .74)
        spread = .86 + .20 * math.sin(angle + i)
        bounce = globe + Vector((spread * math.cos(angle), .48 * math.sin(angle * 1.9 + i),
                                 .74 * math.sin(angle) - .10))
        pose(ball, t, bounce, (.58 * step, .57 * step, spin + .66 * step))
    pose(ball, 3.98, rest + Vector((.04, 0, .13)), (.55, .12, spin))
    pose(ball, 4.21, rest, (.15, 0, spin))


def capsule_half(name, top):
    rings, segments, radius = 8, 40, .303
    vertices = []
    for ring in range(rings + 1):
        tilt = ring * (math.pi * .5 - .003) / rings
        for index in range(segments):
            angle = math.tau * index / segments
            vertices.append((radius * math.cos(tilt) * math.cos(angle),
                             radius * math.cos(tilt) * math.sin(angle),
                             (1 if top else -1) * radius * math.sin(tilt)))
    faces = []
    for ring in range(rings):
        for index in range(segments):
            a, b = ring * segments + index, ring * segments + (index + 1) % segments
            face = (a, b, b + segments, a + segments)
            faces.append(face if top else face[::-1])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    assign(obj, name, ball_colors[0], True)
    thickness = obj.modifiers.new('Molded plastic', 'SOLIDIFY')
    thickness.thickness = .025
    return obj


selected = empty('Winning capsule')
upper, lower = capsule_half('Upper capsule shell', True), capsule_half('Lower capsule shell', False)
upper.parent = lower.parent = selected
seam = pipe('Capsule seam', [(.304 * math.cos(a), .304 * math.sin(a), 0) for a in angles],
            gold, .017, True)
seam.parent = lower
for t, at, angle, scale in [
    (0, (.36, -.56, 1.66), 0, .001), (3.29, (.36, -.56, 1.66), 0, .001),
    (3.42, (.36, -.56, 1.80), 0, 1), (3.64, (.58, -.56, 1.70), -1.1, 1),
    (4.02, (1.13, -.56, 1.30), -3.1, 1), (4.39, (1.63, -.56, 1.03), -5.1, 1),
    (4.58, (1.82, -.56, 1.14), -6.0, 1), (4.84, (1.85, -.56, 1.03), -math.tau, 1),
    (5.11, (1.84, -.56, 1.05), -math.tau, 1),
]:
    pose(selected, t, at, (0, angle, 0), scale)
pose(upper, 4.91, (0, 0, 0))
pose(upper, 5.28, (.22, .08, .47), (.42, -.62, -.30))
pose(upper, 5.79, (.49, .09, .015), (1.60, -.52, -.35))
pose(upper, 5.96, (.52, .09, -.04), (1.78, -.52, -.34))

camera = make_camera(scene, 'Studio camera', (0, -10.2, 4.4), (.05, 0, 2.0), 46, fstop=2.2)

card = box('Blank live-name card', (0, 0, 0), (2.64, .99, .046), card_stock, .026)
card_angle = camera.rotation_euler.copy()
for t, at, tilt, scale in [
    (0, (1.84, -.56, 1.05), 0, .001), (5.22, (1.84, -.56, 1.05), .3, .001),
    (5.68, (1.74, -.67, 1.66), .23, .43), (6.54, (1.64, -.89, 2.62), -.07, 1.06),
    (7.0, (1.64, -.89, 2.5), 0, 1), (8.63, (1.64, -.89, 2.5), 0, 1),
    (8.98, (1.84, -.56, 1.05), 0, .001),
]:
    pose(card, t, at, (card_angle.x, card_angle.y, card_angle.z + tilt), scale)

light('Warm studio key', (-3.9, -4.6, 7.4), (-.8, 0, 1.9), (1, .89, .74), 820, 4.1)
light('Cold studio fill', (3.5, -3.4, 4), (.4, 0, 1.7), (.55, .69, 1), 570, 3.6)
light('Arena lavender rim', (-2, 3, 6.0), (-.6, 0, 2.2), (.59, .31, 1), 1100, 3.2)
light('Golden rim', (3.1, 1.8, 4.8), (1.5, 0, 1.5), (1, .65, .26), 520, 2.6)
scene.world = bpy.data.worlds.new('Studio ambient light')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value = (.045, .016, .11, 1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .55
configure_render(scene, FPS, 9)
for i in range(34):
    light_x, light_z = rng.uniform(-14, 14), rng.uniform(1.5, 9)
    if abs(light_x + 1) < 4.3 and light_z < 7:  # keep orbs from reading as extra balls behind the glass
        light_z = rng.uniform(7.2, 9.5)
    bokeh_light(f'Arena light {i + 1:02}', (light_x, 9 + rng.uniform(-1, 3), light_z),
                rng.uniform(.18, .5), rng.choice([(.52, .22, 1), (1, .5, .08), (.12, .45, 1), (1, .14, .5)]), rng.uniform(2.5, 6))

scene.frame_set(7 * FPS + 1)
print('NAME_AREA', frame_box(scene, camera, card, 1.32, .495, inset=(.86, .76)), flush=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    if len(args) == 2:
        scene.frame_set(round(float(args[1]) * FPS) + 1)
    scene.cycles.samples = 48
    scene.render.filepath = str(Path(tempfile.gettempdir()) / 'ball-machine-check.png')
    bpy.ops.render.render(write_still=True)
else:
    assets = ROOT / 'src' / 'assets'
    assets.mkdir(exist_ok=True)
    scene.frame_set(1)
    scene.render.image_settings.media_type = 'VIDEO'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.filepath = '//../../src/assets/ball-machine'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'docs' / 'media' / 'ball-machine.blend'))
    bpy.ops.render.render(animation=True)
    (assets / 'ball-machine0001-0216.mp4').replace(assets / 'ball-machine.mp4')
