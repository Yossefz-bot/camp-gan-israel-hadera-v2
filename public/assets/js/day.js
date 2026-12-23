// Gallery stable build v13.2.0
const state={slug:'',day:null,media:[],visible:[],nextOffset:0,kind:'all',favorites:new Set(JSON.parse(localStorage.getItem('camp-favorites')||'[]')),selection:new Set(),selectionMode:false,lightboxIndex:0,analyticsOpened:new Set(),analyticsGalleryOpened:false,analyticsGalleryCompleted:false};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const escapeHtml=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'})[c]);
const lightImage=(url,width)=>window.CampTheme?.img(url,width)||url;
const formatNumber=v=>new Intl.NumberFormat('he-IL').format(Number(v||0));
async function fetchJson(url){const r=await fetch(url);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||d.error||'אירעה תקלה');return d}
function toast(message,type='success'){const n=document.createElement('div');n.className=`toast ${type}`;n.textContent=message;($('#toast-region')||document.body).append(n);setTimeout(()=>n.remove(),3500)}
function setText(s,v){const n=$(s);if(n)n.textContent=v??''}
function saveFavorites(){localStorage.setItem('camp-favorites',JSON.stringify([...state.favorites]));updateCounts()}
function updateCounts(){setText('#favorites-count',state.favorites.size);setText('#selected-count',state.selection.size)}
function formatDate(value){if(!value)return'';const d=new Date(`${value}T12:00:00`);return Number.isNaN(d.getTime())?value:new Intl.DateTimeFormat('he-IL',{day:'numeric',month:'long',year:'numeric'}).format(d)}
function videoEmbed(src,aspect='landscape'){
  const wrapClass=aspect==='portrait'?'portrait':aspect==='square'?'square':'';
  const youtube=src.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);const vimeo=src.match(/vimeo\.com\/(\d+)/);
  if(youtube)return `<div class="day-video-wrap ${wrapClass}"><iframe src="https://www.youtube-nocookie.com/embed/${youtube[1]}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="סרטון היום"></iframe></div>`;
  if(vimeo)return `<div class="day-video-wrap ${wrapClass}"><iframe src="https://player.vimeo.com/video/${vimeo[1]}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="סרטון היום"></iframe></div>`;
  return `<div class="day-video-wrap ${wrapClass}"><video src="${escapeHtml(src)}" controls playsinline preload="metadata"></video></div>`;
}
function renderDay(day,total){
  state.day=day;document.title=`${day.title} | קעמפ גן ישראל חדרה`;setText('#day-title',day.title);setText('#day-label',day.label||'יום בקעמפ');setText('#day-date',day.hebrew_date||formatDate(day.date));setText('#day-count',`${formatNumber(total)} פריטים`);setText('#day-description',day.description||'כל הרגעים, החוויות והחיוכים של היום.');
  if(day.cover_url&&$('#day-cover'))$('#day-cover').style.backgroundImage=`url("${lightImage(day.cover_url,1600).replace(/"/g,'%22')}")`;
  if(day.video_src){const section=$('#day-video-section'),wrap=$('#day-video-wrap');if(section)section.classList.remove('is-hidden');if(wrap)wrap.outerHTML=videoEmbed(day.video_src,day.video_aspect)}
  if(day.story){const section=$('#day-story-section');if(section)section.classList.remove('is-hidden');setText('#day-story',day.story)}
}
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* Safari on iPhone needs a <source> with an explicit type, and never previews a frame in the grid. */
function mountNativeVideo(stage,item){
  const type=/quicktime|x-m4v/.test(item.mime_type||'')?'video/mp4':(item.mime_type||'video/mp4');
  stage.innerHTML=`<video controls autoplay playsinline webkit-playsinline preload="metadata"><source src="${escapeHtml(item.url)}" type="${escapeHtml(type)}"></video>`;
}
function tile(item,index){
  const fav=state.favorites.has(item.id),selected=state.selection.has(item.id);const title=item.title||item.original_name||'רגע מהקעמפ';
  const media=item.kind==='video'?(isIOS?'<div class="video-thumbnail"></div>':`<video src="${item.url}" muted preload="metadata" playsinline webkit-playsinline></video>`):`<img src="${lightImage(item.url)}" alt="${escapeHtml(item.alt_text||title)}" loading="lazy" decoding="async">`;
  return `<article class="media-tile ${item.kind==='video'?'video-tile':''} ${fav?'favorite':''} ${selected?'selected':''} ${state.selectionMode?'selection-mode':''}" data-id="${item.id}" data-index="${index}">${media}<div class="media-tile-overlay"></div><div class="media-tile-actions"><strong>${escapeHtml(title)}</strong><span class="media-tile-buttons"><button class="favorite-button" aria-label="מועדפים">♥</button><a href="${item.download_url}" download aria-label="הורדה">↓</a></span></div></article>`;
}
function applyFilter(){state.visible=state.kind==='all'?state.media:state.media.filter(i=>i.kind===state.kind);const grid=$('#media-grid'),empty=$('#media-empty');if(grid)grid.innerHTML=state.visible.map(tile).join('');if(empty)empty.classList.toggle('is-hidden',state.visible.length>0);bindTiles();}
function bindTiles(){
  $$('.media-tile').forEach(node=>{
    const id=Number(node.dataset.id),index=Number(node.dataset.index);
    node.addEventListener('click',event=>{if(event.target.closest('a')){trackDayContent('download');return}if(event.target.closest('.favorite-button')){event.stopPropagation();toggleFavorite(id);return}if(state.selectionMode){toggleSelection(id);return}openLightbox(index)});
  });
}
function toggleFavorite(id){const adding=!state.favorites.has(id);adding?state.favorites.add(id):state.favorites.delete(id);if(adding)trackDayContent('favorite');saveFavorites();applyFilter()}
function toggleSelection(id){state.selection.has(id)?state.selection.delete(id):state.selection.add(id);updateCounts();applyFilter();const bar=$('#selection-bar');if(bar)bar.classList.toggle('is-hidden',!state.selectionMode)}
function openLightbox(index){state.lightboxIndex=index;if(!state.analyticsGalleryOpened){state.analyticsGalleryOpened=true;trackDayContent('open')}renderLightbox();const dialog=$('#lightbox');if(dialog&&typeof dialog.showModal==='function')dialog.showModal()}
function renderLightbox(){const item=state.visible[state.lightboxIndex];if(!item)return;const stage=$('#lightbox-stage');if(!stage)return;if(item.kind==='video')mountNativeVideo(stage,item);else stage.innerHTML=`<img src="${lightImage(item.url,1600)}" alt="${escapeHtml(item.alt_text||item.title||'')}">`;if(!state.analyticsOpened.has(item.id)){state.analyticsOpened.add(item.id);trackDayContent(item.kind==='video'?'video_open':'item_open')}if(state.visible.length&&state.lightboxIndex===state.visible.length-1&&!state.analyticsGalleryCompleted){state.analyticsGalleryCompleted=true;trackDayContent('complete')}setText('#lightbox-title',item.title||item.original_name);setText('#lightbox-caption',item.caption||'');const download=$('#lightbox-download'),favorite=$('#lightbox-favorite');if(download){download.href=item.download_url;download.onclick=()=>trackDayContent('download')}if(favorite)favorite.classList.toggle('active',state.favorites.has(item.id));}
function moveLightbox(delta){if(!state.visible.length)return;state.lightboxIndex=(state.lightboxIndex+delta+state.visible.length)%state.visible.length;renderLightbox()}
function initLightbox(){
  const dialog=$('#lightbox'),close=$('#lightbox-close'),prev=$('#lightbox-prev'),next=$('#lightbox-next'),favorite=$('#lightbox-favorite'),stage=$('#lightbox-stage');
  if(!dialog||!stage)return;
  if(close)close.onclick=()=>dialog.close();if(prev)prev.onclick=()=>moveLightbox(-1);if(next)next.onclick=()=>moveLightbox(1);if(favorite)favorite.onclick=()=>{const item=state.visible[state.lightboxIndex];if(!item)return;toggleFavorite(item.id);renderLightbox()};
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});document.addEventListener('keydown',e=>{if(!dialog.open)return;if(e.key==='ArrowLeft')moveLightbox(1);if(e.key==='ArrowRight')moveLightbox(-1);if(e.key==='Escape')dialog.close()});
  let startX=0;stage.addEventListener('touchstart',e=>startX=e.touches[0]?.clientX||0,{passive:true});stage.addEventListener('touchend',e=>{const diff=(e.changedTouches[0]?.clientX||0)-startX;if(Math.abs(diff)>55)moveLightbox(diff>0?-1:1)},{passive:true});
}
async function loadMedia(reset=false){
  if(reset){state.media=[];state.nextOffset=0;const grid=$('#media-grid');if(grid)grid.innerHTML='<div class="masonry-skeleton"></div><div class="masonry-skeleton tall"></div><div class="masonry-skeleton"></div>'}
  const offset=state.nextOffset??0;const data=await fetchJson(`/api/day?slug=${encodeURIComponent(state.slug)}&offset=${offset}&limit=48`);if(reset)renderDay(data.day,data.total);state.media.push(...data.media);state.nextOffset=data.next_offset;applyFilter();const loadMore=$('#load-more');if(loadMore)loadMore.classList.toggle('is-hidden',data.next_offset===null);
}
function initControls(){
  $$('.day-gallery-tools [data-kind]').forEach(btn=>btn.addEventListener('click',()=>{$$('.day-gallery-tools [data-kind]').forEach(b=>b.classList.remove('active'));btn.classList.add('active');state.kind=btn.dataset.kind;applyFilter()}));
  const loadMore=$('#load-more'),selectionMode=$('#selection-mode'),selectionBar=$('#selection-bar'),clearSelection=$('#clear-selection'),selectAll=$('#select-all'),downloadSelected=$('#download-selected'),favoritesToggle=$('#favorites-toggle'),shareDay=$('#share-day');
  if(loadMore)loadMore.onclick=()=>loadMedia(false).catch(e=>toast(e.message,'error'));
  if(selectionMode)selectionMode.onclick=()=>{state.selectionMode=!state.selectionMode;selectionMode.classList.toggle('active',state.selectionMode);if(selectionBar)selectionBar.classList.toggle('is-hidden',!state.selectionMode);if(!state.selectionMode)state.selection.clear();updateCounts();applyFilter()};
  if(clearSelection)clearSelection.onclick=()=>{if(selectionMode)selectionMode.click();else{state.selection.clear();updateCounts();applyFilter()}};
  if(selectAll)selectAll.onclick=()=>{state.visible.forEach(i=>state.selection.add(i.id));updateCounts();applyFilter()};
  if(downloadSelected)downloadSelected.onclick=()=>{const selected=state.media.filter(i=>state.selection.has(i.id));if(!selected.length)return toast('לא נבחרו תמונות','error');selected.slice(0,20).forEach((item,index)=>setTimeout(()=>{const a=document.createElement('a');a.href=item.download_url;a.download='';document.body.append(a);a.click();a.remove()},index*350));trackDayContent('download',Math.min(selected.length,20));if(selected.length>20)toast('הדפדפן מאפשר עד 20 הורדות בכל פעם','error');else toast('ההורדות התחילו')};
  if(favoritesToggle)favoritesToggle.onclick=()=>{state.kind='all';state.visible=state.media.filter(i=>state.favorites.has(i.id));const grid=$('#media-grid'),empty=$('#media-empty');if(grid)grid.innerHTML=state.visible.map(tile).join('');if(empty)empty.classList.toggle('is-hidden',state.visible.length>0);bindTiles();toast(state.visible.length?`מוצגות ${state.visible.length} תמונות מועדפות`:'עדיין לא סימנת מועדפים',state.visible.length?'success':'error')};
  if(shareDay)shareDay.onclick=async()=>{trackDayContent('share');const data={title:state.day?.title||document.title,text:state.day?.description||'',url:location.href};try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(location.href);toast('הקישור הועתק')}}catch{}};
}
function initTheme(){const stored=localStorage.getItem('camp-theme');if(stored==='dark'||(!stored&&matchMedia('(prefers-color-scheme:dark)').matches))document.body.classList.add('dark');const toggle=$('#theme-toggle');if(toggle)toggle.onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('camp-theme',document.body.classList.contains('dark')?'dark':'light')}}

