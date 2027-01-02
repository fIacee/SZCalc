export const infection=['Радиация','Биологическое заражение','Пси-излучение','Температура','Холод']
export const cap=k=>k==='Холод'?20:10
export const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
export const ranges=[85,100,115,130,145,160,175,190]
const steps=[0,2.5,5,7.5,10,17.5,21.25,25,28.75,32.5,43.5,49,54.5,60,65.5,82]
export function armorBR(b,l){
  if(!b)return 0
  const p=Math.round((30+3000/b)*10)/10
  return b+Math.min(b*p*steps[l]/8200,b)
}
function add(sum,k,v){sum[k]=(sum[k]||0)+v}
export function bonusLevels(item){
  return (item.id==='9n7z'?[0,5,10,15]:[5,10,15]).slice(0,item.extra.length)
}
export function bonusChoices(item,choices=[]){
  const levels=bonusLevels(item)
  if(levels[0]!==0)return choices.slice()
  // Рубик. Keep old selections and fill missing slots from unused properties.
  const used=new Set()
  const picks=levels.map((_,i)=>{
    const id=choices[i]
    if(!Number.isInteger(id)||!item.extra[id]||used.has(id))return null
    used.add(id)
    return id
  })
  const available=item.extra.map((_,i)=>i).filter(i=>!used.has(i))
  return picks.map(id=>id??available.shift())
}
export function artifact(item,a,eff=100){
  const stats={}
  const t=clamp((a.q-ranges[a.r])/15,0,1)
  const active=bonusLevels(item).filter(level=>level<=a.l).length
  const bonuses=bonusChoices(item,a.extra).slice(0,active).map(i=>item.extra[i]).filter(Boolean)
  for(const [k,min,max,bad] of [...item.main,...bonuses]){
    const v=bad?min+(max-min)*t:max*(1+a.l*.02)*a.q/100
    add(stats,k,v*(infection.includes(k)||bad?1:eff/100))
  }
  return stats
}
export const reactionDefaults={healMs:250,bandMs:200}
export const bleedTrigger=500
export function treatmentKind(item){
  if(item.group==='Лечение')return 'med'
  if(item.group==='Вывод'&&item.id==='zzqk2')return 'band' // Бинт
  return null
}
function addEffects(s,stats){
  for(const [k,v] of Object.entries(stats))
    if(!infection.includes(k)&&k!=='Время действия'&&k!=='Мгновенное лечение')add(s,k,v)
  return s
}
export const noArmor={id:'',name:'Без брони',stats:{Пулестойкость:0}}
export const noBox={id:'',name:'Без контейнера',stats:{Вместимость:0}}
// Only positive net exposure from artifacts passes through the shield.
// The box's own modifiers are already on the player, outside the shield.
const infectionPass=(box,k)=>k==='Холод'?1:1-(box.stats['Внутренняя защита']||0)/100
const infectionTolerance=1e-6
export function artifactLimit(armor,box,k){
  const remaining=cap(k)+infectionTolerance-(box.stats[k]||0)-(armor.stats[k]||0)
  if(remaining<0)return remaining
  const pass=infectionPass(box,k)
  return pass>0?remaining/pass:Infinity
}
export function build(db,b){
  const armor=b.armor===''?noArmor:db.armor.find(i=>i.id===b.armor)
  const box=b.box===''?noBox:db.boxes.find(i=>i.id===b.box)
  const s={...armor.stats,Пулестойкость:armorBR(armor.stats.Пулестойкость,b.l),Живучесть:100}
  add(s,'Эффективность лечения',100)
  add(s,'Регенерация здоровья',2.5)
  for(const [k,v] of Object.entries(box.stats))add(s,k,v)
  const exposure={}
  for(const a of b.arts.slice(0,box.stats.Вместимость)){
    if(!a)continue
    const stats=artifact(db.arts.find(i=>i.id===a.id),a,box.stats.Эффективность)
    for(const [k,v] of Object.entries(stats))add(infection.includes(k)?exposure:s,k,v)
  }
  for(const k of infection){
    const raw=exposure[k]||0
    add(s,k,raw>0?raw*infectionPass(box,k):raw)
    s[k]=+s[k].toFixed(7)
  }
  const unsafe=infection.filter(k=>s[k]>cap(k)+infectionTolerance)
  const timed=[],supplies=new Map(),conflicts=[]
  // Legacy saves may contain multiple items with the same purpose. Keep the last active.
  for(const id of Object.values(b.buffs)){
    const item=db.supply.find(i=>i.id===id)
    if(!item)continue
    if(supplies.has(item.group))conflicts.push(supplies.get(item.group))
    supplies.set(item.group,item)
  }
  const treatments={}
  for(const item of supplies.values()){
    const kind=treatmentKind(item)
    if(kind){treatments[kind]=item.stats;continue}
    addEffects(s,item.stats)
    timed.push(item.stats)
  }
  return {s,timed,treatments,armor,box,ehp:effectiveHP(s),unsafe,supplies:[...supplies.values()],conflicts}
}
// Percent points. Quality 139.09% is 1.3909 in A + B*C.
const coefficients={
  sadist:{per_missing_hp:[.0339093868348,.0483634775147]},
  marksman:{head_damage_modifier:[1.2256162828711,1.9386689358910],
    limbs_damage_modifier:[4.6341960477076,7.3198580610859],
    armor_plate_damage:[-18.1817109256390,-28.6949497604427]},
  acceleration:{first5_damage_bonus:[1.6361826193486,2.5811960694503]},
  finish:{last5_damage_bonus:[1.6361826193486,2.5811960694503]},
  inside2:{damage_distant:[1.2294773871048,1.9346658793815]},
  inside:{damage:[1.2294773871048,1.9346658793815]}
}
export function moduleStats(db,mod){
  const stats={},list=[]
  for(const [group,items] of Object.entries(db.mods)){
    const part=items.find(m=>m.id===mod[group])
    if(!part)continue
    for(const [key,name,lo,hi] of part.stats){
      // These two concepts use the specified single bonus, without sc-db's opposing penalty.
      if(part.id==='inside'&&key==='damage_distant')continue
      if(part.id==='inside2'&&key==='damage')continue
      const ab=coefficients[part.id]?.[key]
      // In sc-db a few negative deviations have their endpoints reversed.
      const reverse=group==='deviation'&&Math.abs(lo)<Math.abs(hi)
      const t=reverse?1-mod.q/170:mod.q/170
      const v=ab?ab[0]+ab[1]*mod.q/100:lo+(hi-lo)*t
      add(stats,key,v)
      list.push({name,v,exact:!!ab})
    }
  }
  return {stats,list}
}
export function weapon(g,a,m,cycleBonus=false){
  const rate=k=>1+(m[k]||0)/100
  const range=1+(a.Дистанция||0)/100
  const mult=1.25*(1+(a.Урон||0)/100)
  const near=g.startDamage*mult*rate('damage')
  const distant=g.endDamage*mult*rate('damage_distant')
  return {...g,near,far:distant,cycleBonus,
    start:g.damageDecreaseStart*range,end:g.damageDecreaseEnd*range,max:Math.floor(g.maxDistance*range),
    head:g.head*rate('head_damage_modifier'),limb:g.limb+((m.limbs_damage_modifier||0)+(a['Модификатор урона по конечностям']||0))/100,
    wear:g.plate*Math.max(0,1+((m.armor_plate_damage||0)+(a['Урон по прочности пластин']||0))/100),
    bypass:Math.min(1,(g.bypass+(a['Пробитие пластин']||0))/100),
    ap:Math.min(1,(g.ap+(a.Бронебойность||0))/100),bleed:(g.bleed+(a.Кровотечение||0))/100,
    fire:Math.max(0,(g.fire||0)+(a.Горение||0))/100,hunter:(m.per_missing_hp||0)/100,
    first:rate('first5_damage_bonus'),last:rate('last5_damage_bonus')}
}
export function damage(w,d){
  if(d>w.max)return 0
  if(d<=w.start)return w.near
  if(d>=w.end)return w.far
  return w.near+(w.far-w.near)*(d-w.start)/(w.end-w.start)
}
export function block(raw,hp,absorb,bypass,wear){
  if(hp<=0)return 0
  return Math.min(raw,raw*absorb*(1-bypass),wear>0?hp/wear:Infinity)
}
const levels=[[0,0,0],[2.5,30,0],[20,80,1],[30,130,1.5],[40,180,2]]
export function bleedLevel(b){return levels[b>=1000?4:b>=500?3:b>=300?2:b>0?1:0]}
function bleedPenalty(s){
  return Math.max(0,1-(s['Сопротивление кровотечению']||0)/100)
}
export function healing(s,b,inCombat,burning=false){
  const [regen,eff,dot]=bleedLevel(b)
  const penalty=bleedPenalty(s)
  const regeneration=s['Регенерация здоровья']-regen*penalty-(burning?5:0)
  const efficiency=s['Эффективность лечения']-eff*penalty-(burning?65:0)
  return regeneration/(inCombat?5:1)+(s['Периодическое лечение']||0)*efficiency/100-
    dot*penalty-(burning?2:0)
}
// Precompute stat variants. Activation times are local to each fight.
export function phases({s,timed,treatments={}}){
  let current={...s}
  const out=[]
  function phase(until){
    const state={until,s:current}
    for(const [kind,stats] of Object.entries(treatments)){
      state[kind]={s:addEffects({...current},stats),duration:stats['Время действия']||0,instant:stats['Мгновенное лечение']||0}
    }
    out.push(state)
  }
  for(const t of [...new Set(timed.map(v=>v['Время действия']).filter(t=>t>0&&t<=60))].sort((a,b)=>a-b)){
    phase(t)
    current={...current}
    for(const f of timed)if(f['Время действия']===t)
      for(const [k,v] of Object.entries(f))if(k in current&&!infection.includes(k))current[k]-=v
  }
  phase(Infinity)
  return out
}
export function hitFactor(w,{accuracy,head,limb}){
  const body=100-head-limb
  return accuracy*(body+head*w.head+limb*w.limb)/10000
}
export function effectiveHP(s,ap=0){
  return Math.max(1,100+s.Пулестойкость*(1-ap))*Math.max(1,s.Живучесть)/100
}
// B is bullet damage after the plate. scale = 100 / (100 + effective BR) / vitality.
export function bleedGain(afterPlate,scale,s){
  return afterPlate*scale*20*Math.max(0,1-(s['Защита от кровотечения']||0)/100)
}
export function burnGain(afterPlate,w,s){
  // Weapon stores fire as a fraction. The formula uses percentage points.
  const br=s.Пулестойкость*(1-w.ap)
  const g=afterPlate*(w.fire*100)/Math.max(1,100+br)
  return g*100/Math.max(1,100+(s['Защита от огня']||0))
}
export function simulate(w,base,ph,opts,plate,rng=Math.random,trace){
  const weighted=opts.method==='weighted'
  const factor=weighted?hitFactor(w,opts):1
  const bodyFactor=opts.accuracy*Math.max(0,100-opts.head-opts.limb)/10000
  if(factor<=0)return [Infinity,false]
  const bleedChance=weighted&&opts.weightedBleed!=='on'?0:clamp(w.bleed,0,1)
  let hp=100,dur=plate?.hp||0,bleed=0,lastBulletDamage=-Infinity,tick=1,index=0,s=ph[0].s
  let burn=0,burned=false,scale=100/effectiveHP(s,w.ap)
  const absorb=(plate?.absorb||0)/100
  const reload=!weighted&&opts.reload==='on'
  const cycle=reload||w.cycleBonus
  const gap=60/w.rpm
  const healDelay=(opts.healMs??reactionDefaults.healMs)/1000
  const bandDelay=(opts.bandMs??reactionDefaults.bandMs)/1000
  let medAvailable=!!ph[0].med,bandAvailable=!!ph[0].band
  let medAt=Infinity,bandAt=Infinity,endAt=Infinity,active=null
  const eps=1e-9
  // Full reload runs from the last shot to the next. Misses also consume rounds.
  for(let shot=0;;shot++){
    const position=cycle?shot%w.mag:shot
    const t=reload?Math.floor(shot/w.mag)*((w.mag-1)*gap+w.reload)+position*gap:shot*gap
    // Resolve a completed 50 ms tick, then treatment changes, then the next shot.
    // Instant healing can occur between ticks, even during a reload.
    const limit=Math.min(60,t)+eps
    while(true){
      const nextTick=tick/20
      // The bandage timer runs during treatment, but the med has priority.
      const bandDue=medAt===Infinity&&active!=='med'?bandAt:Infinity
      const now=Math.min(nextTick,medAt,bandDue,endAt)
      if(now>limit)break
      if(nextTick<=now+eps){
        tick++
        // A lethal hit can fill the gauge without leaving time for a burn tick.
        if(burn>0)burned=true
        hp=Math.min(100,hp+healing(s,bleed,now-lastBulletDamage<5-eps,burn>0)/20)
        if(hp<=eps)return [nextTick,burned]
        if(burn>0){
          burn+=(s.Горение||0)/20
          if(burn<eps)burn=0
        }
        bleed=Math.max(0,bleed+(s.Кровотечение||0)/20)
        if(bleed<bleedTrigger)bandAt=Infinity
        if(now+eps>=ph[index].until){
          index++
          s=active?ph[index][active].s:ph[index].s
          scale=100/effectiveHP(s,w.ap)
        }
      }
      if(endAt<=now+eps){
        active=null
        endAt=Infinity
        s=ph[index].s
        scale=100/effectiveHP(s,w.ap)

      }
      if(!active&&(medAt<=now+eps||(medAt===Infinity&&bandAt<=now+eps))){
        active=medAt<=now+eps?'med':'band'
        if(active==='band'){
          bandAvailable=false
          bandAt=Infinity
        }else medAt=Infinity
        const effect=ph[index][active]
        endAt=now+effect.duration
        s=effect.s
        scale=100/effectiveHP(s,w.ap)
        hp=Math.min(100,hp+effect.instant)
        if(trace?.uses)trace.uses.push({kind:active,time:now,hp,bleed,burn,endAt})
      }
    }
    if(t>60+1e-9)break
    if(trace)trace.shots++
    if(weighted||rng()*100<opts.accuracy){
      let hit=factor,body=bodyFactor
      if(!weighted){
        const roll=rng()*100
        body=Number(roll>=opts.head+opts.limb)
        hit=body?1:roll<opts.head?w.head:w.limb
      }
      const bonus=(position<5?w.first:1)*(cycle&&position>=w.mag-5?w.last:1)
      const damagePerHit=base*(1+w.hunter*(100-hp))*bonus
      const raw=damagePerHit*hit
      const absorbed=block(damagePerHit*body,dur,absorb,w.bypass,w.wear)
      dur=Math.max(0,dur-absorbed*w.wear)
      const afterPlate=Math.max(0,raw-absorbed)
      hp-=afterPlate*scale
      if(afterPlate>0)lastBulletDamage=t
      if(afterPlate>0&&w.fire>0){
        burn+=burnGain(afterPlate,w,s)
      }
      if(hp<=1e-9)return [t,burned]
      // Both effects use the same unabsorbed damage. Wear only changes plate durability.
      const proc=weighted?bleedChance:Number(rng()<bleedChance)
      if(proc)bleed+=bleedGain(afterPlate,scale,s)*proc
      if(afterPlate>0&&medAvailable){
        medAt=t+healDelay
        medAvailable=false
      }
      if(bandAvailable&&bandAt===Infinity&&bleed>=bleedTrigger)
        bandAt=t+bandDelay
    }

  }
  return [Infinity,burned]
}
// Restart the same random stream for each paired trial, even after an early kill.
function trialRandom(seed){
  return ()=>{
    let t=seed=(seed+0x6d2b79f5)|0
    t=Math.imul(t^(t>>>15),t|1)
    t^=t+Math.imul(t^(t>>>7),t|61)
    return ((t^(t>>>14))>>>0)/4294967296
  }
}
export function series(w,ph,opts,plate,seed){
  const median=[],sum=[],count=[],detail=opts.method==='weighted'?[]:null
  const n=opts.method==='weighted'?1:opts.n
  const fireByMeter=Array(w.max+1).fill(0)
  if(opts.accuracy===0){
    const empty=Array(w.max+1).fill(0)
    return {median:empty.map(()=>null),sum:empty,count:empty,fires:0,fireByMeter,missed:n*empty.length,n,detail}
  }
  let fires=0,missed=0
  for(let d=0;d<=w.max;d++){
    const shots=[],base=damage(w,d)
    const trace=detail?{shots:0}:null
    let total=0,kills=0
    for(let i=0;i<n;i++){
      const rng=seed==null?Math.random:trialRandom(seed+d*n+i)
      const [time,burn]=simulate(w,base,ph,opts,plate,rng,trace)
      if(burn){fires++;fireByMeter[d]++}
      if(isFinite(time)){total+=time;kills++}else missed++
      shots.push(time)
    }
    if(trace)detail.push({shots:trace.shots,damage:base*hitFactor(w,opts)})
    if(n>1)shots.sort((a,b)=>a-b)
    const mid=(shots[(n-1)>>1]+shots[n>>1])/2
    median.push(isFinite(mid)?mid:null)
    sum.push(total)
    count.push(kills)
  }
  return {median,sum,count,fires,fireByMeter,missed,n,detail}
}
// Accumulate the longest-range guns first. Each snapshot uses exactly the
// same guns from 0 to its endpoint. No shot is simulated again for a filter.
export function overview(results){
  let best=null,low=Infinity,missed=0,fires=0
  const byMax=new Map()
  for(const [id,r] of Object.entries(results)){
    missed+=r.missed||0
    fires+=r.fires||0
    const mean=r.count[0]===r.n||r.n==null?r.sum[0]/r.count[0]:Infinity
    if(mean<low){low=mean;best=id}
    const max=r.sum.length-1
    if(!byMax.has(max))byMax.set(max,[])
    byMax.get(max).push(id)
  }
  const sum=[],count=[],inRange=[],expected=[],pools=[],fireByMeter=[]
  function snapshot(length){
    const missing=count.slice(0,length).map((v,d)=>expected[d]-v)
    const avg=sum.slice(0,length).map((v,d)=>count[d]&&!missing[d]?v/count[d]:null)
    return {avg,missing,inRange:inRange.slice(0,length),count:count.slice(0,length),fireByMeter:fireByMeter.slice(0,length)}
  }
  for(const max of [...byMax.keys()].sort((a,b)=>b-a)){
    for(const id of byMax.get(max)){
      const r=results[id]
      for(let d=0;d<=max;d++){
        sum[d]=(sum[d]||0)+r.sum[d]
        count[d]=(count[d]||0)+r.count[d]
        expected[d]=(expected[d]||0)+(r.n??r.count[d])
        inRange[d]=(inRange[d]||0)+1
        fireByMeter[d]=(fireByMeter[d]||0)+(r.fireByMeter?.[d]||0)
      }
    }
    pools.unshift({max,...snapshot(max+1)})
  }
  const variable=snapshot(sum.length)
  return {...(pools[0]||variable),best,low,missed,fires,pools,variable}
}
