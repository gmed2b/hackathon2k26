"""Bibliothèque de matériaux PBR partagée par tous les objets du navire.

Règle : uniquement des valeurs constantes du Principled BSDF (couleur, rugosité, métal, transmission, émission),
pour que l'export glTF (three.js) garde exactement l'aspect du rendu Blender. Pas de textures procédurales.

    from materiaux import materiau
    m = materiau("tissu_bleu_marine")
"""
import bpy


def srgb(h):
    """Couleur hexadécimale sRGB vers valeurs linéaires (ce qu'attend Blender)."""
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


# nom: (couleur sRGB, rugosité, métal, options)
# options : transmission, emission (force), alpha, coat, ior
TABLE = {
    # tissus et cuirs
    "tissu_bleu_marine": ("#252B6A", 0.92, 0.0, {}),
    "tissu_bleu": ("#3B5BA9", 0.9, 0.0, {}),
    "tissu_bleu_clair": ("#8FA6CF", 0.9, 0.0, {}),
    "tissu_gris": ("#7C8088", 0.93, 0.0, {}),
    "tissu_gris_clair": ("#B9BCC2", 0.93, 0.0, {}),
    "tissu_rouge": ("#9E2A2F", 0.9, 0.0, {}),
    "tissu_jaune": ("#E9C433", 0.9, 0.0, {}),
    "tissu_vert": ("#3F6B57", 0.9, 0.0, {}),
    "tissu_beige": ("#C8B79A", 0.92, 0.0, {}),
    "tissu_orange": ("#D9772E", 0.9, 0.0, {}),
    "cuir_brun": ("#5B3A26", 0.5, 0.0, {"coat": 0.1}),
    "cuir_noir": ("#1E1E20", 0.45, 0.0, {"coat": 0.1}),
    "cuir_blanc": ("#E8E4DC", 0.45, 0.0, {}),
    "literie_blanche": ("#F3F1EC", 0.85, 0.0, {}),
    "couverture_bleue": ("#3B5BA9", 0.9, 0.0, {}),
    # bois
    "bois_clair": ("#C49A6C", 0.55, 0.0, {"coat": 0.2}),
    "bois_moyen": ("#8A5A35", 0.5, 0.0, {"coat": 0.25}),
    "bois_fonce": ("#4A2E1E", 0.45, 0.0, {"coat": 0.3}),
    "bois_teck": ("#9C6B3F", 0.7, 0.0, {}),
    "sol_teck": ("#A7764A", 0.75, 0.0, {}),
    "parquet": ("#B0804F", 0.5, 0.0, {"coat": 0.2}),
    # métaux
    "inox_brosse": ("#A9ADB1", 0.35, 1.0, {}),
    "chrome": ("#DADDE0", 0.08, 1.0, {}),
    "laiton": ("#C9A55A", 0.25, 1.0, {}),
    "aluminium": ("#C4C7CB", 0.3, 1.0, {}),
    "acier_galva": ("#8E9398", 0.5, 1.0, {}),
    "metal_noir": ("#202224", 0.4, 0.8, {}),
    "metal_peint_gris": ("#8A8F94", 0.5, 0.2, {}),
    "metal_peint_blanc": ("#EDEEEC", 0.4, 0.1, {}),
    # plastiques, composites
    "plastique_blanc": ("#F1F1EE", 0.35, 0.0, {}),
    "plastique_noir": ("#161718", 0.4, 0.0, {}),
    "plastique_gris": ("#6F7378", 0.45, 0.0, {}),
    "plastique_rouge": ("#B3262B", 0.4, 0.0, {}),
    "stratifie_blanc": ("#ECEAE4", 0.3, 0.0, {}),
    "stratifie_gris": ("#9C9FA3", 0.35, 0.0, {}),
    "caoutchouc_noir": ("#121212", 0.85, 0.0, {}),
    "polyester_orange": ("#F26A1B", 0.3, 0.0, {"coat": 0.5}),
    "polyester_blanc": ("#F3F3F0", 0.3, 0.0, {"coat": 0.5}),
    "pneumatique_orange": ("#E8561C", 0.55, 0.0, {}),
    "pneumatique_gris": ("#4C5257", 0.6, 0.0, {}),
    # minéraux, sols, murs
    "marbre_blanc": ("#E9E6E1", 0.15, 0.0, {"coat": 0.3}),
    "granit_noir": ("#262628", 0.2, 0.0, {"coat": 0.3}),
    "ceramique_blanche": ("#F7F7F5", 0.12, 0.0, {"coat": 0.4}),
    "carrelage_gris": ("#A6A9AC", 0.3, 0.0, {}),
    "carrelage_blanc": ("#E7E8E6", 0.25, 0.0, {}),
    "moquette_bleue": ("#252B6A", 0.98, 0.0, {}),
    "moquette_rouge": ("#7D2530", 0.98, 0.0, {}),
    "moquette_grise": ("#5D6067", 0.98, 0.0, {}),
    "moquette_beige": ("#A8957A", 0.98, 0.0, {}),
    "lino_gris": ("#8D9196", 0.55, 0.0, {}),
    "lino_bleu": ("#5A6E8C", 0.55, 0.0, {}),
    "sol_resine_vert": ("#4F6F5F", 0.75, 0.0, {}),
    "sol_garage": ("#5A5E62", 0.85, 0.0, {}),
    "marquage_blanc": ("#E8E8E2", 0.7, 0.0, {}),
    "marquage_jaune": ("#E5B81F", 0.7, 0.0, {}),
    "cloison_creme": ("#E9E2D6", 0.6, 0.0, {}),
    "cloison_blanche": ("#F0EFEA", 0.6, 0.0, {}),
    "peinture_blanche": ("#F2F3F2", 0.38, 0.0, {"coat": 0.2}),
    "peinture_jaune": ("#FFD200", 0.32, 0.0, {"coat": 0.35}),
    "peinture_grise": ("#8C9196", 0.5, 0.0, {}),
    "peinture_rouge": ("#A3262A", 0.45, 0.0, {}),
    "peinture_verte": ("#2E6B4F", 0.5, 0.0, {}),
    "peinture_bleue": ("#1F4E8C", 0.45, 0.0, {}),
    "peinture_marine": ("#252B6A", 0.4, 0.0, {"coat": 0.3}),   # bleu marine de la charte (cheminée)
    "antifouling": ("#7A2A22", 0.7, 0.0, {}),
    # verres, eau, lumière
    "verre": ("#DDE8EE", 0.02, 0.0, {"transmission": 1.0, "ior": 1.45}),
    "verre_fume": ("#3A4650", 0.04, 0.0, {"transmission": 0.6, "ior": 1.45}),
    "vitrage_exterieur": ("#1D2A3A", 0.04, 0.6, {}),
    "miroir": ("#E5E8EA", 0.02, 1.0, {}),
    "eau_piscine": ("#2EA8C9", 0.03, 0.0, {"transmission": 0.85, "ior": 1.33}),
    "vegetal_vert": ("#3E7A3A", 0.7, 0.0, {}),
    "vegetal_fonce": ("#24502A", 0.75, 0.0, {}),
    "terre": ("#4A3626", 0.95, 0.0, {}),
    "emissif_blanc": ("#FFF6E0", 0.5, 0.0, {"emission": 6.0}),
    "emissif_chaud": ("#FFD9A0", 0.5, 0.0, {"emission": 3.0}),
    "ecran_noir": ("#0C0E12", 0.08, 0.0, {"emission": 0.2}),
    "ecran_bleu": ("#1B4F8F", 0.1, 0.0, {"emission": 1.5}),
    # véhicules
    "pneu": ("#141414", 0.8, 0.0, {}),
    "jante": ("#B8BCC0", 0.25, 1.0, {}),
    "vitre_vehicule": ("#141A22", 0.03, 0.2, {}),
    "feu_avant": ("#F4F4F0", 0.05, 0.0, {"emission": 0.6}),
    "feu_arriere": ("#B0141A", 0.15, 0.0, {"emission": 0.5}),
    "bache_bleue": ("#2C4C8C", 0.8, 0.0, {}),
    "bache_grise": ("#9A9EA2", 0.8, 0.0, {}),
}

