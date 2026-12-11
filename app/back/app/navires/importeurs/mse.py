"""Import du Mega Serena (code MSE) au format cf-navire/1.

    cd app/back && uv run python -m app.navires.importeurs.mse

Le modèle réunit, dans le repère du plan général du chantier, ce qui était dispersé :

- **plan général** (Forship / Tekno Consulting, plan 26-000-001 rév. 1, 1:200) : géométrie de référence.
  On en reprend le travail déjà fait par `design/modele-3d/` : cabines lues par OCR (`cabines-ga.json`),
  contours de pont et régions vectorisées (`plan-pont-N.json`). Les coursives, espaces publics et noyaux
  d'escalier sont saisis à la main sur ce plan (`mse_geometrie.py`, chaque valeur commentée) ;
- **SVG du check-in** (`navires/MSE/sources/svg-checkin/MSE-DECK-*.svg`) : numérotation officielle des cabines vendues.
  Toute cabine des SVG est dans le modèle sous ce numéro ;
- **données réelles sourcées** (`navires/MSE/sources/reel/`) : ponts, lieux, garages, liaisons, en unités SVG,
  convertis en mètres par une transformation affine ajustée sur les cabines communes ;
- **attributs fictifs des cabines** (`navires/MSE/sources/cabines-attributs-fictifs.json`) → `catalogue.json`.

Repère retenu (celui du plan général et du modèle 3D) : x vers l'avant depuis le couple 0, y vers bâbord,
z vers le haut. Les données d'origine ont déjà y vers bâbord (haut du plan, proue à droite) : rien à inverser.

Rien n'est saisi en dehors de ce fichier et de `mse_geometrie.py`. Ce qui est estimé est marqué
`source.methode = "estimee"` et `verifie: false`.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import shutil

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, substring, unary_union

from .svg_gwt import lire_plan
from ..depot import dossier_navire
from ..modele import CATEGORIE_IMDF, COLLECTIONS, TRAVERSABLES, Navire, ecrire_dossier, ident, libelle, uuid_stable
from . import mse_geometrie as G

CODE = "MSE"
APP = Path(__file__).resolve().parents[4]           # …/hackathon2k26/app
DEPOT = APP.parent
DONNEES_3D = APP / "design" / "modele-3d" / "donnees"
TEXTURES_3D = APP / "design" / "modele-3d" / "textures"
SOURCES = APP / "navires" / "MSE" / "sources"
REEL = SOURCES / "reel"
PLANS_SVG = SOURCES / "svg-checkin"
# Le plan général (PDF propriétaire) n'est pas versionné : on le dépose dans navires/MSE/sources/, ou on donne son
# chemin dans MSE_PLAN_PDF pour qu'il y soit copié. Sans lui, l'import tourne quand même (empreinte absente).
PDF_ORIGINE = Path(os.environ["MSE_PLAN_PDF"]) if os.environ.get("MSE_PLAN_PDF") else None
NOM_PDF = "plan-general-26-000-001.pdf"
ECHELLE_GA = 18.93          # px/m des découpes du plan général (design/modele-3d/outils/preparer_donnees.py)
CADRE_GA = (-14.0, 166.0, -16.0, 16.0)

DOC_GA = "Plan général Forship / Tekno Consulting 26-000-001 rév. 1 (11/12/2025), 1:200"
DOC_SVG = "SVG du check-in GWT (navires/MSE/sources/svg-checkin/MSE-DECK-*.svg)"
TRAVERSABLE_PAR_DEFAUT = TRAVERSABLES - {"escalier", "ascenseur"}  # on ne traverse pas une cage


# ==================================================================================================
# Outils géométriques
# ==================================================================================================

def rect(r: tuple[float, float, float, float]) -> Polygon:
    x0, x1, y0, y1 = r
    return box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))


def morceaux(g, aire_min: float = 0.5) -> list[Polygon]:
    """Les polygones d'une géométrie, du plus grand au plus petit, sans les miettes."""
    if g.is_empty:
        return []
    polys = [g] if isinstance(g, Polygon) else [p for p in getattr(g, "geoms", []) if isinstance(p, Polygon)]
    return sorted([p for p in polys if p.area >= aire_min], key=lambda p: -p.area)


def nettoyer(p: Polygon) -> Polygon:
    p = p.buffer(0)
    if not isinstance(p, Polygon):
        p = morceaux(p)[0]
    arrondi = lambda anneau: [(round(x, 3), round(y, 3)) for x, y in anneau.coords]  # noqa: E731
    q = Polygon(arrondi(p.exterior), [arrondi(i) for i in p.interiors]).buffer(0)
    return q if isinstance(q, Polygon) else morceaux(q)[0]


def sans_trous(p: Polygon, coupe: str = "verticale") -> list[Polygon]:
    """Un espace troué (cage d'escalier au milieu d'un garage ou d'un hall) est coupé en morceaux sans trou, de part
    et d'autre de la cage : le graphe de circulation ne contourne que les bords extérieurs d'un espace."""
    if not p.interiors:
        return [p]
    c = Polygon(p.interiors[0]).centroid
    x0, y0, x1, y1 = p.bounds
    if coupe == "horizontale":
        moities = (p.intersection(box(x0 - 1, y0 - 1, x1 + 1, c.y)), p.intersection(box(x0 - 1, c.y, x1 + 1, y1 + 1)))
    else:
        moities = (p.intersection(box(x0 - 1, y0 - 1, c.x, y1 + 1)), p.intersection(box(c.x, y0 - 1, x1 + 1, y1 + 1)))
    return [q for m in moities for piece in morceaux(m, 0.01) for q in sans_trous(piece, coupe)]


def geojson_surface(p: Polygon) -> dict:
    """Polygone GeoJSON (RFC 7946 : extérieur dans le sens trigonométrique), coordonnées au mm."""
    p = nettoyer(p)
    ext = list(p.exterior.coords)
    if not Polygon(ext).exterior.is_ccw:
        ext.reverse()
    anneaux = [[[round(x, 3), round(y, 3)] for x, y in ext]]
    for interieur in p.interiors:
        c = list(interieur.coords)
        if Polygon(c).exterior.is_ccw:
            c.reverse()
        anneaux.append([[round(x, 3), round(y, 3)] for x, y in c])
    return {"type": "Polygon", "coordinates": anneaux}


def point_geo(x: float, y: float) -> dict:
    return {"type": "Point", "coordinates": [round(x, 3), round(y, 3)]}


def frontiere_commune(a: Polygon, b: Polygon) -> LineString | None:
    """Plus long morceau de frontière commune entre deux espaces qui se touchent."""
    inter = a.boundary.intersection(b.buffer(0.03))
    lignes = [l for l in getattr(inter, "geoms", [inter]) if isinstance(l, LineString) and l.length > 0]
    if not lignes:
        return None
    from shapely.ops import linemerge
    fusion = linemerge(lignes) if len(lignes) > 1 else lignes[0]
    lignes = [l for l in getattr(fusion, "geoms", [fusion]) if isinstance(l, LineString)]
    return max(lignes, key=lambda l: l.length) if lignes else None


def segment_porte(ligne: LineString, largeur: float, pres_de: Point | None = None) -> LineString:
    d = ligne.project(pres_de) if pres_de is not None else ligne.length / 2
    w = min(largeur, max(ligne.length - 0.1, 0.3))
    d = min(max(d, w / 2), ligne.length - w / 2)
    s = substring(ligne, d - w / 2, d + w / 2)
    if not isinstance(s, LineString) or s.length < 0.05:
        s = LineString([ligne.interpolate(d - w / 2), ligne.interpolate(d + w / 2)])
    # on garde les extrémités : la porte est droite
    return LineString([s.coords[0], s.coords[-1]])


