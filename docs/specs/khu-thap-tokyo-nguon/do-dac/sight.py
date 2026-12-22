import sys; sys.path.insert(0,'..')
from dem2 import *
pl=json.load(open('../bld.json',encoding='utf8'))
B=[]
for e in E:
    t=e.get('tags',{})
    if 'building' in t and e['type'] in('way','relation'):
        g=geom(e)
        if len(g)<4: continue
        c=cen(g)
        if math.hypot(*c)<45 or not(-480<c[0]<560 and -330<c[1]<860): continue
        o=obb(g); cc=o[3]
        q=min(pl,key=lambda b:math.hypot(b['x']-cc[0],b['z']-cc[1])); top=q['top'] if math.hypot(q['x']-cc[0],q['z']-cc[1])<20 else (elev(*cc) or 5)+10
        B.append((g,top,t.get('name',''),cc))
def hit(p,g):
    # khoảng cách lớn nhất dọc tia p->(0,0) cắt đa giác
    r=[]; dx,dz=-p[0],-p[1]
    for a,b in zip(g,g[1:]):
        ex,ez=b[0]-a[0],b[1]-a[1]; d=dx*ez-dz*ex
        if abs(d)<1e-9: continue
        t=((a[0]-p[0])*ez-(a[1]-p[1])*ex)/d; u=((a[0]-p[0])*dz-(a[1]-p[1])*dx)/d
        if 0<=u<=1 and 0<t<1: r.append(t)
    return r
S={'A4 cửa ga Shibakoen':(-160,573),'A3':(-100,584),'Đại Môn (大門)':(222,645),'Giữa phố Đại Môn':(165,535),'Vạch qua đường trước tam quan':(120,452),'Sân chùa, sau tam quan':(95,395),'Sân chùa, trước Đại Điện':(62,332),'Hàng Địa Tạng đầu nam':(108,280),'Hàng Địa Tạng giữa':(92,245),'Hàng Địa Tạng đầu bắc':(74,212),'Bãi cỏ lớn Prince':(-85,425),'Bãi cỏ tròn':(-128,285),'Đỉnh gò Maruyama':(-215,412),'Hồ Benten đầu bắc':(-235,480),'Hồ Benten đầu nam':(-185,543),'Chân thác Momiji':(-45,120),'Vỉa hè 祝田通り trước Momiji':(-30,150),'Dốc cạnh bãi xe ngầm':(-85,112),'Ngã tư 東京タワー下':(-135,154),'Ngã ba 東京タワー通り':(71,133),'Trước Tokyo Prince':(100,235),'Nhị Thiên Môn':(304,340),'4号地 bạch quả':(395,250),'A1 Onarimon':(327,328),'Công viên bên 祝田通り (十時体地蔵)':(153,81),'Cầu bộ hành/ngã tư Akabane':(-330,190)}
for k,p in S.items():
    ey=(elev(*p) or 5)+1.6; L=math.hypot(*p); worst=(-1,None)
    for g,top,n,cc in B:
        for t in hit(p,g):
            if t*L<3: continue
            s=(top-ey)/(t*L)
            if s>worst[0]: worst=(s,(n or '?',round(top,1),round(t*L)))
    for i in range(2,100): # địa hình
        t=i/100*0.93; h=elev(p[0]*(1-t),p[1]*(1-t)); s=((h or 0)-ey)/(t*L)
        if s>worst[0]: worst=(s,('đất',round(h,1),round(t*L)))
    low=ey+worst[0]*L-18.5; b=math.degrees(math.atan2(-p[0],p[1]))
    print('%-34s %4.0f m  thấy từ %5.0f m trở lên  góc ngước ngọn %2.0f°  che bởi %s'%(k,L,max(0,low),math.degrees(math.atan2(18.5+333-ey,L)),worst[1]))
def ang(p,a): return math.degrees(math.atan2(a[0]-p[0],-(a[1]-p[1])))
for n,p,a in [('Đại Môn → tam quan',(222,645),(110,424)),('tam quan → Đại Điện',(95,395),(38,286))]: print(n,'tháp lệch',round(ang(p,(0,0))-ang(p,a),1),'° sang phải')
