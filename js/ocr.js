/* ФизЛокал — офлайн-распознавание фото условия (Tesseract.js, локальные ассеты) */
(function (global) {
  'use strict';

  var base = document.baseURI;
  var PATHS = {
    workerPath: new URL('./vendor/tesseract/worker.min.js', base).href,
    corePath: new URL('./vendor/tesseract', base).href.replace(/\/$/, ''),
    langPath: new URL('./vendor/tesseract', base).href.replace(/\/$/, '')
  };

  var worker = null;
  var workerPromise = null;
  var progressHandler = null;

  function mapLogger(message) {
    if (!message || typeof progressHandler !== 'function') return;
    var status = String(message.status || '');
    var raw = typeof message.progress === 'number' ? Math.max(0, Math.min(1, message.progress)) : 0;
    var progress = 0.05;
    var label = 'Готовлю распознавание…';

    if (status.indexOf('recognizing text') !== -1) {
      progress = 0.86 + raw * 0.14;
      label = 'Распознаю текст…';
    } else if (status.indexOf('loading language') !== -1) {
      progress = 0.18 + raw * 0.56;
      label = 'Загружаю языковую модель OCR…';
    } else if (status.indexOf('initializing api') !== -1) {
      progress = 0.74 + raw * 0.12;
      label = 'Готовлю распознавание…';
    } else if (status.indexOf('loading tesseract core') !== -1) {
      progress = 0.03 + raw * 0.15;
      label = 'Запускаю OCR…';
    } else if (status.indexOf('initializing tesseract') !== -1) {
      progress = 0.1 + raw * 0.08;
      label = 'Запускаю OCR…';
    }

    try {
      progressHandler({ progress: progress, label: label, rawStatus: status });
    } catch (err) {
      /* обработчик интерфейса не должен ломать распознавание */
    }
  }

  function resetWorker() {
    var old = worker;
    worker = null;
    workerPromise = null;
    if (old && typeof old.terminate === 'function') {
      try { old.terminate(); } catch (err) { /* уже остановлен */ }
    }
  }

  function getWorker() {
    if (worker) return Promise.resolve(worker);
    if (workerPromise) return workerPromise;

    if (!global.Tesseract || typeof global.Tesseract.createWorker !== 'function') {
      return Promise.reject(new Error('Модуль распознавания текста не загрузился. Перезагрузите приложение.'));
    }

    workerPromise = global.Tesseract.createWorker('rus+eng', 1, {
      workerPath: PATHS.workerPath,
      corePath: PATHS.corePath,
      langPath: PATHS.langPath,
      logger: mapLogger,
      errorHandler: function (err) {
        if (global.console) console.warn('OCR worker:', err && err.message ? err.message : err);
      }
    }).then(function (created) {
      worker = created;
      return created;
    }).catch(function (err) {
      workerPromise = null;
      worker = null;
      throw err;
    });

    return workerPromise;
  }

  function loadSource(file) {
    if (typeof global.createImageBitmap === 'function') {
      return global.createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () {
        return loadWithImageElement(file);
      });
    }
    return loadWithImageElement(file);
  }

  function loadWithImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Не удалось открыть изображение. Попробуйте другой снимок.'));
      };
      img.src = url;
    });
  }

  function enhanceContrast(ctx, width, height) {
    var image;
    try {
      image = ctx.getImageData(0, 0, width, height);
    } catch (err) {
      return;
    }
    var data = image.data;
    var total = width * height;
    if (!total) return;

    var hist = new Uint32Array(256);
    var i;
    for (i = 0; i < data.length; i += 4) {
      var luma = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      hist[luma]++;
      data[i] = data[i + 1] = data[i + 2] = luma;
    }

    var lowTarget = total * 0.015;
    var highTarget = total * 0.985;
    var acc = 0;
    var low = 0;
    var high = 255;
    for (i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= lowTarget) { low = i; break; }
    }
    acc = 0;
    for (i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= highTarget) { high = i; break; }
    }

    if (high - low >= 24) {
      var span = high - low;
      var lut = new Uint8ClampedArray(256);
      for (i = 0; i < 256; i++) {
        var v = (i - low) * 255 / span;
        lut[i] = v < 0 ? 0 : (v > 255 ? 255 : v);
      }
      for (i = 0; i < data.length; i += 4) {
        var mapped = lut[data[i]];
        data[i] = data[i + 1] = data[i + 2] = mapped;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /**
   * Готовит снимок к OCR: уменьшает большие фото, поворачивает по EXIF,
   * переводит в контрастный ч/б и возвращает canvas + превью.
   */
  async function preprocessFile(file) {
    if (!file || !/^image\//.test(file.type || '')) {
      throw new Error('Это не изображение. Прикрепите фото в формате JPEG, PNG или WEBP.');
    }
    var source = await loadSource(file);
    var srcW = source.width || source.naturalWidth;
    var srcH = source.height || source.naturalHeight;
    if (!srcW || !srcH) {
      throw new Error('Не удалось определить размер изображения.');
    }

    var MAX_SIDE = 2000;
    var scale = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
    var width = Math.max(1, Math.round(srcW * scale));
    var height = Math.max(1, Math.round(srcH * scale));

    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
    if (typeof source.close === 'function') {
      try { source.close(); } catch (err) { /* необязательно */ }
    }

    enhanceContrast(ctx, width, height);

    return {
      canvas: canvas,
      preview: canvas.toDataURL('image/jpeg', 0.88),
      width: width,
      height: height,
      name: file.name || 'Фото условия'
    };
  }

  function rotateCanvas(source) {
    var canvas = document.createElement('canvas');
    canvas.width = source.height;
    canvas.height = source.width;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(source, 0, 0);
    return {
      canvas: canvas,
      preview: canvas.toDataURL('image/jpeg', 0.88),
      width: canvas.width,
      height: canvas.height
    };
  }

  function cleanText(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u00A0\u2007\u202F]/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *([,.;:!?])(?=\s|$)/g, '$1')
      .replace(/^[ \t]+|[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Распознаёт canvas. onEvent({progress: 0..1, label}) вызывается по мере работы.
   */
  async function recognizeCanvas(canvas, onEvent) {
    progressHandler = typeof onEvent === 'function' ? onEvent : null;
    try {
      var w = await getWorker();
      if (!w) throw new Error('OCR не инициализирован.');
      if (progressHandler) progressHandler({ progress: 0.03, label: 'Запускаю OCR…' });
      var result = await w.recognize(canvas);
      var text = cleanText(result && result.data ? result.data.text : '');
      if (progressHandler) progressHandler({ progress: 1, label: 'Текст распознан' });
      return { text: text };
    } catch (err) {
      resetWorker();
      throw err;
    } finally {
      progressHandler = null;
    }
  }

  function terminate() {
    resetWorker();
  }

  global.PhysicsOCR = {
    preprocessFile: preprocessFile,
    recognizeCanvas: recognizeCanvas,
    rotateCanvas: rotateCanvas,
    cleanText: cleanText,
    terminate: terminate
  };
})(typeof window !== 'undefined' ? window : globalThis);
