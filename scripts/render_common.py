"""Shared render setup for the four reveal scenes (Blender 5.3)."""

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

WIDTH, HEIGHT = 1152, 720


def enable_gpu(scene):
    """Render on the NVIDIA GPU when one exists, otherwise on the CPU."""
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
        except TypeError:
            continue
        gpus = [device for device in prefs.devices if device.type == kind]
        if gpus:
            for device in prefs.devices:
                device.use = device.type == kind
            scene.cycles.device = 'GPU'
            return True
    scene.cycles.device = 'CPU'
    return False


def configure_render(scene, fps, seconds, samples=96, contrast='Medium High Contrast'):
    scene.render.engine = 'CYCLES'
    cycles = scene.cycles
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = .02
    cycles.use_denoising = True
    cycles.denoiser = 'OPENIMAGEDENOISE'
    cycles.max_bounces = 10
    cycles.glossy_bounces = 6
    cycles.transmission_bounces = 8
    cycles.sample_clamp_indirect = 6
    enable_gpu(scene)
    scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.frame_start, scene.frame_end = 1, seconds * fps
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = .45
    scene.view_settings.view_transform = 'AgX'
    for look in (f'AgX - {contrast}', contrast):
        try:
            scene.view_settings.look = look
            break
        except TypeError:
            continue


def make_camera(scene, name, location, target, focal, fstop=None):
    """A perspective camera aimed at `target`; `fstop` turns on depth of field focused on the target."""
    data = bpy.data.cameras.new(name)
    data.lens, data.sensor_width = focal, 36
    data.clip_start, data.clip_end = .1, 200
    camera = bpy.data.objects.new(name, data)
    scene.collection.objects.link(camera)
    camera.location = location
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    if fstop:
        data.dof.use_dof = True
        data.dof.aperture_fstop = fstop
        data.dof.focus_distance = (Vector(target) - Vector(location)).length
    scene.camera = camera
    return camera


def frame_box(scene, camera, obj, half_width, half_height, inset=(1, 1), local_z=.009):
    """Where a flat card centred on `obj` lands in the frame, as percentages: [centre x, centre y, width, height]."""
    corners = [obj.matrix_world @ Vector((sx * half_width, sy * half_height, local_z)) for sx in (-1, 1) for sy in (-1, 1)]
    points = [world_to_camera_view(scene, camera, corner) for corner in corners]
    xs, ys = [p.x for p in points], [1 - p.y for p in points]
    width, height = max(xs) - min(xs), max(ys) - min(ys)
    centre_x, centre_y = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    return [round(centre_x * 100, 3), round(centre_y * 100, 3), round(width * 100 * inset[0], 2), round(height * 100 * inset[1], 2)]


def bokeh_light(name, location, radius, color, power):
    """A soft glowing orb: out-of-focus lights behind the subject, invisible to shadows."""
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
