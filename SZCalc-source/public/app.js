import {encodeShare,decodeShare,commitShare,planImport,maxBytes,renderCard} from './share.js'
import {emptyDraft,equipArmor,ordered,summaryStats,ranks,supplyPreset,newArt,changeArt,clipboard,comparisonTargets,withArtifact,optimizeQuality} from './config.js'
import {resolvePool,ammoFor,rounds,poolSummary,shotThresholds,configuredWeapon} from './calculation.js'
import {noArmor,noBox,reactionDefaults,bleedTrigger,build,artifact,bonusLevels,bonusChoices,clamp,cap,infection,ranges,moduleStats,weapon,armorBR} from './engine.js'
const $=q=>document.querySelector(q)
const app=$('#app'),dialog=$('#dialog')
import {db} from './database.js'
const catalog=[...db.guns,...db.extraGuns].sort((a,b)=>a.name.localeCompare(b.name,'ru'))
const stars=new Set(read('favorites',[]))
let presets=read('presets',[])
const storedPools=read('pools',{list:[],current:'default'})
let poolList=storedPools.list
let poolKey=poolList.some(p=>p.id===storedPools.current)?storedPools.current:'default'
let poolIds=new Set(resolvePool(db,poolList.find(p=>p.id===poolKey)?.ids).map(g=>g.id))
const activeCals=()=>[...new Set([...poolIds].map(id=>get('guns',id).cal))].sort((a,b)=>a.localeCompare(b,'ru',{numeric:true}))
const get=(type,id)=>id===''&&type==='armor'?noArmor:id===''&&type==='boxes'?noBox:(type==='guns'?catalog:db[type]).find(x=>x.id===id)
const armorTitle=x=>x.armor?get('armor',x.armor).name+' +'+x.l:noArmor.name
const reloading=()=>opts.method!=='weighted'&&opts.reload==='on'
const modPreview=()=>moduleStats(db,edit).list.map(({name,v,exact})=>row(name+(exact?'':' *'),(v>0?'+':'')+fmt(v,4)+'%')).join('')
const rarities=['Обычный','Необычный','Особый','Редкий','Исключительный','Легендарный','Уникальный']
const colors=Array.from({length:7},(_,i)=>'var(--rare'+i+')')
const lines=['var(--green)',...[120,300,180,60,240].map(offset=>'hsl(calc(var(--h) + '+offset+') var(--series))')]
const modRanges=[0,25,50,70,110,135,170]
const parts={'concept':'Концепт','add-on':'Надстройка','deviation':'Отклонение'}
const svg={
 flame:'M12 2c1 6-5 7-3 12-2-1-3-3-3-5-5 7 0 13 6 13 8 0 11-9 5-15 0 3-1 4-2 5 1-4-1-8-3-10Z',
 image:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8a1 1 0 1 0 0 .1',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
 star:'M12 2.5l3 6.1 6.8 1-4.9 4.8 1.15 6.75L12 18l-6.05 3.15L7.1 14.4 2.2 9.6l6.8-1z',
 swap:'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
 plus:'M12 5v14M5 12h14',x:'M6 6l12 12M18 6L6 18',arrow:'M9 5l7 7-7 7',
 save:'M5 3h12l4 4v14H3V3z M8 3v6h8V3M7 21v-8h10v8',
 chart:'M3 3v18h18M6 15l4-5 4 3 6-8',edit:'M4 16L16 4l4 4L8 20H4z M14 6l4 4',
 shield:'M12 2l9 4v5q0 7-9 11Q3 18 3 11V6Z',heart:'M12 21L4 13C-3 5 7 -1 12 6C17 -1 27 5 20 13Z',
 gem:'M2 9l5-6h10l5 6-10 12zM2 9h20M8 9l4 12 4-12-4-6z',
 case:'M3 7h18v14H3zM8 7V3h8v4M3 12h18M12 11v3',
 target:'M12 1v6m0 10v6M1 12h6m10 0h6M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 bolt:'M14 2L4 14h7l-1 8 10-13h-7z',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 copy:'M9 9h12v12H9zM5 15H3V3h12v2',tune:'M4 7h5m5 0h6M4 17h10m5 0h1M9 5h5v4H9zM14 15h5v4h-5z'
}
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${svg[k]}"/></svg>`
const img=x=>x?.icon?`<img loading="lazy" src="${esc(x.icon)}" alt="">`:''
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(x,n=2)=>Number.isFinite(x)?Number(x.toFixed(n)).toLocaleString('ru-RU',{maximumFractionDigits:n}):'—'
const sec=x=>x==null?'—':fmt(x,3)+' с'
const btn=(a,t,cls='',title='')=>`<button data-act="${esc(a)}" class="${cls}" title="${esc(title)}">${t}</button>`
const option=(id,v,label)=>`<option value="${esc(id)}" ${id===v?'selected':''}>${esc(label)}</option>`
const field=(label,content)=>`<label><span>${label}</span>${content}</label>`
const select=(key,val,items,none='')=>`<select data-key="${esc(key)}">${none?option('',val,none):''}${items.map(x=>option(x.id,val,x.name)).join('')}</select>`
const num=(key,v,min,max,step=1)=>`<input type="number" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${v}">`
const level=(key,v)=>select(key,v,Array.from({length:16},(_,id)=>({id,name:'+'+id})))
const row=(k,v)=>`<div class="row"><span>${esc(k)}</span><b>${v}</b></div>`
const percent=k=>/Живучесть|лечени|Регенерация|Скорость|Защита от кровотечения|Стойкость|выносливости|Эффективность|Внутренняя защита|Отдача|Сопротивление|Выносливость|Бронебойность|Пробитие/.test(k)
const showStats=s=>Object.entries(s).map(([k,v])=>row(k,(v>0?'+':'')+fmt(v,3)+(percent(k)?'%':k==='Время действия'?' с':''))).join('')
// Previous versions persisted their example on first paint. Only migrate
// an exact, untouched template, never a saved or customized loadout.
function loadDraft(){
 const draft=read('draft',null)
 if(!draft)return emptyDraft()
 if(draft.b.id||!['Моя сборка','Новая сборка'].includes(draft.b.name))return draft
 const sample=draft.b.name==='Моя сборка'
 const find=(type,name)=>db[type].find(x=>x.name.includes(name))?.id
 const cals=[...new Set(db.guns.map(g=>g.cal))].sort((a,b)=>parseFloat(a)-parseFloat(b))
 const legacy={b:{name:draft.b.name,armor:find('armor','Центурион'),l:15,box:find('boxes','Берлога-6'),buffs:{},
 arts:sample?['Атом','Осколок','Призма','Спираль'].map((name,i)=>({id:find('arts',name),r:3,q:140,l:15,extra:[0,1,2]})):[]},
 opts:{accuracy:80,head:20,limb:15,n:10,plate:find('plates','Композитная пластина V'),mods:{},
 ammo:Object.fromEntries(cals.map(c=>[c,ammoFor(db,{ammo:{}},c).id]))},
 selected:[find('guns','АК-15'),find('guns','А-545')]}
 return JSON.stringify(draft)===JSON.stringify(legacy)?emptyDraft():draft
}
function read(key,fallback){try{return JSON.parse(localStorage.getItem('sz2.'+key))||fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem('sz2.'+key,JSON.stringify(value));return true}catch{toast('Браузер заблокировал сохранение');return false}}
let {b,opts,selected}=loadDraft(),saved=read('saved',[])
let built,mode,worker,results={},running='',timer,toastTimer,edit,context
let defaults=read('artDefaults',{l:15,r:3,q:ranges[4]})
let averageGuns=true
let active=0,targets=[],compareIds=null,compareGun=selected[0]
const clip=clipboard()
function draft(){write('draft',{b,opts,selected})}
function toast(t){$('#toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',2900)}
function stop(){
 clearTimeout(timer);worker?.terminate();worker=null;running=''
}
function invalidate(controls=false){
 stop();results={};draft()
 if(controls==='quality'){
   built=build(db,b)
   $('#loadout').outerHTML=gear()
   $('#totals').innerHTML=status()+buffs()
   $('#artStats').innerHTML=previewArt()
   updateQuality($('#inspector'),b.arts[active],true)
   updateChart()
 }else if(controls){
   $('#bodyShare').textContent=fmt(100-opts.head-opts.limb)+'%'
   updateChart()
 }else render()
 if(mode!=='store'&&(mode==='compare'?compareIds.length:!built.unsafe.length)&&(opts.method==='weighted'||(opts.n<=30&&opts.accuracy>=10)))timer=setTimeout(()=>run(true),200)
}
function run(all){
 stop()
 const compare=mode==='compare'
 if(!compare&&built.unsafe.length)return toast('Сначала устраните превышение лимита заражения')
 const ids=compare?compareIds:all?[...new Set([...poolIds,...(mode==='ttk'?selected:[])])]:selected
 if(!ids.length)return toast(compare?'Выберите сборки':'Выберите оружие')
 const next={}
 let done=0
 worker=new Worker('worker.js',{type:'module'})
 worker.onmessage=({data:{id,result,progress}})=>{
   if(progress){
     running=`Расчёт · ${progress.done} / ${progress.total}`
     if($('#running'))$('#running').textContent=running
     return
   }
   next[id]=result;done++
   if(done===ids.length){
     results=all?next:{...results,...next}
     stop();updateChart()
   }else if(!compare||!averageGuns){
     running=`Расчёт · ${done} / ${ids.length}`
     if($('#running'))$('#running').textContent=running
   }
 }
 worker.onerror=()=>{stop();updateChart();toast('Ошибка расчёта')}
 running='Запуск расчёта…'
 updateChart()
 const paired=compare?Object.fromEntries(ids.map(id=>[id,targets.find(t=>t.id===id).built])):null
 worker.postMessage({db,built,opts,ids,poolIds:[...poolIds],targets:paired,gun:averageGuns?'all':compareGun})
}
function title(){
 return `<div class="top"><div class="name"><input id="name" aria-label="Название сборки" maxlength="58" value="${esc(b.name)}">${icon('edit')}</div>
 <div class="actions">${btn('defaults',icon('tune')+'<span>Настройки</span>','ghost defaults','Настройки артефактов')}${btn('export:draft',icon('download'),'ghost','Экспорт текущей сборки')}${btn('new',icon('plus')+'Новая','ghost')}${btn('save',icon('save')+'Сохранить','primary')}</div></div>
 <div class="modebar"> <div class="tabs"><a class="${mode==='build'?'active':''}" href="#build">${icon('case')}Сборка</a><a class="${mode==='ttk'||mode==='compare'?'active':''}" href="#ttk">${icon('chart')}ТТК</a></div>
 ${field('Расчёт ТТК',select('method',opts.method||'simulation',[{id:'simulation',name:'Симуляция'},{id:'weighted',name:'Средний урон'}]))}</div>`
}

