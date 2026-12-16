# Flat role masks for a clip scene: main muscles pure red, helping pure green, other muscles pure blue,
# everything else black, floor hidden. Tendon faces of a muscle mesh (material sq_Tendon) are black too: over half of each
# trapezius mesh is its white aponeurosis, which the colour check had counted as main muscle that should be red (13 Dec).
# Workbench, no anti-aliasing, so every pixel is exactly one class.
# Used by build_clip.py (to choose the camera that shows the most worked muscle) and check_colours.py.
import bpy, os
import numpy as np

COLOURS = {2: (1, 0, 0, 1), 1: (0, 1, 0, 1), 0: (0, 0, 1, 1)}

class Masks:
    def __init__(self, scene):
        self.sc = scene; r, d = scene.render, scene.display
        self.saved = dict(engine=r.engine, view=scene.view_settings.view_transform, exp=scene.view_settings.exposure,
                          look=scene.view_settings.look, pct=r.resolution_percentage, fmt=r.image_settings.file_format,
                          mode=r.image_settings.color_mode, path=r.filepath)
        self.hidden = [o for o in scene.objects if o.name == "Floor" or o.type == "LIGHT"]

    def __enter__(self):
        sc = self.sc; r = sc.render
        r.engine = "BLENDER_WORKBENCH"; r.film_transparent = True
        sh = sc.display.shading; sh.light = "FLAT"; sh.color_type = "VERTEX"
        sh.show_object_outline = False; sh.show_specular_highlight = False; sh.show_cavity = False; sh.show_shadows = False
        sc.display.render_aa = "OFF"
        sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = 0; sc.view_settings.look = "None"
        r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
        self.attrs = []
        for o in sc.objects:
            if o.type != "MESH":
                continue
            me = o.data; col = COLOURS[int(o["role"])] if "role" in o.keys() else (0, 0, 0, 1)
            tendon = np.array([bool(sl.material and "Tendon" in sl.material.name) for sl in o.material_slots] or [False])
            mi = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", mi)
            per_poly = np.where(tendon[np.clip(mi, 0, len(tendon) - 1)][:, None], np.array([0, 0, 0, 1.0]), np.array(col, float))
            loops = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", loops)
            at = me.color_attributes.new("role_mask", "FLOAT_COLOR", "CORNER")
            at.data.foreach_set("color", np.repeat(per_poly, loops, axis=0).astype(np.float32).ravel())
            self.attrs.append((me, me.color_attributes.active_color_name)); me.color_attributes.active_color = at
        for o in self.hidden:
            o.hide_render = True
        return self

    def render(self, frame, path, pct=100):
        """Render one frame's mask; returns an array of class ids (2 main, 1 helping, 0 other muscle, -1 other, -2 empty)."""
        sc = self.sc; sc.frame_set(frame); sc.render.resolution_percentage = pct; sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        return classes(path)

    def __exit__(self, *exc):
        sc = self.sc; r = sc.render; s = self.saved
        r.engine = s["engine"]; sc.view_settings.view_transform = s["view"]; sc.view_settings.exposure = s["exp"]
        sc.view_settings.look = s["look"]; r.resolution_percentage = s["pct"]; r.image_settings.file_format = s["fmt"]
        r.image_settings.color_mode = s["mode"]; r.filepath = s["path"]
        for o in self.hidden:
            o.hide_render = False
        for me, prev in self.attrs:
            me.color_attributes.remove(me.color_attributes["role_mask"])
            if prev and prev in me.color_attributes:
                me.color_attributes.active_color = me.color_attributes[prev]

def classes(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size; a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]
    bpy.data.images.remove(img)
    out = np.full((h, w), -2, np.int8)
    solid = a[..., 3] > 0.5
    out[solid] = -1
    for cls, ch in ((2, 0), (1, 1), (0, 2)):
        out[solid & (a[..., ch] > 0.5) & (a[..., [c for c in range(3) if c != ch]].max(-1) < 0.5)] = cls
    return out
