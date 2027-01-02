import {ranges,clamp,bonusLevels,bonusChoices,build,phases,healing,artifact,infection,artifactLimit} from './engine.js'

export const ranks=['Легенда','Мастер','Ветеран','Сталкер','Новичок','Отмычка']
export function emptyDraft(){
  return {b:{name:'Новая сборка',armor:'',l:0,box:'',buffs:{},arts:[]},
    opts:{accuracy:80,head:20,limb:15,n:10,plate:'',mods:{},ammo:{}},selected:[]}
}
export function equipArmor(b,id){
  if(b.armor===id)return
  b.armor=id
  b.l=id?15:0
}
const priority=x=>ranks.length-ranks.indexOf(x.rank)
const names=new Intl.Collator('ru',{numeric:true,sensitivity:'base'})
export function ordered(type,items,favorites){
 const liked=x=>Number(favorites.has(type+':'+x.id))
 const rank=x=>type==='arts'||!ranks.includes(x.rank)?0:priority(x)
 return items.slice().sort((a,b)=>liked(b)-liked(a)||rank(b)-rank(a)||names.compare(a.name,b.name))
}
export function supplyPreset(items,ids){
 const found=ids.map(id=>items.find(x=>x.id===id))
 if(!ids.length||found.some(x=>!x)||new Set(found.map(x=>x.group)).size!==ids.length)return null
 return Object.fromEntries(found.map(x=>[x.group,x.id]))
}
export function newArt(item,{l,r,q}){
  return {id:item.id,l,r,q,extra:bonusLevels(item).map((_,i)=>i)}
}
export function withArtifact(db,b,index,item,defaults){
  const arts=b.arts.slice()
  arts[index]=newArt(item,defaults)
  return build(db,{...b,arts})
}
// One integer budget (in hundredths of a percentage point) per artifact name.
// Fill higher tiers first. Within a tier, allocate the remainder in slot order.
export function optimizeQuality(db,b){
  const arts=b.arts.map(a=>a&&{...a})
  const {box,armor}=build(db,b)
  const fixed=infection.map(()=>0)
  const groups=new Map()
  for(const a of arts.slice(0,box.stats.Вместимость)){
    if(!a)continue
    const item=db.arts.find(x=>x.id===a.id)
    const at=q=>artifact(item,{...a,q})
    const lo=at(ranges[a.r]),hi=at(ranges[a.r+1])
    if(!infection.some(k=>hi[k]>0)){
      const current=at(a.q)
      infection.forEach((k,i)=>fixed[i]+=current[k]||0)
      continue
    }
    if(!groups.has(a.id))groups.set(a.id,[])
    const group=groups.get(a.id)
    infection.forEach((k,i)=>fixed[i]+=lo[k]||0)
    group.push({a,slope:infection.map(k=>((hi[k]||0)-(lo[k]||0))/1500)})
  }
  if(!groups.size)return {reason:'Нет артефактов с дебаффом заражения.'}
  const sets=[...groups.values()]
  for(const set of sets){
    for(const entry of set){
      entry.offset=1500*set.filter(e=>e.a.r>entry.a.r).length
      const peers=set.filter(e=>e.a.r===entry.a.r)
      entry.count=peers.length
      entry.index=peers.indexOf(entry)
    }
  }
  const ticks=(e,n)=>clamp(Math.ceil((n-e.offset-e.index)/e.count),0,1500)
  const limits=infection.map((k,i)=>artifactLimit(armor,box,k)-fixed[i])
  // Within a rarity every contribution is affine. For each infection,
  // tighten each group's maximum even if other groups give maximum removal.
  // Lowering a maximum can reduce removal of another infection, so repeat.
  const rows=limits.map((limit,i)=>({
    limit,terms:sets.map((set,j)=>({j,entries:set.filter(e=>e.slope[i])}))
      .filter(term=>term.entries.length).map(({j,entries})=>({
        j,cost:(lo,hi)=>entries.reduce((v,e)=>v+e.slope[i]*ticks(e,e.slope[i]<0?hi:lo),0)
      }))
  }))
  function search(low,high){
    high=high.slice()
    let changed=true
    while(changed){
      changed=false
      for(const {terms,limit} of rows){
        const slack=limit+1e-10-terms.reduce((v,{j,cost})=>v+cost(low[j],high[j]),0)
        if(slack<0)return false
        for(const {j,cost} of terms){
          const budget=slack+cost(low[j],high[j])
          if(low[j]===high[j]||cost(high[j],high[j])<=budget)continue
          let l=low[j],r=high[j]
          while(r-l>1){
            const m=Math.floor((l+r)/2)
            if(cost(m,high[j])<=budget)l=m
            else r=m
          }
          high[j]=l
          changed=true
        }
      }
    }
    const j=high.findIndex((v,i)=>v>low[i])
    if(j<0){
      sets.forEach((set,i)=>set.forEach(e=>e.a.q=(100*ranges[e.a.r]+ticks(e,low[i]))/100))
      return !build(db,{...b,arts}).unsafe.length
    }
    const mid=Math.floor((high[j]+low[j])/2)
    const upper=low.slice(),lower=high.slice()
    upper[j]=mid+1
    lower[j]=mid
    return search(upper,high)||search(low,lower)
  }
  if(!search(sets.map(()=>0),sets.map(set=>set.length*1500)))
    return {reason:'В выбранных редкостях не удаётся уложиться в лимиты заражений.'}
  return {arts,built:build(db,{...b,arts})}
}
export function changeArt(a,key,value,item,index){
  if(key==='rare'&&a.r!==+value){
    a.r=+value
    // Keep an exact shared boundary. Otherwise start at the new tier's maximum.
    if(a.q!==ranges[a.r])a.q=ranges[a.r+1]
  }
  if(key==='q'){
    a.q=+value
    if(a.q<ranges[a.r]||a.q>ranges[a.r+1])
      a.r=ranges.findIndex((v,i)=>i>0&&v>=a.q)-1
  }
  if(key==='l')a.l=+value
  if(key==='extra'){
    a.extra=bonusChoices(item,a.extra)
    const idx=value===''?'':+value,old=a.extra.indexOf(idx)
    if(idx!==''&&old>=0)a.extra[old]=a.extra[index]
    a.extra[index]=idx
  }
}
export function clipboard(){
  let copy
  return {
    get value(){return copy},
    take(a){copy=structuredClone(a)},
    clear(){copy=null},
    paste(arts,index){
      if(!copy)return false
      arts[index]=copy
      copy=null
      return true
    }
  }
}
// Peak ongoing recovery during combat, using the same active stats as the TTK engine.
export function summaryStats(built){
  const start=phases(built)[0]
  const current=start.med?.s??start.s
  const movement=current['Скорость передвижения']||0
  const sprint=current['Скорость бега']||0
  const adad=100+movement
  const totalHealing=healing(current,0,true)
  return {
    adad,speed:adad+sprint,movement,sprint,
    totalHealing,ehpPerSecond:built.ehp*totalHealing/100,
    combatRegen:current['Регенерация здоровья']/5,
    periodic:current['Периодическое лечение']||0,
    efficiency:current['Эффективность лечения']
  }
}
export function comparisonTargets(db,draft,saved){
  const entries=[{id:'draft',name:'Текущая · '+draft.name,b:draft},
    ...saved.map(({b})=>({id:b.id,name:b.name,b}))]
  const names=new Map()
  return entries.map(x=>{
    const n=(names.get(x.name)||0)+1
    names.set(x.name,n)
    return {...x,name:x.name+(n>1?' ('+n+')':''),built:build(db,x.b)}
  })
}