function gear(){
 const {armor,box}=built,c=box.stats
 const empty=(type,label)=>btn('pick:'+type,icon('plus')+label,'empty wide gearEmpty')
 return `<section id="loadout"><h2>${icon('shield')}Экипировка</h2>
 ${b.armor?`
 <div class="equipment">
 ${btn('pick:armor',img(armor)+`<div><small>Броня · ${fmt(armorBR(armor.stats.Пулестойкость,b.l))} ПУ</small><strong>${esc(armor.name.replace(/^Бронекостюм /,''))}</strong></div>`,'equip')}
 ${field('Заточка брони',level('armor',b.l))}</div>`:empty('armor','Выбрать броню')}
 ${!b.box?empty('boxes','Выбрать контейнер'):`
 ${btn('pick:boxes',img(box)+`<div><small>Контейнер</small><strong>${esc(box.name.replace(/^Контейнер /,''))}</strong><small>Защита ${fmt(c['Внутренняя защита']||0)}% · Эфф. ${fmt(c.Эффективность)}%</small></div>`+icon('arrow'),'equip box')}
 ${Object.keys(c).length>3?'<details><summary>Свойства контейнера</summary>'+showStats(c)+'</details>':''}
 <h2>${icon('gem')}Артефакты <small>${b.arts.filter(Boolean).length} / ${c.Вместимость}</small></h2>
 ${clip.value?`<div class="pasteTip">${icon('copy')}${esc(get('arts',clip.value.id).name)} · выберите слот${btn('cancelPaste',icon('x'),'ghost','Отменить вставку')}</div>`:''}
 <div class="slots">${Array.from({length:c.Вместимость},(_,i)=>{
 const a=b.arts[i],x=a&&get('arts',a.id)
 if(!a)return btn('slot:'+i,icon('plus')+(clip.value?'Вставить в слот ':'Слот ')+(i+1),'empty')
 return `<div class="art ${i===active?'chosen':''}" style="--rare:${colors[a.r]}">
 ${btn('slot:'+i,`${img(x)}<div><strong>${esc(x.name)}</strong><small>${fmt(a.q)}% &nbsp; +${a.l}</small></div>`,'slot',rarities[a.r])}
 ${clip.value?btn('slot:'+i,'Вставить','link insert'):`${btn('clone:'+i,icon('copy'),'ghost','Копировать') }${btn('pick:arts:'+i,icon('swap'),'ghost','Заменить')}${btn('remove:'+i,icon('x'),'ghost','Убрать')}`}</div>`
 }).join('')}</div>
 ${b.arts.some(Boolean)?btn('optimize',icon('tune')+'Подобрать качество','wide optimize'):''}`}</section>`
}
function statDelta(next){
 const before=summaryStats(built),after=summaryStats(next)
 const delta=(key,v,unit='')=>{
   const diff=Number(v.toFixed(3))
   return `<div><small>${key}</small><b class="${diff>0?'good':diff<0?'bad':''}">${diff>0?'+':''}${fmt(diff,3)}${unit}</b></div>`
 }
 return `<div class="statDelta">${delta('Прив. HP',next.ehp-built.ehp)}${delta('Скорость',after.speed-before.speed,'%')}${delta('ADAD',after.adad-before.adad,'%')}${delta('Лечение',after.totalHealing-before.totalHealing,'%/с')}</div>
 <small class="${next.unsafe.length?'bad':'good'}">${next.unsafe.length?next.unsafe.map(k=>k+' выше лимита на '+fmt(next.s[k]-cap(k),6)).join(' · '):'Заражения в норме'}</small>`
}
function qualityForm(){
 const result=optimizeQuality(db,b)
 const changes=result.arts?.map((a,i)=>{
   if(!a||a.q===b.arts[i].q)return ''
   return row((i+1)+' · '+get('arts',a.id).name+' · '+rarities[a.r],fmt(b.arts[i].q)+'% → '+fmt(a.q)+'%')
 }).join('')
 modal('Подбор качества',`<p>Только артефакты с заражением, включая холод. Редкость и заточка сохраняются. Разные арты идут по порядку слотов. У копий сначала повышается качество более редких, при равной редкости — поровну с шагом 0,01%.</p>
 ${changes?changes+'<div class="preview">'+statDelta(result.built)+'</div>'+infection.map(k=>row(k,fmt(result.built.s[k],4)+' / '+cap(k))).join(''):'<p class="preview">'+(result.reason||'Качество уже максимально для этих условий.')+'</p>'}
 <div class="buttons">${btn('close',changes?'Отмена':'Закрыть')}${changes?'<button id="applyQuality" class="primary">Применить</button>':''}</div>`)
 if(changes)$('#applyQuality').onclick=()=>{
   b.arts=result.arts
   dialog.close();invalidate()
 }
}
function artControls(a){
 return `<div class="artFields" style="--rare:${colors[a.r]}">${field('Редкость',select('rare',a.r,rarities.map((name,id)=>({name,id}))))}
 ${field('Качество, %',num('q',a.q,85,190,.01))}${field('Заточка',level('l',a.l))}</div>`
}
function updateQuality(root,a,typing=false){
 root.querySelector('[data-key=rare]').value=a.r
 if(!typing)root.querySelector('[data-key=q]').value=a.q
 root.querySelector('.artFields').style.setProperty('--rare',colors[a.r])
}
function previewArt(){
 const a=b.arts[active]
 return showStats(artifact(get('arts',a.id),a,built.box.stats.Эффективность))
}
function inspector(){
 if(!b.box)return '<section id="inspector"><h2>'+icon('gem')+'Артефакты</h2><p>Выберите контейнер, чтобы открыть слоты для артефактов.</p></section>'
 const a=b.arts[active]
 if(!a)return `<section id="inspector"><h2>${icon('gem')}Артефакт</h2>${btn('pick:arts:0',icon('plus')+'Выбрать артефакт','empty wide')}</section>`
 const x=get('arts',a.id),levels=bonusLevels(x),extra=bonusChoices(x,a.extra)
 return `<section id="inspector">
 <div class="artHead">${img(x)}<div><small>Слот ${active+1} · ${esc(x.group||'Артефакт')}</small><strong>${esc(x.name)}</strong></div>${favoriteButton("arts",x)}</div>
 ${artControls(a)}
 ${levels.length?'<div class="minor">Дополнительные свойства</div>':''}
 ${levels.map((lvl,i)=>field('+'+lvl,lvl<=a.l?select('extra:'+i,extra[i],x.extra.map(([name],id)=>({name,id})),levels[0]===0?'':'Без свойства'):'<small>Откроется после заточки</small>')).join('')}
 <div id="artStats">${previewArt()}</div></section>`
}
function settingsForm(){
 edit={...defaults}
 modal('Настройки артефактов',`<p>Для новых артефактов и замен. Уже установленные сохранят свои параметры.</p>
 ${artControls(edit)}
 <p>При смене редкости ставится максимальное качество. Если текущее значение лежит на общей границе двух редкостей, оно сохраняется.</p>
 <div class="buttons">${btn('close','Отмена')}${btn('saveDefaults','Сохранить настройки','primary')}</div>`)
}
function reactionButton(){
 const heal=opts.healMs??reactionDefaults.healMs,band=opts.bandMs??reactionDefaults.bandMs
 return `<button class="reaction" data-act="reaction">${icon('tune')}<span>Время реакции<small>Лечение ${heal} мс · Бинт ${band} мс</small></span>${icon('arrow')}</button>`
}
function reactionForm(){
 modal('Время реакции',`<form id="reactionForm">
 <p>Задержки действуют в обоих режимах ТТК. При сравнении они одинаковы для всех сборок. Каждая сборка использует свои выбранные расходники.</p>
 ${field('Лечение после первой потери HP, мс',num('healMs',opts.healMs??reactionDefaults.healMs,0,60000))}
 <small>Предмет с назначением «Лечение» применяется один раз. Новые попадания не сбрасывают таймер.</small>
 ${field('Бинт при кровотечении III уровня, мс',num('bandMs',opts.bandMs??reactionDefaults.bandMs,0,60000))}
 <small>Только для выбранного бинта. Отсчёт идёт от ${bleedTrigger} единиц, даже во время лечения. Бинт применяется после окончания аптечки и задержки. Если уровень упадёт ниже III, отсчёт отменится.</small>
 <p>Мгновенное лечение срабатывает при применении. Длительность действия отсчитывается с этого же момента.</p>
 <div class="buttons"><button type="button" id="resetReaction">По умолчанию</button><button class="primary">Применить</button></div></form>`)
 const form=$('#reactionForm')
 const inputs=Object.keys(reactionDefaults).map(key=>form.querySelector('[data-key="'+key+'"]'))
 for(const el of inputs)el.required=true
 $('#resetReaction').onclick=()=>{for(const el of inputs)el.value=reactionDefaults[el.dataset.key]}
 form.onsubmit=e=>{
   e.preventDefault()
   for(const el of inputs)opts[el.dataset.key]=el.valueAsNumber
   dialog.close();invalidate()
 }
}
function buffs(){
 return `<section><h2>${icon('bolt')}Усиления ${btn('pick:supply',icon('plus')+'Добавить','link')}</h2>
 <div class="presetTools">${btn('presets',icon('case')+'Пресеты'+(presets.length?' · '+presets.length:''),'ghost')}${built.supplies.length?btn('presets',icon('save')+'Сохранить набор','link'):''}</div>
 <div class="buffs">${built.supplies.map(x=>btn('unbuff:'+x.id,img(x)+esc(x.name)+icon('x'),'chip',x.group+' · убрать')).join('')||'<span>Усиления не выбраны</span>'}</div>
 ${reactionButton()}
 ${built.conflicts.map(x=>`<p class="bad">Совпадает назначение «${esc(x.group)}». ${esc(x.name)} не учитывается.</p>${btn('useBuff:'+x.id,'Выбрать '+esc(x.name)+' вместо текущего','link')}`).join('')}
 ${built.supplies.map(x=>`<details><summary>${esc(x.group)} · ${esc(x.name)}</summary>${showStats(x.stats)}</details>`).join('')}</section>`
}
function status(){
 const {s,ehp,unsafe}=built
 const infectionHint=k=>{
   const modifier=built.box.stats[k]||0
   const fromBox=modifier?' · Контейнер '+(modifier>0?'+':'')+fmt(modifier,4):''
   const excess=unsafe.includes(k)?' · Превышение на '+fmt(s[k]-cap(k),7):''
   return 'Артефакты после защиты '+fmt(s[k]-modifier-(built.armor.stats[k]||0),7)+fromBox+excess
 }
 const m=summaryStats(built)
 const signed=v=>(v<0?'−':'+')+fmt(Math.abs(v),3)+'%'
 const med=built.supplies.find(x=>x.group==='Лечение')
 const rest=Object.fromEntries(Object.entries(s).filter(([k])=>!infection.includes(k)&&!['Пулестойкость','Живучесть','Эффективность лечения','Регенерация здоровья','Периодическое лечение'].includes(k)))
 return `<section><h2>${icon('heart')}Характеристики ${btn('buildPng',icon('image')+'PNG','link','Карточка сборки')}</h2>
 <div class="metrics">
   <div><small>Приведённое HP</small><strong>${fmt(ehp)}</strong></div>
   <div><small>Скорость</small>
     <strong class="metricValue" tabindex="0" aria-describedby="speedTip">${fmt(m.speed)}%</strong>
     <span id="speedTip" class="metricHint" role="tooltip"><b>Скорость ADAD · ${fmt(m.adad)}%</b>
       База 100% и передвижение ${signed(m.movement)}<br>Бег ${signed(m.sprint)} учитывается только в общей скорости.</span>
   </div>
   <div><small>Общее лечение</small>
     <strong class="metricValue" tabindex="0" aria-describedby="healTip">${fmt(m.totalHealing)}<span class="rateUnit">%/с</span></strong>
     <span id="healTip" class="metricHint" role="tooltip"><b>Приведённое HP/с · ${fmt(m.ehpPerSecond)}</b>
       В бою без кровотечения<br>
       ${med?'С учётом предмета «'+esc(med.name.replace(/^«|»$/g,''))+'»<br>':''}Периодическое · ${fmt(m.periodic,3)}%/с × ${fmt(m.efficiency,3)}%<br>Регенерация в бою · ${fmt(m.combatRegen,3)}%/с<br>Мгновенное лечение исключено.</span>
   </div>
 </div>
 ${row('Пулестойкость',fmt(s.Пулестойкость))}${row('Живучесть',fmt(s.Живучесть)+'%')}
 ${row('Периодическое лечение',fmt(s['Периодическое лечение']||0)+'%/с')}${row('Эффективность лечения',fmt(s['Эффективность лечения'])+'%')}${row('Регенерация здоровья',fmt(s['Регенерация здоровья'])+'%/с')}
 ${med?'<small>Аптечка учтена только в общем лечении.</small>':''}
 <details><summary>Все характеристики</summary>${showStats(rest)}</details>
 <div class="sub">Заражения <small class="${unsafe.length?'bad':'good'}">${unsafe.length?'Превышен лимит':'В норме'}</small></div>
 ${infection.map((k,i)=>`<div title="${esc(infectionHint(k))}" class="meter ${unsafe.includes(k)?'bad':''}"><span>${['Радиация','Биозаражение','Пси-излучение','Температура','Холод'][i]}</span><div><i style="width:${clamp(s[k]/cap(k)*100,0,100)}%;background:${unsafe.includes(k)?'#ff7676':['#e6c374','#a7df71','#ba94fb','#eb8f71','#73c6ff'][i]}"></i></div><b>${fmt(s[k],unsafe.includes(k)&&s[k]-cap(k)<.005?7:2)} <small>/ ${cap(k)}</small></b></div>`).join('')}</section>`
}


