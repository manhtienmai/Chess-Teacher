import json, math
lat0,lon0=35.65858,139.74543
mx=math.cos(math.radians(lat0))*111319.49; my=110940.0
ROT=math.radians(304)
def en(lat,lon): return ((lon-lon0)*mx,(lat-lat0)*my)   # east,north
def sc(e,n):  # scene frame relative to tower: -Z = bearing 304, +X = bearing 34
    # unit -Z: (sin304, cos304); +X: (sin34,cos34)
    x=e*math.sin(math.radians(34))+n*math.cos(math.radians(34))
    z=-(e*math.sin(ROT)+n*math.cos(ROT))
    return (round(x,1),round(z,1))
P=lambda g: sc(*en(g['lat'],g['lon']))
d=json.load(open('area.json',encoding='utf8'))
E=d['elements']
def geom(e):
    if 'geometry' in e: return [P(p) for p in e['geometry'] if p]
    if 'members' in e: return [P(p) for m in e['members'] if m.get('role')!='inner' for p in (m.get('geometry') or []) if p]
    if 'lat' in e: return [P(e)]
    return []
def cen(pts):
    xs=[p[0] for p in pts]; zs=[p[1] for p in pts]; return ((min(xs)+max(xs))/2,(min(zs)+max(zs))/2)
def obb(pts):
    # min-area bounding box: returns (w,d,angle deg of long side from +X toward -Z)
    best=None
    for i in range(0,900):
        a=math.radians(i/10); c,s=math.cos(a),math.sin(a)
        u=[p[0]*c-p[1]*s for p in pts]; v=[p[0]*s+p[1]*c for p in pts]
        w,h=max(u)-min(u),max(v)-min(v)
        if best is None or w*h<best[0]-1e-6: 
            uc,vc=(max(u)+min(u))/2,(max(v)+min(v))/2
            best=(w*h,round(w,1),round(h,1),i/10,(round(uc*c+vc*s,1),round(-uc*s+vc*c,1)))
    return best[1:]
