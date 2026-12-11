"""Génère les affiches QR « Vous êtes ici » à coller aux paliers du bâtiment (A4, une par page).

Sortie : ../fac/qr-codes-a-imprimer.pdf (et un PNG par repère dans ../fac/qr/).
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


def affiche(repere: dict) -> Image.Image:
    noeuds = {n["id"]: n for n in PLAN["noeuds"]}
    espaces = {e["id"]: e for e in PLAN["espaces"]}
    niveaux = {n["id"]: n for n in PLAN["niveaux"]}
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
    centrer(d, y + cote + 130, repere["id"], police(30, gras=False), (110, 115, 150))
    centrer(d, H - 90, "Démonstration du guidage à bord, hackathon de l’Université de Corse.", police(24, gras=False), (110, 115, 150))
    return page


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
