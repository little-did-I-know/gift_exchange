"""Build the holiday felt-hat reveal and render a browser-ready clip with Blender 5.3."""

import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_common import configure_render, frame_box, make_camera  # noqa: E402


ROOT = Path(__file__).resolve().parents[1]
FPS = 24
RNG = random.Random(92)
LIFT = .45  # the crown is taller than the first version of the hat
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
    mat = material('Waxed walnut', (.14, .062, .032), .34)
    mat.node_tree.nodes.get('Principled BSDF').inputs['Coat Weight'].default_value = .35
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
    ramp.color_ramp.elements[0].color = (.028, .011, .006, 1)
    ramp.color_ramp.elements[1].position = .81
    ramp.color_ramp.elements[1].color = (.13, .055, .026, 1)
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


def softbox(name, location, target, color, power, size, spread=180):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    data.spread = math.radians(spread)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)


felt = material('Forest green felt', (.010, .042, .026), .92, sheen=1)
lining = material('Deep green lining', (.012, .032, .024), .74, sheen=.20)
velvet = material('Burgundy ribbon', (.24, .028, .05), .41, sheen=.52)
brass = material('Brushed brass', (.61, .33, .09), .32, metallic=.78)
paper = material('Cream stationery', (.90, .82, .68), .68)
felt_bsdf = felt.node_tree.nodes.get('Principled BSDF')
felt_bsdf.inputs['Sheen Weight'].default_value = .55
felt_bsdf.inputs['Sheen Roughness'].default_value = .55
felt_bsdf.inputs['Sheen Tint'].default_value = (.10, .42, .22, 1)
add_fibers(felt, 140, .35, .018)
add_fibers(felt, 900, .5, .004)
add_fibers(velvet, 180, .22, .010)
add_fibers(paper, 132, .14, .007)

block('Walnut tabletop', (0, 0, -.13), (28, 19, .25), wood_material(), bevel=.035)
block('Green studio backdrop', (0, 4.4, 2.4), (40, .20, 14),
      material('Green backdrop', (.020, .066, .046), .9), bevel=0)


def bokeh_light(name, location, radius, color, power):
    """A soft glowing orb: out-of-focus fairy lights behind the hat."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=location, segments=24, ring_count=12)
    orb = bpy.context.object
    orb.name = name
    for polygon in orb.data.polygons:
        polygon.use_smooth = True
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    for node in list(nodes):
        nodes.remove(node)
    facing = nodes.new('ShaderNodeLayerWeight')
    facing.inputs['Blend'].default_value = .5
    falloff = nodes.new('ShaderNodeMath')
    falloff.operation = 'POWER'
    falloff.inputs[1].default_value = 3.2
    invert = nodes.new('ShaderNodeMath')
    invert.operation = 'SUBTRACT'
    invert.inputs[0].default_value = 1
    emission = nodes.new('ShaderNodeEmission')
    emission.inputs['Color'].default_value = (*color, 1)
    strength = nodes.new('ShaderNodeMath')
    strength.operation = 'MULTIPLY'
    strength.inputs[1].default_value = power
    out = nodes.new('ShaderNodeOutputMaterial')
    links.new(facing.outputs['Facing'], falloff.inputs[0])
    links.new(falloff.outputs['Value'], invert.inputs[1])
    links.new(invert.outputs['Value'], strength.inputs[0])
    links.new(strength.outputs['Value'], emission.inputs['Strength'])
    links.new(emission.outputs['Emission'], out.inputs['Surface'])
    orb.data.materials.append(mat)
    orb.visible_shadow = False
    return orb


for i in range(46):
    warm = RNG.choice([(1, .62, .26), (1, .78, .45), (1, .34, .16), (.95, .9, .7), (.55, .9, .6)])
    bokeh_light(f'Fairy light {i + 1:02}', (RNG.uniform(-13, 13), 3.7 + RNG.uniform(-.4, .3), RNG.uniform(3.0, 8.5)),
                RNG.uniform(.14, .38), warm, RNG.uniform(5, 13))

hat = group('Felt top hat')
lathe('Rounded turned brim', [
    (.83, .105), (1.03, .090), (1.28, .068), (1.53, .082), (1.67, .127),
    (1.72, .173), (1.70, .207), (1.64, .212), (1.51, .163), (1.28, .126),
    (1.04, .146), (.84, .166),
], felt, hat)
lathe('Open felt crown', [
    (.98, .126), (.98, .27), (.99, .9), (1.02, 1.6), (1.04, 1.78),
    (1.03, 1.83), (1.00, 1.85), (.96, 1.84), (.94, 1.81),
    (.95, 1.76), (.94, 1.55), (.90, .85), (.88, .165),
], felt, hat)
lathe('Felt lining visible through the top', [
    (.887, .17), (.90, .85), (.94, 1.55), (.95, 1.76), (.94, 1.77),
    (.93, 1.55), (.89, .85), (.872, .17),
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
    apex = RNG.uniform(1.50, 2.17) + LIFT
    pose(slip, start, (x, y, .64 + LIFT), (.30, .64, i))
    pose(slip, start + .23, (x, y, 1.37 + LIFT), (.55, .46, i + .25))
    pose(slip, start + .49, (x + drift, y - .13, apex), (1.6, .9, i + .75))
    pose(slip, start + .79, (x + drift * .68, y, 1.33 + LIFT), (2.75, 1.3, i + 1.6))
    pose(slip, start + 1.04, (x + drift * .38, y, .46 + LIFT), (3.2, 1.5, i + 1.7))

camera = make_camera(scene, 'Hat reveal camera', (0, -9.3, 3.7), (0, 0, 1.95), 38, fstop=2.0)

chosen = group('Selected folded note')
hinge_top = group('Upper paper wing hinge', chosen)
hinge_bottom = group('Lower paper wing hinge', chosen)
block('Center of name paper', (0, 0, 0), (2.72, .59, .016), paper, chosen, .007)
block('Upper paper panel', (0, .145, 0), (2.72, .294, .015), paper, hinge_top, .007)
block('Lower paper panel', (0, -.145, 0), (2.72, .294, .015), paper, hinge_bottom, .007)
camera_pitch = camera.rotation_euler.x
settled_location = (0, -.22, 2.78)
for time, location, tilt, twist, roll in [
    (0, (0, 0, 1.0), -.38, -.35, -.32),
    (2.28, (0, 0, 1.0), -.38, -.35, -.32),
    (3.08, (-.18, .01, 1.75), -.58, -.72, -.31),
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

softbox('Warm window key', (-4.7, -3, 6.6), (0, 0, 1), (1, .77, .54), 560, 4.5)
softbox('Soft camera fill', (3.9, -4.9, 4), (0, 0, 1), (.76, .91, .90), 200, 4)
softbox('Amber rim', (1.8, 2.7, 3.6), (0, 0, 1.0), (1, .64, .32), 760, 3.2, spread=70)
softbox('Background wash', (-4, 1.2, 4.5), (0, 4.3, 2.5), (.49, .77, .65), 260, 7, spread=140)
scene.world = bpy.data.worlds.new('Soft room ambience')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .28

configure_render(scene, FPS, 9)

scene.frame_set(169)
print('NAME_AREA', frame_box(scene, camera, chosen, 1.36, .588, inset=(.86, .78)), flush=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    check_arg = args.index('--check') + 1
    time = float(args[check_arg]) if len(args) > check_arg else 7.0
    scene.frame_set(round(time * FPS) + 1)
    scene.cycles.samples = 48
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
