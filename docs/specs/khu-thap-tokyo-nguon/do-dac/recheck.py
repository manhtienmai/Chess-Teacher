import sys; sys.path.insert(0,'..'); sys.stdout.reconfigure(encoding='utf8')
from dem2 import *
pl=json.load(open('../bld.json',encoding='utf8')); by={e['id']:e for e in E}
def inside(p,g):
    r=False
    for a,b in zip(g,g[1:]+g[:1]):
        if (a[1]>p[1])!=(b[1]>p[1]) and p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]: r=not r
    return r
print('chiều cao: các khối PLATEAU có tâm nằm trong móng OSM')
for i,n in {751591140:'大殿',30515970:'安国殿',30516556:'三解脱門',36810736:'会館',30516382:'光摂殿',411383314:'大門',30519438:'東京プリンス',150858358:'機械振興会館',87439168:'パークタワー',36930488:'幼稚園',313825516:'図書館'}.items():
    g=geom(by[i]); c=cen(g); y=elev(*c); q=[b for b in pl if inside((b['x'],b['z']),g)]
    print(n,'đất',round(y,1),[(round(b['base'],1),round(b['top'],1),b['h']) for b in q][:5])
daiden=[b['top'] for b in pl if inside((b['x'],b['z']),geom(by[751591140]))]
O=lambda x,z:(z,-x)
g=geom(by[751591140])
for top in (17.3,25,30):
    for name,p in {'sân chùa':(-395,95),'trước Đại Điện':(-332,62)}.items():
        p=O(*p); ey=elev(*p)+1.6; L=math.hypot(*p); r=[]
        for a,b in zip(g,g[1:]):
            dx,dz=-p[0],-p[1]; ex,ez=b[0]-a[0],b[1]-a[1]; d=dx*ez-dz*ex
            if abs(d)<1e-9: continue
            t=((a[0]-p[0])*ez-(a[1]-p[1])*ex)/d; u=((a[0]-p[0])*dz-(a[1]-p[1])*dx)/d
            if 0<=u<=1 and 0<t<1: r.append(t)
        print(name,'mái giả định',top,'cắt Đại Điện' if r else 'không chạm Đại Điện', round(ey+(top-ey)/min(r)-18.5) if r else '')
print('cây có loài, trong khu chơi (toạ độ mới)')
from collections import Counter
c=Counter(); near={}
for e in E:
    t=e.get('tags',{})
    if t.get('natural')=='tree':
        p=geom(e)[0]; x,z=-p[1],p[0]
        if -662<x<108 and -268<z<350:
            k=t.get('species') or t.get('taxon') or t.get('genus') or t.get('species:ja') or t.get('name') or t.get('leaf_type') or '?'; c[k]+=1
            near.setdefault(k,[]).append((round(x),round(z)))
for k,n in c.most_common(12): print(n,k,near[k][:7])
