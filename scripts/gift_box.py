"""Build the editable Pastel reveal and render its browser clip in Blender 5.3."""
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
FPS = 24
random.seed(214)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, roughness, metallic=0, grain=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if grain:
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 170
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = grain
        bump.inputs['Distance'].default_value = 0.018
        mat.node_tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        mat.node_tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return mat


def cube(name, position, dimensions, mat, bevel=0.025, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = position
    obj.scale = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    modifier = obj.modifiers.new('Rounded edges', 'BEVEL')
    modifier.width = bevel
    modifier.segments = 3
    obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return obj


def group(name, position, parent=None):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = position
    return obj


def pose(obj, seconds, position, rotation=(0, 0, 0)):
    frame = round(seconds * FPS) + 1
    obj.location = position
    obj.rotation_euler = rotation
    obj.keyframe_insert(data_path='location', frame=frame)
    obj.keyframe_insert(data_path='rotation_euler', frame=frame)


def aim(obj, at):
    obj.rotation_euler = (Vector(at) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def light(name, position, color, power, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    aim(obj, (0, 0, 1))


paper = material('Rose wrapping paper', (.67, .18, .28), .46, grain=.19)
inside = material('Cream paper lining', (.82, .61, .51), .63, grain=.16)
satin = material('Champagne satin', (.83, .51, .23), .27, .35)
satin.node_tree.nodes.get('Principled BSDF').inputs['Sheen Weight'].default_value = .35
ivory = material('Ivory card stock', (.91, .83, .72), .55, grain=.13)
surface = material('Lilac studio surface', (.30, .21, .37), .58)
cube('Studio surface', (0, 0, -.13), (200, 200, .24), surface)

box = group('Box pivot', (0, 0, 0))
cube('Box bottom', (0, 0, .08), (1.9, 1.68, .16), paper, parent=box)
for sign in (-1, 1):
    cube('Box side', (sign * .91, 0, .58), (.09, 1.68, 1.08), paper, parent=box)
    cube('Box front or back', (0, sign * .80, .58), (1.9, .09, 1.08), paper, parent=box)
    cube('Paper lining', (sign * .854, 0, .59), (.022, 1.46, 1.02), inside, parent=box)
    cube('Paper lining', (0, sign * .744, .59), (1.71, .022, 1.02), inside, parent=box)

lid = group('Lid pivot', (0, 0, 1.17))
cube('Lid', (0, 0, 0), (2.02, 1.80, .24), paper, .055, lid)
cube('Ribbon across lid', (0, 0, .124), (2.01, .21, .018), satin, .008, lid)
cube('Ribbon around lid', (0, 0, .129), (.22, 1.78, .018), satin, .008, lid)


def ribbon(name, path, width, parent):
    vertices = []
    for x, y, z in path:
        vertices.extend(((x, y - width / 2, z), (x, y + width / 2, z)))
    faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(vertices) - 2, 2)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = parent
    mesh.materials.append(satin)
    for poly in mesh.polygons:
        poly.use_smooth = True
    mod = obj.modifiers.new('Smooth satin', 'SUBSURF')
    mod.levels = 2
    obj.modifiers.new('Ribbon thickness', 'SOLIDIFY').thickness = .012
    return obj


cube('Bow knot', (0, 0, .18), (.23, .25, .10), satin, .045, lid)
for sign in (-1, 1):
    loop = ribbon('Satin loop', [(sign * x, 0, z) for x, z in [
        (.07, .18), (.34, .45), (.77, .49), (.86, .35), (.69, .20), (.36, .18), (.08, .18)
    ]], .27, lid)
    pose(loop, 2.35, (0, 0, 0))
    pose(loop, 3.45, (sign * .13, 0, -.055), (0, sign * .13, sign * .24))
    tail = ribbon('Satin tail', [(sign * x, -.20 - x / 4, z) for x, z in [
        (.04, .18), (.34, .16), (.67, .18), (.84, .11), (.94, .035)
    ]], .18, lid)
    pose(tail, 2.35, (0, 0, 0))
    pose(tail, 3.45, (sign * .08, -.045, -.018), (.23, 0, sign * -.19))

for t, tilt in [(0, 0), (1, 0), (1.22, .035), (1.46, -.048), (1.67, .075),
                (1.85, -.095), (2.03, .115), (2.20, -.079), (2.42, .041), (2.65, 0),
                (3.40, 0), (3.61, -.085), (3.85, .055), (4.10, 0)]:
    pose(box, t, (0, 0, abs(math.sin(tilt)) * .93), (0, tilt, 0))
    if t <= 3.40:
        pose(lid, t, (math.sin(tilt) * 1.17, 0, 1.17 + abs(math.sin(tilt)) * .93), (0, tilt, 0))

for t, x, y, z, rx, ry, rz in [
    (3.6, -.16, .02, 1.48, .12, -.23, -.08),
    (4.01, -1.19, .22, 2.44, .38, -.85, -.35),
    (4.51, -2.12, .37, 1.40, .23, -1.52, -.50),
    (4.79, -2.24, .49, .87, .16, -1.54, -.53),
    (4.96, -2.31, .55, .96, .1, -1.24, -.52),
    (5.17, -2.36, .60, .54, .02, -.47, -.48),
    (5.38, -2.38, .62, .13, 0, 0, -.47),
]:
    pose(lid, t, (x, y, z), (rx, ry, rz))

camera_data = bpy.data.cameras.new('Studio camera')
camera_data.type, camera_data.ortho_scale = 'ORTHO', 7.2
camera = bpy.data.objects.new('Studio camera', camera_data)
scene.collection.objects.link(camera)
camera.location = (0, -9, 4.35)
aim(camera, (0, 0, 1.52))
scene.camera = camera
card = cube('Blank name card', (0, 0, .53), (2.62, .98, .034), ivory, .018)
face_camera = tuple(camera.rotation_euler)
for t, position, angle in [
    (0, (0, 0, .54), 0), (5.16, (0, 0, .54), 0),
    (6.13, (0, -.06, 1.63), -.10), (6.8, (0, -.27, 2.61), .025),
    (7.04, (0, -.30, 2.53), 0),
    (8.59, (0, -.30, 2.53), 0), (8.98, (0, 0, .54), 0),
]:
    pose(card, t, position, (face_camera[0], face_camera[1], angle))
    card.scale = (1, 1, 1) if 5.16 < t < 8.98 else (.62, .62, .62)
    card.keyframe_insert(data_path='scale', frame=round(t * FPS) + 1)

palette = [
    material('Raspberry paper', (.53, .024, .13), .45),
    material('Deep teal paper', (.013, .32, .32), .46),
    material('Marine blue paper', (.045, .16, .52), .46),
    material('Marigold paper', (.88, .34, .027), .44),
]
for i in range(50):
    width = random.uniform(.067, .105)
    length = width * random.choice((1, 1.6, 2.25))
    strip = cube(f'Confetti {i + 1:02}', (0, 0, -.2),
                 (width, length, .006), palette[i % len(palette)], .004)
    side = -1 if i % 2 else 1
    travel = random.uniform(1.55, 2.9)
    depth = random.uniform(-1.5, .66)
    lift, phase = random.uniform(2.15, 3.6), random.uniform(0, math.tau)
    origin = side * random.uniform(.10, .56)
    launch = 3.57 + random.uniform(0, .19)
    pose(strip, launch - .08, (origin, 0, -.25))
    pose(strip, launch, (origin, 0, 1.12))
    for j in range(1, 24):
        age = j * .19
        spread = 1 - math.exp(-age * 1.45)
        z = 1.12 + lift * spread - 1.43 * age ** 1.4
        flutter = .1 * (math.sin(phase + age * 7) - math.sin(phase)) * spread
        x = origin + side * travel * spread + flutter
        y = depth * spread
        settled = z < .035
        pose(strip, launch + age, (x, y, max(.017, z)),
             (.1, 0, phase) if settled else (age * 8 + phase, age * 5, phase + age * 3))
        if settled:
            break

light('Warm key softbox', (-3.7, -3.2, 6), (1, .83, .74), 740, 4)
light('Cool fill softbox', (4, -1, 4.5), (.74, .82, 1), 400, 4)
light('Rim softbox', (1, 3, 5), (1, .75, .86), 900, 3)
scene.world = bpy.data.worlds.new('Studio ambience')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .30
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 640, 400
scene.render.resolution_percentage = 100
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, 9 * FPS

scene.frame_set(round(7.04 * FPS) + 1)
center = world_to_camera_view(scene, camera, card.matrix_world @ Vector((0, 0, .017)))
print(f'CARD_CENTER: {center.x:.5f}, {1 - center.y:.5f}', flush=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    check_time = float(args[args.index('--check') + 1]) if len(args) > 1 else 7.04
    scene.frame_set(round(check_time * FPS) + 1)
    scene.cycles.samples = 12
    scene.render.filepath = str(Path(tempfile.gettempdir()) / 'gift-box-check.png')
    bpy.ops.render.render(write_still=True)
else:
    assets = ROOT / 'src' / 'assets'
    assets.mkdir(exist_ok=True)
    scene.frame_set(1)
    scene.render.image_settings.media_type = 'VIDEO'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.filepath = '//../../src/assets/gift-box'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'docs' / 'media' / 'gift-box.blend'))
    bpy.ops.render.render(animation=True)
    (assets / 'gift-box0001-0216.mp4').replace(assets / 'gift-box.mp4')
