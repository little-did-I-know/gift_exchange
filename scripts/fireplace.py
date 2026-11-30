"""Rebuild the holiday fireplace stage and its nine-second browser render."""
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
FPS = 24
RNG = random.Random(8904)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, roughness=.63, noise=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    if noise:
        texture = nodes.new('ShaderNodeTexNoise')
        texture.inputs['Scale'].default_value = 22
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = noise
        bump.inputs['Distance'].default_value = .13
        links.new(texture.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return mat


def light(name, kind, position, color, energy, size):
    data = bpy.data.lights.new(name, kind)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    data.color, data.energy = color, energy
    if kind == 'AREA':
        obj.rotation_euler = (Vector((0, 0, 1.8)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
        data.size = size
    else:
        data.shadow_soft_size = size
    return data


def cube(name, location, size, mat, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new('Soft edges', 'BEVEL')
        modifier.width, modifier.segments = bevel, 2
        obj.modifiers.new('Smooth edge normals', 'WEIGHTED_NORMAL')
    return obj


def sphere(name, location, size, mat, detail=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    return obj


def cylinder(name, location, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def frame(seconds):
    return round(seconds * FPS) + 1


stone = [material(f'Kiln brick {i + 1}', (r, g, b), noise=.28) for i, (r, g, b) in enumerate([
    (.19, .067, .043), (.22, .081, .052), (.27, .113, .074),
    (.17, .063, .048), (.31, .13, .088), (.24, .093, .060),
])]
plaster = material('Pine green plaster', (.024, .052, .036), noise=.06)
trim = material('Carved pine green timber', (.028, .075, .047), noise=.12)
floor = material('Smoked oak', (.092, .044, .027), noise=.14)
soot = material('Soot dark mortar', (.036, .023, .018), noise=.17)
mantel = material('Weathered sandstone', (.29, .19, .12), noise=.15)
bark = material('Split charcoal bark', (.087, .036, .019), noise=.45)
endgrain = material('Pale end grain', (.38, .16, .060), noise=.34)
pine = material('Winter fir needles', (.018, .082, .031), noise=.28)
berry = material('Holly berries', (.35, .017, .026), roughness=.33)
brass = material('Aged brass', (.40, .22, .052), roughness=.38)
wax = material('Honey candle wax', (.51, .35, .17), roughness=.51)
cube('Floor', (0, 0, -.17), (28, 26, .3), floor)
cube('Plaster wall', (0, 1.24, 3.8), (20, .25, 8), plaster)
for x in (-3.9, -3.62, 3.62, 3.9):
    cube('Timber panel stiles', (x, 1.05, 3.5), (.075, .12, 7), trim)
cube('Wall baseboard', (0, 1.04, .23), (20, .16, .46), trim)

cube('Hearth slab', (0, -.30, .13), (5.05, 2.45, .27), mantel, .075)
cube('Firebox masonry', (0, .70, 1.49), (4.58, .7, 2.64), soot)
for row in range(8):
    z = .37 + row * .305
    for sign in (-1, 1):
        for col in range(2):
            x = sign * (1.5 + col * .51)
            cube('Surround brick', (x, -.41, z), (.49, .96, .285), RNG.choice(stone), .027)
    for col in range(6):
        x = (col - 2.5) * .427
        cube('Fireback brick', (x, .37, z), (.41, .10, .285), RNG.choice(stone), .018)
for i in range(7):
    x = (i - 3) * .413
    cube('Lintel brick', (x, -.41, 2.49), (.395, .96, .305), RNG.choice(stone), .026)
cube('Mantel lower molding', (0, -.47, 2.70), (4.75, 1.15, .18), mantel, .047)
cube('Mantel cap', (0, -.52, 2.83), (5.10, 1.24, .14), mantel, .041)

for x, y, angle in [(-.39, -.65, 1.18), (.34, -.30, 1.78), (0, -.53, 2.00), (.51, -.56, 1.28)]:
    log = cylinder('Split firewood', (x, y, .49), .19, 1.48, bark)
    log.data.materials.append(endgrain)
    for polygon in log.data.polygons:
        if len(polygon.vertices) > 4:
            polygon.material_index = 1
    log.rotation_euler = (1.35, .11, angle)

for side in (-1, 1):
    for i in range(6):
        x = side * (1.06 + i * .175)
        y = -.77 - RNG.random() * .20
        foliage = sphere('Fir bough', (x, y, 2.94), (.28, .094, .069), pine)
        foliage.rotation_euler.z = side * (.20 + RNG.random() * .50)
        sphere('Holly berry', (x - .02, y - .045, 3.01), (.039, .039, .043), berry)
    x = side * 1.95
    cylinder('Brass candle base', (x, -.52, 2.94), .16, .07, brass)
    cylinder('Pillar candle', (x, -.52, 3.14), .11, .34, wax)


def emissive(name, color, strength):
    mat = material(name, color)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    output = nodes.get('Material Output')
    glow = nodes.new('ShaderNodeEmission')
    glow.inputs['Color'].default_value = (*color, 1)
    glow.inputs['Strength'].default_value = strength
    links.new(glow.outputs[0], output.inputs['Surface'])
    return mat


def flame_material():
    mat = material('Flame temperature by height', (1, .13, .018))
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    tex = nodes.new('ShaderNodeTexCoord')
    split = nodes.new('ShaderNodeSeparateXYZ')
    links.new(tex.outputs['Generated'], split.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i, (z, color) in enumerate([
        (0, (1, .045, .002)), (.20, (1, .40, .017)), (.38, (1, .80, .30)),
        (.64, (1, .33, .022)), (.94, (.55, .030, .003)),
    ]):
        item = ramp.color_ramp.elements[0] if i == 0 else ramp.color_ramp.elements.new(z)
        item.color = (*color, 1)
    glow = nodes.new('ShaderNodeEmission')
    glow.inputs['Strength'].default_value = 2.7
    links.new(split.outputs['Z'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], glow.inputs['Color'])
    links.new(glow.outputs[0], nodes.get('Material Output').inputs['Surface'])
    return mat


def flame(name, location, phase, width, height, mat):
    vertices = []
    rings = [(0, .62), (.13, 1), (.31, .82), (.55, .63), (.77, .32), (1, .015)]
    sides = 10
    for z, radius in rings:
        bend = (math.sin(z * 8 + phase) - math.sin(phase)) * z * .43
        for i in range(sides):
            angle = i * math.tau / sides
            wave = 1 + .17 * math.sin(i * 1.94 + phase + z * 5)
            vertices.append((bend + radius * math.cos(angle) * wave,
                             .66 * radius * math.sin(angle) * wave, z))
    faces = [(row * sides + i, row * sides + (i + 1) % sides,
              (row + 1) * sides + (i + 1) % sides, (row + 1) * sides + i)
             for row in range(len(rings) - 1) for i in range(sides)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.modifiers.new('Rounded flame surface', 'SUBSURF').levels = 1
    obj.location = location
    for step in range(0, 217, 4):
        t = step / FPS
        wave = math.sin(t * 13.5 + phase)
        obj.scale = (width * (1 + .12 * wave), width, height * (1 + .28 * wave + .10 * math.sin(t * 23 + phase)))
        obj.rotation_euler = (.13 * math.sin(t * 12 + phase), .22 * math.sin(t * 17 + phase), .10 * wave)
        obj.keyframe_insert(data_path='scale', frame=step + 1)
        obj.keyframe_insert(data_path='rotation_euler', frame=step + 1)


flame_mat = flame_material()
for i in range(13):
    x = (i % 7 - 3) * .22 + RNG.uniform(-.09, .09)
    y = -.36 - (i // 7) * .28
    flame('Curling flame', (x, y, .53), RNG.uniform(0, math.tau),
          RNG.uniform(.13, .27), RNG.uniform(.47, 1.53), flame_mat)
for side in (-1, 1):
    flame('Candle flame', (side * 1.95, -.52, 3.30), side * .7, .038, .18, flame_mat)

coal = emissive('Glowing coal', (1, .092, .006), 1.9)
for i in range(17):
    sphere('Coal', (RNG.uniform(-1.04, 1.04), RNG.uniform(-.84, -.28), RNG.uniform(.3, .39)),
           (.09, .095, .043), coal, 1)
spark = emissive('Orange spark', (1, .34, .046), 5)
for i in range(24):
    ember = sphere('Drifting ember', (0, 0, 0), (.019, .019, .029), spark, 1)
    for cycle in range(3):
        start = i / 24 * 3.05 + cycle * 3.05
        x, drift = RNG.uniform(-.72, .72), RNG.uniform(-.45, .45)
        for progress in range(6):
            age = progress / 5
            ember.location = (x + drift * age, -.49, .62 + age * 2.20)
            size = .018 * (math.sin(math.pi * age) ** .5)
            ember.scale = (size, size, 1.5 * size)
            embryo_frame = frame(start + age * 1.30)
            ember.keyframe_insert(data_path='location', frame=embryo_frame)
            ember.keyframe_insert(data_path='scale', frame=embryo_frame)


def mist_material(name):
    mat = material(name, (.80, .38, .16))
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    tex = nodes.new('ShaderNodeTexCoord')
    distance = nodes.new('ShaderNodeVectorMath')
    distance.operation = 'DISTANCE'
    distance.inputs[1].default_value = (.5, .5, 0)
    links.new(tex.outputs['UV'], distance.inputs[0])
    spread = nodes.new('ShaderNodeMapRange')
    spread.interpolation_type = 'SMOOTHSTEP'
    spread.inputs['From Max'].default_value = .50
    spread.inputs['To Min'].default_value = 1
    spread.inputs['To Max'].default_value = 0
    links.new(distance.outputs['Value'], spread.inputs['Value'])
    turbulence = nodes.new('ShaderNodeTexNoise')
    turbulence.inputs['Scale'].default_value = 4.1
    turbulence.inputs['Detail'].default_value = 3.3
    links.new(tex.outputs['UV'], turbulence.inputs['Vector'])
    opacity = nodes.new('ShaderNodeMath')
    opacity.operation = 'MULTIPLY'
    links.new(spread.outputs['Result'], opacity.inputs[0])
    links.new(turbulence.outputs['Fac'], opacity.inputs[1])
    fade = nodes.new('ShaderNodeMath')
    fade.operation = 'MULTIPLY'
    links.new(opacity.outputs[0], fade.inputs[0])
    glow = nodes.new('ShaderNodeEmission')
    glow.inputs['Color'].default_value = (.64, .48, .32, 1)
    glow.inputs['Strength'].default_value = .72
    transparent = nodes.new('ShaderNodeBsdfTransparent')
    blend = nodes.new('ShaderNodeMixShader')
    links.new(fade.outputs[0], blend.inputs[0])
    links.new(transparent.outputs[0], blend.inputs[1])
    links.new(glow.outputs[0], blend.inputs[2])
    links.new(blend.outputs[0], nodes.get('Material Output').inputs['Surface'])
    return mat, fade.inputs[1]


for i in range(18):
    start = 2.62 + (i // 2) * .30 + RNG.uniform(-.09, .09)
    phase = RNG.uniform(0, math.tau)
    side = -1 if i % 2 else 1
    mat, fade = mist_material(f'Smoke wisp {i + 1:02}')
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -1.25, 1.42))
    puff = bpy.context.object
    puff.name = f'Curling smoke {i + 1:02}'
    puff.data.materials.append(mat)
    puff.visible_shadow = False
    puff.visible_diffuse = False
    puff.visible_glossy = False
    for step in range(9):
        age = step / 8
        z = 1.36 + age * RNG.uniform(3.40, 3.75)
        x = side * ((1.85 * age + .58 * math.sin(age * 4.6) ** 2) + .19 * math.sin(age * 10 + phase))
        key = frame(start + age * 3.65)
        puff.location = (x, -1.3 - .025 * i, z)
        puff.rotation_euler = (math.pi / 2, .38 * math.sin(age * 7 + phase), 0)
        puff.scale = (.58 + age * 1.30, .82 + age * 1.39, 1)
        puff.keyframe_insert(data_path='location', frame=key)
        puff.keyframe_insert(data_path='rotation_euler', frame=key)
        puff.keyframe_insert(data_path='scale', frame=key)
        fade.default_value = .38 * math.sin(math.pi * age)
        fade.keyframe_insert(data_path='default_value', frame=key)

firelight = light('Fire bounce', 'POINT', (0, -.93, .95), (1, .29, .057), 180, .54)
for step in range(0, 217, 4):
    t = step / FPS
    firelight.energy = 200 + 38 * math.sin(t * 17.3) + 24 * math.sin(t * 28.2 + 1.1)
    firelight.keyframe_insert(data_path='energy', frame=step + 1)
light('Soft warm key', 'AREA', (-3.8, -4.5, 6.5), (1, .77, .54), 710, 5)
light('Quiet green fill', 'AREA', (3.6, -2.2, 4.6), (.70, .86, .78), 255, 4)
scene.world = bpy.data.worlds.new('Night ambience')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .20

bpy.ops.object.camera_add(location=(0, -10.9, 4.07))
camera = bpy.context.object
camera.rotation_euler = (Vector((0, 0, 2.57)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 8.65
scene.camera = camera
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.cycles.transparent_max_bounces = 24
scene.render.resolution_x, scene.render.resolution_y = 640, 400
scene.render.resolution_percentage = 100
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, 9 * FPS

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    scene.frame_set(frame(float(args[1]) if len(args) > 1 else 7.4))
    scene.render.filepath = str(Path(tempfile.gettempdir()) / 'fireplace-check.png')
    bpy.ops.render.render(write_still=True)
else:
    assets = ROOT / 'src' / 'assets'
    assets.mkdir(exist_ok=True)
    scene.frame_set(1)
    scene.render.image_settings.media_type = 'VIDEO'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.filepath = '//../../src/assets/fireplace'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'docs' / 'media' / 'fireplace.blend'))
    bpy.ops.render.render(animation=True)
    (assets / 'fireplace0001-0216.mp4').replace(assets / 'fireplace.mp4')
