import sys; sys.path.insert(0,'..'); sys.stdout.reconfigure(encoding='utf8')
from dem2 import *
import re
O=lambda x,z:(z,-x); h=lambda x,z:round(elev(*O(x,z))-3,1)
M={}
ids={'FootTown':'foot','大殿':'daiden','安国殿':'ankoku','三解脱門':'sanmon','鐘楼堂':'bell','経蔵':'kyozo','増上寺会館':'kaikan','光摂殿':'kosho','慈雲閣':'jiun','黒門':'kuromon','台徳院惣門':'taitoku','鋳抜門':'inuki','西向聖観音':'nishimuki','有章院二天門':'niten','大門':'daimon','東京プリンスH':'prince','パークタワー':'parktower','機械振興会館':'kikai','如意輪観音堂':'nyoirin','タワー前交番':'koban','渋沢ビル':'shibusawa','32芝公園ビル':'shiba32','明徳幼稚園':'meitoku','三康図書館':'sanko','熊野神社':'kumano'}
tall={'sanmon':19.2,'ankoku':14.9,'bell':10.3,'kyozo':13.9,'kosho':35.3,'jiun':16.5,'kuromon':8.2,'taitoku':11.6,'daimon':8.1,'prince':46.9,'parktower':105.6,'kikai':25.1,'meitoku':14.6,'sanko':14.6}
vi={'foot':'FootTown','daiden':'Đại Điện','ankoku':'An Quốc Điện','sanmon':'Tam quan','bell':'Tháp chuông','kyozo':'Kinh tàng','kaikan':'Hội quán','kosho':'Quang Nhiếp Điện','jiun':'Từ Vân Các','kuromon':'Cổng đen','taitoku':'Cổng Đài Đức Viện','inuki':'Cổng lăng Tokugawa','nishimuki':'Quan Âm hướng tây','niten':'Nhị Thiên Môn','daimon':'Cổng Đại Môn','prince':'Tokyo Prince Hotel','parktower':'Park Tower','kikai':'Kikai Shinkō Kaikan','nyoirin':'Điện Quan Âm Như Ý Luân','koban':'Bốt cảnh sát','shibusawa':'Tòa Shibusawa','shiba32':'Tòa 32 Shibakōen','meitoku':'Nhà trẻ Meitoku','sanko':'Thư viện Sankō','kumano':'Đền Kumano'}
for l in open('../table.txt',encoding='utf8',errors='replace').read().split('--- v')[0].splitlines():
    c=[x.strip() for x in l.split('|')]
    if len(c)==6 and c[0] in ids:
        i=ids[c[0]]; x,z=map(float,c[1].split(',')); d,w=map(float,c[2].split('×')); M[i]={'name':vi[i],'x':x,'z':z,'w':d,'d':w,'rot':float(c[3])}
        if i in tall: M[i]['h']=tall[i]
