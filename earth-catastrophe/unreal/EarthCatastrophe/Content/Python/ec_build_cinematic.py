"""Builds a cinematic level and its Level Sequence from an exported scene file.

In the editor (Output Log, "Python"):
    import ec_build_cinematic; ec_build_cinematic.build("Scenes/pinatubo.json")

Creates /Game/EarthCatastrophe/Cinematics/<name>/{L_<name>, LS_<name>}. The level holds one
ECSceneDirector and one labelled camera per shot; the sequence animates the director's playback
clock and cuts between the cameras. Everything else is rebuilt from the scene file.
WRITTEN BUT NEVER RUN IN AN EDITOR.
"""
import os
import re

import unreal

import ec_materials
import ec_scene

ROOT = "/Game/EarthCatastrophe/Cinematics"
FPS = 30


def _actors():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def _levels():
    return unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)


def _channels(section):
    return section.get_all_channels() if hasattr(section, "get_all_channels") else section.get_channels()


def _key(channel, second, value):
    channel.add_key(unreal.FrameNumber(int(round(second * FPS))), value,
                    interpolation=unreal.MovieSceneKeyInterpolation.LINEAR)


def _binding_id(sequence, binding):
    if hasattr(sequence, "get_binding_id"):
        return sequence.get_binding_id(binding)
    return sequence.make_binding_id(binding, unreal.MovieSceneObjectBindingSpace.LOCAL)


def _new_level(path):
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        # Only reuses levels made by this script: they live in its own folder.
        if not _levels().load_level(path):
            raise RuntimeError("cannot open " + path)
        ours = (unreal.ECSceneDirector, unreal.ECCameraRig)
        for actor in _actors().get_all_level_actors():
            if isinstance(actor, ours):
                _actors().destroy_actor(actor)
    elif not _levels().new_level(path):
        raise RuntimeError("cannot create " + path)


def _new_sequence(folder, name, seconds):
    path = "%s/%s" % (folder, name)
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    sequence = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, folder, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    if not sequence:
        raise RuntimeError("cannot create " + path)
    sequence.set_display_rate(unreal.FrameRate(FPS, 1))
    sequence.set_playback_start(0)
    sequence.set_playback_end(int(round(seconds * FPS)))
    return sequence


def _camera(shot, terrain):
    camera = _actors().spawn_actor_from_class(unreal.ECCameraRig, unreal.Vector(0, 0, 0))
    camera.set_actor_label("EC_%s" % shot["id"])
    camera.set_editor_property("mode", shot["kind"])
    camera.get_cine_camera_component().set_editor_property("current_focal_length", shot["focal_mm"])
    camera.fit_label()
    # The ground on screen has more relief than the scene file: keep cameras above it.
    keys = []
    for second, pos, look in shot["keys"]:
        ground = max(0.0, terrain.height_m(pos[0], pos[1])) if terrain else 0.0
        up = ground + 1.7 if terrain and shot["ground"] else max(pos[2], ground + 1.7)
        keys.append((second, (pos[0], pos[1], up), look))
    return camera, keys


def _animate_camera(sequence, camera, shot, keys, end_frame):
    binding = sequence.add_possessable(camera)
    track = binding.add_track(unreal.MovieScene3DTransformTrack)
    section = track.add_section()
    section.set_range(0, end_frame)
    channels = _channels(section)  # location XYZ, rotation roll pitch yaw, scale XYZ
    angles = [ec_scene.rotation(pos, look) for _, pos, look in keys]
    yaws = ec_scene.unwrap([yaw for _, yaw in angles])
    for (second, pos, _), (pitch, _), yaw in zip(keys, angles, yaws):
        for channel, value in zip(channels, (*ec_scene.world(pos), 0.0, pitch, yaw, 1.0, 1.0, 1.0)):
            _key(channel, second, value)
    return binding


def build(scene_file, name=None, seconds=60.0):
    """Returns (level path, sequence path). scene_file is relative to the project directory or absolute."""
    project = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
    scene = ec_scene.load(os.path.join(project, scene_file))
    plan = ec_scene.time_plan(scene, seconds)
    shots = ec_scene.shot_list(scene, plan)
    total = plan[-1][0]
    name = re.sub(r"[^A-Za-z0-9_]", "_", name or os.path.splitext(os.path.basename(scene_file))[0])
    folder = "%s/%s" % (ROOT, name)
    level_path, sequence_name = "%s/L_%s" % (folder, name), "LS_%s" % name

    ec_materials.build_all()
    _new_level(level_path)

    director = _actors().spawn_actor_from_class(unreal.ECSceneDirector, unreal.Vector(0, 0, 0))
    director.set_actor_label("EC_SceneDirector")
    keys = []
    for second, tick in plan:
        key = unreal.ECTimeKey()
        key.set_editor_property("second", second)
        key.set_editor_property("tick", tick)
        keys.append(key)
    director.set_editor_property("time_plan", keys)
    director.set_editor_property("scene_file", scene_file)
    if not director.load_scene():
        raise RuntimeError("the scene director could not load %s - see the Output Log" % scene_file)
    terrain = next((a for a in _actors().get_all_level_actors() if isinstance(a, unreal.ECTerrain)), None)

    sequence = _new_sequence(folder, sequence_name, total)
    end_frame = int(round(total * FPS))
    clock = sequence.add_possessable(director).add_track(unreal.MovieSceneFloatTrack)
    clock.set_property_name_and_path("PlaybackSeconds", "PlaybackSeconds")
    section = clock.add_section()
    section.set_range(0, end_frame)
    channel = _channels(section)[0]
    _key(channel, 0.0, 0.0)
    _key(channel, total, total)

    cuts = sequence.add_track(unreal.MovieSceneCameraCutTrack)
    for shot in shots:
        camera, keys = _camera(shot, terrain)
        binding = _animate_camera(sequence, camera, shot, keys, end_frame)
        cut = cuts.add_section()
        cut.set_range(int(round(shot["start"] * FPS)), int(round(shot["end"] * FPS)))
        cut.set_camera_binding_id(_binding_id(sequence, binding))

    unreal.EditorAssetLibrary.save_loaded_asset(sequence)
    _levels().save_current_level()
    unreal.LevelSequenceEditorBlueprintLibrary.open_level_sequence(sequence)
    unreal.log("Earth Catastrophe: %s, %d shots, %.0f s" % (level_path, len(shots), total))
    return level_path, "%s/%s" % (folder, sequence_name)


def _single_actor_level(path, actor_class, **properties):
    _new_level(path)
    for actor in _actors().get_all_level_actors():
        if isinstance(actor, actor_class):
            _actors().destroy_actor(actor)
    actor = _actors().spawn_actor_from_class(actor_class, unreal.Vector(0, 0, 0))
    for key, value in properties.items():
        actor.set_editor_property(key, value)
    _levels().save_current_level()
    return path


def build_live_level():
    """Level that follows the running simulation (tools/bridge-server.js)."""
    ec_materials.build_all()
    return _single_actor_level("/Game/EarthCatastrophe/L_Live", unreal.ECSceneDirector,
                               source=unreal.ECSceneSource.LIVE_BRIDGE)


def build_globe_level():
    """Level with the whole planet; needs the running simulation as well."""
    ec_materials.build_all()
    path = _single_actor_level("/Game/EarthCatastrophe/L_Globe", unreal.ECGlobe)
    start = _actors().spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(3500, 0, 300))
    start.set_actor_rotation(unreal.Rotator(roll=0.0, pitch=-5.0, yaw=180.0), False)
    _levels().save_current_level()
    return path
