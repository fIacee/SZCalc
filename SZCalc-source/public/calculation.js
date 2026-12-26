import {series,weapon,phases,moduleStats,overview,damage,simulate} from './engine.js'

export function rounds(db,cal){
  return db.ammo.filter(a=>a.cal===cal&&(Object.keys(a.stats).length||cal==='Горючая смесь'))
}
// Older saves have no selected round for the newly available calibers.
export function ammoFor(db,opts,cal){
  const list=rounds(db,cal)
  return list.find(a=>a.id===opts.ammo[cal])||
    list.find(a=>/СБП|Боевая пуля| мм ПП/.test(a.name)||a.name==='Аккумулятор для винтовок'||a.name==='Крупнокалиберный самодельный патрон')||list[0]
}
export function resolvePool(db,ids){
  if(!ids)return db.guns
  const byId=new Map([...db.guns,...db.extraGuns].map(x=>[x.id,x]))
  const list=[...new Set(ids)].map(id=>byId.get(id)).filter(Boolean)
  return list.length?list:db.guns
}
export function poolSummary(db,results,ids){
  const pool=resolvePool(db,ids)
  if(pool.every(g=>results[g.id]))
    return overview(Object.fromEntries(pool.map(g=>[g.id,results[g.id]])))
  return null
}

export function configuredWeapon(db,opts,g){
  const a=ammoFor(db,opts,g.cal)
  const mod=opts.mods[g.id]||{}
  const cycle=mod.cycle==='on'&&['acceleration','finish'].includes(mod.concept)
  return weapon(g,a.stats,moduleStats(db,mod).stats,cycle)
}

// Count shots actually reached, including a possible death on a tick between shots.
export function shotThresholds(db,built,opts,g,distance){
  const w=configuredWeapon(db,opts,g)
  const base=damage(w,distance)
  const plate=db.plates.find(p=>p.id===opts.plate)
  const settings={...opts,method:'weighted'}
  if(!opts.accuracy||!base||distance<0)return null
  function trial(key,points){
    const s={...built.s}
    if(key)s[key]+=points/100
    const trace={shots:0}
    const [time]=simulate(w,base,phases({...built,s}),settings,plate,undefined,trace)
    return {shots:trace.shots,time}
  }
  const baseline=trial()
  if(!Number.isFinite(baseline.time))return null
  function required(key,target){
    if(key==='Пулестойкость'&&w.ap>=1)return null
    const enough=n=>trial(key,n).shots>=target
    let lo=0,hi=1
    while(!enough(hi)){
      if(hi>=1000000)return null
      lo=hi
      hi=Math.min(1000000,hi*2)
    }
    while(hi-lo>1){
      const mid=Math.floor((lo+hi)/2)
      if(enough(mid))hi=mid
      else lo=mid
    }
    return hi/100
  }
  return {...baseline,rows:[1,2].map(n=>{
    const target=baseline.shots+n
    return {target,br:required('Пулестойкость',target),vitality:required('Живучесть',target)}
  })}
}

// A job returns one line per loadout in comparison mode or per gun otherwise.
export function calculate({db,built,opts,ids,targets,gun,poolIds},emit){
  const paired=targets&&opts.method!=='weighted'
  const all=targets&&gun==='all'
  const weapons=new Map()
  const common=targets?null:phases(built)
  const plate=db.plates.find(p=>p.id===opts.plate)
  const pool=all?resolvePool(db,poolIds):null
  const total=ids.length*(all?pool.length:1)
  let done=0
  function evaluate(g,ph){
    if(!weapons.has(g.id)){
      const seed=paired?Math.floor(Math.random()*4294967296):undefined
      weapons.set(g.id,{w:configuredWeapon(db,opts,g),seed})
    }
    const {w,seed}=weapons.get(g.id)
    return series(w,ph,opts,plate,seed)
  }
  for(const id of ids){
    const ph=targets?phases(targets[id]):common
    if(all){
      const runs={}
      for(const g of pool){
        runs[g.id]=evaluate(g,ph)
        done++
        if(done%4===0)emit({progress:{done,total}})
      }
      emit({id,result:overview(runs)})
    }else{
      const key=targets?gun:id
      const g=db.guns.find(g=>g.id===key)||db.extraGuns.find(g=>g.id===key)
      emit({id,result:evaluate(g,ph)})
    }
  }
}
