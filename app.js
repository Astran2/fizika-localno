/* ФизЛокал — интерфейс и логика приложения */
(function () {
  'use strict';

  var HISTORY_KEY = 'fizlokal_history_v1';
  var SETTINGS_KEY = 'fizlokal_settings_v1';
  var DEFAULT_SETTINGS = { showProblemText: false, explanations: false, autoSolve: false };
  var MAX_HISTORY = 25;
  var EXAMPLES = [
    'Автомобиль трогается с места и движется равноускоренно с ускорением 2 м/с². Какой путь он пройдёт за 5 с?',
    'Какое количество теплоты потребуется, чтобы нагреть 2 кг воды от 20 °C до 100 °C? Удельная теплоёмкость воды 4200 Дж/(кг·°C).',
    'В цепи последовательно соединены резисторы 6 Ом и 4 Ом. Напряжение источника 20 В. Найдите силу тока в цепи.'
  ];

  var EMPTY_RESULT_HTML = [
    '<div class="result-empty">',
    '  <svg class="empty-graph" viewBox="0 0 320 170" fill="none" role="img" aria-label="Схема: траектория движения тела">',
    '    <rect x="14" y="10" width="292" height="148" rx="14" fill="#fffdf8" stroke="#cdc3b0"/>',
    '    <path d="M38 128H286M38 128V28" stroke="#101b2d" stroke-width="2" stroke-linecap="round"/>',
    '    <path d="M38 128C96 128 130 42 270 38" stroke="#1b8f9b" stroke-width="2.5" stroke-dasharray="6 6" stroke-linecap="round"/>',
    '    <path d="M38 128C94 128 128 124 158 110" stroke="#ff6b35" stroke-width="3" stroke-linecap="round"/>',
    '    <circle cx="158" cy="110" r="6" fill="#ff6b35" stroke="#101b2d" stroke-width="2"/>',
    '    <path d="M38 98h34M38 68h18" stroke="#b9af9c" stroke-width="1" stroke-dasharray="2 4"/>',
    '    <circle cx="216" cy="66" r="4.5" fill="#1b8f9b"/>',
    '    <text x="52" y="146" font-family="Georgia,serif" font-size="12" fill="#4f5c70">s = v₀t + at²/2</text>',
    '    <text x="226" y="32" font-family="Consolas,monospace" font-size="10" fill="#59677d">путь тела</text>',
    '  </svg>',
    '  <h2>Ответ появится здесь</h2>',
    '  <p>Сфотографируйте условие или введите его текстом.</p>',
    '</div>'
  ].join('\n');

  var state = {
    view: 'solve',
    mode: 'auto',
    photo: null,
    ocrBusy: false,
    busy: false,
    canStop: false,
    busyLabel: '',
    ai: null,
    history: [],
    currentResult: null,
    exampleIndex: 0,
    confirmClear: false,
    solveSeq: 0,
    timerId: null,
    lastActionsKey: '',
    lastOptionsKey: '',
    settings: Object.assign({}, DEFAULT_SETTINGS),
    textFieldManualOpen: false
  };

  var els = {};
  var formatter = null;

  function $(id) { return document.getElementById(id); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function genId() { return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n >= 1073741824) return (n / 1073741824).toFixed(2).replace('.', ',') + ' ГБ';
    if (n >= 1048576) return Math.round(n / 1048576) + ' МБ';
    if (n >= 1024) return Math.round(n / 1024) + ' КБ';
    return n + ' Б';
  }
  function formatDuration(ms) {
    var s = Math.max(0, ms) / 1000;
    if (s < 0.1) return 'меньше 0,1 с';
    if (s < 60) return s.toFixed(1).replace('.', ',') + ' с';
    var m = Math.floor(s / 60);
    return m + ' мин ' + Math.round(s % 60) + ' с';
  }
  function formatDate(ts) {
    try {
      if (!formatter) formatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return formatter.format(new Date(ts));
    } catch (err) { return new Date(ts).toLocaleString('ru-RU'); }
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }
  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ── Настройки ─────────────────────────────────────────────── */
  function loadSettings() {
    var out = Object.assign({}, DEFAULT_SETTINGS);
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          out.showProblemText = !!obj.showProblemText;
          out.explanations = !!obj.explanations;
          out.autoSolve = !!obj.autoSolve;
        }
      }
    } catch (err) { /* настройки по умолчанию */ }
    return out;
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (err) { /* приватный режим */ }
  }

  function applyTextVisibility() {
    if (!els.textField) return;
    var hasPhoto = !!state.photo;
    var show = !!(state.settings.showProblemText || !hasPhoto || state.textFieldManualOpen);
    els.textField.hidden = !show;
    if (els.toggleTextBtn) {
      var canToggle = hasPhoto && !state.settings.showProblemText;
      els.toggleTextBtn.hidden = !canToggle;
      els.toggleTextBtn.textContent = show ? 'Скрыть текст' : 'Показать текст';
    }
  }

  function toggleTextField() {
    if (!state.photo || state.settings.showProblemText) return;
    state.textFieldManualOpen = !state.textFieldManualOpen;
    applyTextVisibility();
    if (state.textFieldManualOpen) {
      try { els.problemText.focus(); } catch (err) { /* необязательно */ }
    }
  }

  function syncSettingsUI() {
    if (els.explanationsToggle) els.explanationsToggle.checked = !!state.settings.explanations;
    if (els.setShowText) els.setShowText.checked = !!state.settings.showProblemText;
    if (els.setExplanations) els.setExplanations.checked = !!state.settings.explanations;
    if (els.setAutoSolve) els.setAutoSolve.checked = !!state.settings.autoSolve;
    applyTextVisibility();
    updateModeHint();
  }

  function updateSetting(key, value) {
    if (!(key in DEFAULT_SETTINGS)) return;
    state.settings[key] = !!value;
    if (key === 'showProblemText') state.textFieldManualOpen = false;
    saveSettings();
    syncSettingsUI();
    if (key === 'explanations' && state.currentResult && state.currentResult.kind === 'engine' &&
        state.currentResult.engineResult && state.currentResult.engineResult.ok && !state.busy) {
      presentEngineResult(state.currentResult.engineResult, { problemText: state.currentResult.problemText || '', save: false });
    }
  }

  /* ── Очистка ответа модели и Markdown ─────────────────────── */
  function visibleAIResponse(raw) {
    var t = String(raw || '').replace(/\u0000/g, '');
    t = t.replace(/<think>[\s\S]*?<\/think>/gi, '');
    var closeIdx = t.lastIndexOf('</think>');
    if (closeIdx !== -1) t = t.slice(closeIdx + 8);
    var openIdx = t.search(/<think>/i);
    if (openIdx !== -1) t = t.slice(0, openIdx);
    return t.replace(/<\/?think>/gi, '');
  }

  function latexToUnicode(text) {
    var s = String(text).replace(/\u0000/g, '');
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, function (_, m) { return '\n```\n' + m.trim() + '\n```\n'; });
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, function (_, m) { return '\n```\n' + m.trim() + '\n```\n'; });
    s = s.replace(/\\\(([\s\S]*?)\\\)/g, function (_, m) { return '`' + m.trim() + '`'; });
    s = s.replace(/\$([^$\n]+?)\$/g, function (_, m) { return '`' + m.trim() + '`'; });
    var map = {
      '\\cdot': '·', '\\times': '×', '\\div': '÷', '\\pm': '±', '\\approx': '≈', '\\neq': '≠',
      '\\leq': '≤', '\\le': '≤', '\\geq': '≥', '\\ge': '≥', '\\Delta': 'Δ', '\\delta': 'δ',
      '\\rho': 'ρ', '\\eta': 'η', '\\pi': 'π', '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ',
      '\\lambda': 'λ', '\\mu': 'μ', '\\nu': 'ν', '\\omega': 'ω', '\\Omega': 'Ω', '\\varphi': 'φ',
      '\\phi': 'φ', '\\theta': 'θ', '\\tau': 'τ', '\\sigma': 'σ', '\\varepsilon': 'ε', '\\epsilon': 'ε',
      '\\to': '→', '\\Rightarrow': '⇒', '\\circ': '°', '\\degree': '°'
    };
    Object.keys(map).forEach(function (k) { s = s.split(k).join(map[k]); });
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    s = s.replace(/\\text\{([^{}]*)\}/g, '$1').replace(/\\mathrm\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\left|\\right/g, '').replace(/\\[,;:! ]/g, ' ');
    return s;
  }

  function renderMarkdown(input) {
    var raw = latexToUnicode(visibleAIResponse(input));
    var blocks = [];
    raw = raw.replace(/```[^\n`]*\n?([\s\S]*?)```/g, function (_, code) {
      blocks.push(code.replace(/\n$/, ''));
      return '\n\n\u0001B' + (blocks.length - 1) + '\u0001\n\n';
    });
    var escaped = escapeHtml(raw);
    var lines = escaped.split('\n');

    function inline(s) {
      var codes = [];
      s = s.replace(/`([^`\n]+)`/g, function (_, c) { codes.push(c); return '\u0002' + (codes.length - 1) + '\u0002'; });
      s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
      s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      s = s.replace(/\u0002(\d+)\u0002/g, function (_, n) { return '<code class="inline-formula">' + codes[Number(n)] + '</code>'; });
      return s;
    }

    function isBlockStart(t) {
      return /^(#{1,4})\s+/.test(t) || /^(\-{3,}|\*{3,}|_{3,})$/.test(t) || /^&gt;\s?/.test(t) ||
        /^[-*•]\s+/.test(t) || /^\d+[.)]\s+/.test(t) || /^\u0001B\d+\u0001$/.test(t) || /^`[^`\n]+`$/.test(t);
    }

    var out = [];
    var i = 0;
    while (i < lines.length) {
      var trimmed = lines[i].trim();
      if (!trimmed) { i++; continue; }
      var bm = /^\u0001B(\d+)\u0001$/.exec(trimmed);
      if (bm) {
        out.push('<div class="formula-block"><code>' + escapeHtml(blocks[Number(bm[1])]) + '</code></div>');
        i++; continue;
      }
      if (/^(\-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { out.push('<hr>'); i++; continue; }
      var hm = /^(#{1,4})\s+(.+?)\s*#*$/.exec(trimmed);
      if (hm) {
        var tag = hm[1].length <= 2 ? 'h2' : 'h3';
        out.push('<' + tag + '>' + inline(hm[2]) + '</' + tag + '>');
        i++; continue;
      }
      if (/^&gt;\s?/.test(trimmed)) {
        var quote = [];
        while (i < lines.length && /^&gt;\s?/.test(lines[i].trim())) {
          quote.push(inline(lines[i].trim().replace(/^&gt;\s?/, '')));
          i++;
        }
        out.push('<blockquote>' + quote.join('<br>') + '</blockquote>');
        continue;
      }
      if (/^[-*•]\s+/.test(trimmed)) {
        var items = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push('<li>' + inline(lines[i].trim().replace(/^[-*•]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }
      if (/^\d+[.)]\s+/.test(trimmed)) {
        var oitems = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          oitems.push('<li>' + inline(lines[i].trim().replace(/^\d+[.)]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol>' + oitems.join('') + '</ol>');
        continue;
      }
      var fm = /^`([^`\n]+)`$/.exec(trimmed);
      if (fm) {
        out.push('<div class="formula-block"><code>' + fm[1] + '</code></div>');
        i++; continue;
      }
      var para = [];
      while (i < lines.length) {
        var t = lines[i].trim();
        if (!t) break;
        if (para.length > 0 && isBlockStart(t)) break;
        para.push(inline(t));
        i++;
      }
      if (para.length) out.push('<p>' + para.join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  function extractLLMAnswer(raw) {
    var clean = visibleAIResponse(raw).replace(/```([^\n]*)\n?([\s\S]*?)```/g, function (_, lang, code) {
      return '\n' + code.replace(/^[a-zA-Z]+\s*/, '') + '\n';
    });
    var m = /(?:^|\n)\s*#{1,4}\s*Ответ\s*:?\s*\n?([\s\S]*?)(?=\n\s*#{1,4}\s|$)/i.exec(clean);
    if (!m) m = /(?:^|\n)\s*\*\*Ответ\*?\*?:?\s*([\s\S]*?)(?=\n\s*#{1,4}\s|$)/i.exec(clean);
    var t = m ? m[1] : '';
    if (!t) {
      var parts = clean.split(/\n{2,}/);
      for (var j = 0; j < parts.length; j++) {
        if (parts[j].trim() && !/^\s*#{1,4}\s/.test(parts[j])) { t = parts[j]; break; }
      }
    }
    t = latexToUnicode(t).replace(/[*_`#>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length > 220) t = t.slice(0, 217).replace(/\s+\S*$/, '') + '…';
    return t;
  }

  /* ── Адаптер к детерминированному движку физики ────────────── */
  function runEngine(text) {
    try {
      if (!window.PhysicsEngine || typeof window.PhysicsEngine.solve !== 'function') {
        return { ok: false, reason: 'Модуль формул не загрузился.' };
      }
      var res = window.PhysicsEngine.solve(text);
      return res && typeof res === 'object' ? res : { ok: false, reason: 'Не удалось разобрать условие.' };
    } catch (err) {
      if (window.console) console.warn('PhysicsEngine:', err);
      return { ok: false, reason: 'Не удалось применить формулы к этому условию.' };
    }
  }

  function engineGivenValue(item) {
    if (item == null) return '';
    if (typeof item === 'string') return item;
    var val = item.value !== undefined && item.value !== null ? item.value : (item.text || '');
    if (val === '' && item.unit) val = '';
    return String(val) + (item.unit ? ' ' + item.unit : '');
  }

  function engineFindText(item) {
    if (item == null) return '';
    if (typeof item === 'string') return item;
    if (item.label && item.unit) return item.label + ' — ' + item.unit;
    return item.label || item.text || item.name || engineGivenValue(item);
  }

  function engineFormulaText(f) {
    if (f == null) return '';
    if (typeof f === 'string') return f;
    return f.formula || f.text || f.label || '';
  }

  function engineAnswerText(engine) {
    var a = engine && engine.answer;
    if (!a) return '';
    if (typeof a === 'string') return a;
    if (a.text) return String(a.text);
    var val = a.value !== undefined && a.value !== null ? String(a.value) : '';
    return (val + (a.unit ? ' ' + a.unit : '')).trim();
  }

  function engineStepFormula(step) {
    if (!step) return '';
    if (step.formula) return Array.isArray(step.formula) ? step.formula.join('; ') : String(step.formula);
    if (step.formulas) return Array.isArray(step.formulas) ? step.formulas.join('; ') : String(step.formulas);
    return '';
  }

  function plainEngineSolution(engine) {
    var lines = [];
    if (engine.title) lines.push(engine.title);
    var given = Array.isArray(engine.given) ? engine.given : [];
    if (given.length) {
      lines.push('', 'Дано:');
      given.forEach(function (g) {
        if (typeof g === 'string') lines.push('• ' + g);
        else lines.push('• ' + (g.label || '') + (g.label ? ': ' : '') + engineGivenValue(g));
      });
    }
    var find = Array.isArray(engine.find) ? engine.find : [];
    if (find.length) {
      lines.push('', 'Найти: ' + find.map(engineFindText).filter(Boolean).join(', '));
    }
    var steps = Array.isArray(engine.steps) ? engine.steps : [];
    if (steps.length) {
      lines.push('', 'Решение:');
      steps.forEach(function (s, idx) {
        lines.push((idx + 1) + '. ' + (s.title || 'Шаг'));
        if (s.text) lines.push('   ' + s.text);
        var f = engineStepFormula(s);
        if (f) lines.push('   ' + f);
      });
    }
    var answer = engineAnswerText(engine);
    if (answer) lines.push('', 'Ответ: ' + answer);
    var notes = Array.isArray(engine.notes) ? engine.notes : [];
    if (notes.length) {
      lines.push('', 'Примечания:');
      notes.forEach(function (n) { lines.push('• ' + n); });
    }
    return lines.join('\n').trim();
  }

  /* ── Интерфейс: вкладки, тосты, буфер обмена ───────────────── */
  function toast(message, duration) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { els.toast.classList.remove('is-visible'); }, duration || 3200);
  }

  async function copyText(text) {
    if (!text) { toast('Нечего копировать'); return; }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        toast('Скопировано в буфер обмена');
        return;
      }
    } catch (err) { /* пробуем запасной способ */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      toast(ok ? 'Скопировано в буфер обмена' : 'Не удалось скопировать');
    } catch (err) { toast('Не удалось скопировать'); }
  }

  function switchView(name) {
    if (['solve', 'history', 'model', 'settings'].indexOf(name) === -1) name = 'solve';
    state.view = name;
    els.views.forEach(function (panel) {
      var active = panel.getAttribute('data-view-panel') === name;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    $$('[data-nav]').forEach(function (btn) {
      var active = btn.getAttribute('data-nav') === name;
      if (btn.classList.contains('nav-link') || btn.classList.contains('bottom-link')) {
        btn.classList.toggle('is-active', active);
        if (active) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      }
    });
    if (name === 'history') renderHistory();
    if (name === 'model') renderModelPage();
    if (name === 'settings') syncSettingsUI();
    if (name === 'solve' && state.currentResult && state.currentResult.kind === 'need-model' && !state.busy) {
      presentModelNeeded(state.currentResult.problemText, state.currentResult.engineResult, { fromRefresh: true });
    }
    try { window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
  }

  function updateNetBadge() {
    if (!els.netBadge) return;
    els.netBadge.textContent = navigator.onLine === false ? 'сеть: офлайн' : 'без облака';
  }

  function updateTextCount() {
    var len = els.problemText.value.trim().length;
    els.textCount.textContent = len + ' ' + plural(len, 'символ', 'символа', 'символов');
  }

  function updateModeHint() {
    if (!els.modeHint) return;
    var hint = 'Простые задачи — по формулам, сложные — нейросетью.';
    if (state.mode === 'ai') hint = 'Всегда решает локальная нейросеть.';
    if (state.mode === 'engine') hint = 'Только формулы, без нейросети.';
    els.modeHint.textContent = hint;
  }

  function setMode(mode) {
    state.mode = mode;
    updateModeHint();
  }

  function applyExample() {
    if (state.busy) { toast('Дождитесь окончания решения.'); return; }
    els.problemText.value = EXAMPLES[state.exampleIndex % EXAMPLES.length];
    state.exampleIndex++;
    updateTextCount();
    state.textFieldManualOpen = true;
    applyTextVisibility();
    resetResult();
    toast('Пример вставлен');
  }

  /* ── Фото и OCR ────────────────────────────────────────────── */
  function showOcrError(message) {
    els.ocrError.textContent = message;
    els.ocrError.hidden = false;
    els.ocrDone.hidden = true;
  }
  function clearOcrMessages() {
    els.ocrError.hidden = true;
    els.ocrError.textContent = '';
    els.ocrDone.hidden = true;
  }
  function setOcrProgress(ratio, label) {
    var pct = Math.max(0, Math.min(100, Math.round((ratio || 0) * 100)));
    els.ocrProgressBar.style.width = pct + '%';
    els.ocrPercent.textContent = pct + '%';
    if (label) els.ocrStatusText.textContent = label;
  }
  function setPhotoButtonsDisabled(disabled) {
    els.rotatePhotoBtn.disabled = disabled;
    els.ocrAgainBtn.disabled = disabled;
    els.removePhotoBtn.disabled = disabled;
  }

  async function handlePhotoFile(file) {
    if (!file) return;
    if (state.busy) { toast('Дождитесь окончания решения.'); return; }
    if (!/^image\//.test(file.type || '')) { toast('Прикрепите изображение.'); return; }
    clearOcrMessages();
    state.ocrBusy = true;
    state.textFieldManualOpen = false;
    setPhotoButtonsDisabled(true);
    els.dropzone.hidden = true;
    els.photoPreview.hidden = false;
    els.ocrStatus.hidden = false;
    setOcrProgress(0.02, 'Готовлю снимок…');
    try {
      var prepared = await window.PhysicsOCR.preprocessFile(file);
      state.photo = { canvas: prepared.canvas, preview: prepared.preview, width: prepared.width, height: prepared.height, name: prepared.name };
      els.photoImg.src = prepared.preview;
      els.photoImg.alt = 'Фото условия';
      state.textFieldManualOpen = false;
      applyTextVisibility();
      resetResult();
      await runOcr();
    } catch (err) {
      state.ocrBusy = false;
      els.ocrStatus.hidden = true;
      setPhotoButtonsDisabled(false);
      if (!state.photo) {
        els.photoPreview.hidden = true;
        els.dropzone.hidden = false;
        applyTextVisibility();
      }
      showOcrError((err && err.message) || 'Не удалось подготовить фото. Попробуйте другой снимок.');
      toast('Не удалось обработать фото');
    }
  }

  async function runOcr() {
    if (!state.photo) return;
    if (!window.PhysicsOCR) { showOcrError('Модуль распознавания не загрузился. Перезагрузите приложение.'); return; }
    state.ocrBusy = true;
    setPhotoButtonsDisabled(true);
    clearOcrMessages();
    els.ocrStatus.hidden = false;
    setOcrProgress(0.03, 'Запускаю OCR…');
    try {
      var result = await window.PhysicsOCR.recognizeCanvas(state.photo.canvas, function (evt) {
        if (!evt) return;
        setOcrProgress(evt.progress, evt.label || 'Распознаю текст…');
      });
      var text = result && result.text ? result.text : '';
      els.ocrStatus.hidden = true;
      setPhotoButtonsDisabled(false);
      state.ocrBusy = false;
      if (text.length < 3) {
        showOcrError('Текст на фото не распознан. Сфотографируйте ровнее или впишите условие вручную.');
        applyTextVisibility();
        return;
      }
      els.problemText.value = text;
      updateTextCount();
      state.textFieldManualOpen = false;
      resetResult();
      applyTextVisibility();
      els.ocrDone.hidden = false;
      if (state.settings.autoSolve) {
        toast('Текст распознан — решаю…', 1500);
        setTimeout(function () {
          if (!state.busy && !state.ocrBusy && els.problemText.value.trim()) solveNow();
        }, 200);
      } else {
        toast('Текст распознан');
      }
    } catch (err) {
      state.ocrBusy = false;
      els.ocrStatus.hidden = true;
      setPhotoButtonsDisabled(false);
      showOcrError('Не удалось распознать текст. Впишите условие вручную или повторите попытку.');
    }
  }

  async function handleRotatePhoto() {
    if (!state.photo || state.ocrBusy || state.busy) return;
    try {
      var rotated = window.PhysicsOCR.rotateCanvas(state.photo.canvas);
      state.photo.canvas = rotated.canvas;
      state.photo.preview = rotated.preview;
      state.photo.width = rotated.width;
      state.photo.height = rotated.height;
      els.photoImg.src = rotated.preview;
      resetResult();
      await runOcr();
    } catch (err) {
      toast('Не удалось повернуть фото');
    }
  }

  function removePhoto() {
    if (state.ocrBusy || state.busy) { toast('Дождитесь окончания текущего действия.'); return; }
    state.photo = null;
    state.textFieldManualOpen = false;
    els.photoImg.removeAttribute('src');
    els.photoPreview.hidden = true;
    els.dropzone.hidden = false;
    els.ocrStatus.hidden = true;
    clearOcrMessages();
    applyTextVisibility();
    toast('Фото удалено');
  }

  /* ── Состояние результата и кнопка решения ─────────────────── */
  function resetResult() {
    if (state.busy) return;
    state.currentResult = null;
    els.resultMeta.textContent = 'лист пока пуст';
    els.resultBody.innerHTML = EMPTY_RESULT_HTML;
  }

  function setResultMeta(text) {
    els.resultMeta.textContent = text;
  }

  function scrollResultIntoView() {
    if (!window.matchMedia || !window.matchMedia('(max-width: 1080px)').matches) return;
    setTimeout(function () {
      try { els.resultPanel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }); } catch (err) { /* старый браузер */ }
    }, 80);
  }

  function setSolveIcon(kind) {
    var svg = els.solveBtn.querySelector('svg');
    if (!svg) return;
    svg.innerHTML = kind === 'stop'
      ? '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>'
      : '<path d="M5 12h13M12.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  function updateSolveButton() {
    if (!els.solveBtn) return;
    if (state.busy && state.canStop) {
      els.solveBtn.disabled = false;
      els.solveBtn.classList.add('is-stop');
      els.solveBtnLabel.textContent = 'Остановить решение';
      setSolveIcon('stop');
    } else if (state.busy && !state.canStop) {
      els.solveBtn.disabled = true;
      els.solveBtn.classList.remove('is-stop');
      els.solveBtnLabel.textContent = state.busyLabel || 'Подключаю модель…';
      setSolveIcon('arrow');
    } else {
      els.solveBtn.disabled = false;
      els.solveBtn.classList.remove('is-stop');
      els.solveBtnLabel.textContent = 'Решить задачу';
      setSolveIcon('arrow');
    }
  }

  function setBusy(busy, canStop, label) {
    state.busy = !!busy;
    state.canStop = !!canStop;
    if (label !== undefined) state.busyLabel = label;
    updateSolveButton();
  }

  function stopThinkingTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startThinkingTimer(startedAt) {
    stopThinkingTimer();
    var tick = function () {
      var el = $('thinkingTime');
      if (el) el.textContent = formatDuration(performance.now() - startedAt);
    };
    tick();
    state.timerId = setInterval(tick, 200);
  }

  function renderThinking(stage, modelName) {
    var name = escapeHtml(modelName || 'Локальная модель');
    if (stage === 'loading-model') {
      setResultMeta('подключаю модель');
      els.resultBody.innerHTML = [
        '<div class="thinking">',
        '  <div class="thinking-head"><div>',
        '    <span class="badge ai"><span class="badge-dot"></span>Нейросеть · локально</span>',
        '    <h2>Подключаю модель…</h2>',
        '    <p class="thinking-model">' + name + ' · загружаю из памяти устройства</p>',
        '  </div></div>',
        '  <div class="thinking-stream is-empty">',
        '    <div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div>',
        '    <p class="thinking-note">Модель уже сохранена в браузере — подключение не требует интернета.</p>',
        '  </div>',
        '</div>'
      ].join('\n');
      return;
    }
    setResultMeta('нейросеть думает');
    els.resultBody.innerHTML = [
      '<div class="thinking">',
      '  <div class="thinking-head"><div>',
      '    <span class="badge ai"><span class="badge-dot"></span>Нейросеть · локально</span>',
      '    <h2>Решаю задачу…</h2>',
      '    <p class="thinking-model">' + name + ' · работает на этом устройстве</p>',
      '  </div></div>',
      '  <div class="thinking-stream is-empty" id="thinkingStream">',
      '    <div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div>',
      '    <p class="thinking-note">Первый токен может появиться не сразу: модель обрабатывает условие.</p>',
      '  </div>',
      '  <div class="thinking-foot">',
      '    <span class="thinking-time" id="thinkingTime">0,1 с</span>',
      '    <button class="btn ghost small" type="button" data-result-action="stop">Остановить</button>',
      '  </div>',
      '</div>'
    ].join('\n');
  }

  function startGeneratingTimer(startedAt) {
    stopThinkingTimer();
    var setTime = function () {
      var el = $('thinkingTime');
      if (el) el.textContent = formatDuration(performance.now() - startedAt);
    };
    setTime();
    state.timerId = setInterval(setTime, 200);
  }

  function updateThinkingStream(streamEl, raw) {
    if (!streamEl) return;
    var text = visibleAIResponse(raw).replace(/^```(?:markdown|md)?\s*/i, '');
    if (!text.trim()) return;
    streamEl.classList.remove('is-empty');
    streamEl.textContent = text;
    streamEl.scrollTop = streamEl.scrollHeight;
  }

  function fallbackAI() {
    return {
      supported: false, runtime: 'error', selectedId: '', selectedModel: null, loadedId: null, loadedName: '',
      source: null, cached: {}, progress: null, stage: 'idle', error: 'Локальная нейросеть недоступна.', models: [], nCtx: 0
    };
  }
  function getAI() {
    if (state.ai) return state.ai;
    if (window.LocalAI && typeof window.LocalAI.getState === 'function') {
      try { state.ai = window.LocalAI.getState(); return state.ai; } catch (err) { /* ниже */ }
    }
    return fallbackAI();
  }
  function aiModelName(ai) {
    ai = ai || getAI();
    return (ai.selectedModel && ai.selectedModel.name) || 'Qwen3';
  }

  /* ── Результат: точный расчёт по формулам ──────────────────── */
  function presentEngineResult(engine, opts) {
    opts = opts || {};
    if (!engine || !engine.ok) { presentEngineFailure(opts.problemText || '', engine); return; }
    var problemText = opts.problemText || els.problemText.value.trim();
    var fromHistory = !!opts.fromHistory;
    var detailed = !!(state.settings && state.settings.explanations);
    var answerText = engineAnswerText(engine) || '—';
    var given = Array.isArray(engine.given) ? engine.given : [];
    var find = Array.isArray(engine.find) ? engine.find : [];
    var steps = Array.isArray(engine.steps) ? engine.steps : [];
    var formulas = Array.isArray(engine.formulas) ? engine.formulas : [];
    var notes = Array.isArray(engine.notes) ? engine.notes : [];

    var givenHtml = given.length ? given.map(function (g) {
      if (typeof g === 'string') return '<li class="data-row"><span class="data-key">' + escapeHtml(g) + '</span></li>';
      return '<li class="data-row"><span class="data-key">' + escapeHtml(g.label || '') + '</span><span class="data-val">' + escapeHtml(engineGivenValue(g)) + '</span></li>';
    }).join('') : '<li><p class="data-empty">Не указаны отдельно</p></li>';

    var findHtml = find.length ? find.map(function (f) {
      if (typeof f === 'string') return '<li class="data-row"><span class="data-val">' + escapeHtml(f) + '</span></li>';
      return '<li class="data-row"><span class="data-key">' + escapeHtml(f.label || engineFindText(f)) + '</span><span class="data-val">' + escapeHtml(f.unit || '?') + '</span></li>';
    }).join('') : '<li><p class="data-empty">Искомая величина</p></li>';

    var stepsHtml = steps.map(function (s, idx) {
      var formula = engineStepFormula(s);
      return [
        '<div class="step">',
        '  <p class="step-title">' + (idx + 1) + '. ' + escapeHtml(s.title || 'Шаг') + '</p>',
        s.text ? '  <p class="step-text">' + escapeHtml(s.text) + '</p>' : '',
        formula ? '  <div class="formula-band">' + escapeHtml(formula) + '</div>' : '',
        '</div>'
      ].filter(Boolean).join('\n');
    }).join('\n');
    if (!stepsHtml && formulas.length) {
      stepsHtml = '<div class="steps">' + formulas.map(function (f) {
        return '<div class="formula-band">' + escapeHtml(engineFormulaText(f)) + '</div>';
      }).join('') + '</div>';
    }
    if (!stepsHtml) stepsHtml = '<p class="data-empty">Формула и подстановка не указаны.</p>';

    var formulaList = [];
    steps.forEach(function (s) { var f = engineStepFormula(s); if (f) formulaList.push(f); });
    if (!formulaList.length) {
      formulas.forEach(function (f) { var t = engineFormulaText(f); if (t) formulaList.push(t); });
    }

    var notesHtml = notes.length ? '<ul class="result-notes">' + notes.map(function (n) { return '<li>' + escapeHtml(n) + '</li>'; }).join('') + '</ul>' : '';
    var meta = fromHistory
      ? (opts.historyDate ? formatDate(opts.historyDate) : 'из истории')
      : (opts.elapsedMs ? 'по формулам · ' + formatDuration(opts.elapsedMs) : 'по формулам');

    setResultMeta(meta);
    var blocks = [
      '<div class="result-head">',
      '  <div><span class="result-topic">' + escapeHtml(engine.topic || 'Физика') + '</span><h2>' + escapeHtml(engine.title || 'Решение задачи') + '</h2></div>',
      '  <span class="badge engine"><span class="badge-dot"></span>По формулам</span>',
      '</div>'
    ];
    if (detailed) {
      blocks.push('<div class="given-box">');
      blocks.push('  <div class="given-col"><h3>Дано</h3><ul class="data-list">' + givenHtml + '</ul></div>');
      blocks.push('  <div class="given-col"><h3>Найти</h3><ul class="data-list">' + findHtml + '</ul></div>');
      blocks.push('</div>');
      blocks.push('<div class="solution-section"><h3>Решение</h3><div class="steps">' + stepsHtml + '</div></div>');
    } else {
      var shortHtml = formulaList.length
        ? formulaList.map(function (f) { return '<div class="formula-band">' + escapeHtml(f) + '</div>'; }).join('\n')
        : '<p class="step-text">' + escapeHtml(answerText) + '</p>';
      blocks.push('<div class="solution-section"><h3>Формулы и расчёт</h3><div class="steps steps-short">' + shortHtml + '</div></div>');
    }
    blocks.push('<div class="answer-block"><span class="answer-kicker">Ответ</span><p class="answer-value">' + escapeHtml(answerText) + '</p></div>');
    if (detailed && notesHtml) blocks.push(notesHtml);
    blocks.push('<div class="result-actions">');
    blocks.push('  <button class="btn ghost small" type="button" data-result-action="copy">Копировать</button>');
    if (detailed) {
      blocks.push('  <button class="btn primary small" type="button" data-result-action="explain-ai">Объяснить нейросетью</button>');
      blocks.push('  <button class="btn ghost small" type="button" data-result-action="toggle-detail">Кратко</button>');
    } else {
      blocks.push('  <button class="btn ghost small" type="button" data-result-action="toggle-detail">С объяснениями</button>');
    }
    blocks.push('</div>');
    els.resultBody.innerHTML = blocks.join('\n');

    var copyText = detailed ? plainEngineSolution(engine) : (formulaList.join('\n') + '\n\nОтвет: ' + answerText).trim();
    state.currentResult = { kind: 'engine', problemText: problemText, engineResult: engine, copyText: copyText, answerText: answerText };

    if (!fromHistory && opts.save !== false) {
      var entry = {
        id: genId(), createdAt: Date.now(), source: 'engine',
        title: engine.title || 'Задача по физике', topic: engine.topic || 'Физика',
        problemText: problemText, answerText: answerText,
        engineResult: safeClone(engine), resultText: null, modelName: null
      };
      addHistory(entry);
    }
  }

  function safeClone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (err) { return null; }
  }

  /* ── Результат: нейросеть ──────────────────────────────────── */
  function presentLLMResult(finalText, opts) {
    opts = opts || {};
    var fromHistory = !!opts.fromHistory;
    var brief = opts.brief !== undefined ? !!opts.brief : !(state.settings && state.settings.explanations);
    var problemText = opts.problemText || els.problemText.value.trim();
    var engineResult = opts.engineResult && opts.engineResult.ok ? opts.engineResult : null;
    var modelName = opts.modelName || getAI().loadedName || aiModelName() || 'Qwen3';
    var aborted = !!opts.aborted;
    var meta = fromHistory
      ? (opts.savedAt ? formatDate(opts.savedAt) : 'из истории')
      : 'нейросеть · ' + formatDuration(opts.elapsedMs || 0);

    setResultMeta(meta);
    var title = aborted ? 'Частичное решение' : (brief ? 'Кратко' : 'Подробное решение');
    els.resultBody.innerHTML = [
      '<div class="result-head">',
      '  <div><span class="result-topic">' + (aborted ? 'Ответ нейросети · остановлено' : 'Ответ нейросети') + '</span><h2>' + title + '</h2></div>',
      '  <span class="badge ai"><span class="badge-dot"></span>Нейросеть · локально</span>',
      '</div>',
      '<div class="llm-result">' + renderMarkdown(finalText) + '</div>',
      '<div class="llm-disclaimer">',
      '  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8 21 19.5H3L12 3.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v4.2M12 16.4v.3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
      '  <span>' + (aborted
        ? 'Генерация остановлена — ответ может быть неполным.'
        : (brief ? 'Проверьте вычисления.' : 'Локальная модель ' + escapeHtml(modelName) + ' может ошибаться — проверьте формулы и арифметику.')) + '</span>',
      '</div>',
      '<div class="result-actions">',
      '  <button class="btn ghost small" type="button" data-result-action="copy">Копировать</button>',
      '  <button class="btn ghost small" type="button" data-result-action="retry-ai">Решить ещё раз</button>',
      engineResult ? '  <button class="btn ghost small" type="button" data-result-action="show-engine">Сверить с формулами</button>' : '',
      '</div>'
    ].filter(Boolean).join('\n');

    var answerSummary = extractLLMAnswer(finalText) || 'См. решение';
    state.currentResult = {
      kind: 'ai', problemText: problemText, engineResult: engineResult, copyText: finalText,
      answerText: answerSummary, modelName: modelName, aborted: aborted, brief: brief
    };

    if (!fromHistory && opts.save !== false) {
      var entry = {
        id: genId(), createdAt: Date.now(), source: 'ai',
        title: engineResult ? (engineResult.title || 'Задача по физике') : 'Решение нейросетью',
        topic: engineResult ? (engineResult.topic || 'Физика') : 'Физика',
        problemText: problemText, answerText: answerSummary,
        resultText: finalText, engineResult: engineResult ? safeClone(engineResult) : null,
        modelName: modelName, aborted: aborted, brief: brief
      };
      addHistory(entry);
    }
  }

  /* ── Результат: нужна модель, ошибки, отмена ───────────────── */
  function presentModelNeeded(problemText, engineResult, opts) {
    opts = opts || {};
    var engine = engineResult && engineResult.ok ? engineResult : null;
    var ai = getAI();
    var runtime = ai.runtime || 'idle';
    var cachedSelected = !!(ai.cached && ai.selectedId && ai.cached[ai.selectedId]);
    var selectedName = aiModelName(ai);
    var selectedSize = (ai.selectedModel && ai.selectedModel.sizeLabel) || '';
    var title, body, buttons = [];

    if (engine) {
      title = 'Нужна модель';
      if (runtime === 'loading') {
        body = 'Модель ещё загружается. Попробуйте через минуту.';
        buttons.push('<button class="btn primary" type="button" data-result-action="open-model">Открыть «Модель»</button>');
      } else if (cachedSelected && runtime === 'idle') {
        body = 'Модель ' + selectedName + ' уже на устройстве. Подключите её, чтобы получить объяснение.';
        buttons.push('<button class="btn primary" type="button" data-result-action="explain-ai">Подключить и объяснить</button>');
      } else if (runtime === 'ready') {
        body = 'Модель подключена.';
        buttons.push('<button class="btn primary" type="button" data-result-action="explain-ai">Объяснить нейросетью</button>');
      } else {
        body = 'Скачайте модель ' + selectedName + (selectedSize ? ' (' + selectedSize + ')' : '') + ' один раз — потом она работает без интернета.';
        buttons.push('<button class="btn primary" type="button" data-result-action="open-model">Открыть «Модель»</button>');
      }
      buttons.push('<button class="btn ghost" type="button" data-result-action="show-engine">Оставить по формулам</button>');
    } else {
      title = 'Нужна нейросеть';
      if (opts.error) body = opts.error;
      else if (runtime === 'loading') {
        body = 'Модель ещё загружается. Попробуйте через минуту.';
        buttons.push('<button class="btn primary" type="button" data-result-action="open-model">Открыть «Модель»</button>');
      } else if (runtime === 'error' && ai.error) {
        body = 'Модель не подключена: ' + ai.error;
        buttons.push('<button class="btn primary" type="button" data-result-action="open-model">Открыть «Модель»</button>');
        if (cachedSelected) buttons.push('<button class="btn ghost" type="button" data-result-action="load-and-solve">Попробовать снова</button>');
      } else if (cachedSelected && runtime === 'idle') {
        body = 'Модель ' + selectedName + ' уже на устройстве. Подключите её и повторите.';
        buttons.push('<button class="btn primary" type="button" data-result-action="load-and-solve">Подключить и решить</button>');
        buttons.push('<button class="btn ghost" type="button" data-result-action="open-model">Открыть «Модель»</button>');
      } else {
        body = 'Скачайте модель ' + selectedName + (selectedSize ? ' (' + selectedSize + ')' : '') + ' один раз — потом она работает без интернета.';
        buttons.push('<button class="btn primary" type="button" data-result-action="open-model">Перейти к модели</button>');
      }
    }

    setResultMeta(engine ? 'нужна модель · ответ по формулам готов' : 'нужна модель');
    var preview = engine
      ? '<div class="need-engine"><div class="answer-block"><span class="answer-kicker">Ответ по формулам</span><p class="answer-value">' + escapeHtml(engineAnswerText(engine) || '—') + '</p><p class="answer-text">' + escapeHtml(engine.title || '') + '</p></div></div>'
      : '';
    els.resultBody.innerHTML = [
      '<div class="need-model">',
      '  <div class="need-orb" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><ellipse cx="24" cy="24" rx="19" ry="7.5" stroke="#f4f0e6" stroke-width="2.2" transform="rotate(-28 24 24)"/><ellipse cx="24" cy="24" rx="19" ry="7.5" stroke="#5ecbd3" stroke-width="2.2" transform="rotate(32 24 24)"/><ellipse cx="24" cy="24" rx="19" ry="7.5" stroke="#5ecbd3" stroke-width="2.2" transform="rotate(92 24 24)"/><circle cx="24" cy="24" r="4.5" fill="#ff6b35"/></svg></div>',
      '  <span class="badge warn">Нужна локальная модель</span>',
      '  <h2>' + title + '</h2>',
      '  <p>' + escapeHtml(body) + '</p>',
      preview,
      '  <div class="need-actions">' + buttons.join('') + '</div>',
      '</div>'
    ].join('\n');

    state.currentResult = { kind: 'need-model', problemText: problemText, engineResult: engine };
  }

  function presentEngineFailure(text, engine) {
    var reason = engine && engine.reason ? String(engine.reason) : 'Условие не подошло под известные формулы.';
    setResultMeta('режим: формулы');
    els.resultBody.innerHTML = [
      '<div class="result-error">',
      '  <div class="need-orb error" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40"><path d="M12 4 21 19.5H3L12 4Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v4.5M12 16.8v.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></div>',
      '  <span class="badge warn">Формулы не подошли</span>',
      '  <h2>Не удалось уверенно распознать тип задачи</h2>',
      '  <p>' + escapeHtml(reason) + ' Попробуйте локальную нейросеть — она разберёт условие целиком, или дополните текст задачи.</p>',
      '  <div class="need-actions">',
      '    <button class="btn primary" type="button" data-result-action="retry-ai">Решить нейросетью</button>',
      '    <button class="btn ghost" type="button" data-result-action="open-model">Настроить модель</button>',
      '  </div>',
      '</div>'
    ].join('\n');
    state.currentResult = { kind: 'engine-failed', problemText: text, engineResult: null };
  }

  function presentCancelled(text, engineResult) {
    setResultMeta('остановлено');
    els.resultBody.innerHTML = [
      '<div class="result-error">',
      '  <div class="need-orb" aria-hidden="true"><svg viewBox="0 0 24 24" width="38" height="38"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="#ff6b35"/></svg></div>',
      '  <span class="badge warn">Остановлено</span>',
      '  <h2>Решение остановлено</h2>',
      '  <p>Вы остановили генерацию до появления ответа. Можно попробовать снова или решить задачу по формулам.</p>',
      '  <div class="need-actions">',
      '    <button class="btn primary" type="button" data-result-action="retry-ai">Решить ещё раз</button>',
      engineResult && engineResult.ok ? '    <button class="btn ghost" type="button" data-result-action="show-engine">Показать по формулам</button>' : '',
      '  </div>',
      '</div>'
    ].filter(Boolean).join('\n');
    state.currentResult = { kind: 'cancelled', problemText: text, engineResult: engineResult && engineResult.ok ? engineResult : null };
  }

  function presentAIError(message, text, engineResult) {
    setResultMeta('ошибка нейросети');
    els.resultBody.innerHTML = [
      '<div class="result-error">',
      '  <div class="need-orb error" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40"><path d="M12 4 21 19.5H3L12 4Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v4.5M12 16.8v.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></div>',
      '  <span class="badge warn">Ошибка</span>',
      '  <h2>Нейросеть не смогла ответить</h2>',
      '  <p>' + escapeHtml(message) + '</p>',
      '  <div class="need-actions">',
      '    <button class="btn primary" type="button" data-result-action="retry-ai">Попробовать снова</button>',
      engineResult && engineResult.ok ? '    <button class="btn ghost" type="button" data-result-action="show-engine">Показать по формулам</button>' : '',
      '    <button class="btn ghost" type="button" data-result-action="open-model">Открыть «Модель»</button>',
      '  </div>',
      '</div>'
    ].filter(Boolean).join('\n');
    state.currentResult = { kind: 'ai-error', problemText: text, engineResult: engineResult && engineResult.ok ? engineResult : null, message: message };
  }

  /* ── Локальная модель: экран «Модель» ──────────────────────── */
  function getModelActionsHTML(ai) {
    if (!ai.supported) {
      return '<button class="btn ghost" type="button" data-model-action="go-solve">К формулам</button>';
    }
    if (ai.runtime === 'loading') {
      return '<span class="chip">Загрузка…</span>';
    }
    if (ai.runtime === 'generating') {
      return '<button class="btn primary" type="button" data-model-action="go-solve">К решению</button>';
    }
    if (ai.runtime === 'ready') {
      return '<button class="btn primary" type="button" data-model-action="go-solve">Решить задачу</button>' +
        '<button class="btn ghost" type="button" data-model-action="unload">Выгрузить</button>';
    }
    var sel = ai.selectedModel || {};
    var cachedSelected = !!(ai.cached && ai.selectedId && ai.cached[ai.selectedId]);
    if (ai.runtime === 'error') {
      var errHtml = '<button class="btn primary" type="button" data-model-action="load">Повторить</button>';
      if (ai.selectedId !== 'qwen3-0.6b') {
        errHtml += '<button class="btn ghost" type="button" data-model-action="load-compact">0.6B · 0,4 ГБ</button>';
      }
      return errHtml;
    }
    if (cachedSelected) {
      return '<button class="btn primary" type="button" data-model-action="load">Подключить</button>' +
        '<button class="btn ghost" type="button" data-model-action="go-solve">Решить задачу</button>';
    }
    var html = '<button class="btn primary" type="button" data-model-action="load">Скачать' +
      (sel.sizeLabel ? ' · ' + escapeHtml(sel.sizeLabel) : '') + '</button>';
    if (ai.selectedId !== 'qwen3-0.6b') {
      html += '<button class="btn ghost" type="button" data-model-action="load-compact">0.6B · 0,4 ГБ</button>';
    }
    return html;
  }

  function getModelOptionsHTML(ai) {
    if (!ai.models || !ai.models.length) {
      return '<p class="data-empty">Список моделей недоступен в этом браузере.</p>';
    }
    var busy = ai.runtime === 'loading' || ai.runtime === 'generating';
    return ai.models.map(function (m) {
      var selected = ai.selectedId === m.id;
      var cached = !!(ai.cached && ai.cached[m.id]);
      return [
        '<button type="button" class="model-option' + (selected ? ' is-selected' : '') + '" data-model-id="' + escapeHtml(m.id) + '" role="radio" aria-checked="' + (selected ? 'true' : 'false') + '"' + (busy ? ' disabled' : '') + '>',
        '  <span class="model-radio" aria-hidden="true"></span>',
        '  <span class="model-copy">',
        '    <span class="model-option-name">' + escapeHtml(m.name) + ' <span class="model-tag ' + escapeHtml(m.tagClass || '') + '">' + escapeHtml(m.tag) + '</span>' + (cached ? ' <span class="model-tag alt">скачана</span>' : '') + '</span>',
        '    <span class="model-option-desc">' + escapeHtml(m.description) + '</span>',
        '  </span>',
        '  <span class="model-option-size">' + escapeHtml(m.sizeLabel) + '</span>',
        '</button>'
      ].join('\n');
    }).join('\n');
  }

  function renderModelPage() {
    if (!els.modelStatusTitle) return;
    var ai = getAI();
    var sel = ai.selectedModel || { name: 'Qwen3', sizeLabel: '' };
    var cachedSelected = !!(ai.cached && ai.selectedId && ai.cached[ai.selectedId]);
    var title = 'Проверяю модель…';
    var text = 'Смотрю, что уже сохранено в браузере.';
    var progressVisible = false;
    var ratio = 0;
    var label = '';

    if (!ai.supported) {
      title = 'Нейросеть недоступна';
      text = 'Используйте режим «Формулы».';
    } else if (ai.runtime === 'loading') {
      if (ai.stage === 'download') {
        title = 'Скачиваю модель…';
        text = 'Не закрывайте приложение.';
        if (ai.progress && ai.progress.total) {
          progressVisible = true;
          ratio = ai.progress.ratio;
          var pct = Math.round(ratio * 100);
          label = formatBytes(ai.progress.loaded) + ' из ' + formatBytes(ai.progress.total) + ' · ' + pct + '%';
        } else {
          label = 'Подключение…';
        }
      } else if (ai.stage === 'load-cache' || ai.stage === 'load-memory') {
        title = 'Загружаю модель…';
        text = 'Это может занять до минуты.';
        label = 'Подготовка…';
      } else {
        title = 'Загружаю модель…';
        text = 'Это может занять до минуты.';
        label = 'Подготовка…';
      }
    } else if (ai.runtime === 'ready') {
      title = 'Модель подключена';
      text = (ai.loadedName || sel.name) + (ai.source === 'file'
        ? ' · файл из памяти, после перезагрузки выберите его снова.'
        : ' · работает без интернета.');
    } else if (ai.runtime === 'generating') {
      title = 'Решаю задачу…';
      text = 'Прогресс — на вкладке «Решить».';
    } else if (ai.runtime === 'error') {
      title = 'Не удалось подключить';
      text = ai.error || 'Попробуйте ещё раз.';
    } else if (cachedSelected) {
      title = 'Модель скачана';
      text = sel.name + ' · ' + sel.sizeLabel + '. Можно подключать — интернет не нужен.';
    } else {
      title = sel.name + ' не скачана';
      text = 'Размер: ' + sel.sizeLabel + '. Скачается один раз.';
    }

    els.modelStatusTitle.textContent = title;
    els.modelStatusText.textContent = text;
    els.modelProgress.hidden = !progressVisible;
    if (progressVisible) els.modelProgressBar.style.width = Math.round(ratio * 100) + '%';
    else els.modelProgressBar.style.width = '0%';
    els.modelProgressLabel.hidden = !label;
    els.modelProgressLabel.textContent = label;

    var actionsKey = [ai.supported, ai.runtime, ai.selectedId, cachedSelected, ai.source, ai.loadedId, ai.error || '', ai.stage === 'download' ? '' : ai.stage].join('|');
    if (actionsKey !== state.lastActionsKey) {
      state.lastActionsKey = actionsKey;
      els.modelActions.innerHTML = getModelActionsHTML(ai);
    }

    var optionsKey = [ai.runtime === 'loading' || ai.runtime === 'generating', ai.selectedId, Object.keys(ai.cached || {}).filter(function (k) { return ai.cached[k]; }).sort().join(',')].join('|');
    if (optionsKey !== state.lastOptionsKey) {
      state.lastOptionsKey = optionsKey;
      els.modelOptions.innerHTML = getModelOptionsHTML(ai);
    }
  }

  function updateModelBadge() {
    if (!els.modelBadge) return;
    var ai = getAI();
    var cls = 'bottom-badge dot';
    var label = 'Модель не подключена';
    if (ai.runtime === 'ready' || ai.runtime === 'generating') { cls += ' is-ready'; label = 'Модель подключена'; }
    else if (ai.runtime === 'loading') { cls += ' is-loading'; label = 'Модель загружается'; }
    else if (ai.runtime === 'error' && !ai.supported) { label = 'Локальная нейросеть недоступна'; }
    els.modelBadge.className = cls;
    els.modelBadge.setAttribute('aria-label', label);
    els.modelBadge.title = label;
  }

  function updateModelMini() {
    if (!els.modelMiniText) return;
    var ai = getAI();
    var dot = els.modelMiniDot;
    dot.className = 'status-dot';
    var text;
    if (!ai.supported) {
      dot.classList.add('is-error');
      text = 'Нейросеть недоступна';
    } else if (ai.runtime === 'ready' || ai.runtime === 'generating') {
      dot.classList.add('is-ready');
      text = (ai.loadedName || aiModelName(ai)) + ' · готова';
    } else if (ai.runtime === 'loading') {
      dot.classList.add('is-loading');
      if (ai.stage === 'download') {
        var pct = ai.progress && ai.progress.total ? ' ' + Math.round(ai.progress.ratio * 100) + '%' : '';
        text = 'Загружаю модель…' + pct;
      } else {
        text = 'Загружаю модель…';
      }
    } else if (ai.runtime === 'error') {
      dot.classList.add('is-error');
      text = 'Модель не подключена';
    } else if (ai.cached && ai.selectedId && ai.cached[ai.selectedId]) {
      text = aiModelName(ai) + ' скачана';
    } else {
      text = 'Модель не подключена';
    }
    els.modelMiniText.textContent = text;
  }

  function onAIUpdate(next) {
    state.ai = next || fallbackAI();
    updateModelMini();
    updateModelBadge();
    renderModelPage();
  }

  function initAI() {
    if (!window.LocalAI || typeof window.LocalAI.init !== 'function') {
      state.ai = fallbackAI();
      onAIUpdate(state.ai);
      return;
    }
    LocalAI.subscribe(onAIUpdate);
    state.ai = LocalAI.getState();
    onAIUpdate(state.ai);
    LocalAI.init().then(function (snapshot) { state.ai = snapshot; }).catch(function (err) {
      if (window.console) console.warn('LocalAI init:', err);
    });
  }

  async function startModelLoad(modelId) {
    if (!window.LocalAI) { toast('Локальная нейросеть недоступна'); return; }
    var ai = LocalAI.getState();
    if (ai.runtime === 'loading' || ai.runtime === 'generating') return;
    var targetId = modelId || ai.selectedId;
    try {
      if (targetId && ai.selectedId !== targetId) await LocalAI.setSelected(targetId);
      await LocalAI.loadModel(targetId);
      toast('Модель подключена — можно решать задачи');
    } catch (err) {
      toast((err && err.userMessage) || 'Не удалось подключить модель');
    }
  }

  async function handleModelFile(file) {
    if (!file) return;
    if (!window.LocalAI) { toast('Локальная нейросеть недоступна'); return; }
    if (state.busy) { toast('Дождитесь окончания решения или остановите его.'); return; }
    try {
      toast('Открываю файл модели…');
      await LocalAI.loadFromFile(file);
      toast('Модель из файла подключена');
    } catch (err) {
      toast((err && err.userMessage) || 'Не удалось открыть файл модели');
    }
  }

  /* ── История решений ───────────────────────────────────────── */
  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (it) {
        return it && typeof it === 'object' && typeof it.problemText === 'string' && (it.source === 'engine' || it.source === 'ai');
      }).map(function (it) {
        if (!it.id) it.id = genId();
        if (!it.createdAt) it.createdAt = Date.now();
        return it;
      }).slice(0, MAX_HISTORY);
    } catch (err) { return []; }
  }

  function persistHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
      return true;
    } catch (err) {
      try {
        var compact = state.history.slice(0, 12).map(function (it) {
          var copy = Object.assign({}, it);
          if (copy.resultText && copy.resultText.length > 5000) copy.resultText = copy.resultText.slice(0, 5000) + '\n…';
          return copy;
        });
        localStorage.setItem(HISTORY_KEY, JSON.stringify(compact));
        return true;
      } catch (err2) { return false; }
    }
  }

  function addHistory(entry) {
    state.history.unshift(entry);
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
    persistHistory();
    updateHistoryBadge();
    if (state.view === 'history') renderHistory();
    return entry;
  }

  function updateHistoryBadge() {
    if (!els.historyBadge) return;
    var count = state.history.length;
    els.historyBadge.hidden = count === 0;
    els.historyBadge.textContent = count > 99 ? '99+' : String(count);
  }

  function resetClearConfirm() {
    state.confirmClear = false;
    if (els.clearHistoryBtn) els.clearHistoryBtn.textContent = 'Очистить всё';
  }

  function renderHistory() {
    if (!els.historyList) return;
    var has = state.history.length > 0;
    els.historyList.hidden = !has;
    els.historyEmpty.hidden = has;
    els.clearHistoryBtn.hidden = !has;
    if (!has) { resetClearConfirm(); els.historyList.innerHTML = ''; return; }
    els.historyList.innerHTML = state.history.map(function (it) {
      var isAI = it.source === 'ai';
      var badge = isAI
        ? '<span class="badge ai">' + (it.aborted ? 'Нейросеть · остановлено' : 'Нейросеть · локально') + '</span>'
        : '<span class="badge engine">По формулам</span>';
      var answer = it.answerText ? '<p class="history-answer">' + escapeHtml(it.answerText) + '</p>' : '';
      var title = it.title || (isAI ? 'Решение нейросетью' : 'Задача по физике');
      return [
        '<article class="history-card" data-history-id="' + escapeHtml(it.id) + '">',
        '  <div class="history-main">',
        '    <div class="history-meta">' + badge + '<span class="history-date">' + escapeHtml(formatDate(it.createdAt)) + '</span></div>',
        '    <h3>' + escapeHtml(title) + '</h3>',
        answer,
        '    <p class="history-snippet">' + escapeHtml(it.problemText) + '</p>',
        '  </div>',
        '  <div class="history-actions">',
        '    <button class="btn ghost small" type="button" data-history-action="open">Открыть</button>',
        '    <button class="btn text small" type="button" data-history-action="delete">Удалить</button>',
        '  </div>',
        '</article>'
      ].join('\n');
    }).join('\n');
  }

  function openHistoryEntry(id) {
    if (state.busy) { toast('Дождитесь окончания решения или остановите его.'); return; }
    var entry = null;
    for (var i = 0; i < state.history.length; i++) {
      if (state.history[i].id === id) { entry = state.history[i]; break; }
    }
    if (!entry) { toast('Запись не найдена'); return; }
    els.problemText.value = entry.problemText || '';
    updateTextCount();
    switchView('solve');
    if (entry.source === 'engine' && entry.engineResult) {
      presentEngineResult(entry.engineResult, { fromHistory: true, problemText: entry.problemText, historyDate: entry.createdAt });
    } else if (entry.source === 'ai' && entry.resultText) {
      presentLLMResult(entry.resultText, {
        fromHistory: true, problemText: entry.problemText, savedAt: entry.createdAt,
        modelName: entry.modelName || 'Qwen3', aborted: !!entry.aborted,
        brief: entry.brief !== undefined ? !!entry.brief : undefined,
        engineResult: entry.engineResult || null
      });
    } else {
      toast('В этой записи нет сохранённого решения');
      return;
    }
    scrollResultIntoView();
  }

  function handleHistoryClick(event) {
    var actionBtn = event.target.closest('[data-history-action]');
    if (actionBtn) {
      var card = actionBtn.closest('[data-history-id]');
      if (!card) return;
      var id = card.getAttribute('data-history-id');
      var action = actionBtn.getAttribute('data-history-action');
      if (action === 'open') { openHistoryEntry(id); return; }
      if (action === 'delete') {
        state.history = state.history.filter(function (it) { return it.id !== id; });
        persistHistory();
        updateHistoryBadge();
        renderHistory();
        toast('Запись удалена');
        return;
      }
    }
    var cardEl = event.target.closest('[data-history-id]');
    if (cardEl && !event.target.closest('button')) openHistoryEntry(cardEl.getAttribute('data-history-id'));
  }

  /* ── Запуск решения ────────────────────────────────────────── */
  function stopSolve() {
    if (state.busy && state.canStop && window.LocalAI) {
      LocalAI.stop();
    }
  }

  async function startAISolve(text, engineResult) {
    if (state.busy) return;
    engineResult = engineResult && engineResult.ok ? engineResult : null;
    var ai = getAI();
    var canNow = !!(window.LocalAI && typeof LocalAI.canSolveNow === 'function' && LocalAI.canSolveNow());

    if (!canNow) {
      var runtime = ai.runtime || 'idle';
      var cachedSelected = !!(ai.cached && ai.selectedId && ai.cached[ai.selectedId]);
      if (runtime === 'loading' || !(runtime === 'idle' && cachedSelected)) {
        presentModelNeeded(text, engineResult);
        return;
      }
    }

    var seq = ++state.solveSeq;
    var started = performance.now();
    setBusy(true, !canNow ? false : true, canNow ? 'Нейросеть решает…' : 'Подключаю модель…');
    state.currentResult = { kind: 'thinking', problemText: text, engineResult: engineResult };
    renderThinking(canNow ? 'generating' : 'loading-model', ai.loadedName || aiModelName(ai));
    scrollResultIntoView();

    if (!canNow) {
      try {
        await LocalAI.loadModel(ai.selectedId);
      } catch (err) {
        if (seq !== state.solveSeq) return;
        stopThinkingTimer();
        setBusy(false, false);
        presentModelNeeded(text, engineResult, { error: (err && err.userMessage) || 'Не удалось подключить модель.' });
        return;
      }
      if (seq !== state.solveSeq) return;
      var after = getAI();
      renderThinking('generating', after.loadedName || aiModelName(after));
      setBusy(true, true, 'Нейросеть решает…');
    }

    startGeneratingTimer(started);
    var streamEl = $('thinkingStream');
    var raw = '';
    try {
      var reference = engineResult ? engineAnswerText(engineResult) : '';
      var brief = !(state.settings && state.settings.explanations);
      var res = await LocalAI.generate(text, {
        reference: reference,
        brief: brief,
        maxTokens: 700,
        onToken: function (piece) {
          if (seq !== state.solveSeq) return;
          raw += piece;
          updateThinkingStream(streamEl, raw);
        }
      });
      stopThinkingTimer();
      if (seq !== state.solveSeq) return;
      setBusy(false, false);
      var finalText = LocalAI.cleanModelOutput(res && res.text ? res.text : '');
      var elapsedMs = performance.now() - started;
      if (!finalText) {
        if (res && res.aborted) presentCancelled(text, engineResult);
        else presentAIError('Модель не вернула текст решения. Попробуйте повторить запрос или решите задачу по формулам.', text, engineResult);
        return;
      }
      presentLLMResult(finalText, {
        problemText: text,
        engineResult: engineResult,
        aborted: !!(res && res.aborted),
        elapsedMs: elapsedMs,
        modelName: getAI().loadedName || aiModelName(),
        brief: brief,
        save: !(res && res.aborted && finalText.length < 30)
      });
    } catch (err) {
      stopThinkingTimer();
      if (seq !== state.solveSeq) return;
      setBusy(false, false);
      presentAIError(
        (err && err.userMessage) || 'Нейросеть не смогла завершить ответ. Попробуйте ещё раз или решите задачу по формулам.',
        text, engineResult
      );
    }
  }

  function solveNow() {
    if (state.busy) return;
    if (state.ocrBusy) { toast('Дождитесь окончания распознавания текста.'); return; }
    var text = els.problemText.value.trim();
    if (!text) {
      toast('Впишите условие задачи или прикрепите фото.');
      try { els.problemText.focus(); } catch (err) { /* необязательно */ }
      return;
    }
    var mode = state.mode;
    var t0 = performance.now();
    var engine = runEngine(text);
    var engineMs = performance.now() - t0;

    if (mode === 'engine') {
      if (engine && engine.ok) presentEngineResult(engine, { problemText: text, save: true, elapsedMs: engineMs });
      else presentEngineFailure(text, engine);
      return;
    }
    if (mode === 'ai') {
      startAISolve(text, null);
      return;
    }
    if (engine && engine.ok) {
      presentEngineResult(engine, { problemText: text, save: true, elapsedMs: engineMs });
      return;
    }
    startAISolve(text, null);
  }

  function handleResultAction(action) {
    var current = state.currentResult || {};
    if (action === 'copy') {
      if (current.copyText) copyText(current.copyText);
      return;
    }
    if (action === 'stop') {
      stopSolve();
      return;
    }
    if (action === 'open-model') {
      switchView('model');
      return;
    }
    if (action === 'toggle-detail') {
      updateSetting('explanations', !state.settings.explanations);
      return;
    }
    if (action === 'show-engine') {
      if (current.engineResult && current.engineResult.ok) {
        presentEngineResult(current.engineResult, {
          problemText: current.problemText || els.problemText.value.trim(),
          save: false
        });
      } else {
        toast('Точный ответ по формулам для этой задачи не найден');
      }
      return;
    }
    if (action === 'explain-ai' || action === 'retry-ai' || action === 'load-and-solve') {
      if (state.busy) { toast('Дождитесь окончания текущего решения или остановите его.'); return; }
      var text = current.problemText || els.problemText.value.trim();
      if (!text) { toast('Впишите условие задачи.'); return; }
      var engineRef = current.engineResult && current.engineResult.ok ? current.engineResult : null;
      startAISolve(text, engineRef);
      return;
    }
  }

  /* ── События ───────────────────────────────────────────────── */
  function bindEvents() {
    $$('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () { switchView(btn.getAttribute('data-nav')); });
    });

    $$('input[name="solveMode"]').forEach(function (input) {
      input.addEventListener('change', function () {
        if (input.checked) setMode(input.value);
      });
    });

    if (els.explanationsToggle) els.explanationsToggle.addEventListener('change', function () { updateSetting('explanations', els.explanationsToggle.checked); });
    if (els.setShowText) els.setShowText.addEventListener('change', function () { updateSetting('showProblemText', els.setShowText.checked); });
    if (els.setExplanations) els.setExplanations.addEventListener('change', function () { updateSetting('explanations', els.setExplanations.checked); });
    if (els.setAutoSolve) els.setAutoSolve.addEventListener('change', function () { updateSetting('autoSolve', els.setAutoSolve.checked); });
    if (els.toggleTextBtn) els.toggleTextBtn.addEventListener('click', toggleTextField);

    els.problemText.addEventListener('input', updateTextCount);
    els.problemText.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (!state.busy) solveNow();
      }
    });

    els.exampleBtn.addEventListener('click', applyExample);
    els.clearTextBtn.addEventListener('click', function () {
      if (state.busy) { toast('Дождитесь окончания решения.'); return; }
      els.problemText.value = '';
      updateTextCount();
      resetResult();
      els.problemText.focus();
    });

    els.cameraBtn.addEventListener('click', function () { els.cameraInput.click(); });
    els.galleryBtn.addEventListener('click', function () { els.galleryInput.click(); });
    [els.cameraInput, els.galleryInput].forEach(function (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        input.value = '';
        if (file) handlePhotoFile(file);
      });
    });

    ['dragenter', 'dragover'].forEach(function (name) {
      els.dropzone.addEventListener(name, function (event) {
        event.preventDefault();
        els.dropzone.classList.add('is-drag');
      });
    });
    ['dragleave', 'dragend'].forEach(function (name) {
      els.dropzone.addEventListener(name, function () { els.dropzone.classList.remove('is-drag'); });
    });
    els.dropzone.addEventListener('drop', function (event) {
      event.preventDefault();
      els.dropzone.classList.remove('is-drag');
      var dt = event.dataTransfer;
      var file = dt && dt.files && dt.files[0];
      if (file) handlePhotoFile(file);
    });

    els.rotatePhotoBtn.addEventListener('click', handleRotatePhoto);
    els.ocrAgainBtn.addEventListener('click', function () {
      if (state.ocrBusy || state.busy) return;
      runOcr();
    });
    els.removePhotoBtn.addEventListener('click', removePhoto);

    els.solveBtn.addEventListener('click', function () {
      if (state.busy) {
        if (state.canStop) stopSolve();
        return;
      }
      solveNow();
    });

    els.resultBody.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-result-action]');
      if (btn) handleResultAction(btn.getAttribute('data-result-action'));
    });

    els.historyList.addEventListener('click', handleHistoryClick);
    els.clearHistoryBtn.addEventListener('click', function () {
      if (!state.history.length) return;
      if (!state.confirmClear) {
        state.confirmClear = true;
        els.clearHistoryBtn.textContent = 'Нажмите ещё раз для очистки';
        clearTimeout(resetClearConfirm._timer);
        resetClearConfirm._timer = setTimeout(resetClearConfirm, 4000);
        return;
      }
      clearTimeout(resetClearConfirm._timer);
      resetClearConfirm();
      state.history = [];
      persistHistory();
      updateHistoryBadge();
      renderHistory();
      toast('История очищена');
    });

    els.modelActions.addEventListener('click', async function (event) {
      var btn = event.target.closest('[data-model-action]');
      if (!btn || !window.LocalAI) return;
      var action = btn.getAttribute('data-model-action');
      var ai = LocalAI.getState();
      if (action === 'go-solve') { switchView('solve'); return; }
      if (ai.runtime === 'loading' || ai.runtime === 'generating') return;
      if (action === 'load') { await startModelLoad(ai.selectedId); return; }
      if (action === 'load-compact') {
        try { await LocalAI.setSelected('qwen3-0.6b'); } catch (err) { /* игнорируем */ }
        await startModelLoad('qwen3-0.6b');
        return;
      }
      if (action === 'unload') {
        var ok = await LocalAI.unload();
        toast(ok ? 'Модель выгружена из оперативной памяти' : 'Дождитесь окончания текущего действия');
      }
    });

    els.modelOptions.addEventListener('click', async function (event) {
      var btn = event.target.closest('[data-model-id]');
      if (!btn || !window.LocalAI) return;
      var ai = LocalAI.getState();
      if (ai.runtime === 'loading' || ai.runtime === 'generating') return;
      var id = btn.getAttribute('data-model-id');
      if (id === ai.selectedId) return;
      try { await LocalAI.setSelected(id); } catch (err) { toast('Не удалось выбрать модель'); }
    });

    els.modelFileBtn.addEventListener('click', function () { els.modelFileInput.click(); });
    els.modelFileInput.addEventListener('change', function () {
      var file = els.modelFileInput.files && els.modelFileInput.files[0];
      els.modelFileInput.value = '';
      if (file) handleModelFile(file);
    });

    var importCard = document.querySelector('.import-card');
    if (importCard) {
      ['dragenter', 'dragover'].forEach(function (name) {
        importCard.addEventListener(name, function (event) {
          event.preventDefault();
          importCard.classList.add('is-dragover');
        });
      });
      ['dragleave', 'dragend'].forEach(function (name) {
        importCard.addEventListener(name, function () { importCard.classList.remove('is-dragover'); });
      });
      importCard.addEventListener('drop', function (event) {
        event.preventDefault();
        importCard.classList.remove('is-dragover');
        var dt = event.dataTransfer;
        var file = dt && dt.files && dt.files[0];
        if (file) handleModelFile(file);
      });
    }

    window.addEventListener('hashchange', function () {
      if (location.hash === '#model') switchView('model');
      else if (location.hash === '#history') switchView('history');
      else if (location.hash === '#settings') switchView('settings');
    });
    window.addEventListener('online', function () {
      updateNetBadge();
      toast('Интернет появился — можно скачать модель, если её ещё нет');
    });
    window.addEventListener('offline', function () {
      updateNetBadge();
      toast('Интернет недоступен — приложение продолжает работать локально');
    });
  }

  function init() {
    els = {
      views: $$('.view'),
      netBadge: $('netBadge'), toast: $('toast'),
      exampleBtn: $('exampleBtn'), cameraInput: $('cameraInput'), galleryInput: $('galleryInput'),
      dropzone: $('dropzone'), cameraBtn: $('cameraBtn'), galleryBtn: $('galleryBtn'),
      photoPreview: $('photoPreview'), photoImg: $('photoImg'), ocrStatus: $('ocrStatus'),
      ocrStatusText: $('ocrStatusText'), ocrPercent: $('ocrPercent'), ocrProgressBar: $('ocrProgressBar'),
      ocrDone: $('ocrDone'), ocrError: $('ocrError'), rotatePhotoBtn: $('rotatePhotoBtn'),
      ocrAgainBtn: $('ocrAgainBtn'), removePhotoBtn: $('removePhotoBtn'), photoArea: $('photoArea'),
      problemText: $('problemText'), textCount: $('textCount'), clearTextBtn: $('clearTextBtn'),
      textField: $('textField'), toggleTextBtn: $('toggleTextBtn'),
      explanationsToggle: $('explanationsToggle'), setShowText: $('setShowText'),
      setExplanations: $('setExplanations'), setAutoSolve: $('setAutoSolve'),
      modeHint: $('modeHint'), solveBtn: $('solveBtn'), solveBtnLabel: $('solveBtnLabel'),
      modelMini: $('modelMini'), modelMiniDot: $('modelMiniDot'), modelMiniText: $('modelMiniText'),
      resultPanel: $('resultPanel'), resultMeta: $('resultMeta'), resultBody: $('resultBody'),
      historyList: $('historyList'), historyEmpty: $('historyEmpty'), clearHistoryBtn: $('clearHistoryBtn'), historyBadge: $('historyBadge'),
      modelStatusTitle: $('modelStatusTitle'), modelStatusText: $('modelStatusText'),
      modelProgress: $('modelProgress'), modelProgressBar: $('modelProgressBar'), modelProgressLabel: $('modelProgressLabel'),
      modelActions: $('modelActions'), modelOptions: $('modelOptions'),
      modelFileInput: $('modelFileInput'), modelFileBtn: $('modelFileBtn'), modelBadge: $('modelBadge')
    };

    state.history = loadHistory();
    state.settings = loadSettings();
    var checked = document.querySelector('input[name="solveMode"]:checked');
    setMode(checked ? checked.value : 'auto');
    syncSettingsUI();
    updateTextCount();
    updateNetBadge();
    updateHistoryBadge();
    renderHistory();
    resetResult();
    switchView(location.hash === '#model' ? 'model' : (location.hash === '#history' ? 'history' : (location.hash === '#settings' ? 'settings' : 'solve')));
    bindEvents();
    initAI();

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function (err) {
          if (window.console) console.warn('Service Worker:', err);
        });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
