const state = { settings: {}, days: [], songs: [], testimonials: [], heroSlides: [], heroSlideIndex: 0, heroSlideTimer: null, currentTrack: -1, filter: 'all', query: '' };
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' })[char]);
const mediaUrl = key => key ? `/api/media/${String(key).split('/').map(encodeURIComponent).join('/')}` : '';
const lightImage = (url, width) => window.CampTheme?.img(url, width) || url;
const truthy = value => value === '1' || value === 1 || value === true || value === 'true';
const formatNumber = value => new Intl.NumberFormat('he-IL').format(Number(value || 0));
const formatDate = value => {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('he-IL', { day:'numeric', month:'long', year:'numeric' }).format(date);
};

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { headers: { 'content-type':'application/json', ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || 'אירעה תקלה זמנית');
  return data;
}

function toast(message, type = 'success') {
  const region = $('#toast-region');
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  region.append(node);
  setTimeout(() => node.remove(), 4200);
}

function setText(selector, value) {
  const node = $(selector);
  if (node && value !== undefined && value !== null) node.textContent = value;
}

function setLink(node, url, text) {
  if (!node) return;
  const href=String(url||'').trim();
  if (href) {
    node.href = href;
    node.classList.remove('is-hidden');
    if (text) node.textContent = text;
    if (/^https?:/i.test(href)) { node.target = '_blank'; node.rel = 'noopener'; }
    else { node.removeAttribute('target'); node.removeAttribute('rel'); }
    node.removeAttribute('aria-disabled');
  } else {
    node.removeAttribute('href');
    node.classList.add('is-hidden');
    node.setAttribute('aria-disabled','true');
  }
}

function homepageVideoEmbedUrl(url, autoplay = false, loop = false, controls = true) {
  const text = String(url || '').trim();
  if (!text) return '';
  try {
    const parsed = new URL(text, location.origin);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
      const id = host === 'youtu.be' ? parsed.pathname.slice(1) : parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).pop();
      if (!id) return text;
      const params = new URLSearchParams({ rel:'0', playsinline:'1', controls:controls ? '1' : '0' });
      if (autoplay) { params.set('autoplay','1'); params.set('mute','1'); }
      if (loop) { params.set('loop','1'); params.set('playlist', id); }
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`;
    }
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop();
      if (!id) return text;
      const params = new URLSearchParams({ autoplay:autoplay ? '1' : '0', muted:autoplay ? '1' : '0', loop:loop ? '1' : '0', controls:controls ? '1' : '0' });
      return `https://player.vimeo.com/video/${encodeURIComponent(id)}?${params}`;
    }
  } catch {}
  return text;
}

