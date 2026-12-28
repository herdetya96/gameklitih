import io,re,sys,time,requests,pyarrow.parquet as pq,pyarrow.compute as pc,concurrent.futures as cf,pickle
B="https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"; REL="release/2026-12-16.0/theme=transportation/type=segment/"
BOX=(110.340,-7.842,110.392,-7.742)
s=requests.Session(); s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=32,max_retries=3))
class RF(io.RawIOBase):
    def __init__(f,u,n): f.u=u;f.n=n;f.p=0
    def seekable(f): return True
    def readable(f): return True
    def tell(f): return f.p
    def seek(f,o,w=0): f.p=o if w==0 else f.p+o if w==1 else f.n+o; return f.p
    def read(f,k=-1):
        if k<0:k=f.n-f.p
        if k==0 or f.p>=f.n: return b''
        r=s.get(f.u,headers={'Range':f'bytes={f.p}-{min(f.n,f.p+k)-1}'},timeout=60); r.raise_for_status(); f.p+=len(r.content); return r.content
    def readinto(f,b): d=f.read(len(b)); b[:len(d)]=d; return len(d)
def ls(p):
    o=[];t=None
    while 1:
        x=s.get(B,params={'list-type':2,'prefix':p,**({'continuation-token':t} if t else {})},timeout=40).text; o+=[(k,int(z)) for k,z in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>([^<]+)<',x)
        if not m: return o
        t=m.group(1)
def foot(a):
    k,n=a
    try:
        f=RF(B+k,n); m=pq.ParquetFile(io.BufferedReader(f,1<<20)).metadata; idx={m.schema.column(i).path:i for i in range(m.num_columns)}; hit=[]
        for g in range(m.num_row_groups):
            r=m.row_group(g); q=lambda c:r.column(idx['bbox.'+c]).statistics
            if q('xmin').min<=BOX[2] and q('xmax').max>=BOX[0] and q('ymin').min<=BOX[3] and q('ymax').max>=BOX[1]: hit.append(g)
        return k,n,hit
    except Exception as e: return k,n,str(e)[:80]
if __name__=='__main__':
    t=time.time(); L=ls(REL); print(len(L),'berkas',sum(n for _,n in L)>>30,'GB')
    with cf.ThreadPoolExecutor(16) as ex: R=list(ex.map(foot,L))
    H=[r for r in R if r[2]]; print([(k[-22:],h) for k,n,h in H][:12],round(time.time()-t)); pickle.dump(H,open('hits.pkl','wb'))
