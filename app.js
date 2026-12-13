/* ============================================================
   NOCTURNE — front end
   ============================================================ */
const CFG = {
  // /api/ = primary source, /api2/ /api3/ = backups (written in .api-proxy)
  apis: ['/api/', '/api2/', '/api3/'],
  pageSize: 24,
  hotCats: 14,
  topic: '',
  topicCats: [],
};

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(params, allowFailover = true) {
  const u = new URL(CFG.apis[S.line], location.origin);
  Object.entries(params).forEach(([k, v]) => v != null && u.searchParams.set(k, v));
  try {
    const r = await fetch(u, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) {
    if (allowFailover) {
      for (let i = S.line + 1; i < CFG.apis.length; i++) {
        if (S.dead.has(i)) continue;
        try {
          const u2 = new URL(CFG.apis[i], location.origin);
          Object.entries(params).forEach(([k, v]) => v != null && u2.searchParams.set(k, v));
          const r2 = await fetch(u2, { headers: { Accept: 'application/json' } });
          if (!r2.ok) { S.dead.add(i); continue; }
          S.line = i;
          return await r2.json();
        } catch (_) { S.dead.add(i); }
      }
    }
    throw e;
  }
}

const S = { cat: '', kw: '', page: 1, pages: 1, total: 0, list: [], cats: [], loading: false,
            line: 0, dead: new Set() };

const skeleton = (n = 18) =>
  `<div class="grid">${'<div class="sk"></div>'.repeat(n)}</div>`;

/* ── card ───────────────────────────── */
function card(v) {
  const tag = v.vod_remarks || '';
  const cat = v.type_name || '';
  const yr = (v.vod_time || '').slice(0, 4);
  const code = (v.vod_name || '').match(/^[A-Z]{2,5}[-\s]?\d{2,5}/i);
  return `<article class="card" data-id="${v.vod_id}" tabindex="0">
    <div class="thumb">
      ${code ? `<span class="badge badge-tag">${esc(code[0])}</span>` : ''}
      ${tag ? `<span class="badge badge-hd">${esc(tag)}</span>` : ''}
      <img data-src="${esc(v.vod_pic || '')}" alt="${esc(v.vod_name)}" loading="lazy">
      <span class="play-hint"><span>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </span></span>
    </div>
    <div class="c-name">${esc(v.vod_name)}</div>
    <div class="c-sub">
      ${cat ? `<span class="c-cat">${esc(cat)}</span>` : ''}
      ${yr ? `<span>${yr}</span>` : ''}
    </div>
  </article>`;
}

/* ── lazy images ────────────────────── */
const io = new IntersectionObserver(es => {
  es.forEach(e => {
    if (!e.isIntersecting) return;
    const img = e.target;
    io.unobserve(img);
    const src = img.dataset.src;
    if (!src) { img.style.display = 'none'; return; }
    img.src = src;
    img.onload = () => img.classList.add('in');
    img.onerror = () => { img.style.display = 'none'; };
  });
}, { rootMargin: '280px' });

const bindLazy = root => $$('img[data-src]', root).forEach(i => io.observe(i));

/* ── categories ─────────────────────── */
async function loadCats() {
  try {
    if (CFG.topic && CFG.topicCats.length) {
      S.cats = CFG.topicCats.map(w => ({ type_id: 'kw:' + w, type_name: w }));
      renderCats();
      return;
    }
    const d = await api({ ac: 'list' });
    if (d.class?.length) { S.cats = leafCats(d.class); renderCats(); }
  } catch (e) { /* categories are optional */ }
}

// parent categories of the source often hold zero titles — keep leaves only
function leafCats(all) {
  const parents = new Set(all.map(c => String(c.type_pid)));
  const leaves = all.filter(c => !parents.has(String(c.type_id)));
  return leaves.length ? leaves : all;
}

function renderCats() {
  const box = $('#catsIn');
  const items = [{ type_id: '', type_name: 'All' }, ...S.cats.slice(0, CFG.hotCats)];
  box.innerHTML = items.map(c =>
    `<button class="cat${String(c.type_id) === String(S.cat) ? ' on' : ''}" data-id="${c.type_id}">${esc(c.type_name)}</button>`
  ).join('');
}

/* ── list ───────────────────────────── */
async function load(reset = false) {
  if (S.loading) return;
  S.loading = true;
  const app = $('#app');
  if (reset) { S.page = 1; S.list = []; app.innerHTML = skeleton(); }

  try {
    const wd = [CFG.topic, S.kw].filter(Boolean).join(' ') || null;
    const d = await api({ ac: 'videolist', pg: S.page, pagesize: CFG.pageSize,
                          t: (CFG.topic ? null : (S.cat || null)), wd });
    S.pages = d.pagecount || 1;
    S.total = d.total || 0;
    S.list.push(...(d.list || []));
    render();
  } catch (e) {
    app.innerHTML = state('load-fail', "Couldn't load the library", 'Check your connection and try again.');
  } finally {
    S.loading = false;
  }
}

function state(kind, title, sub) {
  const ico = kind === 'empty'
    ? '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'
    : '<circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/>';
  return `<div class="state">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">${ico}</svg>
    <p>${esc(title)}</p><small>${esc(sub)}</small></div>`;
}

function render() {
  const app = $('#app');
  if (!S.list.length) {
    app.innerHTML = state('empty',
      S.kw ? `Nothing found for “${S.kw}”` : 'Nothing in this category yet',
      'Try another keyword or category.');
    return;
  }
  const title = S.kw ? `Search · ${S.kw}`
    : (S.cats.find(c => String(c.type_id) === String(S.cat))?.type_name || 'Latest additions');
  app.innerHTML = `
    <div class="sec-hd">
      <h2>${esc(title)}</h2>
      <span class="meta">${S.total.toLocaleString()} titles · page ${S.page} of ${S.pages}</span>
    </div>
    <div class="grid">${S.list.map(card).join('')}</div>
    ${S.page < S.pages ? '<div class="more"><button id="moreBtn">Load more</button></div>' : ''}`;
  bindLazy(app);
}

/* ── playback ───────────────────────── */
let hls = null;

// "第12集" / "HD" style episode labels → readable English
function epName(raw, i) {
  const n = String(raw || '').trim();
  const cn = n.match(/^第\s*(\d+)\s*[集话話]/);
  if (cn) return 'Part ' + cn[1];
  if (/^播放$/.test(n)) return 'Play';
  return n || 'Part ' + (i + 1);
}

async function play(id) {
  const mask = $('#pmask');
  mask.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#pTitle').textContent = 'Loading…';
  $('#eps').innerHTML = '';
  hideFallback();

  try {
    let v = S.list.find(x => String(x.vod_id) === String(id));
    if (!v?.vod_play_url) {
      const d = await api({ ac: 'detail', ids: id });
      v = d.list?.[0];
    }
    if (!v) throw new Error('no data');
    $('#pTitle').textContent = v.vod_name || 'Now playing';

    // vod_play_url: "ep$url#ep$url" — several lines separated by "$$$" (use the first)
    const line = String(v.vod_play_url || '').split('$$$')[0];
    const eps = line.split('#').map((s, i) => {
      const cut = s.lastIndexOf('$');           // URLs may contain '$'
      if (cut < 0) return null;
      const url = s.slice(cut + 1).trim();
      return url ? { name: epName(s.slice(0, cut), i), url } : null;
    }).filter(Boolean);
    if (!eps.length) throw new Error('no source');

    if (eps.length > 1) {
      $('#eps').innerHTML = eps.map((e, i) =>
        `<button class="ep${i === 0 ? ' on' : ''}" data-u="${esc(e.url)}">${esc(e.name)}</button>`).join('');
    }
    src(eps[0].url);
  } catch (e) {
    $('#pTitle').textContent = 'Now playing';
    showFallback('', 'No playable stream for this title', 'Pick another scene or another title — the rest of the library is unaffected.');
  }
}

function showFallback(url, why, tip) {
  const box = $('#pfall');
  $('#pfWhy').textContent = why || "This stream won't open right now";
  $('#pfTip').textContent = tip || 'The source server may be having a moment — try another scene or another title.';
  const a = $('#pfLink');
  if (url) { a.href = url; a.hidden = false; } else { a.hidden = true; }
  $('#pfSwitch').hidden = !hasOtherLine();
  box.hidden = false;
  $('#video').removeAttribute('controls');
}

const hasOtherLine = () =>
  CFG.apis.some((_, i) => i !== S.line && !S.dead.has(i));

async function switchLine() {
  const cur = S.line;
  for (let k = 1; k <= CFG.apis.length; k++) {
    const i = (cur + k) % CFG.apis.length;
    if (i === cur || S.dead.has(i)) continue;
    S.line = i;
    try {
      const d = await api({ ac: 'list' }, false);
      if (!d || !(d.class || d.list)) throw new Error('empty');
      closePlayer();
      S.cat = ''; S.kw = ''; S.cats = [];
      if ($('#q')) { $('#q').value = ''; $('#clr').hidden = true; }
      loadCats(); load(true);
      window.scrollTo({ top: 0 });
      return;
    } catch (_) {
      S.dead.add(i);
    }
  }
  S.line = cur;
  $('#pfWhy').textContent = 'No other source reachable';
  $('#pfTip').textContent = 'The provider may be under maintenance — give it a few minutes.';
  $('#pfSwitch').hidden = true;
}

const hideFallback = () => {
  clearTimeout(playTimer);
  $('#pfall').hidden = true;
  $('#video').setAttribute('controls', '');
};

let playTimer = null;

function src(url) {
  const video = $('#video');
  hideFallback();
  if (hls) { hls.destroy(); hls = null; }

  clearTimeout(playTimer);
  playTimer = setTimeout(() => {
    if (video.readyState < 2) {
      showFallback(url, "This stream won't open right now",
        'The source server is out of reach — switch source or try another title.');
    }
  }, 12000);
  video.oncanplay = () => clearTimeout(playTimer);

  // always prefer hls.js: Chrome reports "maybe" for m3u8 in canPlayType but can't play it
  if (window.Hls?.isSupported()) {
    hls = new Hls({ maxBufferLength: 30 });
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
    hls.on(Hls.Events.ERROR, (_, d) => {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !hls._retried) {
        hls._retried = true; hls.startLoad(); return;
      }
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !hls._recovered) {
        hls._recovered = true; hls.recoverMediaError(); return;
      }
      showFallback(url, "This stream won't open right now",
        'The source server is out of reach — switch source, or copy the link into a player.');
    });
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url;
    video.onerror = () => showFallback(url, "This stream won't open right now");
  } else {
    video.src = url;
    video.onerror = () => showFallback(url, "This stream won't open right now");
  }
  video.play().catch(() => {});
}

