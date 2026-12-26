// Reproduce downward steps without modules and verify the fixed-range averages.
import assert from 'node:assert/strict'
import db from './public/data.json' with {type:'json'}
import {build, phases, series, weapon, damage, overview, moduleStats} from './public/engine.js'
import {calculate} from './public/calculation.js'

const get=(type,key)=>db[type].find(x=>x.name.includes(key))
const art=(name,r,q)=>({id:get('arts',name).id,r,q,l:15,extra:[0,1,2]})
const targets=[
  {armor:get('armor','Центурион').id,box:get('boxes','Берлога-6').id,l:15,buffs:{},
   arts:['Атом','Осколок','Призма','Спираль'].map(name=>art(name,3,140))},
  {armor:get('armor','Альбатрос-Штурмовик').id,box:get('boxes','Хитин').id,l:15,
   buffs:Object.fromEntries(['Завтрак чемпиона','«Биозаплатка»','«ТОПОТ»','«Шизоерш»'].map(name=>[name,get('supply',name).id])),
   arts:['Атом','Смольник','Ветка Калины','Бубльгум','Стальной Ежик','Морозец'].map(name=>
     name==='Бубльгум'?art(name,3,145):art(name,4,160))}
].map(b=>build(db,b))
const ammo=Object.fromEntries(db.guns.map(({cal})=>[cal,db.ammo.find(x=>x.cal===cal&&/СБП|Боевая пуля| мм ПП/.test(x.name)).id]))
const plate=get('plates','Композитная пластина V')
const opts={accuracy:80,limb:15,head:20,plate:plate.id,method:'weighted',n:10,mods:{},ammo}
const ids=db.guns.map(g=>g.id)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
function check(values,context){
  for(let d=1;d<values.length;d++){
    if((values[d]??Infinity)<(values[d-1]??Infinity)-1e-8)
      assert.fail(context+' — падение на '+d+' м, '+values[d-1]+' → '+values[d])
  }
}

for(const built of targets){
  const runs={}
  calculate({db,opts,built,ids},({id,result})=>{runs[id]=result})
  const {pools,variable}=overview(runs)
  const mean=(guns,d)=>guns.reduce((s,g)=>s+runs[g.id].median[d],0)/guns.length
  const kept=db.guns.filter(g=>runs[g.id].median.length>94)
  const gone=db.guns.filter(g=>runs[g.id].median.length===94)
  assert.equal(gone.length,8)
  assert.ok(gone.every(g=>g.group==='Дробовики и ружья'))
  assert.equal(kept.length,49)
  near(mean(kept,93),mean(kept,94))
  near(variable.avg[93],mean(db.guns,93))
  near(variable.avg[94],mean(kept,94))
  assert.ok(variable.avg[93]>variable.avg[94])
  console.log(built.armor.name,'— 93 → 94 м, без модулей')
  console.log('  57 → 49 стволов:',variable.avg[93].toFixed(4),'→',variable.avg[94].toFixed(4))
  console.log('  49 → 49 стволов:',mean(kept,93).toFixed(4),'→',mean(kept,94).toFixed(4))
  for(const p of pools){
    check(p.avg,'Среднее до '+p.max+' м')
    const same=db.guns.filter(g=>runs[g.id].median.length>p.max)
    for(let d=0;d<=p.max;d++){
      assert.equal(p.inRange[d],same.length)
      assert.ok(same.every(g=>Number.isFinite(runs[g.id].median[d])))
      near(p.avg[d],mean(same,d))
    }
  }
}

function scan(modules,plates,withBleed=false){
  const settings=withBleed?{...opts,weightedBleed:'on'}:opts
  let profiles=0,points=0
  for(const built of targets){
    const ph=phases(built)
    for(const g of db.guns){
      for(const a of db.ammo.filter(x=>x.cal===g.cal&&Object.keys(x.stats).length)){
        if(withBleed&&!(g.bleed+(a.stats.Кровотечение||0)>0))continue
        for(const m of modules){
          const w=weapon(g,a.stats,moduleStats(db,m).stats)
          if(!m.concept){
            // Evaluate the source fields directly, including range bonuses on ammo.
            const k=1+(a.stats.Дистанция||0)/100
            const start=g.damageDecreaseStart*k,end=g.damageDecreaseEnd*k
            assert.equal(w.max,Math.floor(g.maxDistance*k))
            for(let d=0;d<=w.max;d++){
              const u=Math.min(end,Math.max(start,d))
              const raw=(g.startDamage*(end-u)+g.endDamage*(u-start))/(end-start)
              near(damage(w,d),raw*1.25*(1+(a.stats.Урон||0)/100))
            }
          }
          for(const p of plates){
            const r=series(w,ph,settings,p)
            profiles++
            points+=r.median.length
            check(r.median,[built.armor.name,g.name,a.name,p?.name,m.concept].join(' '))
          }
        }
      }
    }
  }
  console.log(profiles,'серий,',points,'точек, падений ТТК нет')
}
console.log('Без модулей, композит V')
scan([{}],[plate])
console.log('Без модулей, без пластины и с другими сочетаниями прочности и поглощения')
const variants=new Map(db.plates.map(p=>[p.hp+'/'+p.absorb,p]))
variants.delete(plate.hp+'/'+plate.absorb)
scan([{}],[null,...variants.values()])
console.log('Шесть концептов при 170%, композит V')
scan(db.mods.concept.map(({id})=>({concept:id,q:170})),[plate])
console.log('Кровотечение включено, без модулей, все варианты защиты')
scan([{}],[null,plate,...variants.values()],true)
