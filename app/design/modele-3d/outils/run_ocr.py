import subprocess, json, re, os
OCR="./ocr"
DECKS={ # page, x0,y0,x1,y1, préfixe
 "7":("../ga/p-2.png",250,1940,3320,2590,r"^7\d{3}$"),
 "8":("../ga/p-2.png",250,1320,3320,1960,r"^8\d{3}$"),
 "10":("../ga/p-2.png",250,40,3320,770,r"^10\d{2}$"),
 "11":("../ga/p-1.png",200,2330,3260,3050,r"^11\d{2}$"),
 "9":("../ga/p-2.png",250,760,3320,1320,r"^9\d{2}$"),
}
T,OV,UP=520,120,3
res={}
for dk,(img,x0,y0,x1,y1,pat) in DECKS.items():
    hits=[]
    x=x0
    while x<x1:
        y=y0
        while y<y1:
            w=min(T,x1-x); h=min(T,y1-y)
            tile=f"t_{dk}.png"
            subprocess.run(["magick",img,"-crop",f"{w}x{h}+{x}+{y}","+repage","-resize",f"{UP*100}%",tile],check=True)
            out=subprocess.run([OCR,tile,"0","0",str(w*UP),str(h*UP)],capture_output=True,text=True).stdout
            for line in out.splitlines():
                try: o=json.loads(line)
                except: continue
                toks=re.findall(r"\d+",o["t"].replace(" ",",")) if " " in o["t"] else re.findall(r"\d+",o["t"])
                parts=o["t"].split()
                n=len(parts)
                for i,p in enumerate(parts):
                    p=re.sub(r"\D","",p)
                    if re.match(pat,p):
                        cx=x+(o["x"]+o["w"]*(i+0.5)/n)/UP; cy=y+(o["y"]+o["h"]/2)/UP
                        hits.append((p,cx,cy,o["c"]))
            y+=T-OV
        x+=T-OV
    # fusion des doublons (tuiles qui se recouvrent)
    agg={}
    for p,cx,cy,c in hits:
        agg.setdefault(p,[]).append((cx,cy))
    clean={}
    for p,pts in agg.items():
        # garder le groupe majoritaire si un même numéro apparaît à deux endroits éloignés
        pts.sort()
        groups=[]
        for q in pts:
            for g in groups:
                if abs(g[0][0]-q[0])<25 and abs(g[0][1]-q[1])<25: g.append(q); break
            else: groups.append([q])
        g=max(groups,key=len)
        clean[p]={"x":round(sum(a for a,_ in g)/len(g),1),"y":round(sum(b for _,b in g)/len(g),1),"n":len(g),"alts":len(groups)}
    res[dk]=clean
    print(dk,len(clean),"numéros", "ambigus:",sum(1 for v in clean.values() if v["alts"]>1))
json.dump(res,open("ocr-cabines.json","w"),indent=0)
