"""Textures de la livrée Corsica Ferries du Mega Serena (coque et cheminée).

    uv run -q --with pillow python outils/livree.py

Écrit dans textures/ :
- livree-tribord.png, livree-babord.png : flanc de coque, projection de côté (u le long du navire, v en hauteur) ;
  tribord : gauche de l'image = arrière ; bâbord : gauche de l'image = avant (le texte se lit dans le bon sens des
  deux côtés) ;
- tete-maure-cheminee.png : tête de Maure sur fond jaune, posée de chaque côté de la cheminée.

Relevé sur les photos libres du Mega Express et du Mega Express Two (references/03-photos-commons) : coque jaune,
filet bleu marine au-dessus de la flottaison, bande marine en haut de la coque, « corsica ferries », tête de Maure,
« sardinia ferries » en bas de casse sur la moitié arrière, nom du navire en capitales vers l'avant.
Approximations : police Georgia Bold à la place du logotype (dessin proche, pas identique), positions et tailles
proportionnées d'après les photos d'un navire voisin (le Mega Serena n'a pas été photographié).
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

    bande(X0, 118.0, 7.35, 7.85, MARINE)          # filet au-dessus de la flottaison (6,80 m)
    bande(X0, X1, 19.35, Z1, MARINE)               # bande haute, sous la superstructure blanche

    # « corsica ferries » · tête de Maure · « sardinia ferries » : bloc qui commence à x = 2 m côté arrière
    police = ImageFont.truetype(SERIF, round(3.6 * PPM))
    asc = police.getbbox("f")[1]                   # haut des ascendantes, relatif à l'origine du texte
    mots = ["corsica ferries", "sardinia ferries"]
    larg = [police.getlength(m) for m in mots]
    tete = silhouette(round(3.5 * PPM))
    blanc = 0.9 * PPM
    total = larg[0] + blanc + tete.width + blanc + larg[1]
    x_debut, x_fin = 2.0, 2.0 + total / PPM
    gauche = u(x_debut) if cote == "tribord" else u(x_fin)
    ligne = v(10.2)                                # ligne de base à 10,2 m
    haut_texte = ligne - police.getbbox("x")[3] + asc
    d.text((gauche, ligne), mots[0], font=police, fill=MARINE, anchor="ls")
    gx = gauche + larg[0] + blanc
    im.paste(tete, (round(gx), round(ligne - tete.height + 0.35 * PPM)), tete)
    d.text((gx + tete.width + blanc, ligne), mots[1], font=police, fill=MARINE, anchor="ls")

    # nom du navire, capitales, vers l'avant, haut de coque
    nom = ImageFont.truetype(SANS, round(1.55 * PPM))
    l_nom = nom.getlength("MEGA SERENA") / PPM
    xn = 100.0
    d.text((u(xn) if cote == "tribord" else u(xn + l_nom), v(16.4)), "MEGA SERENA", font=nom, fill=MARINE, anchor="ls")
    sortie = TEX / f"livree-{cote}.png"
    im.save(sortie, optimize=True)
    return sortie, (x_debut, x_fin), haut_texte


def cheminee():
    im = Image.new("RGB", (512, 512), JAUNE)
    t = silhouette(440)
    im.paste(t, ((512 - t.width) // 2, 36), t)
    sortie = TEX / "tete-maure-cheminee.png"
    im.save(sortie, optimize=True)
    return sortie


if __name__ == "__main__":
    TEX.mkdir(exist_ok=True)
    for c in ("tribord", "babord"):
        f, bloc, _ = flanc(c)
        print(f.name, f"{L_PX}x{H_PX} px, {PPM:.1f} px/m, inscription de x = {bloc[0]:.1f} à {bloc[1]:.1f} m")
    print(cheminee().name)
