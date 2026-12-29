"""Renders a sequence made by ec_build_cinematic with the Movie Render Queue (PNG images).

    import ec_render; ec_render.render("pinatubo")

Output: <Project>/Saved/MovieRenders/<name>/<name>.0000.png ... The fictional-simulation label is
geometry of the cameras, so it is in every image.
WRITTEN BUT NEVER RUN IN AN EDITOR.
"""
import unreal

import ec_build_cinematic

_executor = None  # the editor would otherwise collect it while it renders


def _finished(executor, success):
    unreal.log("Earth Catastrophe: render %s" % ("finished" if success else "FAILED - see the Output Log"))


def render(name, width=1920, height=1080, samples=8):
    global _executor
    folder = "%s/%s" % (ec_build_cinematic.ROOT, name)
    level, sequence = "%s/L_%s" % (folder, name), "%s/LS_%s" % (folder, name)
    for path in (level, sequence):
        if not unreal.EditorAssetLibrary.does_asset_exist(path):
            raise RuntimeError("%s does not exist: run ec_build_cinematic.build() first" % path)

    subsystem = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
    if subsystem.is_rendering():
        raise RuntimeError("a render is already running")
    queue = subsystem.get_queue()
    for old in queue.get_jobs():
        if old.job_name == "EarthCatastrophe_" + name:
            queue.delete_job(old)
    job = queue.allocate_new_job(unreal.MoviePipelineExecutorJob)
    job.job_name = "EarthCatastrophe_" + name
    job.map = unreal.SoftObjectPath("%s.L_%s" % (level, name))
    job.sequence = unreal.SoftObjectPath("%s.LS_%s" % (sequence, name))

    config = job.get_configuration()
    config.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
    config.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
    output = config.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    output.set_editor_property("output_directory", unreal.DirectoryPath("{project_dir}/Saved/MovieRenders/" + name))
    output.set_editor_property("file_name_format", name + ".{frame_number}")
    output.set_editor_property("output_resolution", unreal.IntPoint(width, height))
    quality = config.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
    quality.set_editor_property("temporal_sample_count", samples)
    quality.set_editor_property("engine_warm_up_count", 64)  # sky light, clouds and exposure settle

    _executor = unreal.MoviePipelinePIEExecutor()
    _executor.on_executor_finished_delegate.add_callable_unique(_finished)
    subsystem.render_queue_with_executor_instance(_executor)
