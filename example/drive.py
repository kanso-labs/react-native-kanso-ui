import json,os,subprocess,sys,threading,time,traceback,io
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import numpy as np
from PIL import Image
P=sys.argv[1]; AND=P=='android'; APP='org.kansolabs.probe'
OUT='out'; os.makedirs(OUT,exist_ok=True); rec=open(f'{OUT}/rec.jsonl','w')
cmd={'n':0,'op':'none'};acks={};n=0;asked=0;T0=time.time()
def note(**k): rec.write(json.dumps({'t':round(time.time()-T0,1),**k})+'\n'); rec.flush()
class H(BaseHTTPRequestHandler):
    def do_GET(s):
        global asked; asked=time.time(); b=json.dumps(cmd).encode(); s.send_response(200); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_POST(s):
        d=json.loads(s.rfile.read(int(s.headers['Content-Length'])))
        if s.path=='/ack': acks[d['n']]=d
        else: note(log=d)
        s.send_response(200); s.send_header('Content-Length','0'); s.end_headers()
    def log_message(*a): pass
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1',8123),H).serve_forever,daemon=True).start()
def sh(*a,**k): return subprocess.run(a,capture_output=True,**k)
def adb(*a): return sh('adb',*a)
def ash(c): return adb('shell',c).stdout.decode(errors='replace')
def tell(op,wait=.12,limit=8,**k):
    global cmd,n; n+=1; me=n; cmd={'n':me,'op':op,**k}; t=time.time()
    while me not in acks and time.time()-t<limit: time.sleep(.01)
    time.sleep(wait); return acks.get(me)
def grab():
    if AND:
        b=adb('exec-out','screencap').stdout; w,h=np.frombuffer(b[:8],'<u4'); return Image.frombytes('RGBA',(int(w),int(h)),b[len(b)-int(w)*int(h)*4:]).convert('RGB')
    sh('xcrun','simctl','io','booted','screenshot','--type=png','/tmp/s.png'); return Image.open('/tmp/s.png').convert('RGB')
D=2.625 if AND else 3
def shot(tag,full=False,**k):
    if time.time()-T0>105*60: note(error='out of time'); print('out of time'); os._exit(0)
    im=grab()
    if not full: im=im.crop((0,0,im.width,int(260*D)))
    f=tag.replace('/','_')+'.png'; im.save(f'{OUT}/{f}'); note(shot=tag,f=f,**k)
