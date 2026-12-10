"""Nettoie cabines-ga.json : positions aberrantes recalées, profondeur par rangée (médiane), bornage au bordé."""
import json, statistics as st
d=json.load(open("cabines-ga.json"))
svg=json.load(open("/Users/med/Developer/university/hackathon2k26/app/design/plan-navire/cabines-brutes.json"))
DEMI=14.25   # demi-largeur des ponts 7-11 mesurée sur le plan (539 px / 18,93 / 2)
out=[]
for dk,cabs in d.items():
    byn={int(c["numero"]):c for c in cabs}
    sv=svg[dk]["cabines"]
    def cen(n): b=sv[str(n)]; return ((b[0]+b[2])/2,(b[1]+b[3])/2)
    # 1. positions interpolées incohérentes -> repli sur le voisin SVG mesuré
    for n,c in byn.items():
        if c["source"]=="ocr": continue
        voisins=[byn[m]["x"] for m in (n-1,n+1) if m in byn and byn[m]["source"]=="ocr"]
        if not (-12<c["x"]<160) or (voisins and min(abs(v-c["x"]) for v in voisins)>6):
            if str(n) not in sv: c["x"]=None; continue
            ok=[m for m in byn if byn[m]["source"]=="ocr" and str(m) in sv]
            m=min(ok,key=lambda m:(cen(m)[0]-cen(n)[0])**2+(cen(m)[1]-cen(n)[1])**2)
            c["x"]=round(byn[m]["x"]-(cen(n)[1]-cen(m)[1])*0.08,2)
            c["y"]=round(byn[m]["y"]-(cen(n)[0]-cen(m)[0])*0.10,2)
            c["source"]="svg-relatif"
    cabs=[c for c in byn.values() if c["x"] is not None]
    # 2. rangées par position transversale du numéro
    cabs.sort(key=lambda c:c["y"])
    rangs=[]
    for c in cabs:
        if rangs and abs(c["y"]-rangs[-1][-1]["y"])<0.9: rangs[-1].append(c)
        else: rangs.append([c])
    for r in rangs:
        hauts=[c["y_haut"]-c["y"] for c in r if c["source"]=="ocr" and 0.3<c["y_haut"]-c["y"]<4.5]
        bas=[c["y"]-c["y_bas"] for c in r if c["source"]=="ocr" and 0.3<c["y"]-c["y_bas"]<4.5]
        h=st.median(hauts) if hauts else 1.2; b=st.median(bas) if bas else 2.6
        if h+b<2.2: b=2.2-h
        for c in r:
            c["y_haut"]=round(min(c["y"]+h, DEMI),2); c["y_bas"]=round(max(c["y"]-b,-DEMI),2)
            c["l"]=round(min(max(c["l"],2.1),3.2),2)
    out+=cabs
json.dump(out,open("cabines-ga-propres.json","w"),indent=0)
import collections
print(collections.Counter((c["pont"],c["source"]) for c in out))
print("profondeurs", sorted({round(c["y_haut"]-c["y_bas"],1) for c in out}))
