import re,json,math
src=open('wb/db/kec/wilayah_boundaries_kec_52.sql').read()
KAB={'52.01':'Lombok Barat','52.02':'Lombok Tengah','52.03':'Lombok Timur','52.08':'Lombok Utara','52.71':'Kota Mataram'}
rows=re.findall(r"\('(52\.\d\d\.\d\d)','([^']*)',(-?[\d.]+),(-?[\d.]+),'([^']*)'\)",src)
print('rows',len(rows))
feats=[]
for kode,nama,lat,lng,path in rows:
    if kode[:5] not in KAB: continue
    g=json.loads(path)
    # normalize to list of polygons -> list of rings -> list of [lat,lng]
    def depth(x):
        d=0
        while isinstance(x,list): x=x[0]; d+=1
        return d
    dp=depth(g)
    polys=[g] if dp==3 else g if dp==4 else [[g]]
    feats.append(dict(kode=kode,nama=nama,kab=KAB[kode[:5]],lat=float(lat),lng=float(lng),polys=polys))
print('lombok kec',len(feats))
lats=[p[0] for f in feats for poly in f['polys'] for ring in poly for p in ring]
lngs=[p[1] for f in feats for poly in f['polys'] for ring in poly for p in ring]
lat0=sum(lats)/len(lats);k=math.cos(math.radians(lat0))
minx,maxx=min(lngs)*k,max(lngs)*k;miny,maxy=min(-l for l in lats),max(-l for l in lats)
W=1000;s=W/(maxx-minx);H=round((maxy-miny)*s)
P=lambda p:((p[1]*k-minx)*s,(-p[0]-miny)*s)
def dp_simplify(pts,eps):
    if len(pts)<3: return pts
    a,b=pts[0],pts[-1];mi,md=0,0
    for i in range(1,len(pts)-1):
        x,y=pts[i];dx,dy=b[0]-a[0],b[1]-a[1]
        L=math.hypot(dx,dy) or 1e-9
        d=abs(dy*x-dx*y+b[0]*a[1]-b[1]*a[0])/L
        if d>md: md,mi=d,i
    if md>eps: return dp_simplify(pts[:mi+1],eps)[:-1]+dp_simplify(pts[mi:],eps)
    return [a,b]
def area(r): return abs(sum(r[i][0]*r[i-1][1]-r[i-1][0]*r[i][1] for i in range(len(r))))/2
out=[]
for f in feats:
    ds=[];best=(0,None)
    for poly in f['polys']:
        for ri,ring in enumerate(poly):
            pts=[P(p) for p in ring];a=area(pts)
            if a<1.5: continue  # pulau sangat kecil
            q=pts[:-1] if pts[0]==pts[-1] else pts
            j=max(range(len(q)),key=lambda i:(q[i][0]-q[0][0])**2+(q[i][1]-q[0][1])**2)
            sp=dp_simplify(q[:j+1],0.9)[:-1]+dp_simplify(q[j:]+[q[0]],0.9)[:-1]
            if len(sp)<4: continue
            ds.append('M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in sp)+'Z')
            if ri==0 and a>best[0]:
                cx=sum(x for x,_ in pts)/len(pts);cy=sum(y for _,y in pts)/len(pts);best=(a,(round(cx,1),round(cy,1)))
    cx,cy=P((f['lat'],f['lng']))
    xs=[float(v.split(',')[0]) for d in ds for v in d[1:-1].split('L')];ys=[float(v.split(',')[1]) for d in ds for v in d[1:-1].split('L')]
    out.append(dict(k=f['kode'],n=f['nama'],kab=f['kab'],c=[round(cx,1),round(cy,1)],b=[round(min(xs)),round(min(ys)),round(max(xs)),round(max(ys))],d=''.join(ds)))
geo=dict(w=W,h=H,kec=out,src='Batas kecamatan: cahyadsn/wilayah_boundaries (MIT), Kepmendagri 2025')
js=json.dumps(geo,separators=(',',':'),ensure_ascii=False)
open('lombok_geo.json','w').write(js);print('W,H',W,H,'bytes',len(js))
print(sorted((f['kab'],f['n']) for f in out))
