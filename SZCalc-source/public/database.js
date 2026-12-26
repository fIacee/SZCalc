const button=document.querySelector('#updateDB')
const status=document.querySelector('#dbStatus')
function report(message,error=false){
  status.classList.toggle('bad',error)
  status.textContent=message
}
const response=await fetch('data.json',{cache:'no-store'})
export const db=response.ok?await response.json():null
if(db){
  import('./app.js').catch(e=>{
    console.error(e)
    report('Не удалось открыть калькулятор. Проверьте версию файлов и базы.',true)
  })
}else{
  document.querySelector('#app').textContent='Локальный каталог недоступен. Нажмите «Обновить базу», чтобы загрузить его с GitHub.'
}
button.onclick=async()=>{
  button.disabled=true
  button.setAttribute('aria-busy','true')
  report('Проверяем sc-db на GitHub. Загрузка новой версии может занять несколько минут…')
  try{
    const r=await fetch('/api/update',{method:'POST',headers:{'X-SZCalc-Update':'1'}})
    if(r.status===404)return report('Перезапустите сервер через Start.cmd, чтобы подключить обновление.',true)
    const result=await r.json()
    if(!r.ok)return report(result.message,true)
    if(result.rev===db?.rev)return report('Установлена последняя версия sc-db · '+result.rev)
    if(!db)return location.reload()
    report('Загружена новая версия sc-db · '+result.rev+' ')
    const apply=document.createElement('button')
    apply.textContent='Применить и перезагрузить'
    apply.onclick=()=>location.reload()
    status.append(apply)
  }catch{
    report('Сервер недоступен. Проверьте, что запущен Start.cmd.',true)
  }finally{
    button.disabled=false
    button.removeAttribute('aria-busy')
  }
}
