"""Export GLB pour le web (three.js), sans la mer, le ciel, les caméras ni les calques du plan.
    Blender -b mega-serena.blend --python exporter_glb.py -- mega-serena.glb

- Un nœud « Pont_N » par pont (extras { pont, altitude_m, ecart_eclate_m }) : la vue éclatée déplace ces nœuds.
- Les meubles et véhicules identiques partagent un maillage : exportés en instances GPU (EXT_mesh_gpu_instancing),
  que three.js charge en InstancedMesh.
- Salles, repères manuscrits, zones de garage et accès aux cages restent des nœuds vides avec leurs extras
  (nom, type, pont, emprise, fiabilité) : three.js les lit dans object.userData.
"""
import bpy, sys

sortie = sys.argv[sys.argv.index("--") + 1]
lc = bpy.context.view_layer.layer_collection
for nom in ("Environnement", "Calques_plan"):
    if nom in lc.children:
        lc.children[nom].exclude = True
options = dict(filepath=sortie, export_format="GLB", use_visible=True, export_apply=True, export_extras=True,
               export_cameras=False, export_lights=False, export_yup=True, export_texcoords=False)
try:
    bpy.ops.export_scene.gltf(export_gpu_instances=True, **options)
except TypeError:                     # exportateur sans l'option : instances dupliquées
    bpy.ops.export_scene.gltf(**options)
print("export", sortie)
