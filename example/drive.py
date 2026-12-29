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
    a=tell('show',.6,case=case,**k); a=tell('to',.1,y=k.get('open',0)) if not k.get('open') else a; note(show=case,k=k,ack=a); return a
def sweep(tag,case,step=4,near=True,extra=(),**k):
    a=show(case,**k); s=(a or {}).get('seen') or {}; w=s.get('way'); head=(s.get('given') or {}).get('head',72)
    ys=set(range(0,int(head)+12,step))|{300}|set(extra)
    if w and near: ys|={round(w['dock']+i/D,3) for i in range(-6,7)}
    for y in sorted(ys): tell('to',.08,y=y); shot(f'{tag}@{y}',case=case,y=y,k=k)
STEPS=[]
def step(f): STEPS.append(f); return f
@step
def travel():
    for size in ('md','lg'):
        for c in ('one','sub','two','three','kicksub','long','desc','icon'): sweep(f'A-{size}-{c}',c,size=size,color=1,step=2 if AND else 4)
        sweep(f'A-{size}-rtlstyle-he','he',size=size,color=1,rtl=1); sweep(f'A-{size}-rtlstyle-helong','helong',size=size,color=1,rtl=1)
@step
def rest():
    for size in ('md','lg'):
        for c in ('one','noback','sub','kicksub','two','three','long','label','icon','link'):
            for rtl in (0,1):
                for sch in ('light','dark'):
                    if sch=='dark' and rtl: continue
                    for impl in ('now','main'):
                        show(c,size=size,rtl=rtl,scheme=sch,impl=impl)
                        for y in (0,300):
                            tell('to',.45 if c=='label' else .1,y=y); shot(f'B-{size}-{c}-{rtl}-{sch}-{impl}@{y}',y=y)
@step
def fades():
    for size in ('md','lg'):
        for c,k in (('shorter',{}),('center',{}),('long',{'bg':'rgba(200,220,255,0.5)'}),('label',{'bg':'rgba(200,220,255,0.5)'})):
            for impl in ('now','main'):
                show(c,size=size,impl=impl,**k)
                for y in range(0,90,8): tell('to',.5 if c=='label' else .08,y=y); shot(f'C-{size}-{c}-{impl}@{y}',y=y)
@step
def states():
    for size in ('md','lg'):
        show('sub',size=size,color=1); tell('to',y=40); shot(f'E-{size}-words@40a'); a=tell('set',.5,over={'h':'A headline that is long enough for two'}); note(words=a); shot(f'E-{size}-words@40b')
        for y in (44,60,300,60,0,40): tell('to',y=y); shot(f'E-{size}-words-after@{y}-{n}')
        show('one',size=size,color=1); tell('to',y=40); tell('set',.5,over={'k':'Kicker','s':'Supporting line'}); shot(f'E-{size}-appear@40')
        for y in (50,60,70,300): tell('to',y=y); shot(f'E-{size}-appear@{y}')
        for r in range(3,115,6):
            show('sub',size=size,color=1); tell('to',y=300); tell('set',1.0,reach=r); shot(f'E-{size}-shorter-{r}')
            if AND and r%12==3:
                show('sub',size=size,color=1,reach=None); tell('set',.5,reach=r); ash('input swipe 500 1800 500 600 250'); time.sleep(1); shot(f'E-{size}-after-{r}')
        show('sub',size=size,color=1,open=40); shot(f'E-{size}-open@40'); show('sub',size=size,color=1,open=300); shot(f'E-{size}-open@300'); tell('to',y=40); shot(f'E-{size}-open300@40')
@step
def android_states():
    if not AND: return
    show('sub',color=1); tell('to',y=40); shot('F-bg@40a'); ash('input keyevent HOME'); time.sleep(2); ash(f'am start -n {APP}/.MainActivity'); time.sleep(1.5); shot('F-bg@40b')
    show('two',color=1); tell('to',y=40); ash('wm user-rotation lock 1'); time.sleep(2.5); shot('F-rot@40',full=True)
    for y in (44,60,80,300,40,0): tell('to',y=y); shot(f'F-rot-after@{y}',full=True)
    ash('wm user-rotation lock 0'); time.sleep(2)
    for refresh in (0,1):
        show('sub',color=1,refresh=refresh); p=subprocess.Popen(['adb','shell','input swipe 500 700 500 1700 2500'])
        for i in range(5): time.sleep(.3); shot(f'F-pull{refresh}-{i}',full=True)
        p.wait(); time.sleep(.3); shot(f'F-pull{refresh}-end',full=True)
    ash('wm size 2000x1200; wm density 240'); launch()
    for c in ('noback','sub','two'):
        for k in ({},{'max':600}):
            for impl in ('now','main'):
                show(c,impl=impl,color=1,**k)
                for y in (0,20,40,46,49,300): tell('to',y=y); shot(f'F-tablet-{c}-{len(k)}-{impl}@{y}',full=True)
    ash('wm size reset; wm density reset'); launch()
