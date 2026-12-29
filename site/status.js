const el = id => document.getElementById(id);
const zone = 'Europe/Kyiv';
const formatter = options => new Intl.DateTimeFormat('ru-RU',{timeZone:zone,...options});
const date = formatter({day:'numeric',month:'short'});
const clock = formatter({hour:'2-digit',minute:'2-digit',second:'2-digit'});
const calendar = formatter({year:'numeric',month:'numeric',day:'numeric'});

const result = code => code===0?'Нет связи':code===-2?'Другой адрес':code===-1?'Нет формы входа':'HTTP '+code;
let busy=false;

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


const hour=formatter({hour:'2-digit',hourCycle:'h23'});
const plural=new Intl.PluralRules('ru');
const forms={one:'проверка',few:'проверки',many:'проверок'};
const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const stamp=t=>date.format(t*1000)+' в '+clock.format(t*1000);
function status(kind,title,note){
  document.querySelector('.summary').className='summary '+kind;
  el('state').textContent=title;
  el('last').textContent=note;
}

function service(name,offset,expected,description){
  const node=el('service').content.querySelector('article').cloneNode(true);
  const find=selector=>node.querySelector(selector);
  const button=find('.row'),timeline=find('.timeline'),detail=find('.details');
  const ok=row=>row[1]===expected;
  let chosen=null;
  find('b').textContent=name;
  find('.explain').textContent=description;
  timeline.setAttribute('aria-label',name+' — история по дням');
  detail.id='detail-'+offset;
  button.setAttribute('aria-controls',detail.id);
  el('services').append(node);
  function expand(open){
    node.classList.toggle('expanded',open);
    detail.hidden=!open;
    button.setAttribute('aria-expanded',open);
    if(!open)select(null);
  }
  button.onclick=()=>expand(detail.hidden);
  function select(day){
    chosen=day;
    find('.daily').textContent=day?.title||'';
    for(const item of timeline.children)item.setAttribute('aria-pressed',item===day);
  }
  return (history,days)=>{
    const groups=new Map(days.map(d=>[d,[]]));
    const rows=[];
    for(const row of history){
      if(row.length<offset+3)continue;
      const sample=row.slice(offset,offset+3);
      const group=groups.get(date.format(sample[0]*1000));
      if(group){group.push(sample);rows.push(sample)}
    }
    const last=rows.at(-1);
    const state=!last||Date.now()-last[0]*1000>1200000?'stale':ok(last)?'good':'bad';
    node.classList.remove('good','bad','stale');
    node.classList.add(state);
    const label=state==='good'?'Доступен':state==='bad'?'Ошибка':'Нет свежих данных';
    find('i').title=label;
    button.setAttribute('aria-label',name+'. '+label+'. Подробности');
    find('.count').textContent=rows.length+' '+forms[plural.select(rows.length)];
    find('.ratio').textContent=rows.length?number.format(100*rows.filter(ok).length/rows.length)+'% успешно':'Нет данных';
    find('.reading').textContent=last?stamp(last[0])+' · '+result(last[1])+' · '+last[2]+' мс':'Ожидаем первую проверку';
    if(timeline.lastElementChild?.dataset.day!==days.at(-1)){
      timeline.replaceChildren();
      chosen=null;
      for(const d of days){
        const day=document.createElement('button');
        day.className='day';
        day.dataset.day=d;
        for(let i=0;i<3;i++)day.append(document.createElement('span'));
        day.onclick=()=>{expand(true);select(chosen===day?null:day)};
        timeline.append(day);
      }
    }
    for(const day of timeline.children){
      const d=day.dataset.day,samples=groups.get(d);
      const slots=[[],[],[]];
      for(const sample of samples)slots[Math.floor(Number(hour.format(sample[0]*1000))/8)].push(sample);
      slots.forEach((slot,i)=>{
        day.children[i].className=!slot.length?'':slot.every(ok)?'pass':slot.some(ok)?'mixed':'fail';
      });
      day.title=d+' · '+(samples.length?'Успешно '+samples.filter(ok).length+' из '+samples.length:'Нет проверок');
      day.setAttribute('aria-label',day.title);
    }
    select(chosen);
    return {name,state,last,rows,ok};
  };
}

const probes=[
  service('Панель Flux',3,303,'Панель должна перенаправить гостя на страницу входа (HTTP 303).'),
  service('Служба входа',0,200,'Страница должна открыться и показать форму входа (HTTP 200).')
];
function render(history){
  const [d,m,y]=calendar.format(Date.now()).split('.').map(Number);
  const days=Array.from({length:30},(_,i)=>date.format(Date.UTC(y,m-1,d+i-29,12)));
  el('range').textContent=days[0]+' — '+days.at(-1);
  const services=probes.map(probe=>probe(history,days));
  const failures=services.filter(s=>s.state==='bad');
  const latest=Math.max(...services.map(s=>s.last?.[0]||0));
  if(failures.length){
    status(failures.length===2?'bad':'partial',failures.length===2?'Оба сервиса недоступны':'Частичный сбой',
      failures.map(s=>s.name+' — '+result(s.last[1])).join('. ')+'. Проверено '+stamp(latest)+'.');
  }else if(services.some(s=>s.state==='stale')){
    status('stale','Нет свежих данных',latest?'Последняя проверка '+stamp(latest)+'.':'Ожидаем данные мониторинга.');
  }else{
    status('good','Оба сервиса работают','Панель и страница входа доступны. Проверено в '+clock.format(latest*1000)+'.');
  }
  const recent=services.flatMap(s=>s.rows.slice(-5).map(row=>({row,name:s.name,ok:s.ok(row)})));
  el('recent').replaceChildren();
  for(const {row:[t,c,ms],name,ok} of recent.sort((a,b)=>b.row[0]-a.row[0])){
    const entry=document.createElement('div');
    entry.className='entry';
    const at=document.createElement('time'),title=document.createElement('b');
    const code=document.createElement('span'),duration=document.createElement('small');
    at.dateTime=new Date(t*1000).toISOString();
    at.textContent=stamp(t);
    title.textContent=name;
    code.textContent=result(c);
    if(!ok)code.className='problem';
    duration.textContent=ms+' мс';
    entry.append(title,at,code,duration);
    el('recent').append(entry);
  }
}

el('toggle').onclick=()=>{
  const log=el('log');
  log.hidden=!log.hidden;
  el('toggle').setAttribute('aria-expanded',!log.hidden);
  el('toggle').querySelector('span').textContent=log.hidden?'История проверок':'Скрыть историю';
};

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
    render([]);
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