function homepageVideoMimeType(src) {
  const clean=String(src||'').split(/[?#]/)[0].toLowerCase();
  if(clean.endsWith('.mp4')||clean.endsWith('.m4v'))return 'video/mp4';
  if(clean.endsWith('.mov'))return 'video/quicktime';
  if(clean.endsWith('.webm'))return 'video/webm';
  return '';
}

function mountPublicVideo(container,src,{poster='',autoplay=false,loop=false,controls=true,muted=false,label='סרטון'}={}) {
  const cleanSrc=String(src||'').trim();
  const shouldAutoplay=Boolean(autoplay&&!isIOS);
  const mimeType=homepageVideoMimeType(cleanSrc);

  /*
   * נבנה כאן בדיוק אותו מבנה שעבר בהצלחה בדף הבדיקה באייפון:
   * <video controls playsinline preload="metadata">
   *   <source src="..." type="video/mp4">
   * </video>
   *
   * לא משתמשים ב-video.src ולא קוראים video.load() ידנית.
   */
  container.classList.remove('video-load-error');

  const posterAttribute=poster
    ? ` poster="${escapeHtml(poster)}"`
    : '';

  const loopAttribute=loop
    ? ' loop'
    : '';

  const autoplayAttribute=shouldAutoplay
    ? ' autoplay'
    : '';

  const mutedAttribute=Boolean(muted&&shouldAutoplay)
    ? ' muted'
    : '';

  const controlsAttribute=(controls||isIOS)
    ? ' controls'
    : '';

  const typeAttribute=mimeType
    ? ` type="${escapeHtml(mimeType)}"`
    : '';

  container.innerHTML=
    `<video${controlsAttribute} playsinline webkit-playsinline preload="metadata"`+
    ` x-webkit-airplay="allow" controlslist="nodownload"`+
    ` aria-label="${escapeHtml(label)}"${posterAttribute}${loopAttribute}`+
    `${autoplayAttribute}${mutedAttribute}>`+
    `<source src="${escapeHtml(cleanSrc)}"${typeAttribute}>`+
    `</video>`;

  const video=$('video',container);

  /*
   * ההודעה הישנה הייתה הודעת CSS כללית שהוצגה על כל error.
   * מאחר שהבדיקה הוכיחה שהסרטון והשרת תקינים, לא מוסיפים יותר
   * את video-load-error ולא מכסים את הנגן בהודעה מטעה.
   */
  video?.addEventListener('error',()=>{
    console.warn('Homepage video error', {
      code:video.error?.code||0,
      message:video.error?.message||'',
      currentSrc:video.currentSrc||cleanSrc
    });
  });

  return video;
}

function homepageMediaType(slot, settings) {
  const configured = settings[`${slot}_media_type`];
  if (['image','video','slideshow'].includes(configured)) return configured;
  if (settings[`${slot}_video_key`] || settings[`${slot}_video_url`]) return 'video';
  if (settings[`${slot}_image_key`]) return 'image';
  return 'default';
}

function renderHomepageMedia(slot, node, settings) {
  if (!node) return;
  const type = homepageMediaType(slot, settings);
  const title = slot === 'hero' ? (settings.hero_title || settings.camp_name) : (settings.story_title || settings.camp_name);
  node.classList.remove('has-image','has-video','has-slideshow','video-load-error');
  if (slot === 'hero' && type === 'slideshow' && state.heroSlides.length) {
    renderHeroSlideshow(node, state.heroSlides, title);
    return;
  }
  if (type === 'image' && settings[`${slot}_image_key`]) {
    node.classList.add('has-image');
    node.innerHTML = `<img src="${lightImage(mediaUrl(settings[`${slot}_image_key`]),1600)}" alt="${escapeHtml(title)}" ${slot === 'hero' ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
    return;
  }
  const videoSource = settings[`${slot}_video_key`] ? mediaUrl(settings[`${slot}_video_key`]) : settings[`${slot}_video_url`] || '';
  if (type === 'video' && videoSource) {
    const autoplay = truthy(settings[`${slot}_video_autoplay`]);
    const loop = truthy(settings[`${slot}_video_loop`]);
    const controls = truthy(settings[`${slot}_video_controls`]) || !autoplay;
    const poster = settings[`${slot}_video_poster_key`] ? mediaUrl(settings[`${slot}_video_poster_key`]) : '';
    const embed = homepageVideoEmbedUrl(videoSource, autoplay, loop, controls);
    const isEmbed = /youtube(?:-nocookie)?\.com\/embed|player\.vimeo\.com\/video/.test(embed);
    node.classList.add('has-video');
    if(isEmbed){
      node.innerHTML=`<iframe src="${escapeHtml(embed)}" title="${escapeHtml(title)}" allow="autoplay; fullscreen; picture-in-picture" loading="${slot === 'hero' ? 'eager' : 'lazy'}" allowfullscreen></iframe>`;
    }else{
      mountPublicVideo(node,videoSource,{poster,autoplay,loop,controls,muted:autoplay,label:title});
    }
    return;
  }
  node.classList.remove('has-image','has-video','has-slideshow','video-load-error');
  node.innerHTML = slot === 'hero'
    ? `<div class="hero-placeholder"><span>🏕️</span><strong>${escapeHtml(settings.camp_name || 'קעמפ גן ישראל')}</strong><small>${escapeHtml(settings.city || '')}</small></div>`
    : `<span class="story-placeholder">☀️</span>`;
}


function clearHeroSlideTimer() {
  if (state.heroSlideTimer) clearTimeout(state.heroSlideTimer);
  state.heroSlideTimer = null;
}

function renderHeroSlideshow(node, slides, title) {
  clearHeroSlideTimer();
  node.classList.add('has-slideshow');
  const published = slides.filter(slide => slide.status === 'published');
  const items = published.length ? published : slides;
  node.innerHTML = `<div class="hero-slides">${items.map((slide,index)=>{
    const label=escapeHtml(slide.alt_text||slide.title||title||`שקופית ${index+1}`);
    if(slide.kind==='video')return `<div class="hero-slide" data-slide-index="${index}"><video src="${escapeHtml(slide.url||mediaUrl(slide.object_key))}" ${slide.poster_url?`poster="${escapeHtml(slide.poster_url)}"`:''} muted playsinline webkit-playsinline x-webkit-airplay="allow" preload="none" ${Number(slide.loop)?'loop':''} ${Number(slide.controls)||isIOS?'controls':''} aria-label="${label}"></video></div>`;
    return `<div class="hero-slide" data-slide-index="${index}"><img src="${escapeHtml(lightImage(slide.url||mediaUrl(slide.object_key),1600))}" alt="${label}" ${index===0?'fetchpriority="high"':'loading="lazy"'}></div>`;
  }).join('')}</div>${items.length>1?`<button class="hero-slide-nav hero-slide-prev" type="button" aria-label="המדיה הקודמת">‹</button><button class="hero-slide-nav hero-slide-next" type="button" aria-label="המדיה הבאה">›</button><div class="hero-slide-dots">${items.map((_,i)=>`<button type="button" data-hero-dot="${i}" aria-label="מעבר לשקופית ${i+1}"></button>`).join('')}</div>`:''}`;
  const slideNodes=$$('.hero-slide',node),dots=$$('[data-hero-dot]',node);

  slideNodes.forEach(slide=>{
    const video=$('video',slide);
    if(!video)return;

    const clearLoadError=()=>slide.classList.remove('video-load-error');

    ['loadedmetadata','loadeddata','canplay','playing'].forEach(eventName=>{
      video.addEventListener(eventName,clearLoadError);
    });
  });

  const activate=(index,manual=false)=>{
    clearHeroSlideTimer();state.heroSlideIndex=(index+items.length)%items.length;
    slideNodes.forEach((slide,i)=>slide.classList.toggle('active',i===state.heroSlideIndex));
    slideNodes.forEach((slide,i)=>{const video=$('video',slide);if(!video)return;const active=i===state.heroSlideIndex;if(active){video.preload='metadata';video.load();if(!isIOS&&Number(items[i].autoplay)!==0)video.play().catch(()=>{})}else{video.pause();try{video.currentTime=0}catch{}video.preload='none'}});
    dots.forEach((dot,i)=>dot.classList.toggle('active',i===state.heroSlideIndex));
    if(items.length>1&&!document.hidden){const seconds=Math.min(60,Math.max(2,Number(items[state.heroSlideIndex].duration_seconds||6)));state.heroSlideTimer=setTimeout(()=>activate(state.heroSlideIndex+1),seconds*1000)}
  };
  $('.hero-slide-prev',node)?.addEventListener('click',()=>activate(state.heroSlideIndex-1,true));
  $('.hero-slide-next',node)?.addEventListener('click',()=>activate(state.heroSlideIndex+1,true));
  dots.forEach(dot=>dot.addEventListener('click',()=>activate(Number(dot.dataset.heroDot),true)));
  node.addEventListener('mouseenter',clearHeroSlideTimer);
  node.addEventListener('mouseleave',()=>activate(state.heroSlideIndex));
  document.addEventListener('visibilitychange',()=>document.hidden?clearHeroSlideTimer():activate(state.heroSlideIndex),{once:false});
  activate(0);
}

function applySettings(settings) {
  state.settings = settings;
  window.CampTheme?.apply(settings);
  setText('#brand-name', settings.camp_name); setText('#brand-season', settings.season_label); setText('#footer-name', settings.camp_name); setText('#footer-text', settings.footer_text);
  setText('#hero-kicker', settings.hero_kicker); setText('#hero-text', settings.hero_text); setText('#story-kicker', settings.story_kicker); setText('#story-text', settings.story_text);
  setText('#gallery-title', settings.gallery_title); setText('#gallery-text', settings.gallery_text); setText('#songs-title', settings.songs_title); setText('#songs-text', settings.songs_text);
  setText('#testimonials-title', settings.testimonials_title); setText('#testimonials-text', settings.testimonials_text); setText('#updates-title', settings.updates_title); setText('#updates-text', settings.updates_text);
  setText('#contact-title', settings.contact_title); setText('#contact-text', settings.contact_text);
  $('#hero-title').innerHTML = highlightLast(settings.hero_title || 'הקיץ מתחיל כאן');
  $('#story-title').innerHTML = highlightLast(settings.story_title || 'קיץ של רגעים שלא שוכחים');
  document.title = settings.seo_title || settings.site_title || settings.camp_name;
  $('meta[name="description"]')?.setAttribute('content', settings.seo_description || '');
  $('meta[name="keywords"]')?.setAttribute('content', settings.seo_keywords || '');
  $('meta[property="og:title"]')?.setAttribute('content', settings.seo_title || settings.camp_name || '');
  $('meta[property="og:description"]')?.setAttribute('content', settings.seo_description || '');

  renderHomepageMedia('hero', $('#hero-media'), settings);
  whenNear($('#story-photo'), node => renderHomepageMedia('story', node, settings));
  initStoryToggle();
  const recordCenter=$('#record-center');if(recordCenter){recordCenter.innerHTML=settings.record_center_image_key?`<img src="${lightImage(mediaUrl(settings.record_center_image_key))}" alt="${escapeHtml(settings.camp_name||'קעמפ גן ישראל')}">`:'GI';}
  const floating=$('#floating-registration');if(floating){const enabled=truthy(settings.floating_registration_enabled)&&settings.registration_button_url;floating.classList.toggle('is-hidden',!enabled);if(enabled)setLink(floating,settings.registration_button_url,settings.floating_registration_text||settings.registration_button_text||'הרשמה לקעמפ');}
  if (settings.logo_key) {
    $$('.brand-mark').forEach(mark => { mark.innerHTML = `<img src="${lightImage(mediaUrl(settings.logo_key))}" alt="">`; mark.classList.add('has-logo'); });
  }
  setLink($('#hero-primary'), settings.hero_primary_button_url || '#galleries', settings.hero_primary_button_text || 'לגלריות');
  setLink($('#hero-secondary'), settings.hero_secondary_button_url || '#latest', settings.hero_secondary_button_text || 'צפו בסרטון');
  $$('.registration-link').forEach(link => setLink(link, settings.registration_button_url, settings.registration_button_text));
  configureContact(settings);
  configureFooter(settings);
  $('#songs')?.classList.toggle('is-hidden', !truthy(settings.show_songs));
  $('#testimonials')?.classList.toggle('is-hidden', !truthy(settings.show_testimonials));
  $('#updates')?.classList.toggle('is-hidden', !truthy(settings.allow_newsletter_signup));
  $('#contact-form')?.classList.toggle('is-hidden', !truthy(settings.allow_contact_form));
  $('#testimonial-open')?.classList.toggle('is-hidden', !truthy(settings.allow_testimonial_submission));
  if (truthy(settings.show_countdown) && settings.countdown_target) startCountdown(settings.countdown_target); else $('#countdown')?.classList.add('is-hidden');
}

/* The story media can be a large video, so it is only requested when the visitor gets close to it. */
function whenNear(node, callback) {
  if (!node) return;
  if (!('IntersectionObserver' in window)) { callback(node); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    callback(node);
  }, { rootMargin:'600px 0px' });
  observer.observe(node);
}

/* On phones a long story opens on demand instead of filling several screens. */
function initStoryToggle() {
  const text = $('#story-text'), button = $('#story-more');
  if (!text || !button || button.dataset.ready) return;
  button.dataset.ready = '1';
  button.classList.toggle('is-hidden', text.textContent.length < 320);
  text.classList.toggle('is-clamped', text.textContent.length >= 320);
  button.addEventListener('click', () => {
    const open = !text.classList.toggle('is-clamped');
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'פחות' : 'קראו עוד';
  });
}

/* Parents' stories scroll sideways; the arrows move one card at a time. */
function initTestimonialArrows() {
  const track = $('#testimonials-track');
  $$('[data-testimonials]').forEach(button => button.addEventListener('click', () => {
    const card = $('.testimonial-card', track);
    if (card) track.scrollBy({ left:-Number(button.dataset.testimonials) * (card.offsetWidth + 18), behavior:'smooth' });
  }));
}

function highlightLast(text) {
  const words = String(text).trim().split(/\s+/);
  if (words.length < 2) return escapeHtml(text);
  const last = words.pop();
  return `${escapeHtml(words.join(' '))} <em>${escapeHtml(last)}</em>`;
}

function configureContact(settings) {
  const phone=$('#contact-phone'),whatsapp=$('#contact-whatsapp'),email=$('#contact-email'),address=$('#contact-address');
  [phone,whatsapp,email,address].forEach(node=>node?.classList.add('is-hidden'));
  if (settings.phone&&phone) { phone.href=`tel:${settings.phone.replace(/[^+\d]/g,'')}`; $('strong',phone).textContent=settings.phone; phone.classList.remove('is-hidden'); }
  if (settings.whatsapp&&whatsapp) { const digits=settings.whatsapp.replace(/\D/g,'').replace(/^0/,'972'); whatsapp.href=`https://wa.me/${digits}`; whatsapp.target='_blank'; whatsapp.rel='noopener'; whatsapp.classList.remove('is-hidden'); }
  if (settings.email&&email) { email.href=`mailto:${settings.email}`; $('strong',email).textContent=settings.email; email.classList.remove('is-hidden'); }
  if (settings.address&&address) { $('strong',address).textContent=settings.address; address.classList.remove('is-hidden'); address.onclick=settings.map_url?()=>window.open(settings.map_url,'_blank','noopener'):null; address.style.cursor=settings.map_url?'pointer':''; }
}

function configureFooter(settings) {
  const social = $('#social-links');
  const items = [ ['instagram_url','IG'], ['youtube_url','▶'], ['facebook_url','f'] ].filter(([key]) => settings[key]);
  social.innerHTML = items.map(([key,label]) => `<a href="${escapeHtml(settings[key])}" target="_blank" rel="noopener" aria-label="${label}">${label}</a>`).join('');
  const logoKeys = ['footer_logo_1_key','footer_logo_2_key','footer_logo_3_key'].filter(key => settings[key]);
  $('#footer-logos').innerHTML = logoKeys.map(key => `<img src="${lightImage(mediaUrl(settings[key]))}" alt="לוגו שותף" loading="lazy">`).join('');
}

function renderAnnouncement(announcement) {
  if (!announcement || sessionStorage.getItem(`announcement-${announcement.id}`) === 'closed') return;
  const box = $('#announcement');
  box.dataset.tone = announcement.tone;
  setText('#announcement-title', announcement.title); setText('#announcement-body', announcement.body);
  setLink($('#announcement-link'), announcement.button_url, announcement.button_text);
  box.classList.remove('is-hidden');
  $('#announcement-close').onclick = () => { box.classList.add('is-hidden'); sessionStorage.setItem(`announcement-${announcement.id}`, 'closed'); };
}

function renderStats(totals) {
  setText('#stat-days', formatNumber(totals.days)); setText('#stat-photos', formatNumber(totals.photos)); setText('#stat-videos', formatNumber(totals.videos)); setText('#stat-songs', formatNumber(totals.songs));
}

function renderLatest(day) {
  const card = $('#latest-card');
  if (!day) return;
  const src = day.cover_url || '';
  card.innerHTML = `<div class="latest-media">${src ? `<img src="${lightImage(src,1600)}" alt="${escapeHtml(day.title)}" loading="lazy">` : `<div class="hero-placeholder"><span>📸</span><strong>${escapeHtml(day.title)}</strong></div>`}${day.video_src ? '<span class="day-card-play">▶</span>' : ''}</div><div class="latest-content"><span class="pill">${escapeHtml(day.label || 'היום האחרון')}</span><h3>${escapeHtml(day.title)}</h3><p>${escapeHtml(day.description || 'כל הרגעים, החיוכים והחוויות של היום מחכים לכם בגלריה.')}</p><div class="latest-meta"><span>📅 ${escapeHtml(day.hebrew_date || formatDate(day.date) || '')}</span><span>📸 ${formatNumber(day.photo_count)} תמונות</span></div><a class="button button-primary" href="/day.html?slug=${encodeURIComponent(day.slug)}">פתיחת הגלריה</a></div>`;
}

function dayCard(day) {
  const image = day.cover_url ? `<img src="${lightImage(day.cover_url)}" alt="${escapeHtml(day.title)}" loading="lazy">` : `<div class="hero-placeholder"><span>🏕️</span><strong>${escapeHtml(day.title)}</strong></div>`;
  return `<a class="day-card reveal" href="/day.html?slug=${encodeURIComponent(day.slug)}" data-title="${escapeHtml(`${day.title} ${day.label} ${day.date} ${day.hebrew_date}`.toLowerCase())}" data-photos="${Number(day.photo_count)>0}" data-video="${Boolean(day.video_src || Number(day.video_count)>0)}"><div class="day-card-image">${image}<span class="day-card-badge">${escapeHtml(day.label || day.hebrew_date || formatDate(day.date) || 'יום בקעמפ')}</span>${day.video_src ? '<span class="day-card-play">▶</span>' : ''}</div><div class="day-card-body"><h3>${escapeHtml(day.title)}</h3><p>${escapeHtml(day.description || 'גלריית התמונות והסרטונים של היום')}</p><div class="day-card-footer"><span>📸 ${formatNumber(day.photo_count)} תמונות</span><span>לגלריה ←</span></div></div></a>`;
}

function renderDays(days) {
  state.days = days;
  const grid = $('#days-grid');
  grid.innerHTML = days.map(dayCard).join('');
  filterDays();
  initReveals();
}

function filterDays() {
  const cards = $$('.day-card', $('#days-grid'));
  let visible = 0;
  cards.forEach(card => {
    const matchSearch = !state.query || card.dataset.title.includes(state.query.toLowerCase());
    const matchFilter = state.filter === 'all' || (state.filter === 'photos' && card.dataset.photos === 'true') || (state.filter === 'video' && card.dataset.video === 'true');
    card.classList.toggle('is-hidden', !(matchSearch && matchFilter));
    if (matchSearch && matchFilter) visible += 1;
  });
  $('#days-empty').classList.toggle('is-hidden', visible > 0);
}

function renderTestimonials(items) {
  state.testimonials = items;
  if (!items.length) return;
  $('#testimonials-track').innerHTML = items.map(item => `<article class="testimonial-card"><div class="stars">${'★'.repeat(Number(item.rating)||5)}${'☆'.repeat(5-(Number(item.rating)||5))}</div><p>“${escapeHtml(item.message)}”</p><footer><span class="testimonial-avatar">${escapeHtml((item.name||'ה').slice(0,1))}</span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.relation || 'משפחת הקעמפ')}</small></div></footer></article>`).join('');
}

function renderSongs(songs) {
  state.songs = songs;
  const list = $('#playlist');
  if (!songs.length) return;
  list.innerHTML = songs.map((song,index) => `<button class="playlist-item" data-track="${index}"><span class="playlist-number">${index+1}</span><span class="playlist-copy"><strong>${escapeHtml(song.title || song.original_name || `המנון ${index+1}`)}</strong><small>${escapeHtml(song.caption || 'קעמפ גן ישראל חדרה')}</small></span><span>▶</span></button>`).join('');
  $$('.playlist-item', list).forEach(button => button.addEventListener('click', () => loadTrack(Number(button.dataset.track), true)));
  loadTrack(0, false);
}

function loadTrack(index, autoplay) {
  if (!state.songs.length) return;
  state.currentTrack = (index + state.songs.length) % state.songs.length;
  const song = state.songs[state.currentTrack], audio = $('#audio-player');
  audio.src = song.url || mediaUrl(song.object_key);const center=$('#record-center');if(center){const art=song.artwork_key||state.settings.record_center_image_key;center.innerHTML=art?`<img src="${lightImage(mediaUrl(art))}" alt="${escapeHtml(song.title||'המנון')}">`:'GI';} setText('#track-title', song.title || song.original_name || `המנון ${state.currentTrack+1}`); setText('#track-subtitle', song.caption || state.settings.camp_name);
  $$('.playlist-item').forEach((item,i)=>item.classList.toggle('active',i===state.currentTrack));
  if (autoplay) audio.play().catch(()=>{});
}

function initPlayer() {
  const audio = $('#audio-player'), player = $('#music-player'), play = $('#play-track'), progress = $('#audio-progress');
  play.addEventListener('click',()=>{ if(!audio.src)return; audio.paused?audio.play():audio.pause(); });
  audio.addEventListener('play',()=>{player.classList.add('playing');play.textContent='❚❚';});
  audio.addEventListener('pause',()=>{player.classList.remove('playing');play.textContent='▶';});
  audio.addEventListener('timeupdate',()=>{ const percent=audio.duration?audio.currentTime/audio.duration*100:0;progress.value=percent;setText('#current-time',formatTime(audio.currentTime));setText('#duration-time',formatTime(audio.duration)); });
  audio.addEventListener('ended',()=>{ if(audio.loop)audio.play();else loadTrack(state.currentTrack+1,true); });
  progress.addEventListener('input',()=>{if(audio.duration)audio.currentTime=Number(progress.value)/100*audio.duration;});
  $('#prev-track').addEventListener('click',()=>loadTrack(state.currentTrack-1,true)); $('#next-track').addEventListener('click',()=>loadTrack(state.currentTrack+1,true));
  $('#loop-track').addEventListener('click',event=>{audio.loop=!audio.loop;event.currentTarget.classList.toggle('active',audio.loop);});
  $('#audio-volume').addEventListener('input',event=>{audio.volume=Number(event.target.value);}); audio.volume=.8;
}

function formatTime(seconds) { if(!Number.isFinite(seconds))return '0:00'; return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`; }

function initForms() {
  const bind = (formSelector, endpoint, transform, successAction) => {
    const form = $(formSelector); if(!form)return;
    form.addEventListener('submit',async event=>{
      event.preventDefault(); const button=$('button[type="submit"]',form),status=$('.form-status',form); button.disabled=true; status.textContent='שולח...'; status.className='form-status';
      try{ const values=Object.fromEntries(new FormData(form)); const payload=transform(values,form); const data=await fetchJson(endpoint,{method:'POST',body:JSON.stringify(payload)}); const actionKey=endpoint.replace('/api/',''); window.CampAnalytics?.content('action',actionKey,endpoint==='/api/contact'?'יצירת קשר':(endpoint==='/api/subscribe'||endpoint==='/api/lead')?'הרשמה לעדכונים':'שליחת תגובה','submit'); status.textContent=data.message||'נשלח בהצלחה';status.classList.add('success');form.reset();successAction?.();toast(data.message||'נשלח בהצלחה'); }
      catch(error){status.textContent=error.message;status.classList.add('error');toast(error.message,'error');}
      finally{button.disabled=false;}
    });
  };
  bind('#subscribe-form','/api/lead',(v,f)=>({...v,consent:$('[name="consent"]',f).checked,whatsapp_opt_in:$('[name="consent"]',f).checked}));
  bind('#contact-form','/api/contact',v=>v);
  bind('#testimonial-form','/api/testimonials',(v)=>({...v,rating:Number(v.rating)||5}),()=>setTimeout(()=>$('#testimonial-modal').close(),900));
}


function getPageScrollY() {
  return Math.max(
    window.pageYOffset ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0,
    0
  );
}

/*
 * תפריט צף אמין ל-Safari באייפון:
 * התפריט נמצא בזרימה הרגילה בראש העמוד.
 * אחרי שעוברים אותו, גלילה קלה למעלה מצמידה אותו לראש המסך.
 * גלילה למטה מחזירה אותו למקומו המקורי שמחוץ למסך.
 */
function initFloatingHeader() {
  const header = $('#site-header');
  const menuButton = $('#menu-button');
  const backToTop = $('#back-to-top');

  if (!header || header.dataset.floatingHeaderReady === 'true') return;
  header.dataset.floatingHeaderReady = 'true';

  let lastScrollY = getPageScrollY();
  let lastTouchY = null;
  let frameId = 0;

  const headerHeight = () => Math.max(header.offsetHeight || 0, 64);
  const topReleasePoint = () => headerHeight() + 48;
  const menuIsOpen = () => menuButton?.getAttribute('aria-expanded') === 'true';

  const showFloatingHeader = () => {
    if (getPageScrollY() <= topReleasePoint()) {
      header.classList.remove('is-floating');
      return;
    }
    header.classList.add('is-floating');
  };

  const hideFloatingHeader = () => {
    if (!menuIsOpen()) header.classList.remove('is-floating');
  };

  const updateFromScroll = () => {
    frameId = 0;

    const currentScrollY = getPageScrollY();
    const delta = currentScrollY - lastScrollY;
    const atTop = currentScrollY <= topReleasePoint();

    header.classList.toggle('scrolled', currentScrollY > 10);
    backToTop?.classList.toggle('visible', currentScrollY > 650);

    if (atTop) {
      header.classList.remove('is-floating');
    } else if (menuIsOpen()) {
      showFloatingHeader();
    } else if (delta <= -2) {
      showFloatingHeader();
    } else if (delta >= 3) {
      hideFloatingHeader();
    }

    lastScrollY = currentScrollY;
  };

  const requestScrollUpdate = () => {
    if (frameId) return;
    frameId = window.requestAnimationFrame(updateFromScroll);
  };

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });

  /*
   * ב-iOS אירוע scroll עלול להגיע באיחור בזמן גרירה או תנופה.
   * לכן מזהים גם ישירות את כיוון האצבע.
   */
  document.addEventListener('touchstart', event => {
    lastTouchY = event.touches[0]?.clientY ?? null;
  }, { passive: true });

  document.addEventListener('touchmove', event => {
    const currentTouchY = event.touches[0]?.clientY;
    if (currentTouchY == null || lastTouchY == null) return;

    const fingerDelta = currentTouchY - lastTouchY;
    const currentScrollY = getPageScrollY();

    if (currentScrollY <= topReleasePoint()) {
      header.classList.remove('is-floating');
    } else if (menuIsOpen() || fingerDelta >= 3) {
      showFloatingHeader();
    } else if (fingerDelta <= -5) {
      hideFloatingHeader();
    }

    lastTouchY = currentTouchY;
    lastScrollY = currentScrollY;
  }, { passive: true });

  document.addEventListener('touchend', () => {
    lastTouchY = null;
    requestScrollUpdate();
  }, { passive: true });

  document.addEventListener('touchcancel', () => {
    lastTouchY = null;
  }, { passive: true });

  menuButton?.addEventListener('click', () => {
    window.setTimeout(() => {
      if (menuIsOpen()) showFloatingHeader();
      else requestScrollUpdate();
    }, 0);
  });

  window.addEventListener('pageshow', () => {
    lastScrollY = getPageScrollY();
    lastTouchY = null;
    if (lastScrollY <= topReleasePoint()) header.classList.remove('is-floating');
    requestScrollUpdate();
  });

  window.addEventListener('orientationchange', () => {
    header.classList.remove('is-floating');
    window.setTimeout(() => {
      lastScrollY = getPageScrollY();
      requestScrollUpdate();
    }, 250);
  }, { passive: true });

  updateFromScroll();
}

/*
 * מסיר Service Worker ומטמונים ישנים שיכולים להשאיר באייפון
 * גרסה קודמת של ה-CSS או ה-JavaScript.
 */
async function disableLegacyServiceWorker() {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(registration => registration.unregister()));
    }

    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
    }
  } catch (error) {
    console.warn('Legacy cache cleanup failed', error);
  }
}

function initInteractions() {
  initFloatingHeader();

  const header=$('#site-header'),backToTop=$('#back-to-top');
  backToTop?.addEventListener('click',()=>scrollTo({top:0,behavior:'smooth'}));

  const menu=$('#menu-button'),nav=$('#mobile-nav');
  if(menu&&nav){
    menu.addEventListener('click',()=>{
      const open=menu.classList.toggle('active');
      if (open && getPageScrollY() > header.offsetHeight) header.classList.add('is-floating');
      nav.classList.toggle('open',open);
      menu.setAttribute('aria-expanded',String(open));
    });
    $$('#mobile-nav a').forEach(a=>a.addEventListener('click',()=>{
      menu.classList.remove('active');
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded','false');
    }));
  }

  $('#gallery-search')?.addEventListener('input',event=>{state.query=event.target.value.trim();filterDays();});
  $$('.filter-chips .chip').forEach(button=>button.addEventListener('click',()=>{
    $$('.filter-chips .chip').forEach(x=>x.classList.remove('active'));
    button.classList.add('active');
    state.filter=button.dataset.filter;
    filterDays();
  }));
  $('#testimonial-open')?.addEventListener('click',()=>$('#testimonial-modal')?.showModal());
  $$('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog')?.close()));

  const searchOpen=$('#search-open'),searchModal=$('#search-modal'),searchInput=$('#global-search-input');
  searchOpen?.addEventListener('click',()=>{
    renderSearch('');
    searchModal?.showModal();
    setTimeout(()=>searchInput?.focus(),50);
  });
  $('#search-close')?.addEventListener('click',()=>searchModal?.close());
  searchInput?.addEventListener('input',event=>renderSearch(event.target.value));
  searchModal?.addEventListener('click',event=>{if(event.target===searchModal)searchModal.close();});

  initTheme();
  initReveals();
  initTestimonialArrows();
}

function renderSearch(query) {
  const q=query.trim().toLowerCase(); const results=q?state.days.filter(day=>`${day.title} ${day.label} ${day.date} ${day.hebrew_date} ${day.description}`.toLowerCase().includes(q)):state.days.slice(0,6);
  $('#global-search-results').innerHTML=results.length?results.map(day=>`<a class="search-result" href="/day.html?slug=${encodeURIComponent(day.slug)}">${day.cover_url?`<img src="${lightImage(day.cover_url)}" alt="">`:'<span class="stat-icon">📷</span>'}<div><strong>${escapeHtml(day.title)}</strong><small>${escapeHtml(day.hebrew_date||formatDate(day.date)||`${day.photo_count||0} תמונות`)}</small></div></a>`).join(''):'<div class="empty-state"><span>🔎</span><h3>לא נמצאו תוצאות</h3></div>';
}

function initTheme() {
  const stored=localStorage.getItem('camp-theme');
  if(stored==='dark'||(!stored&&matchMedia('(prefers-color-scheme:dark)').matches))document.body.classList.add('dark');
  $('#theme-toggle')?.addEventListener('click',()=>{
    document.body.classList.toggle('dark');
    localStorage.setItem('camp-theme',document.body.classList.contains('dark')?'dark':'light');
  });
}

function initReveals() {
  const nodes=$$('.reveal:not(.visible)');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){nodes.forEach(n=>n.classList.add('visible'));return;}
  nodes.forEach(node=>{if(!node.dataset.delay){const siblings=[...node.parentElement?.children||[]].filter(x=>x.classList?.contains('reveal'));const local=Math.max(0,siblings.indexOf(node));node.style.setProperty('--reveal-delay',`${Math.min(local*55,330)}ms`);}else node.style.setProperty('--reveal-delay',`${node.dataset.delay}ms`);});
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){requestAnimationFrame(()=>entry.target.classList.add('visible'));observer.unobserve(entry.target);}}),{threshold:.10,rootMargin:'0px 0px -5%'});
  nodes.forEach(node=>observer.observe(node));
}

function startCountdown(target) {
  const date=new Date(target);if(Number.isNaN(date.getTime()))return;const box=$('#countdown');box.classList.remove('is-hidden');
  const update=()=>{const diff=Math.max(0,date-Date.now());const days=Math.floor(diff/86400000),hours=Math.floor(diff/3600000)%24,minutes=Math.floor(diff/60000)%60,seconds=Math.floor(diff/1000)%60;setText('#count-days',String(days).padStart(2,'0'));setText('#count-hours',String(hours).padStart(2,'0'));setText('#count-minutes',String(minutes).padStart(2,'0'));setText('#count-seconds',String(seconds).padStart(2,'0'));if(diff<=0)clearInterval(timer);};update();const timer=setInterval(update,1000);
}

function applyTextOverrides(rows){for(const row of rows||[]){try{(window.CampTheme?.overrideTargets(row.selector)||[]).forEach(node=>{if(node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement){node.placeholder=row.value}else node.textContent=row.value})}catch{}}}



function analyticsMediaKeyFromUrl(value){
  const text=String(value||'').split(/[?#]/)[0];
  return text.split('/').filter(Boolean).pop()||text||'media';
}

function initContentAnalytics(){
  const analytics=window.CampAnalytics;
  if(!analytics)return;

  const bindVideo=video=>{
    if(video.dataset.analyticsBound==='1')return;
    const host=video.closest('#hero-media,#story-photo,.hero-slide,.latest-media');
    const slot=host?.id==='hero-media'?'homepage-hero':host?.id==='story-photo'?'homepage-story':host?.classList.contains('latest-media')?'homepage-latest':analyticsMediaKeyFromUrl(video.currentSrc||video.src);
    const label=host?.id==='hero-media'?'סרטון ראשי בדף הבית':host?.id==='story-photo'?'סרטון הסיפור בדף הבית':video.getAttribute('aria-label')||document.title;
    analytics.bindMedia(video,{type:'video',key:()=>slot,label:()=>label});
  };

  document.querySelectorAll('video').forEach(bindVideo);
  const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
    if(!(node instanceof Element))return;
    if(node.matches('video'))bindVideo(node);
    node.querySelectorAll?.('video').forEach(bindVideo);
  })));
  observer.observe(document.body,{childList:true,subtree:true});

  const audio=$('#audio-player');
  if(audio){
    analytics.bindMedia(audio,{
      type:'audio',
      key:()=>{const song=state.songs[state.currentTrack]||{};return String(song.id||song.object_key||analyticsMediaKeyFromUrl(audio.currentSrc||audio.src)||'song')},
      label:()=>{const song=state.songs[state.currentTrack]||{};return song.title||song.original_name||'המנון הקעמפ'}
    });
  }
}

function stabilizeMobileViewport(){
  const apply=()=>{
    const width=document.documentElement.clientWidth;
    document.documentElement.style.setProperty('--app-width',`${width}px`);
    document.documentElement.style.maxWidth='100%';
    document.body.style.maxWidth='100%';
    document.body.style.overflowX='hidden';
  };
  apply();
  window.addEventListener('resize',apply,{passive:true});
  window.addEventListener('orientationchange',()=>setTimeout(apply,120),{passive:true});
}

async function boot() {
  if (window.__campBootStarted) return;
  window.__campBootStarted = true;
  stabilizeMobileViewport();
  const loader=$('#site-loader');
  const loaderFallback=setTimeout(()=>loader?.classList.add('loaded'),3500);
  setText('#current-year',new Date().getFullYear());
  try{initPlayer();}catch(error){console.error('initPlayer failed',error);}
  try{initForms();}catch(error){console.error('initForms failed',error);}
  try{initInteractions();}catch(error){console.error('initInteractions failed',error);}
  try {
    const data=await fetchJson('/api/site');
    state.heroSlides=data.hero_slides||[];applySettings(data.settings||{});renderAnnouncement(data.announcement);renderStats(data.totals||{});renderLatest(data.latest_day);renderDays(data.days||[]);renderSongs(data.songs||[]);renderTestimonials(data.testimonials||[]);applyTextOverrides(data.text_overrides||[]);
    if(data.setup?.required) console.info('Camp setup required',data.setup);
  } catch(error) { toast('האתר נטען במצב בסיסי. נסו לרענן בעוד רגע.','error'); renderDays([]); }
  finally {
    clearTimeout(loaderFallback);
    loader?.classList.add('loaded');
    window.CampAnalytics?.start(location.pathname||'/');
    initContentAnalytics();
  }
  disableLegacyServiceWorker();
}

document.addEventListener('DOMContentLoaded',boot);