function dayAnalyticsLabel(){return state.day?.title||`גלריה ${state.slug}`}
function dayAnalyticsKey(){return `day-${state.slug}`}
function trackDayContent(event,value=1){window.CampAnalytics?.content('gallery',dayAnalyticsKey(),dayAnalyticsLabel(),event,value)}

function initDayContentAnalytics(){
  const analytics=window.CampAnalytics;
  if(!analytics)return;
  const bind=video=>{
    if(video.dataset.analyticsBound==='1')return;
    const inLightbox=Boolean(video.closest('#lightbox-stage'));
    const item=state.visible[state.lightboxIndex]||{};
    analytics.bindMedia(video,{
      type:'video',
      key:()=>inLightbox?`media-${item.id||'lightbox'}`:`${dayAnalyticsKey()}-summary`,
      label:()=>inLightbox?(item.title||item.original_name||dayAnalyticsLabel()):`${dayAnalyticsLabel()} — סרטון סיכום`
    });
  };
  document.querySelectorAll('video').forEach(bind);
  const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
    if(!(node instanceof Element))return;
    if(node.matches('video'))bind(node);
    node.querySelectorAll?.('video').forEach(bind);
  })));
  observer.observe(document.body,{childList:true,subtree:true});
}

async function applyRemoteTextOverrides(){try{const data=await fetchJson('/api/texts');for(const row of data.overrides||[]){if(/^\.[\w-]+$/.test(String(row.selector).trim()))continue;try{document.querySelectorAll(row.selector).forEach(node=>{if(node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement)node.placeholder=row.value;else node.textContent=row.value})}catch{}}}catch{}}

async function boot(){setText('#current-year',new Date().getFullYear());state.slug=new URLSearchParams(location.search).get('slug')||'';if(!state.slug){location.href='/#galleries';return}initTheme();initLightbox();initControls();updateCounts();try{await loadMedia(true);await applyRemoteTextOverrides();window.CampAnalytics?.start(`day/${state.slug}`);initDayContentAnalytics()}catch(error){toast(error.message,'error');const grid=$('#media-grid'),empty=$('#media-empty');if(grid)grid.innerHTML='';if(empty)empty.classList.remove('is-hidden')}}
document.addEventListener('DOMContentLoaded',boot);
