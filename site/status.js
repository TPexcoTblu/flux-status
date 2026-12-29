const el = id => document.getElementById(id);
const zone = 'Europe/Kyiv';
const formatter = options => new Intl.DateTimeFormat('ru-RU',{timeZone:zone,...options});
const date = formatter({day:'numeric',month:'short'});
const clock = formatter({hour:'2-digit',minute:'2-digit',second:'2-digit'});
const calendar = formatter({year:'numeric',month:'numeric',day:'numeric'});
const count = rows => rows.filter(row=>row[1]===200).length;
const result = code => code===0?'Нет связи':code===-1?'Нет формы входа':'HTTP '+code;
let chosen=null, busy=false;

function setTheme(theme){
  document.documentElement.dataset.theme=theme;
  const label=theme==='dark'?'Включить светлую тему':'Включить тёмную тему';
  el('theme').title=label;
  el('theme').setAttribute('aria-label',label);
}
setTheme(document.documentElement.dataset.theme);
el('theme').onclick=()=>{
  saved=document.documentElement.dataset.theme==='light'?'dark':'light';
  setTheme(saved);
  try {localStorage.setItem('flux-theme',saved)} catch {}
};
systemTheme.addEventListener('change',()=>{if(!saved)setTheme(preferred())});

function status(kind,title,note){
  document.body.className=kind;
  el('symbol').setAttribute('d',kind==='good'?'M7.5 12l3 3 6-6':kind==='bad'?'M12 7v6m0 3v.1':'M12 7v5l3 2');
  el('state').textContent=title;
  el('last').textContent=note;
}

// Shift civil dates at noon to avoid skipping a day near a Kyiv DST change.
function daysEndingToday(now){
  const [d,m,y]=calendar.format(now).split('.').map(Number);
  return Array.from({length:30},(_,i)=>date.format(Date.UTC(y,m-1,d+i-29,12)));
}

function historyView(rows,days){
  const group=new Map(days.map(d=>[d,[]]));
  for(const row of rows)group.get(date.format(row[0]*1000))?.push(row);
  const shown=[...group.values()].flat();
  el('ratio').textContent=shown.length?'Успешно '+count(shown)+' из '+shown.length:'Нет проверок';
  el('first').textContent=days[0];
  const bars=el('bars');
  function describe(d){
    const a=group.get(d);
    return d+' · '+(a.length?'Успешно '+count(a)+' из '+a.length+' · Ошибок '+(a.length-count(a)):'Нет проверок');
  }
  function select(d){
    chosen=group.has(d)?d:null;
    el('detail').hidden=!chosen;
    el('detail').textContent=chosen?describe(chosen):'';
    for(const b of bars.children)b.setAttribute('aria-pressed',b.dataset.day===chosen);
  }
  // Preserve keyboard focus during automatic refreshes.
  if(bars.lastElementChild?.dataset.day!==days.at(-1)){
    bars.replaceChildren();
    for(const d of days){
      const b=document.createElement('button');
      b.dataset.day=d;
      b.onclick=()=>select(chosen===d?null:d);
      bars.append(b);
    }
  }
  for(const b of bars.children){
    const d=b.dataset.day,a=group.get(d);
    b.className=!a.length?'':count(a)===a.length?'ok':'fail';
    b.title=describe(d);
    b.setAttribute('aria-label',b.title);
  }
  select(chosen);
}

function render(rows){
  const [t,c]=rows.at(-1),now=Date.now(),days=daysEndingToday(now);
  const when=t*1000, today=days.at(-1)===date.format(when);
  const stamp=(today?'сегодня':date.format(when))+' в '+clock.format(when);
  if(now-when>1200000)status('stale','Нет свежих данных','Последняя проверка '+stamp);
  else if(c===200)status('good','Вход в Flux доступен','Проверено '+stamp);
  else status('bad','Вход в Flux недоступен',result(c)+' · Три попытки, '+stamp);
  historyView(rows,days);
  el('recent').replaceChildren();
  for(const [time,code,duration] of rows.slice(-5).reverse()){
    const row=document.createElement('div'),at=document.createElement('time');
    const dt=document.createElement('span'),out=document.createElement('span'),ms=document.createElement('span');
    row.className='entry';
    at.dateTime=new Date(time*1000).toISOString();
    at.textContent=clock.format(time*1000);
    dt.textContent=date.format(time*1000);
    at.append(dt);
    out.className=code===200?'result':'result error';
    out.textContent=result(code);
    ms.className='duration';
    ms.textContent=duration+' мс';
    row.append(at,out,ms);
    el('recent').append(row);
  }
}

async function load(){
  if(busy)return;
  busy=true;
  el('refresh').disabled=true;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch('checks.json',{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error();
    render(await response.json());
  }catch{
    status('stale','Статус неизвестен','Не удалось загрузить результаты проверок.');
  }finally{
    clearTimeout(timeout);
    busy=false;
    el('refresh').disabled=false;
  }
}
el('refresh').onclick=load;
load();
setInterval(load,60000);
