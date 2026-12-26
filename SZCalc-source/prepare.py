"""Build the offline catalogue from oarer/sc-db merged."""
from pathlib import Path
import json, shutil, subprocess, sys, re, tempfile
archive=globals().get('archive')
revision=globals().get('revision')
prefix='sc-db-'+revision+'/merged/' if archive else ''
source=Path(sys.argv[1]) if not archive and len(sys.argv)>1 else Path('db')
p=source/'merged'
icons=[]
out=Path('public')
out.mkdir(exist_ok=True)
def read(f):
    if f.is_symlink() or f.stat().st_size>8_000_000:raise ValueError("Invalid catalogue file")
    return json.loads(f.read_text('utf8'))
def blob(key,limit):
    if archive.getinfo(key).file_size>limit:raise ValueError('File too large')
    return archive.read(key)
def cat(c):
    if archive:
        start=prefix+'items/'+c+'/'
        return [json.loads(blob(k,8000000)) for k in sorted(archive.namelist()) if k.startswith(start) and k.endswith('.json')]
    return [read(f) for f in (p/'items'/c).rglob('*.json')]
def name(x):return x['name']['lines']['ru']
def ru(x):return x.get('lines',{}).get('ru',x.get('text','')) if isinstance(x,dict) else x
def stats(x):
    s={}
    for b in x['infoBlocks']:
        for block in b.get('detailed',[b]):
            for e in block.get('elements',[]):
                if 'value' not in e:continue
                k=ru(e.get('name',e.get('key')))
                v=ru(e['value'])
                if isinstance(v,list):v=v[0]
                if isinstance(v,float):v=round(v,5)
                if k and v!='':s[k]=v
    return s
def base(x):
    icon='icons/'+x['category']+'/'+x['id']+'.png'
    if not re.fullmatch(r'icons/[\w/-]+\.png',icon) or not re.fullmatch(r'[\w-]+',x['id']):
        raise ValueError('Invalid item path')
    if archive:
        if prefix+icon in archive.NameToInfo:icons.append((prefix+icon,out/icon))
        else:icon=''
    elif (p/icon).is_file():
        f=(p/icon).resolve()
        if (p/'icons').resolve() not in f.parents or f.stat().st_size>5_000_000:
            raise ValueError('Invalid icon')
        icons.append((f,out/icon))
    else:
        if x['category']!='other': print('Missing icon',name(x))
        icon=''
    return dict(id=x['id'],name=name(x),icon=icon)
data={'rev':revision[:7] if archive else subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()[:7]}
skip='Вес|Прочность|Макс. прочность|Базовая цена продажи|Приоритет эффекта|Время использования'.split('|')
for key,categories in [('armor',['armor']),('boxes',['containers','backpacks']),('supply',['supply'])]:
    items=[]
    for c in categories:
        for x in cat(c):
            s=stats(x)
            if key=='boxes' and not s.get('Вместимость'):continue
            if key=='supply' and not s.get('Назначение'):continue
            group=s['Назначение'] if key=='supply' else s.get('Класс')
            items.append(dict(**base(x),group=group,rank=s.get('Ранг'),stats={k:v for k,v in s.items() if isinstance(v,(int,float)) and k not in skip and v}))
    data[key]=items
data['arts']=[]
for x in cat('artefact'):
    art=dict(**base(x),group=stats(x).get('Класс'),main=[],extra=[])
    for b in x['infoBlocks']:
        for e in b.get('elements',[]):
            if e.get('type')!='range':continue
            lo,hi=sorted([round(e['min'],5),round(e['max'],5)],key=abs)
            art['extra' if b['type']=='addStat' else 'main'].append([ru(e['name']),lo,hi,e['formatted']['valueColor']=='C15252'])
    data['arts'].append(art)
data['plates']=[]
for x in cat('other'):
    s=stats(x)
    if s.get('Поглощение урона') and s.get('Прочность'):
        data['plates'].append(dict(**base(x),rank=s.get('Ранг'),hp=s['Прочность'],absorb=s['Поглощение урона']))
