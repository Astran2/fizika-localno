/* ФизЛокал — локальная нейросеть в браузере (wllama 4.1.0 + GGUF Qwen3) */
(function (global) {
  'use strict';

  var MODELS = [
    {
      id: 'qwen3-1.7b',
      name: 'Qwen3 1.7B',
      quant: 'Q4_K_M',
      sizeBytes: 1107409472,
      sizeLabel: '≈ 1,1 ГБ',
      url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
      tag: 'Рекомендуется',
      tagClass: '',
      description: 'Точнее. Для телефонов с 6+ ГБ ОЗУ.',
      license: 'Apache-2.0'
    },
    {
      id: 'qwen3-0.6b',
      name: 'Qwen3 0.6B',
      quant: 'Q4_K_M',
      sizeBytes: 396705472,
      sizeLabel: '≈ 0,4 ГБ',
      url: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
      tag: 'Компактная',
      tagClass: 'alt',
      description: 'Быстрее и легче. Для 3–4 ГБ ОЗУ.',
      license: 'Apache-2.0'
    }
  ];

  var DEFAULT_MODEL_ID = 'qwen3-0.6b';
  var STORAGE_KEY = 'fizlokal_model_id_v1';
  var N_CTX = 1280;
  var BASE = document.baseURI;
  var PATHS = {
    default: new URL('./vendor/llm/wllama.wasm', BASE).href
  };
  var COMPAT_WASM = new URL('./vendor/llm/wllama-compat.wasm', BASE).href;

  var SYSTEM_PROMPT = [
    'Ты — внимательный репетитор по физике. Решай задачу пользователя по-русски, кратко, по шагам и без лишних рассуждений.',
    'Оформляй ответ строго тремя разделами: «## Дано», «## Решение», «## Ответ». Каждый заголовок пиши ровно один раз, с двумя решётками; не повторяй решётку (не пиши «### ###»).',
    'Все формулы записывай обычным текстом с юникод-символами: ·, ×, ÷, √( ), °, ², ³, Δ. Примеры: `Q = m · L`, `F = m · a`, `t = 20 °C`.',
    'Не используй LaTeX: никаких $, \\frac, \\text, \\cdot, \\left, \\right, фигурных скобок и знаков подчёркивания.',
    'В «Дано» перечисли величины с единицами и переведи их в СИ.',
    'В «Решение» напиши 1–3 короткие строки с формулами и подстановкой.',
    'В «Ответ» напиши итог с единицами измерения.',
    'Проверь размерности и арифметику. Не придумывай данные, которых нет в условии. Если текст не является задачей по физике или нечитаем, скажи об этом.'
  ].join('\n');

  var BRIEF_SYSTEM_PROMPT = [
    'Ты — репетитор по физике. Отвечай по-русски кратко, максимум 4 строки на задачу.',
    'Для каждой задачи обязательно выведи три раздела в таком порядке: «## Дано», «## Решение», «## Ответ». Каждый заголовок пиши ровно один раз, с двумя решётками; не повторяй решётку.',
    'В «Дано» перечисли величины с единицами и переведи их в СИ.',
    'В «Решение» напиши только 1–3 строки с формулами и подстановкой, каждую формулу в обратных кавычках, например: `F = m · a`. Без пояснений и лишних слов.',
    'Формулы — обычным текстом с юникод-символами (·, ×, ÷, √, °, ², ³, Δ). Не используй LaTeX: никаких $, \\frac, \\text, \\cdot, фигурных скобок и подчёркиваний.',
    'В «Ответ» напиши итог с единицами измерения.',
    'Если данных не хватает, коротко скажи об этом в «Ответ».'
  ].join('\n');
  var MULTI_SYSTEM_PROMPT = SYSTEM_PROMPT + '\n\nВ условии несколько пронумерованных задач. Реши ВСЕ задачи по порядку, ни одну не пропускай. Для каждой задачи выведи заголовок «## Задача N» (где N — номер задачи из условия), затем «## Дано», «## Решение» и «## Ответ». Все заголовки — с двумя решётками, ровно по одному разу.';
  var MULTI_BRIEF_SYSTEM_PROMPT = BRIEF_SYSTEM_PROMPT + '\n\nВ условии несколько пронумерованных задач. Реши ВСЕ задачи по порядку, кратко. Для каждой задачи выведи «## Задача N», затем «## Дано», «## Решение» (только формулы и подстановка, без пояснений) и «## Ответ». Все заголовки — с двумя решётками, ровно по одному разу.';

  var state = {
    supported: true,
    runtime: 'idle',
    selectedId: DEFAULT_MODEL_ID,
    loadedId: null,
    loadedName: '',
    source: null,
    cached: {},
    progress: null,
    stage: 'idle',
    error: '',
    nCtx: N_CTX
  };

  var listeners = [];
  var instance = null;
  var modulePromise = null;
  var initPromise = null;
  var activePromise = null;
  var controller = null;

  function noop() {}
  var quietLogger = {
    debug: noop,
    log: noop,
    warn: function () {
      if (global.console && console.warn) console.warn.apply(console, arguments);
    },
    error: function () {
      if (global.console && console.error) console.error.apply(console, arguments);
    }
  };

  function findModel(id) {
    for (var i = 0; i < MODELS.length; i++) {
      if (MODELS[i].id === id) return MODELS[i];
    }
    return null;
  }

  function emit() {
    var snapshot = getState();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](snapshot); } catch (err) { if (global.console) console.error(err); }
    }
  }

  function getState() {
    var selected = findModel(state.selectedId) || MODELS[0];
    var cached = {};
    for (var i = 0; i < MODELS.length; i++) cached[MODELS[i].id] = !!state.cached[MODELS[i].id];
    return {
      supported: state.supported,
      runtime: state.runtime,
      selectedId: state.selectedId,
      selectedModel: selected,
      loadedId: state.loadedId,
      loadedName: state.loadedName,
      source: state.source,
      cached: cached,
      progress: state.progress ? { loaded: state.progress.loaded, total: state.progress.total, ratio: state.progress.ratio } : null,
      stage: state.stage,
      error: state.error,
      nCtx: state.nCtx,
      models: MODELS.map(function (m) { return Object.assign({}, m); })
    };
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () {
      var idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  function saveSelected(id) {
    try { global.localStorage.setItem(STORAGE_KEY, id); } catch (err) { /* приватный режим */ }
  }

  function loadSavedSelected() {
    try {
      var saved = global.localStorage.getItem(STORAGE_KEY);
      if (saved && findModel(saved)) return saved;
    } catch (err) { /* нет доступа к localStorage */ }
    return null;
  }

  function aiError(code, message) {
    var err = new Error(message);
    err.code = code;
    err.userMessage = message;
    return err;
  }

  function friendlyLoadError(err) {
    var name = String(err && err.name || '');
    var msg = String(err && err.message || err || '');
    var low = msg.toLowerCase();
    if (/quota|storage|space|disk|no space/i.test(name + ' ' + low)) {
      return 'В браузере не хватает места для модели. Освободите около 1,1 ГБ (или выберите компактную 0.6B) и попробуйте снова.';
    }
    if (/webassembly|simd|exception handling|compatib/i.test(low)) {
      return 'Этот браузер не поддерживает WebAssembly-режим, нужный локальной нейросети. Обновите браузер или пользуйтесь режимом «По формулам».';
    }
    if (/out of memory|memory|oom|alloc|bad_alloc/i.test(name + ' ' + low)) {
      return 'Телефону не хватило памяти для этой модели. Попробуйте компактную Qwen3 0.6B или закройте лишние вкладки.';
    }
    if (/fetch|network|failed to load|load failed|err_internet|offline/i.test(low)) {
      return 'Не удалось скачать модель. Проверьте подключение к интернету и попробуйте снова — загрузка продолжится с сохранённого места.';
    }
    if (/version_mismatch|version/i.test(low)) {
      return 'Файлы движка модели не совпали по версии. Перезагрузите приложение.';
    }
    return 'Не удалось запустить модель: ' + (msg || 'неизвестная ошибка');
  }

  function friendlyInferenceError(err) {
    var msg = String(err && err.message || err || '');
    if (/out of memory|memory|oom|alloc/i.test(msg)) {
      return 'Во время решения закончилась память. Попробуйте компактную Qwen3 0.6B, сократите условие или закройте лишние вкладки.';
    }
    return 'Нейросеть не смогла завершить ответ: ' + (msg || 'неизвестная ошибка') + '. Попробуйте ещё раз или решите задачу по формулам.';
  }

  function loadModule() {
    if (!modulePromise) {
      modulePromise = import(new URL('./vendor/llm/wllama.js', BASE).href).catch(function (err) {
        modulePromise = null;
        throw aiError('module', 'Не удалось загрузить движок локальной нейросети. Проверьте, что приложение открыто по HTTPS или localhost и файлы vendor/llm на месте.');
      });
    }
    return modulePromise;
  }

  function ensureInstance() {
    if (instance) return Promise.resolve(instance);
    return loadModule().then(function (mod) {
      if (instance) return instance;
      var WllamaCtor = mod.Wllama || mod.default || global.Wllama;
      if (typeof WllamaCtor !== 'function') {
        throw aiError('module', 'Движок нейросети загрузился в неожиданном формате.');
      }
      var created = new WllamaCtor(PATHS, {
        suppressNativeLog: true,
        logger: quietLogger,
        parallelDownloads: 2
      });
      if (typeof created.setCompat === 'function') {
        try {
          created.setCompat({ wasm: COMPAT_WASM });
        } catch (err) {
          /* основная сборка всё равно останется доступной */
        }
      }
      instance = created;
      return created;
    });
  }

  async function isModelCached(inst, model) {
    try {
      var name = await inst.cacheManager.getNameFromURL(model.url);
      var meta = await inst.cacheManager.getMetadata(name);
      var size = await inst.cacheManager.getSize(name);
      if (!meta || !(size > 0)) return false;
      var expected = meta.originalSize || model.sizeBytes;
      return size === expected;
    } catch (err) {
      return false;
    }
  }

  async function refreshCache(inst) {
    var w = inst || await ensureInstance();
    for (var i = 0; i < MODELS.length; i++) {
      state.cached[MODELS[i].id] = await isModelCached(w, MODELS[i]);
    }
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async function () {
      var saved = loadSavedSelected();
      if (saved) state.selectedId = saved;
      try {
        var inst = await ensureInstance();
        await refreshCache(inst);
        state.supported = true;
        state.runtime = 'idle';
      } catch (err) {
        state.supported = false;
        state.runtime = 'error';
        state.error = err && err.userMessage ? err.userMessage : friendlyLoadError(err);
      }
      emit();
      return getState();
    })();
    return initPromise;
  }

  async function unloadInternal() {
    var inst = instance;
    instance = null;
    if (inst) {
      try { await inst.exit(); } catch (err) { /* уже выгружена */ }
    }
    state.loadedId = null;
    state.loadedName = '';
    state.source = null;
    state.runtime = state.supported ? 'idle' : 'error';
    state.stage = 'idle';
    state.progress = null;
    state.error = '';
    state.nCtx = N_CTX;
  }

  async function unload() {
    if (state.runtime === 'loading' || state.runtime === 'generating') return false;
    await unloadInternal();
    emit();
    return true;
  }

  function setSelected(id) {
    if (activePromise) return Promise.resolve();
    if (!findModel(id) || id === state.selectedId) return Promise.resolve();
    return (async function () {
      state.selectedId = id;
      saveSelected(id);
      if (state.loadedId && state.loadedId !== id) {
        await unloadInternal();
      }
      try {
        if (instance || state.supported) {
          var inst = await ensureInstance();
          state.cached[id] = await isModelCached(inst, findModel(id));
        }
      } catch (err) { /* оставляем прежнее значение */ }
      emit();
    })();
  }

  function loadModel(modelId) {
    var model = findModel(modelId);
    if (!model) return Promise.reject(aiError('unknown_model', 'Неизвестная модель.'));
    if (activePromise) return activePromise;
    if (state.loadedId === model.id && state.runtime === 'ready' && state.source === 'download') {
      return Promise.resolve();
    }
    if (!state.supported) {
      return Promise.reject(aiError('unsupported', state.error || 'Локальная нейросеть недоступна в этом браузере.'));
    }

    state.selectedId = model.id;
    saveSelected(model.id);
    state.runtime = 'loading';
    state.error = '';
    state.stage = 'preparing';
    state.progress = null;
    state.loadedId = null;
    state.loadedName = '';
    state.source = 'download';
    emit();

    activePromise = (async function () {
      var inst;
      try {
        if (instance) {
          try { await instance.exit(); } catch (err) { /* игнорируем */ }
          instance = null;
        }
        inst = await ensureInstance();
        var cached = await isModelCached(inst, model);
        state.cached[model.id] = cached;

        if (!cached && global.navigator && global.navigator.onLine === false) {
          throw aiError('offline', 'Нет подключения к интернету, а модель ещё не скачана. Включите интернет для первой загрузки или откройте готовый GGUF-файл.');
        }

        state.stage = cached ? 'load-cache' : 'download';
        emit();

        if (!cached && global.navigator && global.navigator.storage && typeof global.navigator.storage.persist === 'function') {
          try { global.navigator.storage.persist().catch(noop); } catch (err) { /* необязательно */ }
        }

        var lastEmit = 0;
        await inst.loadModelFromUrl(model.url, {
          useCache: true,
          n_ctx: N_CTX,
          n_threads: 1,
          n_gpu_layers: 0,
          connections: 4,
          progressCallback: function (info) {
            if (!info || !info.total) return;
            var ratio = Math.max(0, Math.min(1, info.loaded / info.total));
            state.progress = { loaded: info.loaded, total: info.total, ratio: ratio };
            if (cached || ratio >= 0.9999) state.stage = 'load-memory';
            var now = Date.now();
            if (now - lastEmit > 120 || ratio >= 1) {
              lastEmit = now;
              emit();
            }
          }
        });

        state.cached[model.id] = true;
        state.loadedId = model.id;
        state.loadedName = model.name + ' · ' + model.quant;
        state.source = 'download';
        state.runtime = 'ready';
        state.stage = 'ready';
        state.progress = null;
        state.error = '';
        state.nCtx = N_CTX;
        try {
          var ctxInfo = inst.getLoadedContextInfo();
          if (ctxInfo && ctxInfo.n_ctx) state.nCtx = ctxInfo.n_ctx;
        } catch (err) { /* необязательно */ }
        emit();
      } catch (err) {
        var userMessage = err && err.userMessage ? err.userMessage : friendlyLoadError(err);
        state.runtime = 'error';
        state.stage = 'idle';
        state.progress = null;
        state.loadedId = null;
        state.loadedName = '';
        state.error = userMessage;
        if (instance) {
          try { await instance.exit(); } catch (exitErr) { /* игнорируем */ }
          instance = null;
        }
        emit();
        var wrapped = new Error(userMessage);
        wrapped.code = err && err.code ? err.code : 'load_error';
        wrapped.userMessage = userMessage;
        throw wrapped;
      }
    })();

    activePromise.then(function () { activePromise = null; }, function () { activePromise = null; });
    return activePromise;
  }

  function loadFromFile(file) {
    if (!file) return Promise.reject(aiError('file', 'Файл модели не выбран.'));
    if (!/\.gguf$/i.test(file.name || '')) {
      return Promise.reject(aiError('file', 'Нужен файл модели с расширением .gguf.'));
    }
    if (file.size && file.size < 32 * 1024 * 1024) {
      return Promise.reject(aiError('file', 'Этот файл слишком мал для языковой модели. Проверьте, что GGUF-файл скачан полностью.'));
    }
    if (activePromise) return activePromise;
    if (!state.supported) {
      return Promise.reject(aiError('unsupported', state.error || 'Локальная нейросеть недоступна в этом браузере.'));
    }

    state.runtime = 'loading';
    state.error = '';
    state.stage = 'file-read';
    state.progress = null;
    state.loadedId = null;
    state.loadedName = '';
    state.source = 'file';
    emit();

    activePromise = (async function () {
      var inst;
      try {
        if (instance) {
          try { await instance.exit(); } catch (err) { /* игнорируем */ }
          instance = null;
        }
        inst = await ensureInstance();
        await inst.loadModel([file], {
          n_ctx: N_CTX,
          n_threads: 1,
          n_gpu_layers: 0
        });
        state.loadedId = 'custom';
        state.loadedName = file.name + ' · из файла';
        state.source = 'file';
        state.runtime = 'ready';
        state.stage = 'ready';
        state.progress = null;
        state.error = '';
        state.nCtx = N_CTX;
        try {
          var ctxInfo = inst.getLoadedContextInfo();
          if (ctxInfo && ctxInfo.n_ctx) state.nCtx = ctxInfo.n_ctx;
        } catch (err) { /* необязательно */ }
        emit();
      } catch (err) {
        state.runtime = 'error';
        state.stage = 'idle';
        state.progress = null;
        state.loadedId = null;
        state.loadedName = '';
        state.source = null;
        state.error = friendlyLoadError(err);
        if (instance) {
          try { await instance.exit(); } catch (exitErr) { /* игнорируем */ }
          instance = null;
        }
        emit();
        var wrapped = new Error(state.error);
        wrapped.code = 'load_error';
        wrapped.userMessage = state.error;
        throw wrapped;
      }
    })();

    activePromise.then(function () { activePromise = null; }, function () { activePromise = null; });
    return activePromise;
  }

  function cleanModelOutput(text) {
    var out = String(text || '');
    out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
    var closeIdx = out.lastIndexOf('</think>');
    if (closeIdx !== -1) out = out.slice(closeIdx + 8);
    out = out.replace(/^<think>[\s\S]*/i, '');
    out = out.replace(/^(#{1,6})[ \t]+\1[ \t]+/gm, '$1 ');
    out = out.replace(/^#{1,6}[ \t]*$/gm, '');
    out = out.replace(/^```(?:markdown|md)?\s*/i, '').replace(/\s*```$/i, '');
    out = out.replace(/\n{3,}/g, '\n\n');
    return out.trim();
  }

  async function generate(problemText, options) {
    options = options || {};
    var text = String(problemText || '').trim();
    if (!text) throw aiError('empty', 'Сначала введите условие задачи.');
    if (state.runtime !== 'ready' || !instance || !instance.isModelLoaded()) {
      throw aiError('not_ready', 'Локальная модель ещё не подключена. Скачайте и загрузите её на вкладке «Модель».');
    }
    if (controller) throw aiError('busy', 'Нейросеть уже решает другую задачу.');

    var userContent = 'Условие задачи:\n' + text;
    if (options.reference) {
      userContent += '\n\nДля самопроверки: предварительный точный расчёт по формулам дал ответ «' + options.reference + '». Сверься с ним, но если видишь ошибку — покажи правильное решение.';
    }
    if (options.multi) {
      userContent += '\n\nВ карточке несколько задач. Реши их все по порядку, сохрани номера задач и структуру «Дано → Решение → Ответ».';
    } else {
      userContent += options.brief ? '\n\nРеши кратко: Дано, формулы и Ответ.' : '\n\nРеши задачу по шагам и оформи ответ по структуре.';
    }

    controller = new AbortController();
    state.runtime = 'generating';
    state.stage = 'generating';
    emit();

    var full = '';
    var aborted = false;
    try {
      await instance.createChatCompletion({
        messages: [
          { role: 'system', content: options.multi ? (options.brief ? MULTI_BRIEF_SYSTEM_PROMPT : MULTI_SYSTEM_PROMPT) : (options.brief ? BRIEF_SYSTEM_PROMPT : SYSTEM_PROMPT) },
          { role: 'user', content: userContent }
        ],
        max_tokens: options.maxTokens || 700,
        temperature: 0.25,
        top_p: 0.9,
        top_k: 40,
        penalty_repeat: 1.05,
        chat_template_kwargs: { enable_thinking: false },
        abortSignal: controller.signal,
        stream: true,
        onData: function (chunk) {
          var piece = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta
            ? chunk.choices[0].delta.content
            : '';
          if (!piece) return;
          full += piece;
          if (typeof options.onToken === 'function') {
            try { options.onToken(piece); } catch (err) { /* интерфейс не должен ломать поток */ }
          }
        }
      });
    } catch (err) {
      var isAbort = controller && controller.signal.aborted;
      var errName = String(err && err.name || '');
      if (isAbort || errName === 'WllamaAbortError' || errName === 'AbortError') {
        aborted = true;
      } else {
        throw aiError('inference', friendlyInferenceError(err));
      }
    } finally {
      controller = null;
      if (instance && state.loadedId) {
        state.runtime = 'ready';
        state.stage = 'ready';
      }
      emit();
    }

    return { text: cleanModelOutput(full), aborted: aborted };
  }

  function stop() {
    if (controller) {
      try { controller.abort(); } catch (err) { /* уже остановлено */ }
    }
  }

  function canSolveNow() {
    return state.runtime === 'ready' && !!instance && instance.isModelLoaded();
  }

  global.LocalAI = {
    MODELS: MODELS,
    DEFAULT_MODEL_ID: DEFAULT_MODEL_ID,
    SYSTEM_PROMPT: SYSTEM_PROMPT,
    init: init,
    subscribe: subscribe,
    getState: getState,
    setSelected: setSelected,
    loadModel: loadModel,
    loadFromFile: loadFromFile,
    unload: unload,
    generate: generate,
    stop: stop,
    canSolveNow: canSolveNow,
    cleanModelOutput: cleanModelOutput
  };
})(typeof window !== 'undefined' ? window : globalThis);