@step
def tree():
    if not AND: return
    for c in ('sub','two'):
        for impl in ('now','main'):
            a=show(c,impl=impl); w=((a or {}).get('seen') or {}).get('way') or {'dock':50}
            for y in (0,30,round(w['dock']-1.2),round(w['dock']+18),300):
                tell('to',.6,y=y); ash('uiautomator dump /sdcard/d.xml'); open(f'{OUT}/T-{c}-{impl}@{y}.xml','w').write(ash('cat /sdcard/d.xml')); shot(f'T-{c}-{impl}@{y}')
    a=show('link'); top=(a or {}).get('top',0)
    for y in (0,20,30,40,46,49,60,300):
        tell('to',.4,y=y); note(tap=y)
        x,yy=(200,int((top+max(28,84-y))*D)); ash(f'input tap {x} {yy}'); time.sleep(.4)
@step
def realrtl():
    tell('rtl',1,on=1); a=launch(); note(isRTL=a and a['isRTL'])
    for c in ('he','helong','long','two','label'): sweep(f'D-{c}',c,color=1,step=6,near=c=='he')
    for c in ('he','helong','two'):
        for impl in ('now','main'):
            show(c,impl=impl)
            for y in (0,300): tell('to',y=y); shot(f'D-rest-{c}-{impl}@{y}',y=y)
    tell('rtl',1,on=0); launch()
@step
def scales():
    for s,ios in ((1.3,'extra-extra-extra-large'),(2.0,'accessibility-large')):
        if AND: ash(f'settings put system font_scale {s}')
        else: sh('xcrun','simctl','ui','booted','content_size',ios)
        time.sleep(1); launch()
        for size in ('md','lg'):
            for c in ('one','sub','two'): sweep(f'S{s}-{size}-{c}',c,size=size,color=1,step=8)
            for c in ('one','sub','two','long'):
                for rtl in (0,1):
                    for impl in ('now','main'):
                        show(c,size=size,impl=impl,rtl=rtl)
                        for y in (0,300): tell('to',y=y); shot(f'B{s}-{size}-{c}-{rtl}-light-{impl}@{y}',y=y)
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
    slow=[('input swipe 270 900 270 750 3000',100,.8),('input swipe 270 700 270 860 3000',0,.8)]
    fast=[('input swipe 270 900 270 500 90',300,1.5),('input swipe 270 500 270 1000 90',0,1.8)]
    let=[('input swipe 270 900 270 855 400',50,1.2),('input swipe 270 900 270 870 300',100,1.2),('input swipe 270 700 270 730 300',0,1.2)]
    for c in ('one','sub','two','label','label2'):
        for busy in (0,2500):
            video(f'{c}-slow-{busy}',c,busy,slow); video(f'{c}-fast-{busy}',c,busy,fast)
    video('sub-settle-0','sub',0,let)
    if AND: ash('wm size reset; wm density reset'); time.sleep(1); launch()
@step
def reduced():
    if AND:
        for s in ('transition','window'): ash(f'settings put global {s}_animation_scale 0')
        ash('settings put global animator_duration_scale 0')
    else: sh('xcrun','simctl','spawn','booted','defaults','write','com.apple.Accessibility','ReduceMotionEnabled','-bool','true')
    a=launch(); note(reduced=a and a['reduced'])
    for c in ('one','sub','two','label'):
        for impl in ('now','main'):
            show(c,impl=impl)
            for y in range(0,90,8): tell('to',y=y); shot(f'R-{c}-{impl}@{y}',y=y)
if AND: ash('settings put system font_scale 1.0')
launch()
want=sys.argv[2:]
for f in STEPS:
    if want and f.__name__ not in want: continue
    t=time.time(); note(step=f.__name__)
    try: f()
    except Exception: note(error=traceback.format_exc()); traceback.print_exc()
    print(f.__name__,round(time.time()-t),'s',flush=True)
