"""Génère ce qu'on colle dans le bâtiment de la fac pour le test du guidage (A4, une feuille par page).

- Les affiches QR « Vous êtes ici » des paliers : ../fac/qr-codes-a-imprimer.pdf, un PNG par repère dans ../fac/qr/.
- Les plaques des deux cabines de démonstration (7213, 8014), à coller à côté des portes qui les jouent, d'après la
  dernière version publiée du modèle (navires/FAC/versions) : l'app lit ces numéros à la caméra pour recaler la
  position (LecturePortes.swift). PNG dans ../fac/portes/.
- La démo au R+1 seul (sortie de l'ascenseur → couloir → cabines 8014 et 7213, côte à côte) : ../fac/a-imprimer-r1.pdf.
- Tout en un, en commençant par la démo du R+1 : ../fac/a-imprimer-fac.pdf (10 pages).

Imprimer à 100 % (taille réelle) : le localisateur déduit la distance de la taille du QR (12,5 cm, `taille` du repère).
Lancer : .venv/bin/python qr_fac.py
"""

from __future__ import annotations

import json
from pathlib import Path

import qrcode
from PIL import Image, ImageDraw, ImageFont

ICI = Path(__file__).resolve().parent
FAC = ICI.parent / "fac"
PLAN = json.loads((FAC.parent.parent / "navires" / "FAC" / "sources" / "batiment-v2.json").read_text(encoding="utf-8"))
MARINE, JAUNE = (37, 43, 106), (255, 237, 0)
DPI = 150
L, H = int(8.27 * DPI), int(11.69 * DPI)  # A4


def police(taille: int, gras: bool = True) -> ImageFont.FreeTypeFont:
    for chemin in ("/System/Library/Fonts/Supplemental/Arial Bold.ttf" if gras else "/System/Library/Fonts/Supplemental/Arial.ttf",
                   "/Library/Fonts/Arial.ttf"):
        if Path(chemin).exists():
            return ImageFont.truetype(chemin, taille)
    return ImageFont.load_default(taille)


def centrer(d: ImageDraw.ImageDraw, y: int, texte: str, f, couleur):
    largeur = d.textlength(texte, font=f)
    d.text(((L - largeur) / 2, y), texte, font=f, fill=couleur)


NOEUDS = {n["id"]: n for n in PLAN["noeuds"]}
ESPACES = {e["id"]: e for e in PLAN["espaces"]}
NIVEAUX = {n["id"]: n for n in PLAN["niveaux"]}
PORTES = {p["id"]: p for p in PLAN["portes"]}
GRIS = (110, 115, 150)
# Circulations : la porte d'une cabine qui y donne porte son numéro (même règle que numerosDesPortes, mobile ;
# la source dit « couloir », le modèle publié « coursive »).
CIRCULATIONS = {"couloir", "coursive", "hall", "palier", "escalier", "ascenseur", "pont-exterieur"}


def emplacement(repere: dict) -> str:
    """Où coller l'affiche, d'après le nœud du plan auquel le repère est rattaché."""
    n = NOEUDS[repere["noeud"]]
    ici = ESPACES[n["espace"]]["nom"]
    porte = PORTES.get(repere["noeud"].rsplit("-", 1)[0])
    if porte:
        autre = next((ESPACES[e]["nom"] for e in porte["espaces"] if e in ESPACES and e != n["espace"]), None)
        if autre:
            return f"À coller à côté du passage vers « {autre} », côté « {ici} »."
    return f"À coller dans « {ici} », à l’endroit marqué sur le plan."


def affiche(repere: dict) -> Image.Image:
    noeuds, espaces, niveaux = NOEUDS, ESPACES, NIVEAUX
    n = noeuds[repere["noeud"]]
    lieu = espaces[n["espace"]]["nom"]
    niveau = niveaux[repere["niveau"]]["nom"]

    page = Image.new("RGB", (L, H), "white")
    d = ImageDraw.Draw(page)
    d.rectangle((0, 0, L, 230), fill=MARINE)
    centrer(d, 60, "VOUS ÊTES ICI", police(96), JAUNE)
    centrer(d, 300, niveau.upper(), police(70), MARINE)
    centrer(d, 390, lieu, police(48, gras=False), MARINE)

    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
    qr.add_data(repere["contenu"])
    qr.make(fit=True)
    img = qr.make_image(fill_color=MARINE, back_color="white").convert("RGB")
    cote = int(5.6 * DPI)  # ≈ 14 cm : lisible en passant à 1,5 m
    img = img.resize((cote, cote), Image.NEAREST)
    x, y = (L - cote) // 2, 500
    d.rounded_rectangle((x - 24, y - 24, x + cote + 24, y + cote + 24), radius=36, outline=JAUNE, width=16)
    page.paste(img, (x, y))

    centrer(d, y + cote + 70, "Scannez pour vous situer sur le plan", police(42), MARINE)
    centrer(d, y + cote + 130, repere["id"], police(30, gras=False), GRIS)
    centrer(d, H - 190, emplacement(repere), police(26, gras=False), MARINE)
    centrer(d, H - 145, f"Imprimer à 100 % : le code mesure {cote_code_cm(qr, cote):.1f} cm de côté.".replace(".", ",", 1), police(24, gras=False), GRIS)
    centrer(d, H - 90, "Démonstration du guidage à bord, hackathon de l’Université de Corse.", police(24, gras=False), GRIS)
    return page


def cote_code_cm(qr: qrcode.QRCode, cote_px: int) -> float:
    """Côté du code imprimé, sans la marge blanche (c'est la `taille` du repère dans le plan)."""
    modules = qr.modules_count
    return cote_px * modules / (modules + 2 * qr.border) / DPI * 2.54


