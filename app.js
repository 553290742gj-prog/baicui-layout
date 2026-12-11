/* 百萃排版 — all drafts stay in this browser until explicitly exported. */
(()=>{'use strict';
const C=BaicuiCore,$=s=>document.querySelector(s),app=$('#app'),sheet=$('#sheet');
let saveRevision=0;
const histories=new Map();
const state={docs:[],shop:null,route:'home',id:null,active:null,selection:null,db:null,saveQueue:Promise.resolve(),pending:false,saveError:false,undo:null,shopTarget:null,workingShop:null};
const icons={back:'<path d="m14 5-7 7 7 7"/>',shop:'<path d="M3 9h18l-2-6H5L3 9Zm1 0v11h16V9M9 20v-7h6v7M3 9c0 4 5 4 5 0 0 4 8 4 8 0 0 4 5 4 5 0"/>',more:'<circle cx="5" cy="12" r=".7"/><circle cx="12" cy="12" r=".7"/><circle cx="19" cy="12" r=".7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',text:'<path d="M4 5h16M12 5v15M8 20h8"/>',image:'<rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',file:'<path d="M6 2h8l5 5v15H6zM14 2v6h5"/>',pdf:'<path d="M6 2h8l5 5v15H6zM14 2v6h5M9 13h7M9 17h5"/>',copy:'<rect x="8" y="7" width="12" height="14" rx="1"/><path d="M16 7V3H4v14h4"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v7h16v-7"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',plus:'<path d="M12 4v16M4 12h16"/>',list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'};
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[k]||icons.file}</svg>`;
const e=C.escape;const doc=()=>state.docs.find(d=>d.id===state.id);const block=()=>doc()?.blocks.find(b=>b.id===state.active);
const typeName={guide:'来店指南',story:'人物故事',event:'活动通知'};
const clone=x=>JSON.parse(JSON.stringify(x));
function toast(message,undo){const box=$('#toast');box.innerHTML=e(message)+(undo?'<button data-act="undo">撤销</button>':'');box.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>box.classList.remove('show'),undo?9000:4300);}
function status(text,error=false){const n=$('#save-state');if(n){n.textContent=text;n.classList.toggle('storage-error',error);}}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('baicui-editor',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function getDB(){return new Promise((resolve,reject)=>{const tx=state.db.transaction('state'),r=tx.objectStore('state').get('library');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function storeDB(value){return new Promise((resolve,reject)=>{const tx=state.db.transaction('state','readwrite');tx.objectStore('state').put(value,'library');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function persist(){const revision=++saveRevision;state.pending=true;status('保存中…');const value=clone({version:1,docs:state.docs,shop:state.shop});state.saveQueue=state.saveQueue.then(()=>{if(!state.db)throw Error('无法打开本机存储');return storeDB(value);}).then(()=>{if(revision===saveRevision){state.pending=false;state.saveError=false;status('已保存到本机');}}).catch(()=>{state.pending=false;state.saveError=true;status('保存失败，请导出草稿备份',true);toast('本机保存失败，请立即导出草稿文件备份');});return state.saveQueue;}
function history(){const d=doc();if(!d)return null;if(!histories.has(d.id))histories.set(d.id,new ArticleHistory(d));return histories.get(d.id);}
function refreshHistoryButtons(){const h=history();document.querySelectorAll('[data-act="history-undo"]').forEach(n=>n.disabled=!h?.past.length);document.querySelectorAll('[data-act="history-redo"]').forEach(n=>n.disabled=!h?.future.length);}
function touch(key=null){const d=doc();if(d){d.updated=Date.now();history()?.record(d,key);}persist();refreshHistoryButtons();refreshOutlineButton();queueLivePreview();}
function restoreHistory(direction){const h=history(),d=doc(),restored=h?.[direction]();if(!d||!restored)return;state.docs[state.docs.indexOf(d)]={...restored,updated:Date.now()};state.selection=null;if(!restored.blocks.some(b=>b.id===state.active))state.active=null;persist();editor();refreshHistoryButtons();}
async function resolveAsset(src){if(!src||src.startsWith('data:'))return src||'';if(!C.safeImage(src))throw Error('图片地址不受支持');const r=await fetch(src);if(!r.ok)throw Error('图片暂时无法读取，请联网重试');return readFile(await r.blob());}
function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('文件读取失败'));r.readAsDataURL(file);});}
async function hydrate(d){const result=clone(d);for(const b of result.blocks)if(b.type==='image')b.src=await resolveAsset(b.src);result.shop=C.cleanShop(result.shop||state.shop);result.shop.wechat=await resolveAsset(result.shop.wechat);result.shop.mini=await resolveAsset(result.shop.mini);return result;}
function safeFilename(s){return String(s||'未命名文章').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,70);}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function selected(){const selection=window.getSelection();if(!selection||selection.rangeCount===0)return;const node=selection.anchorNode;const el=node?.nodeType===1?node:node?.parentElement;const area=el?.closest('[data-edit]');if(!area)return;const b=doc()?.blocks.find(b=>b.id===area.dataset.edit);if(!b)return;const range=selection.getRangeAt(0);if(!area.contains(range.endContainer))return;const before=document.createRange();before.selectNodeContents(area);before.setEnd(range.startContainer,range.startOffset);const start=before.toString().length;state.selection={block:b.id,start,end:start+range.toString().length};}
document.addEventListener('selectionchange',selected);
function nav(route,id){clearPhotoReorder();histories.get(state.id)?.boundary();state.route=route;if(id&&id!==state.id)followPreview=true;if(id)state.id=id;state.active=null;state.selection=null;render();window.scrollTo(0,0);}
function shell(content){return `<div class="shell">${content}</div>`;}
function home(){const list=[...state.docs].sort((a,b)=>b.updated-a.updated);app.innerHTML=shell(`<header class="topbar"><div class="brand">百萃排版</div><div class="top-actions"><button class="text-btn" data-act="import">导入草稿</button><button class="icon-btn" data-act="shop" aria-label="店铺信息">${icon('shop')}</button></div></header><main class="home"><div class="eyebrow">自由写，自由排</div><div class="home-heading"><div><h1>我的文章</h1><p class="sub">从空白开始，选一种喜欢的样式</p></div><button class="primary" data-act="new">写一篇</button></div><div>${list.length?list.map(d=>{const photo=d.blocks.find(b=>b.type==='image'&&C.safeImage(b.src));return `<div class="draft"><button class="draft-open" data-act="open" data-id="${e(d.id)}"><div class="draft-copy"><h2>${e(d.title||'未命名文章')}</h2><div class="meta">${({clean:'简洁',airy:'留白',warm:'温润'})[d.style]||'自由排版'} · 本机草稿</div></div>${photo?`<img class="draft-img" src="${e(C.safeImage(photo.src))}" alt="文章图片">`:'<div class="draft-img draft-placeholder">百</div>'}</button><button class="icon-btn draft-menu" data-act="draft-menu" data-id="${e(d.id)}" aria-label="${e(d.title)}的更多操作">${icon('more')}</button></div>`;}).join(''):'<p class="empty">还没有草稿。<br>写一篇，或导入手机保存的文件。</p>'}</div><p class="home-note">草稿保存在当前浏览器。iPad 与电脑之间请用文件接续。<br><button data-act="help">第一次使用？看看怎么交给电脑</button></p></main><div class="new-mobile"><button class="primary" data-act="new">写一篇</button></div>`);}
function editor(){clearPhotoReorder();const d=doc();if(!d)return nav('home');const previewTop=$('.live-preview')?.scrollTop||0;history();app.innerHTML=shell(`<header class="topbar edit-nav"><button class="icon-btn" data-act="home" aria-label="返回我的文章">${icon('back')}</button><div class="history-actions"><button class="icon-btn" data-act="history-undo" aria-label="撤销修改" title="撤销修改" ${history()?.past.length?'':'disabled'}>↶</button><button class="icon-btn" data-act="history-redo" aria-label="重做修改" title="重做修改" ${history()?.future.length?'':'disabled'}>↷</button></div><div><button class="text-btn" data-act="article-style">样式</button><button class="text-btn" data-act="preview">预览</button></div></header><div id="save-state" class="save-state ${state.saveError?'storage-error':''}">${state.saveError?'保存失败，请导出备份':'已保存到本机'}</div><div class="edit-workspace"><main class="editor ${e(d.template)} style-${e(d.style||'airy')}"><textarea class="edit-title" rows="1" aria-label="文章标题" id="doc-title" placeholder="写一个标题">${e(d.title)}</textarea><input class="edit-subtitle" id="doc-subtitle" aria-label="文章副标题" placeholder="副标题（可不填）" value="${e(d.subtitle)}"><div id="blocks">${insertControl('start')}${d.blocks.map(b=>renderBlock(b)+insertControl(b.id)).join('')}</div><section class="document-settings"><label class="check"><input type="checkbox" id="include-shop" ${d.includeShop?'checked':''}>文末加入地址与营业时间</label><label class="check"><input type="checkbox" id="include-qr" ${d.includeQr?'checked':''}>文末加入联系二维码</label><button data-act="shop">编辑门店信息与二维码</button></section></main><aside class="live-preview" aria-label="实时文章预览" tabindex="0"><div class="live-label"><strong>实时预览</strong><button class="preview-follow" data-act="toggle-preview-follow">${followPreview?'暂停跟随':'恢复跟随'}</button></div><div id="live-paper">${paper(d)}</div></aside></div><div class="bottom-tools editor-tools"><div class="bottom-inner"><button class="tool" data-act="add-text">${icon('text')}加文字</button><button class="tool" data-act="add-image">${icon('image')}加照片</button>${outlineButton(d,true)}</div></div>`);if(followPreview)positionLivePreview();else $('.live-preview').scrollTop=previewTop;}
function imageFrame(b){
  const width=C.imageWidth(b.imageWidth);
  return `<div class="image-frame" style="width:${width}%"><img src="${e(C.safeImage(b.src))}"${imageStyle(b)} alt="${e(b.caption||'文章照片')}" draggable="false"><button type="button" class="image-reorder" data-reorder aria-label="拖动照片换位置" title="拖动照片换位置"><span aria-hidden="true">☰</span></button><button type="button" class="image-resize" data-resize role="slider" aria-label="拖动调整图片宽度" aria-valuemin="30" aria-valuemax="100" aria-valuenow="${width}" aria-valuetext="${width}%"><span aria-hidden="true">↔</span></button></div>`;
}
function imageStyle(b){return b.cropRatio?' style="aspect-ratio:'+Number(b.cropRatio)+';height:auto;object-fit:cover;object-position:center '+(Number(b.cropY)||50)+'%;"':'';}
function renderBlock(b){const active=b.id===state.active;let content;if(b.type==='image')content=imageFrame(b)+(b.caption?`<figcaption>${e(b.caption)}</figcaption>`:'');else content=`<${b.type==='heading'?'h2':'p'} class="block-text" style="${blockCss(b)}" contenteditable="true" spellcheck="false" data-edit="${e(b.id)}" data-placeholder="点这里写文字" role="textbox" aria-multiline="true" aria-label="${b.type==='heading'?'小标题':'正文段落'}">${C.renderText(b.text,b.marks)}</${b.type==='heading'?'h2':'p'}>`;
return `<section class="block ${active?'active ':''}${b.align==='center'?'center':''}" data-block="${e(b.id)}">${content}${active?tools(b):''}</section>`;}
function tools(b){return `<div class="block-tools" contenteditable="false">${b.type==='image'?'<button class="small" data-act="replace-image">换照片</button><button class="small" data-act="block-style">图片样式</button>':'<button class="small emphasis" data-act="mark">标重点</button><button class="small" data-act="block-style">文字样式</button>'}<button class="small" data-act="block-more" aria-label="这一段的更多操作">更多</button></div>`;}
function moreBlock(b){modal('这一段',row('up','上移','把内容往前放')+row('down','下移','把内容往后放')+(b.type==='image'?row('image-caption','编辑图注','为照片加一句说明'):row('unmark','清除重点','保留文字，恢复普通颜色'))+row('remove','移除这一段','可用撤销恢复'));}
function activate(id){if(state.active===id)return;state.active=id;document.querySelectorAll('.block').forEach(n=>{n.classList.toggle('active',n.dataset.block===id);n.querySelector('.block-tools')?.remove();});const b=block(),n=[...document.querySelectorAll('.block')].find(n=>n.dataset.block===id);if(b&&n)n.insertAdjacentHTML('beforeend',tools(b));positionLivePreview();}
function updateBlockView(b){const old=[...document.querySelectorAll('.block')].find(n=>n.dataset.block===b.id);if(old)old.outerHTML=renderBlock(b);}
function paper(d){const shop=d.shop||state.shop;let html=`<article class="paper ${e(d.template)} style-${e(d.style||'airy')}"><h1>${e(d.title||'未命名文章')}</h1>${d.subtitle?`<p class="subtitle">${e(d.subtitle)}</p>`:''}`;for(const b of d.blocks){if(b.type==='image'){const src=C.safeImage(b.src);if(src)html+=`<figure class="article-block" data-preview-block="${e(b.id)}" style="width:${C.imageWidth(b.imageWidth)}%;margin-left:auto;margin-right:auto;"><img src="${e(src)}"${imageStyle(b)} alt="${e(b.caption||'文章照片')}">${b.caption?`<figcaption>${e(b.caption)}</figcaption>`:''}</figure>`;}else html+=`<${b.type==='heading'?'h2':'div'} class="article-block" data-preview-block="${e(b.id)}" style="${blockCss(b,true)}">${C.renderText(b.text,b.marks)}</${b.type==='heading'?'h2':'div'}>`;}
if(d.includeShop)html+=`<section class="shop-footer"><h3>${e(shop.name)}</h3><dl>${[['地址',shop.address],['营业时间',shop.hours],['联系电话',shop.phone]].filter(x=>x[1]).map(([k,v])=>`<dt>${k}</dt><dd>${e(v).replace(/\n/g,'<br>')}</dd>`).join('')}</dl></section>`;
if(d.includeQr&&(shop.wechat||shop.mini))html+=`<section class="qr-footer">${[['wechat','微信联系'],['mini','小程序']].filter(([k])=>C.safeImage(shop[k])).map(([k,label])=>`<div class="qr ${k}"><img src="${e(shop[k])}" alt="${label}二维码"><p>${label}</p></div>`).join('')}<p class="qr-hint">长按识别二维码</p></section>`;return html+'</article>';}
function preview(){const d=doc();if(!d)return nav('home');app.innerHTML=shell(`<div class="preview-actions"><header class="topbar edit-nav"><button class="icon-btn" data-act="edit" aria-label="返回编辑">${icon('back')}</button><span>文章预览</span><div class="preview-top-tools">${outlineButton(d)}<button class="text-btn" data-act="export">发布准备</button></div></header></div><main class="paper-wrap">${paper(d)}</main>`);}
let followPreview=true;
function setPreviewFollow(enabled){
  followPreview=enabled;
  const button=$('[data-act="toggle-preview-follow"]');
  if(button)button.textContent=enabled?'暂停跟随':'恢复跟随';
  if(enabled)positionLivePreview();
}
function activePreviewBlock(pane){
  return state.active?pane.querySelector('[data-preview-block="'+CSS.escape(state.active)+'"]'):null;
}
function positionLivePreview(){
  if(!followPreview||state.route!=='edit')return;
  const pane=$('.live-preview');
  if(!pane?.clientHeight)return;
  const item=activePreviewBlock(pane);
  pane.querySelector('.current-preview-block')?.classList.remove('current-preview-block');
  if(!item){pane.scrollTop=0;return;}
  item.classList.add('current-preview-block');
  const header=pane.querySelector('.live-label');
  pane.scrollTop+=item.getBoundingClientRect().top-header.getBoundingClientRect().bottom-20;
}
function queueLivePreview(){
  clearTimeout(queueLivePreview.timer);
  queueLivePreview.timer=setTimeout(()=>{
    const target=$('#live-paper');
    if(!target||state.route!=='edit'||!doc())return;
    const pane=target.closest('.live-preview');
    const top=pane.scrollTop;
    target.innerHTML=paper(doc());
    pane.scrollTop=top;
    if(followPreview)activePreviewBlock(pane)?.classList.add('current-preview-block');
  },180);
}
function pausePreviewOnInput(ev){
  const pane=ev.target.closest('.live-preview');
  if(!pane||ev.target.closest('.live-label'))return;
  if(ev.type==='pointerdown'&&ev.target!==pane)return;
  if(ev.type==='keydown'&&!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(ev.key))return;
  if(followPreview)setPreviewFollow(false);
}
for(const event of ['wheel','touchmove','pointerdown','keydown']){
  app.addEventListener(event,pausePreviewOnInput,{passive:true});
}
function syncViewport(){const v=window.visualViewport;const height=v?.height||window.innerHeight;document.documentElement.style.setProperty('--viewport-height',height+'px');const editing=document.activeElement?.matches('[contenteditable],input,textarea');const offset=editing&&(!v||v.scale===1)?Math.max(0,window.innerHeight-height-(v?.offsetTop||0)):0;document.documentElement.style.setProperty('--keyboard-offset',offset+'px');}
window.visualViewport?.addEventListener('resize',syncViewport);window.visualViewport?.addEventListener('scroll',syncViewport);window.addEventListener('resize',syncViewport);document.addEventListener('focusin',syncViewport);document.addEventListener('focusout',()=>setTimeout(syncViewport,50));syncViewport();
function render(){if(state.route==='home')home();else if(state.route==='edit')editor();else preview();document.title=(doc()&&state.route!=='home'?doc().title+' · ':'')+'百萃排版';}
function modal(title,body){sheet.innerHTML=`<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-act="close" aria-label="关闭">${icon('close')}</button></div><div class="sheet-body">${body}</div>`;if(!sheet.open)sheet.showModal();}
function row(action,title,caption,key){return `<button class="sheet-row" data-act="${action}">${icon(key||'file')}<div><strong>${title}</strong><span>${caption}</span></div></button>`;}
function isOutlineHeading(block){
  return block.type==='heading'&&!!block.text?.trim();
}
function outlineButton(d,withIcon=false){
  const hidden=d.blocks.some(isOutlineHeading)?'':' hidden';
  return '<button class="'+(withIcon?'tool':'text-btn')+' outline-toggle" data-act="outline" aria-haspopup="dialog"'+hidden+'>'+(withIcon?icon('list'):'')+'目录</button>';
}
function refreshOutlineButton(){
  const button=$('[data-act="outline"]');
  if(button)button.hidden=!doc()?.blocks.some(isOutlineHeading);
}
function showOutline(){
  const headings=doc()?.blocks.filter(isOutlineHeading);
  if(!headings?.length)return;
  const rows=headings.map(b=>{
    const label=b.text.replace(/\s+/g,' ').trim();
    return '<li><button data-act="jump-to-heading" data-id="'+e(b.id)+'">'+e(label)+'</button></li>';
  }).join('');
  modal('文章目录','<ul class="outline-list">'+rows+'</ul>');
}
function jumpToHeading(id){
  const selector=state.route==='edit'?'#blocks [data-block=':'.paper-wrap [data-preview-block=';
  const target=$(selector+'"'+CSS.escape(id)+'"]');
  sheet.close();
  if(!target)return;
  if(state.route==='edit')activate(id);
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start'});
}

function photoNumber(index){return String(index+1).padStart(2,'0');}
function exportSheet(){
  const d=doc();
  const photos=d.blocks.filter(b=>b.type==='image'&&C.safeImage(b.src));
  const shop=d.shop||state.shop;
  const hasQr=d.includeQr&&(shop.wechat||shop.mini);
  const imageStep=photos.length||hasQr
    ?row('images','下载图片包',photos.length?'正文照片按文章顺序编号，二维码单独命名':'下载文末二维码','image')
    :'<p class="publish-empty">这篇文章没有需要上传的图片。</p>';
  const photoList=photos.length
    ?'<details class="publish-photos"><summary>查看 '+photos.length+' 张照片的顺序</summary><ol>'+
      photos.map((photo,index)=>'<li><img loading="lazy" src="'+e(C.safeImage(photo.src))+'" alt="'+e(photo.caption||'正文照片')+'"><span>photo-'+photoNumber(index)+'</span></li>').join('')+
      '</ol></details>'
    :'';
  modal('发布准备',
    '<section class="publish-group"><h3>换到电脑继续</h3>'+
    row('export-project','导出草稿','把文件传给电脑，再从首页导入','file')+
    '</section><section class="publish-group"><h3>在电脑上发布</h3>'+
    row('copy','复制文字排版','粘贴到公众号后台，文章标题填在标题栏','copy')+
    imageStep+photoList+
    '<p class="publish-note">文字和图片放好后，先在公众号后台预览，再发送。</p></section>'+
    '<button class="quiet-btn sheet-full publish-pdf" data-act="print">打印或保存 PDF</button>');
}
function help(){
  modal('iPad 写，电脑接着做',
    '<p>iPad 写完后，点「预览」里的「发布准备」，导出草稿并把文件传给电脑。</p>'+
    '<p>电脑打开同一网址，从首页「导入草稿」。再打开「发布准备」，复制文字、下载图片，到公众号后台完成上传和预览。</p>'+
    '<p>在 iPad 的 Safari 中，可从分享菜单将网站添加到主屏幕。</p>');
}
function newSheet(){makeDoc('clean');}
function makeDoc(style){const d={id:C.uid(),title:'',subtitle:'',template:'guide',style,created:Date.now(),updated:Date.now(),includeShop:false,includeQr:false,shop:clone(state.shop),blocks:[{id:C.uid(),type:'text',text:'',marks:[],align:'left'}]};state.docs.push(d);persist();if(sheet.open)sheet.close();nav('edit',d.id);}
function articleStyle(){const d=doc();modal('文章样式','<p>只调整视觉，不改变内容和顺序。每一段仍可单独排版。</p>'+[['clean','简洁','紧凑段落，清晰黑字'],['airy','留白','舒展间距，轻松阅读'],['warm','温润','砖红小标题，柔和节奏']].map(([k,t,desc])=>row('style-'+k,t+(d.style===k?' · 已选':''),desc)).join(''));}
function blockStyle(b){modal(b.type==='image'?'图片样式':'文字样式',(b.type==='image'?`<div class="field"><label for="block-width">图片宽度 <output id="block-width-value" for="block-width">${C.imageWidth(b.imageWidth)}%</output></label><input type="range" id="block-width" min="30" max="100" step="1" value="${C.imageWidth(b.imageWidth)}"></div><div class="field"><label for="block-crop">画面比例</label><select id="block-crop"><option value="0">完整原图</option><option value="1" ${b.cropRatio===1?'selected':''}>正方形</option><option value="1.4" ${b.cropRatio===1.4?'selected':''}>横向照片</option></select></div>`:`<div class="field"><label for="block-role">文字类型</label><select id="block-role"><option value="text" ${b.type==='text'?'selected':''}>正文</option><option value="heading" ${b.type==='heading'?'selected':''}>小标题</option></select></div><div class="field"><label for="block-size">字号</label><select id="block-size"><option value="0">跟随文章样式</option>${[14,15,16,18,20,24].map(n=>'<option value="'+n+'" '+(b.fontSize===n?'selected':'')+'>'+n+' px</option>').join('')}</select></div><div class="field"><label for="block-align">对齐</label><select id="block-align">${[['left','左对齐'],['center','居中'],['right','右对齐']].map(([k,t])=>'<option value="'+k+'" '+(b.align===k?'selected':'')+'>'+t+'</option>').join('')}</select></div><div class="field"><label for="block-space">段后留白</label><select id="block-space"><option value="0">跟随文章样式</option>${[[16,'紧凑'],[32,'适中'],[56,'舒展']].map(([n,t])=>'<option value="'+n+'" '+(b.spaceAfter===n?'selected':'')+'>'+t+'</option>').join('')}</select></div>`)+ '<button class="primary sheet-full" data-act="save-block-style">应用到这一段</button>');}
function blockCss(b,preview=false){const l=C.layout(doc()||{},b);return 'text-align:'+l.align+';font-size:'+l.size+'px;color:'+l.color+';line-height:'+l.line+';'+(preview?'margin-top:'+l.top+'px;margin-bottom:'+l.bottom+'px;':b.spaceAfter?'margin-bottom:'+b.spaceAfter+'px;':'');}
function exportHtml(d,onlyText=false){let result='<section style="font-family:-apple-system,BlinkMacSystemFont,\'PingFang SC\',sans-serif;color:#333;font-size:15px;line-height:2.05;padding:0 8px;">';for(const b of d.blocks){if(b.type==='image'){if(!onlyText)result+=`<p style="margin:34px auto;width:${C.imageWidth(b.imageWidth)}%;"><img style="display:block;width:100%;height:auto;" src="${e(C.safeImage(b.src))}" alt="${e(b.caption)}"></p>`;continue;}const l=C.layout(d,b);const html=C.renderText(b.text,b.marks).replace(/class="focus"/g,`style="color:${l.accent};font-weight:600;font-size:inherit;"`).replace(/\n/g,'<br>');result+=`<p style="margin:${l.top}px 0 ${l.bottom}px;font-size:${l.size}px;color:${l.color};font-weight:${b.type==='heading'?600:400};line-height:${l.line};text-align:${l.align};">${html||'<br>'}</p>`;}
const shop=d.shop||state.shop;if(d.includeShop)result+=`<p style="font-size:13px;line-height:2.05;margin:48px 0;">${e(shop.name)}<br><br>地址<br>${e(shop.address).replace(/\n/g,'<br>')}<br><br>营业时间<br>${e(shop.hours)}<br><br>联系电话<br>${e(shop.phone)}</p>`;return result+'</section>';}
async function exportProject(){try{const d=await hydrate(doc());const json=JSON.stringify({format:'baicui-draft',version:1,document:d});download(new Blob([json],{type:'application/json'}),safeFilename(d.title)+'.baicui.json');toast('草稿文件已准备好，请在下载或分享菜单中保存');}catch(err){toast(err.message);}}
async function copy(){const d=doc(),html=exportHtml(d,true),temp=document.createElement('div');temp.innerHTML=html;const sh=d.shop||state.shop;const plain=d.blocks.filter(b=>b.type!=='image').map(b=>b.text).join('\n\n')+(d.includeShop?'\n\n'+[sh.name,sh.address,sh.hours,sh.phone].filter(Boolean).join('\n'):'');try{if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('unsupported');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);toast('文字排版已复制，照片与二维码请在公众号后台另行上传');}catch{modal('复制文字排版',`<p>当前浏览器无法直接写入富文本剪贴板。请长按下方内容，或用电脑打开后复制。</p><div id="manual-copy" contenteditable="true" style="max-height:45vh;overflow:auto;border:1px solid #eee;padding:12px;">${html}</div><button class="quiet-btn sheet-full" data-act="select-copy">选择全部内容</button>`);}}
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function zip(files){const enc=new TextEncoder(),parts=[],central=[];let offset=0,total=0;for(const file of files){const name=enc.encode(file.name),data=file.data,crc=crc32(data);const local=new Uint8Array(30+name.length),v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);local.set(name,30);parts.push(local,data);const c=new Uint8Array(46+name.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,name.length,true);w.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=local.length+data.length;total+=c.length;}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,total,true);v.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/zip'});}
async function exportImages(){try{const d=await hydrate(doc()),files=[];for(const b of d.blocks.filter(x=>x.type==='image')){const blob=await(await fetch(b.src)).blob();files.push({name:`photo-${photoNumber(files.length)}.${blob.type.includes('png')?'png':blob.type.includes('webp')?'webp':blob.type.includes('gif')?'gif':'jpg'}`,data:new Uint8Array(await blob.arrayBuffer())});}if(d.includeQr)for(const [k,name] of [['wechat','wechat-qr'],['mini','miniprogram-qr']])if(d.shop[k]){const blob=await(await fetch(d.shop[k])).blob();files.push({name:name+'.'+(blob.type.includes('png')?'png':'jpg'),data:new Uint8Array(await blob.arrayBuffer())});}if(!files.length)return toast('这篇文章还没有照片或二维码');download(zip(files),safeFilename(d.title)+'-图片素材.zip');toast('图片素材包已准备好');}catch(err){toast(err.message);}}
function field(label,id,value,textarea=false){return `<div class="field"><label for="${id}">${label}</label><${textarea?'textarea':'input'} id="${id}" ${textarea?'rows="2"':`value="${e(value)}"`}>${textarea?e(value):''}${textarea?'</textarea>':''}</div>`;}
function shopSheet(){const d=doc();state.workingShop=clone(d&&state.route!=='home'?(d.shop||state.shop):state.shop);drawShop();}
function drawShop(){const s=state.workingShop;modal('门店信息',`<p>地址、营业时间和二维码会按文章开关加入文末。</p>${field('店名','shop-name',s.name)}${field('地址','shop-address',s.address,true)}${field('营业时间','shop-hours',s.hours)}${field('联系电话','shop-phone',s.phone)}${[['wechat','微信联系'],['mini','小程序']].map(([k,label])=>`<div class="qr-setting">${s[k]?`<img src="${e(C.safeImage(s[k]))}" alt="${label}二维码">`:''}<strong>${label}</strong><button data-act="shop-photo" data-key="${k}">${s[k]?'替换':'添加'}</button>${s[k]?`<button data-act="shop-remove" data-key="${k}">移除</button>`:''}</div>`).join('')}<p>保存后用于${doc()&&state.route!=='home'?'当前文章及新建文章':'以后新建的文章'}，其他已有文章不会被改写。</p><button class="primary sheet-full" data-act="save-shop">保存门店信息</button>`);}
function captureShop(){if(!state.workingShop)return;for(const [key,id] of [['name','shop-name'],['address','shop-address'],['hours','shop-hours'],['phone','shop-phone']])state.workingShop[key]=$("#"+id)?.value||'';}
async function importFile(file){if(!file)return;if(file.size>50*1024*1024)return toast('草稿超过 50MB，请减少图片后重试');try{const data=JSON.parse(await file.text()),d=C.validateFile(data);state.docs.push(d);await persist();nav('edit',d.id);toast('已导入为一篇新草稿');}catch(err){toast(err instanceof SyntaxError?'无法读取草稿，请选择 .baicui.json 文件':err.message);}}
function insertControl(anchor){
  return `<button class="insert-gap" data-act="insert-menu" data-anchor="${e(anchor)}" aria-label="${anchor==='start'?'在正文开头插入':'在此段后插入'}"> <span aria-hidden="true">+</span></button>`;
}

function showInsertMenu(anchor){
  state.insertAnchor=anchor;
  modal('在这里插入',
    row('insert-text','正文','','text')+
    row('insert-heading','小标题','','text')+
    row('insert-photos','照片','可一次选择多张','image')+
    row('paste-article','粘贴长文','按空行分成多段','copy'));
}

function insertBlocks(items,anchor=state.active){
  const d=doc();
  if(!d||!items.length)return;
  if(d.blocks.length+items.length>500)return toast('一篇文章最多放 500 段内容');
  const index=anchor==='start'?-1:anchor?d.blocks.findIndex(b=>b.id===anchor):d.blocks.length-1;
  if(anchor&&anchor!=='start'&&index<0)return toast('插入位置已移除，请重新选择位置');
  const added=items.map(item=>({id:C.uid(),type:'text',text:'',marks:[],align:'left',...item}));
  d.blocks.splice(index+1,0,...added);
  state.active=added[0].id;
  state.selection=null;
  if(sheet.open)sheet.close();
  touch();
  editor();
  const node=[...document.querySelectorAll('.block')].find(n=>n.dataset.block===state.active);
  if(added.length===1)node?.querySelector('[contenteditable]')?.focus({preventScroll:true});
  node?.scrollIntoView({block:'nearest'});
  return true;
}

function pasteParagraphs(){
  const paragraphs=$('#paste-content').value.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map(p=>p.trim()).filter(Boolean);
  if(!paragraphs.length)return toast('先粘贴或输入文章内容');
  const existingLength=doc().blocks.reduce((sum,b)=>sum+(b.text?.length||0),0);
  if(paragraphs.some(p=>p.length>100000)||existingLength+paragraphs.join('').length>500000){
    return toast('文字超出草稿容量，请缩短内容后再试');
  }
  if(insertBlocks(paragraphs.map(text=>({text})),state.insertAnchor)){
    toast(`已插入 ${paragraphs.length} 段文字`);
  }
}

let photoRequest=null;
let readingPhotos=false;
function choosePhotos({anchor=state.active,replaceId=null}={}){
  if(readingPhotos)return toast('照片正在导入，请稍等');
  photoRequest={documentId:doc().id,anchor,replaceId};
  if(sheet.open)sheet.close();
  const input=$('#photo-file');
  input.multiple=!replaceId;
  input.click();
}

async function photos(files,request){
  if(!files.length||!request)return;
  readingPhotos=true;
  const ready=[];
  let skipped=0;
  let reason='';
  try{
    if(files.length>1)toast(`正在读取 ${files.length} 张照片…`);
    for(const file of files){
      if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)){
        skipped++;
        reason='请使用 JPG、PNG、WebP 或 GIF';
      }else if(file.size>10*1024*1024){
        skipped++;
        reason='单张照片最多 10MB';
      }else{
        try{ready.push(await readFile(file));}
        catch{skipped++;reason='有照片读取失败';}
      }
    }
    if(state.route!=='edit'||doc()?.id!==request.documentId){
      return toast('已切换文章，照片未添加');
    }
    if(!ready.length)return toast(reason||'没有可用的照片');
    if(request.replaceId){
      const target=doc().blocks.find(b=>b.id===request.replaceId);
      if(!target)return toast('原照片已移除');
      target.src=ready[0];
      touch();
      updateBlockView(target);
      return toast('照片已替换');
    }
    if(insertBlocks(ready.map(src=>({type:'image',src,caption:''})),request.anchor)){
      toast(`已添加 ${ready.length} 张照片${skipped?`，跳过 ${skipped} 张（${reason}）`:''}`);
    }
  }finally{
    readingPhotos=false;
  }
}
app.addEventListener('focusin',ev=>{if(ev.target.matches('[data-edit]')){history()?.boundary();activate(ev.target.dataset.edit);}});
app.addEventListener('click',ev=>{const area=ev.target.closest('[data-block]');if(area&&!ev.target.closest('[data-act]'))activate(area.dataset.block);});
app.addEventListener('input',ev=>{const el=ev.target,d=doc();if(!d)return;if(el.id==='doc-title'){d.title=el.value.slice(0,200);touch('title');}else if(el.id==='doc-subtitle'){d.subtitle=el.value.slice(0,500);touch('subtitle');}else if(el.dataset.edit){const b=d.blocks.find(b=>b.id===el.dataset.edit);if(b){const next=el.innerText.replace(/\r/g,'').slice(0,100000);b.marks=C.editMarks(b.text,next,b.marks);b.text=next;touch(b.id);}}});
app.addEventListener('change',ev=>{const d=doc();if(!d)return;if(ev.target.id==='include-shop')d.includeShop=ev.target.checked;else if(ev.target.id==='include-qr')d.includeQr=ev.target.checked;else return;touch();});
app.addEventListener('paste',ev=>{if(!ev.target.matches('[data-edit]'))return;ev.preventDefault();const value=ev.clipboardData.getData('text/plain'),sel=window.getSelection();if(sel?.rangeCount){const range=sel.getRangeAt(0);range.deleteContents();const n=document.createTextNode(value);range.insertNode(n);range.setStartAfter(n);range.collapse(true);sel.removeAllRanges();sel.addRange(range);ev.target.dispatchEvent(new Event('input',{bubbles:true}));}});
let photoReorder=null;

function clearPhotoReorder(){
  const drag=photoReorder;
  if(!drag)return;
  photoReorder=null;
  cancelAnimationFrame(drag.frame);
  drag.target?.classList.remove('drop-target');
  drag.source.classList.remove('reorder-source');
  drag.ghost?.remove();
  if(app.hasPointerCapture(drag.pointer))app.releasePointerCapture(drag.pointer);
}

function markPhotoDrop(drag){
  const bounds=drag.editor.getBoundingClientRect();
  let target=null;
  if(drag.x>=bounds.left&&drag.x<=bounds.right){
    let distance=Infinity;
    for(const gap of drag.gaps){
      const rect=gap.getBoundingClientRect();
      const next=Math.abs(drag.y-(rect.top+rect.height/2));
      if(next<distance){target=gap;distance=next;}
    }
  }
  if(target!==drag.target){
    drag.target?.classList.remove('drop-target');
    target?.classList.add('drop-target');
    drag.target=target;
  }
}

function followPhotoDrag(){
  const drag=photoReorder;
  if(!drag?.ghost)return;
  markPhotoDrop(drag);
  if(drag.target){
    const topEdge=70;
    const bottomEdge=$('.editor-tools').getBoundingClientRect().top-70;
    const speed=drag.y<topEdge?-Math.min(22,(topEdge-drag.y)/3):
      drag.y>bottomEdge?Math.min(22,(drag.y-bottomEdge)/3):0;
    if(speed)window.scrollBy(0,speed);
  }
  drag.ghost.style.transform='translate3d('+(drag.x+14)+'px,'+(drag.y+12)+'px,0)';
  drag.frame=requestAnimationFrame(followPhotoDrag);
}

app.addEventListener('pointerdown',ev=>{
  const handle=ev.target.closest('[data-reorder]');
  if(!handle||photoReorder||!ev.isPrimary||ev.button!==0)return;
  const source=handle.closest('[data-block]');
  photoReorder={
    pointer:ev.pointerId, source, editor:source.closest('.editor'), document:doc(),
    gaps:[...$('#blocks').querySelectorAll('.insert-gap')],
    startX:ev.clientX,startY:ev.clientY,x:ev.clientX,y:ev.clientY
  };
  app.setPointerCapture(ev.pointerId);
});

app.addEventListener('pointermove',ev=>{
  const drag=photoReorder;
  if(!drag||ev.pointerId!==drag.pointer)return;
  drag.x=ev.clientX;
  drag.y=ev.clientY;
  if(drag.ghost||Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<6)return;
  const ghost=document.createElement('img');
  ghost.className='photo-reorder-ghost';
  ghost.src=drag.source.querySelector('img').src;
  ghost.alt='';
  ghost.setAttribute('aria-hidden','true');
  document.body.appendChild(ghost);
  drag.ghost=ghost;
  drag.source.classList.add('reorder-source');
  followPhotoDrag();
});

function finishPhotoReorder(ev){
  const drag=photoReorder;
  if(!drag||ev.pointerId!==drag.pointer)return;
  if(ev.type==='pointerup'&&drag.ghost){
    drag.x=ev.clientX;
    drag.y=ev.clientY;
    markPhotoDrop(drag);
  }
  const anchor=drag.target?.dataset.anchor;
  const id=drag.source.dataset.block;
  clearPhotoReorder();
  if(ev.type!=='pointerup'||!anchor||anchor===id||doc()!==drag.document)return;
  const blocks=doc().blocks;
  const from=blocks.findIndex(b=>b.id===id);
  const after=anchor==='start'?-1:blocks.findIndex(b=>b.id===anchor);
  if(from<0||(after<0&&anchor!=='start'))return;
  const to=after<from?after+1:after;
  if(to===from)return;
  const [photo]=blocks.splice(from,1);
  blocks.splice(to,0,photo);
  state.active=id;
  state.selection=null;
  touch();
  editor();
  $('.block.active')?.scrollIntoView({block:'nearest'});
  toast('照片位置已调整');
}

for(const event of ['pointerup','pointercancel','lostpointercapture']){
  app.addEventListener(event,finishPhotoReorder);
}
app.addEventListener('click',ev=>{
  if(ev.detail===0&&ev.target.closest('[data-reorder]')&&block()?.type==='image'){
    moreBlock(block());
  }
});

document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&photoReorder){
    ev.preventDefault();
    clearPhotoReorder();
  }
});

let imageDrag=null;

function showImageWidth(handle,width){
  if(!handle.isConnected)return;
  handle.closest('.image-frame').style.width=width+'%';
  handle.setAttribute('aria-valuenow',width);
  handle.setAttribute('aria-valuetext',width+'%');
  const id=handle.closest('[data-block]').dataset.block;
  const preview=[...document.querySelectorAll('#live-paper [data-preview-block]')].find(el=>el.dataset.previewBlock===id);
  if(preview)preview.style.width=width+'%';
}

app.addEventListener('pointerdown',ev=>{
  const handle=ev.target.closest('[data-resize]');
  const photo=block();
  if(imageDrag||!handle||!ev.isPrimary||ev.button!==0||photo?.type!=='image')return;
  const frame=handle.closest('.image-frame');
  const width=C.imageWidth(photo.imageWidth);
  const columnWidth=frame.getBoundingClientRect().width*100/width;
  if(!columnWidth)return;
  imageDrag={handle,photo,pointer:ev.pointerId,x:ev.clientX,width,columnWidth,current:width};
  handle.setPointerCapture(ev.pointerId);
});

app.addEventListener('pointermove',ev=>{
  const drag=imageDrag;
  if(!drag||ev.pointerId!==drag.pointer)return;
  // The photo is centered, so moving its right edge changes both sides.
  const delta=2*(ev.clientX-drag.x)*100/drag.columnWidth;
  drag.current=Math.max(30,Math.min(100,Math.round(drag.width+delta)));
  showImageWidth(drag.handle,drag.current);
});

function finishImageDrag(ev){
  const drag=imageDrag;
  if(!drag||ev.pointerId!==drag.pointer)return;
  imageDrag=null;
  if(ev.type!=='pointerup'){
    showImageWidth(drag.handle,drag.width);
    return;
  }
  if(drag.current===drag.width||block()!==drag.photo)return;
  drag.photo.imageWidth=drag.current;
  touch();
}
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  app.addEventListener(event,finishImageDrag);
}

app.addEventListener('keydown',ev=>{
  const handle=ev.target.closest('[data-resize]');
  const photo=block();
  if(!handle||photo?.type!=='image')return;
  const width=C.imageWidth(photo.imageWidth);
  const keys={ArrowLeft:width-1,ArrowDown:width-1,ArrowRight:width+1,ArrowUp:width+1,Home:30,End:100};
  if(!Object.hasOwn(keys,ev.key))return;
  ev.preventDefault();
  const next=Math.max(30,Math.min(100,keys[ev.key]));
  if(next===width)return;
  photo.imageWidth=next;
  showImageWidth(handle,next);
  touch('image-width:'+photo.id);
});

sheet.addEventListener('input',ev=>{
  if(ev.target.id==='block-width')$('#block-width-value').textContent=ev.target.value+'%';
});

document.addEventListener('keydown',ev=>{if(state.route==='edit'&&!sheet.open&&(ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'){ev.preventDefault();restoreHistory(ev.shiftKey?'redo':'undo');}});
document.addEventListener('pointerdown',ev=>{if(ev.target.closest('[data-act="mark"],[data-act="unmark"]')){selected();ev.preventDefault();}});
document.addEventListener('click',async ev=>{const btn=ev.target.closest('[data-act]');if(!btn)return;const act=btn.dataset.act;const d=doc(),b=block();
if(act==='history-undo')return restoreHistory('undo');if(act==='history-redo')return restoreHistory('redo');if(act==='close')return sheet.close();if(act==='home')return nav('home');if(act==='open')return nav('edit',btn.dataset.id);if(act==='edit')return nav('edit');if(act==='preview'){state.selection=null;return nav('preview');}if(act==='article-style')return articleStyle();if(act.startsWith('style-')){d.style=act.slice(6);touch();sheet.close();render();return;}if(act==='new')return newSheet();if(act.startsWith('new-'))return makeDoc(act.slice(4));if(act==='help')return help();if(act==='import')return $('#import-file').click();if(act==='shop')return shopSheet();if(act==='export')return exportSheet();if(act==='outline')return showOutline();if(act==='jump-to-heading')return jumpToHeading(btn.dataset.id);if(act==='toggle-preview-follow')return setPreviewFollow(!followPreview);
if(act==='export-project')return exportProject();if(act==='copy')return copy();if(act==='images')return exportImages();if(act==='print'){sheet.close();$('#print-root').innerHTML=paper(d);window.print();return;}if(act==='select-copy'){const n=$('#manual-copy'),r=document.createRange();r.selectNodeContents(n);const s=window.getSelection();s.removeAllRanges();s.addRange(r);return;}
if(act==='draft-menu'){state.id=btn.dataset.id;const item=doc();return modal(e(item.title),row('duplicate','复制一份','保留原稿，开始新的修改','copy')+row('draft-export','导出草稿文件','给电脑继续编辑或备份','download')+row('delete-doc','移除这篇草稿','可在提示消失前撤销','close'));}
if(act==='duplicate'){const n=clone(d);n.id=C.uid();n.title+='（副本）';n.blocks.forEach(b=>b.id=C.uid());n.updated=Date.now();state.docs.push(n);persist();sheet.close();nav('edit',n.id);return;}
if(act==='draft-export')return exportProject();if(act==='delete-doc'){const i=state.docs.indexOf(d);state.docs.splice(i,1);state.undo=()=>{state.docs.splice(i,0,d);persist();nav('home');};persist();sheet.close();nav('home');toast('草稿已移除',true);return;}
if(act==='undo'){state.undo?.();state.undo=null;$('#toast').classList.remove('show');return;}
if(act==='save-shop'){captureShop();const clean=C.cleanShop(state.workingShop);state.shop=clean;if(d&&state.route!=='home'){d.shop=clone(clean);touch();}await persist();sheet.close();render();toast('门店信息已保存');return;}
if(act==='shop-photo'){captureShop();state.shopTarget=btn.dataset.key;$('#shop-file').click();return;}if(act==='shop-remove'){captureShop();state.workingShop[btn.dataset.key]='';drawShop();return;}
if(act==='add-text')return insertBlocks([{type:'text'}]);
if(act==='add-image')return choosePhotos();
if(act==='insert-menu')return showInsertMenu(btn.dataset.anchor);
if(act==='insert-text'||act==='insert-heading'){
  return insertBlocks([{type:act==='insert-heading'?'heading':'text'}],state.insertAnchor);
}
if(act==='insert-photos')return choosePhotos({anchor:state.insertAnchor});
if(act==='paste-article'){
  modal('粘贴长文',`<div class="field"><label for="paste-content">文章内容</label><textarea id="paste-content" rows="7" placeholder="在这里粘贴文字"></textarea></div><p>空行会分成新段，同一段里的换行会保留。</p><button class="primary sheet-full" data-act="paste-insert">分段插入</button>`);
  $('#paste-content').focus();
  return;
}
if(act==='paste-insert')return pasteParagraphs();
if(!d||!b)return;if(act==='block-more')return moreBlock(b);if(['up','down','remove','image-caption','unmark'].includes(act)&&sheet.open)sheet.close();
if(act==='block-style')return blockStyle(b);if(act==='save-block-style'){if(b.type==='image'){b.imageWidth=Number($('#block-width').value);b.cropRatio=Number($('#block-crop').value)||undefined;}else{b.type=$('#block-role').value;b.fontSize=Number($('#block-size').value)||undefined;b.align=$('#block-align').value;b.spaceAfter=Number($('#block-space').value)||undefined;}touch();sheet.close();updateBlockView(b);return;}if(act==='image-fit'){b.cropRatio=b.cropRatio?undefined:1.4;b.cropY=50;touch();updateBlockView(b);return;}
if(act==='replace-image')return choosePhotos({replaceId:b.id});
if(act==='image-caption')return modal('照片图注',field('简短描述（可不填）','caption-value',b.caption||'')+'<button class="primary sheet-full" data-act="save-caption">保存图注</button>');
if(act==='save-caption'){b.caption=$('#caption-value').value.slice(0,2000);sheet.close();touch();updateBlockView(b);return;}
if(act==='mark'){const s=state.selection;if(!s||s.block!==b.id||s.end<=s.start)return toast('先长按选择要强调的文字，再点“标重点”');b.marks=C.cleanMarks([...(b.marks||[]),{start:s.start,end:s.end}],b.text.length);touch();updateBlockView(b);state.selection=null;return;}
if(act==='unmark'){b.marks=[];touch();updateBlockView(b);return;}
if(act==='heading'){b.type=b.type==='heading'?'text':'heading';touch();updateBlockView(b);return;}
if(act==='align'){b.align=b.align==='center'?'left':'center';touch();updateBlockView(b);return;}
const index=d.blocks.indexOf(b);if(act==='up'||act==='down'){const target=index+(act==='up'?-1:1);if(target<0||target>=d.blocks.length)return;[d.blocks[index],d.blocks[target]]=[d.blocks[target],d.blocks[index]];touch();editor();return;}
if(act==='remove'){d.blocks.splice(index,1);const id=d.id;state.undo=()=>{if(doc()?.id===id)restoreHistory('undo');};state.active=null;touch();editor();toast('内容已移除',true);}
});
$('#photo-file').addEventListener('change',ev=>{
  const files=[...ev.target.files];
  ev.target.value='';
  const request=photoRequest;
  photoRequest=null;
  void photos(files,request);
});
$('#import-file').addEventListener('change',async ev=>{await importFile(ev.target.files[0]);ev.target.value='';});
$('#shop-file').addEventListener('change',async ev=>{const f=ev.target.files[0];if(f&&state.workingShop){if(f.size>5*1024*1024)toast('二维码图片请小于 5MB');else if(!/^image\/(jpeg|png|webp)$/.test(f.type))toast('二维码请选择 JPG、PNG 或 WebP');else{state.workingShop[state.shopTarget]=await readFile(f);drawShop();}}ev.target.value='';});
sheet.addEventListener('click',ev=>{if(ev.target===sheet){const r=sheet.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)sheet.close();}});
window.addEventListener('beforeunload',ev=>{if(state.pending||state.saveError){ev.preventDefault();ev.returnValue='';}});
async function init(){try{state.db=await openDB();const saved=await getDB();if(saved?.version===1&&Array.isArray(saved.docs)){state.docs=saved.docs;state.shop=C.cleanShop(saved.shop);}else{state.shop=clone(BAICUI_SEEDS.shop);state.docs=BAICUI_SEEDS.docs.map(d=>({...clone(d),id:C.uid(),created:Date.now(),updated:Date.now(),shop:clone(BAICUI_SEEDS.shop),blocks:d.blocks.map(b=>({...b,id:C.uid()}))}));await persist();}}catch{state.saveError=true;state.shop=clone(BAICUI_SEEDS.shop);state.docs=BAICUI_SEEDS.docs.map(d=>({...clone(d),id:C.uid(),shop:clone(state.shop)}));toast('当前浏览器无法保存草稿，请在退出前导出备份');}render();if(state.saveError)toast('无法使用本机存储，修改后请导出文件备份');}
init();
})();
