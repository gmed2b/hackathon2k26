"""Ce qu'on fabrique à partir d'un modèle publié : plans SVG par pont, paquet hors ligne, affiches QR.

Rien de tout cela n'est dessiné à la main : on le recalcule à chaque publication, donc tout reste cohérent.

- **SVG d'un pont** : compatible avec le moteur de plan GWT de Corsica Ferries (chaque cabine est un
  `<g data-name="7457">`), plus des classes par type d'espace et `data-id` (identifiant du modèle) sur tout.
- **Paquet hors ligne** (`paquet-navire/2`) : modèle + graphe + catalogue, ce que le mobile télécharge avant
  l'embarquement. Son ETag est l'empreinte du modèle : un téléphone à jour reçoit un 304.
"""

from __future__ import annotations

import html
import math
from typing import Any

from shapely.geometry import shape

from .graphe import construire
from .modele import Navire, texte

ECHELLE_SVG = 10  # unités SVG par mètre (comme le décimètre)

COULEURS = {
    "cabine": "#dfe9f5", "coursive": "#ffffff", "hall": "#f3efe6", "palier": "#f3efe6", "escalier": "#f6d9a8",
    "ascenseur": "#cfe3c7", "restaurant": "#f8d7d0", "bar": "#f8d7d0", "self": "#f8d7d0", "salon": "#efe0f2",
    "boutique": "#e6e0f8", "chenil": "#e8f0d8", "espace-enfants": "#fff1c2", "reception": "#f3efe6",
    "sanitaires": "#dcecef", "garage": "#e5e5e5", "pont-exterieur": "#d9eef7", "salle": "#dfe9f5", "amphi": "#efe0f2",
    "local": "#ececec", "zone-equipage": "#ececec", "vide": "none", "autre": "#f2f2f2",
}


def _cadre(features: list[dict]) -> tuple[float, float, float, float]:
    xs, ys = [], []
    for f in features:
        g = f.get("geometry")
        if g:
            minx, miny, maxx, maxy = shape(g).bounds
            xs += [minx, maxx]
            ys += [miny, maxy]
    if not xs:
        return 0, 0, 1, 1
    return min(xs) - 1, min(ys) - 1, max(xs) + 1, max(ys) + 1