def sha256(chemin: Path) -> str | None:
    return hashlib.sha256(chemin.read_bytes()).hexdigest() if chemin.exists() else None


def lire(chemin: Path) -> Any:
    return json.loads(chemin.read_text(encoding="utf-8"))


def relatif(chemin: Path) -> str:
    return str(chemin.relative_to(DEPOT))


# ==================================================================================================
# Conversion SVG → mètres
# ==================================================================================================

@dataclass
class Conversion:
    """x = a·u + b·v + c ; y = d·u + e·v + f, ajustée en moindres carrés robustes sur les cabines communes."""

    coef: np.ndarray            # 3 × 2
    rms: float
    n: int
    total: int

    def __call__(self, u: float, v: float) -> tuple[float, float]:
        x, y = np.array([u, v, 1.0]) @ self.coef
        return float(x), float(y)

    def texte(self) -> str:
        (a, d), (b, e), (c, f) = self.coef
        return (f"x = {a:.5f}·u + {b:.5f}·v + {c:.3f} ; y = {d:.5f}·u + {e:.5f}·v + {f:.3f} "
                f"(ajustée sur {self.n} des {self.total} cabines lues par OCR et présentes dans les SVG, "
                f"écart quadratique moyen {self.rms:.2f} m)")


def ajuster(paires: list[tuple[tuple[float, float], tuple[float, float]]]) -> tuple[Conversion, np.ndarray]:
    A = np.array([[u, v, 1.0] for (u, v), _ in paires])
    B = np.array([m for _, m in paires])
    garde = np.ones(len(paires), bool)
    for _ in range(8):  # on écarte les cabines à plus de 3 écarts médians (numéro mal lu, SVG schématique)
        coef, *_ = np.linalg.lstsq(A[garde], B[garde], rcond=None)
        r = np.linalg.norm(A @ coef - B, axis=1)
        suivant = r < max(3.0, 3 * float(np.median(r[garde])))
        if (suivant == garde).all():
            break
        garde = suivant
    rms = float(np.sqrt((r[garde] ** 2).mean()))
    return Conversion(coef, rms, int(garde.sum()), len(paires)), B - A @ coef


# ==================================================================================================
# Unités en construction
# ==================================================================================================

@dataclass
class Unite:
    cle: str
    pont: int
    type: str
    geom: Polygon
    nom: str | None
    source: dict
    numero: str | None = None
    traversable: bool | None = None
    cible: str | None = None            # cabine : espace sur lequel ouvre sa porte
    extra: dict = field(default_factory=dict)

    @property
    def id(self) -> str:
        return ident(CODE, "unit", self.cle)

    def passe(self) -> bool:
        return self.traversable if self.traversable is not None else self.type in TRAVERSABLE_PAR_DEFAUT


def src(methode: str, note: str | None = None, document: str = DOC_GA, verifie: bool = False) -> dict:
    s = {"document": document, "methode": methode, "verifie": verifie}
    if note:
        s["note"] = note
    return s


