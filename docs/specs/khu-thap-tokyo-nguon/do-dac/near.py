import sys; sys.path.insert(0,'..'); sys.stdout.reconfigure(encoding='utf8')
from dem2 import *
for e in E:
    t=e.get('tags',{}); g=geom(e)
    if not g or not t: continue
    d=min(math.hypot(p[0],p[1]) for p in g)
    if d<75 and ('highway' in t or e['type']=='node') : print(e['type'][0],e['id'],{k:v for k,v in t.items() if k in('highway','name','entrance','footway','oneway','amenity','barrier','service','access','level','covered','surface')},g if len(g)<5 else (g[0],'…',g[-1],len(g)))
print('FootTown parts')
for e in E:
    t=e.get('tags',{}); g=geom(e)
    if g and ('building:part' in t or t.get('name')=='東京タワー') and math.hypot(*cen(g))<60: print(e['id'],t.get('height'),t.get('building:levels'),obb(g))
