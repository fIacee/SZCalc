"""Local-only HTTP server. No pip packages or installed tools required."""
import argparse
import http.client
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import runpy
import socket
import tempfile
import threading
import time
import urllib.request
import webbrowser
import zipfile

ROOT=Path(__file__).resolve().parent
PUBLIC=(ROOT/'public').resolve()
FILES=set('index.html app.js share.js config.js engine.js calculation.js theme.js worker.js database.js style.css mark.svg data.json'.split())
MIME={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8',
      'json':'application/json; charset=utf-8','png':'image/png','svg':'image/svg+xml'}
HOST='127.0.0.1'
LOCK=threading.Lock()
HEADERS={'User-Agent':'SZCalc/1.0'}
LIMIT=240*1024*1024

def latest():
    req=urllib.request.Request('https://api.github.com/repos/oarer/sc-db/commits/main',
        headers={**HEADERS,'Accept':'application/vnd.github.sha'})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req,timeout=8) as response:
                sha=response.read(128).decode('ascii').strip()
            if not re.fullmatch('[a-f0-9]{40}',sha):raise ValueError('Bad SHA')
            return sha
        except OSError:
            if attempt:raise

def convert(archive,sha):
    if len(archive.infolist())>60000 or sum(i.file_size for i in archive.infolist())>1024**3:
        raise ValueError('Archive size limit')
    runpy.run_path(str(ROOT/'prepare.py'),init_globals={'archive':archive,'revision':sha})

def first_start():
    bundle=ROOT/'catalog.zip'
    if (PUBLIC/'data.json').is_file() or not bundle.is_file():return
    print('Подготовка локальной базы…',flush=True)
    with zipfile.ZipFile(bundle) as archive:
        sha=archive.read('version.txt').decode('ascii').strip()
        if not re.fullmatch('[a-f0-9]{40}',sha):raise ValueError('Invalid catalogue version')
        convert(archive,sha)

def download(request,tmp):
    with urllib.request.urlopen(request,timeout=120) as response:
        deadline=time.monotonic()+300
        while part:=response.read(256*1024):
            if tmp.tell()+len(part)>LIMIT or time.monotonic()>deadline:raise TimeoutError()
            tmp.write(part)

def update():
    sha=latest()
    path=PUBLIC/'data.json'
    if path.exists() and json.loads(path.read_bytes()).get('rev')==sha[:7]:
        return {'rev':sha[:7],'changed':False}
    request=urllib.request.Request('https://codeload.github.com/oarer/sc-db/zip/'+sha,headers=HEADERS)
    with tempfile.TemporaryFile() as tmp:
        try:
            download(request,tmp)
        except (TimeoutError,ConnectionError,http.client.IncompleteRead):
            tmp.seek(0)
            tmp.truncate()
            download(request,tmp)
        with zipfile.ZipFile(tmp) as archive:
            if archive.comment!=sha.encode('ascii'):raise ValueError('Unexpected archive version')
            convert(archive,sha)
    return {'rev':sha[:7],'changed':True}

class LocalServer(ThreadingHTTPServer):
    allow_reuse_address=False
    def server_bind(self):
        if os.name=='nt':
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()

class Handler(BaseHTTPRequestHandler):
    timeout=15
    def log_message(self,*args):pass
    def reply(self,code,content=b'',mime='text/plain'):
        self.send_response(code)
        self.send_header('X-SZCalc','1')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Cache-Control','no-cache')
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(content)))
        self.end_headers()
        if self.command!='HEAD':self.wfile.write(content)

    def local(self):
        return self.headers.get('Host') in (HOST+':'+str(self.server.server_port),'localhost:'+str(self.server.server_port))

    def do_GET(self):
        if not self.local():return self.reply(403)
        target=self.path.split('?')[0]
        if target=='/':target='/index.html'
        name=target[1:]
        if not target.startswith('/') or not (name in FILES or re.fullmatch(r'icons/[\w/-]+\.png',name)):
            return self.reply(404)
        try:
            path=(PUBLIC/name).resolve()
            if PUBLIC not in path.parents:return self.reply(403)
            content=path.read_bytes()
        except OSError:return self.reply(404)
        self.reply(200,content,MIME[path.suffix[1:]])
    do_HEAD=do_GET

    def do_POST(self):
        if (not self.local() or self.path!='/api/update' or self.headers.get('Origin')!='http://'+self.headers['Host']
            or self.headers.get('X-SZCalc-Update')!='1' or self.headers.get('Transfer-Encoding')
            or self.headers.get('Content-Length','0')!='0'):
            return self.reply(403)
        status=200
        if not LOCK.acquire(False):
            result={'message':'Обновление уже выполняется в другом окне.'}
            status=409
        else:
            try:result=update()
            except Exception as e:
                print('Ошибка обновления:',type(e).__name__,str(e)[:160])
                status=502
                result={'message':'Проверьте интернет и доступ к GitHub. Повторите попытку.' if isinstance(e,OSError)
                        else 'Не удалось проверить новую версию. Предыдущий каталог сохранён.'}
            finally:LOCK.release()
        self.reply(status,json.dumps(result).encode(),MIME['json'])

def main():
    os.chdir(ROOT)
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-open',action='store_true')
    parser.add_argument('--port',type=int,default=47831)
    args=parser.parse_args()
    url='http://'+HOST+':'+str(args.port)+'/'
    try:server=LocalServer((HOST,args.port),Handler)
    except OSError:
        conn=http.client.HTTPConnection(HOST,args.port,timeout=3)
        conn.request('HEAD','/')
        if conn.getresponse().getheader('X-SZCalc')!='1':raise
        if not args.no_open:webbrowser.open_new_tab(url)
        return
    try:first_start()
    except Exception as e:print('Не удалось подготовить локальный каталог:',e)
    print('SZCalc ·',url,'· Ctrl+C для остановки',flush=True)
    if not args.no_open:
        if os.name=='nt':os.startfile(url)
        else:webbrowser.open_new_tab(url)
    with server:
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