function closePlayer() {
  $('#pmask').hidden = true;
  hideFallback();
  document.body.style.overflow = '';
  const v = $('#video');
  v.pause(); v.removeAttribute('src'); v.load();
  if (hls) { hls.destroy(); hls = null; }
}

/* ── events ─────────────────────────── */
document.addEventListener('click', e => {
  const cat = e.target.closest('.cat');
  if (cat) {
    const id = cat.dataset.id;
    if (id.startsWith('kw:')) { S.cat = id; S.kw = id.slice(3); }
    else { S.cat = id; S.kw = ''; }
    $('#q').value = ''; $('#clr').hidden = true;
    renderCats(); load(true); window.scrollTo({ top: 0 });
    $('#cats').classList.remove('open');
    return;
  }

  const c = e.target.closest('.card');
  if (c) { play(c.dataset.id); return; }

  if (e.target.closest('#moreBtn')) { S.page++; load(); return; }

  const ep = e.target.closest('.ep');
  if (ep) { $$('.ep').forEach(x => x.classList.remove('on')); ep.classList.add('on'); src(ep.dataset.u); return; }

  if (e.target.closest('#pfSwitch')) { switchLine(); return; }

  if (e.target.closest('#pclose') || e.target === $('#pmask')) { closePlayer(); return; }

  if (e.target.closest('#clr')) { $('#q').value = ''; $('#clr').hidden = true; S.kw = ''; load(true); return; }

  if (e.target.closest('#menuBtn')) {
    $('#cats').classList.toggle('open');
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#pmask').hidden) closePlayer();
});
document.addEventListener('keyup', e => {
  const c = e.target.closest?.('.card');
  if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(c.dataset.id); }
});

let timer;
$('#q').addEventListener('input', e => {
  $('#clr').hidden = !e.target.value;
  clearTimeout(timer);
  timer = setTimeout(() => { S.kw = e.target.value.trim(); S.cat = ''; renderCats(); load(true); }, 430);
});
$('#searchForm').addEventListener('submit', e => e.preventDefault());

/* ── 18+ gate ───────────────────────── */
(function gate() {
  const ok = (() => { try { return localStorage.getItem('nocturne-age') === '18'; } catch (_) { return true; } })();
  const box = $('#gate');
  if (ok) { box.hidden = true; return; }
  box.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#gateIn').addEventListener('click', () => {
    try { localStorage.setItem('nocturne-age', '18'); } catch (_) {}
    box.hidden = true;
    document.body.style.overflow = '';
  });
})();

/* ── boot ───────────────────────────── */
if (!$('#gate')?.hidden) {
  // keep the first paint cheap while the gate is up
  $('#app').innerHTML = skeleton();
} else {
  $('#app').innerHTML = skeleton();
}
loadCats();
load(true);
