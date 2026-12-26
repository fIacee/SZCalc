import {bonusChoices,bonusLevels,ranges} from './engine.js'
import {supplyPreset} from './config.js'

export const maxBytes=2*1024*1024
const check=(ok,message='Некорректные данные записи')=>{if(!ok)throw new Error(message)}
function object(x){
  check(x&&typeof x==='object'&&!Array.isArray(x))
  return x
}
function number(x,min,max,integer=false){
  check(Number.isFinite(x)&&x>=min&&x<=max&&(!integer||Number.isInteger(x)),'Значение вне допустимого диапазона')
  return x
}
function ids(list,items,max=items.length,min=1){
  check(Array.isArray(list)&&list.length>=min&&list.length<=max&&new Set(list).size===list.length)
  const known=new Set(items.map(x=>x.id))
  check(list.every(id=>known.has(id)),'Предмет отсутствует в базе')
  return list.slice()
}
function flag(x,allowed=['off','on']){
  check(allowed.includes(x))
  return x
}
const level=x=>number(x,0,15,true)
function art(db,x){
  if(x===null)return null
  const item=db.arts.find(a=>a.id===object(x).id)
  check(item,'Артефакт отсутствует в базе')
  const r=number(x.r,0,6,true)
  const q=number(x.q,ranges[r],ranges[r+1])
  const levels=bonusLevels(item)
  check(Array.isArray(x.extra)&&x.extra.length<=4)
  const extra=x.extra.slice(0,levels.length)
  check(extra.every(i=>i===''||Number.isInteger(i)&&i>=0&&i<item.extra.length),'Неизвестное свойство артефакта')
  const chosen=extra.filter(i=>i!=='')
  check(chosen.length===new Set(chosen).size,'Повтор свойства артефакта')
  return {id:item.id,l:level(x.l),r,q,extra:bonusChoices(item,extra)}
}
function settings(db,guns,o){
  object(o)
  const opts={accuracy:number(o.accuracy,0,100),head:number(o.head,0,100),
    limb:number(o.limb,0,100),n:number(o.n,1,10000,true),
    plate:o.plate===''?'':ids([o.plate],db.plates)[0],ammo:{},mods:{}}
  check(opts.head+opts.limb<=100.0000001,'Сумма долей попаданий больше 100%')
  if(o.method!==undefined)opts.method=flag(o.method,['simulation','weighted'])
  for(const k of ['healMs','bandMs'])if(o[k]!==undefined)opts[k]=number(o[k],0,60000,true)
  for(const k of ['reload','weightedBleed'])if(o[k]!==undefined)opts[k]=flag(o[k])
  for(const [cal,id] of Object.entries(object(o.ammo))){
    check(db.ammo.some(x=>x.id===id&&x.cal===cal),'Неизвестный патрон или калибр')
    opts.ammo[cal]=id
  }
  for(const [id,m] of Object.entries(object(o.mods))){
    check(guns.some(g=>g.id===id),'Оружие модуля отсутствует в базе')
    const mod={q:number(object(m).q,0,170)}
    for(const k of ['concept','add-on','deviation']){
      if(m[k]!==undefined)mod[k]=m[k]===''?'':ids([m[k]],db.mods[k])[0]
    }
    if(m.cycle!==undefined)mod.cycle=flag(m.cycle)
    opts.mods[id]=mod
  }
  return opts
}
// Reconstruct known fields in both directions. Never keep incoming storage IDs.
function clean(db,entry){
  const {kind,name}=object(entry)
  check(typeof name==='string'&&name.trim()&&name.length<=120&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name),'Некорректное название')
  const out={kind,name:name.trim()}
  const guns=[...db.guns,...db.extraGuns]
  if(kind==='pool')return {...out,ids:ids(entry.ids,guns)}
  if(kind==='preset'){
    check(Array.isArray(entry.ids)&&entry.ids.length<=db.supply.length&&supplyPreset(db.supply,entry.ids),'Усиления несовместимы или отсутствуют в базе')
    return {...out,ids:[...entry.ids]}
  }
  check(kind==='build','Неизвестный тип записи')
  const x=object(entry.b)
  const box=db.boxes.find(v=>v.id===x.box)
  check((x.box===''||box)&&(x.armor===''||db.armor.some(v=>v.id===x.armor)),'Броня или контейнер отсутствует в базе')
  check(Array.isArray(x.arts)&&x.arts.length<=(box?.stats.Вместимость??0),'Превышена вместимость контейнера')
  const buffs=Object.values(object(x.buffs))
  const active=buffs.length?supplyPreset(db.supply,buffs):{}
  check(active,'Неверный набор усилений')
  out.b={armor:x.armor,box:x.box,l:level(x.l),arts:x.arts.map(a=>art(db,a)),buffs:active}
  out.opts=settings(db,guns,entry.opts)
  out.selected=ids(entry.selected,guns,6,0)
  return out
}
export function encodeShare(db,entries){
  check(entries.length>0&&entries.length<=500,'Выберите от 1 до 500 записей')
  const text=JSON.stringify({format:'SZCalc',version:1,catalog:db.rev,items:entries.map(x=>clean(db,x))})
  check(new Blob([text]).size<=maxBytes,'Больше 2 МБ. Выберите меньше записей.')
  return text
}
export function decodeShare(db,text){
  check(new Blob([text]).size<=maxBytes,'Размер файла превышает 2 МБ')
  let data
  try{data=JSON.parse(text.trim())}catch{throw new Error('Не удалось прочитать JSON. Проверьте файл или вставленный текст.')}
  check(data?.format==='SZCalc'&&data.version===1,'Нужен файл SZCalc поддерживаемой версии')
  check(Array.isArray(data.items)&&data.items.length>0&&data.items.length<=500,'В файле должно быть от 1 до 500 записей')
  const items=[],errors=[]
  data.items.forEach((v,i)=>{
    try{items.push(clean(db,v))}
    catch(e){errors.push('№ '+(i+1)+' · '+e.message)}
  })
  return {items,errors,different:data.catalog!==db.rev}
}
export function planImport(items,{saved,presets,pools}){
  const names={
    build:new Set(saved.map(x=>x.b.name.toLowerCase())),
    preset:new Set(presets.map(x=>x.name.toLowerCase())),
    pool:new Set(pools.list.map(x=>x.name.toLowerCase()).concat('мастерские'))
  }
  return items.map(x=>{
    const limit=x.kind==='build'?58:48
    const used=names[x.kind]
    let name=x.name.slice(0,limit),n=2
    while(used.has(name.toLowerCase())){
      const suffix=' ('+(n++)+')'
      name=x.name.slice(0,limit-suffix.length)+suffix
    }
    used.add(name.toLowerCase())
    return {...x,name}
  })
}
export function commitShare(storage,items){
  const read=(key,fallback)=>JSON.parse(storage.getItem('sz2.'+key))||fallback
  const saved=read('saved',[]),presets=read('presets',[]),pools=read('pools',{list:[],current:'default'})
  const db={saved,presets,pools}
  const entries=planImport(items,db)
  const changes=new Set()
  for(const x of entries.reverse()){
    const id=crypto.randomUUID(),name=x.name
    if(x.kind==='build'){
      saved.unshift({b:{...x.b,id,name},opts:x.opts,selected:x.selected})
      changes.add('saved')
    }else{
      const preset=x.kind==='preset'
      ;(preset?presets:pools.list).unshift({id,name,ids:x.ids})
      changes.add(preset?'presets':'pools')
    }
  }
  const done=[]
  try{
    for(const k of changes){
      const key='sz2.'+k,old=storage.getItem(key)
      storage.setItem(key,JSON.stringify(db[k]))
      done.push([key,old])
    }
  }catch(e){
    for(const [key,old] of done.reverse()){
      if(old===null)storage.removeItem(key)
      else storage.setItem(key,old)
    }
    throw e
  }
  return db
}