def svg_pont(navire: Navire, level_id: str, fermetures: set[str] | None = None) -> str:
    """Plan d'un pont en SVG. Repère du SVG : x à droite, y vers le bas (on retourne l'axe y du modèle)."""
    fermetures = fermetures or set()
    unites = [u for u in navire.collections["unit"] if u["properties"]["level_id"] == level_id]
    ouvertures = [o for o in navire.collections["opening"] if o["properties"]["level_id"] == level_id]
    reperes = [r for r in navire.collections["repere"] if r["properties"]["level_id"] == level_id]
    minx, miny, maxx, maxy = _cadre(unites)
    e = ECHELLE_SVG

    def pt(x: float, y: float) -> str:
        return f"{(x - minx) * e:.1f},{(maxy - y) * e:.1f}"

    def chemin(geom: dict) -> str:
        polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        return " ".join("M" + " L".join(pt(*p) for p in anneau) + " Z" for poly in polys for anneau in poly)

    largeur, hauteur = (maxx - minx) * e, (maxy - miny) * e
    lignes = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur:.0f} {hauteur:.0f}" '
              f'data-navire="{navire.code}" data-pont="{html.escape(level_id)}" data-echelle="{e}" '
              f'data-origine="{minx:.3f},{maxy:.3f}">',
              "<style>.u{stroke:#7a8794;stroke-width:1.2}.o{stroke:#0b6fa4;stroke-width:4;stroke-linecap:round}"
              ".n{font:600 9px sans-serif;fill:#30404f;text-anchor:middle;dominant-baseline:middle;pointer-events:none}"
              ".ferme{fill:url(#hachures)!important}.r{fill:#e4002b}</style>",
              '<defs><pattern id="hachures" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
              '<rect width="8" height="8" fill="#fde2e2"/><line x1="0" y1="0" x2="0" y2="8" stroke="#e4002b" stroke-width="3"/></pattern></defs>']
    ordre = sorted(unites, key=lambda u: u["properties"]["cf"]["type"] != "coursive")  # coursives d'abord, dessous
    for u in ordre:
        cf = u["properties"]["cf"]
        t = cf["type"]
        nom = texte(u["properties"].get("name")) or ""
        classe = f"u t-{t}" + (" ferme" if u["id"] in fermetures else "")
        attrs = f'data-id="{html.escape(u["id"])}" class="{classe}"'
        if cf.get("numero"):
            attrs = f'data-name="{cf["numero"]}" ' + attrs
        dp = u["properties"].get("display_point", {}).get("coordinates") or list(shape(u["geometry"]).representative_point().coords[0])
        etiquette = cf.get("numero") or (nom if t not in ("coursive", "vide", "local", "zone-equipage") else "")
        lignes.append(f'<g {attrs}><title>{html.escape(nom or cf.get("numero") or "")}</title>'
                      f'<path d="{chemin(u["geometry"])}" fill="{COULEURS.get(t, "#f2f2f2")}" fill-rule="evenodd"/>'
                      + (f'<text class="n" x="{(dp[0] - minx) * e:.1f}" y="{(maxy - dp[1]) * e:.1f}">{html.escape(etiquette)}</text>' if etiquette else "")
                      + "</g>")
    for o in ouvertures:
        c = o["geometry"]["coordinates"]
        classe = "o" + (" ferme" if o["id"] in fermetures else "")
        lignes.append(f'<polyline data-id="{html.escape(o["id"])}" class="{classe}" points="{" ".join(pt(*p) for p in c)}"/>')
    for r in reperes:
        x, y = r["geometry"]["coordinates"]
        lignes.append(f'<rect data-id="{html.escape(r["id"])}" class="r" x="{(x - minx) * e - 4:.1f}" y="{(maxy - y) * e - 4:.1f}" width="8" height="8">'
                      f'<title>QR {html.escape(r["properties"].get("code") or "")}</title></rect>')
    lignes.append("</svg>")
    return "\n".join(lignes)


def paquet(navire: Navire, version: int | None, fermetures: set[str] | None = None) -> dict[str, Any]:
    """Tout ce qu'il faut au téléphone pour naviguer sans réseau."""
    reseau = construire(navire, fermetures or ())
    return {
        "format": "paquet-navire/2",
        "navire": {"code": navire.code, "nom": navire.nom, "type": navire.manifest["type"], "version": version,
                   "empreinte": navire.empreinte(), "demo": navire.manifest.get("demo", False),
                   "avertissement": navire.manifest.get("avertissement")},
        "modele": navire.en_dict(),
        "catalogue": navire.catalogue,
        "graphe": reseau.en_dict(),
        "fermetures": sorted(fermetures or ()),
    }


def affiches_qr(navire: Navire) -> list[dict[str, Any]]:
    """Liste des affiches QR à imprimer : contenu, code affiché, où la coller."""
    sortie = []
    for r in navire.collections["repere"]:
        if r["properties"]["type"] != "qr":
            continue
        unite = navire.get(r["properties"]["unit_id"])
        pont = navire.get(r["properties"]["level_id"])
        sortie.append({"id": r["id"], "code": r["properties"].get("code"), "contenu": r["properties"]["contenu"],
                       "pont": texte(pont["properties"]["name"]) if pont else None,
                       "lieu": texte(unite["properties"].get("name")) if unite else None,
                       "position": r["geometry"]["coordinates"],
                       "orientation_deg": r["properties"].get("orientation_deg")})
    return sorted(sortie, key=lambda a: a["code"] or a["id"])


def distance(a: list[float], b: list[float]) -> float:
    return math.dist(a, b)