data['guns']=[]
# The pool is fixed independently of future additions to sc-db.
pool=set(read(Path('pool.json')))
data['extraGuns']=[]
for x in cat('weapon'):
    if x['category']=='weapon/melee':continue
    s=stats(x)
    d=next((b for b in x['infoBlocks'] if b.get('type')=='damage'),None)
    fixed=d is None
    if fixed:
        if not s.get('Урон') or not s.get('Максимальная дистанция'):continue
        d=dict(startDamage=s['Урон'],endDamage=s['Урон'],damageDecreaseStart=0,
               damageDecreaseEnd=s['Максимальная дистанция'],maxDistance=s['Максимальная дистанция'])
    reload=s.get('Перезарядка',s.get('Полная перезарядка'))
    rpm=s.get('Скорострельность')
    assert rpm or (s['Объем магазина']==1 and reload),name(x)
    group='guns' if x['id'] in pool else 'extraGuns'
    data[group].append(dict(**base(x),group=s['Класс'],rank=s['Ранг'],cal=s['Тип боеприпасов'],
        **{k:v for k,v in d.items() if k!='type'},rpm=rpm or 60/reload,mag=s['Объем магазина'],
        singleShot=not rpm,fixed=fixed,reload=reload,head=s['Множ. урона в голову'],
        limb=s['Множ. урона по конечностям'],plate=s['Множ. урона по прочности пластин'],
        bypass=s['Пробитие пластин'],ap=s['Бронебойность'],bleed=s.get('Кровотечение',0),fire=s.get('Горение',0)))
catalog=data['guns']+data['extraGuns']
assert len(data['guns'])==57 and len({g['id'] for g in catalog})==len(catalog)
calibers=sorted({g['cal'] for g in catalog},key=len,reverse=True)
data['ammo']=[]
for x in cat('bullet'):
    n=name(x)
    if n.startswith(('Сумка','item')) or 'test' in x['name']['key']:continue
    cal=next((c for c in calibers if c in n.replace('х','x')),None)
    if 'аккумулятор' in n.lower():cal='Аккумулятор'
    if 'Крупнокалиберный' in n or 'для ПТРД-М' in n:cal='Крупный калибр'
    if n=='Баллон с горючей смесью':cal='Горючая смесь'
    if '9x39' in n.replace('х','x'):cal='9x39'
    if n=='Баррикада':cal='23x75'
    if not cal:continue
    s={k:v for k,v in stats(x).items() if isinstance(v,(float,int)) and k not in skip}
    if not any(a['name']==n and a['stats']==s for a in data['ammo']):
        data['ammo'].append(dict(**base(x),rank=stats(x).get('Ранг'),cal=cal,stats=s))
data['mods']={}
modules=json.loads(blob(prefix+'modules.json',8000000)) if archive else read(p/'modules.json')
for g in modules['groups']:
    data['mods'][g['key']]=[dict(id=m['key'],name=ru(m),stats=[
        [s['key'],ru(s),s['value']['min'],s['value']['max']] for s in m['stats']])
        for m in g['modules'] if g['key']!='concept' or m['key'] in ['inside','inside2','sadist','marksman','acceleration','finish']]
for k,v in data.items():
    if isinstance(v,list):
        v.sort(key=lambda i:i['name'])
        print(k,len(v))
        assert len({i['id'] for i in v})==len(v)
for g in catalog:
    assert g['rpm']>0 and g['mag']>0 and g['reload']>0 and any(a['cal']==g['cal'] for a in data['ammo']),g
    if not (1<=g['rpm']<=20000 and 0<g['maxDistance']<=2000):raise ValueError('Invalid gun data')
for key in ['armor','boxes','supply','arts','guns','extraGuns','ammo','plates']:
    if not data[key]:raise ValueError('Missing '+key)
if (out/'data.json').exists():
    old=read(out/'data.json')
    for key in ['armor','boxes','arts','supply','guns','extraGuns','plates']:
        removed={v['id'] for v in old.get(key,[])}-{v['id'] for v in data[key]}
        if removed:raise ValueError('Removed items, check compatibility: '+key)
payload=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)
if '<' in payload or '__proto__' in payload:raise ValueError('Unexpected markup in catalogue')
with tempfile.TemporaryDirectory(dir=out) as folder:
    stage=Path(folder)
    (stage/'data.json').write_text(payload,'utf8')
    for f,dst in icons:
        if out.resolve() not in dst.resolve().parents:raise ValueError('Invalid output path')
        staged=stage/dst.relative_to(out)
        staged.parent.mkdir(parents=True,exist_ok=True)
        if dst.is_file() and dst.read_bytes()==(blob(f,5000000) if archive else f.read_bytes()):continue
        if archive:staged.write_bytes(blob(f,5000000))
        else:shutil.copyfile(f,staged)
    for _,dst in icons:
        dst.parent.mkdir(parents=True,exist_ok=True)
        staged=stage/dst.relative_to(out)
        if staged.exists():staged.replace(dst)
    (stage/'data.json').replace(out/'data.json')
