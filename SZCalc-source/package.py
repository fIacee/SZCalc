"""Build the portable Windows release and a separate source archive."""
from pathlib import Path
import hashlib, io, json, os, re, shutil, tempfile, urllib.request, zipfile
import server

ROOT=server.ROOT
CACHE=ROOT/'dist'
PYTHON='https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip'
SHA256='52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964'

def cached(name,url):
    path=CACHE/name
    if not path.exists():
        temp=path.with_suffix('.partial')
        with urllib.request.urlopen(url,timeout=120) as response,temp.open('wb') as out:
            shutil.copyfileobj(response,out)
        temp.replace(path)
    return path

def catalog(upstream):
    rev=upstream.comment.decode('ascii')
    if not re.fullmatch('[a-f0-9]{40}',rev):raise ValueError('Missing GitHub archive revision')
    prefix='sc-db-'+rev+'/'
    with tempfile.TemporaryDirectory(dir=CACHE) as folder:
        try:
            os.chdir(folder)
            shutil.copyfile(ROOT/'pool.json','pool.json')
            server.convert(upstream,rev)
            data=json.loads(Path('public/data.json').read_bytes())
        finally:os.chdir(ROOT)
    needed={x['icon'] for v in data.values() if isinstance(v,list) for x in v if x['icon']}
    needed.add('modules.json')
    raw=io.BytesIO()
    with zipfile.ZipFile(raw,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('version.txt',rev)
        for key in upstream.namelist():
            if not key.startswith(prefix+'merged/'):continue
            rel=key[len(prefix+'merged/'):]
            if rel in needed or re.fullmatch(r'items/(armor|containers|backpacks|supply|artefact|other|weapon|bullet)/[\w/-]+\.json',rel):
                z.writestr(key,upstream.read(key))
    return raw.getvalue(),upstream.read(prefix+'LICENSE.md')

def main():
    os.chdir(ROOT)
    CACHE.mkdir(exist_ok=True)
    python=cached('python.zip',PYTHON)
    if hashlib.sha256(python.read_bytes()).hexdigest()!=SHA256:raise ValueError('Unexpected Python archive')
    upstream=CACHE/'remote.zip'
    if not upstream.exists():
        upstream=cached('remote.zip','https://codeload.github.com/oarer/sc-db/zip/'+server.latest())
    with zipfile.ZipFile(upstream) as db:
        raw,license_text=catalog(db)
    common=['Start.cmd','server.py','prepare.py','pool.json','README.md','cover.svg','SZCalc-example.json']
    common+=['public/'+f for f in sorted(server.FILES) if f!='data.json']
    for portable in (True,False):
        name='SZCalc-Windows-x64.zip' if portable else 'SZCalc-source.zip'
        with zipfile.ZipFile(CACHE/name,'w',zipfile.ZIP_DEFLATED) as z:
            for f in common:z.write(f)
            if portable:
                z.writestr('catalog.zip',raw,compress_type=zipfile.ZIP_STORED)
                z.writestr('SC-DB-LICENSE.md',license_text)
                with zipfile.ZipFile(python) as runtime:
                    for key in runtime.namelist():z.writestr('runtime/'+key,runtime.read(key))
            else:
                for f in ['.gitignore','package.py','tests.mjs','audit.mjs','RELEASE.md']:z.write(f)
        (CACHE/name).replace(ROOT/name)
        print(name,(ROOT/name).stat().st_size)

if __name__=='__main__':main()
