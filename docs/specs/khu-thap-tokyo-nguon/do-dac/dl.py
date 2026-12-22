import json,sys,os,urllib.request
from concurrent.futures import ThreadPoolExecutor
out=json.load(open(sys.argv[1]))
for k,L in out.items():
    os.makedirs('t_'+k,exist_ok=True)
    def one(e):
        g,r,u,n=e; f='t_%s/%s'%(k,u.split('/')[-1])
        if os.path.exists(f): return 0
        req=urllib.request.Request(u,headers={'User-Agent':'map-build-script/1.0'}); b=urllib.request.urlopen(req,timeout=120).read(); open(f,'wb').write(b); return len(b)
    leaf=[e for e in L if e[3]==0]
    with ThreadPoolExecutor(6) as ex: print(k,len(L),'leaf',len(leaf),sum(ex.map(one,leaf))/1e6,'MB')
