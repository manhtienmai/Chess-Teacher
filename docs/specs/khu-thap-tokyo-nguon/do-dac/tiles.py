import json, math, sys, urllib.request, os
from urllib.parse import urljoin
B=(139.7385,35.6525,139.7560,35.6645)
SETS={
 'b1':'https://assets.cms.plateau.reearth.io/assets/71/15d8f0-c4e1-4866-8df4-e66cac71c248/13103_minato-ku_pref_2025_citygml_1_op_bldg_3dtiles_13103_minato-ku_lod1/tileset.json',
 'b2':'https://assets.cms.plateau.reearth.io/assets/c7/1aabcb-eb54-4cfe-9b75-3a6458c9d29e/13103_minato-ku_pref_2025_citygml_1_op_bldg_3dtiles_13103_minato-ku_lod2_no_texture/tileset.json',
 'b3':'https://assets.cms.plateau.reearth.io/assets/cb/a78f63-b217-4460-8f0c-b329c840ed2b/13103_minato-ku_pref_2025_citygml_1_op_bldg_3dtiles_13103_minato-ku_lod3_no_texture/tileset.json',
 'v1':'https://assets.cms.plateau.reearth.io/assets/30/04412f-52aa-4cac-ae61-e8cc6cb87aed/13103_minato-ku_pref_2025_citygml_1_op_veg_SolitaryVegetationObject_3dtiles_lod1/tileset.json',
 'v3':'https://assets.cms.plateau.reearth.io/assets/8f/9d2891-8d53-44ef-8bf2-419cb3f09100/13103_minato-ku_pref_2025_citygml_1_op_veg_SolitaryVegetationObject_3dtiles_lod3/tileset.json',
}
def get(u,head=False):
    r=urllib.request.Request(u,headers={'User-Agent':'map-build-script/1.0'},method='HEAD' if head else 'GET')
    return urllib.request.urlopen(r,timeout=60)
def region(t):
    v=t['boundingVolume']
    if 'region' in v: w,s,e,n=[math.degrees(a) for a in v['region'][:4]]; return w,s,e,n
    return None
out={}
for k in sys.argv[1:]:
    base=SETS[k]; root=json.load(get(base)); found=[]
    def walk(t,base,ge=None):
        r=region(t)
        if r and (r[2]<B[0] or r[0]>B[2] or r[3]<B[1] or r[1]>B[3]): return
        c=t.get('content') or {}; u=c.get('uri') or c.get('url')
        if u:
            u=urljoin(base,u)
            if u.endswith('.json'):
                j=json.load(get(u)); walk(j['root'],u)
            else: found.append((t.get('geometricError'),r,u,len(t.get('children',[]))))
        for ch in t.get('children',[]): walk(ch,base)
    walk(root['root'],base); out[k]=found
    print(k,root.get('asset'),root.get('extensionsUsed'),'tiles',len(found))
    tot=0
    for g,r,u,n in found:
        try: s=int(get(u,True).headers.get('Content-Length') or 0)
        except Exception as e: s=-1
        tot+=max(s,0); print('  ge',g,'kids',n,s, u.split('/')[-4:], [round(x,4) for x in r] if r else None)
    print('  total MB',tot/1e6)
json.dump(out,open('tiles_%s.json'%'_'.join(sys.argv[1:]),'w'))
