"""Creates the materials of the ECBridge plugin from engine nodes only: /Game/EarthCatastrophe/Materials.

WRITTEN BUT NEVER RUN IN AN EDITOR. Until the materials exist the plugin shows everything in the
engine's grey BasicShapeMaterial.
"""
import unreal

FOLDER = "/Game/EarthCatastrophe/Materials"
LIB = unreal.MaterialEditingLibrary
PROP = unreal.MaterialProperty


class Graph:
    """Small helper around one new material."""

    def __init__(self, name, instanced=True):
        path = "%s/%s" % (FOLDER, name)
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            self.material = unreal.EditorAssetLibrary.load_asset(path)
            LIB.delete_all_material_expressions(self.material)
        else:
            tools = unreal.AssetToolsHelpers.get_asset_tools()
            self.material = tools.create_asset(name, FOLDER, unreal.Material, unreal.MaterialFactoryNew())
        if instanced:
            self.set(used_with_instanced_static_meshes=True)
        self.row = 0

    def set(self, **values):
        for key, value in values.items():
            self.material.set_editor_property(key, value)

    def node(self, cls, **values):
        self.row += 1
        node = LIB.create_material_expression(self.material, cls, -900 + 220 * (self.row % 4), 90 * self.row)
        for key, value in values.items():
            node.set_editor_property(key, value)
        return node

    def scalar(self, name, value):
        return self.node(unreal.MaterialExpressionScalarParameter, parameter_name=name, default_value=value)

    def color(self, name, r, g, b):
        return self.node(unreal.MaterialExpressionVectorParameter, parameter_name=name,
                         default_value=unreal.LinearColor(r, g, b, 1.0))

    def constant(self, value):
        return self.node(unreal.MaterialExpressionConstant, r=value)

    def op(self, cls, a, b, alpha=None):
        node = self.node(cls)
        LIB.connect_material_expressions(a, "", node, "A")
        LIB.connect_material_expressions(b, "", node, "B")
        if alpha is not None:
            LIB.connect_material_expressions(alpha, "", node, "Alpha")
        return node

    def lerp(self, a, b, alpha):
        return self.op(unreal.MaterialExpressionLinearInterpolate, a, b, alpha)

    def multiply(self, a, b):
        return self.op(unreal.MaterialExpressionMultiply, a, b)

    def world_noise(self, scale):
        """-1..1 noise in world space; scale in 1 / cm."""
        return self.node(unreal.MaterialExpressionNoise, scale=scale, levels=3, output_min=-1.0, output_max=1.0)

    def out(self, node, prop):
        LIB.connect_material_property(node, "", prop)

    def done(self):
        LIB.recompile_material(self.material)
        unreal.EditorAssetLibrary.save_loaded_asset(self.material)


def ground():
    g = Graph("M_EC_Ground", instanced=False)
    base = g.node(unreal.MaterialExpressionVertexColor)
    grain = g.op(unreal.MaterialExpressionAdd, g.multiply(g.world_noise(0.0004), g.constant(0.18)), g.constant(1.0))
    ashy = g.lerp(g.multiply(base, grain), g.color("AshColor", 0.12, 0.115, 0.11), g.scalar("Ash", 0.0))
    g.out(g.lerp(ashy, g.color("SnowColor", 0.8, 0.82, 0.86), g.scalar("Snow", 0.0)), PROP.MP_BASE_COLOR)
    g.out(g.constant(0.92), PROP.MP_ROUGHNESS)
    g.done()


def solid(name, rgb, roughness, metallic=0.0):
    g = Graph(name)
    g.out(g.color("Color", *rgb), PROP.MP_BASE_COLOR)
    g.out(g.constant(roughness), PROP.MP_ROUGHNESS)
    if metallic:
        g.out(g.constant(metallic), PROP.MP_METALLIC)
    g.done()


def building_lit():
    g = Graph("M_EC_BuildingLit")
    g.out(g.color("Color", 0.32, 0.31, 0.29), PROP.MP_BASE_COLOR)
    g.out(g.constant(0.7), PROP.MP_ROUGHNESS)
    # Patches of lit windows; "Glow" is 0 by day and 1 at night.
    windows = g.node(unreal.MaterialExpressionSaturate)
    LIB.connect_material_expressions(g.world_noise(0.004), "", windows, "")
    warm = g.multiply(g.color("WindowColor", 1.0, 0.72, 0.38), g.scalar("WindowBrightness", 3.0))
    g.out(g.multiply(g.multiply(warm, windows), g.scalar("Glow", 0.0)), PROP.MP_EMISSIVE_COLOR)
    g.done()


def smoke():
    """Lit, dithered puffs: temporal anti-aliasing turns the dither into soft transparency."""
    g = Graph("M_EC_Smoke")
    g.set(blend_mode=unreal.BlendMode.BLEND_MASKED, two_sided=False)
    g.out(g.color("Color", 0.3, 0.3, 0.3), PROP.MP_BASE_COLOR)
    g.out(g.constant(1.0), PROP.MP_ROUGHNESS)
    g.out(g.constant(0.0), PROP.MP_SPECULAR)
    # Thinner towards the silhouette, uneven inside.
    rim = g.node(unreal.MaterialExpressionFresnel, exponent=1.5, base_reflect_fraction=0.0)
    core = g.node(unreal.MaterialExpressionOneMinus)
    LIB.connect_material_expressions(rim, "", core, "")
    dither = g.node(unreal.MaterialExpressionMaterialFunctionCall)
    function = unreal.load_asset("/Engine/Functions/Engine_MaterialFunctions02/Utility/DitherTemporalAA")
    density = g.multiply(core, g.scalar("Opacity", 0.8))
    if function:
        dither.set_material_function(function)
        LIB.connect_material_expressions(density, "", dither, "Alpha Threshold")
        LIB.connect_material_property(dither, "", PROP.MP_OPACITY_MASK)
    else:
        unreal.log_warning("DitherTemporalAA not found: smoke has hard edges")
        g.out(density, PROP.MP_OPACITY_MASK)
    g.done()


def fire():
    g = Graph("M_EC_Fire")
    g.set(shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    g.out(g.multiply(g.color("Color", 1.0, 0.27, 0.04), g.scalar("Brightness", 40.0)), PROP.MP_EMISSIVE_COLOR)
    g.done()


def label():
    """Unlit copy of the engine's text material, so the label is readable at night as well."""
    path = FOLDER + "/M_EC_Label"
    if not unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.duplicate_asset("/Engine/EngineMaterials/DefaultTextMaterialOpaque", path)
    material = unreal.EditorAssetLibrary.load_asset(path)
    if not material:
        unreal.log_warning("text material not found: the label keeps the engine's lit text material")
        return
    color = LIB.get_material_property_input_node(material, PROP.MP_BASE_COLOR)
    if color:
        output = LIB.get_material_property_input_node_output_name(material, PROP.MP_BASE_COLOR)
        LIB.connect_material_property(color, output, PROP.MP_EMISSIVE_COLOR)
    material.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    LIB.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)


def build_all():
    ground()
    solid("M_EC_Water", (0.012, 0.035, 0.05), 0.08)
    solid("M_EC_FloodWater", (0.11, 0.085, 0.05), 0.12)
    solid("M_EC_Foam", (0.75, 0.78, 0.8), 0.8)
    solid("M_EC_Building", (0.24, 0.23, 0.22), 0.85)
    solid("M_EC_Scar", (0.012, 0.011, 0.01), 0.95)
    building_lit()
    smoke()
    fire()
    label()
    unreal.log("Earth Catastrophe: materials are in " + FOLDER)


if __name__ == "__main__":
    build_all()