# couleurs de carrosserie disponibles via materiau("carrosserie_<nom>")
CARROSSERIES = {
    "blanc": "#F1F2F0", "noir": "#111214", "gris": "#8B9096", "argent": "#C3C7CB", "rouge": "#B01E24",
    "bleu": "#1E3F7A", "vert": "#2F5C46", "jaune": "#E7C23A", "beige": "#CDBB98", "orange": "#D86A26",
}


def materiau(nom):
    """Renvoie le matériau nommé, en le créant au premier appel."""
    m = bpy.data.materials.get(nom)
    if m:
        return m
    if nom.startswith("carrosserie_"):
        couleur, rough, metal, opt = CARROSSERIES[nom.split("_", 1)[1]], 0.18, 0.4, {"coat": 1.0}
    else:
        couleur, rough, metal, opt = TABLE[nom]
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*srgb(couleur), 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if "coat" in opt:
        p.inputs["Coat Weight"].default_value = opt["coat"]
    if "transmission" in opt:
        p.inputs["Transmission Weight"].default_value = opt["transmission"]
    if "ior" in opt:
        p.inputs["IOR"].default_value = opt["ior"]
    if "emission" in opt:
        p.inputs["Emission Color"].default_value = (*srgb(couleur), 1)
        p.inputs["Emission Strength"].default_value = opt["emission"]
    m.diffuse_color = (*srgb(couleur), 1)  # couleur dans la vue solide
    return m


def noms():
    return sorted(TABLE) + [f"carrosserie_{c}" for c in CARROSSERIES]
