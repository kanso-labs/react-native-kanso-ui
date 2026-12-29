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
    # Opened at each offset, since a scroll from outside settles on iOS.
    log.write(f'== {tag}\n')
    for y in ys: tell(f'{case}?{q}&open={y}',.9); shot(f'{tag}@{y}')
def force(v): tell(f'force?rtl={v}',1.5); launch()
launch(); shot('first')
if asked==0: sys.exit('the app never asked')
near=[0,20,40,56,58,59,59.5,60,61,84,300]
for c in ('one','rtlen'): run(f'{c}-md',c,[*near,70,71,71.5,72])
run('one-lg','one',[0,20,40,60,68,69,69.5,70,71,84,300],'size=lg')
run('c1-md','c1',[0,20,40,60,62,63,64,65,66,67,68,69,70,71,71.5,72,84,300])
run('c1-lg','c1',[0,40,70,72,74,75,76,77,78,79,80,81,82,84,120],'size=lg')
run('c2-md','c2',[0,20,40,60,72,76,80,84,96,98,99,100,101,102,103,104,105,106,108,112,300])
run('two-md','two',[0,20,40,60,65,70,80,110])
for c in ('long3','longrtl','label','span'): run(f'{c}-md',c,[0,20,40,59.5,65,69,100])
run('dark','sub',[0,20,40,60,71.5,100],'size=md&scheme=dark')
force(1); force(1)
run('forced-one','one',[0,20,40,58,59.5,60,100])
run('forced-sub','sub',[0,20,40,60,71.5,100])
run('forced-long3','long3',[0,20,40,59.5,65,69,100])
run('forced-longhe','longhe3',[0,20,40,59.5,65,69,100])
force(0)
sim('ui','booted','content_size','accessibility-large'); launch()
run('large-one','one',[0,20,40,60,75,90,150]); run('large-c1','c1',[0,20,40,60,75,90,150])
print(len(os.listdir(OUT)),'files')