function gunRow(id,i,single=false){
 const g=get('guns',id),a=ammoFor(db,opts,g.cal),mod=opts.mods[id]||{},w=weapon(g,a.stats,moduleStats(db,mod).stats)
 const rate=g.singleShot?'1 выстрел за '+fmt(g.reload)+' с по времени заряжания':fmt(g.rpm)+' выстр/мин'
 const falloff=w.near===w.far?'Постоянный урон':'Падение '+fmt(w.start)+'–'+fmt(w.end)+' м'
 return `<div style="--line:${lines[i]}"><div class="gunname">${img(g)}<div><strong>${esc(g.name)}</strong><small>${esc(g.rank)} +15 · ${esc(g.cal)} · ${rate}</small>
 <small>${fmt(w.near)} → ${fmt(w.far)} · ${falloff} · предел ${w.max} м</small>
 <small class="${w.fire?'fireOn':''}">${esc(a.name)} · ${fireLabel(w)}</small>
 ${reloading()&&!g.singleShot?`<small>Магазин — ${g.mag} · перезарядка — ${fmt(g.reload)} с</small>`:''}
 ${g.fixed?'<small>Оценка по базовому урону без стихийных эффектов</small>':''}</div></div>
 ${btn('mod:'+id,icon('tune')+(esc(db.mods.concept.find(x=>x.id===mod.concept)?.name||'Модуль'))+(mod.concept==='finish'&&!reloading()&&mod.cycle!=='on'?' · неактивен':''),'ghost')}
 ${single?btn('pick:gun',icon('swap')+'Сменить','ghost'):btn('drop:'+id,icon('x'),'ghost','Убрать из сравнения')}</div>`
}
function initTargets(){
 targets=comparisonTargets(db,b,saved)
 const valid=targets.filter(t=>!t.built.unsafe.length)
 if(compareIds===null){
   const initial=valid.filter(t=>t.id!=='draft').slice(0,2)
   if(initial.length<2&&valid[0]?.id==='draft')initial.unshift(valid[0])
   compareIds=initial.map(t=>t.id)
 }else compareIds=compareIds.filter(id=>valid.some(t=>t.id===id))
}
let shotDistance=30,shotGun
function shotForm(){
 if(built.unsafe.length)return toast('Сначала устраните превышение лимита заражения')
 const first=selected.includes(shotGun)?shotGun:selected[0]||shotGun||''
 const guns=ordered('guns',catalog,stars).sort((a,b)=>Number(selected.includes(b.id))-Number(selected.includes(a.id)))
 modal('До следующей пули',`
 <p>Текущая сборка · ${esc(b.name)}. Средний урон с заданной точностью, пластиной, модулем и лечением, без перезарядок.</p>
 ${field('Оружие · +15',select('thresholdGun',first,guns,'Выберите оружие'))}
 <div class="two">${field('Дистанция, м',num('thresholdD',shotDistance,0,10000))}
 ${field('Кровотечение',select('thresholdBleed',opts.method==='weighted'?opts.weightedBleed||'off':'on',[{id:'off',name:'Не учитывать'},{id:'on',name:'С учётом шанса'}]))}</div>
 <input type="range" min="0" step="1" id="shotRange" aria-label="Дистанция на шкале">
 <small id="shotMeta"></small><div id="shotResult" aria-live="polite"></div>
 <p>Каждый столбец — отдельный вариант прибавки с шагом 0,01. «—» означает, что порог не найден в пределах +10 000 или 60 с. При срабатывании бинта пороги могут быть приблизительными.</p>`)
 const gun=$('[data-key=thresholdGun]'),meter=$('[data-key=thresholdD]'),bleed=$('[data-key=thresholdBleed]'),slider=$('#shotRange')
 function refresh(){
   shotGun=gun.value
   meter.disabled=slider.disabled=!shotGun
   if(!shotGun){
     $('#shotMeta').textContent=''
     $('#shotResult').textContent=''
     return
   }
   const g=get('guns',shotGun),w=configuredWeapon(db,opts,g)
   meter.max=slider.max=w.max
   shotDistance=clamp(Math.round(+meter.value),0,w.max)
   slider.value=meter.value=shotDistance
   $('#shotMeta').textContent=ammoFor(db,opts,g.cal).name+' · '+fireLabel(w)+' · '+fmt(opts.accuracy)+'% точности · до '+w.max+' м'
   const r=shotThresholds(db,built,{...opts,weightedBleed:bleed.value},g,shotDistance)
   const plus=(x,unit='')=>x==null?'—':'+'+fmt(x)+unit
   $('#shotResult').innerHTML=r?`<div class="preview">До гибели · <b>${r.shots} выстр. · ${sec(r.time)}</b></div>
   <table><thead><tr><th>Дожить до</th><th>Пулестойкость</th><th>Живучесть</th></tr></thead>
   <tbody>${r.rows.map(x=>`<tr><th>${x.target}-й пули</th><td>${plus(x.br)}</td><td>${plus(x.vitality,'%')}</td></tr>`).join('')}</tbody></table>`:'<p class="preview">Цель живёт дольше 60 с. Порог не определён.</p>'
 }
 gun.onchange=bleed.onchange=meter.onchange=refresh
 meter.oninput=()=>{if(meter.value!==''&&meter.validity.valid)refresh()}
 slider.oninput=()=>{meter.value=slider.value;refresh()}
 refresh()
}
function comparedBuilds(){
 const available=targets.filter(t=>!compareIds.includes(t.id))
 return `<div class="scope" role="group" aria-label="Оружие для сравнения">
 ${btn('singleGun','Один ствол',averageGuns?'':'active')}
 ${btn('averageGuns','По составу · '+poolIds.size,averageGuns?'active':'')}</div>
 ${averageGuns?`<p>Для всех сборок используются одни и те же стволы, патроны по калибрам, модули, точность и пластина. Сравнение идёт до общей предельной дальности выбранного состава.</p>`:
 `<div class="guns">${gunRow(compareGun,0,true)}</div>
 <p>Патрон, модуль, пластина и точность общие. Усиления берутся из каждой сборки.</p>`}
 ${compareIds.map((id,i)=>{
   const t=targets.find(t=>t.id===id)
   return `<div class="participant" style="--line:${lines[i]}">${img(t.built.armor)}<div><strong>${esc(t.name)}</strong><small>${fmt(t.built.ehp)} HP · ${esc(t.built.box.name)}${t.built.conflicts.length?' · конфликт усилений':''}</small></div>${btn('exclude:'+id,icon('x'),'ghost','Исключить из сравнения')}</div>`
 }).join('')}
 ${compareIds.length<lines.length&&available.length?btn('addBuild',icon('plus')+'Добавить сборку','empty wide'):''}
 ${!saved.length?'<p>Сохраните сборку, чтобы сравнить её с текущей.</p>':''}`
}
function buildPicker(){
 modal('Добавить сборку','<div id="list">'+targets.filter(t=>!compareIds.includes(t.id)).map(t=>{
   const info=t.built.unsafe.length?'Превышен лимит заражения':fmt(t.built.ehp)+' HP · '+t.built.armor.name+' · '+t.built.box.name
   return `<button class="choice" data-act="include:${esc(t.id)}" ${t.built.unsafe.length?'disabled':''}>${img(t.built.armor)}<div><strong>${esc(t.name)}</strong><small>${esc(info)}</small></div></button>`
 }).join('')+'</div>')
}
function ttk(){
 const compare=mode==='compare',plate=get('plates',opts.plate)
 const weighted=opts.method==='weighted'
 const calibers=compare?(averageGuns?activeCals():[get('guns',compareGun).cal]):[...new Set([...selected.map(id=>get('guns',id).cal),...activeCals()])]
 return `<div class="ttk"><div class="stack"><section>
 <div class="switcher"><a href="#ttk" class="${compare?'':'active'}">${icon('target')}Сравнить оружие</a><a href="#compare" class="${compare?'active':''}">${icon('case')}Сравнить сборки</a></div>
 ${compare?comparedBuilds():`<div class="guns">${selected.map((id,i)=>gunRow(id,i)).join('')}</div>
 ${selected.length<lines.length?btn('pick:guns',icon('plus')+'Добавить оружие','empty wide'):''}
 ${btn('threshold',icon('target')+'До следующей пули','wide optimize')}`}
 </section><section id="chart"></section></div>
 <div class="stack"><section><h2>${icon('tune')}Параметры боя</h2>
 <p class="method-note">${reloading()?'После последнего патрона идёт полная перезарядка. Лечение и кровотечение продолжаются.':'Непрерывная стрельба без перезарядок.'}${weighted?' Один расчёт на метр. Точность и зоны попадания задают урон каждого выстрела.':''} Пластина защищает только тело.</p>
 ${weighted?field('Кровотечение',select('weightedBleed',opts.weightedBleed||'off',[{id:'off',name:'Не учитывать'},{id:'on',name:'С учётом шанса'}])):
 field('Перезарядки',select('reload',opts.reload||'off',[{id:'off',name:'Не учитывать'},{id:'on',name:'Учитывать'}]))}
 ${itemSelect('Пластина','plate','plates',opts.plate,db.plates.filter(p=>!p.name.startsWith('item.')),'Без пластины')}
 ${plate?`<small>Прочность ${fmt(plate.hp)} · поглощение ${fmt(plate.absorb)}%</small>`:''}
 <div class="two settings">${field('Точность, %',num('accuracy',opts.accuracy,0,100,.1))}${weighted?field('Расчётов на метр','<output>1</output>'):field('Симуляций на метр',num('n',opts.n,1,10000))}
 ${field('В голову, %',num('head',opts.head,0,100,.1))}${field('В конечности, %',num('limb',opts.limb,0,100,.1))}</div>
 ${row('В тело','<span id="bodyShare">'+fmt(100-opts.head-opts.limb)+'%</span>')}
 ${reactionButton()}
 ${compare?'':poolBar()}
 <div class="buttons">${compare?btn('run','Рассчитать сборки','primary'):btn('run','Рассчитать выбранные')+btn('all','Рассчитать состав · '+poolIds.size,'primary')}</div>
 </section><section><h2>Боеприпасы</h2>
 ${calibers.map(c=>{const a=ammoFor(db,opts,c);return `<div class="ammo">${itemSelect(esc(c),'ammo:'+c,'ammo',a.id,rounds(db,c).map(t=>({...t,name:t.name.replace('Патрон ','')+(rounds(db,c).filter(y=>y.name===t.name).length>1?' · '+t.id:'')})))}<details><summary>Бронебойность ${fmt(a.stats.Бронебойность||0)}% · кровь ${fmt(a.stats.Кровотечение||0)}%${a.stats.Горение?' · горение '+fmt(a.stats.Горение)+'%':''}</summary>${a.stats.Урон===-100?'<p>Патрон заменяет обычный урон стихийным. Стихийный урон в ТТК не входит.</p>':''}${showStats(a.stats)}</details></div>`}).join('')}</section></div></div>`
}
function fireLabel(w){
 return w.fire?'Горение +'+fmt(w.fire*100)+'%':'Без горения'
}
function fireStatus(gunIds,data){
 if(!gunIds.length)return ''
 const sources=gunIds.flatMap(id=>{
   const g=get('guns',id),w=configuredWeapon(db,opts,g)
   return w.fire?[{g,w}]:[]
 })
 const label=sources.length?'Горение учитывается':'Без горения'
 const note=sources.length?'Оружие с горением · '+sources.length+' из '+gunIds.length:
   'У выбранного оружия и патронов нет свойства «Горение».'
 const total=data.reduce((sum,line)=>sum+line.trials*line.values.length,0)
 const active=data.reduce((sum,line)=>sum+line.fireByMeter.reduce((n,x)=>n+x,0),0)
 const stats=sources.length&&total&&!running?'Бои с горением · '+fmt(active)+' из '+fmt(total):''
 const hint=sources.length?
   'Считаем бои, в которых горение действовало хотя бы один тик. При активной шкале цель теряет 2% HP/с, регенерация снижена на 5 п. п., эффективность лечения — на 65 п. п.':
   'В обоих режимах эффект включается автоматически. В разделе «ТТК → Боеприпасы» выберите патрон со свойством «Горение». Отдельный стат «Огненный урон» шкалу не заполняет.'
 return `<details class="fireStatus ${sources.length?'fireOn':''}" ${$('#chart .fireStatus[open]')?'open':''}>
   <summary><span>${icon('flame')}${label}</span><small>${note}</small>${stats?'<small>'+stats+'</small>':''}</summary>
   <p>${hint}</p>
   ${sources.map(({g,w})=>`<small><b>${esc(g.name)}</b> · ${esc(ammoFor(db,opts,g.cal).name)} · +${fmt(w.fire*100)}%</small>`).join('')}
 </details>`
}
function updateChart(){
 const el=$('#chart')
 if(!el)return
 const mini=mode==='build'
 const summary=mini?poolSummary(db,results,poolIds):null
 const {best,low}=summary||{}
 const compare=mode==='compare'
 const ids=mini?[...poolIds]:compare?compareIds:selected
 const overall=compare&&averageGuns
 const weighted=opts.method==='weighted'

 const aggregate=mini||overall
 const filter=aggregate?poolBar():''
 const data=(mini?(summary?['summary']:[]):ids).flatMap((id,i)=>{
   const r=mini?summary:results[id]
   if(!r)return []
   const pool=aggregate?r:null
   return [{name:mini?'Среднее':compare?esc(targets.find(t=>t.id===id).name):esc(get('guns',id).name),
     fireByMeter:r.fireByMeter,trials:pool?poolIds.size*(weighted?1:opts.n):r.n,
     values:pool?pool.avg:r.median,detail:r.detail,inRange:pool?.inRange,missing:pool?.missing,i}]
 })
 const timeout=aggregate?data.reduce((n,x)=>n+x.missing.reduce((a,b)=>a+b,0),0):ids.reduce((sum,id)=>sum+(results[id]?.missed||0),0)
 const showPool=!mini&&!compare&&!selected.length
 const fireGuns=aggregate||showPool?[...poolIds]:compare?[compareGun]:selected
 const poolResult=showPool?poolSummary(db,results,poolIds):null
 const fireData=poolResult?[{values:poolResult.avg,fireByMeter:poolResult.fireByMeter,trials:poolIds.size*(weighted?1:opts.n)}]:data
 const heading=mini||overall?'Средний ТТК':weighted?'ТТК по среднему урону':'Медиана ТТК'
 const subtitle=aggregate?poolIds.size+' ед. оружия':compare?get('guns',compareGun).name:'По дистанции'
 const png=compare&&!running&&data.length&&data.length===ids.length?btn('comparePng',icon('image')+'PNG','link','Сравнение в PNG'):''
 el.innerHTML=`<h2>${icon('chart')}${heading} <small>${esc(subtitle)}</small>${png}</h2>${weighted?'<small>Средний урон · '+(opts.weightedBleed==='on'?'с кровотечением':'без кровотечения')+'</small>':reloading()?'<small>Симуляция · с перезарядками</small>':''}${filter}
 ${showPool?'<small>По составу · '+poolIds.size+' ед. оружия</small>':''}
 ${fireStatus(fireGuns,fireData)}
 ${running?btn('stop','<span id="running">'+running+'</span> ×','link'):''}
 ${!compare&&!mini&&!selected.length?'<p>Добавьте оружие для сравнения на графике.</p>':
 !compare&&built.unsafe.length?'<p class="bad">Расчёт недоступен. Превышен лимит заражения.</p>':
 data.length?`${mini&&best?`<div class="danger">${img(get('guns',best))}<div><small>Самый страшный ган</small><strong>${esc(get('guns',best).name)}</strong></div><b>${sec(low)} · 0 м</b></div>`:''}<div id="plot"></div>
   ${overall?comparisonTable(data):!mini?data.map(x=>`<div class="legend"><i style="background:${lines[x.i]}"></i>${x.name}<b>${sec(x.values[0])} · 0 м</b></div>`).join(''):''}
 ${timeout?`<p>Без убийства за 60 с — ${timeout}. ${mini||overall?'Для таких точек полное среднее недоступно.':''}</p>`:''}
 `:
 running?'':compare?(compareIds.length?btn('run','Рассчитать сборки','primary'):'<p>Выберите сборки для сравнения.</p>'):btn(mini?'all':selected.length?'run':'pick:guns',mini?'Рассчитать все':selected.length?'Рассчитать выбранные':'Выбрать оружие','primary')}
 ${mini?'<a class="link more" href="#ttk">Сравнить оружие →</a><a class="link more" href="#compare" data-act="comparePool">Сравнить сборки по составу →</a>':''}`
 if($('#plot'))plot(data,mini)
}
function comparisonTable(data){
 const end=data[0].values.length-1
 const meters=[0,25,50,75,100,150].filter(d=>d<end-6).concat(end)
 const best=meters.map(d=>Math.max(...data.map(x=>x.values[d]??-Infinity)))
 return `<div class="comparison"><table><caption>Средний ТТК · больше — лучше</caption>
 <thead><tr><th>Сборка</th>${meters.map(d=>`<th>${d} м</th>`).join('')}</tr></thead>
 <tbody>${data.map(x=>`<tr><th><i style="background:${lines[x.i]}"></i>${x.name}</th>
 ${meters.map((d,i)=>`<td class="${x.values[d]===best[i]?'good':''}">${sec(x.values[d])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function plot(data,mini){
 const el=$('#plot'),w=el.clientWidth,h=mini?158:305,l=39,r=w-16,bottom=h-28
 const max=Math.max(...data.map(x=>x.values.length-1))
 const values=data.flatMap(x=>x.values.filter(Number.isFinite))
 const changed=(d)=>d>0&&data[0].inRange?.[d]!==data[0].inRange?.[d-1]&&!!data[0].inRange
 if(!values.length){el.innerHTML='<p>Нет конечных значений ТТК</p>';return}
 const yMax=Math.max(.2,Math.ceil(Math.max(...values)*5)/5)
 const x=d=>l+(r-l)*d/max,y=v=>bottom-(bottom-14)*v/yMax
 let content=''
 for(let i=0;i<5;i++){
  const t=yMax*i/4,dy=y(t),d=Math.round(max*i/4)
  content+=`<path d="M${l} ${dy}H${r}" stroke="var(--rule)" stroke-dasharray="4 4"/><text x="0" y="${dy+4}">${fmt(t)} с</text><text text-anchor="middle" x="${x(d)}" y="${h-4}">${d} м</text>`
 }
 if(data[0].inRange)for(let d=1;d<=max;d++){
   if(changed(d))content+=`<path d="M${x(d-.5)} 14V${bottom}" stroke="var(--muted)" opacity=".5" stroke-dasharray="3 5"/>`
 }
 data.forEach(line=>{
   const points=line.values.map((v,d)=>v==null?'':((d&&!changed(d)&&line.values[d-1]!=null?'L':'M')+x(d)+' '+y(v))).join(' ')
   if(mini&&!line.values.includes(null))content+=`<defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="var(--green)" stop-opacity=".2"/><stop offset="1" stop-color="var(--green)" stop-opacity="0"/></linearGradient></defs><path d="${points} L${r} ${bottom}H${l}Z" fill="url(#area)"/>`
   content+=`<path d="${points}" stroke="${lines[line.i||0]}" stroke-linejoin="round" fill="none" stroke-width="2"/>`
 })
 el.innerHTML=`<svg width="${w}" height="${h}">${content}</svg><div id="cursor"></div><div id="tooltip"></div>`
 el.onpointermove=e=>{
   const d=clamp(Math.round((e.clientX-el.getBoundingClientRect().left-l)/(r-l)*max),0,max)
   $('#cursor').style.cssText=`display:block;left:${x(d)}px`
   const tip=$('#tooltip')
   const guns=data[0].inRange?.[d]
   tip.innerHTML=`<b>${d} м</b>${guns?` · стволов в расчёте — ${guns}`:''}`+data.map(a=>{
     const info=a.detail?.[d],missing=a.missing?.[d]
     const value=missing?'нет полного среднего':sec(a.values[d])
     const detail=info?`${data.length===1?'<small>Базовый урон с точностью — '+fmt(info.damage,3)+'</small>':''}<small>Выстрелы — ${info.shots}${a.values[d]==null?'':' · '+fmt(a.values[d]*1000,1)+' мс'}</small>`:missing?`<small>Без убийства за 60 с — ${missing}</small>`:''
     const fire=a.fireByMeter[d]
     const fireInfo=fire==null?'':`<small>С горением · ${fire} из ${a.trials}</small>`
     return `<div style="color:${lines[a.i||0]}">${a.name} · ${value}${detail}${fireInfo}</div>`
   }).join('')
   tip.style.display='block';tip.style.left=clamp(x(d)+12,0,w-tip.offsetWidth)+'px'
 }
 el.onpointerleave=()=>{$('#cursor').style.display=$('#tooltip').style.display='none'}
}
function cardModel(compare){
 const hue=Number(getComputedStyle(document.documentElement).getPropertyValue('--h'))
 const common={hue,fmt,revision:db.rev}
 const entry=x=>({icon:x.armor.icon,hp:x.ehp,stats:summaryStats(x)})
 if(compare){
   const gun=get('guns',compareGun)
   const source=averageGuns?(poolList.find(p=>p.id===poolKey)?.name||'Мастерские')+' · '+poolIds.size+' шт.':gun.name+' +15'
   const method=opts.method==='weighted'?'Средний урон · '+(opts.weightedBleed==='on'?'с кровотечением':'без кровотечения'):
     'Симуляций на метр — '+opts.n+(reloading()?' · с перезарядками':' · без перезарядок')
   const subtitle=method+'   /   Точность '+fmt(opts.accuracy)+'%   /   Голова '+fmt(opts.head)+'%   /   Конечности '+fmt(opts.limb)+'%'
   const entries=compareIds.map(id=>{
     const t=targets.find(t=>t.id===id)
     return {...entry(t.built),name:id==='draft'?'Текущая · '+b.name:t.name,detail:armorTitle(t.b),
       values:averageGuns?results[id].avg:results[id].median}
   })
   return {...common,title:(averageGuns?'Средний ТТК':opts.method==='weighted'?'ТТК':'Медиана ТТК')+'  /  '+source,subtitle,entries}
 }
 const {armor,box,unsafe,supplies}=built
 const arts=b.arts.flatMap((a,i)=>{
   if(!a)return []
   const item=get('arts',a.id),picks=bonusChoices(item,a.extra)
   const bonuses=bonusLevels(item).flatMap((lvl,j)=>{
     const bonus=item.extra[picks[j]]
     return lvl<=a.l&&bonus?[[lvl,bonus[0]]]:[]
   })
   return [{...a,icon:item.icon,slot:i+1,name:item.name,rarity:rarities[a.r],bonuses}]
 })
 const e=entry(built)
 const subtitle=unsafe.length?'Превышен лимит · '+unsafe.join(' · '):
   'Пулестойкость '+fmt(built.s.Пулестойкость)+'   /   Живучесть '+fmt(built.s.Живучесть)+'%   /   Лечение '+fmt(e.stats.ehpPerSecond)+' приведённого HP/с'
 const equipment=[{...armor,label:b.armor?'Броня · +'+b.l:'Броня'},{...box,label:b.box?'Контейнер · '+arts.length+' из '+box.stats.Вместимость:'Контейнер'}]
 return {...common,title:b.name,subtitle,entries:[e],gear:{equipment,arts,buffs:supplies,unsafe:!!unsafe.length}}
}
async function cardForm(compare){
 const model=cardModel(compare)
 modal(compare?'Сравнение сборок':'Карточка сборки',`<div id="cardPreview"><canvas aria-label="Предпросмотр PNG"></canvas></div>
 <small role="status" id="cardStatus">Рисую карточку…</small>
 <div class="buttons"><button id="copyCard" disabled>${icon('copy')}Копировать</button><button id="downloadCard" class="primary" disabled>${icon('download')}Скачать PNG</button></div>`)
 const canvas=$('#cardPreview canvas'),status=$('#cardStatus'),download=$('#downloadCard'),copy=$('#copyCard')
 try{
   await renderCard(canvas,model)
   const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
   if(!png)throw Error()
   const file='SZCalc-'+model.title.replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,70)+'.png'
   status.textContent=canvas.width+' × '+canvas.height+' · PNG'
   download.disabled=false
   download.onclick=()=>{
     const a=document.createElement('a')
     a.href=URL.createObjectURL(png);a.download=file
     document.body.append(a);a.click();a.remove()
     setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }
   if(window.ClipboardItem&&navigator.clipboard?.write){
     copy.disabled=false
     copy.onclick=async()=>{
       try{
         await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
         status.textContent='Картинка скопирована. Вставьте её через Ctrl + V.'
       }catch{status.textContent='Браузер заблокировал копирование. Скачайте PNG.'}
     }
   }else copy.remove()
 }catch{status.textContent='Не удалось создать PNG в этом браузере.'}
}
const kindNames={build:'Сборки',preset:'Пресеты усилений',pool:'Составы оружия'}
const downloadButton=(kind,id)=>btn('export:'+kind+':'+id,icon('download'),'ghost','Экспорт')
function shareSources(){
 const loadout=({b,opts,selected})=>({kind:'build',name:b.name,b,opts,selected})
 return [
   {...loadout({b,opts,selected}),key:'draft',draft:true},
   ...saved.map((x,i)=>({...loadout(x),key:'build:'+i})),
   ...presets.map(x=>({...x,kind:'preset',key:'preset:'+x.id})),
   ...poolList.map(x=>({...x,kind:'pool',key:'pool:'+x.id}))
 ]
}
function shareDetail(x){
 if(x.kind==='build'){
   const box=get('boxes',x.b.box)
   return armorTitle(x.b)+' · '+box.name+(x.b.box?' · Артефакты '+x.b.arts.filter(Boolean).length+' / '+box.stats.Вместимость:'')
 }
 const type=x.kind==='pool'?'guns':'supply'
 return x.ids.slice(0,5).map(id=>get(type,id)?.name||'Недоступно').join(' · ')+(x.ids.length>5?' и ещё '+(x.ids.length-5):'')
}
function transfer(items,initial,preview){
 const importing=!!preview
 const groups=Object.entries(kindNames).map(([kind,title])=>{
   const rows=items.map((x,i)=>x.kind!==kind?'':`<label class="exchangeRow">
   <input type="checkbox" value="${i}" ${importing||x.key===initial?'checked':''}>
   <span><strong>${x.draft?'Черновик · ':''}<span data-entry="${i}">${esc(x.name)}</span></strong>
   <small>${esc(shareDetail(x))}</small></span></label>`).join('')
   return rows?`<div><h3>${title}</h3>${rows}</div>`:''
 }).join('')
 modal(importing?'Импорт данных':'Экспорт данных',`<div class="exchange">
 ${importing?'<p>Записи добавятся как новые. Совпадающие имена получат номер. Текущая сборка и выбранный состав останутся без изменений.</p>':
 '<p>Отметьте записи для обмена. Сборка включает усиления и настройки ТТК. Свой состав оружия можно добавить отдельно.</p>'}
 ${preview?.different?'<p class="bad">Версии sc-db отличаются. Характеристики предметов могут отличаться.</p>':''}
 ${preview?.errors.length?`<details class="bad" ${items.length?'':'open'}><summary>Пропущено записей · ${preview.errors.length}</summary>${preview.errors.map(e=>'<small>'+esc(e)+'</small>').join('')}</details>`:''}
 ${items.length?`<div class="listTools"><button id="allEntries">Выбрать всё</button><button id="clearEntries">Снять выбор</button><small id="entryCount"></small></div>
 <div class="exchangeItems">${groups}</div>`:''}
 <div class="buttons">${importing?'<button id="retryImport">Другой файл</button><button class="primary" id="commitImport">Импортировать</button>':
 '<button id="copyJSON">'+icon('copy')+'Копировать текст</button><button class="primary" id="saveJSON">'+icon('download')+'Скачать JSON</button>'}</div>
 <small id="exchangeStatus" role="status"></small></div>`)
 const checks=[...dialog.querySelectorAll('.exchangeRow input')]
 const selectedEntries=()=>checks.filter(c=>c.checked).map(c=>items[+c.value])
 const status=$('#exchangeStatus')
 function update(){
   const selected=selectedEntries()
   status.textContent=''
   if($('#entryCount'))$('#entryCount').textContent='Выбрано '+selected.length+' / '+items.length
   for(const id of ['#commitImport','#copyJSON','#saveJSON'])if($(id))$(id).disabled=!selected.length
   if(importing){
     const named=planImport(selected,{saved,presets,pools:{list:poolList}})
     let n=0
     const labels=dialog.querySelectorAll('[data-entry]')
     for(const c of checks)labels[c.value].textContent=c.checked?named[n++].name:items[+c.value].name
   }
 }
 for(const c of checks)c.onchange=update
 if(checks.length){
   $('#allEntries').onclick=()=>{for(const c of checks)c.checked=true;update()}
   $('#clearEntries').onclick=()=>{for(const c of checks)c.checked=false;update()}
 }
 update()
 if(importing){
   $('#retryImport').onclick=importForm
   $('#commitImport').onclick=()=>{
     const chosen=selectedEntries()
     let next
     try{next=commitShare(localStorage,chosen)}
     catch{status.textContent='Не удалось сохранить данные. Проверьте свободное место и разрешения браузера.';return}
     saved=next.saved;presets=next.presets;poolList=next.pools.list
     poolKey=next.pools.current
     poolIds=new Set(resolvePool(db,poolList.find(p=>p.id===poolKey)?.ids).map(g=>g.id))
     dialog.close();invalidate();toast('Импортировано записей · '+chosen.length)
   }
   return
 }
 function exportText(){
   try{return encodeShare(db,selectedEntries())}
   catch(e){status.textContent=e.message}
 }
 $('#saveJSON').onclick=()=>{
   const text=exportText()
   if(!text)return
   const list=selectedEntries()
   const file=list.length===1?list[0].name.replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,65):'набор-'+list.length
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
   a.download='SZCalc-'+file+'.json'
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   status.textContent='Файл подготовлен · '+a.download
 }
 $('#copyJSON').onclick=async()=>{
   const text=exportText()
   if(!text)return
   try{await navigator.clipboard.writeText(text);status.textContent='Скопировано. Отправьте текст другу целиком.'}
   catch{
     status.textContent='Скопируйте выделенный текст вручную.'
     const field=document.createElement('textarea')
     field.readOnly=true;field.value=text;status.append(field);field.select()
   }
 }
}
function importForm(){
 modal('Импорт данных',`<div class="exchange">
 <p>Откройте JSON-файл SZCalc или вставьте текст из сообщения. До подтверждения ничего не сохранится.</p>
 <label class="filePick"><span>Файл JSON · до 2 МБ</span><input id="shareFile" type="file" accept=".json,application/json"></label>
 <label><span>Текст из калькулятора</span><textarea rows="5" spellcheck="false" id="shareText" placeholder="Вставьте сюда скопированный текст"></textarea></label>
 <small class="bad" id="importError" role="alert"></small>
 <div class="buttons"><button class="primary" id="readShare">Проверить и выбрать</button></div></div>`)
 const file=$('#shareFile'),text=$('#shareText'),error=$('#importError')
 function preview(raw){
   try{
     const data=decodeShare(db,raw)
     transfer(data.items,null,data)
   }catch(e){error.textContent=e.message}
 }
 file.onchange=async()=>{
   const f=file.files[0]
   if(!f)return
   if(f.size>maxBytes){error.textContent='Размер файла превышает 2 МБ';file.value='';return}
   try{
     const raw=await f.text()
     if(dialog.open&&file.isConnected&&file.files[0]===f)preview(raw)
   }catch{error.textContent='Не удалось открыть файл.'}
   file.value=''
 }
 $('#readShare').onclick=()=>preview(text.value)
}

function storage(){
 return `<div class="top storeHeader"><h1>Хранилище сборок</h1><div class="storeActions">${btn('import',icon('upload')+'Импорт')}${btn('export',icon('download')+'Экспорт')}${btn('new',icon('plus')+'Новая сборка','primary')}</div></div>
 <p class="storeHint">Через импорт и экспорт можно делиться сборками, пресетами усилений (${presets.length}) и составами оружия (${poolList.length}).</p>
 <section>${saved.map(({b:x},i)=>`<div class="saved">${btn('open:'+i,img(get('boxes',x.box))+img(get('armor',x.armor))+`<div><strong>${esc(x.name)}</strong><small>${esc(armorTitle(x))} · ${esc(get('boxes',x.box).name)}</small></div>`,'ghost')}
 ${downloadButton('build',i)} ${btn('copy:'+i,icon('copy'),'ghost','Создать копию')}${btn('delete:'+i,icon('trash'),'ghost','Удалить')}</div>`).join('')||'<div class="blank">Сохраните сборку в калькуляторе, и она появится здесь.<br><br><a class="link" href="#build">Открыть калькулятор →</a></div>'}</section>`
}
const chartSize=new ResizeObserver(([entry])=>{
 if(entry)entry.target.style.setProperty('--stack-height',entry.contentRect.height+'px')
})
function render(){
 chartSize.disconnect()
 mode=location.hash==='#compare'?'compare':location.hash==='#store'?'store':location.hash==='#ttk'?'ttk':'build'
 built=build(db,b)
 if(mode==='compare')initTargets()
 if(!b.arts[active])active=Math.max(0,b.arts.findIndex(Boolean))
 $('#store').classList.toggle('active',mode==='store')
 $('#calc').classList.toggle('active',mode!=='store')
 $('#count').textContent=saved.length
 $('#rev').textContent=db.rev
 app.innerHTML=mode==='store'?storage():title()+(mode==='build'?`<div class="build">${gear()}<div class="stack middle">${inspector()}<section id="chart"></section></div><div class="stack" id="totals">${status()}${buffs()}</div></div>`:ttk())
 updateChart()
 const column=$('.ttk>.stack')
 if(column)chartSize.observe(column)
}

function modal(title,content){
 dialog.innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2>${btn('close',icon('x'),'ghost','Закрыть')}</div>${content}`
 if(!dialog.open)dialog.showModal()
}
function themeForm(){
 const modes=[['light','Белая'],['gray','Тёмно-серая'],['black','AMOLED']]
 const root=document.documentElement
 modal('Тема',`<div class="themes" role="group" aria-label="Основная тема">
 ${modes.map(([id,label])=>`<button data-theme-choice="${id}" aria-pressed="${root.dataset.theme===id}"><i aria-hidden="true"></i>${label}</button>`).join('')}
 </div><label class="spectrum"><span>Цвет акцента</span>
 <input id="hue" type="range" min="0" max="360" step="1" value="${root.style.getPropertyValue('--h')}"></label>
 <div class="buttons"><button id="themeReset">Сбросить</button>${btn('close','Готово','primary')}</div>`)
 const slider=$('#hue')
 const buttons=dialog.querySelectorAll('[data-theme-choice]')
 function apply(mode,hue){
   setPalette(mode,hue)
   for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.themeChoice===mode))
   slider.value=hue
   write('theme',{mode,hue})
 }
 for(const button of buttons)button.onclick=()=>apply(button.dataset.themeChoice,+slider.value)
 slider.oninput=()=>apply(root.dataset.theme,+slider.value)
 $('#themeReset').onclick=()=>apply('gray',79)
}
function favoriteButton(type,x){
 if(!x)return ''
 const on=stars.has(type+':'+x.id)
 const action=on?'Убрать из избранного':'В избранное'
 return `<button type="button" class="favorite ghost" data-act="favorite:${esc(type)}:${esc(x.id)}" aria-pressed="${on}" aria-label="${action} · ${esc(x.name)}" title="${action}">${icon('star')}</button>`
}
function itemSelect(title,key,type,id,list,none=''){
 const values=ordered(type,list,stars).map(x=>({...x,name:(stars.has(type+':'+x.id)?'★ ':'')+x.name}))
 return `<div class="starSelect">${field(title,select(key,id,values,none))}${favoriteButton(type,list.find(x=>x.id===id))}</div>`
}
function poolBar(){
 const options=[{id:'default',name:'Мастерские · 57'},...poolList.map(x=>({id:x.id,name:x.name+' · '+x.ids.length}))]
 return `<div class="poolBar">
 ${field('Состав оружия',select('pool',poolKey,options))}
 <div>${btn('newPool',icon('plus')+'Создать','link')}
 ${btn('editPool',icon('edit')+(poolKey==='default'?'Состав':'Изменить'),'link')}${poolKey!=='default'?downloadButton('pool',poolKey):''}</div>
 </div>`
}
function setPool(key,list=poolList){
 const match=list.find(x=>x.id===key)
 const current=match?.id||'default'
 if(!write('pools',{list,current}))return false
 poolList=list
 poolKey=current
 poolIds=new Set(resolvePool(db,match?.ids).map(g=>g.id))
 return true
}
function activatePool(key,list=poolList){
 if(!setPool(key,list))return
 dialog.close()
 invalidate()
}
function savePool(){
 const name=$('#poolName').value.trim(),ids=Array.from(context.picks)
 if(!name)return $('#poolName').focus()
 if(!ids.length)return
 const id=context.record?.id||crypto.randomUUID()
 if(poolList.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase())){
   $('#poolError').textContent='Такое название уже есть.'
   return
 }
 const next=[{id,name,ids},...poolList.filter(x=>x.id!==id)]
 activatePool(id,next)
}
function presetForm(){
 modal('Пресеты усилений',`<p>Применение заменит все текущие усиления. Сборка в хранилище изменится только после сохранения.</p>
 ${built.supplies.length?`<div class="preview"><small>Сейчас выбраны</small>${built.supplies.map(x=>esc(x.name)).join(' · ')}
 <form id="presetSave"><input id="presetName" aria-label="Название пресета" placeholder="Название пресета" maxlength="48" required><button class="primary">Сохранить</button></form></div>`:'<p>Чтобы создать пресет, сначала добавьте усиления.</p>'}
 <div id="presetList">${presets.map(p=>`<div class="preset">
 <strong>${esc(p.name)}</strong>
 <small>${p.ids.map(id=>esc(get('supply',id)?.name||'Недоступно')).join(' · ')}</small>
 <div>${btn('applyPreset:'+p.id,'Применить','link')}
 ${built.supplies.length?btn('updatePreset:'+p.id,'Обновить состав','ghost'):''}
 ${downloadButton('preset',p.id)}
 ${btn('renamePreset:'+p.id,icon('edit'),'ghost','Переименовать пресет')}
 ${btn('deletePreset:'+p.id,icon('trash'),'ghost','Удалить пресет')}</div></div>`).join('')||'<small>Сохранённых пресетов пока нет</small>'}</div>
 <p class="bad" id="presetError" role="status"></p>`)
 if($('#presetSave'))$('#presetSave').onsubmit=e=>{
   e.preventDefault()
   savePreset({id:crypto.randomUUID(),ids:built.supplies.map(x=>x.id)},$('#presetName').value)
 }
}
function savePreset(p,name){
 name=name?.trim().slice(0,48)
 if(!name)return
 if(presets.some(x=>x.id!==p.id&&x.name.toLowerCase()===name.toLowerCase())){
   $('#presetError').textContent='Такой пресет уже есть. Используйте «Обновить состав» или выберите другое название.'
   return
 }
 updatePresets([{...p,name},...presets.filter(x=>x.id!==p.id)])
}
function updatePresets(next){
 if(write('presets',next)){presets=next;presetForm()}
}
function presetAction(action,id){
 const p=presets.find(x=>x.id===id)
 if(!p)return
 if(action==='applyPreset'){
   const buffs=supplyPreset(db.supply,p.ids)
   if(!buffs){$('#presetError').textContent='Состав устарел. Обновите пресет.';return}
   b.buffs=buffs
   dialog.close();invalidate();toast('Выбран пресет «'+p.name+'»')
 }else if(action==='updatePreset'){
   if(confirm('Заменить содержимое «'+p.name+'» текущими усилениями?'))
     savePreset({...p,ids:built.supplies.map(x=>x.id)},p.name)
 }else if(action==='renamePreset'){
   savePreset(p,prompt('Название пресета',p.name))
 }else if(confirm('Удалить пресет «'+p.name+'»?'))updatePresets(presets.filter(x=>x.id!==id))
}
function picker(type,index){
 const making=type==='poolGuns'
 const guns=making||type==='gun'||type==='guns'
 const kind=guns?'guns':type
 const record=making&&index?poolList.find(p=>p.id===poolKey):null
 const picks=new Set(making&&index?poolIds:[])
 context={type,index,record,picks}
 const items=(guns?catalog:db[type]).filter(x=>type!=='guns'||!selected.includes(x.id))
 const categories=[...new Set(items.map(x=>x.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'))
 const hasRank=items.some(x=>x.rank)
 const title=making?(record?'Изменить состав':'Новый состав оружия'):
  ({armor:'Броня',boxes:'Контейнер',arts:'Артефакт',gun:'Оружие для сравнения · +15',guns:'Оружие · +15',supply:'Усиления'})[type]
 modal(title,`${making?`<input id="poolName" maxlength="48" aria-label="Название состава" placeholder="Название состава" value="${esc(record?.name||'')}">`:''}
 <input id="query" placeholder="Поиск по названию" aria-label="Поиск">
 <div class="filters ${hasRank?'two':''}">${field(type==='supply'?'Назначение':'Класс',select('filter','',categories.map(id=>({id,name:id})),'Все категории'))}
 ${hasRank?field('Ранг',select('rank','',ranks.map(id=>({id,name:id})),'Все ранги')):''}</div>
 <div class="listTools"><button id="onlyFav" aria-pressed="false">${icon('star')} Избранное</button>
 ${making?'<button id="pickedOnly" aria-pressed="false">Выбранные</button>':''}<small id="found"></small></div>
 ${making?`<div class="mass"><button id="pickAll">Добавить найденные</button><button id="pickCore">Добавить 57</button><button id="pickClear">Очистить</button></div>`:''}
 ${type==='supply'?'<p>Один предмет на каждое назначение. Еда и напиток с назначением «Усиление» заменяют друг друга.</p>':''}
 ${type==='arts'?'<div id="artDelta"></div>':''}
 ${type==='armor'&&b.armor?btn('choose:',icon('x')+'Снять броню','link'):type==='boxes'&&b.box?btn('choose:',icon('x')+'Снять контейнер','link'):''}
 <div id="list"></div>
 ${making?`<div class="poolFoot"><small id="poolCount"></small>${record?btn('deletePool',icon('trash'),'ghost','Удалить состав'):''}
 ${btn('savePool','Сохранить и выбрать','primary')}</div><small class="bad" id="poolError" role="status"></small>`:''}`)
 const query=$('#query'),group=dialog.querySelector('[data-key=filter]'),rank=dialog.querySelector('[data-key=rank]')
 const list=$('#list'),only=$('#onlyFav'),chosen=$('#pickedOnly')
 if(type==='arts'){
   const preview=$('#artDelta'),old=b.arts[index]
   const hint=()=>preview.textContent=(old?'Замена · '+get('arts',old.id).name:'Слот '+(index+1))+' — наведите на артефакт для сравнения'
   const show=e=>{
     const action=e.target.closest('.itemRow')?.querySelector('.choice')?.dataset.act
     if(!action)return
     const item=get('arts',action.split(':')[1])
     const next=withArtifact(db,b,index,item,defaults)
     preview.innerHTML='<strong>'+esc(item.name)+' · '+fmt(defaults.q)+'% · +'+defaults.l+'</strong>'+statDelta(next)
   }
   list.onpointerover=list.onfocusin=show
   list.onpointerleave=()=>{if(!list.contains(document.activeElement))hint()}
   context.resetDelta=hint
 }
 let matches=[]
 function count(){
   if(!making)return
   $('#poolCount').textContent='Выбрано — '+picks.size
   dialog.querySelector('[data-act=savePool]').disabled=!picks.size||!$('#poolName').value.trim()
   $('#pickAll').disabled=!matches.some(x=>!picks.has(x.id))
   $('#pickClear').disabled=!picks.size
 }
 const refresh=(keep=false)=>{
   const q=query.value.toLowerCase().trim(),scroll=keep?list.scrollTop:0
   matches=ordered(kind,items.filter(x=>
    (!group.value||x.group===group.value)&&(!rank?.value||x.rank===rank.value)&&
    (only.ariaPressed!=='true'||stars.has(kind+':'+x.id))&&
    (chosen?.ariaPressed!=='true'||picks.has(x.id))&&x.name.toLowerCase().includes(q)),stars)
   $('#found').textContent='Найдено '+matches.length
   context.resetDelta?.()
   list.innerHTML=matches.map(x=>{
     const sub=type==='arts'?x.main.map(([k])=>k).join(' · ')||'Дополнительные свойства':
       guns?x.cal+' · '+fmt(x.rpm)+' выстр/мин · '+fmt(1.25*x.startDamage)+' урона':
       type==='boxes'?x.stats.Вместимость+' сл. · '+fmt(x.stats['Внутренняя защита']||0)+'% защиты · '+fmt(x.stats.Эффективность)+'% эфф.':
       type==='armor'?fmt(armorBR(x.stats.Пулестойкость,x.id===b.armor?b.l:15))+' ПУ · +'+(x.id===b.armor?b.l:15):
       [x.group,...Object.entries(x.stats).filter(([k])=>k!=='Время действия').map(([k,v])=>k+' '+fmt(v))].join(' · ')
     const label=`<div><strong>${esc(x.name)}</strong><small>${x.rank?`<b style="color:${colors[Math.max(0,5-ranks.indexOf(x.rank))]}">${esc(x.rank)}</b> · `:''}${esc(sub)}</small></div>`
     return `<div class="itemRow">${making?
       `<button class="choice" data-pick="${esc(x.id)}" aria-pressed="${picks.has(x.id)}"><i></i>${img(x)}${label}</button>`:
       btn('choose:'+x.id,img(x)+label+icon('arrow'),'choice')}${favoriteButton(kind,x)}</div>`
   }).join('')||'<p>Ничего не найдено</p>'
   list.scrollTop=scroll
   count()
 }
 context.refresh=refresh
 for(const button of [only,chosen].filter(Boolean))button.onclick=()=>{
   button.ariaPressed=String(button.ariaPressed!=='true');refresh()
 }
 if(making){
   $('#poolName').oninput=()=>{$('#poolError').textContent='';count()}
   $('#pickAll').onclick=()=>{matches.forEach(x=>picks.add(x.id));refresh(true)}
   $('#pickCore').onclick=()=>{db.guns.forEach(x=>picks.add(x.id));refresh(true)}
   $('#pickClear').onclick=()=>{picks.clear();refresh()}
   list.onclick=e=>{
     const button=e.target.closest('[data-pick]')
     if(!button)return
     const id=button.dataset.pick
     if(picks.has(id))picks.delete(id);else picks.add(id)
     button.ariaPressed=String(picks.has(id))
     if(chosen.ariaPressed==='true')refresh(true);else count()
   }
 }
 if(rank)rank.onchange=()=>refresh()
 query.oninput=group.onchange=()=>refresh()
 refresh()
 ;(making&&!record?$('#poolName'):query).focus()
}
function modForm(){
 const q=edit.q,r=modRanges.findIndex((v,i)=>q<=v&&i>0)-1
 modal('Модуль · '+get('guns',context.id).name,`<div class="two">${field('Качество, %',num('mq',q,0,170,.01))}
 ${field('Редкость',`<strong id="modRare" style="color:${colors[r]}">${rarities[r]}</strong>`)}</div>
 ${Object.entries(parts).map(([k,n])=>itemSelect(n,'part:'+k,k,edit[k],db.mods[k],'Нет')).join('')}
 ${['acceleration','finish'].includes(edit.concept)?reloading()?'<p>Бонус действует в каждом магазине. Для стрельбы без пауз настройка задаётся при выключенных перезарядках.</p>':field('Бонус модуля',select('part:cycle',edit.cycle||'off',[
   {id:'off',name:edit.concept==='finish'?'Без магазина · бонус не действует':'Только первые 5 выстрелов'},
   {id:'on',name:'Повторять каждые '+get('guns',context.id).mag+' выстр. без пауз'}
 ]))+'<p>По желанию можно учитывать ёмкость только для бонуса первых или последних пяти пуль. Темп стрельбы остаётся постоянным.</p>':''}
 <div class="preview">${modPreview()}</div>
 <p>* Линейно по диапазону базы. Отдача и удобство не меняют заданную точность.</p>
 <div class="buttons">${btn('resetMod','Сбросить')}${btn('applyMod','Применить','primary')}</div>`)
}
function help(){
 modal('Как считается ТТК',`<article>
 <h3>Сборка</h3><p>Пулестойкость брони растёт по таблице заточки. Баффы артефактов зависят от качества и заточки. Дебаффы зависят от положения внутри редкости. Эффективность контейнера не влияет на заражения и их вывод.</p>
 <p>Сначала складываются заражения и вывод от артефактов. Внутренняя защита уменьшает только положительный остаток, кроме холода. Затем прибавляются собственные баффы и дебаффы контейнера в полном объёме. Лимиты — 10, для холода — 20. Временный вывод заражений препаратами не повышает лимиты контейнера.</p>
 <h3>Бой</h3><p>Первая пуля на 0 с. Точность определяет вероятность попадания. Доли головы и конечностей заданы среди попаданий. Дробь считается единым выстрелом. До начала падения действует ближний урон, между двумя точками он меняется линейно, затем сохраняется дальний урон до предела стрельбы. Интервал выстрелов равен 60 / скорострельность секунд. В симуляции можно включить полные перезарядки. Тогда после последней пули до следующей проходит время перезарядки, а бонусы первых и последних пуль работают в каждом магазине. У однозарядных моделей без указанной скорострельности время заряжания задаёт интервал в обоих режимах. По умолчанию «Термос» усиливает первые пять выстрелов боя, а у «Завершителя» нет последних пяти пуль. В настройках этих модулей можно отдельно включить повторение бонуса по ёмкости без пауз. Пластина поглощает только урон по телу. Голова и конечности не расходуют её прочность. В среднем уроне для поглощения берётся доля попаданий в тело с учётом точности. При поломке избыток урона проходит в здоровье.</p>
 <h3>Кровотечение</h3><p>При срабатывании прибавка к шкале равна B × 100 / (100 + C) / D × 20 × (1 − E). B — урон пули после пластины до учёта брони, C — пулестойкость с учётом бронебойности, D — живучесть в долях, E — доля защиты от кровотечения. При полном поглощении прибавка равна нулю.</p>
 <p>Защита от кровотечения уменьшает накопление. Сопротивление ослабляет штрафы к регенерации и эффективности лечения и урон от кровотечения. При 100% и выше шкала всё равно заполняется. Вывод снижает саму шкалу. Штраф вычитается из регенерации до деления на 5, даже если результат отрицательный. Только урон от пули по HP продлевает боевой режим на 5 секунд. Если HP закончились между пулями, ТТК равен времени смертельного тика.</p>
 <h3>Лечение и реакция</h3><p>Обычные усиления действуют с начала боя. Выбранное лечение включается после первой потери HP, выбранный бинт — при кровотечении от III уровня (500). Таймер бинта идёт с достижения порога. Бинт ждёт окончания аптечки, если она выбрана. Задержки задаются в окне «Время реакции». Мгновенное лечение прибавляется при использовании без множителя эффективности. Периодические эффекты обновляются 20 раз в секунду.</p>
 <h3>Горение</h3><p>В обоих режимах каждое попадание добавляет A × B / (100 + C) × 100 / (100 + H) к шкале. A — урон после множителей и пластины, B — сумма процентов горения оружия и патрона (100% = 100), C — пулестойкость с учётом бронебойности, H — защита от огня. Живучесть на шкалу не влияет.</p>
 <p>Пока шкала выше нуля, регенерация снижается на 5 п. п. до боевого делителя, эффективность лечения — на 65 п. п. Дополнительно цель теряет 2% HP/с. Повторные попадания пополняют шкалу без усиления штрафов. «Горение −N» выводит N единиц за секунду. Кровотечение действует независимо.</p>
 <p>Отдельный стат «Огненный урон», другие виды специального стихийного урона, чистый урон и уникальные триггеры без заданных формул не моделируются. Урон дроби не умножается на число дробин.</p>
 <h3>Средний урон</h3><p>Один бой на метр без случайных бросков. Урон каждого выстрела умножается на точность и средний множитель зоны попадания. По умолчанию кровотечение отключено. Если выбрать «С учётом шанса», накопление кровотечения умножается на вероятность срабатывания. Лечение и пластины работают в обоих вариантах. Это оценка ТТК по среднему урону. Она может отличаться от средней длительности случайных боёв.</p>
 <h3>Оружие</h3><p>Для отдельного сравнения доступны все ранги и классы с указанным уроном, включая обычные версии оружия и (А). По умолчанию в сводке 57 мастерских моделей. Создайте свой состав, чтобы изменить среднее и самого опасного противника. Звезда закрепляет предмет вверху списка. Пресеты усилений сохраняются отдельно от сборок. Все расчёты проводятся на +15.</p>
 <h3>Графики</h3><p>Для одного ствола показана медиана симуляций или время единственного боя в режиме среднего урона. В симуляции незавершённый бой за 60 с считается бесконечным для медианы. Среднее по составу считается на общей дистанции всех выбранных стволов. При незавершённом бое точка среднего пропускается. Самый страшный ган выбирается из текущего состава по полной серии на 0 м.</p>
 <p>Автоматический расчёт работает в режиме среднего урона и для серий до 30 симуляций при точности от 10%. Для больших серий используйте кнопки ТТК. Сохранённые сборки и черновик находятся в этом браузере.</p>
 </article>`)
}
function changeSupply(id,remove=false){
 const group=get('supply',id).group
 for(const [key,old] of Object.entries(b.buffs)){
   if(get('supply',old)?.group===group)delete b.buffs[key]
 }
 if(!remove)b.buffs[group]=id
}
function choose(id){
 const {type,index}=context
 if(type==='arts'){
   active=index
   b.arts[index]=newArt(get('arts',id),defaults)
 }
 if(type==='gun'){compareGun=id;averageGuns=false}
 if(type==='guns'){selected.push(id);dialog.close();draft();render();if(!results[id]&&!built.unsafe.length)run(false);return}
 if(type==='armor')equipArmor(b,id)
 if(type==='boxes'){
  const size=get(type,id).stats.Вместимость
  if(b.arts.slice(size).some(Boolean)&&!confirm('При смене контейнера артефакты из лишних слотов будут сняты. Продолжить?'))return
  b.box=id;b.arts=b.arts.slice(0,size);clip.clear()
 }
 if(type==='supply')changeSupply(id)
 dialog.close();invalidate()
}
document.addEventListener('input',e=>{
 const el=e.target
 if(el.dataset.key!=='q'||el.value===''||+el.value<85||+el.value>190)return
 const settings=dialog.contains(el),art=settings?edit:b.arts[active]
 changeArt(art,'q',el.value)
 if(settings)updateQuality(dialog,edit,true)
 else invalidate('quality')
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='name'){b.name=el.value.trim()||'Моя сборка';el.value=b.name;draft();return}
 if(!el.dataset.key)return
 const [k,i]=el.dataset.key.split(':')
 let v=el.value
 if(el.type==='number'){
  if(v===''){
    el.value=k==='q'?(dialog.contains(el)?edit:b.arts[active]).q:el.defaultValue
    return
  }
  v=clamp(+v,+el.min,+el.max)
  if(k==='n')v=Math.round(v)
 }
 if(k==='pool')return activatePool(v)
 if(['rare','q','l','extra'].includes(k)){
   const settings=dialog.contains(el),art=settings?edit:b.arts[active]
   if(k==='q'){
     el.value=v
     if(art.q===v)return
   }
   changeArt(art,k,v,get('arts',art.id),+i)
   if(settings)updateQuality(dialog,edit)
   else invalidate(k==='q'?'quality':false)
   return
 }
 if(dialog.contains(el)){
  if(k==='part'){edit[i]=v;modForm();return}
  if(k==='mq'){
    el.value=v
    edit.q=v
    const r=modRanges.findIndex((n,i)=>n>=v&&i>0)-1
    $('#modRare').textContent=rarities[r]
    $('#modRare').style.color=colors[r]
    dialog.querySelector('.preview').innerHTML=modPreview()
  }
  return
 }
 if(k==='armor')b.l=+v
 else if(k==='ammo')opts.ammo[i]=v
 else{
  if(['head','limb'].includes(k))v=Math.min(v,+(100-opts[k==='head'?'limb':'head']).toFixed(3))
  opts[k]=v
  el.value=v
 }
 invalidate(el.type==='number')
})
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-act]')
 if(!target)return
 const [a,i,j]=target.dataset.act.split(':')
 switch(a){
 case 'optimize':return qualityForm()
 case 'threshold':return shotForm()
 case 'buildPng':return cardForm(false)
 case 'comparePng':return cardForm(true)
 case 'close':return dialog.close()
 case 'import':return importForm()
 case 'export':return transfer(shareSources(),j?i+':'+j:i||'')
 case 'help':return help()
 case 'theme':return themeForm()
 case 'pick':return picker(i,+j)
 case 'choose':return choose(i)
 case 'defaults':return settingsForm()
 case 'reaction':return reactionForm()
 case 'saveDefaults':
   if(write('artDefaults',edit)){
     defaults={...edit}
     dialog.close();toast('Настройки сохранены')
   }
   return
 case 'slot':
   if(clip.paste(b.arts,+i)){active=+i;break}
   if(!b.arts[i])return picker('arts',+i)
   active=+i
   $('#loadout').outerHTML=gear()
   $('#inspector').outerHTML=inspector()
   return
 case 'clone':
   clip.take(b.arts[i])
   $('#loadout').outerHTML=gear()
   return
 case 'cancelPaste':
   clip.clear()
   $('#loadout').outerHTML=gear()
   return
 case 'comparePool':averageGuns=true;return
 case 'newPool':return picker('poolGuns',false)
 case 'editPool':return picker('poolGuns',true)
 case 'savePool':return savePool()
 case 'deletePool':
   if(context.record&&confirm('Удалить состав «'+context.record.name+'»?'))activatePool('default',poolList.filter(p=>p.id!==context.record.id))
   return
 case 'presets':return presetForm()
 case 'applyPreset':case 'deletePreset':case 'renamePreset':case 'updatePreset':return presetAction(a,i)
 case 'favorite':{
   const key=i+':'+j
   if(stars.has(key))stars.delete(key);else stars.add(key)
   if(!write('favorites',[...stars])){
     if(stars.has(key))stars.delete(key);else stars.add(key)
     return
   }
   if(dialog.open&&context?.refresh){
     context.refresh(true)
     if(i==='arts'&&b.arts[active]?.id===j&&$('#inspector'))$('#inspector').outerHTML=inspector()
   }
   else if(dialog.open&&Object.hasOwn(parts,i))modForm()
   else render()
   return
 }
 case 'singleGun':case 'averageGuns':
   if(averageGuns===(a==='averageGuns'))return
   if(a==='singleGun'&&!compareGun)return picker('gun')
   averageGuns=a==='averageGuns';break
 case 'addBuild':return buildPicker()
 case 'include':
   compareIds.push(i);dialog.close();break
 case 'exclude':compareIds=compareIds.filter(id=>id!==i);break
 case 'remove':b.arts[i]=null;break
 case 'unbuff':changeSupply(i,true);break
 case 'useBuff':changeSupply(i);break
 case 'mod':context={id:i};edit=structuredClone(opts.mods[i]||{q:100});return modForm()
 case 'resetMod':edit={q:100};return modForm()
 case 'applyMod':opts.mods[context.id]=edit;dialog.close();break
 case 'drop':selected=selected.filter(id=>id!==i);draft();return render()
 case 'stop':stop();return updateChart()
 case 'run':return run(false)
 case 'all':return run(true)
 case 'save':{
   if(!b.id)b.id=crypto.randomUUID()
   saved=[structuredClone({b,opts,selected}),...saved.filter(x=>x.b.id!==b.id)]
   if(write('saved',saved))toast('Сборка сохранена')
   if(mode==='compare')return invalidate()
   draft();return render()
 }
 case 'delete':
   if(confirm('Удалить «'+saved[i].b.name+'» из хранилища?')){
    saved.splice(i,1);write('saved',saved);render()
   }return
 case 'copy':case 'open':case 'new':
   const baseline=saved.find(item=>item.b.id===b.id)
   const dirty=JSON.stringify(baseline||emptyDraft())!==JSON.stringify({b,opts,selected})
   if(dirty&&!confirm('Заменить текущий черновик? Несохранённые изменения пропадут.'))return
   ;({b,opts,selected}=a==='new'?emptyDraft():structuredClone(saved[i]))
   if(a==='new'){
     if(poolKey!=='default')setPool('default')
     averageGuns=true;compareIds=null;shotGun=null;compareGun=undefined
   }
   if(a==='copy'){delete b.id;b.name+=' · копия'}
   active=0;clip.clear();location.hash='build';break
 default:return
 }
 invalidate()
})
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&clip.value&&!dialog.open){clip.clear();$('#loadout').outerHTML=gear()}
})
window.addEventListener('hashchange',()=>{
 dialog.close();clip.clear()
 if(mode==='compare'||location.hash==='#compare'||mode==='store')invalidate()
 else {
   render()
   if(mode==='ttk'&&!built.unsafe.length&&selected.some(id=>!results[id])&&(opts.method==='weighted'||(opts.n<=30&&opts.accuracy>=10)))run(true)
 }
 scrollTo(0,0)
})
window.addEventListener('resize',updateChart)
invalidate()
