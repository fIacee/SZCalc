// Apply the saved palette before the first paint, independently of the current build.
function setPalette(mode,hue){
  const root=document.documentElement
  root.dataset.theme=['light','black'].includes(mode)?mode:'gray'
  root.style.setProperty('--h',Number.isFinite(hue)?Math.max(0,Math.min(360,hue)):79)
  document.querySelector('meta[name=theme-color]').content=({light:'#ffffff',gray:'#101215',black:'#000000'})[root.dataset.theme]
}
{
  let saved
  try{saved=JSON.parse(localStorage.getItem('sz2.theme'))}catch{}
  setPalette(saved?.mode,saved?.hue)
}