// Draw directly from the loadout and the displayed series. No network service
// or screenshot of the user's screen is involved.
export async function renderCard(canvas,{title,subtitle,entries,gear,fmt,hue,revision}){
  const W=1120,pad=40,right=W-pad
  const H=gear?452+gear.arts.length*88+Math.ceil(gear.buffs.length/3)*56:684+entries.length*82
  const icons=new Map()
  const items=gear?[...gear.equipment,...gear.arts,...gear.buffs]:entries
  await Promise.all(items.map(async item=>{
    if(!item.icon||!/^icons\/[\w/-]+\.png$/.test(item.icon))return
    const img=new Image()
    img.src=item.icon
    try{await img.decode();icons.set(item.icon,img)}catch{/* keep item text */}
  }))
  canvas.width=W*1.5
  canvas.height=H*1.5
  const c=canvas.getContext('2d')
  c.scale(1.5,1.5)
  const fg='#f3f6fb',muted='#aab4c4',panel='#1c222b',rule='#323b49'
  const palette=[0,120,300,180,60,240].map(n=>'hsl('+((hue+n)%360)+' 86% 71%)')
  const accent=palette[0],rare=['#c0c6d1','#8ed687','#61bcff','#be94ff','#ff7775','#ffbd5b','#f998e9']
  function rect(x,y,w,h,fill,r=12){
    c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  function text(value,x,y,size,color=fg,weight=500,align='left',width=1000){
    c.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif'
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
    let label=String(value)
    if(c.measureText(label).width>width){
      while(label.length&&c.measureText(label+'…').width>width)label=label.slice(0,-1)
      label+='…'
    }
    c.fillText(label,x,y)
  }
  function icon(item,x,y,size){
    const img=icons.get(item.icon)
    if(!img)return
    const k=size/Math.max(img.naturalWidth,img.naturalHeight)
    const w=img.naturalWidth*k,h=img.naturalHeight*k
    c.drawImage(img,x+(size-w)/2,y+(size-h)/2,w,h)
  }
  rect(0,0,W,H,'#10141b',0)
  const glow=c.createRadialGradient(130,0,10,130,0,520)
  glow.addColorStop(0,'hsla('+hue+',75%,55%,.14)')
  glow.addColorStop(1,'hsla('+hue+',75%,55%,0)')
  rect(0,0,W,H,glow,0)
  rect(0,0,W,5,accent,0)
  text('SZ',pad,40,28,fg,800);text('Calc',76,40,28,accent,800)
  text(gear?'КАРТОЧКА СБОРКИ':'СРАВНЕНИЕ СБОРОК',right,40,16,accent,700,'right')
  text(title,pad,88,34,fg,700,'left',1040)
  text(subtitle,pad,129,18,gear?.unsafe?'#ff8885':muted,500,'left',1040)
  if(gear){
    const e=entries[0],s=e.stats
    const metrics=[['Приведённое HP',fmt(e.hp)],['Скорость',fmt(s.speed)+'%'],['ADAD',fmt(s.adad)+'%'],['Лечение в бою',fmt(s.totalHealing)+'%/с']]
    metrics.forEach(([label,value],i)=>{
      const x=pad+263*i
      rect(x,158,251,90,panel)
      text(label,x+20,182,17,muted)
      text(value,x+20,219,31,i?fg:accent,700)
    })
    gear.equipment.forEach((item,i)=>{
      const x=pad+i*526
      rect(x,262,514,94,panel)
      icon(item,x+12,267,84)
      text(item.label,x+110,290,17,muted)
      text(item.name,x+110,323,22,fg,650,'left',386)
    })
    let y=372
    gear.arts.forEach(a=>{
      const color=rare[a.r]
      rect(pad,y,1040,80,panel)
      rect(pad,y+12,4,56,color,2)
      icon(a,56,y+6,68)
      text(a.slot+'   '+a.name,137,y+25,21,fg,650,'left',300)
      text(a.rarity+'  ·  '+fmt(a.q)+'%  ·  +'+a.l,137,y+56,17,color,600,'left',300)
      if(!a.bonuses.length)text('Нет активных доп. свойств',456,y+40,17,muted)
      a.bonuses.forEach(([level,name],i)=>{
        const x=456+(i%2)*310,cy=y+24+32*Math.floor(i/2)
        text('+'+level,x,cy,16,color,700)
        text(name,x+42,cy,17,fg,500,'left',262)
      })
      y+=88
    })
    gear.buffs.forEach((item,i)=>{
      const x=pad+(i%3)*350,top=y+Math.floor(i/3)*56
      rect(x,top,340,48,panel)
      icon(item,x+6,top+3,42)
      text(item.name,x+56,top+23,17,fg,500,'left',274)
    })
  }else{
    const cols=[['Прив. HP',536],['Скорость',704],['Лечение',886],['ТТК · 0 м',1058]]
    text('Сборка',pad+18,172,17,muted)
    for(const [label,x] of cols)text(label,x,172,17,muted,600,'right')
    let y=194
    entries.forEach((e,i)=>{
      const color=palette[i]
      rect(pad,y,1040,74,panel)
      rect(pad,y+10,5,54,color,2)
      icon(e,55,y+7,60)
      text(e.name,128,y+23,21,color,700,'left',300)
      text(e.detail,128,y+51,15,muted,500,'left',302)
      const values=[fmt(e.hp),fmt(e.stats.speed)+'%',fmt(e.stats.totalHealing)+'%/с',e.values[0]==null?'—':fmt(e.values[0],3)+' с']
      values.forEach((value,k)=>text(value,cols[k][1],y+37,23,fg,650,'right',k?156:108))
      y+=82
    })
    rect(pad,y+10,1040,402,panel)
    text('ТТК, с',62,y+42,18,fg,650)
    text('Дольше живёт сборка с верхней линией',1056,y+42,17,muted,500,'right')
    const last=Math.max(1,...entries.map(e=>e.values.length-1))
    const times=entries.flatMap(e=>e.values.filter(Number.isFinite))
    if(!times.length)text('Нет конечных значений ТТК',560,y+210,23,muted,600,'center')
    else{
      const ymax=Math.max(.2,Math.ceil(Math.max(...times)*5)/5)
      const X=d=>132+896*d/last,Y=t=>y+354-272*t/ymax
      for(let j=0;j<=4;j++){
        const t=ymax*j/4,d=Math.round(last*j/4)
        rect(132,Y(t),896,1,rule,0)
        text(fmt(t),110,Y(t),16,muted,500,'right')
        text(d+' м',X(d),y+384,16,muted,500,'center')
      }
      entries.forEach(({values},i)=>{
        c.strokeStyle=palette[i];c.lineWidth=3.5;c.lineJoin=c.lineCap='round'
        c.beginPath()
        values.forEach((t,d)=>{
          if(t==null)return
          if(values[d-1]==null){c.moveTo(X(d),Y(t));c.lineTo(X(d)+.01,Y(t))}
          else c.lineTo(X(d),Y(t))
        })
        c.stroke()
      })
    }
  }
  rect(pad,H-56,W-80,1,rule,0)
  text('SZCalc   /   Flacee',pad,H-30,16,muted,650)
  text('sc-db   ·   '+revision,right,H-30,16,muted,500,'right')
}
