import sys; sys.path.insert(0,'..')
from dem2 import *
import numpy as np
from PIL import Image, ImageDraw, ImageFont
# Hệ trục game mới: x = -z_cũ, z = x_cũ ; -Z = 214°, +Z = 34° (đông bắc)
X0,X1,Z0,Z1=-720,190,-330,430; S=1.75; W,H=int((X1-X0)*S),int((Z1-Z0)*S)
N=lambda p:(-p[1],p[0]); O=lambda x,z:(z,-x)
st=5; gx=np.arange(X0,X1+st,st); gz=np.arange(Z0,Z1+st,st)
G=np.array([[elev(*O(float(x),float(z))) or 3 for x in gx] for z in gz])
a=np.asarray(Image.fromarray(np.uint8(np.clip((G-1)/27*255,0,255))).resize((W,H),Image.BICUBIC)).astype(float)/255
im=Image.fromarray((np.array([226,234,218])+(np.array([216,178,130])-np.array([226,234,218]))*a[...,None]).astype('uint8')); dr=ImageDraw.Draw(im,'RGBA')
q=lambda p:((p[0]-X0)*S,(p[1]-Z0)*S); g2=lambda e:[N(p) for p in geom(e)]
for k,v,c in [('landuse','cemetery',(150,150,160,150)),('amenity','grave_yard',(150,150,160,150)),('landuse','forest',(104,156,84,130)),('natural','wood',(104,156,84,130)),('leisure','park',(130,190,110,110)),('landuse','grass',(150,200,110,150)),('natural','water',(80,145,210,230)),('amenity','parking',(192,192,192,160))]:
    for e in E:
        if e.get('tags',{}).get(k)==v and e['type']=='way' and len(g2(e))>2: dr.polygon([q(p) for p in g2(e)],fill=c)
for lv in range(3,32,2):
    for i in range(len(gz)-1):
        for j in range(len(gx)-1):
            c=[(gx[j],gz[i],G[i,j]),(gx[j+1],gz[i],G[i,j+1]),(gx[j+1],gz[i+1],G[i+1,j+1]),(gx[j],gz[i+1],G[i+1,j])]; pts=[]
            for (x0,z0,a0),(x1,z1,b0) in zip(c,c[1:]+c[:1]):
                if (a0-lv)*(b0-lv)<0: t=(lv-a0)/(b0-a0); pts.append((x0+(x1-x0)*t,z0+(z1-z0)*t))
            if len(pts)>=2: dr.line([q(pts[0]),q(pts[1])],fill=(140,95,50,90),width=1)
w={'trunk':16,'primary':14,'secondary':16,'tertiary':8,'unclassified':6,'residential':5,'service':3.5,'pedestrian':3}
for e in E:
    h=e.get('tags',{}).get('highway'); g=geom(e)
    if h in w and len(g)>1: dr.line([q(N(p)) for p in g],fill=(128,128,136,235),width=int(w[h]*S),joint='curve')
for e in E:
    h=e.get('tags',{}).get('highway'); g=geom(e)
    if h in('footway','path') and len(g)>1: dr.line([q(N(p)) for p in g],fill=(238,160,80,200),width=2)
for e in E:
    t=e.get('tags',{}); g=geom(e)
    if 'building' in t and len(g)>2: c=cen(g); red=(-120<c[0]<330 and 190<c[1]<660) and (t.get('historic') or t['building'] in('shrine','roof') or any(s in t.get('name','') for s in('殿','堂','門','蔵','地蔵','観','会館')) and '増上寺会館'!=t.get('name')); dr.polygon([q(N(p)) for p in g],fill=(178,64,50,240) if red else (108,121,148,235),outline=(45,48,66,255))
