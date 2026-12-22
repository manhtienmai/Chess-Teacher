import sys; sys.path.insert(0,'..'); sys.stdout.reconfigure(encoding='utf8')
from load import *
from collections import Counter
c=Counter()
def L(g): return sum(math.dist(a,b) for a,b in zip(g,g[1:]))
print('--- named highways')
W={}
for e in E:
    t=e.get('tags',{})
    if 'highway' in t and e['type']=='way':
        g=geom(e); c[t['highway']]+=1
        if t['highway'] in('primary','secondary','tertiary','trunk','motorway','residential','unclassified','motorway_link','primary_link') and min(math.hypot(*p) for p in g)<560:
            W.setdefault((t.get('name','?'),t['highway'],t.get('lanes'),t.get('width'),t.get('oneway'),t.get('layer')),[]).append((round(L(g)),g[0],g[-1],e['id']))
print(c)
for k,v in sorted(W.items(),key=lambda q:str(q[0])): 
    print(k); 
    for r in v[:14]: print('   ',r)
print('--- leisure/landuse/amenity areas')
for e in E:
    t=e.get('tags',{}); g=geom(e)
    if not g or e['type']=='node': continue
    if any(k in t for k in('leisure','landuse','amenity','natural','waterway','historic','tourism','man_made','barrier')) and 'building' not in t:
        q=cen(g)
        if math.hypot(*q)<600: 
            xs=[p[0] for p in g]; zs=[p[1] for p in g]
            print(e['type'][0],e['id'],{k:v for k,v in t.items() if k in('name','leisure','landuse','amenity','natural','waterway','historic','tourism','man_made','barrier','water','height')},'c(%.0f,%.0f)'%q,'%0.fx%.0f'%(max(xs)-min(xs),max(zs)-min(zs)),'n',len(g))
print('--- nodes')
for e in E:
    t=e.get('tags',{})
    if e['type']=='node' and t.get('natural')!='tree' and any(k in t for k in('historic','railway','tourism','man_made','entrance')) and math.hypot(*P(e))<760: print(P(e),{k:v for k,v in t.items() if k in('name','ref','historic','railway','tourism','man_made','entrance','memorial','artwork_type')})
print('trees',sum(1 for e in E if e.get('tags',{}).get('natural')=='tree'))
