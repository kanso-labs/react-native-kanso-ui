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
IMPL=('main','now')
def pair(tag,case,ys,wait=.1,**k):
    for impl in IMPL:
        show(case,impl=impl,**k)
        for y in ys: tell('to',wait,y=y); shot(f'{tag}-{impl}@{y}',case=case,y=y,k=k,impl=impl)
@step
def shrink():
    for impl in IMPL:
        for size in ('md','lg'):
            for r in range(3,(112 if size=='md' else 124),6):
                show('sub',size=size,color=1,impl=impl); tell('to',.5,y=300,hold=0); tell('set',1.3,reach=r)
                a=tell('where',.05); note(shrink=r,size=size,impl=impl,offset=a and a.get('offset')); shot(f'P1-{size}-{impl}-{r}')
    for impl in IMPL:
        for r in (33,45,51,69,87):
            show('sub',color=1,impl=impl); tell('to',.3,y=300,hold=0); tell('busy',0,block=150,total=2500); tell('set',3.5,reach=r)
            a=tell('where',.05); note(shrink=r,size='busy',impl=impl,offset=a and a.get('offset')); shot(f'P1-busy-{impl}-{r}')
    # Let go under a finger, a page that is as long as it was, and one that grows.
    show('sub',color=1); tell('to',.3,y=300,hold=0); tell('set',1,reach=900); a=tell('where',.05); note(shrink='still long',impl='now',offset=a and a.get('offset'))
    for sch in ('light','dark'):
        for impl in IMPL:
            show('sub',size='md',impl=impl,scheme=sch); tell('to',.3,y=300,hold=0); tell('set',1.3,reach=69); shot(f'Q1-{sch}-{impl}')
Y=(0,12,24,32,40,44,48,52,56,60,66,72,80,96,300)
@step
def drop():
    for impl in IMPL:
        show('sub',impl=impl,color=1,over={'c':'Shorter'}); tell('to',.3,y=300); tell('to',.3,y=0); tell('set',.6,over={'c':None})
        for y in (0,30,44,300,40,0): tell('to',y=y); shot(f'P5-{impl}@{y}')
    show('sub',color=1)
    for y in (0,30,44,300,40,0): tell('to',y=y); shot(f'P5-ref@{y}')
@step
def under():
    for c,k in (('under',{}),('heunder',{'rtl':1}),('label',{}),('label2',{})):
        for sch in (('light','dark') if c=='under' else ('light',)):
            for impl in IMPL:
                show(c,impl=impl,slow=6000,scheme=sch,**k); tell('to',.2,y=60)
                for i in range(5): shot(f'P6-{c}-{sch}-{impl}@{i}'); time.sleep(.7)
                show(c,impl=impl,slow=6000,scheme=sch,**k)
                for y in (30,40,46,50,56): tell('to',.02,y=y); shot(f'P6-{c}-{sch}-{impl}-way@{y}')
@step
def ltr():
    for size in ('md','lg'):
        for c in ('one','sub','two','long','desc','kicksub','label'): pair(f'A-{size}-{c}',c,Y,wait=.6 if c=='label' else .1,size=size,color=1)
        for c in ('helong','hetwo','he'): pair(f'A-{size}-{c}',c,Y,size=size,color=1)
        for c in ('he','helong','hetwo','long','two'): pair(f'A-{size}-rtlview-{c}',c,Y,size=size,color=1,rtl=1)
@step
def rtl():
    tell('rtl',1,on=1); a=launch(); note(isRTL=a and a['isRTL'])
    for size in ('md','lg'):
        for c in ('one','he','helong','hetwo','long','two'): pair(f'D-{size}-{c}',c,Y,size=size,color=1)
    for c in ('long','two','he','heunder'):
        for sch in ('light','dark'): pair(f'Q2-{sch}-{c}',c,(0,24,40,48,56,300),wait=.5 if c=='heunder' else .1,scheme=sch)
    tell('rtl',1,on=0); launch()
    for c in ('helong','hetwo'):
        for sch in ('light','dark'): pair(f'Q2ltr-{sch}-{c}',c,(0,24,40,48,56,300),scheme=sch)
def ends(tag,schemes):
    for size in ('md','lg'):
        for c in ('one','sub','two','long','label','under','he'):
            for rtl in (0,1):
                for sch in schemes: pair(f'{tag}-{size}-{c}-{rtl}-{sch}',c,(0,900),wait=.6 if c in ('label','under') else .1,size=size,rtl=rtl,scheme=sch)
@step
def rest(): ends('B1',('light','dark'))
@step
def scales():
    for s,ios in ((1.3,'extra-extra-extra-large'),(2.0,'accessibility-large')):
        if AND: ash(f'settings put system font_scale {s}')
        else: sh('xcrun','simctl','ui','booted','content_size',ios)
        time.sleep(1); launch(); ends(f'B{s}',('light',))
    if AND: ash('settings put system font_scale 1.0')
    else: sh('xcrun','simctl','ui','booted','content_size','large')
    launch()
if AND: ash('settings put system font_scale 1.0')
launch()
want=sys.argv[2:]
for f in STEPS:
    if want and f.__name__ not in want: continue
    t=time.time(); note(step=f.__name__)
    try: f()
    except Exception: note(error=traceback.format_exc()); traceback.print_exc()
    print(f.__name__,round(time.time()-t),'s',flush=True)
