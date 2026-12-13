"""Rebuild from the project folder with blender -b model/ZM144.blend --python model/export.py."""
from pathlib import Path
import base64
from tempfile import TemporaryDirectory
import bpy

folder = Path(bpy.data.filepath).parent

def export(path, images):
    status = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_image_format=images,
        export_cameras=False, export_lights=False, export_yup=True, export_animations=False,
    )
    if "FINISHED" not in status:
        raise RuntimeError("Blender could not export ZM144")

# The portable model carries its textures. The game generates its own matching canvas textures.
export(folder / "ZM144.glb", "AUTO")
with TemporaryDirectory() as tmp:
    raw = Path(tmp) / "mesh.glb"
    export(raw, "NONE")
    source = base64.b64encode(raw.read_bytes()).decode("ascii")
    (folder.parent / "src/aircraft/airframe-model.js").write_text(
        '// Generated from model/ZM144.blend by model/export.py\nlet astraGlb="' + source + '";\n'
    )
