from pathlib import Path as P
import sys, json, re
from svgelements import SVG, Shape
out={}
for deck in ["7","8","11"]:
    f=str(P(__file__).resolve().parents[2]/"docs/fournis"/f"MSE-DECK-{deck}.svg")
    svg=SVG.parse(f, reify=True)
    cab={}; esc=[]; other=[]
    for e in svg.elements():
        if isinstance(e, Shape):
            dn=e.values.get('data-name'); cls=e.values.get('class','')
            bb=e.bbox()
            if not bb: continue
            if dn and re.fullmatch(r'\d{3,4}',dn):
                x0,y0,x1,y1=bb
                if dn in cab:
                    a=cab[dn]; cab[dn]=[min(a[0],x0),min(a[1],y0),max(a[2],x1),max(a[3],y1)]
                else: cab[dn]=[x0,y0,x1,y1]
            elif 'esc' in cls or 'com' in cls or 'st17' in cls:
                esc.append({"cls":cls,"id":e.id,"bbox":[round(v,1) for v in bb]})
    out[deck]={"cabines":{k:[round(v,1) for v in b] for k,b in sorted(cab.items())},"autres":esc}
    ys=sorted(cab.items(), key=lambda kv: kv[1][1])
    print(deck, len(cab), "haut:", [k for k,_ in ys[:6]], "bas:", [k for k,_ in ys[-6:]])
    print("  autres:", esc[:12])
from pathlib import Path as P
json.dump(out, open(P(__file__).parent/"cabines-brutes.json","w"), indent=1)
