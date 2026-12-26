const $=id=>document.getElementById(id),html=document.documentElement,body=document.body;
const icons={panel:'M3 4H21V20H3Z M9 4V20',plus:'M12 5V19 M5 12H19',terminal:'M4 6L10 12L4 18 M12 18H21',check:'M4 12L9 17L20 6',shield:'M12 2L20 5V12Q20 18 12 22Q4 18 4 12V5Z M12 8V12 M12 16V16.2',arrow:'M4 12H20 M14 6L20 12L14 18',up:'M12 20V4 M5 11L12 4L19 11',prompt:'M6 5L13 12L6 19',close:'M5 5L19 19 M5 19L19 5',down:'M6 9L12 15L18 9',moon:'M20 15A9 9 0 1 1 9 4A9 9 0 0 0 20 15Z',sun:'M12 7A5 5 0 1 0 12 17A5 5 0 1 0 12 7 M12 1V3 M12 21V23 M1 12H3 M21 12H23 M4 4L5 5 M19 19L20 20 M4 20L5 19 M19 5L20 4'};
function icon(e,name){e.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`}
document.querySelectorAll('[data-i]').forEach(e=>icon(e,e.dataset.i));
function el(tag,text){let e=document.createElement(tag);e.textContent=text;return e}
let daylight='p';
function syncTone(){
 const dark=html.hasAttribute('data-dark');
 html.dataset.tone=dark?'a':daylight;
 $('theme').setAttribute('aria-label',dark?'切换为日间 Indigo':'切换为夜间 Neutral');
 document.title='Angela · C / '+(dark?'Neutral':daylight==='p'?'Indigo+':'Indigo')+(html.hasAttribute('data-bold')?' Bold':'');
}
function theme(dark){html.toggleAttribute('data-dark',dark);icon($('theme'),dark?'sun':'moon');syncTone()}
const systemTheme=matchMedia('(prefers-color-scheme:dark)');
theme(systemTheme.matches);systemTheme.onchange=e=>theme(e.matches);
$('theme').onclick=()=>theme(!html.hasAttribute('data-dark'));
const looks={b:'Indigo',p:'Indigo+'},nav=document.querySelector('nav');
for(const summary of document.querySelectorAll('#tools summary')){
 summary.dataset.action=summary.querySelector('code').textContent.toLowerCase();
 summary.querySelector('[data-i="check"]').setAttribute('aria-label','已完成');
}
const isC=()=>html.dataset.look==='c';
function choose(k,bold=html.hasAttribute('data-bold')){
 daylight=k;
 html.toggleAttribute('data-bold',bold);
 $('bold').setAttribute('aria-pressed',bold);
 syncTone();
 for(const b of nav.children)b.setAttribute('aria-pressed',b.dataset.key===k);
 history.replaceState(null,'','#'+k+(bold?'-bold':''));
}
$('bold').onclick=()=>choose(daylight,!html.hasAttribute('data-bold'));
for(const control of [nav,$('bold'),$('theme')])control.onmousedown=e=>e.preventDefault();
for(const k of ['b','p']){let b=el('button',looks[k]);b.dataset.key=k;b.title=k==='b'?'原版靛蓝':'增强语义色';b.onclick=()=>choose(k);nav.append(b)}
const narrow=matchMedia('(max-width:800px)');function sidebar(open){body.classList.toggle('rail',open);$('nav').setAttribute('aria-expanded',open)}narrow.onchange=()=>sidebar(isC()?mode==='sessions':!narrow.matches);$('nav').onclick=()=>sidebar(!body.classList.contains('rail'));
const sessions=['远程命令菜单','键盘与视口适配','工具调用时间线','修复扫码权限提示','设计本地配对流程','整理开发文档'].map((title,i)=>({title,draft:'',messages:i?['这是「'+title+'」的示例会话。']:[]}));let current=sessions[0];const draft=$('draft'),palette=$('palette');let mode='',saved='',index=0,results=[];
function renderHistory(){let h=$('history');h.replaceChildren();sessions.forEach((s,i)=>{if(i===0||i===3)h.append(el('h3',i?'更早':'今天'));let b=el('button',s.title);b.setAttribute('aria-current',s===current);b.onclick=()=>switchTo(s);h.append(b)})}
function resize(){draft.style.height='auto';draft.style.height=Math.min(110,draft.scrollHeight)+'px'}
function switchTo(s){const returning=isC()&&mode==='sessions';closeMenu();if(returning&&s===current){draft.focus();return}current.draft=draft.value;current=s;draft.value=s.draft;$('topic').textContent=s.title;$('sample').hidden=s!==sessions.find(x=>x.title==='远程命令菜单');$('extra').replaceChildren(...s.messages.map(m=>el('p',m)));renderHistory();if(narrow.matches)sidebar(false);resize();$('scroll').scrollTop=0;if(returning)draft.focus()}
function create(){let s={title:'新会话 '+(sessions.length-5),draft:'',messages:[]};sessions.unshift(s);switchTo(s);draft.focus()}
$('plus').onclick=create;
const models=['GPT-6.3 Astra','GPT-6.2 Sol','GPT-6 Luna'];const cmds=[['/new','新建会话','Ctrl N',create],['/sessions','查找会话','',()=>menu('sessions')],['/model','切换模型','Ctrl L',()=>menu('model')],['/theme','切换明暗主题','',()=>{closeMenu();$('theme').click()}]];
function placeMenu(){
 if(!isC())return;
 const show=mode==='sessions';
 sidebar(show);
 if(show)document.querySelector('aside').prepend(palette);
 else document.querySelector('footer').prepend(palette);
}
function closeMenu(){if(!mode)return;mode='';placeMenu();palette.hidden=true;draft.value=saved;draft.removeAttribute('aria-activedescendant');resize()}
function menu(m){if(!mode)saved=draft.value;mode=m;draft.value=m==='root'?'/':'/'+m+' ';index=0;palette.hidden=false;render();draft.focus();resize()}
function render(){placeMenu();palette.hidden=false;let q=draft.value.slice(mode==='root'?1:mode.length+2).trim().toLowerCase();$('back').textContent=mode==='root'?'命令':mode==='sessions'?'‹  会话':'‹  模型';let list=mode==='root'?cmds:mode==='sessions'?sessions.map(s=>[s.title,s===current?'当前会话':'','',()=>switchTo(s)]):models.map(m=>[m,m===$('modelname').textContent?'当前模型':'Mundus','',()=>{$('modelname').textContent=m;closeMenu()}]);results=list.filter(row=>row.slice(0,2).join(' ').toLowerCase().includes(q));let box=$('choices');box.replaceChildren();if(!results.length)box.append(el('small','没有匹配项 · Esc 返回'));results.forEach(([a,b,c,run],i)=>{let e=el('button','');e.id='option-'+i;e.setAttribute('role','option');e.setAttribute('aria-selected',i===index);e.append(el('code',a),el('span',b),el('kbd',c));e.onmousedown=ev=>ev.preventDefault();e.onclick=run;box.append(e)});if(results.length)draft.setAttribute('aria-activedescendant','option-'+index);else draft.removeAttribute('aria-activedescendant')}
$('slash').onclick=()=>mode?closeMenu():menu('root');$('model').onclick=()=>menu('model');$('close').onclick=closeMenu;$('back').onclick=()=>mode==='root'?closeMenu():menu('root');
draft.oninput=()=>{resize();if(!draft.value.startsWith('/')){if(mode){if(draft.value)saved=draft.value;closeMenu()}return}if(!mode){mode='root';saved='';palette.hidden=false}if(isC()&&/^\/sessions(?:\s|$)/i.test(draft.value))mode='sessions';else if(mode!=='root'&&!draft.value.startsWith('/'+mode+' '))mode='root';index=0;render()};
function send(){if(mode){results[index]?.[3]();return}if(!draft.value.trim())return;let m='你 · '+draft.value;current.messages.push(m);$('extra').append(el('p',m));draft.value='';resize();$('scroll').scrollTop=$('scroll').scrollHeight}
$('send').onclick=send;draft.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}else if(mode&&results.length&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();index=(index+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;render();$('option-'+index).scrollIntoView({block:'nearest'})}};
document.onkeydown=e=>{if(e.key==='Escape'){if(mode)closeMenu();else if(narrow.matches)sidebar(false)}if(e.ctrlKey&&!e.altKey&&!e.metaKey&&['s','l','n','p'].includes(e.key)){e.preventDefault();if(isC()&&e.key==='s')return;if(e.key==='n')create();else menu(({s:'sessions',l:'model',p:'root'})[e.key])}};
const decision=document.querySelector('.approve'),original=decision.innerHTML;decision.onclick=e=>{let b=e.target.closest('button');if(b)decision.textContent=b.dataset.decision+' · 模拟'};$('permission').onclick=()=>{decision.innerHTML=original;switchTo(sessions.find(s=>s.title==='远程命令菜单'))};
function loadView(){const [key,variant]=location.hash.slice(1).split('-');choose(Object.hasOwn(looks,key)?key:'p',!key||variant==='bold')}
window.onhashchange=loadView;loadView();switchTo(current);