def modele_publie() -> dict:
    """Dernière version publiée du modèle de la fac (ce que servent le back et l'app)."""
    versions = sorted((FAC.parent.parent / "navires" / "FAC" / "versions").glob("v*.json"))
    return json.loads(versions[-1].read_text(encoding="utf-8"))["modele"]


def cabines() -> list[tuple[str, str, str, str]]:
    """(numéro, espace qui joue la cabine, étage, espace de circulation devant sa porte), d'après le modèle publié."""
    m = modele_publie()
    unites = {u["id"]: u for u in m["unit"]["features"]}
    niveaux = {n["id"]: n["properties"]["name"]["fr"] for n in m["level"]["features"]}
    r = []
    for u in unites.values():
        cf = u["properties"]["cf"]
        if cf.get("type") != "cabine" or not cf.get("numero"):
            continue
        for o in m["opening"]["features"]:
            autres = [unites.get(x) for x in o["properties"]["cf"]["unites"] if x != u["id"]]
            if u["id"] in o["properties"]["cf"]["unites"] and autres and all(a and a["properties"]["cf"]["type"] in CIRCULATIONS for a in autres):
                r.append((cf["numero"], u["properties"]["name"]["fr"], niveaux[u["properties"]["level_id"]], autres[0]["properties"]["name"]["fr"]))
    return sorted(r)


def plaque(numero: str, nom_espace: str, niveau: str, autre: str) -> Image.Image:
    """Plaque de porte de cabine, A4 paysage : un grand numéro, seul sur sa ligne, pour la lecture à la caméra."""
    lp, hp = H, L
    page = Image.new("RGB", (lp, hp), "white")
    d = ImageDraw.Draw(page)
    d.rectangle((0, 0, lp, 170), fill=MARINE)
    t = "CABINE"
    f = police(84)
    d.text(((lp - d.textlength(t, font=f)) / 2, 40), t, font=f, fill=JAUNE)
    f = police(720)
    x0, y0, x1, y1 = d.textbbox((0, 0), numero, font=f)
    d.text(((lp - (x1 - x0)) / 2 - x0, 250 - y0), numero, font=f, fill=MARINE)
    haut_cm = (y1 - y0) / DPI * 2.54
    f = police(30, gras=False)
    for k, ligne in enumerate([
        f"À coller à hauteur des yeux, à côté de la porte « {nom_espace} » ({niveau}), côté « {autre} ».",
        f"Démonstration : cette porte joue celle de la cabine {numero}. Chiffres de {haut_cm:.0f} cm, lus par la caméra.",
    ]):
        d.text(((lp - d.textlength(ligne, font=f)) / 2, hp - 190 + k * 48), ligne, font=f, fill=MARINE if k == 0 else GRIS)
    ligne = "Démonstration du guidage à bord, hackathon de l’Université de Corse."
    f = police(24, gras=False)
    d.text(((lp - d.textlength(ligne, font=f)) / 2, hp - 80), ligne, font=f, fill=GRIS)
    return page


# La démo au R+1, dans l'ordre de la marche : on sort de l'ascenseur (QR R1-ASC), on suit le couloir jusqu'au bout,
# la porte de l'escalier A joue la cabine 8014 (QR R1-ESC-A juste à côté), la salle de cours voisine la cabine 7213.
ORDRE_R1 = ["QR-R1-ASC", "CABINE 8014", "QR-R1-ESC-A", "CABINE 7213", "QR-R1-ESC-B"]
# Ordre du tout-en-un : d'abord la démo du R+1, puis le reste du bâtiment.
ORDRE_TEST = ORDRE_R1


if __name__ == "__main__":
    dossier = FAC / "qr"
    dossier.mkdir(exist_ok=True)
    pages = []
    for r in PLAN["reperes"]:
        p = affiche(r)
        p.save(dossier / f"{r['id']}.png")
        pages.append(p)
    pages[0].save(FAC / "qr-codes-a-imprimer.pdf", save_all=True, append_images=pages[1:], resolution=DPI)
    print(f"{len(pages)} affiches : {FAC / 'qr-codes-a-imprimer.pdf'}")

    dossier = FAC / "portes"
    dossier.mkdir(exist_ok=True)
    feuilles = {r["id"]: p for r, p in zip(PLAN["reperes"], pages)}
    for numero, espace, niveau, autre in cabines():
        p = plaque(numero, espace, niveau, autre)
        p.save(dossier / f"cabine-{numero}.png")
        feuilles[f"CABINE {numero}"] = p
        print(f"  plaque {numero} : porte « {espace} » ({niveau}), côté « {autre} »")
    r1 = [feuilles[k] for k in ORDRE_R1]
    r1[0].save(FAC / "a-imprimer-r1.pdf", save_all=True, append_images=r1[1:], resolution=DPI)
    print(f"{len(r1)} feuilles pour la démo au R+1 : {FAC / 'a-imprimer-r1.pdf'}")
    for i, k in enumerate(ORDRE_R1, 1):
        print(f"  {i:2}. {k}")
    ordre = ORDRE_TEST + [k for k in feuilles if k not in ORDRE_TEST]
    tout = [feuilles[k] for k in ordre]
    tout[0].save(FAC / "a-imprimer-fac.pdf", save_all=True, append_images=tout[1:], resolution=DPI)
    print(f"{len(tout)} feuilles : {FAC / 'a-imprimer-fac.pdf'}")
    for i, k in enumerate(ordre, 1):
        print(f"  {i:2}. {k}")
