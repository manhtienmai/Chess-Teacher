import sys,io,contextlib; sys.path.insert(0,'..')
src=open('../sight.py',encoding='utf8').read().split("S={'A4")[0]; exec(src.replace("import sys; sys.path.insert(0,'..')\n",""))
O=lambda x,z:(z,-x)
def low(p):
    ey=(elev(*p) or 5)+1.6; L=math.hypot(*p); s0=-1; by=None
    for g,top,n,cc in B:
        for t in hit(p,g):
            if t*L>=3 and (top-ey)/(t*L)>s0: s0=(top-ey)/(t*L); by=n or '?'
    for i in range(2,100):
        t=i/100*0.93; s=((elev(p[0]*(1-t),p[1]*(1-t)) or 0)-ey)/(t*L)
        if s>s0: s0=s; by='đất'
    return max(0,round(ey+s0*L-18.5)),by,round(L),round(math.degrees(math.atan2(351.5-ey,L)))
for n,p in {'1 Đại Môn':(-535,165),'1b':(-600,196),'1c':(-575,178),'2 sân chùa':(-395,95),'2b':(-400,105),'3 Địa Tạng':(-280,108),'4 cạnh Prince':(-235,100),'4b đường cạnh Prince':(-240,122),'5 bãi cỏ':(-425,-85),'6 vũng nước':(-400,-58),'6b':(-410,-110),'7 thang bãi xe':(-112,-85),'9 Momiji':(-120,-45),'Trước tam quan, bên kia Hibiya':(-470,140),'Trước tam quan 2':(-466,150),'ga A4':(-573,-160),'ga A3':(-584,-100)}.items(): print(n,p,'y',round(elev(*O(*p))-3,1),'thấy từ/che bởi/cách/ngước',low(O(*p)))
