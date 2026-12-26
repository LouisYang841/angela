'use strict';
const $=id=>document.getElementById(id),root=document.documentElement,input=$('draft'),list=$('objects');
function el(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
const system=matchMedia('(prefers-color-scheme:dark)');let day=location.hash==='#s'?'s':'b';
function tone(dark){root.toggleAttribute('data-dark',dark);root.dataset.tone=dark?'a':day;$('base').setAttribute('aria-pressed',day==='b');$('color').setAttribute('aria-pressed',day==='s');$('theme').textContent=dark?'☼':'◐'}
tone(system.matches);system.onchange=e=>tone(e.matches);$('theme').onclick=()=>tone(!root.hasAttribute('data-dark'));
for(const [id,k] of [['base','b'],['color','s']])$(id).onclick=()=>{day=k;tone(false)};
const label={new_session:'new',switch_session:'sessions',switch_model:'model',switch_agent:'agent',switch_agent_model:'agent-model',sub_sessions:'subs',select_variant:'variant',manage_mcp:'mcp',show_todos:'todos',show_tps:'tps',show_ttft:'ttft',show_cache:'cache',show_tree_usage:'usage',session_details:'details',summarize:'compact',generate_title:'title',export_session:'export',cycle_permission_mode:'permissions',toggle_help:'help',file_picker:'files'};
const groups=[['会话与模型','new_session switch_session switch_model switch_agent switch_agent_model sub_sessions select_variant undo sandbox quit'],['终端侧面板 · 不保证可远控','remote manage_mcp set_env select_notifications select_data_masking file_picker open_external_editor suspend'],['其他内置动作 · 按上下文出现','']];
const commands=catalog.map(([id,name,key])=>({id,name,key,cmd:label[id]||id.replaceAll('_','-')}));
const extra=[['skills','技能 &'],['custom','自定义命令'],['prompts','MCP Prompts'],['theme','切换明暗'],['inventory','能力清单']];
for(const [cmd,name] of extra)commands.push({cmd,name,key:'',id:'demo'});
const inventory=$('inventory');$('count').textContent=`${catalog.length} 个内置命令定义（含互斥开关、条件项）；下列 / 名称是原型映射，不是终端原生命令。`;
for(const [i,[title,ids]] of groups.entries()){
 inventory.append(el('h3',title));for(const c of commands.filter(x=>x.id!=='demo'&&groups.findIndex(([,s])=>!s||s.split(' ').includes(x.id))===i)){
  const row=el('div',''),desc=el('span',c.name);desc.append(el('small',c.id+'  '+c.key));row.append(el('code','/'+c.cmd),desc);inventory.append(row)
 }
}
for(const [title,text] of [['动态来源','自定义命令 · MCP Prompts · @ Agent · # 文件 · & 技能'],['编辑与会话','Tab 焦点 · Shift Tab 权限 · Ctrl P 命令 · Ctrl R 附件 · Ctrl X 删除会话 · Ctrl R 重命名会话 · Esc 取消/队列/停止'],['浏览与复制','↑↓ · Shift ↑↓ · g/G · u/d · b/f · H/L · c/y · 1–9 复制代码 · Space 展开 · Ctrl ↑ 父会话'],['原 Web 入口','PNG · Shell · 终端按键 · 方向键 · 历史浏览 · 上一题/下一题/备注 · 断开连接']])inventory.append(el('h3',title),el('p',text));
function full(show){$('info').hidden=!show;$('all').setAttribute('aria-pressed',show);$('all').textContent=show?'返回':'全量';$('scroll').scrollTop=0}
$('all').onclick=()=>full($('info').hidden);
const titles=['远程命令菜单','键盘与视口适配','工具调用时间线','修复扫码权限提示','设计本地配对流程','整理开发文档','模型选择与变体','窗口焦点','审查权限提示','终端历史记录','Markdown 表格','代码块复制'];
let serial=0;const session=name=>({id:++serial,name,draft:'',messages:[],scroll:0});const sessions=titles.map(session);let current=sessions[0],example=current;
const data={sessions,model:['GPT-6.3 Astra','GPT-6.2 Sol','GPT-6 Luna'],agent:['Coder','Explore','General','Plan','Co-design','Deep-research'],files:['web/src/Composer.tsx','web/src/Workspace.tsx','web/src/style.css','internal/remote/messages.go'],skills:['engineering-brutalism','semantic-oop-design'],subs:['审查交互','检查键盘事件'],variant:['low','medium','high'],mcp:['docs','workspace'],custom:['review-ui','check-build'],prompts:['summarize-changes','review-diff']};
const params={sessions:[['open','打开'],['rename','改名'],['delete','删除']],subs:[['open','打开'],['stop','停止']],model:[['use','使用']],agent:[['use','使用']],files:[['mention','引用']],skills:[['mention','引用']]};
const defaults={sessions:'open',model:'use',agent:'use',files:'mention',skills:'mention',subs:'open'};
const touch=matchMedia('(pointer: coarse), (max-width: 630px)');
let saved=null,ctx=null,rows=[],selected=0,active=0,pending=null,timer,rename=null,composing=false,frame;
function returnFocus(){
 if(touch.matches)input.blur();else input.focus({preventScroll:true});
}
function viewport(){
 const v=window.visualViewport;
 if(v && v.scale!==1)return;
 const h=Math.round(v?.height||window.innerHeight);
 root.style.setProperty('--visible',h+'px');
 root.style.setProperty('--top',(v?.offsetTop||0)+'px');
 document.body.classList.toggle('short',h<465);
 size();
}
function controls(){
 const editing=!!rename||!!pending;
 $('cancelEdit').hidden=!editing||!!ctx;
 document.body.classList.toggle('renaming',!!rename);
 $('send').textContent=ctx||rename?'↵':'↑';
 $('send').disabled=!!ctx && (ctx.data?!rows.length:!ctx.found.length);
 $('send').setAttribute('aria-label',ctx?.data?'确认选择':ctx?'选择命令':rename?'确认改名':'发送');
 $('slash').setAttribute('aria-expanded',String(!!ctx));
 $('prompt').setAttribute('aria-label',ctx?'收起选单':'聚焦输入框');
}
const say=text=>$('notice').textContent=text;
function size(){
 input.style.height='auto';input.style.height=Math.min(input.scrollHeight,104)+'px';
 const box=$('inputbox');box.style.removeProperty('--ghost-height');
 if(ctx?.data && $('suffix').textContent){
  const limit=Math.max(44,Math.min(104,Math.floor((window.visualViewport?.height||window.innerHeight)*.22)));
  box.style.setProperty('--ghost-height',Math.min(limit,Math.max(44,$('ghost').scrollHeight))+'px');
 }
 $('ghost').scrollTop=input.scrollTop;
}
function clearPending(){clearTimeout(timer);pending=null;$('pending').hidden=true;controls()}
function reset(){ctx=null;rename=null;rows=[];document.body.classList.remove('rail');$('palette').hidden=true;$('suffix').textContent='';$('mirror').textContent='';input.removeAttribute('aria-activedescendant');cancelAnimationFrame(frame);controls()}
function close(restore=true){reset();clearPending();if(restore&&saved){input.value=saved.value;input.setSelectionRange(saved.start,saved.end)}saved=null;size();say('')}
function openCmd(value){
 if(!saved)saved={value:input.value,start:input.selectionStart,end:input.selectionEnd};
 input.value=value;input.setSelectionRange(value.length,value.length);parse();returnFocus()
}
function show(s){current=s;$('topic').textContent=s.name;$('sample').hidden=s!==example;$('extra').replaceChildren(...s.messages.map(t=>el('p',t)));input.value=s.draft;size();$('scroll').scrollTop=s.scroll}
function go(s){close();current.draft=input.value;current.scroll=$('scroll').scrollTop;full(false);show(s);returnFocus()}
function key(s){return typeof s==='string'?s:s.name}
function preview(){const item=rows[selected];$('mirror').textContent=input.value;const name=item?key(item):'';const q=ctx.query;
 $('suffix').textContent=!item?'':q&&!name.toLowerCase().startsWith(q.toLowerCase())?' → '+name:(/\s$/.test(input.value)||q?'':' ')+name.slice(q.length);
 for(const [i,b] of [...list.children].entries())b.setAttribute('aria-selected',i===selected);
 $('position').textContent=rows.length?`${selected+1} / ${rows.length}`:'0 / 0';
 if(item){
  input.setAttribute('aria-activedescendant','obj'+selected);
  say(touch.matches?'滑动选目标 · 点左侧 〉收起 · ↵ 确认':'↑↓ 选对象 · Tab 补全 · Enter 提交 · Esc 取消');
 }else{input.removeAttribute('aria-activedescendant');say('没有匹配的对象')}
 controls();size();
}
function center(){if(!ctx?.data||!list.children.length)return;const h=list.children[0].offsetHeight;list.style.setProperty('--gap',Math.max(0,(list.clientHeight-h)/2)+'px');list.scrollTop=h*selected}
new ResizeObserver(center).observe(list);
list.onscroll=()=>{if(!ctx?.data||!rows.length)return;const n=Math.min(rows.length-1,Math.max(0,Math.round(list.scrollTop/list.children[0].offsetHeight)));if(n!==selected){selected=n;preview()}};
function objects(){const {cmd,op,query}=ctx;document.body.classList.add('rail');$('kind').textContent='/'+cmd+'  '+op;
 rows=data[cmd].filter(o=>key(o).toLowerCase().includes(query.toLowerCase()));selected=Math.max(0,rows.findIndex(o=>o===pending?.target||(!pending&&o===current)));if(query){const exact=rows.findIndex(o=>key(o)===query);if(exact>=0)selected=exact}
 list.replaceChildren();rows.forEach((item,i)=>{const b=el('button','');b.id='obj'+i;b.setAttribute('role','option');b.append(el('span',key(item)),el('small',item.id?'#'+item.id+(item===current?' · 当前':''):cmd));b.onmousedown=e=>e.preventDefault();b.onclick=()=>{selected=i;center();preview();returnFocus()};list.append(b)});center();preview();frame=requestAnimationFrame(center)
}
function options(items,paramsMode=false){const box=$('choices');box.replaceChildren();box.scrollTop=0;$('palette').hidden=paramsMode&&!items.length;$('palette').dataset.params=paramsMode;$('heading').textContent=items.length?`命令 · ${items.length}`:'无匹配命令';active=0;controls();
 items.forEach(([key,title,run,shortcut],i)=>{const b=el('button','');b.append(el('code',key),el('span',title),el('kbd',shortcut||''));b.setAttribute('aria-selected',paramsMode?ctx.op===key:i===0);b.onmousedown=e=>e.preventDefault();b.onclick=run;box.append(b)})}
function setOp(op){
 const target=rows[selected];
 openCmd('/'+ctx.cmd+' '+op+' ');
 const i=rows.indexOf(target);
 if(i>=0){selected=i;preview();center()}
}
function parse(){size();if(rename||composing)return;reset();say('');const text=input.value;if(!text.startsWith('/')){if(text&&pending)clearPending();if(!text&&saved)close();else saved=null;return}
 if(!saved)saved={value:'',start:0,end:0};const match=text.match(/^\/(\S*)(?:\s+([\s\S]*))?$/);if(!match)return;const cmd=match[1].toLowerCase(),tail=match[2]||'';
 if(Object.hasOwn(data,cmd)){
  const choices=params[cmd]||[],first=tail.split(/\s/)[0],explicit=choices.some(([op])=>op===first);const op=explicit?first:defaults[cmd]||'select';const query=explicit?tail.slice(first.length).trimStart():tail;
  ctx={cmd,op,query,data:true,explicit};objects();options(choices.map(([id,name])=>[id,name,()=>setOp(id)]),true);return
 }
 const found=commands.filter(c=>[c.cmd,c.name,c.id].some(s=>s.toLowerCase().includes(cmd))).sort((a,b)=>Number(b.cmd===cmd)-Number(a.cmd===cmd));ctx={cmd,found};options(found.map(c=>['/'+c.cmd,c.name,()=>run(c),c.key]));if(!found.length)say('没有匹配命令 · Esc 取消')
}
function run(c){if(!c)return;if(Object.hasOwn(data,c.cmd))return openCmd('/'+c.cmd+' ');if(c.cmd==='new'){const s=session('新会话 '+(serial+1));sessions.unshift(s);go(s);return}close();if(c.cmd==='theme')$('theme').click();else if(c.cmd==='inventory')full(true);else say('仅展示入口 · '+c.name+' · 未执行')}
function remove(item){
 if(!pending||pending.target!==item||Date.now()>pending.until){clearPending();pending={target:item,until:Date.now()+30000};$('pending').hidden=false;$('pending').textContent=`删除「${item.name}」 #${item.id} · 30 秒内再次输入 /sessions delete 并选同一会话 · Esc 取消`;
 timer=setTimeout(()=>{clearPending();say('删除请求已过期')},30000);reset();input.value='';size();say('不会删除真实会话');returnFocus();return}
 const i=sessions.indexOf(item);if(i<0)return close();sessions.splice(i,1);close();if(!sessions.length)sessions.push(session('新会话'));if(current===item)show(sessions[0]);say('已移除模拟会话 · '+item.name);returnFocus()
}
function submit(){if(composing)return;if(rename){if(!input.value.trim())return;rename.name=input.value.trim();$('topic').textContent=current.name;close();return}
 if(ctx?.data){const item=rows[selected];if(!item)return;const {cmd,op}=ctx;if(cmd==='sessions'){if(op==='delete')return remove(item);if(op==='rename'){reset();clearPending();rename=item;input.value=item.name;controls();size();input.focus();input.select();say(touch.matches?'输入新标题 · ↵ 保存':'输入新标题 · Enter 保存 · Esc 取消');return}return go(item)}
 close();if(cmd==='agent')$('agent').textContent=item;else if(cmd==='model')$('model').textContent=item+' ⌄';else if(cmd==='files'||cmd==='skills'){input.value+=(cmd==='files'?'#':'&')+item+' ';size()}else say(`模拟选择 · ${op} ${item} · 未执行`);returnFocus();return}
 if(ctx)return run(ctx.found[active]);if(!input.value.trim())return;clearPending();const line='你 · '+input.value;current.messages.push(line);$('extra').append(el('p',line));input.value='';size();$('scroll').scrollTop=$('scroll').scrollHeight
}
input.oncompositionstart=()=>composing=true;input.oncompositionend=()=>{composing=false;parse()};input.oninput=parse;input.onscroll=()=>$('ghost').scrollTop=input.scrollTop;
input.onkeydown=e=>{if(e.isComposing||composing||e.keyCode===229)return;if(e.key==='Enter'&&!e.shiftKey&&(!touch.matches||ctx||rename||e.ctrlKey||e.metaKey)){e.preventDefault();if(!e.repeat)submit();return}if(!ctx)return;const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
 if(step&&ctx.data&&rows.length){e.preventDefault();selected=Math.max(0,Math.min(rows.length-1,selected+step));center();preview()}
 else if(step&&ctx.found?.length){e.preventDefault();active=(active+step+ctx.found.length)%ctx.found.length;const bs=[...$('choices').children];bs.forEach((b,i)=>b.setAttribute('aria-selected',i===active));bs[active].scrollIntoView({block:'nearest'})}
 else if(e.key==='Tab'&&!e.shiftKey){if(ctx?.data&&rows.length){e.preventDefault();openCmd('/'+ctx.cmd+' '+(ctx.explicit?ctx.op+' ':'')+key(rows[selected]))}else if(ctx.found?.length){e.preventDefault();openCmd('/'+ctx.found[active].cmd)}}};
document.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){close();input.focus()}};
function dismissMenu(){close();returnFocus()}
$('cancelEdit').onclick=dismissMenu;
$('prompt').onclick=()=>ctx?dismissMenu():input.focus({preventScroll:true});
document.addEventListener('click',event=>{
 if(!ctx || event.target.closest('button,textarea,summary,a,#pending'))return;
 if(event.target.closest('#scroll,.palettehead,.asidehead')||event.target===list)dismissMenu();
});
$('slash').onclick=()=>ctx||rename?close():openCmd('/');$('model').onclick=()=>openCmd('/model ');$('agent').onclick=()=>openCmd('/agent ');$('send').onclick=submit;
const approval=document.querySelector('.approve'),initial=approval.innerHTML;approval.onclick=e=>{if(e.target.tagName==='BUTTON')approval.textContent=e.target.textContent+' · 已模拟'};$('permission').onclick=()=>{approval.innerHTML=initial;close();say('仅模拟 · 刷新页面可恢复全部测试会话')};
window.visualViewport?.addEventListener('resize',viewport);
window.visualViewport?.addEventListener('scroll',viewport);
window.addEventListener('resize',viewport);
show(current);viewport();controls();
