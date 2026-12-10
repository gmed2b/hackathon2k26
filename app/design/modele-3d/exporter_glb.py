"""Export GLB pour le web (three.js), sans la mer, le ciel ni les caméras.
    Blender -b mega-serena.blend --python exporter_glb.py -- mega-serena.glb
Chaque cabine reste un nœud nommé « Cabine_7446 », avec ses propriétés (numéro, pont, extérieure,
proposée au check-in, source de la position) exportées en extras glTF : three.js les lit dans object.userData.
Les nœuds « Pont_N » permettent d'écarter les ponts (vue éclatée) ou d'en masquer.
"""
import bpy, sys
sortie = sys.argv[sys.argv.index("--") + 1]
lc = bpy.context.view_layer.layer_collection
lc.children["Environnement"].exclude = True
lc.children["Calques_plan"].exclude = False
bpy.ops.export_scene.gltf(filepath=sortie, export_format="GLB", use_visible=True, export_apply=True,
                          export_extras=True, export_cameras=False, export_lights=False,
                          export_image_format="JPEG", export_yup=True)
print("export", sortie)
