/* ART Studio — engine: style presets, script parsing, character detection,
   prompt building and the comic page renderer. No dependencies. */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Style presets
   * ------------------------------------------------------------------ */
  var STYLES = [
    {
      id: 'manhwa',
      name: 'Korean Manhwa',
      tag: 'Webtoon · full colour',
      blurb: 'Glossy lineart, soft gradients, luminous eyes.',
      layout: 'webtoon',
      ratio: 0.82,
      accent: '#ff3d81',
      prompt: 'Korean manhwa / webtoon art style: clean digital lineart with varied line weight, glossy soft-gradient shading, luminous detailed eyes, sharp jawlines and stylish hair, saturated cinematic colour, subtle rim lighting, polished digital painting finish.',
      composition: 'vertical webtoon panel, one clear focal subject, strong depth of field, clean background, no text, no speech bubbles, no watermark, aspect ratio 2:3 portrait'
    },
    {
      id: 'manga',
      name: 'Japanese Manga',
      tag: 'Shonen · black & white',
      blurb: 'Bold ink, screentones, speed lines.',
      layout: 'grid',
      ratio: 1.32,
      accent: '#9a9a9a',
      prompt: 'Japanese manga panel art, black and white ink: bold confident lineart, screentone shading, hatching and cross-hatching, dramatic speed lines and impact bursts, high contrast black fills, detailed expressive faces, authentic shonen manga finish.',
      composition: 'dynamic manga panel composition, strong diagonal action lines, high contrast, no text, no speech bubbles, no lettering, aspect ratio 2:3 portrait'
    },
    {
      id: 'comic',
      name: 'American Comic',
      tag: 'Superhero · inked colour',
      blurb: 'Heavy ink, halftone dots, flat colour.',
      layout: 'grid',
      ratio: 1.28,
      accent: '#2f6bff',
      prompt: 'American superhero comic book art: heavy black ink outlines, bold cross-hatching, saturated flat colours with cel-shaded highlights, halftone dot shading, exaggerated heroic anatomy, dramatic low-angle composition, vintage print texture.',
      composition: 'dramatic comic panel, low angle, strong silhouette, bold inking, no text, no speech bubbles, no logos, aspect ratio 2:3 portrait'
    },
    {
      id: 'anime',
      name: '2D Anime',
      tag: 'Sakuga · cinematic',
      blurb: 'Hand-drawn anime, impact frames, speed lines.',
      layout: 'wide',
      ratio: 0.56,
      accent: '#ffb020',
      prompt: 'High-budget 2D anime key animation, fluid sakuga, sharp impact frames, speed lines, strictly 2D hand-drawn animation, cel shaded characters with clean lineart, painted background, cinematic lighting, no 3D, no CGI.',
      composition: 'wide cinematic anime shot, strong perspective, motion blur streaks, dramatic framing, no text, no subtitles, no watermark, aspect ratio 16:9'
    },
    {
      id: 'noir',
      name: 'Ink Noir',
      tag: 'Manhwa · dark',
      blurb: 'Heavy shadows, muted colour, moody.',
      layout: 'webtoon',
      ratio: 0.78,
      accent: '#6b5bff',
      prompt: 'Dark noir manhwa art style: heavy shadows, deep blacks, muted desaturated colour with one accent hue, gritty textured inking, moody cinematic lighting, rain and smoke atmosphere, sharp angular faces.',
      composition: 'vertical noir panel, high contrast chiaroscuro lighting, moody atmosphere, no text, no speech bubbles, no watermark, aspect ratio 2:3 portrait'
    }
  ];

  function getStyle(id) {
    for (var i = 0; i < STYLES.length; i++) if (STYLES[i].id === id) return STYLES[i];
    return STYLES[0];
  }

  /* ------------------------------------------------------------------ *
   *  Script parsing
   * ------------------------------------------------------------------ */
  var STYLE_LINE_RE = /\b(anime|manhwa|webtoon|manga|comic|sakuga|2d|3d|cgi|art style|animation|cel[- ]?shad|lineart|storyboard|panel layout|style|shot on|cinematic)\b/i;

  function splitSentences(line) {
    var parts = line.split(/(?<=[.!?\u2026])\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
    return parts.length ? parts : [line.trim()];
  }

  function extractDialogue(text) {
    var out = [];
    var re = /["\u201c]([^"\u201d]{1,200})["\u201d]/g;
    var m;
    while ((m = re.exec(text))) {
      var d = m[1].trim();
      if (d) out.push(d);
    }
    return out;
  }

  function stripDialogue(text) {
    return text.replace(/\s*["\u201c][^"\u201d]{1,200}["\u201d]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /**
   * Turn a raw script into { direction, panels:[{text, dialogue}] }.
   * A first line that reads like art direction is lifted out; every other
   * line is split into sentences and each sentence becomes one panel.
   */
  function parseScript(raw) {
    var lines = String(raw || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var direction = '';
    var body = lines;

    if (lines.length > 1 && lines[0].length <= 240 && STYLE_LINE_RE.test(lines[0])) {
      direction = lines[0];
      body = lines.slice(1);
    }

    var panels = [];
    body.forEach(function (line, lineIndex) {
      splitSentences(line).forEach(function (sentence) {
        var dialogue = extractDialogue(sentence);
        var desc = stripDialogue(sentence);
        if (!desc) desc = 'close-up on the speaker, speaking';
        panels.push({ text: desc, raw: sentence, dialogue: dialogue, scene: lineIndex });
      });
    });

    return { direction: direction, panels: panels };
  }

  /* ------------------------------------------------------------------ *
   *  Character detection
   * ------------------------------------------------------------------ */
  var ROLE_WORDS = {};
  ('boy girl man woman kid child guy hero heroine villain warrior ninja pirate samurai fighter ' +
   'king queen prince princess master lord lady champion soldier wizard witch monk assassin ' +
   'hunter knight student teacher boss leader brother sister father mother son daughter elder ' +
   'guard thief rogue mage archer demon spirit god giant robot pilot captain doctor detective ' +
   'mercenary swordsman swordswoman boxer wrestler runner soldier fighter girl').split(' ')
    .forEach(function (w) { ROLE_WORDS[w] = true; });

  var STOP = {};
  ('the a an his her its their our my your and then with in on at to of for but so as from that ' +
   'this these those he she they it you i we was is are were had has have not no all both each ' +
   'every some one two three into onto over under after before while when where who which what ' +
   'how why there here up down out off again just now still even only also very too much many ' +
   'more most other another such own same than because if or nor yet by about against between ' +
   'through during without within upon along across behind beyond near around inside outside ' +
   'above below beside toward towards until since though although unless whether either neither ' +
   'few several enough quite rather almost already always never often sometimes soon later early ' +
   'late first second third next last then there then').split(' ')
    .forEach(function (w) { STOP[w] = true; });

  function isCap(w) { return /^[A-Z]/.test(w); }

  function tokenize(sentence) {
    var out = [];
    var re = /[A-Za-z][A-Za-z'\u2019-]*/g;
    var m;
    while ((m = re.exec(sentence))) out.push({ w: m[0], i: m.index });
    return out;
  }

  /** Find character-looking phrases ("Straw hat boy", "Rohan", "Golden Knight"). */
  function detectCharacters(text) {
    var src = String(text || '');
    var sentences = src.split(/(?<=[.!?\u2026])\s+|\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var found = {};
    var order = [];

    function bump(name) {
      var key = name.toLowerCase();
      if (!found[key]) { found[key] = { name: name, count: 0 }; order.push(key); }
      found[key].count++;
    }

    sentences.forEach(function (s) {
      var toks = tokenize(s);
      for (var i = 0; i < toks.length; i++) {
        var w = toks[i].w;
        if (!ROLE_WORDS[w.toLowerCase()]) continue;

        var phrase = [w];
        var start = i;
        var j = i - 1;
        var steps = 0;

        while (j >= 0 && steps < 3) {
          var prev = toks[j].w;
          var gap = s.slice(toks[j].i + prev.length, toks[start].i);
          if (!/^\s*$/.test(gap)) break;              // punctuation between words -> stop
          if (STOP[prev.toLowerCase()]) break;

          if (isCap(prev)) {
            phrase.unshift(prev); start = j; j--; steps++;
            continue;
          }
          // lowercase word is only part of the name if a capital sits right before it
          var before = j - 1 >= 0 ? toks[j - 1].w : '';
          var gap2 = j - 1 >= 0 ? s.slice(toks[j - 1].i + before.length, toks[j].i) : '';
          if (before && isCap(before) && /^\s*$/.test(gap2)) {
            phrase.unshift(prev); start = j; j--; steps++;
            continue;
          }
          break;
        }

        if (!isCap(phrase[0])) continue;              // a bare lowercase "boy" is not a name
        bump(phrase.join(' '));
      }
    });

    // repeated proper nouns that are not role phrases ("Rohan runs... Rohan jumps")
    var nameCounts = {};
    sentences.forEach(function (s) {
      var toks = tokenize(s);
      toks.forEach(function (t) {
        if (!isCap(t.w) || t.w.length < 3) return;
        if (STOP[t.w.toLowerCase()]) return;
        nameCounts[t.w] = (nameCounts[t.w] || 0) + 1;
      });
    });
    Object.keys(nameCounts).forEach(function (n) {
      if (nameCounts[n] < 2) return;
      var key = n.toLowerCase();
      if (found[key]) return;
      if (Object.keys(found).some(function (k) { return k.indexOf(key) !== -1; })) return;
      bump(n);
    });

    var list = order.map(function (k) { return found[k]; });
    // drop a phrase that is contained in a longer detected phrase ("Blond ninja" vs "Blond ninja boy")
    list = list.filter(function (a) {
      return !list.some(function (b) {
        return b !== a && b.name.length > a.name.length &&
          b.name.toLowerCase().indexOf(a.name.toLowerCase()) !== -1;
      });
    });
    list.sort(function (a, b) { return b.count - a.count; });
    return list.slice(0, 14);
  }

  /** Ids of the characters named in a panel's text. */
  function matchCharacters(text, characters) {
    var hay = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9'\u2019-]+/g, ' ') + ' ';
    var out = [];
    (characters || []).forEach(function (c) {
      var names = [c.name].concat(c.aliases || []);
      for (var i = 0; i < names.length; i++) {
        var n = String(names[i] || '').toLowerCase().trim();
        if (n && hay.indexOf(' ' + n + ' ') !== -1) { out.push(c.id); return; }
      }
    });
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  Prompt building
   * ------------------------------------------------------------------ */
  function buildPrompt(panel, state) {
    var style = getStyle(state.styleId);
    var chars = (panel.chars || []).map(function (id) {
      return (state.characters || []).filter(function (c) { return c.id === id; })[0];
    }).filter(Boolean);

    var lines = [];
    lines.push(style.prompt);

    if (state.direction && state.direction.trim()) {
      lines.push('Scene direction: ' + state.direction.trim());
    }

    var desc = (panel.text || '').trim();
    if (desc) lines.push('Action: ' + desc);

    if (chars.length) {
      lines.push('Characters: ' + chars.map(function (c) {
        var bits = [c.name];
        if (c.notes && c.notes.trim()) bits.push(c.notes.trim());
        if (c.refImage) bits.push('match the attached reference image for face, hair and outfit');
        return bits.join(' — ');
      }).join(' | '));
    }

    if (panel.dialogue && panel.dialogue.length) {
      lines.push('Mood of the line (do NOT draw the words): "' + panel.dialogue.join('" / "') + '"');
    }

    lines.push('Composition: ' + style.composition);
    if (state.negative && state.negative.trim()) lines.push('Avoid: ' + state.negative.trim());

    return lines.join('\n');
  }

  /* ------------------------------------------------------------------ *
   *  Comic page renderer (canvas)
   * ------------------------------------------------------------------ */
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('image could not be loaded')); };
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [];
    var cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawDialogue(ctx, panel, x, y, w, h) {
    var lines = panel.dialogue || [];
    if (!lines.length) return;
    var bx = x + 16;
    var by = y + 16;

    for (var i = 0; i < lines.length; i++) {
      var fs = Math.max(15, Math.round(w * 0.032));
      ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
      var wrapped = wrapText(ctx, lines[i], w - 70);
      var lh = fs * 1.32;
      var bw = 0;
      for (var k = 0; k < wrapped.length; k++) bw = Math.max(bw, ctx.measureText(wrapped[k]).width);
      bw = Math.min(bw + 28, w - 32);
      var bh = wrapped.length * lh + 22;

      if (by + bh + 22 > y + h) break;

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 3;
      roundRect(ctx, bx, by, bw, bh, 16);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx + 26, by + bh - 2);
      ctx.lineTo(bx + 14, by + bh + 18);
      ctx.lineTo(bx + 54, by + bh - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // hide the seam where the tail meets the bubble
      ctx.beginPath();
      ctx.moveTo(bx + 28, by + bh - 3);
      ctx.lineTo(bx + 52, by + bh - 3);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#111111';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      for (var j = 0; j < wrapped.length; j++) {
        ctx.fillText(wrapped[j], bx + 14, by + 12 + j * lh);
      }
      ctx.restore();

      by += bh + 26;
    }
  }

  function drawPlaceholder(ctx, x, y, w, h, panel, style, index) {
    var hue = (index * 47 + 205) % 360;
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'hsl(' + hue + ', 32%, 19%)');
    g.addColorStop(1, 'hsl(' + ((hue + 45) % 360) + ', 48%, 9%)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // soft vignette band
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w * 0.82, y + h * 0.22, w * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // big ghost number
    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = '800 ' + Math.round(w * 0.46) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(String(index + 1), x + w - 16, y + h - 12);
    ctx.restore();

    // description
    ctx.fillStyle = 'rgba(255,255,255,.94)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '600 ' + Math.max(15, Math.round(w * 0.024)) + 'px Inter, system-ui, sans-serif';
    var lines = wrapText(ctx, panel.text || '', w - 52);
    var lh = Math.max(20, Math.round(w * 0.032));
    var ly = y + 22;
    var maxLines = Math.max(2, Math.floor((h - 70) / lh));
    for (var i = 0; i < Math.min(lines.length, maxLines); i++) {
      ctx.fillText(lines[i], x + 24, ly);
      ly += lh;
    }

    // footer
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText('Panel ' + (index + 1) + ' — no art yet', x + 24, y + h - 30);
  }

  async function renderPage(canvas, state) {
    var style = getStyle(state.styleId);
    var panels = state.panels || [];
    var W = 900;
    var PAD = 18;
    var GAP = 14;
    var cols = style.layout === 'grid' ? 2 : 1;
    var cellW = cols === 1 ? (W - PAD * 2) : (W - PAD * 2 - GAP) / 2;
    var cellH = Math.round(cellW * style.ratio);
    var rows = Math.max(1, Math.ceil(panels.length / cols));
    var H = Math.min(PAD * 2 + rows * cellH + (rows - 1) * GAP, 16000);

    canvas.width = W;
    canvas.height = H;

    var ctx = canvas.getContext('2d');
    ctx.fillStyle = style.layout === 'grid' ? '#ffffff' : '#0a0a0d';
    ctx.fillRect(0, 0, W, H);

    if (!panels.length) {
      ctx.fillStyle = style.layout === 'grid' ? '#999999' : '#6f6a80';
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Break a script into panels to build the page.', W / 2, H / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      return;
    }

    var imgs = [];
    for (var i = 0; i < panels.length; i++) {
      var src = panels[i].image;
      imgs.push(src ? await loadImage(src).catch(function () { return null; }) : null);
    }

    for (var p = 0; p < panels.length; p++) {
      var col = p % cols;
      var row = Math.floor(p / cols);
      var x = PAD + col * (cellW + GAP);
      var y = PAD + row * (cellH + GAP);
      var radius = style.layout === 'grid' ? 0 : 8;

      ctx.save();
      roundRect(ctx, x, y, cellW, cellH, radius);
      ctx.clip();

      var img = imgs[p];
      if (img) {
        var ir = img.width / img.height;
        var r = cellW / cellH;
        var sw, sh, sx, sy;
        if (ir > r) { sh = img.height; sw = sh * r; sx = (img.width - sw) / 2; sy = 0; }
        else { sw = img.width; sh = sw / r; sx = 0; sy = (img.height - sh) / 2; }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
      } else {
        drawPlaceholder(ctx, x, y, cellW, cellH, panels[p], style, p);
      }
      ctx.restore();

      ctx.save();
      ctx.lineWidth = style.layout === 'grid' ? 4 : 2;
      ctx.strokeStyle = style.layout === 'grid' ? '#111111' : 'rgba(255,255,255,.16)';
      roundRect(ctx, x, y, cellW, cellH, radius);
      ctx.stroke();
      ctx.restore();

      drawDialogue(ctx, panels[p], x, y, cellW, cellH);
    }
  }

  global.ART = {
    STYLES: STYLES,
    getStyle: getStyle,
    parseScript: parseScript,
    detectCharacters: detectCharacters,
    matchCharacters: matchCharacters,
    buildPrompt: buildPrompt,
    renderPage: renderPage
  };
})(window);