class Importeur:
    def __init__(self) -> None:
        self.ga = lire(DONNEES_3D / "cabines-ga.json")
        self.plans = {p: lire(DONNEES_3D / f"plan-pont-{p}.json") for p in G.PONTS_GA}
        self.ponts_reel = {p["numero"]: p for p in lire(REEL / "ponts.json")["donnees"]}
        self.navire_reel = lire(REEL / "navire.json")["donnees"]
        self.lieux = lire(REEL / "lieux.json")["donnees"]
        self.garages = lire(REEL / "garages.json")
        self.liaisons = {l["id"]: l for l in lire(REEL / "liaisons.json")["donnees"]}
        self.fictif = lire(SOURCES / "cabines-attributs-fictifs.json")
        self.svg = {p: lire_plan(PLANS_SVG / f"MSE-DECK-{p}.svg") for p in (7, 8, 11)}
        self.unites: list[Unite] = []
        self._murs: dict[int, list[LineString]] = {}
        self.ouvertures: list[dict] = []
        self.journal: list[str] = []
        self._conversions()

    # ------------------------------------------------------------------ conversions SVG → mètres
    def _conversions(self) -> None:
        ga = {g["numero"]: g for g in self.ga}
        self.pred: dict[int, dict[str, tuple[float, float]]] = {}
        self.conv: dict[tuple[int, ...], Conversion] = {}
        for groupe in ((7, 8), (11,)):
            paires, numeros = [], []
            for p in groupe:
                for c in self.svg[p].cabines:
                    g = ga.get(c.numero)
                    if g and g["source"] == "ocr":
                        paires.append((c.centre, (g["x"], (g["y_haut"] + g["y_bas"]) / 2)))
                        numeros.append((p, c.numero))
            conv, residus = ajuster(paires)
            self.conv[groupe] = conv
            U = np.array([c for c, _ in paires])
            pontsU = np.array([p for p, _ in numeros])
            for p in groupe:
                self.pred[p] = {}
                for c in self.svg[p].cabines:
                    # correction locale : médiane de l'écart des 4 voisines de la même rangée du SVG
                    d = U - np.array(c.centre)
                    rangee = (np.abs(d[:, 0]) < 15) & (pontsU == p)
                    idx = [i for i in np.argsort(np.where(rangee, np.abs(d[:, 1]), 1e9))[:4] if rangee[i]]
                    if not idx:
                        idx = list(np.argsort(np.hypot(d[:, 0], d[:, 1]) + (pontsU != p) * 1e9)[:4])
                    x, y = np.array([*c.centre, 1.0]) @ conv.coef + np.median(residus[idx], axis=0)
                    self.pred[p][c.numero] = (float(x), float(y))
        self.vers_m = self.conv[(7, 8)]  # lieux, garages, liaisons, repères : unités SVG des ponts 7 et 8

    # ------------------------------------------------------------------ accès
    def du_pont(self, p: int) -> list[Unite]:
        return [u for u in self.unites if u.pont == p]

    def occupe(self, p: int, sauf_types: tuple[str, ...] = ()) -> Any:
        return unary_union([u.geom for u in self.du_pont(p) if u.type not in sauf_types]) if self.du_pont(p) else Polygon()

    def unite(self, cle: str) -> Unite | None:
        return next((u for u in self.unites if u.cle == cle), None)

    def contour(self, p: int) -> Polygon:
        q = p if p in self.plans else 6
        return morceaux(Polygon(self.plans[q]["contour"]).buffer(0))[0]

    def poser(self, cle: str, p: int, type_: str, geom, nom: str | None, source: dict, aire_min: float = 2.0,
              coupe: str = "verticale", **kw) -> list[Unite]:
        """Pose un espace en retirant ce qui est déjà posé sur le pont (ordre = priorité)."""
        g = geom.intersection(self.contour(p)).difference(self.occupe(p))
        poses = []
        pieces = sorted([q for m in morceaux(g, aire_min) for q in sans_trous(m, coupe) if q.area >= aire_min], key=lambda q: -q.area)
        for i, m in enumerate(pieces):
            u = Unite(cle if i == 0 else f"{cle}-{i + 1}", p, type_, nettoyer(m), nom, source, **kw)
            self.unites.append(u)
            poses.append(u)
        if not poses:
            self.journal.append(f"pont {p} : {cle} vide après découpe, non posé")
        return poses

    # ==============================================================================================
    # Construction
    # ==============================================================================================
    def construire(self) -> None:
        for p in G.PONTS:
            self._noyaux(p)
            self._coursives(p)
            self._halls(p)
            self._espaces(p)
            self._garage(p)
            self._paliers(p)
            if p in (7, 8, 11):
                self._cabines(p)
            self._passages(p)
        self._portes_cabines()

    # ------------------------------------------------------------------ noyaux
    def _dessert(self, liaison: str, p: int) -> bool:
        return p in self.liaisons[liaison]["ponts"]

    def _noyaux(self, p: int) -> None:
        for couleur, n in G.NOYAUX.items():
            for genre, liaison in (("ascenseur", n["ascenseur"]), ("escalier", n["escalier"])):
                if not self._dessert(liaison, p):
                    continue
                boite = G.SURCHARGES_NOYAUX.get((p, couleur, genre), n["boites"][genre])
                # relevée au pont 7 (et vérifiée au pont 8) ; ailleurs supposée à l'aplomb, sauf surcharge relevée sur le pont
                surcharge = (p, couleur, genre) in G.SURCHARGES_NOYAUX
                estime = p not in (7, 8) and not surcharge
                if surcharge:
                    note = "relevée sur le plan général de ce pont"
                elif p == 7:
                    note = "relevée sur le plan général"
                elif p == 8:
                    note = "relevée au pont 7, position vérifiée sur le plan général du pont 8"
                else:
                    note = (f"{'gaine' if genre == 'ascenseur' else 'cage'} relevée au pont 7 sur le plan général, "
                            "supposée à l'aplomb sur ce pont")
                nom = (f"Escalier {couleur}" if genre == "escalier"
                       else f"Ascenseur{'s' if couleur == 'bleu' else ''} {n['zone'].replace('arriere', 'arrière')}")
                self.poser(f"p{p}-{genre}-{couleur}", p, genre, rect(boite), nom,
                           src("estimee" if estime else "saisie", note), aire_min=1.0, traversable=False,
                           extra={"accessibility": ["wheelchair"] if genre == "ascenseur" else None})

    # ------------------------------------------------------------------ coursives
    def _coursives(self, p: int) -> None:
        for cle, r in G.COURSIVES.get(p, []):
            self.poser(f"p{p}-coursive-{cle}", p, "coursive", rect(r), None,
                       src("saisie", "rectangle relevé sur le plan général (mse_geometrie.COURSIVES)"), aire_min=1.0)

    # ------------------------------------------------------------------ halls
    def _halls(self, p: int) -> None:
        regions = {r["id"]: r for r in self.plans[p]["regions"]} if p in self.plans else {}
        for (q, couleur), h in G.HALLS.items():
            if q != p:
                continue
            # régions simplifiées à 30 cm : leur dentelle (mobilier, hachures) n'a pas de sens pour la circulation
            formes = [Polygon(regions[i]["poly"]).buffer(0).simplify(0.3) for i in h["regions"]]
            formes += [rect(b) for b in h["boites"]]
            zone = G.NOYAUX[couleur]["zone"].replace("arriere", "arrière")
            note = f"région orange vectorisée du plan général (plan-pont-{p}.json, régions {h['regions']})"
            if h["boites"]:
                note += f", complétée par {len(h['boites'])} rectangle(s) saisi(s)"
            self.poser(f"p{p}-hall-{couleur}", p, "hall", unary_union(formes).buffer(0.1, join_style=2).buffer(-0.1, join_style=2).simplify(0.3).buffer(0.3, join_style=2),
                       f"Hall {zone} (escalier {couleur})", src("vectorisation", note), aire_min=10.0)

    # ------------------------------------------------------------------ espaces publics
    def _espaces(self, p: int) -> None:
        for cle, type_, nom, r, libelle_plan in G.ESPACES.get(p, []):
            self.poser(f"p{p}-{cle}", p, type_, rect(r), nom,
                       src("saisie", f"emprise saisie sur le plan général (libellé : « {libelle_plan} »)"), aire_min=3.0)

    # ------------------------------------------------------------------ garages
    def _garage(self, p: int) -> None:
        if p not in G.PONTS_GARAGE:
            return
        note = ("emprise estimée : les ponts 1 à 5 ne figurent pas sur le plan général ; on reprend celle du garage du pont 6"
                if p != 6 else "emprise du garage lue sur le plan général du pont 6 (semantique-pont-6.json), arrondie")
        # Un espace de garage par zone de couleur (coupé à mi-chemin entre deux zones), pour que le point d'une zone
        # soit près du centre de son espace ; les cages y sont des trous, coupés en bandes bâbord / tribord.
        x0, x1, y0, y1 = G.GARAGE_ESTIME[p]
        zones = sorted((min(xa, xb), max(xa, xb), z["id"]) for z in self.garages["donnees"] if z["pont"] == p
                       for xa, xb in [(self.vers_m(z["position"]["x"], z["etendue"]["yMax"])[0],
                                       self.vers_m(z["position"]["x"], z["etendue"]["yMin"])[0])])
        coupes = [x0] + [(a[1] + b[0]) / 2 for a, b in zip(zones, zones[1:])] + [x1]
        for (xa, xb), (_, _, zid) in zip(zip(coupes, coupes[1:]), zones):
            self.poser(f"p{p}-garage-{zid}", p, "garage", rect((xa, xb, y0, y1)), f"Garage {zid}",
                       src("estimee", note + " ; découpé par zone de garage (navires/MSE/sources/reel/garages.json)"), aire_min=10.0,
                       coupe="horizontale")

    # ------------------------------------------------------------------ paliers des cages isolées
    def _paliers(self, p: int) -> None:
        for u in [u for u in self.du_pont(p) if u.type in ("escalier", "ascenseur")]:
            if any(t.passe() and (fc := frontiere_commune(u.geom, t.geom)) and fc.length >= 0.6 for t in self.du_pont(p)):
                continue
            for marge in (1.2, 2.5, 4.0, 6.0):
                autour = u.geom.buffer(marge, join_style=2)
                poses = self.poser(u.cle.replace("ascenseur", "palier-ascenseur").replace("escalier", "palier-escalier"), p, "palier",
                                   autour, f"Palier ({u.nom.lower()})",
                                   src("estimee", "palier supposé autour de la cage : le plan n'en montre pas l'accès sur ce pont"
                                       if p in G.PONTS_GA else "palier estimé (pont absent du plan général)"), aire_min=1.0)
                if poses:
                    break

    # ------------------------------------------------------------------ cabines
    def _cellules(self, p: int) -> list[dict]:
        """Régions blanches vectorisées du plan général à la taille d'une chambre (entre deux cloisons), hors espaces posés."""
        occupe = self.occupe(p)
        cellules = []
        for r in self.plans[p]["regions"]:
            poly = Polygon(r["poly"]).buffer(0)
            if r["teinte"] != "blanc" or not 1.5 <= poly.area <= 20:
                continue
            x0, y0, x1, y1 = poly.bounds
            if max(x1 - x0, y1 - y0) > 6.5 or occupe.contains(poly.representative_point()):
                continue
            # la région s'arrête au nu des cloisons : on rend la moitié de leur épaisseur
            cellules.append({"id": r["id"], "poly": poly, "b": [x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1], "prise": None})
        return cellules

    def _borner(self, p: int, b: list[float], pt: tuple[float, float]) -> list[float]:
        """Une région vectorisée englobe parfois la cellule voisine (local, autre cabine) : on la borne en x par les
        premières cloisons longues (≥ 1,5 m) rencontrées de part et d'autre de l'étiquette."""
        if b[1] - b[0] <= 3.4:
            return b
        if p not in self._murs:
            lignes = [LineString(m["pts"]) for m in self.plans[p]["murs"] if len(m["pts"]) >= 2]
            self._murs[p] = [l for l in lignes if l.length >= 1.5 and abs(l.coords[0][0] - l.coords[-1][0]) < 0.3]
        x, y = pt
        gauche = [l.coords[0][0] for l in self._murs[p] if b[0] - 0.2 <= l.coords[0][0] < x - 0.6
                  and min(l.coords[0][1], l.coords[-1][1]) <= y <= max(l.coords[0][1], l.coords[-1][1])]
        droite = [l.coords[0][0] for l in self._murs[p] if x + 0.6 < l.coords[0][0] <= b[1] + 0.2
                  and min(l.coords[0][1], l.coords[-1][1]) <= y <= max(l.coords[0][1], l.coords[-1][1])]
        return [max(gauche, default=b[0]), min(droite, default=b[1]), b[2], b[3]]

    def _cabines(self, p: int) -> None:
        """Cabines : un numéro (SVG du check-in), une ancre (étiquette du plan général ou position convertie du SVG),
        une cellule (chambre vectorisée qui contient l'ancre), prolongée jusqu'à la circulation où donne la porte."""
        ga = [g for g in self.ga if g["pont"] == p]
        par_num = {g["numero"]: g for g in ga}
        svg = {c.numero: c for c in self.svg[p].cabines}
        pred = self.pred[p]
        cellules = self._cellules(p)

        def boite(g):
            return [g["x"] - g["l"] / 2, g["x"] + g["l"] / 2, min(g["y_bas"], g["y_haut"]), max(g["y_bas"], g["y_haut"])]

        def lu_dans(c) -> list[str]:
            return [g["numero"] for g in ga if g["source"] == "ocr" and c["poly"].contains(Point(g["x"], g["y"]))]

        methode_ga = {"ocr": "ocr", "interpole": "interpolee", "svg-relatif": "conversion"}
        lecture = {"ocr": "numéro lu par OCR", "interpole": "position interpolée entre deux numéros lus",
                   "svg-relatif": "position reportée depuis le SVG"}
        fiches: list[dict] = []
        ancres = []  # (priorité, numéro, point, boîte de repli, source, vendue)
        for n in sorted(svg):
            if n in G.CABINES_SAISIES or n in G.CABINES_ESTIMEES:
                saisie = n in G.CABINES_SAISIES
                b, note = (G.CABINES_SAISIES if saisie else G.CABINES_ESTIMEES)[n]
                fiches.append({"numero": n, "b": list(b), "vente": True, "point": ((b[0] + b[1]) / 2, (b[2] + b[3]) / 2),
                               "source": src("saisie", f"cellule relevée à la main sur le plan général : {note}") if saisie
                               else src("estimee", note)})
                for c in cellules:  # la cellule saisie n'est plus libre
                    if c["prise"] is None and rect(b).contains(c["poly"].representative_point()):
                        c["prise"] = n
                continue
            g, P = par_num.get(n), pred[n]
            if g and math.dist((g["x"], g["y"]), P) < 3.0:
                ancres.append((0 if g["source"] == "ocr" else 1, n, (g["x"], g["y"]), boite(g),
                               src(methode_ga[g["source"]], f"numéro du SVG, étiquette du plan général ({lecture[g['source']]})"), True))
            elif g and g["source"] == "ocr" and _quart_plausible(n, g["x"]):
                # le SVG est schématique par endroits : l'étiquette lue sur le plan général fait foi
                ancres.append((0, n, (g["x"], g["y"]), boite(g), src(
                    "ocr", f"numéro lu sur le plan général ; le SVG du check-in, schématique ici, le place à "
                    f"{math.dist((g['x'], g['y']), P):.0f} m de là"), True))
            else:
                ancres.append((2, n, P, None, src("conversion", "position convertie depuis le SVG du check-in (correction locale "
                                                  "sur les cabines voisines lues sur le plan général)", document=DOC_SVG), True))
        for g in ga:  # cabines du plan général absentes des SVG : non vendues au check-in
            if g["numero"] not in svg:
                ancres.append((3, g["numero"], (g["x"], g["y"]), boite(g), src(
                    methode_ga[g["source"]], f"cellule numérotée sur le plan général ({lecture[g['source']]}), absente des SVG du check-in"), False))

        for prio, n, pt, repli, source, vente in sorted(ancres, key=lambda a: (a[0], a[1])):
            P = Point(pt)
            if prio == 3 and (any(c["prise"] and c["poly"].buffer(0.3).contains(P) for c in cellules)
                              or any(math.dist(pt, f["point"]) < 1.3 for f in fiches)):
                continue  # l'étiquette est celle d'une cabine déjà posée sous son numéro du SVG
            rayon = 1.6 if prio == 2 else 0.6
            libres = [c for c in cellules if c["prise"] is None and c["poly"].distance(P) <= rayon]
            c = min(libres, key=lambda c: (c["poly"].distance(P), c["poly"].centroid.distance(P)), default=None)
            if c is not None:
                c["prise"] = n
                b = self._borner(p, c["b"], pt)
                autres = [x for x in lu_dans(c) if x != n]
                source["note"] += f" ; contour : chambre vectorisée du plan général (région {c['id']})"
                if autres:
                    source["note"] += f" où le plan porte « {autres[0]} »"
                    source["verifie"] = False
            elif repli is not None:
                b = repli
                source["note"] += " ; contour : boîte de l'étiquette (aucune chambre vectorisée libre autour)"
            else:
                proche = min(ga, key=lambda g: math.dist((g["x"], g["y"]), pt))
                l, h = proche["l"], abs(proche["y_haut"] - proche["y_bas"])
                b = [pt[0] - l / 2, pt[0] + l / 2, pt[1] - h / 2, pt[1] + h / 2]
                source["note"] += " ; contour : gabarit de la cabine voisine (aucune chambre vectorisée libre autour)"
            fiches.append({"numero": n, "b": list(b), "vente": vente, "point": pt, "source": source})

        traversables = [u for u in self.du_pont(p) if u.passe()]
        obstacles = self.occupe(p)
        contour = self.contour(p)
        posees: list[Unite] = []
        for f in fiches:
            x0, x1, y0, y1 = f["b"]
            cible, (x0, x1, y0, y1) = self._etendre((x0, x1, y0, y1), traversables)
            g = rect((x0, x1, y0, y1)).intersection(contour).difference(obstacles)
            ms = morceaux(g, 0.8)
            if not ms:
                self.journal.append(f"cabine {f['numero']} : plus rien après découpe, posée sans découpe")
                ms = [rect((x0, x1, y0, y1)).intersection(contour)]
            n = f["numero"]
            if f["vente"]:
                cle, type_, nom, numero = f"cabine-{n}", "cabine", f"Cabine {n}", n
            else:
                equipage = (n.startswith("72") and int(n) <= 7212) or n in ("7324", "7325", "7326", "7343") \
                    or n.startswith("84") and int(n) <= 8422 or n.startswith("11") and int(n) < 1151
                cle, numero = f"p{p}-cabine-hors-vente-{n}", n
                type_ = "zone-equipage" if equipage else "cabine"
                nom = f"Cabine {n} (hors check-in)"
                if equipage:
                    f["source"]["note"] += " ; comptée parmi les cabines d'équipage ou d'officiers du tableau des capacités (hypothèse, navires/MSE/sources/reel/ponts.json)"
                else:
                    numero = None  # pas de numéro vendu : n° du chantier gardé dans le nom
                    f["source"]["note"] += " ; cabine passagers probable (écart entre le tableau du plan général et le SVG)"
            u = Unite(cle, p, type_, nettoyer(ms[0]), nom, f["source"], numero=numero, cible=cible)
            posees.append(u)
        self._separer(posees)
        for u in posees:
            u.geom = nettoyer(u.geom)
            c = u.geom.representative_point()
            u.extra["cote"] = "babord" if c.y > 0.8 else ("tribord" if c.y < -0.8 else "axe")
            u.extra["tranche"] = "avant" if c.x >= 95 else ("milieu" if c.x >= 37 else "arriere")
        self.unites += posees

    def _etendre(self, b, traversables: list[Unite]):
        """Prolonge la boîte d'une cabine jusqu'à l'espace de circulation le plus proche (sa porte y donnera)."""
        x0, x1, y0, y1 = b
        if x1 - x0 < 1.0 or y1 - y0 < 1.0:
            return None, b
        candidats = []
        for t in traversables:
            g = t.geom
            for sens, bande in (("haut", (x0 + 0.3, x1 - 0.3, y1 - 1.0, y1 + 3.0)), ("bas", (x0 + 0.3, x1 - 0.3, y0 - 3.0, y0 + 1.0)),
                                ("gauche", (x0 - 3.0, x0 + 1.0, y0 + 0.3, y1 - 0.3)), ("droite", (x1 - 1.0, x1 + 3.0, y0 + 0.3, y1 - 0.3))):
                s = g.intersection(rect(bande))
                if s.is_empty or s.area < 0.05:
                    continue
                bx0, by0, bx1, by1 = s.bounds
                ecart = {"haut": by0 - y1, "bas": y0 - by1, "gauche": x0 - bx1, "droite": bx0 - x1}[sens]
                bord = {"haut": by0, "bas": by1, "gauche": bx1, "droite": bx0}[sens]
                # une cabine donne sur une coursive ou un hall plutôt que sur un pont extérieur
                penalite = (0.25 if sens in ("gauche", "droite") else 0) + (1.5 if t.type == "pont-exterieur" else 0)
                candidats.append((ecart + penalite, sens, bord, t))
        if not candidats:
            return None, b
        _, sens, bord, t = min(candidats, key=lambda c: c[0])
        if sens == "haut":
            y1 = bord
        elif sens == "bas":
            y0 = bord
        elif sens == "gauche":
            x0 = bord
        else:
            x1 = bord
        if x1 - x0 < 1.2 or y1 - y0 < 1.2:
            return t.cle, b
        return t.cle, (x0, x1, y0, y1)

    @staticmethod
    def _separer(cabines: list[Unite]) -> None:
        """Deux cabines qui se recouvrent sont coupées au milieu du recouvrement."""
        for _ in range(3):
            touche = False
            for i, a in enumerate(cabines):
                for b in cabines[i + 1:]:
                    if not a.geom.intersects(b.geom):
                        continue
                    inter = a.geom.intersection(b.geom)
                    if inter.area < 0.02:
                        continue
                    touche = True
                    ix0, iy0, ix1, iy1 = inter.bounds
                    ca, cb = a.geom.centroid, b.geom.centroid
                    if ix1 - ix0 <= iy1 - iy0:
                        xm = (ix0 + ix1) / 2
                        gauche, droite = (a, b) if ca.x <= cb.x else (b, a)
                        gauche.geom = morceaux(gauche.geom.difference(box(xm, -100, 400, 100)), 0.1)[0]
                        droite.geom = morceaux(droite.geom.difference(box(-100, -100, xm, 100)), 0.1)[0]
                    else:
                        ym = (iy0 + iy1) / 2
                        bas, haut = (a, b) if ca.y <= cb.y else (b, a)
                        bas.geom = morceaux(bas.geom.difference(box(-100, ym, 400, 100)), 0.1)[0]
                        haut.geom = morceaux(haut.geom.difference(box(-100, -100, 400, ym)), 0.1)[0]
            if not touche:
                break

    # ------------------------------------------------------------------ ouvertures
    def _ouverture(self, cle: str, p: int, a: Unite, b: Unite | str, ligne: LineString, type_porte: str, source: dict,
                   nom: str | None = None, sans_marche: bool = True, categorie: str = "pedestrian") -> None:
        unites = [a.id, b if isinstance(b, str) else b.id]
        self.ouvertures.append({"cle": cle, "pont": p, "ligne": ligne, "unites": unites, "porte": type_porte,
                                "source": source, "nom": nom, "sans_marche": sans_marche, "categorie": categorie,
                                "largeur": ligne.length})

    def _passages(self, p: int) -> None:
        """Passages entre espaces de circulation contigus, et entre un hall et ses cages."""
        unites = [u for u in self.du_pont(p) if u.passe() or u.type in ("escalier", "ascenseur")]
        for i, a in enumerate(unites):
            for b in unites[i + 1:]:
                if not a.passe() and not b.passe():
                    continue
                if not a.geom.buffer(0.05).intersects(b.geom):
                    continue
                fc = frontiere_commune(a.geom, b.geom)
                if fc is None or fc.length < 0.6:
                    continue
                cage = a if not a.passe() else (b if not b.passe() else None)
                largeur = 1.0 if cage else min(1.6, fc.length)
                if cage is not None:
                    methode = "estimee"
                    note = "accès à la cage, côté supposé (le long de la plus grande frontière avec l'espace de circulation)"
                elif {a.type, b.type} <= {"coursive", "hall", "palier"}:
                    methode, note = "saisie", "passage entre deux tronçons de circulation contigus"
                else:
                    methode, note = "estimee", "passage supposé entre deux espaces contigus (porte non relevée sur le plan)"
                self._ouverture(f"p{p}-passage-{a.cle.removeprefix(f'p{p}-')}--{b.cle.removeprefix(f'p{p}-')}", p, a, b,
                                segment_porte(fc, largeur), "open" if cage is None else ("sliding" if cage.type == "ascenseur" else "open"),
                                src(methode, note))
        # Espaces publics où l'on entre sans les traverser (boutique, salles de jeux) : une porte sur la circulation
        # avec laquelle ils partagent la plus grande frontière.
        circulations = [u for u in self.du_pont(p) if u.passe()]
        for d in self.du_pont(p):
            if d.passe() or d.type in ("escalier", "ascenseur", "cabine", "zone-equipage", "local", "vide"):
                continue
            voisins = [(fc, t) for t in circulations if d.geom.buffer(0.05).intersects(t.geom)
                       and (fc := frontiere_commune(d.geom, t.geom)) is not None and fc.length >= 0.9]
            if not voisins:
                self.journal.append(f"pont {p} : {d.cle} sans circulation contiguë, pas de porte")
                continue
            fc, t = max(voisins, key=lambda v: v[0].length)
            self._ouverture(f"p{p}-entree-{d.cle.removeprefix(f'p{p}-')}", p, d, t, segment_porte(fc, 1.6), "open",
                            src("estimee", "entrée supposée au milieu de la plus grande frontière avec la circulation"),
                            nom=f"Entrée {d.nom}" if d.nom else None)

    def _portes_cabines(self) -> None:
        for u in self.unites:
            if u.type not in ("cabine",) and not (u.type == "zone-equipage" and u.numero):
                continue
            candidats = [t for t in self.du_pont(u.pont) if t.passe()]
            meilleur, ligne = None, None
            cible = self.unite(u.cible) if u.cible else None
            ordre = ([cible] if cible else []) + [t for t in candidats if t is not cible]
            for t in ordre:
                if t is None or not u.geom.buffer(0.05).intersects(t.geom):
                    continue
                fc = frontiere_commune(u.geom, t.geom)
                if fc is not None and fc.length >= 0.7:
                    meilleur, ligne = t, fc
                    break
            if meilleur is None:
                proches = sorted(candidats, key=lambda t: t.geom.distance(u.geom))
                if proches and proches[0].geom.distance(u.geom) < 0.25:
                    meilleur = proches[0]
                    a, _ = nearest_points(u.geom.exterior, meilleur.geom)
                    ligne, pres_de = LineString(_bord_pres(u.geom, a)), a  # porte sur le côté le plus proche, face à la circulation
                else:
                    self.journal.append(f"{u.nom} : aucune circulation contiguë, pas de porte")
                    continue
            else:
                pres_de = u.geom.centroid
            porte = segment_porte(ligne, 0.8, pres_de)
            self._ouverture(f"p{u.pont}-porte-{u.cle}", u.pont, u, meilleur, porte, "swinging",
                            src("estimee", "porte placée au milieu du côté de la cabine qui donne sur la circulation "
                                "(le plan dessine la porte, sa position exacte n'est pas relevée)"),
                            nom=f"Porte {u.nom.lower()}" if u.nom else None)


