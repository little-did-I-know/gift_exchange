"""Rebuild the holiday fireplace stage and its nine-second browser render."""
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_common import configure_render, make_camera  # noqa: E402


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


def jitter_brick(obj):
    """Hand-laid bricks are never perfectly square: nudge each one."""
    obj.rotation_euler = (RNG.uniform(-.012, .012), RNG.uniform(-.012, .012), RNG.uniform(-.018, .018))
    obj.location.x += RNG.uniform(-.006, .006)
    obj.location.z += RNG.uniform(-.005, .005)
    return obj


def sphere(name, location, size, mat, detail=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    return obj


def cylinder(name, location, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = len(polygon.vertices) == 4
    return obj


def fir_sprig(name, origin, yaw, mat, needles=90):
    """A fan of thin needles around a twig, built as one mesh."""
    vertices, faces = [], []
    ox, oy, oz = origin
    for _ in range(needles):
        along = RNG.uniform(-.30, .30)
        spread = RNG.uniform(-1, 1)
        length = RNG.uniform(.09, .17)
        angle = yaw + spread * 1.05
        base = Vector((ox + along * math.cos(yaw), oy + along * math.sin(yaw), oz + RNG.uniform(-.015, .02)))
        tip = base + Vector((math.cos(angle + math.pi / 2) * length * .9, math.sin(angle + math.pi / 2) * length * .5,
                             RNG.uniform(-.03, .08) - abs(spread) * .03))
        side_step = Vector((math.cos(yaw), math.sin(yaw), 0)) * .009
        index = len(vertices)
        vertices.extend([tuple(base - side_step), tuple(base + side_step), tuple(tip)])
        faces.append((index, index + 1, index + 2))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def frame(seconds):
    return round(seconds * FPS) + 1


def occlude(mat, distance=.18):
    """Darken crevices with ambient occlusion so bricks read as solid, grimy masonry."""
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    base = shader.inputs['Base Color'].default_value
    ao = nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = distance
    ao.inputs['Color'].default_value = base
    links.new(ao.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = .88


stone = [material(f'Kiln brick {i + 1}', (r, g, b), noise=.55) for i, (r, g, b) in enumerate([
    (.115, .050, .036), (.150, .060, .042), (.195, .085, .058),
    (.100, .046, .038), (.225, .098, .068), (.165, .070, .048),
])]
for brick_material in stone:
    occlude(brick_material)
plaster = material('Pine green plaster', (.024, .052, .036), noise=.06)
trim = material('Carved pine green timber', (.028, .075, .047), noise=.12)
floor = material('Smoked oak', (.092, .044, .027), noise=.14)
soot = material('Soot dark mortar', (.036, .023, .018), noise=.17)
mantel = material('Weathered sandstone', (.29, .19, .12), noise=.15)
bark = material('Split charcoal bark', (.045, .020, .011), noise=.7)
occlude(bark, .12)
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
    # Running bond: every other course starts with a half brick, so joints never stack.
    spans = [(1.255, 1.745), (1.745, 2.255)] if row % 2 == 0 else [(1.255, 1.50), (1.50, 1.99), (1.99, 2.255)]
    for sign in (-1, 1):
        for left, right in spans:
            width = right - left - .02 + RNG.uniform(-.012, .012)
            x = sign * (left + right) / 2
            jitter_brick(cube('Surround brick', (x, -.41, z), (width, .96, .285 + RNG.uniform(-.008, .008)), RNG.choice(stone), .014))
    offset = 0 if row % 2 == 0 else .2135
    for col in range(-3, 4):
        x = col * .427 + offset
        if abs(x) > 1.3:
            continue
        jitter_brick(cube('Fireback brick', (x, .37, z), (.41, .10, .285), RNG.choice(stone), .02))
for i in range(7):
    x = (i - 3) * .413
    jitter_brick(cube('Lintel brick', (x, -.41, 2.49), (.395 + RNG.uniform(-.02, .02), .96, .305), RNG.choice(stone), .014))
cube('Mantel lower molding', (0, -.47, 2.70), (4.75, 1.15, .18), mantel, .047)
cube('Mantel cap', (0, -.52, 2.83), (5.10, 1.24, .14), mantel, .041)

for x, y, angle in [(-.39, -.65, 1.18), (.34, -.30, 1.78), (0, -.53, 2.00), (.51, -.56, 1.28)]:
    log = cylinder('Split firewood', (x, y, .49), .19, 1.48, bark)
    log.data.materials.append(endgrain)
    bark_cloud = bpy.data.textures.new('Bark relief', 'CLOUDS')
    bark_cloud.noise_scale = .18
    rough = log.modifiers.new('Rough bark', 'DISPLACE')
    rough.texture, rough.strength, rough.mid_level = bark_cloud, .07, .5
    for polygon in log.data.polygons:
        if len(polygon.vertices) > 4:
            polygon.material_index = 1
    log.rotation_euler = (1.35, .11, angle)

for side in (-1, 1):
    for i in range(6):
        x = side * (1.06 + i * .175)
        y = -.77 - RNG.random() * .20
        fir_sprig('Fir bough', (x, y, 2.97), side * (.20 + RNG.random() * .50), pine)
        sphere('Holly berry', (x - .02, y - .045, 3.03), (.039, .039, .043), berry)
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


def fire_volume():
    """Real fire: an emissive noise volume that scrolls upward while it sways."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -.5, 1.4))
    box = bpy.context.object
    box.name = 'Fire volume'
    box.scale = (1.7, 1.2, 1.9)
    box.visible_shadow = False
    mat = bpy.data.materials.new('Fire')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    for existing in list(nodes):
        nodes.remove(existing)

    def node(kind, **values):
        item = nodes.new(kind)
        for key, value in values.items():
            setattr(item, key, value)
        return item

    coords = node('ShaderNodeTexCoord')
    split = node('ShaderNodeSeparateXYZ')
    links.new(coords.outputs['Generated'], split.inputs[0])
    flat = node('ShaderNodeCombineXYZ')
    links.new(split.outputs['X'], flat.inputs['X'])
    links.new(split.outputs['Y'], flat.inputs['Y'])
    radius = node('ShaderNodeVectorMath', operation='DISTANCE')
    radius.inputs[1].default_value = (.5, .5, 0)
    links.new(flat.outputs[0], radius.inputs[0])
    round_mask = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
    round_mask.inputs['From Min'].default_value, round_mask.inputs['From Max'].default_value = .02, .5
    round_mask.inputs['To Min'].default_value, round_mask.inputs['To Max'].default_value = 1, 0
    links.new(radius.outputs['Value'], round_mask.inputs['Value'])
    height_mask = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
    height_mask.inputs['From Min'].default_value, height_mask.inputs['From Max'].default_value = .12, 1.05
    height_mask.inputs['To Min'].default_value, height_mask.inputs['To Max'].default_value = 1, 0
    links.new(split.outputs['Z'], height_mask.inputs['Value'])

    mapping = node('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1, 1, .38)
    links.new(coords.outputs['Generated'], mapping.inputs['Vector'])
    turbulence = node('ShaderNodeTexNoise', noise_dimensions='3D')
    turbulence.inputs['Scale'].default_value = 5.2
    turbulence.inputs['Detail'].default_value = 5
    turbulence.inputs['Roughness'].default_value = .62
    turbulence.inputs['Distortion'].default_value = .55
    links.new(mapping.outputs[0], turbulence.inputs['Vector'])
    contrast = node('ShaderNodeMapRange')
    contrast.inputs['From Min'].default_value, contrast.inputs['From Max'].default_value = .30, .60
    links.new(turbulence.outputs['Fac'], contrast.inputs['Value'])

    shape = node('ShaderNodeMath', operation='MULTIPLY')
    links.new(round_mask.outputs['Result'], shape.inputs[0])
    links.new(height_mask.outputs['Result'], shape.inputs[1])
    body = node('ShaderNodeMath', operation='MULTIPLY')
    links.new(shape.outputs[0], body.inputs[0])
    links.new(contrast.outputs['Result'], body.inputs[1])
    sharpen = node('ShaderNodeValToRGB')
    sharpen.color_ramp.elements[0].position, sharpen.color_ramp.elements[1].position = .14, .52
    links.new(body.outputs[0], sharpen.inputs['Fac'])
    density = node('ShaderNodeMath', operation='MULTIPLY')
    density.inputs[1].default_value = 4
    links.new(sharpen.outputs['Color'], density.inputs[0])

    tint = node('ShaderNodeValToRGB')
    tint.color_ramp.elements.remove(tint.color_ramp.elements[1])
    for i, (position, color) in enumerate([(.0, (1, .04, .004)), (.35, (1, .22, .018)), (.7, (1, .62, .16)), (1, (1, .9, .55))]):
        item = tint.color_ramp.elements[0] if i == 0 else tint.color_ramp.elements.new(position)
        item.position, item.color = position, (*color, 1)
    links.new(sharpen.outputs['Color'], tint.inputs['Fac'])

    volume = node('ShaderNodeVolumePrincipled')
    volume.inputs['Color'].default_value = (0, 0, 0, 1)
    glow = node('ShaderNodeMath', operation='MULTIPLY')
    glow.inputs[1].default_value = 7
    links.new(sharpen.outputs['Color'], glow.inputs[0])
    links.new(glow.outputs[0], volume.inputs['Emission Strength'])
    links.new(density.outputs[0], volume.inputs['Density'])
    links.new(tint.outputs['Color'], volume.inputs['Emission Color'])
    out = node('ShaderNodeOutputMaterial')
    links.new(volume.outputs[0], out.inputs['Volume'])
    box.data.materials.append(mat)
    for step in range(0, 217, 4):
        t = step / FPS
        mapping.inputs['Location'].default_value = (.28 * math.sin(t * 2.1), .2 * math.sin(t * 1.7 + 1), -t * 1.9)
        mapping.inputs['Location'].keyframe_insert('default_value', frame=step + 1)
    return box


fire_volume()
for side in (-1, 1):
    flame('Candle flame', (side * 1.95, -.52, 3.30), side * .7, .038, .18, flame_mat)

coal = emissive('Glowing coal', (1, .092, .006), 1.9)
for i in range(17):
    sphere('Coal', (RNG.uniform(-1.04, 1.04), RNG.uniform(-.84, -.28), RNG.uniform(.3, .39)),
           (.09, .095, .043), coal, 3)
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
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .10

camera = make_camera(scene, 'Fireplace camera', (0, -9.8, 3.0), (0, 0, 2.55), 40, fstop=2.8)
configure_render(scene, FPS, 9)
scene.cycles.transparent_max_bounces = 40
scene.cycles.volume_bounces = 1
scene.cycles.volume_max_steps = 512

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if '--check' in args:
    scene.cycles.samples = 48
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