def launch():
    global asked
    if AND: ash(f'am force-stop {APP}'); adb('reverse','tcp:8123','tcp:8123'); ash(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1')
    else: sh('xcrun','simctl','terminate','booted',APP); sh('xcrun','simctl','launch','booted',APP)
    t=time.time(); asked=0
    while asked<t and time.time()-t<90: time.sleep(.2)
    print('up',round(time.time()-t,1),flush=True); time.sleep(1.5); return tell('show',case='one')
def show(case,**k):
    a=tell('show',.6,case=case,**k); a=tell('to',.1,y=k.get('open',0),free=k.get('free',0)) if not k.get('open') else a; note(show=case,k=k,ack=a); return a
def sweep(tag,case,step=4,near=True,extra=(),**k):
    a=show(case,**k); s=(a or {}).get('seen') or {}; w=s.get('way'); head=(s.get('given') or {}).get('head',72)
    ys=set(range(0,int(head)+12,step))|{300}|set(extra)
    if w and near: ys|={round(w['dock']+i/D,3) for i in range(-6,7)}
    for y in sorted(ys): tell('to',.08,y=y); shot(f'{tag}@{y}',case=case,y=y,k=k)
STEPS=[]
def step(f): STEPS.append(f); return f

def pairs(tag,case,ys,wait=.1,**k):
    for impl in ('now','main'):
        show(case,impl=impl,**k)
        for y in ys: tell('to',wait,y=y); shot(f'{tag}-{impl}@{y}',y=y)
def rest_at(tag,parts,wait,start=300,impl='now',size='md',case='sub',during=None,**k):
    show(case,impl=impl,size=size,color=1,free=1,**k); tell('to',.3,y=start,free=1); tell('seq',0,parts=parts)
    if during: during()
    time.sleep(wait); a=tell('none',0); t=(a or {}).get('trace'); note(rest=tag,impl=impl,size=size,trace=t); shot(f'G-{tag}-{size}-{impl}')
P0=lambda r,at=0,**k:{'at':at,'set':{'reach':r},**k}
@step
def shorter():
    for impl in ('now','main'):
        for size in ('md','lg'):
            for r in range(3,130 if size=='lg' else 117,6): rest_at(f'r{r}',[P0(r)],1.1,impl=impl,size=size)
    for impl in ('now','main'):
        for r in (33,45,51,69,87): rest_at(f'busy{r}',[P0(r,block=2500)],4.2,impl=impl)
        for r in (51,87): rest_at(f'busy300-{r}',[P0(r,block=300)],2,impl=impl)
        rest_at('twice80-60-100',[P0(80),P0(60,100)],2,impl=impl); rest_at('twice80-60-400',[P0(80),P0(60,400)],2,impl=impl); rest_at('twice80-60-1200',[P0(80),P0(60,1200)],3,impl=impl)
        rest_at('twice80-30-100',[P0(80),P0(30,100)],2,impl=impl); rest_at('twice80-30-1200',[P0(80),P0(30,1200)],3,impl=impl); rest_at('shortlong',[P0(60),P0(900,60)],2,impl=impl)
        rest_at('long1500-900',[P0(900)],1.5,impl=impl); rest_at('long1500-200',[P0(200)],1.5,impl=impl); rest_at('fits',[P0(-40)],1.5,impl=impl)
        rest_at('mid40-900',[P0(900)],1.5,start=40,impl=impl); rest_at('mid60-70',[P0(70)],1.5,start=60,impl=impl); rest_at('at95-70',[P0(70)],1.5,start=95,impl=impl)
        rest_at('gone',[P0(70),{'at':40,'set':{'case':'one','reach':1500}}],2,impl=impl)
        if AND:
            for r in (69,33): rest_at(f'fling{r}',[P0(r,420)],3,impl=impl,during=lambda: ash('input swipe 500 1800 500 900 120'))
            rest_at('finger69',[P0(69,900)],2.5,impl=impl,during=lambda: ash('input swipe 500 1500 500 1300 2500'))
        else:
            for r in (69,33): rest_at(f'moving{r}',[P0(r,150)],2.5,impl=impl,during=lambda: tell('to',0,y=1200,animated=1))
@step
def foreign():
    for size in ('md','lg'):
        for c,rtl in (('long',1),('two',1),('one',1),('sub',1),('helong',0),('hetwo',0),('he',0)): pairs(f'H-{size}-{c}-{rtl}',c,[*range(0,114,6),300],size=size,color=1,rtl=rtl)
        for c,rtl in (('one',1),('he',0)): sweep(f'I-{size}-{c}-{rtl}',c,step=12,size=size,color=1,rtl=rtl)
    for c in ('m1','m2','m3','m4','m5','m6','m7','m8'):
        for rtl in (0,1):
            show(c,size='md',color=0 if c=='m7' else 1,rtl=rtl)
            for y in (0,24,48,66,300): tell('to',y=y); shot(f'M-{c}-{rtl}@{y}')
            a=tell('none',0); note(mixed=c,rtl=rtl,rl=((((a or {}).get('seen') or {}).get('ends') or {}).get('large') or {}).get('isRightToLeft'),way=((a or {}).get('seen') or {}).get('way') is not None)
CASES=(('one',0),('one',1),('noback',0),('sub',0),('kicksub',0),('two',0),('three',0),('long',0),('label',0),('label',1),('label2',0),('shorter',0),('center',0),('he',1),('helong',1),('hetwo',1),('link',0),('two',1),('long',1))
@step
def wide():
    for rtl,hs in ((1,('Headline and more to','Headline and more tex','Headline and more text')),(0,('כותרת ראשית ועוד קצת מילים','כותרת ראשית ועוד קצת מיל'))):
        for i,h in enumerate(hs):
            for y in ('md','lg'): pairs(f'N-{y}-{i}-{rtl}','long',[*range(0,114,6),300],size=y,color=1,rtl=rtl,over={'h':h})
@step
def rest():
    for size in ('md','lg'):
        for c,rtl in CASES:
            for sch in ('light','dark'): pairs(f'B-{size}-{c}-{rtl}-{sch}',c,(0,300),.45 if 'label' in c else .12,size=size,rtl=rtl,scheme=sch)
@step
def travel():
    for size in ('md','lg'):
        ys=[*range(0,114,7),62,300]
        for c,rtl in (('one',0),('sub',0),('two',0),('three',0),('long',0),('kicksub',0),('icon',0),('one',1),('he',1),('helong',1),('hetwo',1),('shorter',0),('shorter',1),('center',0)): pairs(f'C-{size}-{c}-{rtl}',c,sorted(ys),size=size,rtl=rtl)
        for c in ('long','two','one'): pairs(f'C-{size}-sheer{c}-0',c,sorted(ys),size=size,bg='rgba(200,220,255,0.5)')
        for c in ('label','label2'): pairs(f'C-{size}-{c}-0',c,sorted(ys),.45,size=size)
        pairs(f'C-{size}-sheerlabel-0','label',sorted(ys),.45,size=size,bg='rgba(200,220,255,0.5)')
@step
def drop():
    ys=[*range(0,84,7),300]
    for at in (0,30,300):
        for impl in ('now','main'):
            show('shorter',impl=impl); tell('to',.2,y=at); tell('set',.4,over={'c':None})
            for y in ([0] if at else [])+ys: tell('to',.1,y=y)if 1 else 0; shot(f'K-{at}-{impl}@{y}')
    show('shorterplain')
    for y in ys: tell('to',.1,y=y); shot(f'K-plain@{y}')
@step
def realrtl():
    tell('rtl',1,on=1); a=launch(); note(isRTL=a and a['isRTL'])
    for c in ('long','two','one','he','helong','hetwo','sub'):
        for size in ('md','lg'): pairs(f'D-{size}-{c}',c,[*range(0,114,6),300],size=size,color=1)
    for size in ('md','lg'):
        for c in ('one','he'): sweep(f'DI-{size}-{c}',c,step=12,size=size,color=1)
        for c in ('one','he','helong','label','shorter','sub'):
            for sch in ('light','dark'): pairs(f'BD-{size}-{c}-{sch}',c,(0,300),.45 if c=='label' else .12,size=size,scheme=sch)
    tell('rtl',1,on=0); launch()
@step
def scales():
    for s,ios in ((1.3,'extra-extra-extra-large'),(2.0,'accessibility-large')):
        if AND: ash(f'settings put system font_scale {s}')
        else: sh('xcrun','simctl','ui','booted','content_size',ios)
        time.sleep(1); launch()
        for size in ('md','lg'):
            for c,rtl in (('one',0),('sub',0),('two',0),('long',0),('label',0),('one',1),('he',1),('helong',1)):
                for sch in ('light','dark'): pairs(f'B{s}-{size}-{c}-{rtl}-{sch}',c,(0,900),.45 if c=='label' else .12,size=size,rtl=rtl,scheme=sch)
            sweep(f'S{s}-{size}-one','one',step=24,size=size,color=1)
    if AND: ash('settings put system font_scale 1.0')
    else: sh('xcrun','simctl','ui','booted','content_size','large')
    launch()
def video(tag,case,busy,gestures,**k):
    show(case,color=1,**k)
    if AND: p=subprocess.Popen(['adb','shell','screenrecord --bit-rate 24000000 --time-limit 16 /sdcard/v.mp4'])
    else: p=subprocess.Popen(['xcrun','simctl','io','booted','recordVideo','--codec=h264','--force',f'{OUT}/V-{tag}.mp4'])
    time.sleep(1.5)
    if busy: tell('busy',.6,block=busy,total=11000)
    for g in gestures:
        if AND: ash(g[0])
        elif not busy: tell('to',y=g[1],animated=1)
        time.sleep(g[2])
    if AND: p.wait(); adb('pull','/sdcard/v.mp4',f'{OUT}/V-{tag}.mp4')
    else: p.send_signal(2); p.wait(30)
    time.sleep(3 if busy else .3); note(video=tag)
@step
def videos():
    if AND: ash('wm size 540x1200; wm density 210'); time.sleep(1); launch()
    fast=[('input swipe 270 900 270 500 90',300,1.8),('input swipe 270 500 270 1000 90',0,1.8)]*2
    for impl in ('now','main'):
        for c in ('label2','label'): video(f'{c}-fast-{impl}',c,0,fast,impl=impl,free=1)
    if AND: ash('wm size reset; wm density reset'); time.sleep(1); launch()
@step
def reduced():
    if AND:
        for s in ('transition','window'): ash(f'settings put global {s}_animation_scale 0')
        ash('settings put global animator_duration_scale 0')
    else: sh('xcrun','simctl','spawn','booted','defaults','write','com.apple.Accessibility','ReduceMotionEnabled','-bool','true')
    a=launch(); note(reduced=a and a['reduced'])
    for impl in ('now','main'):
        for r in (33,69): rest_at(f'reduced{r}',[P0(r)],1.5,impl=impl)
    for c in ('one','sub','two','label'): pairs(f'R-{c}',c,range(0,90,12))
if AND: ash('settings put system font_scale 1.0')
launch()
want=sys.argv[2:]
for f in STEPS:
    if want and f.__name__ not in want: continue
    t=time.time(); note(step=f.__name__)
    try: f()
    except Exception: note(error=traceback.format_exc()); traceback.print_exc()
    print(f.__name__,round(time.time()-t),'s',flush=True)