# Quart du navire de chaque centaine de numéro (navires/MSE/sources/reel/ponts.json, zoneSelonCentaine : 71xx à l'avant,
# 74xx à l'arrière ; bornes en x arrondies d'après le plan général). Sert à écarter les numéros mal lus.
QUARTS = {"71": (100, 150), "72": (68, 110), "73": (20, 68), "74": (-12, 28),
          "81": (100, 150), "82": (60, 110), "84": (-12, 32), "11": (60, 140)}


def _quart_plausible(numero: str, x: float) -> bool:
    lo, hi = QUARTS.get(numero[:2], (-20, 170))
    return lo <= x <= hi


def _bord_pres(poly: Polygon, pt: Point) -> list[tuple[float, float]]:
    """Côté du polygone le plus proche d'un point."""
    coords = list(poly.exterior.coords)
    cotes = [LineString([coords[i], coords[i + 1]]) for i in range(len(coords) - 1)]
    c = min(cotes, key=lambda s: s.distance(pt))
    return list(c.coords)


# ==================================================================================================
# Assemblage du navire
# ==================================================================================================

def assembler(imp: Importeur) -> Navire:
    nav = imp.navire_reel
    sources = _sources()
    manifest = {
        "format": "cf-navire/1", "imdf": "1.0.0", "code": CODE, "nom": nav["nom"], "type": "navire",
        "langue": "fr", "langues": ["fr"], "demo": False,
        "repere": {
            "description": ("x en mètres le long du navire, positif vers l'avant, depuis le couple 0 (perpendiculaire arrière) ; "
                            "y vers bâbord ; z vers le haut, depuis la ligne de base (altitude des ponts inscrite sur le plan général). "
                            "C'est le repère du plan général (proue à droite, bâbord en haut du plan) et du modèle 3D "
                            "(design/modele-3d) : les données d'origine avaient déjà y vers bâbord, rien n'a été inversé. "
                            "Couples : 0,7 m d'écart au centre du navire (couples 30 à 210, lu sur la règle du plan : "
                            "couple 100 à x ≈ 67,6 m, couple 200 à x ≈ 137 m), 0,6 m aux extrémités."),
            "unite": "m", "origine": "couple 0 (perpendiculaire arrière), axe du navire, ligne de base",
            "ecart_couples_m": 0.7,
        },
        "sources": sources,
        "geo": {"lon": 5.9335, "lat": 43.1195, "cap": 0},
        "avertissement": ("Modèle reconstruit pour le hackathon à partir du plan général du chantier (document propriétaire, non versionné), "
                          "des SVG du check-in et de sources publiques. Coursives, espaces publics, portes et noyaux d'escalier sont saisis "
                          "ou estimés (voir source.methode de chaque élément) ; ponts 3 et 5 entièrement estimés. Ancrage géographique "
                          "fictif (port de Toulon, cap nord) pour l'export IMDF seulement. Attributs commerciaux des cabines fictifs (catalogue.json)."),
    }
    n = Navire(manifest, {c: [] for c in COLLECTIONS})

    # --- venue
    contours = [imp.contour(p) for p in G.PONTS_GA]
    coque = unary_union(contours).convex_hull
    n.poser({"type": "Feature", "id": ident(CODE, "venue", "mega-serena"), "feature_type": "venue",
             "geometry": geojson_surface(coque), "properties": {
                 "category": "ferry", "name": libelle(nav["nom"]),
                 "display_point": point_geo(coque.centroid.x, coque.centroid.y),
                 "cf": {"imo": nav["imo"], "longueur_m": nav["longueurM"], "largeur_m": nav["largeurM"],
                        "source": src("vectorisation", "enveloppe convexe des contours des ponts 6 à 11 vectorisés ; longueur et "
                                      "largeur hors tout du cartouche (navires/MSE/sources/reel/navire.json)")}}})

    # --- ponts
    for p in G.PONTS:
        reel = imp.ponts_reel.get(p, {})
        alt = reel.get("altitudeM")
        estime_alt = alt is None
        if estime_alt:
            alt = G.ALTITUDES_ESTIMEES[p]
        geom = imp.contour(p)
        plan_fond = None
        if (TEXTURES_3D / f"plan-pont-{p}.jpg").exists():
            x0, _, _, y1 = CADRE_GA
            plan_fond = {"fichier": relatif(TEXTURES_3D / f"plan-pont-{p}.jpg"),
                         "affine": [round(1 / ECHELLE_GA, 6), 0.0, x0, 0.0, round(-1 / ECHELLE_GA, 6), y1],
                         "source": "découpe du plan général calée en mètres (design/modele-3d/outils/preparer_donnees.py)"}
        note = ("contour vectorisé du plan général" if p in G.PONTS_GA else "contour du pont 6 repris : pont absent du plan général")
        if estime_alt:
            note += f" ; altitude {alt} m lue sur les étiquettes du profil (non cotée), estimée"
        n.poser({"type": "Feature", "id": ident(CODE, "level", f"pont-{p}"), "feature_type": "level",
                 "geometry": geojson_surface(geom), "properties": {
                     "category": "parking" if p in G.PONTS_GARAGE else "unspecified", "outdoor": False, "ordinal": p,
                     "name": libelle(f"Pont {p}"), "short_name": libelle(str(p)), "restriction": None,
                     "display_point": point_geo(*geom.representative_point().coords[0]),
                     "cf": {"altitude_m": alt, "usage": reel.get("usage"), "public": True, "plan_fond": plan_fond,
                            "source": src("estimee" if p not in G.PONTS_GA or estime_alt else "vectorisation", note)}}})

    # --- espaces
    for u in imp.unites:
        cf = {"type": u.type, "source": u.source}
        if u.numero:
            cf["numero"] = u.numero
        if u.traversable is not None:
            cf["traversable"] = u.traversable
        for k in ("cote", "tranche"):
            if k in u.extra:
                cf[k] = u.extra[k]
        props = {"category": CATEGORIE_IMDF[u.type], "level_id": ident(CODE, "level", f"pont-{u.pont}"),
                 "accessibility": u.extra.get("accessibility"),
                 "restriction": "employeesonly" if u.type == "zone-equipage" else None,
                 "display_point": point_geo(*u.geom.representative_point().coords[0]), "cf": cf}
        if u.nom:
            props["name"] = libelle(u.nom)
        n.poser({"type": "Feature", "id": u.id, "feature_type": "unit", "geometry": geojson_surface(u.geom), "properties": props})

    # --- ouvertures
    vus = set()
    for o in imp.ouvertures:
        cle = o["cle"]
        while cle in vus:
            cle += "-b"
        vus.add(cle)
        props = {"category": o["categorie"], "level_id": ident(CODE, "level", f"pont-{o['pont']}"),
                 "accessibility": ["wheelchair"] if o["largeur"] >= 0.8 else None,
                 "door": {"type": o["porte"], "automatic": o["porte"] == "sliding", "material": None},
                 "cf": {"unites": o["unites"], "sans_marche": o["sans_marche"], "source": o["source"]}}
        if o["nom"]:
            props["name"] = libelle(o["nom"])
        n.poser({"type": "Feature", "id": ident(CODE, "opening", cle), "feature_type": "opening",
                 "geometry": {"type": "LineString", "coordinates": [[round(x, 3), round(y, 3)] for x, y in o["ligne"].coords]},
                 "properties": props})

    # --- liaisons verticales
    code_couleur = {c["couleur"]: c for c in imp.garages["codeCouleur"]}
    for couleur, noyau in G.NOYAUX.items():
        for genre in ("escalier", "ascenseur"):
            lid = noyau[genre]
            l = imp.liaisons[lid]
            cages = [u for u in imp.unites if u.cle.endswith(f"-{genre}-{couleur}") and u.type == genre]
            cages.sort(key=lambda u: u.pont)
            picto = code_couleur[couleur]["pictogramme"]
            nom = (f"Escalier {couleur} ({picto})" if genre == "escalier"
                   else f"Ascenseur{'s' if couleur == 'bleu' else ''} {noyau['zone'].replace('arriere', 'arrière')}")
            n.poser({"type": "Feature", "id": ident(CODE, "relationship", lid), "feature_type": "relationship", "geometry": None,
                     "properties": {
                         "category": "stairs" if genre == "escalier" else "elevator", "direction": "undirected",
                         "origin": None, "destination": None,
                         "intermediary": [{"id": u.id, "feature_type": "unit"} for u in cages],
                         "name": libelle(nom),
                         "cf": {"couleur": couleur, "pictogramme": picto, "sans_marche": genre == "ascenseur", "longueur_m": None,
                                "source": src("conversion", f"couleur, pictogramme et ponts desservis ({', '.join(map(str, l['ponts']))}) : "
                                              f"navires/MSE/sources/reel/liaisons.json, à vérifier ; {l.get('remarque', '')}".strip(),
                                              document="navires/MSE/sources/reel/liaisons.json (panneau de bord, application, plan général)")}}})

    # --- zones de garage
    for z in imp.garages["donnees"]:
        p = z["pont"]
        garage = Unite(f"p{p}-garage", p, "garage", unary_union([u.geom for u in imp.du_pont(p) if u.type == "garage"]), None, {})
        xa, _ = imp.vers_m(z["position"]["x"], z["etendue"]["yMax"])
        xb, _ = imp.vers_m(z["position"]["x"], z["etendue"]["yMin"])
        zone = rect((xa, xb, -14, 14)).intersection(garage.geom)
        zone = morceaux(zone)[0]
        px, py = imp.vers_m(z["position"]["x"], z["position"]["y"])
        pt = Point(px, py)
        if not garage.geom.buffer(-0.5).contains(pt):  # le point tomberait dans une cage : on le pousse dans le garage
            pt = nearest_points(garage.geom.buffer(-1.0), pt)[0]
        noyau = next(k for k, v in G.NOYAUX.items() if v["escalier"] == z["escalier"])
        liaisons = [ident(CODE, "relationship", G.NOYAUX[noyau]["escalier"])]
        if imp._dessert(G.NOYAUX[noyau]["ascenseur"], p):
            liaisons.append(ident(CODE, "relationship", G.NOYAUX[noyau]["ascenseur"]))
        n.poser({"type": "Feature", "id": ident(CODE, "section", f"garage-{z['id']}"), "feature_type": "section",
                 "geometry": geojson_surface(zone), "properties": {
                     "category": "parking", "level_id": ident(CODE, "level", f"pont-{p}"), "name": libelle(f"Garage {z['id']}"),
                     "display_point": point_geo(pt.x, pt.y),
                     "cf": {"type": "zone-garage", "couleur": z["couleur"], "pictogramme": z["pictogramme"], "liaisons": liaisons,
                            "source": src("estimee", "nom, couleur, pictogramme : panneau de bord ; étendue le long du navire "
                                          "relevée sur l'application officielle et convertie (navires/MSE/sources/reel/garages.json) ; "
                                          "toute la largeur du garage supposée",
                                          document="navires/MSE/sources/reel/garages.json")}}})

    _lieux(imp, n)
    _reperes(imp, n)
    for f in n:
        f["properties"].setdefault("uuid", uuid_stable(f["id"]))
    return n


