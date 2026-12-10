"""OCR (px) -> cabines en mètres, avec interpolation des numéros manquants et cloisons détectées."""
import json, re
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
S=18.93
CAL={ # page, X0 (couple 0, px), Ycl (axe, px)
 "7":("../ga/p-2.png",492,2234),
 "8":("../ga/p-2.png",492,1631),
 "11":("../ga/p-1.png",490,2667),
}
ATTENDU={"7":219,"8":180,"11":42}
ocr=json.load(open("ocr-cabines.json"))
pages={}
out={}
for dk,(img,X0,YC) in CAL.items():
    if img not in pages: pages[img]=np.asarray(Image.open(img).convert("L"))
    im=pages[img]
    pts={int(k):(v["x"],v["y"],"ocr") for k,v in ocr[dk].items()}
    # numéros attendus : plages par centaine, du min au max observés
    svg=json.load(open("/Users/med/Developer/university/hackathon2k26/app/design/plan-navire/cabines-brutes.json"))
    allnums={int(k) for k in svg[dk]["cabines"]}
    hors=set(pts)-allnums
    # interpolation : voisins détectés de la même rangée (|dy| < 12 px)
    manq=sorted(allnums-set(pts))
    for it in range(3):
        for n in list(manq):
            cand=[]
            for a,b in ((n-1,n+1),(n-1,n-2),(n+1,n+2)):
                if a in pts and b in pts and abs(pts[a][1]-pts[b][1])<12:
                    (xa,ya,_),(xb,yb,_)=pts[a],pts[b]
                    if (a,b)==(n-1,n+1): cand.append(((xa+xb)/2,(ya+yb)/2))
                    elif (a,b)==(n-1,n-2): cand.append((2*xa-xb,2*ya-yb))
                    else: cand.append((2*xa-xb,2*ya-yb))
            if cand:
                pts[n]=(cand[0][0],cand[0][1],"interpole"); manq.remove(n)
    # repli : position relative tirée du SVG schématique, ancrée sur le voisin SVG le plus proche déjà placé
    sv=svg[dk]["cabines"]
    def c(b): return ((b[0]+b[2])/2,(b[1]+b[3])/2)
    for n in list(manq):
        cn=c(sv[str(n)])
        best=min((m for m in pts if str(m) in sv and pts[m][2]=="ocr"), key=lambda m:(c(sv[str(m)])[0]-cn[0])**2+(c(sv[str(m)])[1]-cn[1])**2)
        cm=c(sv[str(best)]); bx,by,_=pts[best]
        pts[n]=(bx-(cn[1]-cm[1])*0.08*S, by+(cn[0]-cm[0])*0.10*S, "svg-relatif"); manq.remove(n)
    cab=[]
    for n,(x,y,src) in sorted(pts.items()):
        # pas horizontal : voisin le plus proche dans la rangée
        voisins=[abs(pts[m][0]-x) for m in pts if m!=n and abs(pts[m][1]-y)<12 and 20<abs(pts[m][0]-x)<90]
        pas=min(voisins) if voisins else 46
        # cloisons haut/bas : premier trait continu sur 70 % de la largeur
        half=int(pas*0.35); xi,yi=int(x),int(y)
        def scan(sign):
            for d in range(12,140):
                yy=yi+sign*d
                seg=im[yy,xi-half:xi+half]
                if seg.size and (seg<130).mean()>0.7: return d
            return 40
        up,dn=scan(-1),scan(1)
        cab.append({"numero":str(n),"pont":int(dk),"source":src,"checkin":n in allnums,
                    "x":round((x-X0)/S,2),"y":round((YC-y)/S,2),
                    "l":round(pas/S,2),"y_haut":round((YC-(y-up))/S,2),"y_bas":round((YC-(y+dn))/S,2)})
    out[dk]=cab
    print(dk,"cabines",len(cab),"/",ATTENDU[dk],"ocr",sum(c["source"]=="ocr" for c in cab),"manquantes",manq[:30],"hors check-in",sorted(hors)[:20])
json.dump(out,open("cabines-ga.json","w"),indent=0)
