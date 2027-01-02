import test from 'node:test'
import {calculate,ammoFor,poolSummary,resolvePool} from './public/calculation.js'
import {hitFactor,effectiveHP,bleedGain,burnGain} from './public/engine.js'
import {equipArmor,ordered,summaryStats,supplyPreset,newArt,changeArt,clipboard,comparisonTargets} from './public/config.js'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import db from './public/data.json' with {type:'json'}
import {build,armorBR,artifact,bonusLevels,bonusChoices,weapon,damage,block,bleedLevel,healing,phases,simulate,moduleStats,series,overview} from './public/engine.js'

const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y)
test('общая скорость и ADAD учитывают разные бонусы, включая Морозец и штраф брони',()=>{
 const base={ehp:100,s:{'Регенерация здоровья':2.5,'Эффективность лечения':100},timed:[]}
 near(summaryStats(base).speed,100)
 near(summaryStats(base).adad,100)
 const item=db.arts.find(a=>a.name==='Морозец')
 const stats=artifact(item,{l:15,r:3,q:145,extra:[0,1,2]},100)
 const out=summaryStats({...base,s:{...base.s,...stats}})
 near(out.adad,100+.35*1.3*1.45)
 near(out.speed,100+2*.35*1.3*1.45)
 const b={armor:db.armor.find(x=>x.name.includes('Центурион')).id,l:15,
   box:db.boxes.find(x=>x.name.includes('Берлога-6')).id,arts:[],buffs:{}}
 const initial=summaryStats(build(db,b))
 const drink=db.supply.find(x=>x.stats['Скорость передвижения']&&x.stats['Скорость бега'])
 const boosted=summaryStats(build(db,{...b,buffs:{[drink.group]:drink.id}}))
 near(boosted.adad,initial.adad+drink.stats['Скорость передвижения'])
 near(boosted.speed,initial.speed+drink.stats['Скорость передвижения']+drink.stats['Скорость бега'])
})
test('общее лечение учитывает эффективность и реген в бою с аптечкой, сохраняя исходные статы',()=>{
 const s={'Регенерация здоровья':5,'Эффективность лечения':125,'Периодическое лечение':2}
 const base={ehp:467.7,s,timed:[]}
 near(summaryStats(base).totalHealing,3.5)
 near(summaryStats(base).ehpPerSecond,16.3695)
 const band=db.supply.find(x=>x.name==='Бинт').stats
 near(summaryStats({...base,treatments:{band}}).totalHealing,3.5)
 for(const x of db.supply.filter(t=>t.group==='Лечение')){
   const built={...base,treatments:{med:x.stats,band}}
   const original=structuredClone(built)
   const result=summaryStats(built)
   near(result.combatRegen,(5+(x.stats['Регенерация здоровья']||0))/5)
   near(result.totalHealing,result.combatRegen+(2+x.stats['Периодическое лечение'])*1.25)
   near(result.ehpPerSecond,base.ehp*result.totalHealing/100)
   assert.deepEqual(built,original)
 }
})
test('звёзды учитывают тип предмета, затем идут ранги, артефакты только по имени',()=>{
 const items=[{id:'a',name:'А',rank:'Сталкер'},{id:'b',name:'Б',rank:'Легенда'},
              {id:'c',name:'В',rank:'Мастер'},{id:'d',name:'Г'}]
 const stars=new Set(['guns:d','arts:c'])
 const ids=k=>ordered(k,items,stars).map(x=>x.id).join('')
 assert.equal(ids('guns'),'dbca')
 assert.equal(ids('armor'),'bcad')
 assert.equal(ids('arts'),'cabd')
 assert.equal(items.map(x=>x.id).join(''),'abcd')
})
test('пресет восстанавливает только выбранные усиления без конфликтов назначения',()=>{
 const items=[{id:'a',group:'Усиление'},{id:'b',group:'Усиление'},{id:'c',group:'Медицина'}]
 const ids=['a','c']
 const buffs=supplyPreset(items,ids)
 assert.deepEqual(buffs,{'Усиление':'a','Медицина':'c'})
 buffs.Усиление='b'
 assert.equal(supplyPreset(items,ids).Усиление,'a')
 for(const invalid of [[],['a','b'],['a','a'],['a','пропал']])assert.equal(supplyPreset(items,invalid),null)
})
test('состав из двух легендарных стволов даёт точное среднее каждой сборки на каждом метре',()=>{
 const ids=['CR-72','Винтовка Гаусса'].map(name=>db.extraGuns.find(x=>x.name===name).id)
 assert.deepEqual(resolvePool(db,[...ids,ids[0],'missing']).map(x=>x.id),ids)
 assert.equal(resolvePool(db).length,57)
 const b={name:'Моя',armor:db.armor.find(x=>x.name.includes('Центурион')).id,box:db.boxes[0].id,arts:[],buffs:{}}
 const targets={a:build(db,{...b,l:0}),b:build(db,{...b,l:15})}
 function collect(job){
   const lines={}
   calculate({db,opts:{...opts,ammo:{},mods:{},method:'weighted'},...job},({id,result})=>{if(result)lines[id]=result})
   return lines
 }
 const both=collect({targets,ids:['a','b'],gun:'all',poolIds:ids})
 for(const [key,built] of Object.entries(targets)){
   const runs=collect({built,ids:[...ids,gun.id]})
   const result=both[key]
   assert.deepEqual(poolSummary(db,runs,new Set(ids)),result)
   const [x,y]=ids.map(id=>runs[id].median)
   assert.equal(result.avg.length,Math.min(x.length,y.length))
   result.avg.forEach((v,d)=>{assert.equal(result.inRange[d],2);near(v,(x[d]+y[d])/2)})
   assert.ok(ids.includes(result.best))
 }
})
const gun=db.guns.find(g=>g.name==='АК-15')
const s={Пулестойкость:0,Живучесть:100,'Регенерация здоровья':0,'Эффективность лечения':100}
const ph=phases({s,timed:[]})
const opts={accuracy:100,head:0,limb:0,n:10}
const w=weapon(gun,{},{})
import {encodeShare,decodeShare,commitShare,planImport,maxBytes} from './public/share.js'
function exchangeData(){
 const byName=(items,name)=>items.find(x=>x.name.includes(name)).id
 const supplies=[...new Map(db.supply.map(x=>[x.group,x])).values()].slice(0,2)
 const ruby=db.arts.find(a=>a.name==='Рубик')
 const b={id:'private',armor:byName(db.armor,'Центурион'),box:byName(db.boxes,'Берлога-6'),l:15,
   arts:[null,{id:ruby.id,r:4,l:15,q:153.4,extra:[4,3,2,1]}],buffs:Object.fromEntries(supplies.map(x=>[x.group,x.id]))}
 const opts={method:'weighted',accuracy:78,head:15,limb:23.1,n:50,healMs:175,bandMs:0,plate:db.plates[0].id,
   ammo:{[gun.cal]:ammoFor(db,{ammo:{}},gun.cal).id},weightedBleed:'on',reload:'off',
   mods:{[gun.id]:{q:158.5,concept:'finish',cycle:'on','add-on':db.mods['add-on'][0].id,deviation:''}}}
 return [{kind:'build',name:'Центурион',b,opts,selected:[gun.id]},
   {kind:'preset',name:'Бусты',id:'private',ids:Object.values(b.buffs)},
   {kind:'pool',name:'Мета',ids:[gun.id,db.extraGuns[0].id]}]
}
function mockStore(){
 const data=new Map()
 return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
test('обмен одним объектом и набором сохраняет свойства Рубика, модули, патроны и настройки',()=>{
 const original=exchangeData()
 for(const list of [...original.map(x=>[x]),original]){
   const text=encodeShare(db,list)
   assert.ok(!text.includes('private'))
   const parsed=decodeShare(db,'\uFEFF '+text)
   assert.equal(parsed.different,false)
   assert.deepEqual(parsed.errors,[])
   assert.equal(encodeShare(db,parsed.items),text)
 }
 const storage=mockStore()
 const {items}=decodeShare(db,encodeShare(db,original))
 const first=commitShare(storage,items)
 assert.deepEqual(first.saved[0].opts,original[0].opts)
 assert.deepEqual(first.saved[0].selected,original[0].selected)
 assert.deepEqual(build(db,first.saved[0].b),build(db,original[0].b))
 assert.deepEqual(first.presets[0].ids,original[1].ids)
 assert.deepEqual(first.pools.list[0].ids,original[2].ids)
 const current=first.pools.list[0].id
 storage.setItem('sz2.pools',JSON.stringify({...first.pools,current}))
 storage.setItem('sz2.draft','мой черновик')
 const again=commitShare(storage,items)
 assert.equal(again.pools.current,current)
 assert.equal(storage.getItem('sz2.draft'),'мой черновик')
 assert.deepEqual(again.saved[1],first.saved[0])
 assert.notEqual(again.saved[0].b.id,again.saved[1].b.id)
 assert.deepEqual([again.saved[0].b.name,again.presets[0].name,again.pools.list[0].name],['Центурион (2)','Бусты (2)','Мета (2)'])
 assert.equal(planImport([items[0],items[0]],again)[1].name,'Центурион (4)')
})
test('импорт пропускает несовместимые предметы и отбрасывает посторонние поля',()=>{
 const raw=JSON.parse(encodeShare(db,exchangeData()))
 raw.catalog='old'
 const bad=f=>{const x=structuredClone(raw.items[0]);f(x);raw.items.push(x)}
 bad(x=>x.opts.accuracy=102)
 bad(x=>x.opts.healMs=-1)
 bad(x=>x.opts.bandMs=60001)
 bad(x=>x.opts.n=1e7)
 bad(x=>x.b.arts[1].extra=[2,2,1,1])
 bad(x=>x.b.arts[1].q=190)
 bad(x=>x.b.armor='unknown')
 bad(x=>x.b.l='15')
 bad(x=>x.b.arts=Array(8).fill(null))
 bad(x=>x.opts.mods.constructor={q:100})
 bad(x=>x.selected=['missing'])
 raw.items.push({kind:'pool',name:'...',ids:['missing']},{kind:'preset',name:'...',ids:[]})
 raw.items[0].opts.hidden='secret'
 raw.items[0].name='<img>'
 const parsed=decodeShare(db,JSON.stringify(raw))
 assert.equal(parsed.errors.length,13)
 assert.equal(parsed.items.length,3)
 assert.equal(parsed.different,true)
 assert.equal(parsed.items[0].opts.hidden,undefined)
 for(const text of ['oops','[]',JSON.stringify({...raw,version:2}),'x'.repeat(maxBytes+1)])assert.throws(()=>decodeShare(db,text))
})
test('при нехватке места импорт откатывает уже записанные разделы',()=>{
 const storage=mockStore()
 storage.setItem('sz2.saved','[]')
 const set=storage.setItem
 storage.setItem=(k,v)=>{if(k==='sz2.saved')throw Error('quota');set(k,v)}
 assert.throws(()=>commitShare(storage,exchangeData()),/quota/)
 assert.deepEqual([...storage.data],[['sz2.saved','[]']])
})
test('средний урон учитывает точность один раз и обходится без случайных бросков',()=>{
 const o={...opts,method:'weighted',accuracy:50,head:20,limb:30,n:10000}
 const g={...w,head:1.5,limb:.8,fire:.7}
 near(hitFactor(g,o),.52)
 const fail=()=>assert.fail('Случайный бросок в режиме среднего урона')
 near(simulate(g,50,ph,o,null,fail)[0],.3)
 const r=series(g,ph,o,null)
 assert.ok(r.count.every(n=>n===1))
 assert.deepEqual(r,series(g,ph,{...o,n:1},null))
 const none=series(g,ph,{...o,accuracy:0},null)
 assert.equal(none.missed,g.max+1)
 assert.ok(none.median.every(x=>x===null))
})
test('кровотечение начисляется только на урон, прошедший через пластину в обоих режимах',()=>{
 const g={...w,rpm:60,bleed:1,bypass:0,wear:1,head:1,limb:1}
 const target=phases({s:{...s,'Регенерация здоровья':2.5},timed:[]})
 const plate={hp:1e6,absorb:50}
 for(const method of ['simulation','weighted']){
   const run=(base,p,parts={},mods={})=>simulate({...g,...mods},base,target,
     {...opts,method,weightedBleed:'on',...parts},p,()=>.5)[0]
   // A plate that absorbs 10 out of 20 must give the same bleed and TTK as an unarmored hit for 10.
   near(run(20,plate),run(10,null))
   near(run(20,plate,{}, {wear:.3}),run(10,null))
   near(run(20,plate,{}, {bypass:.5}),run(15,null))
   near(run(20,plate,{head:100}),run(20,null))
   near(run(20,plate,{limb:100}),run(20,null))
   assert.equal(run(20,{...plate,absorb:100}),Infinity)
   if(method==='weighted'){
     // 40 * 0.8 = 32; only 24 of that hits the torso. Subtract 12 once.
     near(run(40,plate,{accuracy:80,head:15,limb:10}),run(20,null))
   }
 }
})
test('взвешенное кровотечение учитывает шанс, защиту и вывод',()=>{
 const o={...opts,accuracy:50,method:'weighted',weightedBleed:'on'}
 const time=(bleed,stats={})=>simulate({...w,rpm:60,bleed},48,
    phases({s:{...s,'Регенерация здоровья':2.5,...stats},timed:[]}),o,null)[0]
 near(time(0),4)
 near(time(.2),3.9)
 near(time(.4,{'Защита от кровотечения':50}),3.9)
 near(time(.2,{Кровотечение:-150}),4)
 near(time(1),3)
})
test('общий график обеих сборок совпадает со сводкой по оружию и учитывает дальность',()=>{
 const b={name:'Моя',armor:db.armor.find(x=>x.name.includes('Центурион')).id,box:db.boxes[0].id,arts:[],l:15,buffs:{}}
 const built=build(db,b),ids=db.guns.map(g=>g.id)
 const ammo=Object.fromEntries(db.guns.map(g=>[g.cal,db.ammo.find(a=>a.cal===g.cal).id]))
 const o={...opts,method:'weighted',accuracy:70,ammo,mods:{[gun.id]:{concept:'sadist',q:125}},plate:db.plates[0].id}
 const collect=job=>{
   const results={}
   calculate({db,opts:o,...job},({id,result})=>{if(result)results[id]=result})
   return results
 }
 const individual=collect({built,ids})
 const targets={a:built,b:build(db,{...b,l:0})}
 const both=collect({gun:'all',targets,ids:['a','b']})
 assert.deepEqual(both.a,overview(individual))
 assert.equal(both.a.inRange[0],db.guns.length)
 assert.ok(both.a.inRange.every(n=>n===db.guns.length))
 assert.ok(both.a.variable.inRange.at(-1)<db.guns.length)
 for(const pool of both.a.pools){
   const cohort=Object.values(individual).filter(r=>r.sum.length>pool.max)
   for(let d=0;d<=pool.max;d++){
     assert.equal(pool.inRange[d],cohort.length)
     near(pool.avg[d],cohort.reduce((sum,r)=>sum+r.median[d],0)/cohort.length)
   }
 }
 assert.ok(both.a.avg[0]>both.b.avg[0])
 const pair=collect({gun:'all',targets:{a:built,b:built},ids:['a','b'],opts:{...o,method:'simulation',n:2}})
 assert.deepEqual(pair.a,pair.b)
 assert.equal(pair.a.count[0],db.guns.length*2)
})
test('новая броня получает +15, снятие не оставляет заточку, повторный выбор сохраняет ручную',()=>{
 const {b}=emptyDraft()
 equipArmor(b,db.armor[0].id)
 assert.equal(b.l,15)
 b.l=6
 equipArmor(b,db.armor[0].id)
 assert.equal(b.l,6)
 equipArmor(b,db.armor[1].id)
 assert.equal(b.l,15)
 equipArmor(b,'')
 assert.equal(b.l,0)
 assert.equal(build(db,b).ehp,100)
})
test('смена редкости даёт максимум, общая граница сохраняется в обе стороны',()=>{
 const a={r:2,q:126.84}
 changeArt(a,'rare','3')
 assert.deepEqual(a,{r:3,q:145})
 changeArt(a,'rare',4)
 assert.deepEqual(a,{r:4,q:145})
 changeArt(a,'rare',3)
 assert.deepEqual(a,{r:3,q:145})
 changeArt(a,'rare',5)
 assert.deepEqual(a,{r:5,q:175})
 changeArt(a,'rare',0)
 assert.deepEqual(a,{r:0,q:100})
 changeArt(a,'rare',6)
 assert.deepEqual(a,{r:6,q:190})
 changeArt(a,'q',123.45)
 assert.deepEqual(a,{r:2,q:123.45})
})
test('общие настройки, граница редкостей и свойства Рубика',()=>{
 const ruby=db.arts.find(a=>a.name==='Рубик')
 const defaults={q:145,r:3,l:10}
 const a=newArt(ruby,defaults)
 assert.deepEqual(a.extra,[0,1,2,3])
 changeArt(a,'extra','3',ruby,0)
 assert.deepEqual(a.extra,[3,1,2,0])
 changeArt(a,'q',145)
 assert.equal(a.r,3)
 changeArt(a,'rare',4)
 assert.equal(a.q,145)
 changeArt(a,'q',184)
 assert.equal(a.r,6)
 assert.equal(newArt(ruby,defaults).r,3)
})
test('копирование сохраняет все параметры и работает ровно один раз',()=>{
 const original=newArt(db.arts.find(x=>x.name==='Рубик'),{l:15,r:3,q:143.25})
 const clip=clipboard(),slots=[original,null]
 clip.take(original)
 assert.ok(clip.paste(slots,1))
 assert.deepEqual(slots[1],original)
 slots[1].extra[0]=10
 assert.equal(original.extra[0],0)
 assert.equal(clip.paste(slots,2),false)
 assert.equal(slots.length,2)
 clip.take(slots[1])
 assert.ok(clip.paste(slots,0))
 assert.equal(slots[0].extra[0],10)
})
test('сравнение на одном оружии даёт одинаковые серии для одинаковых сборок',()=>{
 const b={name:'Моя',armor:db.armor.find(x=>x.name.includes('Центурион')).id,box:db.boxes[0].id,arts:[],l:15,buffs:{}}
 const targets=comparisonTargets(db,b,[{b:{...b,id:'a'}},{b:{...b,id:'b',l:0}}])
 assert.equal(new Set(targets.map(x=>x.name)).size,3)
 const data=targets.map(t=>series(w,phases(t.built),{...opts,accuracy:70,head:25},null,152))
 assert.deepEqual(data[0],data[1])
 assert.notDeepEqual(data[0].median,data[2].median)
})
test('профиль 8–60 м от ближнего урона до минимального, включая оба края',()=>{
 const g=weapon({...gun,startDamage:40,endDamage:24,damageDecreaseStart:8,damageDecreaseEnd:60,maxDistance:120},{},{})
 for(let d=0;d<=120;d++){
   const expected=d<=8?50:d>=60?30:50-20*(d-8)/52
   near(damage(g,d),expected)
 }
 near(damage(g,34),40)
 near(damage(g,121),0)
})
test('дальность и пропущенные убийства не меняют состав незаметно',()=>{
 const o=overview({
   a:{n:1,sum:[1,2,2,0],count:[1,1,1,0]},
   b:{n:1,sum:[9,10],count:[1,1]}
 })
 assert.deepEqual(o.avg,[5,6])
 assert.deepEqual(o.variable.avg,[5,6,2,null])
 assert.deepEqual(o.pools[1].avg,[1,2,2,null])
 assert.deepEqual(o.pools[1].missing,[0,0,0,1])
 assert.equal(overview({a:{sum:[1],count:[1],n:2}}).best,null)
})
test('бронебойность, живучесть и кровотечение используют один коэффициент урона',()=>{
 const target={...s,Пулестойкость:300,Живучесть:120,'Защита от кровотечения':35}
 near(effectiveHP(target),480)
 near(effectiveHP(target,.25),390)
 const hit=gun.startDamage*1.25*gun.head
 near(bleedGain(hit,100/effectiveHP(target,.25),target),hit*100/325/1.2*20*.65)
 near(bleedGain(hit,100/effectiveHP(target,.25),{...target,'Сопротивление кровотечению':100}),bleedGain(hit,100/effectiveHP(target,.25),target))
})
test('каждое отклонение ослабевает с ростом качества',()=>{
 for(const item of db.mods.deviation){
   const values=[0,25,50,70,110,135,170].map(q=>Math.abs(moduleStats(db,{q,deviation:item.id}).list[0].v))
   for(let i=1;i<values.length;i++)assert.ok(values[i]<=values[i-1],item.name)
 }
})
test('компрессоры меняют только свой конец кривой без принудительного ограничения',()=>{
 const g=db.guns.find(g=>g.name==='HK417 (А)')
 const d=moduleStats(db,{concept:'inside2',q:170})
 const c=moduleStats(db,{concept:'inside',q:170})
 assert.deepEqual(Object.keys(d.stats),['damage_distant'])
 assert.deepEqual(Object.keys(c.stats),['damage'])
 const wd=weapon(g,{},d.stats)
 near(wd.near,56.875)
 near(wd.far,56.83188510149151)
 near(weapon(g,{},c.stats).far,54.375)
 near(weapon({...g,startDamage:40,endDamage:40},{},d.stats).far,50*1.0451840938205335)
 for(const x of db.guns){
   for(const concept of db.mods.concept){
     for(const q of [0,25,50,70,110,135,170]){
       const config=weapon(x,{},moduleStats(db,{concept:concept.id,q}).stats)
       assert.ok(config.far<=config.near,x.name+' '+concept.name+' '+q)
     }
   }
 }
})
test('заточка каждой брони на 16 уровнях и все границы качества артефактов',()=>{
 const coeff=[0,2.5,5,7.5,10,17.5,21.25,25,28.75,32.5,43.5,49,54.5,60,65.5,82]
 for(const a of db.armor){
   const b=a.stats.Пулестойкость||0
   coeff.forEach((v,l)=>{
     const p=b?Math.round(300+30000/b)/10:0
     near(armorBR(b,l),b*Math.min(2,1+p*v/8200))
   })
 }
 for(const item of db.arts){
   for(let r=0;r<7;r++){
     for(const edge of [0,1]){
       const q=85+15*(r+edge)
       const extra=bonusLevels(item).map((_,i)=>i)
       const calc=artifact(item,{l:15,r,q,extra})
       const expected={}
       for(const [key,min,max,bad] of [...item.main,...extra.map(i=>item.extra[i])]){
         expected[key]=(expected[key]||0)+(bad?(edge?max:min):max*q*.013)
       }
       for(const k of Object.keys(expected))near(calc[k],expected[k])
     }
   }
 }
})
test('охотник масштабируется от недостающего HP, пластина расходует собственную прочность',()=>{
 const time=(g,d,p)=>simulate(g,d,ph,opts,p,()=>.5)[0]
 near(time(w,49),.2)
 near(time({...w,hunter:.001},49),.1)
 near(time({...w,wear:1},50,{hp:50,absorb:50}),.2)
 near(time({...w,wear:.5},50,{hp:50,absorb:50}),.3)
 near(time({...w,bypass:1},50,{hp:50,absorb:50}),.1)
})
test('BR +0, +15, ограничение удвоением',()=>{
  near(armorBR(247,0),247)
  near(armorBR(247,15),350.987)
  near(armorBR(20,15),40)
  near(armorBR(0,12),0)
})
test('границы редкости, заточка, доп. свойства и эффективность',()=>{
  const item=db.arts.find(a=>a.name==='Призма')
  const a={l:15,r:2,q:130,extra:[0]}
  const v=artifact(item,a,80)
  near(v.Пулестойкость,(14.5+4.9)*1.3*1.3*.8)
  near(v['Пси-излучение'],50)
  near(artifact(item,{...a,r:3})['Пси-излучение'],42.5)
  near(artifact(item,{...a,l:4}).Пулестойкость,14.5*1.08*1.3)
})
test('Рубик открывает по одному свойству на +0, +5, +10 и +15',()=>{
 const item=db.arts.find(a=>a.name==='Рубик')
 const extra=[20,0,14,23]
 assert.deepEqual(bonusLevels(item),[0,5,10,15])
 for(let l=0;l<=15;l++){
   const stats=artifact(item,{l,r:0,q:100,extra})
   const ids=extra.slice(0,1+Math.floor(l/5))
   assert.deepEqual(Object.keys(stats),ids.map(i=>item.extra[i][0]))
   for(const i of ids)near(stats[item.extra[i][0]],item.extra[i][2]*(1+.02*l))
 }
 assert.deepEqual(bonusChoices(item,[20,0,14]),[20,0,14,1])
 assert.deepEqual(bonusChoices(item,[20,20,0,14]),[20,1,0,14])
 const normal=db.arts.find(a=>a.name==='Атом')
 assert.deepEqual(bonusLevels(normal),[5,10,15])
})
test('защита применяется только к положительному остатку артов, затем идут статы контейнера',()=>{
 const k='Биологическое заражение'
 const box={id:'b',stats:{Вместимость:2,Эффективность:20,'Внутренняя защита':80,Холод:21,[k]:-10}}
 const obj={boxes:[box],armor:[{stats:{}}],arts:[{id:1,main:[[k,20,20,true],[k,-12.5,-12.5,false]],extra:[]}]}
 const b={l:0,box:'b',buffs:{},arts:[{id:1,l:0,r:0,q:100,extra:[]}]}
 const v=build(obj,b)
 near(v.s[k],(20-12.5)*.2-10)
 assert.deepEqual(v.unsafe,['Холод'])
 box.stats[k]=10
 near(build(obj,b).s[k],11.5)
 obj.arts[0].main.shift()
 near(build(obj,b).s[k],-2.5)
})
test('модули по таблице A + B*C',()=>{
 const m=(concept,q)=>moduleStats(db,{concept,q}).stats
 const sniper=m('marksman',152.43)
 near(sniper.head_damage_modifier,4.18,.005)
 near(sniper.limbs_damage_modifier,15.79,.005)
 near(sniper.armor_plate_damage,-61.92,.005)
 near(m('sadist',139.09).per_missing_hp,.10,.005)
 near(m('acceleration',107.16).first5_damage_bonus,4.40,.005)
 near(m('finish',107.16).last5_damage_bonus,m('acceleration',107.16).first5_damage_bonus)
 near(m('inside',145.71).damage,4.05,.005)
 near(m('inside2',145.71).damage_distant,m('inside',145.71).damage)
})
test('падение урона, хитбоксы, пластина и урон по прочности',()=>{
 near(damage(w,0),59.75)
 near(damage(w,76),47.75)
 near(damage(w,48.5),53.75)
 near(damage(w,166),0)
 const g=weapon(gun,{},{head_damage_modifier:3,limbs_damage_modifier:20})
 near(g.head,1.4*1.03)
 near(g.limb,gun.limb+.2)
 near(block(100,50,.8,.3,1),50)
 near(block(100,50,.8,.3,.5),56)
 near(block(100,0,.8,.3,.5),0)
})
test('защита определяет накопление, сопротивление ослабляет три последствия',()=>{
 const target={...s,'Регенерация здоровья':2.5,'Защита от кровотечения':50}
 near(bleedGain(50,1,target),500)
 near(healing(target,300,true),-3.5-1)
 near(healing(target,500,true),-5.5-1.5)
 for(const resistance of [0,20,50,100,150]){
   const state={...target,'Периодическое лечение':10,'Сопротивление кровотечению':resistance}
   near(bleedGain(50,1,state),500)
   const k=Math.max(0,1-resistance/100)
   near(healing(state,500,true),(2.5-30*k)/5+10*(100-130*k)/100-1.5*k)
 }
 near(block(100,10,.5,0,1),10)
})
const medicine=db.supply.find(x=>x.name==='«ТОПОТ»')
test('горение складывает проценты оружия и патрона, учитывает ББ и защиту от огня, без живучести',()=>{
 const g=weapon({...gun,fire:70,ap:10},{Горение:30,Бронебойность:15},{})
 const stats={...s,Пулестойкость:400,Живучесть:200,'Защита от огня':50}
 near(burnGain(40,g,stats),40*100/400*100/150)
 near(burnGain(40,g,{...stats,Живучесть:100}),40*100/400*100/150)
 near(burnGain(40,{...g,fire:1.5},stats),10)
 near(burnGain(0,g,stats),0)
 const ammo=db.ammo.find(x=>x.name==='Патрон 7.62 мм зажигательный')
 const real=weapon(gun,ammo.stats,{})
 near(burnGain(40,real,stats),40*100/(100+400*(1-real.ap))*100/150)
})
test('штрафы горения и крови складываются, сопротивление крови не ослабляет огонь',()=>{
 const state={...s,'Регенерация здоровья':2.5,'Периодическое лечение':10}
 near(healing(state,0,true,true),(2.5-5)/5+10*.35-2)
 near(healing(state,0,false,true),2.5-5+10*.35-2)
 near(healing(state,300,true,true),(2.5-5-20)/5+10*(-.45)-3)
 near(healing({...state,'Сопротивление кровотечению':150},300,true,true),1)
})
test('в обоих режимах горение идёт после пластины, зависит от зоны и убивает между выстрелами',()=>{
 const plate={hp:1e6,absorb:50}
 for(const method of ['simulation','weighted']){
   const cfg={...opts,method}
   const g={...w,fire:1,ap:0,rpm:6,wear:1,bypass:0,bleed:0,head:2}
   const rng=method==='weighted'?()=>assert.fail('случайный бросок'):()=>.5
   const timeline=phases({s,timed:[],treatments:{med:{'Время действия':1}}})
   for(const [head,damage] of [[0,10],[100,40]]){
     const trace={uses:[],shots:0}
     simulate(g,20,timeline,{...cfg,head},plate,rng,trace)
     near(trace.uses[0].burn,damage)
   }
   assert.deepEqual(simulate(g,99,ph,cfg,null,rng),[.35,true])
   assert.deepEqual(simulate(g,99,ph,cfg,{...plate,absorb:100},rng),[Infinity,false])
 }
})
test('счётчик горения показывает только бои с активным тиком, по метрам текущего графика',()=>{
 const hot={...w,near:100,far:50,start:0,end:1,max:3,fire:1,ap:0,bleed:0,rpm:600}
 for(const method of ['weighted','simulation']){
   const cfg={...opts,method,n:3}
   const n=method==='weighted'?1:3
   const a=series(hot,ph,cfg,null,42)
   assert.deepEqual(a.fireByMeter,[0,n,n,n])
   assert.equal(a.fires,n*3)
   const b=series({...hot,fire:0,max:1},ph,cfg,null,42)
   const pool=overview({a,b})
   assert.deepEqual(pool.fireByMeter,[0,n])
   assert.deepEqual(pool.variable.fireByMeter,[0,n,n,n])
   assert.deepEqual(series(hot,ph,{...cfg,accuracy:0},null).fireByMeter,[0,0,0,0])
 }
})
test('повторные пули пополняют шкалу без удвоения штрафов, вывод снимает эффект',()=>{
 const run=(rate,rpm)=>{
   const timeline=phases({s:{...s,Горение:-rate},timed:[],treatments:{med:{'Время действия':1}}})
   const trace={shots:0,uses:[]}
   simulate({...w,ap:0,fire:.04,bleed:0,rpm},25,timeline,{...opts,method:'weighted',healMs:400},null,undefined,trace)
   return trace.uses[0]
 }
 const two=run(2,240)
 near(two.burn,2-.4*2)
 near(two.hp,50-3*.4)
 const cleared=run(10,60)
 near(cleared.burn,0)
 near(cleared.hp,75-3*.1)
})
const bandage=db.supply.find(x=>x.name==='Бинт')
function reactionFight({med,band,base=25,bleed=1,stats={},options={},rpm=6,plate=null,rolls=[]}={}){
 const timeline=phases({s:{...s,'Регенерация здоровья':2.5,...stats},timed:[],
   treatments:{...(med?{med}:{}),...(band?{band}:{})}})
 const trace={uses:[],shots:0}
 const [time]=simulate({...w,rpm,bleed,wear:1,bypass:0},base,timeline,
   {...opts,method:'weighted',weightedBleed:'on',...options},plate,()=>rolls.shift()??.1,trace)
 return {time,...trace}
}
test('кровотечение и промахи не продлевают пять секунд после урона от пули',()=>{
 // One shot leaves 65 HP and 700 bleed. First 99 ticks cost 0.35 HP each.
 // At 5.00 s the penalty is no longer divided by five. Another 21 ticks at 1.45 HP kill at 6.00 s.
 for(const method of ['weighted','simulation']){
   const fight=reactionFight({base:35,rpm:6,options:{method}})
   assert.equal(fight.shots,1)
   near(fight.time,6)
 }
 const rolls=[.1,.5,.5,...Array(12).fill(.99)]
 const miss=reactionFight({base:35,rpm:60,options:{method:'simulation',accuracy:50},rolls})
 assert.equal(miss.shots,6)
 near(miss.time,6)
})
test('смерть от урона крови фиксируется на тике до следующего выстрела',()=>{
 // 40 regen offsets the entire level IV regen penalty. Only the 2%/s bleed remains.
 for(const method of ['simulation','weighted']){
   const fight=reactionFight({base:99.8,rpm:60,stats:{'Регенерация здоровья':40},options:{method}})
   assert.equal(fight.shots,1)
   near(fight.time,.1)
 }
})
test('средний урон по телу считается отдельно от головы и конечностей, кровь от остатка',()=>{
 const g={...w,head:1.4,limb:.85}
 const o={accuracy:80,head:20,limb:15}
 const body=59.75*.8*.65
 const absorbed=block(body,247.5,.165,.10,1)
 near(body-absorbed,26.456105)
 const B=59.75*hitFactor(g,o)-absorbed
 near(B,13.384+26.456105+6.0945)
 const target={...s,Пулестойкость:386.295,Живучесть:109.50864,'Защита от кровотечения':50}
 const C=386.295*(1-.275),D=1.0950864,E=.5
 near(bleedGain(B,100/effectiveHP(target,.275),target),(B*100/(100+C))/D*20*(1-E))
})
test('расходники из выбранного набора не меняют исходные статы и не заменяются автоматически',()=>{
 const sample={armor:db.armor[0].id,box:db.boxes[0].id,l:0,arts:[],buffs:{}}
 const base=build(db,sample)
 const both=build(db,{...sample,buffs:{Лечение:medicine.id,Вывод:bandage.id}})
 assert.deepEqual(both.s,base.s)
 assert.deepEqual(both.treatments,{med:medicine.stats,band:bandage.stats})
 assert.deepEqual(base.treatments,{})
 const other=build(db,{...sample,buffs:{Вывод:db.supply.find(x=>x.name==='«Панацея»').id}})
 assert.equal(other.treatments.band,undefined)
 assert.deepEqual(reactionFight().uses,[])
})
test('аптечка реагирует один раз на первую потерю HP, включая паузы между тиками',()=>{
 const med=medicine.stats
 for(const method of ['simulation','weighted']){
   const {uses}=reactionFight({med,bleed:0,rpm:600,base:10,options:{method}})
   assert.equal(uses.length,1)
   near(uses[0].time,.25)
   near(uses[0].endAt,6.25)
   near(uses[0].hp,70+.25*.5+3.6)
 }
 const delayed=reactionFight({med,bleed:0,base:10,rpm:60,plate:{hp:10,absorb:100},options:{healMs:173}})
 near(delayed.uses[0].time,1.173)
 const miss=reactionFight({med,bleed:0,rpm:60,options:{method:'simulation',accuracy:50},rolls:[.9]})
 near(miss.uses[0].time,1.25)
 assert.equal(reactionFight({med,base:100}).uses.length,0)
 assert.equal(reactionFight({med,base:60,rpm:600,bleed:0}).uses.length,0)
 near(reactionFight({med,base:2,options:{healMs:0}}).uses[0].hp,100)
})
test('бинт ждёт максимум из конца аптечки и момента III уровня плюс задержка',()=>{
 const band=bandage.stats
 for(const method of ['weighted','simulation']){
   const hit=reactionFight({band,options:{method}})
   near(hit.uses[0].bleed,500)
   near(hit.uses[0].time,.2)
   near(hit.uses[0].endAt,3.2)
   near(hit.uses[0].hp,75-7*.2+4.5)
   assert.equal(hit.uses.length,1)
 }
 near(reactionFight({band,options:{bandMs:123}}).uses[0].time,.123)
 const med=medicine.stats
 // With stock regen the target dies on tick 119 (5.95 s), before the scheduled bandage.
 const lethal=reactionFight({band,med})
 near(lethal.time,5.95)
 assert.deepEqual(lethal.uses.map(u=>u.kind),['med'])
 const first=reactionFight({band,med,stats:{'Регенерация здоровья':10}})
 assert.deepEqual(first.uses.map(u=>u.kind),['med','band'])
 near(first.uses[1].time,6.25)
 for(const [second,expected] of [[6.2,6.4],[5.85,6.25]]){
   const f=reactionFight({band,med,base:15,rpm:60/second})
   near(f.uses[1].time,expected)
 }
 // The level drops below III before the delay ends. A new qualifying shot restarts it.
 const reset=reactionFight({band,stats:{Кровотечение:-10},rpm:60})
 near(reset.uses[0].time,1.2)
 assert.equal(reactionFight({band,options:{weightedBleed:'off'}}).uses.length,0)
 assert.equal(reactionFight({band,med,base:35,rpm:60}).uses.some(u=>u.kind==='band'),false)
})
test('пороги, отрицательное лечение, истечение бинта',()=>{
 assert.deepEqual([0,1,299,300,500,1000].map(x=>bleedLevel(x)[2]),[0,0,0,1,1.5,2])
 near(healing({...s,'Регенерация здоровья':2.5},0,true),.5)
 near(healing({...s,'Периодическое лечение':10,'Регенерация здоровья':2.5},500,true),-10)
 const band=db.supply.find(x=>x.name==='Бинт').stats
 const p=phases({s:{...s,...band},timed:[band]})
 near(p[0].s.Кровотечение,-250)
 near(p[0].until,3)
 near(p[1].s.Кровотечение,0)
})
test('непрерывный огонь в обоих режимах без влияния ёмкости и времени перезарядки',()=>{
 for(const method of ['weighted','simulation']){
   for(const mag of [1,2,7,30,200]){
     const g={...w,mag,reload:61,bleed:0}
     near(simulate(g,1,ph,{...opts,method},null,()=>.5)[0],9.9)
   }
 }
})
test('без кровотечения по умолчанию в среднем уроне, с кровотечением в симуляции',()=>{
 const g={...w,rpm:60,bleed:1}
 const time=options=>simulate(g,24,ph,{...opts,...options},null,()=>.5)[0]
 near(time({method:'weighted'}),4)
 near(time({method:'weighted',weightedBleed:'off'}),4)
 near(time({method:'weighted',weightedBleed:'on'}),3)
 near(time({method:'simulation',weightedBleed:'off'}),3)
})
test('Разряд и Mutant — ступени по скорострельности на каждом метре от 0 до 120',()=>{
 for(const [name,rpm] of [['ОЦ-14М «Разряд»',750],['MK47 Mutant',650]]){
   const g=db.guns.find(g=>g.name===name)
   const target=phases({s:{...s,Пулестойкость:900},timed:[]})
   const result=series(weapon(g,{Кровотечение:100},{}),target,{...opts,method:'weighted',accuracy:65},null)
   for(let d=0;d<=120;d++){
     const t=Math.max(0,Math.min(1,(d-g.damageDecreaseStart)/(g.damageDecreaseEnd-g.damageDecreaseStart)))
     const raw=1.25*.65*((1-t)*g.startDamage+t*g.endDamage)
     const shots=Math.ceil(1000/raw)
     assert.equal(result.detail[d].shots,shots)
     near(result.median[d],(shots-1)*60/rpm)
   }
   assert.ok(result.detail[120].shots>g.mag)
 }
})
test('первая пуля, промахи, бронебойность, первые и последние 5',()=>{
 const time=(g,d,p=ph,o=opts)=>simulate(g,d,p,o,null,()=>.5)[0]
 near(time(w,100),0)
 near(time(w,25),.3)
 near(time({...w,mag:2},25),.3)
 near(time({...w,first:2},25),.1)
 near(time({...w,mag:7,last:2},25),.3)
 near(time({...w,mag:7,last:2,cycleBonus:true},25),.2)
 near(time({...w,mag:2,first:2},8),.7)
 near(time({...w,mag:2,first:2,cycleBonus:true},8),.6)
 const armored=phases({s:{...s,Пулестойкость:100},timed:[]})
 near(time({...w,ap:.25},25,armored),.6)
 assert.equal(time(w,50,ph,{...opts,accuracy:0}),Infinity)
})
test('перезарядка только в симуляции, промахи расходуют патроны, во время паузы идёт лечение',()=>{
 const g={...w,mag:2,reload:3,bleed:0}
 const o={...opts,method:'simulation',reload:'on'}
 const time=(gun,d,opt=o,p=ph,rng=()=>.5)=>simulate(gun,d,p,opt,null,rng)[0]
 near(time(g,50),.1)
 near(time(g,25),3.2)
 near(time(g,20),6.2)
 near(time(g,25,{...o,method:'weighted'}),.3)
 near(time(g,25,{...o,reload:'off'}),.3)
 const rolls=[.8,.2,.3,.3,.2,.3]
 near(time(g,50,{...o,accuracy:50},ph,()=>rolls.shift()??.2),3.1)
 const p=phases({s:{...s,'Периодическое лечение':2},timed:[]})
 near(time(g,34,o,p),3.2)
 near(time({...g,first:2},13),3.2)
 near(time({...g,mag:7,last:2},25),.2)
})
test('все дополнительные стволы доступны вручную и не меняют сводку по 57',()=>{
 const catalog=[...db.guns,...db.extraGuns]
 assert.equal(new Set(catalog.map(g=>g.id)).size,catalog.length)
 assert.ok(db.extraGuns.length>=220)
 assert.ok(catalog.filter(g=>g.group==='Снайперские винтовки').length>=52)
 assert.ok(db.guns.every(g=>g.rank==='Мастер'))
 const settings={...opts,method:'weighted',mods:{},ammo:{}}
 const built={s,timed:[]},runs={}
 calculate({db,built,opts:settings,ids:catalog.map(g=>g.id)},({id,result})=>{runs[id]=result})
 for(const g of catalog){
   assert.ok(existsSync('public/'+g.icon),g.name)
   assert.ok(runs[g.id].median.every(Number.isFinite),g.name)
   assert.equal(ammoFor(db,settings,g.cal).cal,g.cal)
   assert.ok(g.rank)
 }
 const only=Object.fromEntries(db.guns.map(g=>[g.id,runs[g.id]]))
 const expected=overview(only)
 assert.deepEqual(poolSummary(db,runs),expected)
 delete only[gun.id]
 assert.equal(poolSummary(db,only),null)
 for(const name of ['СВД','ПММ','ПТРД-М','Винтовка Гаусса']){
   const g=catalog.find(g=>g.name===name)
   const results={}
   calculate({db,opts:settings,gun:g.id,targets:{a:built,b:built},ids:['a','b']},({id,result})=>{results[id]=result})
   assert.deepEqual(results.a,runs[g.id])
   assert.deepEqual(results.b,runs[g.id])
 }
})
test('пластина защищает только тело, даже при одинаковых множителях трёх зон',()=>{
 const g={...w,head:1,limb:1,wear:1,bypass:0}
 const plate={hp:1e5,absorb:100}
 for(const method of ['weighted','simulation']){
   const time=(head,limb)=>simulate(g,50,ph,{...opts,method,head,limb},plate,()=>.5)[0]
   near(time(100,0),.1)
   near(time(0,100),.1)
   assert.equal(time(0,0),Infinity)
 }
 const weighted={...opts,method:'weighted',head:25,limb:25,accuracy:80}
 // 100 × 80% × (25% × 2 + 25% × 0.5) = 50 unblocked, plus 40 to the plate.
 near(simulate({...g,head:2,limb:.5},100,ph,weighted,plate)[0],.1)
 near(simulate(g,50,ph,weighted,plate)[0],.4)
 const rolls=[.1,.1,.1, .1,.9,.1, .1,.9]
 near(simulate(g,50,ph,{...opts,head:50},{hp:50,absorb:100},()=>rolls.shift()??.9)[0],.2)
})
test('одно назначение занимает один слот, в том числе в старых сборках',()=>{
 const food=db.supply.find(x=>x.name==='Завтрак чемпиона')
 const drink=db.supply.find(x=>x.name==='Водка')
 assert.equal(food.group,'Усиление')
 assert.equal(drink.group,food.group)
 assert.ok(!db.supply.some(x=>x.group==='Напитки'||x.group==='Еда'))
 const sample={armor:db.armor[0].id,box:db.boxes[0].id,arts:[],l:0}
 const old=build(db,{...sample,buffs:{Еда:food.id,Напитки:drink.id}})
 assert.deepEqual(old.conflicts,[food])
 assert.deepEqual(old.s,build(db,{...sample,buffs:{Усиление:drink.id}}).s)
 assert.deepEqual(old.timed,[drink.stats])
})
test('мастерские варианты, иконки и полная серия на каждом метре',()=>{
 assert.equal(db.guns.length,57)
 assert.ok(!db.guns.some(g=>['АК-308','HK XM8','FN FAL','IWI Tavor X95','HK417','FN SCAR-H','DSA-58','Derya MK-12 AS-103S'].includes(g.name)))
 for(const type of ['armor','boxes','arts','guns','supply'])
  for(const item of db[type])assert.ok(item.icon&&existsSync('public/'+item.icon))
 const results={}
 for(const g of db.guns){
  const ammo=db.ammo.find(a=>a.cal===g.cal)
  const wg=weapon(g,ammo.stats,{})
  const r=series(wg,ph,opts,null)
  assert.equal(r.median.length,wg.max+1)
  assert.ok(r.median.every(Number.isFinite))
  assert.ok(r.count.every(n=>n===10))
  results[g.id]=r
 }
 assert.ok(overview(results).avg.every(Number.isFinite))
 const v=overview({a:{sum:[4],count:[2]},b:{sum:[3],count:[1]}})
 near(v.avg[0],7/3)
 assert.equal(v.best,'a')
})

import {optimizeQuality,withArtifact} from './public/config.js'
import {shotThresholds,configuredWeapon} from './public/calculation.js'
const equipped=(...arts)=>({armor:db.armor.find(x=>x.name.includes('Центурион')).id,l:15,
 box:db.boxes.find(x=>x.name.includes('Берлога-6')).id,buffs:{},arts})
const artAt=(name,q=140,r=3)=>newArt(db.arts.find(a=>a.name===name),{q,r,l:15})
test('пустые контейнеры сохраняют свои модификаторы заражения целиком',()=>{
 for(const box of db.boxes){
   const {s}=build(db,{...emptyDraft().b,box:box.id})
   for(const k of ['Температура','Биологическое заражение','Холод','Радиация','Пси-излучение'])
     assert.equal(s[k],box.stats[k]||0,box.name+' · '+k)
 }
})
for(const name of ['Солнце','Бубльгум'])test('Дубак · пять редких артов «'+name+'» и подбор до лимита',()=>{
 const b={...emptyDraft().b,box:'j34l',arts:Array.from({length:5},()=>artAt(name,145))}
 const result=build(db,b)
 near(result.s.Температура,12.5)
 near(result.s['Биологическое заражение'],10)
 assert.deepEqual(result.unsafe,['Температура'])
 const best=optimizeQuality(db,b)
 assert.deepEqual(best.arts.map(a=>a.q),[141,141,141,141,141])
 near(best.built.s.Температура,10)
 assert.deepEqual(best.built.unsafe,[])
 best.arts[0].q+=.01
 assert.deepEqual(build(db,{...b,arts:best.arts}).unsafe,['Температура'])
 const preview=withArtifact(db,b,5,db.arts.find(a=>a.name==='Морозец'),{r:3,q:145,l:15})
 near(preview.s.Температура,(250-7.68*1.3*1.45)*.25-50)
 near(preview.s.Холод,20)
 assert.deepEqual(preview.unsafe,[])
})
test('Дубак · +10 био оставляет место только для полностью погашенного заражения',()=>{
 const b={...emptyDraft().b,box:'j34l',arts:[artAt('Смольник',145),artAt('Атом',140)]}
 near(build(db,b).s['Биологическое заражение'],10+(50-46.592)*.25)
 const best=optimizeQuality(db,b)
 assert.deepEqual(best.arts.map(a=>a.q),[138.18,140])
 assert.deepEqual(best.built.unsafe,[])
 best.arts[0].q+=.01
 assert.deepEqual(build(db,{...b,arts:best.arts}).unsafe,['Биологическое заражение'])
})
test('предпросмотр совпадает с заменой и не меняет ни слот, ни настройки',()=>{
 const b=equipped(artAt('Атом'),artAt('Морозец'))
 const original=structuredClone(b),defaults={q:145,r:3,l:12}
 const next=withArtifact(db,b,0,db.arts.find(a=>a.name==='Смольник'),defaults)
 assert.deepEqual(b,original)
 assert.deepEqual(next,build(db,equipped({...artAt('Смольник',145),l:12},b.arts[1])))
 assert.deepEqual(next.unsafe,['Биологическое заражение'])
})
test('точный предел качества с защитой контейнера, редкость не меняется',()=>{
 const b=equipped(artAt('Смольник',145))
 const result=optimizeQuality(db,b)
 assert.equal(result.arts[0].q,138.02)
 assert.equal(result.arts[0].r,3)
 assert.deepEqual(result.built.unsafe,[])
 assert.equal(b.arts[0].q,145)
 assert.equal(build(db,equipped(artAt('Смольник',138.03))).unsafe.length,1)
})
test('качество копий в одной редкости выравнивается, безопасный Атом остаётся как был',()=>{
 const b=equipped(artAt('Смольник',131),null,artAt('Смольник',145),artAt('Атом',140.01))
 const {arts,built}=optimizeQuality(db,b)
 assert.deepEqual(arts.map(a=>a?.q),[138.11,undefined,138.1,140.01])
 assert.deepEqual(built.unsafe,[])
 assert.deepEqual(optimizeQuality(db,{...b,arts}).arts,arts)
 assert.ok(optimizeQuality(db,equipped(artAt('Атом'))).reason)
})
test('редкий дубликат получает качество первым, даже в последнем слоте',()=>{
 const {arts}=optimizeQuality(db,equipped(artAt('Смольник'),artAt('Атом'),artAt('Смольник',148,4)))
 assert.deepEqual(arts.map(a=>a.q),[131.2,140,160])
 assert.deepEqual(arts.map(a=>a.r),[3,3,4])
})
test('холод не экранируется, невозможная комбинация не применяется',()=>{
 const b=equipped(artAt('Морозец'),artAt('Морозец'))
 const before=structuredClone(b)
 assert.ok(optimizeQuality(db,b).reason)
 assert.deepEqual(b,before)
 assert.equal(optimizeQuality(db,equipped(artAt('Морозец'))).arts[0].q,145)
})
test('порог следующего выстрела проверяется до сотых по обоим статам',()=>{
 const target={s,timed:[]},cfg={...opts,ammo:{},mods:{},method:'weighted'}
 const dummy={...gun,startDamage:20,endDamage:20,cal:'test'}
 const fake={...db,ammo:[{id:'one',cal:'test',name:'Обычный',stats:{Бронебойность:0}}]}
 const r=shotThresholds(fake,target,cfg,dummy,0)
 assert.equal(r.shots,4)
 assert.deepEqual(r.rows,[{target:5,br:.01,vitality:.01},{target:6,br:25.01,vitality:25.01}])
 assert.equal(shotThresholds(fake,target,{...cfg,accuracy:0},dummy,0),null)
 assert.equal(shotThresholds(fake,target,cfg,dummy,9999),null)
})
test('пороги совпадают с боем с модулем, патроном, пластиной и аптечкой',()=>{
 const b=equipped(artAt('Морозец'))
 b.buffs.Лечение=db.supply.find(x=>x.group==='Лечение').id
 const target=build(db,b)
 const plate=db.plates.find(x=>x.name.includes('Композитная пластина V'))
 const cfg={...opts,plate:plate.id,ammo:{},method:'weighted',accuracy:78,head:18,limb:12,weightedBleed:'on',
   mods:{[gun.id]:{concept:'acceleration',cycle:'on',q:123}}}
 const w=configuredWeapon(db,cfg,gun)
 const r=shotThresholds(db,target,cfg,gun,44)
 near(r.time,series(w,phases(target),cfg,plate).median[44])
 for(const row of r.rows)for(const [key,value] of [['Пулестойкость',row.br],['Живучесть',row.vitality]]){
   for(const step of [0,-.01]){
     const trace={shots:0}
     simulate(w,damage(w,44),phases({...target,s:{...target.s,[key]:target.s[key]+value+step}}),cfg,plate,undefined,trace)
     assert.equal(trace.shots>=row.target,step===0)
   }
 }
})

test('подбор учитывает вывод одного заражения при ограничении другого',()=>{
 const sample={...db,boxes:[{id:'box',stats:{Вместимость:3,Эффективность:100}}],
   arts:[{id:'x',main:[['Радиация',8.5,10,true]],extra:[]},
    {id:'y',main:[['Радиация',8.5,10,true]],extra:[]},
    {id:'z',main:[['Холод',17,22,true],['Радиация',-5.1,-6,false]],extra:[]}]}
 const input={...equipped(...['x','y','z'].map(id=>({id,q:130,r:3,l:0,extra:[]}))),box:'box'}
 const result=optimizeQuality(sample,input)
 assert.deepEqual(result.arts.map(a=>a.q),[143.4,130,139])
 near(result.built.s.Радиация,10)
 near(result.built.s.Холод,20)
})

import {emptyDraft} from './public/config.js'
test('чистый старт без экипировки и сравнения, состав остаётся из 57 стволов',()=>{
 const {b,opts,selected}=emptyDraft()
 assert.deepEqual([b.armor,b.box,b.arts,b.buffs,opts.plate,opts.mods,selected],['','',[],{},'',{},[]])
 const player=build(db,b)
 assert.equal(player.ehp,100)
 assert.equal(player.s.Пулестойкость,0)
 assert.equal(player.box.stats.Вместимость,0)
 assert.equal(summaryStats(player).speed,100)
 assert.equal(summaryStats(player).totalHealing,.5)
 const guns=resolvePool(db)
 assert.equal(guns.length,57)
 const results={}
 calculate({db,built:player,opts:{...opts,method:'weighted'},ids:guns.map(g=>g.id)},({id,result})=>{results[id]=result})
 assert.equal(poolSummary(db,results).inRange[0],57)
 assert.ok(Number.isFinite(poolSummary(db,results).avg[0]))
})
test('независимый выбор брони и контейнера, экспорт и импорт пустых слотов',()=>{
 const empty=emptyDraft(),full=equipped(artAt('Морозец'))
 const records=[empty.b,{...empty.b,armor:full.armor},{...empty.b,box:full.box,arts:full.arts}]
 const items=records.map(b=>({...empty,kind:'build',name:b.name,b}))
 const parsed=decodeShare(db,encodeShare(db,items))
 assert.deepEqual(parsed.errors,[])
 const players=parsed.items.map(item=>build(db,item.b))
 assert.equal(players[0].ehp,100)
 assert.ok(players[1].s.Пулестойкость>0)
 assert.equal(players[2].s.Пулестойкость,0)
 assert.ok(players[2].s.Холод>0)
 for(const bad of [{arts:full.arts},{armor:'invalid'},{box:'invalid'}]){
   assert.throws(()=>encodeShare(db,[{...items[0],b:{...empty.b,...bad}}]))
 }
})