B=json.load(open('../bound.json')); pts=[q(N(p)) for p in B]; dr.line(pts+[pts[0],pts[1]],fill=(200,20,60,255),width=5,joint='curve')
R=json.load(open('../route.json')); dr.line([q(N(p)) for p in R],fill=(20,90,220,255),width=6,joint='curve')
F=lambda s,b=True:ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib.ttf' if b else 'segoeui.ttf'),s)
for k,(x,z) in {'THÁP TOKYO':(-2,0),'Đại Điện':(-286,30),'An Quốc Điện':(-262,74),'Tam quan':(-428,100),'Tháp chuông':(-372,122),'Kinh tàng':(-419,10),'Khe Momiji':(-95,-22),'Tokyo Prince':(-172,170),'Park Tower':(-320,-207),'Gò Maruyama':(-415,-232),'Hồ Benten':(-530,-235),'Bãi cỏ lớn':(-440,-72),'Bãi cỏ tròn':(-283,-125),'Cổng Đại Môn':(-633,217),'Lăng Tokugawa':(-205,40),'Hàng Địa Tạng':(-250,128),'Ga Shibakōen A4':(-585,-172),'Ga Onarimon A1':(-330,345),'Hibiya-dōri':(-520,-20),'Iwaida-dōri':(-160,-75),'Tokyo Tower-dōri':(60,50),'Phố Đại Môn':(-560,196),'Sakurada-dōri':(60,-160)}.items(): dr.text(q((x,z)),k,font=F(19),fill=(20,20,30,255),stroke_width=4,stroke_fill=(255,255,255,235),anchor='mm')
V={1:(-535,165),2:(-395,95),3:(-280,108),4:(-235,100),5:(-425,-85),6:(-400,-58),7:(-112,-85),8:(0,40),9:(-120,-45)}
for k,p in V.items(): a=q(p); dr.ellipse([a[0]-15,a[1]-15,a[0]+15,a[1]+15],fill=(250,200,30,255),outline=(60,40,0,255),width=2); dr.text(a,str(k),font=F(19),fill=(30,20,0,255),anchor='mm')
for v in range(-700,191,100): dr.line([q((v,Z0)),q((v,Z1))],fill=(0,0,0,36)); dr.text(q((v+3,Z1-14)),f'x {v}',font=F(15,False),fill=(0,0,0,255))
for v in range(-300,431,100): dr.line([q((X0,v)),q((X1,v))],fill=(0,0,0,36)); dr.text(q((X0+3,v)),f'z {v}',font=F(15,False),fill=(0,0,0,255))
# mũi tên bắc: -Z là 214°, nên bắc (0°) quay 146° theo chiều kim đồng hồ từ hướng lên
cx,cy=W-70,90; an=math.radians(0-214); ux,uy=math.sin(an),-math.cos(an); dr.ellipse([cx-52,cy-52,cx+52,cy+52],fill=(255,255,255,225),outline=(0,0,0,255)); dr.line([cx-ux*34,cy-uy*34,cx+ux*34,cy+uy*34],fill=(200,20,40,255),width=6); dr.ellipse([cx+ux*34-7,cy+uy*34-7,cx+ux*34+7,cy+uy*34+7],fill=(200,20,40,255)); dr.text((cx+ux*16+14,cy+uy*16-12),'B',font=F(18),fill=(0,0,0,255))
dr.rectangle([10,10,560,96],fill=(255,255,255,225),outline=(0,0,0,255)); dr.line([22,32,62,32],fill=(200,20,60,255),width=5); dr.text((72,20),'Ranh giới đi lại (0,2 km²)',font=F(17,False),fill=(0,0,0,255)); dr.line([22,56,62,56],fill=(20,90,220,255),width=6); dr.text((72,44),'Tuyến chính ga → chùa → tháp, 793 m',font=F(17,False),fill=(0,0,0,255)); dr.ellipse([33,68,53,88],fill=(250,200,30,255),outline=(60,40,0,255)); dr.text((72,68),'Điểm ngắm cảnh (số trong mục 6 của spec)',font=F(17,False),fill=(0,0,0,255))
dr.rectangle([W-560,H-52,W,H],fill=(255,255,255,235)); dr.text((W-8,H-38),'© OpenStreetMap contributors (ODbL). Địa hình: GSI Nhật Bản, đã xử lý',font=F(14,False),fill=(0,0,0,255),anchor='rm'); dr.text((W-8,H-15),'出典：国土地理院ウェブサイト（標高タイルを加工して作成）',font=ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc',13),fill=(0,0,0,255),anchor='rm')
im=im.convert('P',palette=Image.ADAPTIVE,colors=200); im.save('E:/Chess-Teacher/docs/specs/khu-thap-tokyo-ban-do.png',optimize=True); print(im.size)