def _placer(imp: Importeur, p: int, x: float, y: float, cle_espace: str | None, publics_seulement: bool = True):
    """Espace d'accueil d'un point, et le point ramené dedans s'il en sort (avec l'écart)."""
    pt = Point(x, y)
    unites = [u for u in imp.du_pont(p) if u.type not in ("cabine", "zone-equipage", "escalier", "ascenseur")]
    u = None
    if cle_espace:
        u = imp.unite(f"p{p}-{cle_espace}")
    if u is None:
        u = next((v for v in unites if v.geom.contains(pt)), None)
    if u is None:
        u = min(unites, key=lambda v: v.geom.distance(pt))
    ecart = 0.0
    interieur = u.geom.buffer(-0.3)
    if interieur.is_empty:
        interieur = u.geom
    if not interieur.contains(pt):
        q = nearest_points(interieur, pt)[0]
        ecart = pt.distance(q)
        pt = q
    return u, pt, ecart


def _lieux(imp: Importeur, n: Navire) -> None:
    occupants = {"bar": "bar", "self-service": "cafeteria", "cafe": "cafe", "restaurant": "restaurant", "boutique": "shopping",
                 "enfants": "kidsplay", "detente": "unspecified"}
    amenites = {"toilettes": "restroom", "animaux": "animalreliefarea", "information": "guestservices", "fauteuils": "seating"}
    for l in imp.lieux:
        p = l["pont"]
        if p not in G.PONTS or l["type"] not in {**occupants, **amenites} or not l.get("position"):
            imp.journal.append(f"lieu {l['id']} (type {l['type']}, pont {p}) non repris : pas de type IMDF ou position estimée sans espace")
            continue
        x, y = imp.vers_m(l["position"]["x"], l["position"]["y"])
        cle = G.LIEU_ESPACE.get(l["id"])
        u, pt, ecart = _placer(imp, p, x, y, cle)
        note = ("position du pictogramme sur le plan de l'application officielle (lieux.json, à vérifier), convertie en mètres"
                + (f", ramenée de {ecart:.1f} m dans son espace ({u.nom or u.cle})" if ecart > 0.05 else ""))
        source = src("conversion", note, document="navires/MSE/sources/reel/lieux.json (panneau de bord, application officielle)")
        if l["id"] == "salle-jeux-video":
            categorie = "entertainment"
        else:
            categorie = occupants.get(l["type"])
        if l["type"] in occupants:
            n.poser({"type": "Feature", "id": ident(CODE, "anchor", l["id"]), "feature_type": "anchor",
                     "geometry": point_geo(pt.x, pt.y), "properties": {"unit_id": u.id, "address_id": None}})
            n.poser({"type": "Feature", "id": ident(CODE, "occupant", l["id"]), "feature_type": "occupant", "geometry": None,
                     "properties": {"category": categorie, "name": libelle(l["nom"]), "anchor_id": ident(CODE, "anchor", l["id"]),
                                    "hours": None, "phone": None, "website": None,
                                    "cf": {"description": l.get("description"), "source": source}}})
        else:
            cat = amenites[l["type"]]
            n.poser({"type": "Feature", "id": ident(CODE, "amenity", l["id"]), "feature_type": "amenity",
                     "geometry": point_geo(pt.x, pt.y), "properties": {
                         "category": cat, "unit_ids": [u.id], "name": libelle(l["nom"] if l["id"] != "reception" else "Réception"),
                         "accessibility": ["wheelchair"] if l.get("accessibles") else None, "hours": None,
                         "cf": {"description": l.get("description") or l.get("remarque"), "source": source}}})


