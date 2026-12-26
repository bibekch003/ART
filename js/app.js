/* ART Studio — app: state, UI, persistence and the image API call. */
(function () {
  'use strict';

  var ART = window.ART;
  var KEY = 'art-studio-v1';

  var EXAMPLE_SCRIPT = [
    'High-budget 2D anime fight scene, fluid sakuga animation, sharp impact frames, speed lines, strictly 2D hand-drawn anime, no 3D.',
    'Rocky arena outside, broken tables and dust.',
    'Straw hat boy puts his hand on his chest, his heartbeat becomes loud drums, he laughs, hair and clothes turn white, white clouds around his neck, Gear 5 transformation.',
    'Blond ninja boy gets up, explodes in golden yellow fire aura, golden cloak, black markings, glowing yellow form.',
    'Golden boy charges forward super fast. White-haired boy coats his fist in black and red lightning, advanced conqueror haki, and punches his arm. Huge shockwave, golden boy\'s arm bursts into golden energy, then instantly regenerates with golden chakra.'
  ].join('\n');

  var state = loadState();
  var els = {};
  var saveTimer = null;
  var pageTimer = null;
  var busy = false;

  /* ------------------------------------------------------------------ *
   *  Helpers
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return prefix + '_' + Math.random().toString(36).slice(2, 9);
  }

  function toast(msg, kind) {
    var t = els.toast;
    t.textContent = msg;
    t.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 3200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied to clipboard.'); },
        function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('Copied to clipboard.'); }
    catch (e) { toast('Could not copy — select the text manually.'); }
    document.body.removeChild(ta);
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function slug(s) {
    return String(s || 'art-page').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'art-page';
  }

  /* ------------------------------------------------------------------ *
   *  State
   * ------------------------------------------------------------------ */
  function defaultState() {
    return {
      version: 1,
      projectName: 'Untitled project',
      script: '',
      styleId: 'manhwa',
      direction: '',
      autoDirection: '',
      negative: '3D render, CGI, text, watermark, extra fingers, deformed hands, blurry',
      characters: [],
      panels: [],
      settings: {
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: '',
        apiKey: '',
        remember: false
      }
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return base;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return base;
      var merged = Object.assign(base, saved);
      merged.settings = Object.assign(defaultState().settings, saved.settings || {});
      if (!Array.isArray(merged.panels)) merged.panels = [];
      if (!Array.isArray(merged.characters)) merged.characters = [];
      return merged;
    } catch (e) {
      console.warn('Could not read the saved project', e);
      return base;
    }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        var copy = JSON.parse(JSON.stringify(state));
        if (!copy.settings.remember) copy.settings.apiKey = '';
        localStorage.setItem(KEY, JSON.stringify(copy));
      } catch (e) {
        toast('Could not save — browser storage is full. Try smaller reference images.', 'bad');
      }
    }, 250);
  }

  /* ------------------------------------------------------------------ *
   *  Style grid
   * ------------------------------------------------------------------ */
  function renderStyles() {
    els.styleGrid.innerHTML = '';
    ART.STYLES.forEach(function (st) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'style-card' + (state.styleId === st.id ? ' is-active' : '');
      b.innerHTML =
        '<span class="style-swatch" style="background:' + st.accent + '"></span>' +
        '<span class="style-name">' + esc(st.name) + '</span>' +
        '<span class="style-tag">' + esc(st.tag) + '</span>' +
        '<span class="style-blurb">' + esc(st.blurb) + '</span>';
      b.addEventListener('click', function () {
        state.styleId = st.id;
        renderStyles();
        schedulePage();
        save();
      });
      els.styleGrid.appendChild(b);
    });
  }

  /* ------------------------------------------------------------------ *
   *  Characters
   * ------------------------------------------------------------------ */
  function renderCharacters() {
    els.charList.innerHTML = '';
    if (!state.characters.length) {
      els.charList.innerHTML = '<p class="empty">No characters yet — they are picked up when you break a script.</p>';
      return;
    }

    state.characters.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'char';
      row.dataset.id = c.id;
      row.innerHTML =
        '<label class="char-thumb' + (c.refImage ? ' has-img' : '') + '" title="Add a reference image">' +
          (c.refImage ? '<img src="' + c.refImage + '" alt="Reference for ' + esc(c.name) + '">' : '<span>+</span>') +
          '<input type="file" accept="image/*" hidden />' +
        '</label>' +
        '<div class="char-fields">' +
          '<input class="char-name" type="text" value="' + esc(c.name) + '" placeholder="Character name" />' +
          '<input class="char-notes" type="text" value="' + esc(c.notes || '') + '" placeholder="Look notes: hair, outfit, age" />' +
        '</div>' +
        '<button class="icon-btn char-del" type="button" title="Remove character">&times;</button>';

      row.querySelector('.char-thumb input').addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) attachRef(c, file);
      });
      row.querySelector('.char-name').addEventListener('change', function (e) {
        c.name = e.target.value.trim() || c.name;
        renderCharacters();
        renderPanels();
        save();
      });
      row.querySelector('.char-notes').addEventListener('input', function (e) {
        c.notes = e.target.value;
        renderPanels();
        save();
      });
      row.querySelector('.char-del').addEventListener('click', function () {
        state.characters = state.characters.filter(function (x) { return x.id !== c.id; });
        state.panels.forEach(function (p) { p.chars = (p.chars || []).filter(function (id) { return id !== c.id; }); });
        renderCharacters();
        renderPanels();
        save();
      });

      els.charList.appendChild(row);
    });
  }

  function readImageFile(file, maxSize) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read that file.')); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = function () { reject(new Error('That file is not an image this browser can read.')); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function attachRef(c, file) {
    readImageFile(file, 1024).then(function (dataUrl) {
      c.refImage = dataUrl;
      renderCharacters();
      renderPanels();
      save();
      toast('Reference set for ' + c.name + '.');
    }).catch(function (err) {
      toast(err.message || 'Could not read the image.', 'bad');
    });
  }

  /* ------------------------------------------------------------------ *
   *  Panels
   * ------------------------------------------------------------------ */
  function mediaHtml(p) {
    if (p.status === 'working') return '<div class="pc-status">Generating…</div>';
    if (p.status === 'error') return '<div class="pc-status bad">' + esc(p.error || 'Generation failed.') + '</div>';
    if (p.image) return '<img class="pc-img" src="' + p.image + '" alt="Panel art">';
    return '';
  }

  function panelCard(p, i) {
    var card = document.createElement('article');
    card.className = 'panel-card' + (p.status === 'working' ? ' is-working' : '');
    card.dataset.id = p.id;

    var prompt = ART.buildPrompt(p, state);

    var chips = state.characters.map(function (c) {
      var on = (p.chars || []).indexOf(c.id) !== -1;
      return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-char="' + c.id + '">' + esc(c.name) + '</button>';
    }).join('');

    card.innerHTML =
      '<div class="pc-head">' +
        '<span class="pc-no">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<div class="pc-actions">' +
          '<button type="button" class="btn small primary" data-act="gen">' + (p.image ? 'Regenerate' : 'Generate') + '</button>' +
          '<button type="button" class="btn small ghost" data-act="copy">Copy prompt</button>' +
          '<button type="button" class="btn small ghost" data-act="del" title="Remove panel">&times;</button>' +
        '</div>' +
      '</div>' +
      '<textarea class="panel-text" rows="3" spellcheck="false">' + esc(p.text) + '</textarea>' +
      (state.characters.length ? '<div class="chips">' + chips + '</div>' : '') +
      '<details class="prompt-box"><summary>Prompt</summary><pre class="prompt-text">' + esc(prompt) + '</pre></details>' +
      '<div class="pc-media">' + mediaHtml(p) + '</div>';

    return card;
  }

  function renderPanels() {
    els.panelList.innerHTML = '';
    els.panelCount.textContent = state.panels.length ? '(' + state.panels.length + ')' : '';
    if (!state.panels.length) {
      els.panelList.innerHTML = '<p class="empty">No panels yet. Paste a script on the left and press “Break into panels”.</p>';
      return;
    }
    state.panels.forEach(function (p, i) { els.panelList.appendChild(panelCard(p, i)); });
  }

  function panelById(id) {
    return state.panels.filter(function (x) { return x.id === id; })[0] || null;
  }

  function refreshPanelPrompt(card, p) {
    var pre = card.querySelector('.prompt-text');
    if (pre) pre.textContent = ART.buildPrompt(p, state);
  }

  /* ------------------------------------------------------------------ *
   *  Script -> panels
   * ------------------------------------------------------------------ */
  function breakScript() {
    var text = els.script.value;
    if (!text.trim()) { toast('Paste a script first.'); return; }

    if (state.panels.some(function (p) { return p.image; })) {
      if (!window.confirm('Re-breaking replaces the current panels and their generated art. Continue?')) return;
    }

    var parsed = ART.parseScript(text);
    state.script = text;

    if (parsed.direction) {
      if (!state.direction.trim() || state.direction === state.autoDirection) {
        state.direction = parsed.direction;
        state.autoDirection = parsed.direction;
        els.direction.value = parsed.direction;
      }
    }

    ART.detectCharacters(text).forEach(function (d) {
      var exists = state.characters.some(function (c) { return c.name.toLowerCase() === d.name.toLowerCase(); });
      if (!exists) state.characters.push({ id: uid('c'), name: d.name, notes: '', refImage: null });
    });

    state.panels = parsed.panels.map(function (pt) {
      return {
        id: uid('p'),
        text: pt.text,
        dialogue: pt.dialogue,
        chars: [],
        image: null,
        status: 'idle',
        error: null
      };
    });

    state.panels.forEach(function (p) { p.chars = ART.matchCharacters(p.text, state.characters); });

    renderCharacters();
    renderPanels();
    schedulePage();
    save();
    toast('Broke the script into ' + state.panels.length + ' panels.');
  }

  /* ------------------------------------------------------------------ *
   *  Image API (Gemini-compatible generateContent)
   * ------------------------------------------------------------------ */
  function mimeOf(dataUrl) {
    var m = /^data:([^;]+);/.exec(dataUrl);
    return m ? m[1] : 'image/jpeg';
  }

  function apiUrl(path) {
    return state.settings.baseUrl.replace(/\/+$/, '') + path;
  }

  async function generatePanel(p) {
    var s = state.settings;
    if (!s.apiKey) { toast('Add your API key in step 5 first.', 'bad'); return; }
    if (!s.model) { toast('Add a model name in step 5 — press “Load models” to list them.', 'bad'); return; }

    p.status = 'working';
    p.error = null;
    renderPanels();

    try {
      var parts = [{ text: ART.buildPrompt(p, state) }];
      (p.chars || []).forEach(function (cid) {
        var c = state.characters.filter(function (x) { return x.id === cid; })[0];
        if (c && c.refImage) {
          parts.push({ inline_data: { mime_type: mimeOf(c.refImage), data: c.refImage.split(',')[1] } });
        }
      });

      var res = await fetch(apiUrl('/models/' + encodeURIComponent(s.model) + ':generateContent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: parts }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        })
      });

      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }

      if (!res.ok) {
        var msg = (data && data.error && data.error.message) || ('Request failed with HTTP ' + res.status);
        throw new Error(msg);
      }

      var cand = data && data.candidates && data.candidates[0];
      var outParts = (cand && cand.content && cand.content.parts) || [];
      var inline = null;
      var textOut = '';
      outParts.forEach(function (part) {
        var ip = part.inlineData || part.inline_data;
        if (ip && ip.data) inline = ip;
        if (part.text) textOut += part.text + ' ';
      });

      if (!inline) {
        throw new Error(textOut.trim() || 'The model returned no image.');
      }

      p.image = 'data:' + (inline.mimeType || inline.mime_type || 'image/png') + ';base64,' + inline.data;
      p.status = 'done';
    } catch (err) {
      p.status = 'error';
      p.error = (err && err.message) ? err.message : String(err);
    }

    renderPanels();
    schedulePage();
    save();
  }

  async function generateAll() {
    if (busy) return;
    var queue = state.panels.slice();
    if (!queue.length) { toast('Break a script into panels first.'); return; }
    if (!state.settings.apiKey || !state.settings.model) {
      toast('Add your API key and model in step 5 first.', 'bad');
      return;
    }
    busy = true;
    els.btnGenerateAll.disabled = true;
    try {
      for (var i = 0; i < queue.length; i++) {
        toast('Generating panel ' + (i + 1) + ' of ' + queue.length + '…');
        await generatePanel(queue[i]);
      }
    } finally {
      busy = false;
      els.btnGenerateAll.disabled = false;
    }
  }

  async function loadModels() {
    var s = state.settings;
    if (!s.apiKey) { toast('Add your API key first.', 'bad'); return; }
    els.btnLoadModels.disabled = true;
    try {
      var res = await fetch(apiUrl('/models?pageSize=100'), { headers: { 'x-goog-api-key': s.apiKey } });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) {
        throw new Error((data && data.error && data.error.message) || ('HTTP ' + res.status));
      }
      var names = (data.models || []).map(function (m) { return String(m.name || '').replace(/^models\//, ''); }).filter(Boolean);
      if (!names.length) { toast('The API returned no models for this key.', 'bad'); return; }

      var imagey = names.filter(function (n) { return /image/i.test(n); });
      var ordered = imagey.concat(names.filter(function (n) { return imagey.indexOf(n) === -1; }));

      els.modelList.innerHTML = ordered.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('');

      if (!s.model && ordered.length) {
        els.model.value = ordered[0];
        s.model = ordered[0];
        save();
      }
      toast(ordered.length + ' models loaded — pick one from the list.');
    } catch (err) {
      toast((err && err.message) || 'Could not load models.', 'bad');
    } finally {
      els.btnLoadModels.disabled = false;
    }
  }

  /* ------------------------------------------------------------------ *
   *  Page + exports
   * ------------------------------------------------------------------ */
  function schedulePage() {
    clearTimeout(pageTimer);
    pageTimer = setTimeout(function () {
      ART.renderPage(els.canvas, state).catch(function (err) {
        console.warn('Page render failed', err);
      });
    }, 120);
  }

  function downloadPage() {
    ART.renderPage(els.canvas, state).then(function () {
      els.canvas.toBlob(function (blob) {
        if (!blob) { toast('Nothing to export yet.', 'bad'); return; }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = slug(state.projectName) + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      }, 'image/png');
    });
  }

  function promptPackText() {
    var out = [];
    out.push('# ART Studio — prompt pack');
    out.push('Project: ' + (state.projectName || 'Untitled'));
    out.push('Style: ' + ART.getStyle(state.styleId).name);
    if (state.direction.trim()) out.push('Direction: ' + state.direction.trim());
    out.push('');
    state.panels.forEach(function (p, i) {
      out.push('--- Panel ' + (i + 1) + ' ---');
      out.push(ART.buildPrompt(p, state));
      out.push('');
    });
    return out.join('\n');
  }

  /* ------------------------------------------------------------------ *
   *  Events
   * ------------------------------------------------------------------ */
  function bind() {
    els.script.addEventListener('input', function () { state.script = els.script.value; save(); });
    els.direction.addEventListener('input', function () {
      state.direction = els.direction.value;
      state.autoDirection = '';
      renderPanels();
      save();
    });
    els.negative.addEventListener('input', function () {
      state.negative = els.negative.value;
      renderPanels();
      save();
    });
    els.projectName.addEventListener('input', function () { state.projectName = els.projectName.value; save(); });

    els.btnBreak.addEventListener('click', breakScript);
    els.btnExample.addEventListener('click', function () {
      els.script.value = EXAMPLE_SCRIPT;
      state.script = EXAMPLE_SCRIPT;
      state.styleId = 'anime';
      renderStyles();
      breakScript();
    });

    els.btnAddChar.addEventListener('click', function () {
      state.characters.push({ id: uid('c'), name: 'New character', notes: '', refImage: null });
      renderCharacters();
      renderPanels();
      save();
    });

    els.btnGenerateAll.addEventListener('click', generateAll);
    els.btnCopyAll.addEventListener('click', function () {
      if (!state.panels.length) { toast('No panels to copy yet.'); return; }
      copyText(promptPackText());
    });
    els.btnPromptPack.addEventListener('click', function () {
      if (!state.panels.length) { toast('No panels to export yet.'); return; }
      download(slug(state.projectName) + '-prompts.txt', promptPackText());
    });

    els.btnRenderPage.addEventListener('click', function () { ART.renderPage(els.canvas, state); });
    els.btnDownloadPage.addEventListener('click', downloadPage);

    els.btnReset.addEventListener('click', function () {
      if (!window.confirm('Clear this project from the browser? This cannot be undone.')) return;
      state = defaultState();
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      syncInputs();
      renderStyles();
      renderCharacters();
      renderPanels();
      schedulePage();
    });

    els.btnLoadModels.addEventListener('click', loadModels);

    els.apiKey.addEventListener('input', function () {
      state.settings.apiKey = els.apiKey.value.trim();
      save();
    });
    els.rememberKey.addEventListener('change', function () {
      state.settings.remember = els.rememberKey.checked;
      save();
    });
    els.baseUrl.addEventListener('change', function () {
      state.settings.baseUrl = els.baseUrl.value.trim() || 'https://generativelanguage.googleapis.com/v1beta';
      els.baseUrl.value = state.settings.baseUrl;
      save();
    });
    els.model.addEventListener('change', function () {
      state.settings.model = els.model.value.trim();
      save();
    });

    els.panelList.addEventListener('click', function (e) {
      var card = e.target.closest('.panel-card');
      if (!card) return;
      var p = panelById(card.dataset.id);
      if (!p) return;

      var actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        var act = actBtn.dataset.act;
        if (act === 'gen') generatePanel(p);
        else if (act === 'copy') copyText(ART.buildPrompt(p, state));
        else if (act === 'del') {
          state.panels = state.panels.filter(function (x) { return x.id !== p.id; });
          renderPanels();
          schedulePage();
          save();
        }
        return;
      }

      var chip = e.target.closest('.chip');
      if (chip) {
        var cid = chip.dataset.char;
        p.chars = p.chars || [];
        var at = p.chars.indexOf(cid);
        if (at === -1) p.chars.push(cid); else p.chars.splice(at, 1);
        renderPanels();
        schedulePage();
        save();
      }
    });

    els.panelList.addEventListener('input', function (e) {
      if (!e.target.classList.contains('panel-text')) return;
      var card = e.target.closest('.panel-card');
      var p = panelById(card.dataset.id);
      if (!p) return;
      p.text = e.target.value;
      refreshPanelPrompt(card, p);
      schedulePage();
      save();
    });
  }

  function syncInputs() {
    els.script.value = state.script || '';
    els.direction.value = state.direction || '';
    els.negative.value = state.negative || '';
    els.projectName.value = state.projectName || 'Untitled project';
    els.baseUrl.value = state.settings.baseUrl;
    els.model.value = state.settings.model;
    els.apiKey.value = state.settings.apiKey;
    els.rememberKey.checked = !!state.settings.remember;
  }

  function init() {
    ['script', 'direction', 'negative', 'projectName', 'styleGrid', 'charList', 'panelList', 'panelCount',
     'pageCanvas', 'toast', 'btnBreak', 'btnExample', 'btnAddChar', 'btnGenerateAll', 'btnCopyAll',
     'btnPromptPack', 'btnReset', 'btnRenderPage', 'btnDownloadPage', 'btnLoadModels',
     'apiKey', 'rememberKey', 'baseUrl', 'model', 'modelList'
    ].forEach(function (id) { els[id] = $(id); });
    els.canvas = els.pageCanvas;

    syncInputs();
    bind();
    renderStyles();
    renderCharacters();
    renderPanels();
    schedulePage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
