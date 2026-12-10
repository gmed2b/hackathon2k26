"""Textures de la livrée Corsica Ferries du Mega Serena (coque et cheminée).

    uv run -q --with pillow python outils/livree.py

Écrit dans textures/ :
- livree-tribord.png, livree-babord.png : flanc de coque, projection de côté (u le long du navire, v en hauteur) ;
  tribord : gauche de l'image = arrière ; bâbord : gauche de l'image = avant (le texte se lit dans le bon sens des
  deux côtés) ;
- tete-maure-cheminee.png : tête de Maure sur fond transparent, posée de chaque côté de la cheminée.

Hauteurs et zone de l'inscription : celles que Momo a relevées sur des photos du Mega Serena
(app/front/src/three/livreeReelle.ts et marquages.ts) : carène rouge jusqu'à 7,3 m, filet bleu marine de 8,0 à
8,9 m, jaune jusqu'à 17,2 m puis blanc, inscription entre x = 39,5 et 133,3 m, de 10,3 à 16,16 m de haut.
Dessin relevé sur les photos libres du Mega Express et du Mega Express Two (references/03-photos-commons) :
« corsica ferries », tête de Maure, « sardinia ferries » en bas de casse, nom du navire en capitales vers l'avant.
Approximations : police Georgia Bold à la place du logotype (dessin proche, pas identique) ; place du nom.
La tête de Maure vient de app/mobile/assets/marque/tete-maure-silhouette.svg.
"""
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ICI = Path(__file__).resolve().parent.parent
TEX = ICI / "textures"
MARQUE = ICI.parents[1] / "mobile" / "assets" / "marque"

# repère de la texture (mètres, repère du modèle) : à garder identique dans construire_navire.py
X0, X1, Z0, Z1 = -15.0, 167.0, 6.0, 20.0
L_PX = 4096
PPM = L_PX / (X1 - X0)
H_PX = round((Z1 - Z0) * PPM)

JAUNE = "#FFD200"        # même valeur que peinture_jaune (objets/materiaux.py)
BLANC = "#F2F3F2"        # peinture_blanche
CARENE = "#7A2A22"       # antifouling
MARINE = "#252B6A"       # bleu marine de la charte
NOIR = "#16161A"
SERIF = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"
SANS = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def silhouette(hauteur_px):
    """Tête de Maure noire, fond et bandeau transparents (le jaune de la coque apparaît dans le bandeau)."""
    tmp = TEX / "_tete.png"
    subprocess.run(["magick", "-background", "none", "-density", "300", str(MARQUE / "tete-maure-silhouette.svg"),
                    "-trim", "+repage", str(tmp)], check=True)
    im = Image.open(tmp).convert("RGBA")
    tmp.unlink()
    noir = Image.new("RGBA", im.size, NOIR)
    noir.putalpha(im.getchannel("A"))
    return noir.resize((round(im.width * hauteur_px / im.height), hauteur_px), Image.LANCZOS)


def flanc(cote):
    im = Image.new("RGB", (L_PX, H_PX), JAUNE)
    d = ImageDraw.Draw(im)
    u = (lambda x: (x - X0) * PPM) if cote == "tribord" else (lambda x: (X1 - x) * PPM)
    v = lambda z: (Z1 - z) * PPM

    def bande(xa, xb, za, zb, couleur):
        ua, ub = sorted((u(xa), u(xb)))
        d.rectangle([ua, v(zb), ub, v(za)], fill=couleur)

    bande(X0, X1, Z0, 7.3, CARENE)               # carène, au-dessus de la flottaison (6,80 m)
    bande(X0, X1, 8.0, 8.9, MARINE)               # filet
    bande(X0, X1, 17.2, Z1, BLANC)                # haut de coque blanc

    # « corsica ferries » · tête de Maure · « sardinia ferries » : le bloc remplit la zone relevée en longueur
    XA, XB, ZA = 39.5, 133.3, 10.3
    ref = ImageFont.truetype(SERIF, 100)
    mots = ["corsica ferries", "sardinia ferries"]
    # largeur du bloc pour un corps F (en px) : textes + 2 blancs de 0,25 F + tête de 0,95 F de haut
    tete_ref = silhouette(95)
    w_ref = sum(ref.getlength(m) for m in mots) + 2 * 25 + tete_ref.width
    corps = round(100 * (XB - XA) * PPM / w_ref)
    police = ImageFont.truetype(SERIF, corps)
    tete = silhouette(round(0.95 * corps))
    blanc = 0.25 * corps
    gauche = u(XA) if cote == "tribord" else u(XB)
    ligne = v(ZA) - 0.1 * corps                    # ligne de base un peu au-dessus du bas de la zone
    d.text((gauche, ligne), mots[0], font=police, fill=MARINE, anchor="ls")
    gx = gauche + police.getlength(mots[0]) + blanc
    im.paste(tete, (round(gx), round(v(ZA) - tete.height)), tete)
    d.text((gx + tete.width + blanc, ligne), mots[1], font=police, fill=MARINE, anchor="ls")
    x_debut, x_fin = XA, XB

    # nom du navire, capitales, vers l'avant, haut de coque
    nom = ImageFont.truetype(SANS, round(1.55 * PPM))
    l_nom = nom.getlength("MEGA SERENA") / PPM
    xn = 138.0
    d.text((u(xn) if cote == "tribord" else u(xn + l_nom), v(15.2)), "MEGA SERENA", font=nom, fill=MARINE, anchor="ls")
    sortie = TEX / f"livree-{cote}.png"
    im.save(sortie, optimize=True)
    return sortie, (x_debut, x_fin), corps / PPM


def cheminee():
    """Fond transparent : la tête se pose sur le jaune de la cheminée, quel qu'il soit à l'affichage."""
    im = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    t = silhouette(440)
    im.paste(t, ((512 - t.width) // 2, 36), t)
    sortie = TEX / "tete-maure-cheminee.png"
    im.save(sortie, optimize=True)
    return sortie


if __name__ == "__main__":
    TEX.mkdir(exist_ok=True)
    for c in ("tribord", "babord"):
        f, bloc, corps = flanc(c)
        print(f.name, f"{L_PX}x{H_PX} px, {PPM:.1f} px/m, inscription de x = {bloc[0]:.1f} à {bloc[1]:.1f} m, corps {corps:.2f} m")
    print(cheminee().name)