def _reperes(imp: Importeur, n: Navire) -> None:
    chemin = dossier_navire(CODE) / "sources" / "qr-codes-8309d23.json"
    for r in lire(chemin)["donnees"]:
        p = r["pont"]
        x, y = imp.vers_m(r["position"]["x"], r["position"]["y"])
        pt = Point(x, y)
        circulations = [u for u in imp.du_pont(p) if u.passe()]
        u = next((v for v in circulations if v.geom.contains(pt)), None) or min(circulations, key=lambda v: v.geom.distance(pt))
        interieur = u.geom.buffer(-0.2) if not u.geom.buffer(-0.2).is_empty else u.geom
        ecart = 0.0
        if not interieur.contains(pt):
            q = nearest_points(interieur, pt)[0]
            ecart, pt = pt.distance(q), q
        note = (f"emplacement supposé des QR Scan & Go, à confirmer : repère manuscrit entouré sur le scan du plan général "
                f"({r['emplacement']}), mesuré à 0,5 m près (navires/MSE/sources/reel/qr-codes.json, commit 8309d23)"
                + (f" ; ramené de {ecart:.1f} m dans la circulation" if ecart > 0.05 else ""))
        n.poser({"type": "Feature", "id": ident(CODE, "repere", r["id"]), "feature_type": "repere",
                 "geometry": point_geo(pt.x, pt.y), "properties": {
                     "type": "qr", "code": r["id"], "level_id": ident(CODE, "level", f"pont-{p}"), "unit_id": u.id,
                     "contenu": f"cfnav://{CODE}/repere/{r['id']}", "orientation_deg": None, "hauteur_m": None, "taille_m": None,
                     "source": src("releve", note, verifie=False)}})


