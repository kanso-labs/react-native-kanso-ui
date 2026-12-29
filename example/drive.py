"""Tells the app on the simulator what to show, and takes its picture."""
import json,os,subprocess,sys,threading,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
OUT='shots'; os.makedirs(OUT,exist_ok=True); APP='org.kansolabs.travel'
said='';n=0;asked=0;log=open(f'{OUT}/log.txt','w')
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        global asked; asked=time.time(); b=said.encode(); self.send_response(200); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        log.write(self.rfile.read(int(self.headers['Content-Length'])).decode()+'\n'); log.flush(); self.send_response(200); self.send_header('Content-Length','0'); self.end_headers()
    def log_message(self,*a): pass
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1',8123),H).serve_forever,daemon=True).start()
def sim(*a): return subprocess.run(['xcrun','simctl',*a],capture_output=True,text=True)
def tell(path,wait):
    global said,n; n+=1; said=f'{n} {path}'; time.sleep(wait)
def shot(name): sim('io','booted','screenshot','--type=png',f'{OUT}/{name}.png')
def launch():
    sim('terminate','booted',APP); sim('launch','booted',APP); s=time.time()
    while asked<s and time.time()-s<60: time.sleep(.3)
    print('asked after',round(time.time()-s,1),flush=True); time.sleep(2)
def run(tag,case,ys,q='size=md'):
    log.write(f'== {tag}\n'); tell(f'{case}?{q}',1.3)
    for y in ys: tell(f'to?y={y}&animated=0',.45); shot(f'{tag}@{y}')
launch(); shot('first')
if asked==0: sys.exit('the app never asked')
near=[0,20,40,56,58,59,59.5,60,61,64,66,68,70,71,71.5,72,76,84,300]
for c in ('one','c1','rtlen','rtl'): run(f'{c}-md',c,near)
for c in ('one','c1'): run(f'{c}-lg',c,[0,20,40,60,66,68,69,69.5,70,71,74,76,78,80,81,82,84,90,300],'size=lg')
run('c2-md','c2',[0,20,40,60,72,76,80,84,96,98,100,102,104,106,108,112,300])
for c in ('two','long','label','sub','span','collapsed'): run(f'{c}-md',c,[0,20,40,60,70,84,300])
run('dark','sub',[0,20,40,60,71.5,100],'size=md&scheme=dark')
run('open','sub',[],'size=md&open=40'); shot('open@40')
run('over','sub',[-60,-20,0])
def video(tag,q,steps):
    tell(f'c1?{q}',1.5); p=subprocess.Popen(['xcrun','simctl','io','booted','recordVideo','--codec=h264','--force',f'{OUT}/{tag}.mp4']); time.sleep(2)
    for s,w in steps: tell(s,w)
    p.send_signal(2); p.wait(30)
step=[('to?y=100&animated=1',1.5),('to?y=0&animated=1',1.5)]
video('idle','size=md',step); video('busy','size=md&busy=200',[(s,w+1) for s,w in step])
for size in ('extra-extra-extra-large','accessibility-large'):
    sim('ui','booted','content_size',size); launch()
    for c in ('one','two','c1'): run(f'{size}-{c}',c,[0,30,60,75,90,120,300])
sim('ui','booted','content_size','large')
sim('spawn','booted','defaults','write','com.apple.Accessibility','ReduceMotionEnabled','-bool','true'); launch()
run('reduced','sub',[0,25,40,72])
print(len(os.listdir(OUT)),'files')