print('thiếu', set(ids.values())-set(M))
R={'tower':('Tokyo Tower-dōri',[(-133,71),(-63.8,56.5),(205.2,29)]),'drop':('Bến đỗ trước tháp',[(-63.8,56.5),(-62,27.9),(-61.4,13.2)]),'slope':('Dốc một chiều',[(-61.4,13.2),(-114.1,-103.9),(-154.3,-135)]),'back':('Đường cạnh chùa',[(-146.6,40.6),(-414,176.9)])}
ST={'plaza':('sân tháp',-75,32,34,None),'garage':('bãi xe ngầm',-117.5,-82.5,23,13),'prince':('sườn công viên Prince',-439,-23,50,6),'kosho-a':('Quang Nhiếp Điện A',-376,28,29,None),'kosho-b':('Quang Nhiếp Điện B',-371,37,29,None),'kosho-c':('Quang Nhiếp Điện C',-327,30,24,None),'daiden':('cạnh Đại Điện',-316,53,25,None)}
H={'sân trước tháp':(0,38),'mép Tokyo Tower-dōri':(0,50),'bãi xe sau tháp':(60,0),'đỉnh vách Momiji':(-75,-31),'đáy khe Momiji':(-104,-31),'ngã ba dưới tháp':(-133,71),'Iwaida-dōri':(-157,-40),'ngã tư 東京タワー下':(-154,-135),'sân sau Đại Điện':(-262,25),'sân Đại Điện':(-325,60),'tam quan':(-424,110),'Hibiya-dōri':(-446,120),'cổng Đại Môn':(-633,217),'cửa ga A4':(-573,-160),'gò Maruyama':(-415,-215),'bãi cỏ lớn':(-425,-85),'bãi cỏ tròn':(-285,-128),'hồ Benten':(-500,-225),'sân chùa':(-395,95),'hàng Địa Tạng nam':(-280,108),'hàng Địa Tạng bắc':(-212,74),'đường cạnh Prince':(-280,110),'phố Đại Môn':(-535,165),'trước Tokyo Prince':(-235,100)}
route=[]
P=[(-b,a) for a,b in json.load(open('../route.json'))]
for a,b in zip(P,P[1:]):
    n=max(1,round(math.dist(a,b)/32)); route+= [(round(a[0]+(b[0]-a[0])*i/n),round(a[1]+(b[1]-a[1])*i/n)) for i in range(n)]
route.append(tuple(round(v) for v in P[-1]))
route+=[(-425,-85),(-285,-128),(-415,-215),(-520,-210),(-600,196),(-480,140),(-120,-45),(-112,-85),(-150,-60),(-130,160),(60,-40),(90,50)]
b=json.load(open('E:/Chess-Teacher/tools/tower/baseline.json',encoding='utf8')) if len(sys.argv)>1 else None
words='tk-takushi tk-shingo tk-bento tk-tawa tk-basutei tk-omamori tk-oto tk-kazaguruma tk-deguchi tk-momiji tk-koinobori tk-omiyage tk-erebeta tk-tenbodai tk-mado tk-biru'.split()
views='v-street v-temple v-jizo v-tunnel v-lawn v-pond v-exit v-koi v-momiji v-fuji v-below v-deck v-floor'.split()
idl=['word:'+w for w in words]+['view:'+v for v in views]+['npc:aoi','npc:haruto','gate:g-up','gate:g-down','gate:g-1f','gate:g-2f','travel:travel']
out={'note':'Số đo thật rút trực tiếp từ OSM, PLATEAU, GSI DEM5A (docs/specs/khu-thap-tokyo.md mục 4), không đi qua tệp nướng. Trục: +Z = 34°, +X = 304°, y = mực nước biển − 3 m.','source':'© OpenStreetMap contributors (ODbL); 国土地理院 標高タイル; 国土交通省 PLATEAU','tolerance':{'centre':1.5,'angle':2,'road':2,'heightRms':0.5,'heightMax':1.5,'tall':2,'stair':3},
 'marks':M,'roads':{k:{'name':n,'at':a} for k,(n,a) in R.items()},'stairs':{k:({'name':n,'x':x,'z':z,'steps':s}|({'tolerance':t} if t else {})) for k,(n,x,z,s,t) in ST.items()},'heights':{k:[*p,h(*p)] for k,p in H.items()},'route':route,'ids':sorted(idl)}
s=json.dumps(out,ensure_ascii=False,indent=1); s=re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)(?:,\s+(-?[\d.]+))?\s+\]',lambda m:'['+', '.join(v for v in m.groups() if v is not None)+']',s); s=re.sub(r'\{\n\s+"name"([^{}\[\]]*)\}',lambda m:'{ "name"'+re.sub(r'\s*\n\s*',' ',m[1])+'}',s)
open('E:/Chess-Teacher/tools/tower/reference.json','w',encoding='utf8',newline='\n').write(s+'\n'); print(len(M),len(route)); print({k:v for k,v in out['heights'].items()})