def _sources() -> list[dict]:
    d = dossier_navire(CODE) / "sources"
    pdf = d / NOM_PDF
    entrees = [
        ("plan-general", DOC_GA, pdf, "Scan 2 pages A4 à 200 dpi. Document propriétaire : jamais versionné (.gitignore)."),
        ("cabines-ga", "Cabines lues par OCR sur le plan général (modèle 3D)", DONNEES_3D / "cabines-ga.json", "476 cabines en mètres"),
        ("svg-pont-7", "SVG du check-in, pont 7", PLANS_SVG / "MSE-DECK-7.svg", "numérotation officielle"),
        ("svg-pont-8", "SVG du check-in, pont 8", PLANS_SVG / "MSE-DECK-8.svg", "numérotation officielle"),
        ("svg-pont-11", "SVG du check-in, pont 11", PLANS_SVG / "MSE-DECK-11.svg", "numérotation officielle"),
        ("ponts", "Ponts du Mega Serena (données réelles)", REEL / "ponts.json", "altitudes des ponts 6 à 12"),
        ("navire", "Identité et dimensions", REEL / "navire.json", ""),
        ("lieux", "Lieux à bord", REEL / "lieux.json", "positions en unités SVG, converties"),
        ("garages", "Zones de garage", REEL / "garages.json", ""),
        ("liaisons", "Escaliers et ascenseurs", REEL / "liaisons.json", ""),
        ("qr-codes", "Repères manuscrits 7A à 11F du plan général", d / "qr-codes-8309d23.json",
         "copie du fichier retiré au commit suivant 8309d23 ; QR Scan & Go supposés, non confirmés"),
        ("cabines-attributs", "Attributs commerciaux des cabines (FICTIFS)", SOURCES / "cabines-attributs-fictifs.json", "données inventées pour la démo"),
    ]
    entrees += [(f"plan-pont-{p}", f"Plan général vectorisé, pont {p}", DONNEES_3D / f"plan-pont-{p}.json", "contour, régions")
                for p in G.PONTS_GA]
    sortie = []
    for id_, titre, chemin, note in entrees:
        e = {"id": id_, "titre": titre, "fichier": relatif(chemin) if chemin.is_relative_to(DEPOT) else str(chemin),
             "sha256": sha256(chemin)}
        if note:
            e["note"] = note if chemin.exists() else f"{note} (fichier absent lors de l'import)"
        sortie.append(e)
    return sortie


