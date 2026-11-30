"""Build the holiday felt-hat reveal and render a browser-ready clip with Blender 5.3."""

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
RNG = random.Random(92)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, roughness, *, metallic=0, sheen=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Sheen Weight'].default_value = sheen
    return mat


def add_fibers(mat, scale, strength, distance):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    tex_coord = nodes.new('ShaderNodeTexCoord')
    links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = distance
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], nodes.get('Principled BSDF').inputs['Normal'])


def wood_material():
    mat = material('Waxed walnut', (.14, .062, .032), .46)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    coords = nodes.new('ShaderNodeTexCoord')
    scale = nodes.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    scale.inputs[1].default_value = (.42, 7.5, 3)
    grain = nodes.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 4
    grain.inputs['Detail'].default_value = 3.5
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = .20
    ramp.color_ramp.elements[0].color = (.064, .025, .012, 1)
    ramp.color_ramp.elements[1].position = .81
    ramp.color_ramp.elements[1].color = (.23, .11, .048, 1)
    links.new(coords.outputs['Object'], scale.inputs[0])
    links.new(scale.outputs['Vector'], grain.inputs['Vector'])
    links.new(grain.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])
    return mat


def group(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def block(name, location, size, mat, parent=None, bevel=.015):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = location
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new('Soft edges', 'BEVEL')
        modifier.width, modifier.segments = bevel, 3
        obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return obj


def lathe(name, profile, mat, parent, ellipticity=.83, segments=80):
    """Spin a cross-section around Z, keeping the back of the hat slightly narrow."""
    vertices = []
    for radius, z in profile:
        for i in range(segments):
            angle = i * math.tau / segments
            vertices.append((radius * math.cos(angle), radius * math.sin(angle) * ellipticity, z))
    faces = []
    for ring in range(len(profile)):
        a = ring * segments
        b = ((ring + 1) % len(profile)) * segments
        for i in range(segments):
            following = (i + 1) % segments
            faces.append((a + i, a + following, b + following, b + i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = parent
    mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return obj


def pose(obj, time, location, rotation=(0, 0, 0)):
    frame = round(time * FPS) + 1
    obj.location = location
    obj.rotation_euler = rotation
    obj.keyframe_insert(data_path='location', frame=frame)
    obj.keyframe_insert(data_path='rotation_euler', frame=frame)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def softbox(name, location, target, color, power, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)


felt = material('Forest green felt', (.017, .057, .037), .81, sheen=.54)
lining = material('Deep green lining', (.012, .032, .024), .74, sheen=.20)
velvet = material('Burgundy ribbon', (.24, .028, .05), .41, sheen=.52)
brass = material('Brushed brass', (.61, .33, .09), .32, metallic=.78)
paper = material('Cream stationery', (.90, .82, .68), .68)
add_fibers(felt, 140, .35, .018)
add_fibers(velvet, 180, .22, .010)
add_fibers(paper, 132, .14, .007)

block('Walnut tabletop', (0, 0, -.13), (28, 19, .25), wood_material(), bevel=.035)
block('Green studio backdrop', (0, 4.4, 2.4), (30, .20, 9),
      material('Green backdrop', (.027, .092, .063), .83), bevel=0)

hat = group('Felt top hat')
lathe('Rounded turned brim', [
    (.83, .105), (1.03, .090), (1.28, .068), (1.53, .082), (1.67, .127),
    (1.72, .173), (1.70, .207), (1.64, .212), (1.51, .163), (1.28, .126),
    (1.04, .146), (.84, .166),
], felt, hat)
lathe('Open felt crown', [
    (.98, .126), (.98, .27), (1.01, .63), (1.095, 1.23), (1.115, 1.36),
    (1.105, 1.407), (1.075, 1.427), (1.033, 1.426), (1.009, 1.398),
    (1.017, 1.351), (1.003, 1.205), (.933, .62), (.90, .165),
], felt, hat)
lathe('Felt lining visible through the top', [
    (.907, .17), (.934, .63), (1.004, 1.205), (1.015, 1.335), (1.002, 1.34),
    (.993, 1.200), (.920, .63), (.892, .17),
], lining, hat)
lathe('Burgundy grosgrain band', [
    (.985, .21), (1.006, .225), (1.017, .425), (1.007, .445), (.984, .428), (.976, .230),
], velvet, hat)
for z, radius in ((.247, 1.009), (.407, 1.017)):
    lathe('Gold-stitched ribbon edge', [
        (radius - .005, z - .006), (radius + .006, z - .005),
        (radius + .008, z + .004), (radius - .005, z + .008),
    ], brass, hat)
lathe('Inset crown floor', [(0, .16), (.906, .16), (.908, .2), (0, .20)], lining, hat)
for x in (-.115, .115):
    block('Buckle side', (x, -.849, .325), (.036, .029, .181), brass, hat, .012)
for z in (.245, .404):
    block('Buckle edge', (0, -.849, z), (.234, .029, .032), brass, hat, .011)

for t, lean in [(0, 0), (.58, 0), (.89, -.020), (1.18, .040), (1.43, -.048), (1.68, .039),
                (1.94, -.033), (2.19, .022), (2.48, -.016), (2.84, .008), (3.12, 0)]:
    pose(hat, t, (0, 0, abs(lean) * 1.43), (lean * .31, lean, lean * -.34))

for i in range(12):
    width = RNG.uniform(.28, .51)
    slip = block(f'Folded slip {i + 1:02}', (0, 0, .3),
                 (width, RNG.uniform(.15, .24), .014), paper, bevel=.006)
    start = .78 + .157 * i
    x, y = RNG.uniform(-.35, .35), RNG.uniform(-.3, .3)
    drift = RNG.uniform(-.33, .33)
    apex = RNG.uniform(1.50, 2.17)
    pose(slip, start, (x, y, .64), (.30, .64, i))
    pose(slip, start + .23, (x, y, 1.37), (.55, .46, i + .25))
    pose(slip, start + .49, (x + drift, y - .13, apex), (1.6, .9, i + .75))
    pose(slip, start + .79, (x + drift * .68, y, 1.33), (2.75, 1.3, i + 1.6))
    pose(slip, start + 1.04, (x + drift * .38, y, .46), (3.2, 1.5, i + 1.7))

camera_data = bpy.data.cameras.new('Hat reveal camera')
camera_data.type, camera_data.ortho_scale = 'ORTHO', 7.0
camera = bpy.data.objects.new('Hat reveal camera', camera_data)
scene.collection.objects.link(camera)
camera.location = (0, -8.1, 4.00)
aim(camera, (0, 0, 1.60))
scene.camera = camera

chosen = group('Selected folded note')
hinge_top = group('Upper paper wing hinge', chosen)
hinge_bottom = group('Lower paper wing hinge', chosen)
block('Center of name paper', (0, 0, 0), (2.72, .59, .016), paper, chosen, .007)
block('Upper paper panel', (0, .145, 0), (2.72, .294, .015), paper, hinge_top, .007)
block('Lower paper panel', (0, -.145, 0), (2.72, .294, .015), paper, hinge_bottom, .007)
camera_pitch = camera.rotation_euler.x
settled_location = (0, -.22, 2.78)
for time, location, tilt, twist, roll in [
    (0, (0, 0, .55), -.38, -.35, -.32),
    (2.28, (0, 0, .55), -.38, -.35, -.32),
    (3.08, (-.18, .01, 1.43), -.58, -.72, -.31),
    (4.13, (.11, -.07, 2.32), -.27, .41, .20),
    (5.27, (-.05, -.19, 2.66), .07, -.15, -.075),
    (5.86, (0, -.23, 2.83), 0, .04, .018),
    (6.92, settled_location, 0, 0, 0),
    (8.60, settled_location, 0, 0, 0),
    (8.98, (0, -.02, 1.13), -.34, .28, -.22),
]:
    pose(chosen, time, location, (camera_pitch + tilt, twist, roll))
    scale = .42 if time < 5.27 or time > 8.6 else 1 if time >= 6.92 else .74
    chosen.scale = (scale, scale, scale)
    chosen.keyframe_insert(data_path='scale', frame=round(time * FPS) + 1)
for time, angle in [(0, 3.0), (5.25, 3.0), (5.91, 1.67), (6.42, .16),
                    (6.69, -.08), (6.92, 0), (8.60, 0), (8.98, 1.9)]:
    pose(hinge_top, time, (0, .294, .002), (angle, 0, 0))
    pose(hinge_bottom, time, (0, -.294, .001), (-angle * .99, 0, 0))

softbox('Warm window key', (-4.7, -3, 6.6), (0, 0, 1), (1, .77, .54), 870, 4.5)
softbox('Soft camera fill', (3.9, -4.9, 4), (0, 0, 1), (.76, .91, .90), 330, 4)
softbox('Amber rim', (1.8, 2.7, 4.8), (0, 0, 1.3), (1, .64, .32), 920, 3.7)
softbox('Background wash', (-4, 2.2, 4), (0, 4.3, 2), (.49, .77, .65), 200, 4)
scene.world = bpy.data.worlds.new('Soft room ambience')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .28

scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 640, 400
scene.render.resolution_percentage = 100
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, 9 * FPS

scene.frame_set(169)
card_center = world_to_camera_view(scene, camera, chosen.matrix_world @ Vector((0, 0, .009)))
print(f'CARD_CENTER {card_center.x:.5f} {1 - card_center.y:.5f}; PAPER_SIZE {2.72 / 7:.5f} {1.176 / (7 * 400 / 640):.5f}', flush=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    check_arg = args.index('--check') + 1
    time = float(args[check_arg]) if len(args) > check_arg else 7.0
    scene.frame_set(round(time * FPS) + 1)
    scene.cycles.samples = 10
    scene.render.filepath = str(Path(tempfile.gettempdir()) / f'hat-preview-{time:g}.png')
    bpy.ops.render.render(write_still=True)
else:
    assets = ROOT / 'src' / 'assets'
    assets.mkdir(exist_ok=True)
    scene.frame_set(1)
    scene.render.image_settings.media_type = 'VIDEO'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.filepath = '//../../src/assets/hat'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'docs' / 'media' / 'hat.blend'))
    bpy.ops.render.render(animation=True)
    (assets / 'hat0001-0216.mp4').replace(assets / 'hat.mp4')
