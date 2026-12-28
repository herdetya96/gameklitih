import pickle,io,json,time,concurrent.futures as cf
from ov import *
import shapely
H=pickle.load(open('hits.pkl','rb')); t=time.time(); out=[]
def grab(a):
    k,n,g=a; f=pq.ParquetFile(io.BufferedReader(RF(B+k,n),1<<22)); T=f.read_row_group(g,columns=['id','bbox','geometry','names','class','subclass','subtype','road_surface'] if False else ['id','bbox','geometry','names','class','subtype'])
    b=T['bbox'].combine_chunks(); m=pc.and_(pc.and_(pc.less_equal(b.field('xmin'),BOX[2]),pc.greater_equal(b.field('xmax'),BOX[0])),pc.and_(pc.less_equal(b.field('ymin'),BOX[3]),pc.greater_equal(b.field('ymax'),BOX[1]))); return T.filter(m).to_pylist()
with cf.ThreadPoolExecutor(5) as ex:
    for r in ex.map(grab,[(k,n,g) for k,n,h in H for g in h]): out+=r
R=[]
for r in out:
    g=shapely.from_wkb(r['geometry']); nm=(r['names'] or {}).get('primary'); R.append(dict(id=r['id'],name=nm,cls=r['class'],sub=r['subtype'],pts=[list(p) for p in g.coords]))
json.dump(R,open('jogja.json','w')); import collections; print(len(R),round(time.time()-t),collections.Counter((r['sub'],r['cls']) for r in R).most_common(14)); N=collections.Counter(r['name'] for r in R if r['cls'] in('primary','secondary','tertiary','trunk','residential','unclassified') and r['name']); print(N.most_common(150))