def catalogue(imp: Importeur, n: Navire) -> dict:
    """Attributs fictifs des cabines vendues, au format du contrat d'API (catégorie = hypothèse du dessin SVG)."""
    surface_standard = 40 * 30  # comme app/importation/importer.py : hypothese_type
    formes = {c.numero: c for p in imp.svg for c in imp.svg[p].cabines}
    cabines = {}
    for a in sorted(imp.fictif["donnees"], key=lambda a: a["numero"]):
        c = formes.get(a["numero"])
        if c is None:
            continue
        if c.largeur * c.hauteur >= 2 * surface_standard:
            categorie = "suite"
        else:
            categorie = "exterieure" if c.forme == "encoche" else "interieure"
        cabines[a["numero"]] = {"categorie": categorie, "capacite": a["capacite"], "accessiblePMR": a["accessiblePMR"],
                                "animauxAcceptes": a["animauxAcceptes"], "serrureConnectee": a["serrureConnectee"],
                                "source": "fictif"}
    return {"_avertissement": imp.fictif["_avertissement"] + " La catégorie est une hypothèse tirée du dessin des SVG du "
                              "check-in (encoche le long de la coque = extérieure, double surface = suite), à vérifier.",
            "_regles": imp.fictif["_regles"], "cabines": cabines}


def preparer_sources() -> None:
    d = dossier_navire(CODE) / "sources"
    d.mkdir(parents=True, exist_ok=True)
    if PDF_ORIGINE is not None and PDF_ORIGINE.exists() and not (d / NOM_PDF).exists():
        shutil.copy2(PDF_ORIGINE, d / NOM_PDF)


def importer() -> tuple[Navire, Importeur]:
    preparer_sources()
    imp = Importeur()
    imp.construire()
    n = assembler(imp)
    n.catalogue = catalogue(imp, n)
    return n, imp


def main() -> None:
    n, imp = importer()
    dossier = dossier_navire(CODE)
    if (dossier / "modele").exists():
        shutil.rmtree(dossier / "modele")
    ecrire_dossier(n, dossier / "modele")
    total = {c: len(n.collections[c]) for c in COLLECTIONS}
    print(f"{CODE} écrit dans {dossier / 'modele'} : {total}")
    for k, conv in imp.conv.items():
        print(f"conversion SVG → m (ponts {k}) : {conv.texte()}")
    for ligne in imp.journal:
        print("  ·", ligne)


if __name__ == "__main__":
    main()
