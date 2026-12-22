import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); sys.stdout.reconfigure(encoding='utf8')
from load import *
T={}
for tx in (29103,29104):
    for ty in (12905,12906):
        T[tx,ty]=[[float(v) if v!='e' else None for v in l.split(',')] for l in open(f'dem/dem5a-{tx}-{ty}.txt') if l.strip()]
n=2**15
def px(lat,lon): return ((lon+180)/360*n, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
a34=math.radians(34); r304=math.radians(304)
def inv(x,z):
    e=x*math.sin(a34)-z*math.sin(r304); nn=x*math.cos(a34)-z*math.cos(r304)
    return lat0+nn/my, lon0+e/mx
def raw(ix,iy):
    t=T.get((ix//256,iy//256)); 
    return t[iy%256][ix%256] if t else None
def elev(x,z):
    X,Y=px(*inv(x,z)); X=X*256-.5; Y=Y*256-.5; i,j=int(X),int(Y); u,v=X-i,Y-j
    q=[raw(i,j),raw(i+1,j),raw(i,j+1),raw(i+1,j+1)]
    if None in q: 
        q=[w for w in q if w is not None]; return sum(q)/len(q) if q else None
    return q[0]*(1-u)*(1-v)+q[1]*u*(1-v)+q[2]*(1-u)*v+q[3]*u*v
