/*
 * PhysicsEngine — офлайн-решатель школьных задач по физике (vanilla JS, без зависимостей).
 * Работает как classic script в браузере (window.PhysicsEngine) и в Node (module.exports).
 * API: solve(text), topics(), parseNumber(str), formatNumber(x).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PhysicsEngine = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PI = Math.PI;
  var G_DEFAULT = 9.8;

  /* ======================= ЧИСЛА ======================= */
  var SUP = {'⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+'};
  var SUB = {'₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9'};

  function mapRun(s, re, map, prefix) {
    return s.replace(re, function (m) {
      var o = '';
      for (var i = 0; i < m.length; i++) o += map[m.charAt(i)];
      return prefix + o;
    });
  }
  function sups(s) { return mapRun(s, /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, SUP, '^'); }
  function subs(s) { return mapRun(s, /[₀₁₂₃₄₅₆₇₈₉]+/g, SUB, ''); }

  function parseNumber(str) {
    if (typeof str === 'number') return isFinite(str) ? str : NaN;
    if (str === null || str === undefined) return NaN;
    var s = String(str).replace(/[\u00a0\u202f\u2009\u2007]/g, ' ');
    s = sups(s);
    s = s.replace(/\s+/g, '');
    s = s.replace(/[\u2212–—]/g, '-');
    s = s.replace(/,/g, '.').replace(/[·×xX*∙]/g, '*');
    var m = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\*?10\^([+-]?\d+)$/.exec(s);
    if (m) return parseFloat(m[1]) * Math.pow(10, parseInt(m[2], 10));
    m = /^([+-]?)10\^([+-]?\d+)$/.exec(s);
    if (m) return (m[1] === '-' ? -1 : 1) * Math.pow(10, parseInt(m[2], 10));
    m = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.exec(s);
    if (m) return parseFloat(s);
    return NaN;
  }

  function roundValue(x) {
    if (typeof x !== 'number' || !isFinite(x)) return x;
    if (x === 0) return 0;
    var ax = Math.abs(x);
    if (ax >= 1e12 || ax < 1e-9) return Number(x.toPrecision(8));
    return Number(x.toPrecision(8));
  }

  function formatNumber(x) {
    if (typeof x !== 'number' || !isFinite(x)) return '—';
    if (x === 0) return '0';
    var ax = Math.abs(x);
    if (ax >= 1e7 || ax < 1e-4) {
      var e = Math.floor(Math.log10(ax));
      var m = parseFloat((x / Math.pow(10, e)).toPrecision(4));
      if (Math.abs(m) >= 10) { m = m / 10; e += 1; }
      if (m === 1) return '10^' + e;
      if (m === -1) return '-10^' + e;
      return String(m).replace('.', ',') + '·10^' + e;
    }
    var r = parseFloat(x.toPrecision(6));
    var s = String(r);
    if (s.indexOf('e') >= 0) s = r.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('.', ',');
  }

  /* ======================= ЕДИНИЦЫ ======================= */
  function U(dim, k, si) { return {dim: dim, k: k, si: si}; }
  var UNITS = {
    'кг': U('mass', 1, 'кг'), 'г': U('mass', 0.001, 'кг'), 'мг': U('mass', 1e-6, 'кг'), 'т': U('mass', 1000, 'кг'),
    'м': U('length', 1, 'м'), 'км': U('length', 1000, 'м'), 'см': U('length', 0.01, 'м'), 'мм': U('length', 0.001, 'м'), 'дм': U('length', 0.1, 'м'), 'мкм': U('length', 1e-6, 'м'),
    'с': U('time', 1, 'с'), 'мс': U('time', 0.001, 'с'), 'мин': U('time', 60, 'с'), 'ч': U('time', 3600, 'с'),
    'м/с': U('velocity', 1, 'м/с'), 'км/ч': U('velocity', 1000 / 3600, 'м/с'), 'км/с': U('velocity', 1000, 'м/с'), 'см/с': U('velocity', 0.01, 'м/с'), 'м/мин': U('velocity', 1 / 60, 'м/с'), 'м/ч': U('velocity', 1 / 3600, 'м/с'),
    'м/с^2': U('acceleration', 1, 'м/с²'), 'см/с^2': U('acceleration', 0.01, 'м/с²'),
    'Н': U('force', 1, 'Н'), 'кН': U('force', 1000, 'Н'), 'МН': U('force', 1e6, 'Н'), 'мН': U('force', 0.001, 'Н'),
    'Дж': U('energy', 1, 'Дж'), 'кДж': U('energy', 1000, 'Дж'), 'МДж': U('energy', 1e6, 'Дж'), 'мДж': U('energy', 0.001, 'Дж'),
    'Вт': U('power', 1, 'Вт'), 'кВт': U('power', 1000, 'Вт'), 'МВт': U('power', 1e6, 'Вт'), 'мВт': U('power', 0.001, 'Вт'),
    'Па': U('pressure', 1, 'Па'), 'кПа': U('pressure', 1000, 'Па'), 'МПа': U('pressure', 1e6, 'Па'), 'гПа': U('pressure', 100, 'Па'), 'мм рт. ст.': U('pressure', 133.322, 'Па'),
    'В': U('voltage', 1, 'В'), 'кВ': U('voltage', 1000, 'В'), 'мВ': U('voltage', 0.001, 'В'),
    'А': U('current', 1, 'А'), 'мА': U('current', 0.001, 'А'), 'кА': U('current', 1000, 'А'), 'мкА': U('current', 1e-6, 'А'),
    'Ом': U('resistance', 1, 'Ом'), 'кОм': U('resistance', 1000, 'Ом'), 'МОм': U('resistance', 1e6, 'Ом'), 'мОм': U('resistance', 0.001, 'Ом'),
    'Кл': U('charge', 1, 'Кл'), 'мкКл': U('charge', 1e-6, 'Кл'), 'нКл': U('charge', 1e-9, 'Кл'),
    'м^2': U('area', 1, 'м²'), 'см^2': U('area', 1e-4, 'м²'), 'мм^2': U('area', 1e-6, 'м²'), 'дм^2': U('area', 0.01, 'м²'), 'км^2': U('area', 1e6, 'м²'),
    'м^3': U('volume', 1, 'м³'), 'л': U('volume', 0.001, 'м³'), 'мл': U('volume', 1e-6, 'м³'), 'см^3': U('volume', 1e-6, 'м³'), 'дм^3': U('volume', 0.001, 'м³'),
    'кг/м^3': U('density', 1, 'кг/м³'), 'г/см^3': U('density', 1000, 'кг/м³'), 'кг/л': U('density', 1000, 'кг/м³'),
    'Гц': U('frequency', 1, 'Гц'), 'кГц': U('frequency', 1000, 'Гц'),
    'Н/м': U('stiffness', 1, 'Н/м'), 'кН/м': U('stiffness', 1000, 'Н/м'), 'Н/см': U('stiffness', 100, 'Н/м'),
    'дптр': U('opticalPower', 1, 'дптр'),
    '%': U('percent', 1, '%'),
    '°C': U('temperature', 1, '°C'),
    'Дж/(кг·°С)': U('specificHeat', 1, 'Дж/(кг·°С)'), 'кДж/(кг·°С)': U('specificHeat', 1000, 'Дж/(кг·°С)'),
    'Дж/кг': U('heatValue', 1, 'Дж/кг'), 'кДж/кг': U('heatValue', 1000, 'Дж/кг'), 'МДж/кг': U('heatValue', 1e6, 'Дж/кг'),
    'кг·м/с': U('impulse', 1, 'кг·м/с')
  };

  // ВНИМАНИЕ: порядок важен — составные единицы идут раньше простых (м/с раньше м).
  var UNIT_SRC = [
    ['кг\\s*[·*]\\s*м\\s*/\\s*с', 'кг·м/с'],
    ['кг\\s*/\\s*м(?:\\^\\s*3|3)', 'кг/м^3'],
    ['г\\s*/\\s*см(?:\\^\\s*3|3)', 'г/см^3'],
    ['кг\\s*/\\s*л', 'кг/л'],
    ['Дж\\s*/\\s*\\(?\\s*кг\\s*[·*]\\s*°?\\s*[CС]\\s*\\)?', 'Дж/(кг·°С)'],
    ['кДж\\s*/\\s*\\(?\\s*кг\\s*[·*]\\s*°?\\s*[CС]\\s*\\)?', 'кДж/(кг·°С)'],
    ['Дж\\s*/\\s*\\(?\\s*кг\\s*[·*]\\s*К\\s*\\)?', 'Дж/(кг·°С)'],
    ['МДж\\s*/\\s*кг', 'МДж/кг'],
    ['кДж\\s*/\\s*кг', 'кДж/кг'],
    ['Дж\\s*/\\s*кг', 'Дж/кг'],
    ['км\\s*/\\s*ч(?:ас)?', 'км/ч'],
    ['километр\[А-Яа-яЁёA-Za-z0-9_]*\\s+в\\s+час', 'км/ч'],
    ['км\\s+в\\s+час', 'км/ч'],
    ['км\\s*/\\s*с', 'км/с'],
    ['см\\s*/\\s*с(?:\\^\\s*2|2)', 'см/с^2'],
    ['м\\s*/\\s*с(?:\\^\\s*2|2)', 'м/с^2'],
    ['м\\s*/\\s*мин', 'м/мин'],
    ['м\\s*/\\s*ч', 'м/ч'],
    ['см\\s*/\\s*с', 'см/с'],
    ['м\\s*/\\s*с', 'м/с'],
    ['метр\[А-Яа-яЁёA-Za-z0-9_]*\\s+в\\s+секунду', 'м/с'],
    ['кН\\s*/\\s*м', 'кН/м'],
    ['Н\\s*/\\s*см', 'Н/см'],
    ['Н\\s*/\\s*м', 'Н/м'],
    ['км(?:\\^\\s*2|2)', 'км^2'],
    ['см(?:\\^\\s*2|2)', 'см^2'],
    ['мм(?:\\^\\s*2|2)', 'мм^2'],
    ['дм(?:\\^\\s*2|2)', 'дм^2'],
    ['м(?:\\^\\s*2|2)', 'м^2'],
    ['см(?:\\^\\s*3|3)', 'см^3'],
    ['дм(?:\\^\\s*3|3)', 'дм^3'],
    ['м(?:\\^\\s*3|3)', 'м^3'],
    ['мм\\s*рт\\.?\\s*ст\\.?', 'мм рт. ст.'],
    ['кН', 'кН'], ['МН', 'МН'], ['мН', 'мН'], ['килоньютон\[А-Яа-яЁёA-Za-z0-9_]*', 'кН'], ['ньютон\[А-Яа-яЁёA-Za-z0-9_]*', 'Н'], ['Н', 'Н'],
    ['МДж', 'МДж'], ['кДж', 'кДж'], ['мДж', 'мДж'], ['мегаджоул\[А-Яа-яЁёA-Za-z0-9_]*', 'МДж'], ['килоджоул\[А-Яа-яЁёA-Za-z0-9_]*', 'кДж'], ['джоул\[А-Яа-яЁёA-Za-z0-9_]*', 'Дж'], ['Дж', 'Дж'],
    ['МВт', 'МВт'], ['кВт', 'кВт'], ['мВт', 'мВт'], ['мегаватт\[А-Яа-яЁёA-Za-z0-9_]*', 'МВт'], ['киловатт\[А-Яа-яЁёA-Za-z0-9_]*', 'кВт'], ['ватт\[А-Яа-яЁёA-Za-z0-9_]*', 'Вт'], ['Вт', 'Вт'],
    ['МПа', 'МПа'], ['кПа', 'кПа'], ['гПа', 'гПа'], ['мегапаскал\[А-Яа-яЁёA-Za-z0-9_]*', 'МПа'], ['килопаскал\[А-Яа-яЁёA-Za-z0-9_]*', 'кПа'], ['паскал\[А-Яа-яЁёA-Za-z0-9_]*', 'Па'], ['Па', 'Па'],
    ['кВ', 'кВ'], ['мВ', 'мВ'], ['киловольт\[А-Яа-яЁёA-Za-z0-9_]*', 'кВ'], ['милливольт\[А-Яа-яЁёA-Za-z0-9_]*', 'мВ'], ['вольт\[А-Яа-яЁёA-Za-z0-9_]*', 'В'], ['В', 'В'],
    ['мкА', 'мкА'], ['кА', 'кА'], ['мА', 'мА'], ['миллиампер\[А-Яа-яЁёA-Za-z0-9_]*', 'мА'], ['килоампер\[А-Яа-яЁёA-Za-z0-9_]*', 'кА'], ['ампер\[А-Яа-яЁёA-Za-z0-9_]*', 'А'], ['А', 'А'],
    ['кОм', 'кОм'], ['МОм', 'МОм'], ['мОм', 'мОм'], ['килоом\[А-Яа-яЁёA-Za-z0-9_]*', 'кОм'], ['мегаом\[А-Яа-яЁёA-Za-z0-9_]*', 'МОм'], ['Ом', 'Ом'], ['ом(?:а|ов)?', 'Ом'],
    ['мкКл', 'мкКл'], ['нКл', 'нКл'], ['Кл', 'Кл'],
    ['кГц', 'кГц'], ['килогерц\[А-Яа-яЁёA-Za-z0-9_]*', 'кГц'], ['герц\[А-Яа-яЁёA-Za-z0-9_]*', 'Гц'], ['Гц', 'Гц'],
    ['килограмм\[А-Яа-яЁёA-Za-z0-9_]*', 'кг'], ['кг', 'кг'], ['миллиграмм\[А-Яа-яЁёA-Za-z0-9_]*', 'мг'], ['мг', 'мг'], ['грамм\[А-Яа-яЁёA-Za-z0-9_]*', 'г'], ['тонн\[А-Яа-яЁёA-Za-z0-9_]*', 'т'], ['т', 'т'], ['г', 'г'],
    ['километр\[А-Яа-яЁёA-Za-z0-9_]*', 'км'], ['км', 'км'], ['миллиметр\[А-Яа-яЁёA-Za-z0-9_]*', 'мм'], ['сантиметр\[А-Яа-яЁёA-Za-z0-9_]*', 'см'], ['дециметр\[А-Яа-яЁёA-Za-z0-9_]*', 'дм'], ['метр\[А-Яа-яЁёA-Za-z0-9_]*', 'м'], ['мкм', 'мкм'], ['см', 'см'], ['мм', 'мм'], ['дм', 'дм'], ['м', 'м'],
    ['миллисекунд\[А-Яа-яЁёA-Za-z0-9_]*', 'мс'], ['мс', 'мс'], ['секунд\[А-Яа-яЁёA-Za-z0-9_]*', 'с'], ['сек', 'с'], ['с', 'с'],
    ['минут\[А-Яа-яЁёA-Za-z0-9_]*', 'мин'], ['мин', 'мин'], ['час\[А-Яа-яЁёA-Za-z0-9_]*', 'ч'], ['ч', 'ч'],
    ['миллилитр\[А-Яа-яЁёA-Za-z0-9_]*', 'мл'], ['литр\[А-Яа-яЁёA-Za-z0-9_]*', 'л'], ['мл', 'мл'], ['л', 'л'],
    ['дптр', 'дптр'],
    ['%', '%'], ['процент\[А-Яа-яЁёA-Za-z0-9_]*', '%'],
    ['°\\s*[CС]', '°C'], ['градус\[А-Яа-яЁёA-Za-z0-9_]*', '°C'],
    ['му', 'mu'], ['мю', 'mu']
  ];
  // псевдоединицы без размерности (коэффициент)
  UNITS['mu'] = U(null, 1, '');

  var UNIT_RES = [];
  (function () {
    var nb = '(?![А-Яа-яЁёA-Za-z0-9])';
    for (var i = 0; i < UNIT_SRC.length; i++) {
      UNIT_RES.push({re: new RegExp('^' + UNIT_SRC[i][0] + nb), key: UNIT_SRC[i][1]});
    }
  })();

  function matchUnitAt(text, pos) {
    var i = pos;
    while (i < text.length && text.charAt(i) === ' ') i++;
    var rest = text.slice(i, i + 44);
    for (var k = 0; k < UNIT_RES.length; k++) {
      var m = UNIT_RES[k].re.exec(rest);
      if (m) return {key: UNIT_RES[k].key, len: m[0].length, start: i};
    }
    return null;
  }

  /* ======================= ТАБЛИЧНЫЕ ДАННЫЕ ======================= */
  var C_TABLE = [
    [/морск[А-Яа-яЁёA-Za-z0-9_]*\s+вод/, 4200, 'морской воды'], [/вод/, 4200, 'воды'], [/л[её]д|льд/, 2100, 'льда'], [/алюмин/, 920, 'алюминия'],
    [/желез/, 460, 'железа'], [/мед[иь]|медн/, 400, 'меди'], [/свинц/, 140, 'свинца'], [/керосин/, 2100, 'керосина'],
    [/спирт/, 2500, 'спирта'], [/масл/, 1700, 'масла'], [/кирпич/, 880, 'кирпича'], [/стал/, 500, 'стали'], [/чугун/, 540, 'чугуна'],
    [/стекл/, 840, 'стекла'], [/олов/, 230, 'олова'], [/цинк/, 400, 'цинка'], [/серебр/, 250, 'серебра'], [/золот/, 130, 'золота'],
    [/песок|песк/, 835, 'песка'], [/воздух/, 1000, 'воздуха'], [/бетон/, 880, 'бетона'], [/парафин/, 2200, 'парафина']
  ];
  var Q_TABLE = [
    [/бензин/, 46e6, 'бензина', '46 МДж/кг'], [/керосин/, 46e6, 'керосина', '46 МДж/кг'], [/спирт/, 29e6, 'спирта', '29 МДж/кг'],
    [/каменн[А-Яа-яЁёA-Za-z0-9_]*\s+угл|уголь|угл[яи]/, 29e6, 'каменного угля', '29 МДж/кг'], [/дров|дрова/, 10e6, 'сухих дров', '10 МДж/кг'],
    [/нефт/, 44e6, 'нефти', '44 МДж/кг'], [/торф/, 14e6, 'торфа', '14 МДж/кг'], [/природн[А-Яа-яЁёA-Za-z0-9_]*\s+газ|газ/, 44e6, 'природного газа', '44 МДж/кг'],
    [/порох/, 3.8e6, 'пороха', '3,8 МДж/кг'], [/антрацит/, 30e6, 'антрацита', '30 МДж/кг'], [/сланц/, 6e6, 'горючих сланцев', '6 МДж/кг']
  ];
  var RHO_TABLE = [
    [/морск[А-Яа-яЁёA-Za-z0-9_]*\s+вод/, 1030, 'морской воды'], [/вод/, 1000, 'воды'], [/керосин/, 800, 'керосина'], [/бензин/, 710, 'бензина'], [/спирт/, 800, 'спирта'],
    [/масл/, 900, 'масла'], [/нефт/, 800, 'нефти'], [/ртут/, 13600, 'ртути'], [/молок/, 1030, 'молока'], [/глицерин/, 1260, 'глицерина'],
    [/л[её]д|льд/, 900, 'льда'], [/алюмин/, 2700, 'алюминия'], [/желез|стал/, 7800, 'железа (стали)'], [/мед/, 8900, 'меди'], [/свинц/, 11300, 'свинца'],
    [/сосн|дерев/, 500, 'сосны (дерева)'], [/пробк/, 240, 'пробки'], [/стекл/, 2600, 'стекла'], [/гранит/, 2600, 'гранита'], [/бетон/, 2300, 'бетона'],
    [/кирпич/, 1800, 'кирпича'], [/парафин/, 900, 'парафина']
  ];
  function tableLookup(text, table) {
    for (var i = 0; i < table.length; i++) {
      if (table[i][0].test(text)) return {value: table[i][1], name: table[i][2], shown: table[i][3] || formatNumber(table[i][1]) + ' Дж/(кг·°С)'};
    }
    return null;
  }

  /* ======================= СЛОТЫ ======================= */
  var SLOT_INFO = {
    m: {dim: 'mass', si: 'кг', name: 'масса'}, m1: {dim: 'mass', si: 'кг', name: 'масса первого тела'}, m2: {dim: 'mass', si: 'кг', name: 'масса второго тела'},
    mfuel: {dim: 'mass', si: 'кг', name: 'масса топлива'},
    s: {dim: 'length', si: 'м', name: 'путь'}, h: {dim: 'length', si: 'м', name: 'высота'}, l: {dim: 'length', si: 'м', name: 'длина'},
    lambda: {dim: 'length', si: 'м', name: 'длина волны'}, Fopt: {dim: 'length', si: 'м', name: 'фокусное расстояние'},
    ddist: {dim: 'length', si: 'м', name: 'расстояние от предмета до линзы'}, fdist: {dim: 'length', si: 'м', name: 'расстояние от линзы до изображения'},
    hobj: {dim: 'length', si: 'м', name: 'высота предмета'}, Himg: {dim: 'length', si: 'м', name: 'высота изображения'},
    t: {dim: 'time', si: 'с', name: 'время'}, T: {dim: 'time', si: 'с', name: 'период'},
    v: {dim: 'velocity', si: 'м/с', name: 'скорость'}, v0: {dim: 'velocity', si: 'м/с', name: 'начальная скорость'},
    v1: {dim: 'velocity', si: 'м/с', name: 'скорость первого тела'}, v2: {dim: 'velocity', si: 'м/с', name: 'скорость второго тела'},
    a: {dim: 'acceleration', si: 'м/с²', name: 'ускорение'}, g: {dim: 'acceleration', si: 'м/с²', name: 'ускорение свободного падения'},
    F: {dim: 'force', si: 'Н', name: 'сила'}, F1: {dim: 'force', si: 'Н', name: 'первая сила'}, F2: {dim: 'force', si: 'Н', name: 'вторая сила'},
    Ffr: {dim: 'force', si: 'Н', name: 'сила трения'}, FA: {dim: 'force', si: 'Н', name: 'сила Архимеда'}, weight: {dim: 'force', si: 'Н', name: 'вес тела'},
    Nnorm: {dim: 'force', si: 'Н', name: 'сила нормальной реакции'}, mu: {dim: null, si: '', name: 'коэффициент трения'},
    work: {dim: 'energy', si: 'Дж', name: 'работа'}, Ap: {dim: 'energy', si: 'Дж', name: 'полезная работа'}, Az: {dim: 'energy', si: 'Дж', name: 'затраченная работа'},
    power: {dim: 'power', si: 'Вт', name: 'мощность'}, eta: {dim: 'percent', si: '%', name: 'КПД'},
    Ek: {dim: 'energy', si: 'Дж', name: 'кинетическая энергия'}, Ep: {dim: 'energy', si: 'Дж', name: 'потенциальная энергия'}, Egen: {dim: 'energy', si: 'Дж', name: 'энергия'},
    impulse: {dim: 'impulse', si: 'кг·м/с', name: 'импульс'}, rho: {dim: 'density', si: 'кг/м³', name: 'плотность'},
    rhoL: {dim: 'density', si: 'кг/м³', name: 'плотность жидкости'}, rhoBody: {dim: 'density', si: 'кг/м³', name: 'плотность тела'},
    V: {dim: 'volume', si: 'м³', name: 'объём'}, S: {dim: 'area', si: 'м²', name: 'площадь'}, pressure: {dim: 'pressure', si: 'Па', name: 'давление'},
    I: {dim: 'current', si: 'А', name: 'сила тока'}, U: {dim: 'voltage', si: 'В', name: 'напряжение'},
    R: {dim: 'resistance', si: 'Ом', name: 'сопротивление'}, R1: {dim: 'resistance', si: 'Ом', name: 'сопротивление R1'}, R2: {dim: 'resistance', si: 'Ом', name: 'сопротивление R2'},
    Rtot: {dim: 'resistance', si: 'Ом', name: 'общее сопротивление'},
    Q: {dim: 'energy', si: 'Дж', name: 'количество теплоты'}, Qp: {dim: 'energy', si: 'Дж', name: 'полезное количество теплоты'}, Qz: {dim: 'energy', si: 'Дж', name: 'затраченное количество теплоты'},
    c: {dim: 'specificHeat', si: 'Дж/(кг·°С)', name: 'удельная теплоёмкость'}, q: {dim: 'heatValue', si: 'Дж/кг', name: 'удельная теплота сгорания'},
    dt: {dim: 'temperature', si: '°C', name: 'изменение температуры'}, nu: {dim: 'frequency', si: 'Гц', name: 'частота'}, k: {dim: 'stiffness', si: 'Н/м', name: 'жёсткость пружины'},
    D: {dim: 'opticalPower', si: 'дптр', name: 'оптическая сила'}
  };

  var SYMBOLS = {
    'm': ['m'], 'm1': ['m1'], 'm2': ['m2'], 'mт': ['mfuel'], 's': ['s'], 'S': ['S'], 'h': ['h'], 'l': ['l'], 'L': ['lambda'],
    't': ['t'], 'T': ['T'], 'v': ['v'], 'v0': ['v0'], 'v1': ['v1'], 'v2': ['v2'], 'V': ['V'], 'a': ['a'],
    'F': ['F', 'Fopt'], 'F1': ['F1'], 'F2': ['F2'], 'Fтр': ['Ffr'], 'Fт': ['Ffr'], 'Fа': ['FA'], 'FA': ['FA'],
    'μ': ['mu'], 'µ': ['mu'], 'mu': ['mu'], 'A': ['work', 'I'], 'Aп': ['Ap'], 'Aз': ['Az'], 'N': ['power', 'Nnorm'], 'P': ['power'],
    'η': ['eta'], 'КПД': ['eta'], 'кпд': ['eta'], 'E': ['Egen'], 'Eк': ['Ek'], 'Ek': ['Ek'], 'Eп': ['Ep'], 'Ep': ['Ep'],
    'p': ['impulse', 'pressure'], 'ρ': ['rho'], 'ro': ['rho'], 'I': ['I'], 'U': ['U'], 'R': ['R'], 'R1': ['R1'], 'R2': ['R2'], 'Rобщ': ['Rtot'],
    'Q': ['Q'], 'Qп': ['Qp'], 'c': ['c'], 'q': ['q'], 'Δt': ['dt'], 'dt': ['dt'], 'λ': ['lambda'], 'ν': ['nu'], 'D': ['D'], 'd': ['ddist'], 'f': ['fdist'], 'H': ['Himg'], 'k': ['k'], 'g': ['g']
  };

  var AUTO = {
    mass: 'm', time: 't', acceleration: 'a', velocity: 'v', force: 'F', pressure: 'pressure', power: 'power',
    current: 'I', voltage: 'U', resistance: 'R', area: 'S', volume: 'V', density: 'rho', frequency: 'nu', stiffness: 'k',
    opticalPower: 'D', specificHeat: 'c', heatValue: 'q', percent: 'eta', impulse: 'impulse'
  };

  /* Правила «ключевое слово перед числом» -> слот. [слот, допустимые размерности, regex] */
  var CR = [
    ['m1', ['mass'], /перв[А-Яа-яЁёA-Za-z0-9_]*\s+(?:тел|шарик|шар|брусок|вагон|автомобил|машин|кубик|груз|предмет)[А-Яа-яЁёA-Za-z0-9_]*/i],
    ['m2', ['mass'], /втор[А-Яа-яЁёA-Za-z0-9_]*\s+(?:тел|шарик|шар|брусок|вагон|автомобил|машин|кубик|груз|предмет)[А-Яа-яЁёA-Za-z0-9_]*/i],
    ['mfuel', ['mass'], /(?:топлив|бензин|керосин|угл|дров|спирт|нефт|торф|порох|сжига|сожг|сгорел|сгора)/i],
    ['m', ['mass'], /(?:масс|вес)/i],
    ['T', ['time'], /(?:период|одного\s+колебан|полн[А-Яа-яЁёA-Za-z0-9_]*\s+колебан)/i],
    ['Himg', ['length'], /(?:высот[А-Яа-яЁёA-Za-z0-9_]*\s+изображени|изображени[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,15}высот)/i],
    ['hobj', ['length'], /(?:высот[А-Яа-яЁёA-Za-z0-9_]*\s+предмет|предмет[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,15}высот)/i],
    ['s', ['length'], /(?:путь|пут[иь]|расстоян|перемещени|пройд|пролет|пробег|проехал|прош[её]л|проходит|проедет)/i],
    ['h', ['length'], /(?:высот|глубин|уровн|поднят|подъ[её]м|падает\s+с|сбрасыва|падени)/i],
    ['l', ['length'], /(?:длин[А-Яа-яЁёA-Za-z0-9_]*\s+(?:нити|провод|маятник|стержн|труб|участк)|нити|маятник|подвес|стержн)/i],
    ['lambda', ['length'], /(?:длин[А-Яа-яЁёA-Za-z0-9_]*\s+волн|волн[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,15}длин|длиной|λ|лямбда)/i],
    ['Fopt', ['length'], /(?:фокусн|фокус)/i],
    ['fdist', ['length'], /(?:до\s+изображени|изображени[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,25}(?:получ|наход|на\s+расстоян)|экран[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,15}расстоян)/i],
    ['ddist', ['length'], /(?:до\s+предмет|предмет[А-Яа-яЁёA-Za-z0-9_]*[^,.;]{0,25}(?:наход|располож|помещ|удал|стоит|перед)|от\s+линзы\s+на\s+расстоян)/i],
    ['v0', ['velocity'], /(?:начальн|первоначальн|исходн[А-Яа-яЁёA-Za-z0-9_]*\s+скорост|v0(?![А-Яа-яЁёA-Za-z0-9_])|(?:^|\s)(?:от|с)\s*$)/i],
    ['v', ['velocity'], /(?:конечн|в\s+конце|после\s+(?:разгона|торможения|удара|столкновения)|до\s*$)/i],
    ['v', ['velocity'], /(?:скорост|быстрот)/i],
    ['FA', ['force'], /(?:архимед|выталкивающ)/i],
    ['Ffr', ['force'], /(?:сил[А-Яа-яЁёA-Za-z0-9_]*\s+трени|трени[яею]|Fтр|Fт(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['weight', ['force'], /(?:вес|сил[А-Яа-яЁёA-Za-z0-9_]*\s+тяжести)/i],
    ['Nnorm', ['force'], /(?:реакци[А-Яа-яЁёA-Za-z0-9_]*\s+опор|нормальн[А-Яа-яЁёA-Za-z0-9_]*\s+(?:давлени|реакци)|сил[А-Яа-яЁёA-Za-z0-9_]*\s+нормальн)/i],
    ['F', ['force'], /(?:сил|тяг|толка|приложен|тянет|тянут|давит|воздейств)/i],
    ['Ap', ['energy'], /(?:полезн[А-Яа-яЁёA-Za-z0-9_]*\s+работ|Aп(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Az', ['energy'], /(?:затраченн[А-Яа-яЁёA-Za-z0-9_]*\s+работ|полн[А-Яа-яЁёA-Za-z0-9_]*\s+работ|Aз(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Ek', ['energy'], /(?:кинетическ|Eк(?![А-Яа-яЁёA-Za-z0-9_])|Ek(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Ep', ['energy'], /(?:потенциальн|Eп(?![А-Яа-яЁёA-Za-z0-9_])|Ep(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Qp', ['energy'], /(?:полезн[А-Яа-яЁёA-Za-z0-9_]*\s+(?:количеств[А-Яа-яЁёA-Za-z0-9_]*\s+)?теплот|пошл[А-Яа-яЁёA-Za-z0-9_]*\s+на\s+нагре|Qп(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['work', ['energy'], /(?:работ|A(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Q', ['energy'], /(?:количеств[А-Яа-яЁёA-Za-z0-9_]*\s+теплот|теплот|выделил|поглощ|сообщени|переда[А-Яа-яЁёA-Za-z0-9_]*|Q(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Egen', ['energy'], /(?:энерги|E(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['power', ['power'], /(?:мощност|N(?![А-Яа-яЁёA-Za-z0-9_])|P(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['eta', ['percent', null], /(?:кпд|η|коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+полезн[А-Яа-яЁёA-Za-z0-9_]*\s+действ)/i],
    ['mu', [null], /(?:коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+трения|трени|μ|мю|mu(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['rhoL', ['density'], /(?:жидкост|вод[аыуеой]|водой|морск|керосин|бензин|спирт|масл|нефт|ртут|молок|глицерин)/i],
    ['rhoBody', ['density'], /(?:тел[аоуе]|тела|веществ|материал|детал|брус|шара|плава|льдин|кубик)/i],
    ['rho', ['density'], /(?:плотност|ρ|ro(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['V', ['volume'], /(?:объ[её]м|вместимост|V(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['S', ['area'], /(?:площад|сечени|опор|S(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['pressure', ['pressure'], /(?:давлени|p(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['I', ['current'], /(?:сил[А-Яа-яЁёA-Za-z0-9_]*\s+тока|ток|ампер|I(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['U', ['voltage'], /(?:напряжени|U(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['Rtot', ['resistance'], /(?:общ[А-Яа-яЁёA-Za-z0-9_]*\s+сопротивлени|суммарн)/i],
    ['R1', ['resistance'], /(?:перв[А-Яа-яЁёA-Za-z0-9_]*\s+(?:проводник|резистор|сопротивлени|участк|ламп)|сопротивлени[А-Яа-яЁёA-Za-z0-9_]*\s+перв|R1(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['R2', ['resistance'], /(?:втор[А-Яа-яЁёA-Za-z0-9_]*\s+(?:проводник|резистор|сопротивлени|участк|ламп)|сопротивлени[А-Яа-яЁёA-Za-z0-9_]*\s+втор|R2(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['R', ['resistance'], /(?:сопротивлени|резистор|проводник|ламп|участк|R(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['c', ['specificHeat', null], /(?:удельн[А-Яа-яЁёA-Za-z0-9_]*\s+тепло[её]мкост|тепло[её]мкост)/i],
    ['q', ['heatValue', null], /(?:удельн[А-Яа-яЁёA-Za-z0-9_]*\s+теплот[А-Яа-яЁёA-Za-z0-9_]*\s+сгорани|теплот[А-Яа-яЁёA-Za-z0-9_]*\s+сгорани)/i],
    ['nu', ['frequency', null], /(?:частот|ν|ню(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['k', ['stiffness', null], /(?:жёсткост|жесткост|k(?![А-Яа-яЁёA-Za-z0-9_]))/i],
    ['D', ['opticalPower'], /(?:оптическ[А-Яа-яЁёA-Za-z0-9_]*\s+сил|D(?![А-Яа-яЁёA-Za-z0-9_]))/i]
  ];

  /* ======================= ТЕКСТ, ТОКЕНЫ, КОНТЕКСТ ======================= */
  function normalizeText(text) {
    var s = String(text);
    s = s.replace(/\r\n?/g, '\n');
    s = s.replace(/[\u00a0\u202f\u2009\u2007]/g, ' ');
    s = sups(s);
    s = subs(s);
    s = s.replace(/[\u2212–—]/g, '-');
    s = s.replace(/[×∙•]/g, '·');
    s = s.replace(/[«»“”„]/g, '"');
    return s;
  }

  var NUM_SRC = '(?:\\d+(?:[.,]\\d+)?\\s*[·*]\\s*10\\s*\\^\\s*[+-]?\\d+|10\\s*\\^\\s*[+-]?\\d+|\\d+(?:[.,]\\d+)?[eE][+-]?\\d+|\\d+(?:[.,]\\d+)?|[.,]\\d+)';
  var NUM_AT = new RegExp('^' + NUM_SRC);
  var DELIMS = '.,;:!?\n()"';

  function clauseBefore(text, start) {
    var i = start;
    while (i > 0 && DELIMS.indexOf(text.charAt(i - 1)) < 0) i--;
    var s = text.slice(i, start);
    if (s.length > 70) s = s.slice(s.length - 70);
    return s;
  }

  function scanTokens(text) {
    var re = new RegExp(NUM_SRC, 'g'), out = [], m;
    while ((m = re.exec(text)) !== null) {
      var start = m.index, end = start + m[0].length;
      var prev = start > 0 ? text.charAt(start - 1) : '';
      if (/[А-Яа-яЁёA-Za-z0-9_^]/.test(prev)) { re.lastIndex = start + 1; continue; }
      var sign = 1;
      if (prev === '-') {
        var pp = start > 1 ? text.charAt(start - 2) : '';
        if (pp === '' || /[\s(,;:]/.test(pp)) sign = -1;
      }
      var val = parseNumber(m[0]);
      if (isNaN(val)) continue;
      val *= sign;
      var mu = matchUnitAt(text, end), unit = null, uend = end;
      if (mu) { var info = UNITS[mu.key]; if (info) { unit = {key: mu.key, dim: info.dim, k: info.k, si: info.si}; uend = mu.start + mu.len; if (text.charAt(uend) === ')') uend += 1; } }
      out.push({
        value: val, raw: m[0], start: start, end: uend, unit: unit,
        clauseBefore: clauseBefore(text, start),
        clauseAfter: text.slice(uend, Math.min(text.length, uend + 25))
      });
    }
    return out;
  }

  function scanSymbols(text) {
    var re = /(?:^|[^А-Яа-яЁёA-Za-z0-9_])(Δ\s*t|[A-Za-zА-Яа-яЁёρλμηπνΔ][A-Za-zА-Яа-яЁё0-9]*)\s*=\s*/g;
    var out = [], m;
    while ((m = re.exec(text)) !== null) {
      var name = m[1].replace(/\s+/g, '');
      var pos = m.index + m[0].length;
      var nm = NUM_AT.exec(text.slice(pos));
      if (!nm) continue;
      var val = parseNumber(nm[0]);
      if (isNaN(val)) continue;
      var afterNum = pos + nm[0].length;
      var mu = matchUnitAt(text, afterNum), unit = null, uend = afterNum;
      if (mu) { var info = UNITS[mu.key]; if (info) { unit = {key: mu.key, dim: info.dim, k: info.k, si: info.si}; uend = mu.start + mu.len; if (text.charAt(uend) === ')') uend += 1; } }
      out.push({name: name, value: val, raw: nm[0], unit: unit, start: m.index, end: uend});
      re.lastIndex = Math.max(re.lastIndex, uend);
    }
    return out;
  }

  var FIND_RE = /(?:найти|найдите|определить|определите|вычислить|вычислите|рассчитать|рассчитайте|узнать|узнайте|чему\s+равн[А-Яа-яЁёA-Za-z0-9_]*|каков[А-Яа-яЁёA-Za-z0-9_]*|какую|какое|какой|какие|каком|каким|каких|сколько|как\s+велик[А-Яа-яЁёA-Za-z0-9_]*|с\s+какой|с\s+каким|за\s+какое|за\s+какой|на\s+какое|на\s+сколько|на\s+какой)/i;

  function extractFindZone(text) {
    var m = FIND_RE.exec(text);
    if (m) return text.slice(m.index);
    var parts = text.split(/[.!?\n]+/), last = '';
    for (var i = 0; i < parts.length; i++) { if (parts[i].trim()) last = parts[i].trim(); }
    return last || text;
  }

  function extractG(text) {
    var m = /g\s*[=≈]\s*(9[.,]8|9[.,]81|10)(?![0-9])/.exec(text);
    if (m) { var v = parseNumber(m[1]); if (v === 10 || v === 9.8 || v === 9.81) return v; }
    return G_DEFAULT;
  }

  function makeQty(rawVal, unit, info, fromSymbol) {
    var k = unit ? unit.k : 1;
    var v = rawVal * k;
    var si = unit ? unit.si : (info ? info.si : '');
    if (info && info.dim === 'percent' && !unit && Math.abs(v) <= 1) v = v * 100;
    var isPct = !!(info && info.dim === 'percent' && !unit);
    return {
      v: v, raw: rawVal, rawUnit: unit ? unit.key : '', si: si,
      converted: !!(unit && Math.abs(k - 1) > 1e-12),
      assumedSI: !unit && !!(info && info.dim) && !isPct,
      fromSymbol: !!fromSymbol,
      dim: info ? info.dim : null,
      pct: isPct
    };
  }

  function put(slots, slot, qty) {
    if (!slot) return;
    var ex = slots[slot];
    if (!ex) { slots[slot] = qty; return; }
    if (Math.abs(ex.v - qty.v) > 1e-9 * Math.max(1, Math.abs(ex.v), Math.abs(qty.v))) ex.conflict = true;
  }

  function findRuleSlot(clause, dim) {
    for (var i = 0; i < CR.length; i++) {
      var dims = CR[i][1];
      if (dims.indexOf(dim) < 0) continue;
      if (CR[i][2].test(clause)) return CR[i][0];
    }
    return null;
  }

  function buildContext(input) {
    var text = normalizeText(input);
    var ctx = {text: text, tokens: scanTokens(text), findZone: extractFindZone(text), slots: {}, temps: [], byDim: {}};
    ctx.g = extractG(text);
    var tokens = ctx.tokens, i, j;
    for (i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      var dim = tk.unit ? tk.unit.dim : null;
      if (!ctx.byDim[dim || 'none']) ctx.byDim[dim || 'none'] = [];
      ctx.byDim[dim || 'none'].push(tk);
      if (dim === 'temperature') { ctx.temps.push({v: tk.value, raw: tk.value, rawUnit: tk.unit ? tk.unit.key : '°C', si: '°C', converted: !!(tk.unit && Math.abs(tk.unit.k - 1) > 1e-12), clause: tk.clauseBefore, after: tk.clauseAfter, kind: 'token'}); continue; }
      if (dim === null && tk.unit) { tk.sliceOnly = true; continue; }
      var slot = findRuleSlot(tk.clauseBefore, dim);
      if (!slot && dim) slot = AUTO[dim] || null;
      if (!slot) { tk.unassigned = true; continue; }
      var info = SLOT_INFO[slot];
      var q = makeQty(tk.value, tk.unit, info, false);
      if (slot === 'm' && ctx.slots.m && !ctx.slots.m2 && Math.abs(ctx.slots.m.v - q.v) > 1e-9 * Math.max(1, Math.abs(ctx.slots.m.v))) {
        put(ctx.slots, 'm2', q);
        tk.slot = 'm2';
        continue;
      }
      if (slot === 'v' && ctx.slots.v && !ctx.slots.v2 && Math.abs(ctx.slots.v.v - q.v) > 1e-9 * Math.max(1, Math.abs(ctx.slots.v.v))) {
        put(ctx.slots, 'v2', q);
        tk.slot = 'v2';
        continue;
      }
      put(ctx.slots, slot, q);
      tk.slot = slot;
    }
    var syms = scanSymbols(text);
    for (j = 0; j < syms.length; j++) {
      var sy = syms[j];
      var cands = SYMBOLS[sy.name];
      if (!cands) {
        var ln = sy.name.toLowerCase();
        if (ln === 'кпд' || ln === 'eta' || ln === 'η') cands = ['eta'];
        else if (ln === 'mu' || ln === 'мю' || ln === 'μ') cands = ['mu'];
        else continue;
      }
      if (sy.unit && sy.unit.dim === 'temperature' && sy.name !== 'Δt' && sy.name !== 'dt') {
        ctx.temps.push({v: sy.value * sy.unit.k, raw: sy.value, rawUnit: sy.unit.key, kind: 'symbol'});
        continue;
      }
      var chosen = null, c;
      if (sy.unit) {
        for (c = 0; c < cands.length; c++) { var ci = SLOT_INFO[cands[c]]; if (ci && ci.dim === sy.unit.dim) { chosen = cands[c]; break; } }
        if (!chosen) continue;
      } else chosen = cands[0];
      var sinfo = SLOT_INFO[chosen];
      var sq = makeQty(sy.value, sy.unit, sinfo, true);
      put(ctx.slots, chosen, sq);
    }
    return ctx;
  }

  function dtQty(val, how) {
    return {v: val, raw: val, rawUnit: '°C', si: '°C', converted: false, assumedSI: false, dim: 'temperature', how: how || ''};
  }
  function extractDeltaT(ctx) {
    var ts = ctx.temps, i, t, cl, deltas = [], finals = [], initials = [];
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (t.kind === 'symbol') { initials.push(t); continue; }
      cl = (t.clause || '').toLowerCase();
      if (/(?:^|\s)на\s*$/.test(cl)) deltas.push(t);
      else if (/(?:^|\s)до\s*$/.test(cl)) finals.push(t);
      else initials.push(t);
    }
    if (deltas.length === 1) return dtQty(deltas[0].v, 'на ' + formatNumber(deltas[0].v) + ' °C');
    var reFromTo = new RegExp('(?:от|с)\\s+(' + NUM_SRC + ')\\s*(?:°\\s*[CС]|градус\[А-Яа-яЁёA-Za-z0-9_]*)?\\s+до\\s+(' + NUM_SRC + ')');
    var m = reFromTo.exec(ctx.text);
    if (m) { var a = parseNumber(m[1]), b = parseNumber(m[2]); if (!isNaN(a) && !isNaN(b)) return dtQty(Math.abs(b - a), 'от ' + formatNumber(a) + ' до ' + formatNumber(b) + ' °C'); }
    if (finals.length === 1 && initials.length === 1) return dtQty(Math.abs(finals[0].v - initials[0].v), 'от ' + formatNumber(initials[0].v) + ' до ' + formatNumber(finals[0].v) + ' °C');
    if (finals.length === 0 && initials.length === 2) return dtQty(Math.abs(initials[1].v - initials[0].v), '');
    if (initials.length === 1 && finals.length === 0) return null;
    return null;
  }

  /* ======================= ОБЩИЕ ХЕЛПЕРЫ РЕШЕНИЙ ======================= */
  function fail(reason) { return {ok: false, reason: reason}; }
  function st(title, text, formula) { var o = {title: title, text: text}; if (formula) o.formula = formula; return o; }
  function fmt(x) { return formatNumber(x); }
  function chain(lhs, nums, val, unit) { return lhs + ' = ' + nums + ' = ' + fmt(val) + (unit ? ' ' + unit : ''); }
  function lack(pairs) {
    var m = [];
    for (var i = 0; i < pairs.length; i++) if (!pairs[i][1]) m.push(pairs[i][0]);
    return m.length ? ('Не хватает данных: ' + m.join(', ') + '.') : '';
  }
  function conflict(ctx, slots) {
    for (var i = 0; i < slots.length; i++) {
      var q = ctx.slots[slots[i]];
      if (q && q.conflict) return fail('В условии указаны разные значения для величины «' + (SLOT_INFO[slots[i]] ? SLOT_INFO[slots[i]].name : slots[i]) + '». Нужно уточнение.');
    }
    return null;
  }
  function collectGiven(list) {
    var given = [], conv = [], notes = [], i, it, q;
    for (i = 0; i < list.length; i++) {
      it = list[i]; q = it[2];
      if (!q) continue;
      given.push({label: it[1] + ' (' + it[0] + ')', value: roundValue(q.v), unit: q.si});
      if (q.converted) conv.push(fmt(q.raw) + ' ' + q.rawUnit + ' = ' + fmt(q.v) + ' ' + q.si);
      if (q.assumedSI) notes.push('Единицы для величины «' + it[1] + '» не указаны — принято значение в СИ: ' + fmt(q.v) + ' ' + q.si + '.');
    }
    return {given: given, conv: conv, notes: notes};
  }
  function build(id, topic, title, used, target, formulas, steps, value, unit, notes) {
    var g = collectGiven(used || []);
    var all = [];
    if (g.conv.length) all.push(st('Перевод единиц в СИ', 'Переведём исходные величины в единицы СИ.', g.conv.join('; ')));
    all = all.concat(steps);
    var ns = g.notes.concat(notes || []);
    if (Math.abs(value) === 0) value = 0;
    return {
      ok: true, id: id, topic: topic, title: title, given: g.given,
      find: [{label: target.label, symbol: target.symbol, unit: target.unit}],
      formulas: formulas, steps: all,
      answer: {value: roundValue(value), text: fmt(value) + (unit ? ' ' + unit : ''), unit: unit || ''},
      notes: ns
    };
  }
  function oneStep(id, topic, title, used, target, expl, fsym, subst, val, unit, notes) {
    return build(id, topic, title, used, target, [fsym], [
      st('Анализ и формула', expl, fsym),
      st('Подстановка и расчёт', 'Подставим числовые значения.', subst)
    ], val, unit, notes);
  }
  function singleLength(ctx) {
    var arr = ctx.byDim.length || [], rest = [], i;
    for (i = 0; i < arr.length; i++) if (!arr[i].slot) rest.push(arr[i]);
    if (rest.length !== 1) return null;
    var tk = rest[0];
    return makeQty(tk.value, tk.unit, SLOT_INFO.s, false);
  }

  /* ======================= ТЕМЫ ======================= */
  var TOPIC_UNIFORM = 'Равномерное прямолинейное движение';
  var TOPIC_ACCEL = 'Равноускоренное движение';
  var TOPIC_NEWTON = 'Второй закон Ньютона';
  var TOPIC_FRICTION = 'Сила трения';
  var TOPIC_WORKPOWER = 'Работа, мощность и КПД';
  var TOPIC_ENERGY = 'Кинетическая и потенциальная энергия';
  var TOPIC_IMPULSE = 'Импульс. Закон сохранения импульса';
  var TOPIC_DENSITY = 'Плотность вещества';
  var TOPIC_PRESS = 'Давление твёрдого тела';
  var TOPIC_HYDRO = 'Гидростатическое давление';
  var TOPIC_ARCH = 'Сила Архимеда';
  var TOPIC_OHM = 'Закон Ома для участка цепи';
  var TOPIC_CIRCUIT = 'Соединение проводников';
  var TOPIC_CURWORK = 'Работа и мощность электрического тока';
  var TOPIC_HEAT = 'Количество теплоты при нагревании и охлаждении';
  var TOPIC_FUEL = 'Энергия сгорания топлива';
  var TOPIC_HEATER = 'КПД нагревателя';
  var TOPIC_WAVE = 'Скорость и длина волны';
  var TOPIC_OSC = 'Механические колебания';
  var TOPIC_LENS = 'Тонкая линза';

  /* ---------- равномерное движение ---------- */
  var H_UNIFORM = {
    id: 'uniform',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/равномерн[А-Яа-яЁёA-Za-z0-9_]*\s+(?:прямолинейн[А-Яа-яЁёA-Za-z0-9_]*\s+)?движени|равномерно\s+(?:движется|едет|плыв[её]т|летит|ид[её]т|катится|поднимается|опускается|распространяется)/i.test(t)) s += 5;
      else if (/равномерн/i.test(t)) s += 1;
      if (/(?:какой|какое|какую)\s+(?:путь|расстоян)|за\s+какое\s+время|с\s+какой\s+скоростью/i.test(t)) s += 3;
      if (/скорост/i.test(t) && /(?:путь|расстоян|время)/i.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'v', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v(?![А-Яа-яЁёA-Za-z0-9_])|скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'скорость', symbol: 'v', unit: 'м/с'},
      {id: 's', re: /(?<![А-Яа-яЁёA-Za-z0-9_])s(?![А-Яа-яЁёA-Za-z0-9_])|(?:путь|пут[иь]|расстоян[А-Яа-яЁёA-Za-z0-9_]*|перемещени[А-Яа-яЁёA-Za-z0-9_]*|пройд[А-Яа-яЁёA-Za-z0-9_]*|проед[А-Яа-яЁёA-Za-z0-9_]*|пролет[А-Яа-яЁёA-Za-z0-9_]*|пробег[А-Яа-яЁёA-Za-z0-9_]*)/i, label: 'путь', symbol: 's', unit: 'м'},
      {id: 't', re: /(?<![А-Яа-яЁёA-Za-z0-9_])t(?![А-Яа-яЁёA-Za-z0-9_])|(?:время|длительн[А-Яа-яЁёA-Za-z0-9_]*|за\s+какое|через\s+сколько)/i, label: 'время', symbol: 't', unit: 'с'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['v', 's', 'l', 'h', 't']); if (cf) return cf;
      if (!target) return fail('Равномерное движение распознано, но не указано, что нужно найти (скорость, путь или время).');
      var v = q.v, s = q.s || q.l || q.h || singleLength(ctx), t = q.t, val;
      if (target.id === 'v') {
        if (!s || !t) return fail('Для скорости при равномерном движении нужны путь и время. ' + lack([['путь s', !!s], ['время t', !!t]]));
        if (t.v === 0) return fail('Время равно нулю — скорость определить нельзя.');
        val = s.v / t.v;
        return oneStep('uniform-v', TOPIC_UNIFORM, 'Равномерное движение: находим скорость', [['s', 'путь', s], ['t', 'время', t]], target,
          'При равномерном движении скорость постоянна и равна отношению пути ко времени.', 'v = s / t',
          chain('v = s / t', fmt(s.v) + ' / ' + fmt(t.v), val, 'м/с'), val, 'м/с');
      }
      if (target.id === 's') {
        if (!v || !t) return fail('Для пути при равномерном движении нужны скорость и время. ' + lack([['скорость v', !!v], ['время t', !!t]]));
        val = v.v * t.v;
        return oneStep('uniform-s', TOPIC_UNIFORM, 'Равномерное движение: находим путь', [['v', 'скорость', v], ['t', 'время', t]], target,
          'При равномерном движении путь равен произведению скорости на время.', 's = v · t',
          chain('s = v · t', fmt(v.v) + ' · ' + fmt(t.v), val, 'м'), val, 'м');
      }
      if (target.id === 't') {
        if (!v || !s) return fail('Для времени при равномерном движении нужны путь и скорость. ' + lack([['путь s', !!s], ['скорость v', !!v]]));
        if (v.v === 0) return fail('Скорость равна нулю — время движения определить нельзя.');
        val = s.v / v.v;
        return oneStep('uniform-t', TOPIC_UNIFORM, 'Равномерное движение: находим время', [['s', 'путь', s], ['v', 'скорость', v]], target,
          'Время равно отношению пути к скорости.', 't = s / v',
          chain('t = s / v', fmt(s.v) + ' / ' + fmt(v.v), val, 'с'), val, 'с');
      }
      return fail('Не удалось определить, что нужно найти в задаче на равномерное движение.');
    }
  };

  /* ---------- равноускоренное движение ---------- */
  var H_ACCEL = {
    id: 'accel',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/равноускор|равнозамедлен/i.test(t)) s += 6;
      if (/ускорени|ускоря|замедлен|тормозн|затормоз|начал[А-Яа-яЁёA-Za-z0-9_]*\s+тормозить|останов/i.test(t)) s += 3;
      if (/(?:начальн[А-Яа-яЁёA-Za-z0-9_]*|первоначальн[А-Яа-яЁёA-Za-z0-9_]*)\s+скорост/i.test(t)) s += 3;
      if (/свободн[А-Яа-яЁёA-Za-z0-9_]*\s+паден|падает\s+с\s+высот/i.test(t)) s += 4;
      if (/(?<![А-Яа-яЁёA-Za-z0-9_])v0\s*=|(?<![А-Яа-яЁёA-Za-z0-9_])a\s*=/.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'v0', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v0(?![А-Яа-яЁёA-Za-z0-9_])|начальн[А-Яа-яЁёA-Za-z0-9_]*\s+скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'начальная скорость', symbol: 'v0', unit: 'м/с'},
      {id: 'v', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v(?![А-Яа-яЁёA-Za-z0-9_])|скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'конечная скорость', symbol: 'v', unit: 'м/с'},
      {id: 's', re: /(?<![А-Яа-яЁёA-Za-z0-9_])s(?![А-Яа-яЁёA-Za-z0-9_])|(?:путь|пут[иь]|расстоян[А-Яа-яЁёA-Za-z0-9_]*|перемещени[А-Яа-яЁёA-Za-z0-9_]*|пройд[А-Яа-яЁёA-Za-z0-9_]*|тормозн[А-Яа-яЁёA-Za-z0-9_]*)/i, label: 'путь', symbol: 's', unit: 'м'},
      {id: 't', re: /(?<![А-Яа-яЁёA-Za-z0-9_])t(?![А-Яа-яЁёA-Za-z0-9_])|(?:время|длительн[А-Яа-яЁёA-Za-z0-9_]*|через\s+сколько|за\s+какое)/i, label: 'время', symbol: 't', unit: 'с'},
      {id: 'a', re: /(?<![А-Яа-яЁёA-Za-z0-9_])a(?![А-Яа-яЁёA-Za-z0-9_])|ускорени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'ускорение', symbol: 'a', unit: 'м/с²'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['v0', 'v', 'a', 's', 'h', 't']); if (cf) return cf;
      if (!target) return fail('Равноускоренное движение распознано, но не указано, что нужно найти (скорость, путь, время или ускорение).');
      var text = ctx.text, g = ctx.g, notes = [], i;
      var v0q = q.v0, vq = q.v, aq = q.a, sq = q.s || q.h || singleLength(ctx), tq = q.t;
      var V0 = v0q ? v0q.v : null, V = vq ? vq.v : null, A = aq ? aq.v : null, S = sq ? sq.v : null, T = tq ? tq.v : null;
      var used = [];
      if (v0q) used.push(['v0', 'начальная скорость', v0q]);
      if (vq) used.push(['v', 'скорость', vq]);
      if (aq) used.push(['a', 'ускорение', aq]);
      if (sq) used.push([sq === q.s ? 's' : (sq === q.h ? 'h' : 's'), sq === q.s ? 'путь' : (sq === q.h ? 'высота' : 'путь'), sq]);
      if (tq) used.push(['t', 'время', tq]);
      var rest = /из\s+состояния\s+покоя|трога(?:ется|ясь)\s+с\s+места|стартует|с\s+места(?<![А-Яа-яЁёA-Za-z0-9_])|без\s+начальн[А-Яа-яЁёA-Za-z0-9_]*\s+скорост/i.test(text);
      var freeFall = /свободн[А-Яа-яЁёA-Za-z0-9_]*\s+паден|свободно\s+падает|падает\s+(?:с\s+высоты|без\s+начальн)/i.test(text);
      var braking = /тормоз|останов|замедл|гасит\s+скорость/i.test(text);
      if (V0 === null && (rest || freeFall)) { V0 = 0; notes.push('Начальная скорость принята равной нулю: тело начинает движение из состояния покоя' + (freeFall ? ' (свободное падение)' : '') + '.'); }
      if (freeFall && A === null) { A = g; notes.push('При свободном падении ускорение равно g = ' + fmt(g) + ' м/с².'); }
      if (braking && V0 === null && V !== null && V > 0) { V0 = V; V = 0; if (A !== null && A > 0) A = -A; notes.push('При торможении начальная скорость равна данной скорости, а конечная скорость равна нулю.'); }
      else if (braking && V === 0 && A !== null && A > 0) A = -A;
      function done(id, title, expl, fsym, subst, val, unit) {
        return oneStep(id, TOPIC_ACCEL, title, used, target, expl, fsym, subst, val, unit, notes);
      }
      var x, disc, av;
      if (target.id === 'v') {
        if (V0 !== null && A !== null && T !== null) {
          V = V0 + A * T;
          return done('accel-v-at', 'Равноускоренное движение: скорость через время', 'Скорость в момент времени t при равноускоренном движении: v = v0 + a·t.', 'v = v0 + a·t',
            chain('v = v0 + a·t', fmt(V0) + ' + ' + fmt(A) + ' · ' + fmt(T), V, 'м/с'), V, 'м/с');
        }
        if (V0 !== null && A !== null && S !== null) {
          x = V0 * V0 + 2 * A * S;
          if (x < -1e-9) return fail('С такими данными конечная скорость не может быть найдена: подкоренное выражение v0² + 2·a·s отрицательно.');
          V = Math.sqrt(Math.max(0, x));
          return done('accel-v-as', 'Равноускоренное движение: скорость на пути s', 'Если время неизвестно, скорость находят через путь: v² − v0² = 2·a·s, откуда v = √(v0² + 2·a·s).', 'v = √(v0² + 2·a·s)',
            chain('v = √(v0² + 2·a·s)', '√(' + fmt(V0) + '² + 2 · ' + fmt(A) + ' · ' + fmt(S) + ')', V, 'м/с'), V, 'м/с');
        }
        if (V0 === null && A !== null && T !== null) return fail('Не указана начальная скорость v0. Если тело начинает движение из состояния покоя, напишите «из состояния покоя» или укажите v0 = 0.');
        return fail('Для нахождения скорости нужны начальная скорость, ускорение и время (или путь). ' + lack([['начальная скорость v0', V0 !== null], ['ускорение a', A !== null], ['время t', T !== null], ['путь s', S !== null]]));
      }
      if (target.id === 's') {
        if (V0 !== null && A !== null && T !== null) {
          S = V0 * T + A * T * T / 2;
          return done('accel-s-at', 'Равноускоренное движение: путь через время', 'Путь при равноускоренном движении: s = v0·t + a·t² / 2.', 's = v0·t + a·t² / 2',
            chain('s = v0·t + a·t² / 2', fmt(V0) + ' · ' + fmt(T) + ' + ' + fmt(A) + ' · ' + fmt(T) + '² / 2', S, 'м'), S, 'м');
        }
        if (V0 !== null && V !== null && T !== null) {
          S = (V0 + V) * T / 2;
          return done('accel-s-vt', 'Равноускоренное движение: путь через среднюю скорость', 'Если известно время и обе скорости, путь равен произведению средней скорости на время: s = (v0 + v)·t / 2.', 's = (v0 + v) · t / 2',
            chain('s = (v0 + v) · t / 2', '(' + fmt(V0) + ' + ' + fmt(V) + ') · ' + fmt(T) + ' / 2', S, 'м'), S, 'м');
        }
        if (V0 !== null && V !== null && A !== null && Math.abs(A) > 1e-12) {
          S = (V * V - V0 * V0) / (2 * A);
          return done('accel-s-va', 'Равноускоренное движение: путь через скорости и ускорение', 'Связь скоростей и перемещения: v² − v0² = 2·a·s, откуда s = (v² − v0²) / (2·a).', 's = (v² − v0²) / (2·a)',
            chain('s = (v² − v0²) / (2·a)', '(' + fmt(V) + '² − ' + fmt(V0) + '²) / (2 · ' + fmt(A) + ')', S, 'м'), S, 'м');
        }
        return fail('Для нахождения пути нужны начальная скорость, ускорение и время либо начальная и конечная скорости с временем или ускорением. ' + lack([['начальная скорость v0', V0 !== null], ['ускорение a', A !== null], ['время t', T !== null], ['конечная скорость v', V !== null]]));
      }
      if (target.id === 't') {
        if (V0 !== null && V !== null && A !== null && Math.abs(A) > 1e-12) {
          T = (V - V0) / A;
          if (T < -1e-9) return fail('Данные противоречивы: расчётное время отрицательно.');
          return done('accel-t-va', 'Равноускоренное движение: время через скорости и ускорение', 'Из формулы v = v0 + a·t время равно t = (v − v0) / a.', 't = (v − v0) / a',
            chain('t = (v − v0) / a', '(' + fmt(V) + ' − ' + fmt(V0) + ') / ' + fmt(A), T, 'с'), T, 'с');
        }
        if (V0 !== null && V !== null && S !== null && (V0 + V) > 1e-12) {
          T = 2 * S / (V0 + V);
          return done('accel-t-vs', 'Равноускоренное движение: время через путь и скорости', 'Из формулы s = (v0 + v)·t / 2 время равно t = 2·s / (v0 + v).', 't = 2·s / (v0 + v)',
            chain('t = 2·s / (v0 + v)', '2 · ' + fmt(S) + ' / (' + fmt(V0) + ' + ' + fmt(V) + ')', T, 'с'), T, 'с');
        }
        if (V0 !== null && A !== null && S !== null && Math.abs(A) > 1e-12) {
          disc = V0 * V0 + 2 * A * S;
          if (disc < -1e-9) return fail('С такими данными движение невозможно: подкоренное выражение v0² + 2·a·s отрицательно.');
          T = (-V0 + Math.sqrt(Math.max(0, disc))) / A;
          return done('accel-t-as', 'Равноускоренное движение: время из уравнения пути', 'Решаем квадратное уравнение s = v0·t + a·t² / 2 относительно t: t = (−v0 + √(v0² + 2·a·s)) / a.', 't = (−v0 + √(v0² + 2·a·s)) / a',
            chain('t = (−v0 + √(v0² + 2·a·s)) / a', '(−' + fmt(V0) + ' + √(' + fmt(V0) + '² + 2 · ' + fmt(A) + ' · ' + fmt(S) + ')) / ' + fmt(A), T, 'с'), T, 'с');
        }
        return fail('Для нахождения времени нужны начальная и конечная скорости и ускорение либо путь с ускорением (и начальной скоростью). ' + lack([['начальная скорость v0', V0 !== null], ['ускорение a', A !== null], ['путь s', S !== null], ['конечная скорость v', V !== null]]));
      }
      if (target.id === 'a') {
        if (V0 !== null && V !== null && T !== null && Math.abs(T) > 1e-12) {
          av = (V - V0) / T;
          if (braking && av < 0) { notes.push('Ускорение направлено против движения (замедление); приведён его модуль.'); av = -av; }
          return done('accel-a-vt', 'Равноускоренное движение: находим ускорение', 'Ускорение показывает, как меняется скорость за единицу времени: a = (v − v0) / t.', 'a = (v − v0) / t',
            chain('a = (v − v0) / t', '(' + fmt(V) + ' − ' + fmt(V0) + ') / ' + fmt(T), av, 'м/с²'), av, 'м/с²');
        }
        if (V0 !== null && V !== null && S !== null && Math.abs(S) > 1e-12) {
          av = (V * V - V0 * V0) / (2 * S);
          if (braking && av < 0) { notes.push('Ускорение направлено против движения (замедление); приведён его модуль.'); av = -av; }
          return done('accel-a-vs', 'Равноускоренное движение: ускорение через скорости и путь', 'Из связи v² − v0² = 2·a·s ускорение равно a = (v² − v0²) / (2·s).', 'a = (v² − v0²) / (2·s)',
            chain('a = (v² − v0²) / (2·s)', '(' + fmt(V) + '² − ' + fmt(V0) + '²) / (2 · ' + fmt(S) + ')', av, 'м/с²'), av, 'м/с²');
        }
        if (V0 !== null && S !== null && T !== null && Math.abs(T) > 1e-12) {
          av = 2 * (S - V0 * T) / (T * T);
          if (braking && av < 0) { notes.push('Ускорение направлено против движения (замедление); приведён его модуль.'); av = -av; }
          return done('accel-a-st', 'Равноускоренное движение: ускорение через путь и время', 'Из формулы s = v0·t + a·t² / 2 ускорение равно a = 2·(s − v0·t) / t².', 'a = 2·(s − v0·t) / t²',
            chain('a = 2·(s − v0·t) / t²', '2 · (' + fmt(S) + ' − ' + fmt(V0) + ' · ' + fmt(T) + ') / ' + fmt(T) + '²', av, 'м/с²'), av, 'м/с²');
        }
        return fail('Для нахождения ускорения нужны скорости и время, скорости и путь либо путь, время и начальная скорость. ' + lack([['начальная скорость v0', V0 !== null], ['конечная скорость v', V !== null], ['время t', T !== null], ['путь s', S !== null]]));
      }
      if (target.id === 'v0') {
        if (V !== null && A !== null && T !== null) {
          V0 = V - A * T;
          return done('accel-v0-at', 'Равноускоренное движение: находим начальную скорость', 'Из формулы v = v0 + a·t выразим начальную скорость: v0 = v − a·t.', 'v0 = v − a·t',
            chain('v0 = v − a·t', fmt(V) + ' − ' + fmt(A) + ' · ' + fmt(T), V0, 'м/с'), V0, 'м/с');
        }
        if (V !== null && A !== null && S !== null) {
          x = V * V - 2 * A * S;
          if (x < -1e-9) return fail('С такими данными начальная скорость не может быть найдена: подкоренное выражение отрицательно.');
          V0 = Math.sqrt(Math.max(0, x));
          return done('accel-v0-as', 'Равноускоренное движение: начальная скорость через путь', 'Из формулы v² − v0² = 2·a·s: v0 = √(v² − 2·a·s).', 'v0 = √(v² − 2·a·s)',
            chain('v0 = √(v² − 2·a·s)', '√(' + fmt(V) + '² − 2 · ' + fmt(A) + ' · ' + fmt(S) + ')', V0, 'м/с'), V0, 'м/с');
        }
        if (S !== null && A !== null && T !== null && Math.abs(T) > 1e-12) {
          V0 = (S - A * T * T / 2) / T;
          return done('accel-v0-st', 'Равноускоренное движение: начальная скорость через путь и время', 'Из формулы s = v0·t + a·t² / 2: v0 = (s − a·t² / 2) / t.', 'v0 = (s − a·t² / 2) / t',
            chain('v0 = (s − a·t² / 2) / t', '(' + fmt(S) + ' − ' + fmt(A) + ' · ' + fmt(T) + '² / 2) / ' + fmt(T), V0, 'м/с'), V0, 'м/с');
        }
        return fail('Для нахождения начальной скорости нужны конечная скорость, ускорение и время (или путь). ' + lack([['конечная скорость v', V !== null], ['ускорение a', A !== null], ['время t', T !== null], ['путь s', S !== null]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на равноускоренное движение.');
    }
  };

  /* ---------- второй закон Ньютона ---------- */
  var H_NEWTON = {
    id: 'newton',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/втор[А-Яа-яЁёA-Za-z0-9_]*\s+закон[А-Яа-яЁёA-Za-z0-9_]*\s+ньютон/i.test(t)) s += 6;
      if (/сообща[А-Яа-яЁёA-Za-z0-9_]*\s+(?:тел[А-Яа-яЁёA-Za-z0-9_]*\s+)?ускорени|прида[А-Яа-яЁёA-Za-z0-9_]*\s+ускорени/i.test(t)) s += 5;
      if (/сил[А-Яа-яЁёA-Za-z0-9_]*\s+тяжести|вес[А-Яа-яЁёA-Za-z0-9_]*\s+тел|найти\s+вес|определ[А-Яа-яЁёA-Za-z0-9_]*\s+вес/i.test(t)) s += 5;
      if (/ускорени/i.test(t) && /сил|масс/i.test(t)) s += 2;
      if (/действи[А-Яа-яЁёA-Za-z0-9_]*\s+сил|под\s+действием\s+сил/i.test(t)) s += 3;
      return s;
    },
    targets: [
      {id: 'a', re: /(?<![А-Яа-яЁёA-Za-z0-9_])a(?![А-Яа-яЁёA-Za-z0-9_])|ускорени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'ускорение', symbol: 'a', unit: 'м/с²'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'},
      {id: 'weight', re: /вес[А-Яа-яЁёA-Za-z0-9_]*|сил[А-Яа-яЁёA-Za-z0-9_]*\s+тяжести/i, label: 'сила тяжести (вес)', symbol: 'F', unit: 'Н'},
      {id: 'F', re: /(?<![А-Яа-яЁёA-Za-z0-9_])F(?![А-Яа-яЁёA-Za-z0-9_])|сил[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'сила', symbol: 'F', unit: 'Н'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['m', 'a', 'F', 'weight']); if (cf) return cf;
      if (!target) return fail('Второй закон Ньютона распознан, но не указано, что нужно найти (силу, массу или ускорение).');
      var m = q.m, a = q.a, F = q.F, w = q.weight, g = ctx.g, val;
      var gNote = ['Принято g = ' + fmt(g) + ' м/с².'];
      if (target.id === 'weight') {
        if (!m) return fail('Для силы тяжести нужна масса тела. ' + lack([['масса m', !!m]]));
        val = m.v * g;
        return oneStep('newton-weight', TOPIC_NEWTON, 'Сила тяжести и вес тела', [['m', 'масса', m]], target,
          'Сила тяжести (а на горизонтальной опоре — и вес тела) равна произведению массы на ускорение свободного падения: F = m·g.', 'F = m · g',
          chain('F = m · g', fmt(m.v) + ' · ' + fmt(g), val, 'Н'), val, 'Н', gNote);
      }
      if (target.id === 'F') {
        if (m && a) {
          val = m.v * a.v;
          return oneStep('newton-f', TOPIC_NEWTON, 'Второй закон Ньютона: находим силу', [['m', 'масса', m], ['a', 'ускорение', a]], target,
            'По второму закону Ньютона сила равна произведению массы тела на его ускорение: F = m·a.', 'F = m · a',
            chain('F = m · a', fmt(m.v) + ' · ' + fmt(a.v), val, 'Н'), val, 'Н');
        }
        return fail('Для нахождения силы по второму закону Ньютона нужны масса и ускорение. ' + lack([['масса m', !!m], ['ускорение a', !!a]]));
      }
      if (target.id === 'a') {
        if (F && m) {
          if (m.v === 0) return fail('Масса равна нулю — ускорение определить нельзя.');
          val = F.v / m.v;
          return oneStep('newton-a', TOPIC_NEWTON, 'Второй закон Ньютона: находим ускорение', [['F', 'сила', F], ['m', 'масса', m]], target,
            'Из второго закона Ньютона F = m·a ускорение равно a = F / m.', 'a = F / m',
            chain('a = F / m', fmt(F.v) + ' / ' + fmt(m.v), val, 'м/с²'), val, 'м/с²');
        }
        return fail('Для нахождения ускорения нужны сила и масса. ' + lack([['сила F', !!F], ['масса m', !!m]]));
      }
      if (target.id === 'm') {
        if (F && a) {
          if (a.v === 0) return fail('Ускорение равно нулю — массу из F = m·a определить нельзя.');
          val = F.v / a.v;
          return oneStep('newton-m-fa', TOPIC_NEWTON, 'Второй закон Ньютона: находим массу', [['F', 'сила', F], ['a', 'ускорение', a]], target,
            'Из второго закона Ньютона m = F / a.', 'm = F / a',
            chain('m = F / a', fmt(F.v) + ' / ' + fmt(a.v), val, 'кг'), val, 'кг');
        }
        if (w) {
          val = w.v / g;
          return oneStep('newton-m-w', TOPIC_NEWTON, 'Масса через силу тяжести (вес)', [['F', 'вес (сила тяжести)', w]], target,
            'Вес тела на горизонтальной опоре равен силе тяжести: P = m·g, откуда m = P / g.', 'm = P / g',
            chain('m = P / g', fmt(w.v) + ' / ' + fmt(g), val, 'кг'), val, 'кг', gNote);
        }
        return fail('Для нахождения массы нужны сила и ускорение (или вес тела). ' + lack([['сила F', !!F], ['ускорение a', !!a]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на второй закон Ньютона.');
    }
  };

  /* ---------- сила трения ---------- */
  var H_FRICTION = {
    id: 'friction',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+трения|сил[А-Яа-яЁёA-Za-z0-9_]*\s+трени|трени[яею]/i.test(t)) s += 6;
      if (/скольжени|горизонтальн[А-Яа-яЁёA-Za-z0-9_]*\s+(?:поверхност|стол|пол)/i.test(t)) s += 1;
      return s;
    },
    targets: [
      {id: 'Ffr', re: /сил[А-Яа-яЁёA-Za-z0-9_]*\s+трени[А-Яа-яЁёA-Za-z0-9_]*|Fтр|Fт(?![А-Яа-яЁёA-Za-z0-9_])|трени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'сила трения', symbol: 'Fтр', unit: 'Н'},
      {id: 'mu', re: /коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+трения|μ|мю/, label: 'коэффициент трения', symbol: 'μ', unit: ''},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['mu', 'm', 'Ffr', 'Nnorm', 'weight']); if (cf) return cf;
      if (!target) return fail('Задача на силу трения распознана, но не указано, что нужно найти.');
      var mu = q.mu, m = q.m, F = q.Ffr, Nn = q.Nnorm || q.weight, g = ctx.g, val;
      var notes = [], used = [['μ', 'коэффициент трения', mu], ['m', 'масса', m], ['N', 'сила нормальной реакции', q.Nnorm], ['P', 'вес', q.weight]], N = Nn;
      if (!N && m) { N = {v: m.v * g, si: 'Н', raw: m.v * g, rawUnit: 'Н', converted: false}; notes.push('Тело скользит по горизонтальной поверхности, поэтому N = m·g.'); }
      if (target.id === 'Ffr') {
        if (mu && N) {
          val = mu.v * N.v;
          return oneStep('friction-f', TOPIC_FRICTION, 'Сила трения: находим силу трения', used, target,
            'Сила трения скольжения равна произведению коэффициента трения на силу нормальной реакции: Fтр = μ·N; на горизонтали N = m·g.', 'Fтр = μ · N',
            chain('Fтр = μ · N', fmt(mu.v) + ' · ' + fmt(N.v), val, 'Н'), val, 'Н', notes);
        }
        return fail('Для силы трения нужны коэффициент трения и сила нормальной реакции (или масса тела). ' + lack([['коэффициент трения μ', !!mu], ['масса m (или N)', !!N]]));
      }
      if (target.id === 'mu') {
        if (F && N && N.v !== 0) {
          val = F.v / N.v;
          return oneStep('friction-mu', TOPIC_FRICTION, 'Сила трения: находим коэффициент трения', used.concat([['Fтр', 'сила трения', F]]), target,
            'Из формулы Fтр = μ·N коэффициент трения равен μ = Fтр / N.', 'μ = Fтр / N',
            chain('μ = Fтр / N', fmt(F.v) + ' / ' + fmt(N.v), val, ''), val, '', notes);
        }
        return fail('Для коэффициента трения нужны сила трения и сила нормальной реакции (или масса тела). ' + lack([['сила трения Fтр', !!F], ['масса m (или N)', !!N]]));
      }
      if (target.id === 'm') {
        if (F && mu && mu.v !== 0) {
          val = F.v / (mu.v * g);
          return oneStep('friction-m', TOPIC_FRICTION, 'Сила трения: находим массу тела', used.concat([['Fтр', 'сила трения', F]]), target,
            'На горизонтали N = m·g, поэтому Fтр = μ·m·g, откуда m = Fтр / (μ·g).', 'm = Fтр / (μ · g)',
            chain('m = Fтр / (μ · g)', fmt(F.v) + ' / (' + fmt(mu.v) + ' · ' + fmt(g) + ')', val, 'кг'), val, 'кг', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для массы нужны сила трения и коэффициент трения. ' + lack([['сила трения Fтр', !!F], ['коэффициент трения μ', !!mu]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на силу трения.');
    }
  };

  /* ---------- работа, мощность, КПД ---------- */
  var H_WORKPOWER = {
    id: 'workpower',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      var el = /(?:ток|электрическ|напряжени|сила\s+тока|сопротивлени|ламп|ампер|вольт|розетк)/i.test(t);
      if (/кпд|коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+полезн[А-Яа-яЁёA-Za-z0-9_]*\s+действ/i.test(t)) s += 3;
      if (/кран|поднима[А-Яа-яЁёA-Za-z0-9_]*\s+(?:груз|тело|ящик)|подъ[её]мн/i.test(t)) s += 2;
      if (!el) {
        if (/мощност/i.test(t)) s += 3;
        if (/механическ[А-Яа-яЁёA-Za-z0-9_]*\s+работ|соверша[А-Яа-яЁёA-Za-z0-9_]*\s+работ|работ[ауы]\s+(?:сил|равн|соверш)|какую\s+работу|какова\s+работа|найти\s+работу|определ[А-Яа-яЁёA-Za-z0-9_]*\s+работу/i.test(t)) s += 4;
      }
      return s;
    },
    targets: [
      {id: 'eta', re: /кпд|η|коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+полезн[А-Яа-яЁёA-Za-z0-9_]*\s+действ/i, label: 'КПД', symbol: 'η', unit: '%'},
      {id: 'Az', re: /затраченн[А-Яа-яЁёA-Za-z0-9_]*\s+работ[А-Яа-яЁёA-Za-z0-9_]*|полн[А-Яа-яЁёA-Za-z0-9_]*\s+работ[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'затраченная работа', symbol: 'Aз', unit: 'Дж'},
      {id: 'Ap', re: /полезн[А-Яа-яЁёA-Za-z0-9_]*\s+работ[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'полезная работа', symbol: 'Aп', unit: 'Дж'},
      {id: 'work', re: /(?<![А-Яа-яЁёA-Za-z0-9_])A(?![А-Яа-яЁёA-Za-z0-9_])|работ[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'работа', symbol: 'A', unit: 'Дж'},
      {id: 'power', re: /(?<![А-Яа-яЁёA-Za-z0-9_])N(?![А-Яа-яЁёA-Za-z0-9_])|(?<![А-Яа-яЁёA-Za-z0-9_])P(?![А-Яа-яЁёA-Za-z0-9_])|мощност[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'мощность', symbol: 'N', unit: 'Вт'},
      {id: 's', re: /(?<![А-Яа-яЁёA-Za-z0-9_])s(?![А-Яа-яЁёA-Za-z0-9_])|(?:путь|пут[иь]|расстоян[А-Яа-яЁёA-Za-z0-9_]*|перемещени[А-Яа-яЁёA-Za-z0-9_]*|пройд[А-Яа-яЁёA-Za-z0-9_]*|высот[А-Яа-яЁёA-Za-z0-9_]*)/i, label: 'путь', symbol: 's', unit: 'м'},
      {id: 't', re: /(?<![А-Яа-яЁёA-Za-z0-9_])t(?![А-Яа-яЁёA-Za-z0-9_])|(?:время|длительн[А-Яа-яЁёA-Za-z0-9_]*|за\s+какое)/i, label: 'время', symbol: 't', unit: 'с'},
      {id: 'F', re: /(?<![А-Яа-яЁёA-Za-z0-9_])F(?![А-Яа-яЁёA-Za-z0-9_])|сил[А-Яа-яЁёA-Za-z0-9_]*|тяг[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'сила', symbol: 'F', unit: 'Н'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['F', 's', 'h', 't', 'work', 'power', 'Ap', 'Az', 'eta', 'm']); if (cf) return cf;
      if (!target) return fail('Задача на работу и мощность распознана, но не указано, что нужно найти.');
      var F = q.F, s = q.s || q.h || singleLength(ctx), t = q.t, A = q.work, N = q.power, Ap = q.Ap, Az = q.Az, eta = q.eta, m = q.m, g = ctx.g;
      var val, notes = [], used = [['F', 'сила', F], ['s', 'путь', s], ['t', 'время', t], ['A', 'работа', A], ['N', 'мощность', N], ['m', 'масса', m], ['η', 'КПД', eta]], u;
      if (target.id === 'eta') {
        if (Ap && Az && Az.v !== 0) {
          val = Ap.v / Az.v * 100;
          return oneStep('workpower-eta', TOPIC_WORKPOWER, 'КПД: находим коэффициент полезного действия', [['Aп', 'полезная работа', Ap], ['Aз', 'затраченная работа', Az]], target,
            'КПД показывает, какая доля затраченной работы пошла на полезный результат: η = Aп / Aз · 100%.', 'η = Aп / Aз · 100%',
            chain('η = Aп / Aз · 100%', fmt(Ap.v) + ' / ' + fmt(Az.v) + ' · 100', val, '%'), val, '%');
        }
        return fail('Для нахождения КПД нужны полезная и затраченная работа (Aп и Aз). ' + lack([['полезная работа Aп', !!Ap], ['затраченная работа Aз', !!Az]]));
      }
      if (target.id === 'Az') {
        if (Ap && eta && eta.v !== 0) {
          val = Ap.v / (eta.v / 100);
          return oneStep('workpower-az', TOPIC_WORKPOWER, 'Затраченная работа через КПД', [['Aп', 'полезная работа', Ap], ['η', 'КПД', eta]], target,
            'Из формулы η = Aп / Aз · 100% затраченная работа равна Aз = Aп·100% / η.', 'Aз = Aп · 100% / η',
            chain('Aз = Aп · 100% / η', fmt(Ap.v) + ' · 100 / ' + fmt(eta.v), val, 'Дж'), val, 'Дж');
        }
        return fail('Для затраченной работы нужны полезная работа и КПД. ' + lack([['полезная работа Aп', !!Ap], ['КПД η', !!eta]]));
      }
      if (target.id === 'Ap') {
        if (Az && eta) {
          val = Az.v * eta.v / 100;
          return oneStep('workpower-ap', TOPIC_WORKPOWER, 'Полезная работа через КПД', [['Aз', 'затраченная работа', Az], ['η', 'КПД', eta]], target,
            'Из формулы η = Aп / Aз · 100% полезная работа равна Aп = Aз·η / 100%.', 'Aп = Aз · η / 100%',
            chain('Aп = Aз · η / 100%', fmt(Az.v) + ' · ' + fmt(eta.v) + ' / 100', val, 'Дж'), val, 'Дж');
        }
        if (A && eta) {
          val = A.v * eta.v / 100;
          return oneStep('workpower-ap', TOPIC_WORKPOWER, 'Полезная работа через КПД', [['A', 'работа', A], ['η', 'КПД', eta]], target,
            'Из формулы η = Aп / Aз · 100% полезная работа равна Aп = Aз·η / 100%.', 'Aп = Aз · η / 100%',
            chain('Aп = Aз · η / 100%', fmt(A.v) + ' · ' + fmt(eta.v) + ' / 100', val, 'Дж'), val, 'Дж');
        }
        return fail('Для полезной работы нужны затраченная работа и КПД. ' + lack([['затраченная работа Aз', !!Az], ['КПД η', !!eta]]));
      }
      if (target.id === 'work') {
        if (F && s) {
          val = F.v * s.v;
          return oneStep('workpower-work', TOPIC_WORKPOWER, 'Механическая работа: A = F·s', u = [['F', 'сила', F], ['s', 'путь', s]], target,
            'Работа постоянной силы, направленной вдоль перемещения, равна произведению силы на путь: A = F·s.', 'A = F · s',
            chain('A = F · s', fmt(F.v) + ' · ' + fmt(s.v), val, 'Дж'), val, 'Дж');
        }
        if (N && t && t.v !== 0) {
          val = N.v * t.v;
          return oneStep('workpower-work-nt', TOPIC_WORKPOWER, 'Работа через мощность и время', [['N', 'мощность', N], ['t', 'время', t]], target,
            'Работа равна произведению мощности на время её совершения: A = N·t.', 'A = N · t',
            chain('A = N · t', fmt(N.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж');
        }
        if (m && (q.h || q.s)) {
          var hh = q.h || q.s;
          F = {v: m.v * g, si: 'Н'};
          var sw = hh.v, aw = m.v * g * sw;
          return build('workpower-work-lift', TOPIC_WORKPOWER, 'Работа при подъёме груза: A = m·g·h', [['m', 'масса', m], [q.h ? 'h' : 's', q.h ? 'высота' : 'путь', hh]], target,
            ['A = F · s', 'F = m · g'],
            [st('Анализ и формула', 'При равномерном подъёме груза сила тяги равна силе тяжести: F = m·g, а путь равен высоте подъёма s = h. Поэтому A = F·s = m·g·h. Принято g = ' + fmt(g) + ' м/с².', 'A = F · s = m · g · h'),
             st('Подстановка и расчёт', 'Подставим массу и высоту.', chain('A = m · g · h', fmt(m.v) + ' · ' + fmt(g) + ' · ' + fmt(sw), aw, 'Дж'))],
            aw, 'Дж', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для работы нужны сила и путь (либо мощность и время, либо масса груза и высота подъёма). ' + lack([['сила F', !!F], ['путь s', !!s], ['мощность N', !!N], ['время t', !!t]]));
      }
      if (target.id === 'power') {
        if (A && t && t.v !== 0) {
          val = A.v / t.v;
          return oneStep('workpower-power-at', TOPIC_WORKPOWER, 'Мощность через работу и время', [['A', 'работа', A], ['t', 'время', t]], target,
            'Мощность — это работа, совершаемая за единицу времени: N = A / t.', 'N = A / t',
            chain('N = A / t', fmt(A.v) + ' / ' + fmt(t.v), val, 'Вт'), val, 'Вт');
        }
        if (F && s && t && t.v !== 0) {
          var a2 = F.v * s.v, n2 = a2 / t.v;
          return build('workpower-power-fst', TOPIC_WORKPOWER, 'Мощность через силу, путь и время: N = F·s / t', [['F', 'сила', F], ['s', 'путь', s], ['t', 'время', t]], target,
            ['A = F · s', 'N = A / t'],
            [st('Анализ и формула', 'Сначала найдём работу силы на пути: A = F·s. Затем мощность: N = A / t. Итоговая формула N = F·s / t.', 'N = F · s / t'),
             st('Подстановка и расчёт', 'Подставим силу, путь и время.', chain('N = F · s / t', fmt(F.v) + ' · ' + fmt(s.v) + ' / ' + fmt(t.v), n2, 'Вт'))],
            n2, 'Вт');
        }
        if (m && q.h && t && t.v !== 0) {
          var f3 = m.v * g, a3 = f3 * q.h.v, n3 = a3 / t.v;
          return build('workpower-power-lift', TOPIC_WORKPOWER, 'Мощность при подъёме груза: N = m·g·h / t', [['m', 'масса', m], ['h', 'высота', q.h], ['t', 'время', t]], target,
            ['F = m · g', 'A = F · s', 'N = A / t'],
            [st('Анализ и формула', 'При равномерном подъёме сила тяги F = m·g, работа A = F·h = m·g·h, мощность N = A / t = m·g·h / t. Принято g = ' + fmt(g) + ' м/с².', 'N = m · g · h / t'),
             st('Подстановка и расчёт', 'Подставим массу, высоту и время.', chain('N = m · g · h / t', fmt(m.v) + ' · ' + fmt(g) + ' · ' + fmt(q.h.v) + ' / ' + fmt(t.v), n3, 'Вт'))],
            n3, 'Вт', ['Принято g = ' + fmt(g) + ' м/с².']);
        }
        if (F && q.v) {
          val = F.v * q.v.v;
          return oneStep('workpower-power-fv', TOPIC_WORKPOWER, 'Мощность через силу и скорость: N = F·v', [['F', 'сила', F], ['v', 'скорость', q.v]], target,
            'Если сила направлена вдоль скорости, мощность равна N = F·v.', 'N = F · v',
            chain('N = F · v', fmt(F.v) + ' · ' + fmt(q.v.v), val, 'Вт'), val, 'Вт');
        }
        return fail('Для мощности нужны работа и время, либо сила, путь и время, либо сила и скорость. ' + lack([['работа A', !!A], ['время t', !!t], ['сила F', !!F], ['путь s', !!s]]));
      }
      if (target.id === 's') {
        if (A && F && F.v !== 0) {
          val = A.v / F.v;
          return oneStep('workpower-s', TOPIC_WORKPOWER, 'Путь из формулы работы', [['A', 'работа', A], ['F', 'сила', F]], target,
            'Из формулы A = F·s путь равен s = A / F.', 's = A / F',
            chain('s = A / F', fmt(A.v) + ' / ' + fmt(F.v), val, 'м'), val, 'м');
        }
        return fail('Для нахождения пути нужны работа и сила. ' + lack([['работа A', !!A], ['сила F', !!F]]));
      }
      if (target.id === 't') {
        if (A && N && N.v !== 0) {
          val = A.v / N.v;
          return oneStep('workpower-t', TOPIC_WORKPOWER, 'Время из формулы мощности', [['A', 'работа', A], ['N', 'мощность', N]], target,
            'Из формулы N = A / t время равно t = A / N.', 't = A / N',
            chain('t = A / N', fmt(A.v) + ' / ' + fmt(N.v), val, 'с'), val, 'с');
        }
        return fail('Для нахождения времени нужны работа и мощность. ' + lack([['работа A', !!A], ['мощность N', !!N]]));
      }
      if (target.id === 'F') {
        if (A && s && s.v !== 0) {
          val = A.v / s.v;
          return oneStep('workpower-f', TOPIC_WORKPOWER, 'Сила из формулы работы', [['A', 'работа', A], ['s', 'путь', s]], target,
            'Из формулы A = F·s сила равна F = A / s.', 'F = A / s',
            chain('F = A / s', fmt(A.v) + ' / ' + fmt(s.v), val, 'Н'), val, 'Н');
        }
        return fail('Для нахождения силы нужны работа и путь. ' + lack([['работа A', !!A], ['путь s', !!s]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на работу и мощность.');
    }
  };

  /* ---------- кинетическая и потенциальная энергия ---------- */
  var H_ENERGY = {
    id: 'energy',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/кинетическ/i.test(t)) s += 6;
      if (/потенциальн/i.test(t)) s += 6;
      if (/энерги/i.test(t) && /(?:масс|скорост|высот)/i.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'Ek', re: /кинетическ[А-Яа-яЁёA-Za-z0-9_]*|Eк|Ek/i, label: 'кинетическая энергия', symbol: 'Eк', unit: 'Дж'},
      {id: 'Ep', re: /потенциальн[А-Яа-яЁёA-Za-z0-9_]*|Eп|Ep/i, label: 'потенциальная энергия', symbol: 'Eп', unit: 'Дж'},
      {id: 'v', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v(?![А-Яа-яЁёA-Za-z0-9_])|скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'скорость', symbol: 'v', unit: 'м/с'},
      {id: 'h', re: /(?<![А-Яа-яЁёA-Za-z0-9_])h(?![А-Яа-яЁёA-Za-z0-9_])|высот[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'высота', symbol: 'h', unit: 'м'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['Ek', 'Ep', 'm', 'v', 'h', 's']); if (cf) return cf;
      if (!target) return fail('Задача на энергию распознана, но не указано, что нужно найти.');
      var m = q.m, v = q.v, h = q.h || q.s, Ek = q.Ek, Ep = q.Ep, g = ctx.g, val, x;
      var notes = [];
      if (target.id === 'Ek') {
        if (m && v) {
          val = m.v * v.v * v.v / 2;
          return oneStep('energy-ek', TOPIC_ENERGY, 'Кинетическая энергия: E = m·v² / 2', [['m', 'масса', m], ['v', 'скорость', v]], target,
            'Кинетическая энергия движущегося тела равна половине произведения массы на квадрат скорости: Eк = m·v² / 2.', 'Eк = m · v² / 2',
            chain('Eк = m · v² / 2', fmt(m.v) + ' · ' + fmt(v.v) + '² / 2', val, 'Дж'), val, 'Дж');
        }
        return fail('Для кинетической энергии нужны масса и скорость. ' + lack([['масса m', !!m], ['скорость v', !!v]]));
      }
      if (target.id === 'Ep') {
        if (m && h) {
          val = m.v * g * h.v;
          return oneStep('energy-ep', TOPIC_ENERGY, 'Потенциальная энергия: E = m·g·h', [['m', 'масса', m], ['h', 'высота', h]], target,
            'Потенциальная энергия тела, поднятого над землёй, равна Eп = m·g·h. Принято g = ' + fmt(g) + ' м/с².', 'Eп = m · g · h',
            chain('Eп = m · g · h', fmt(m.v) + ' · ' + fmt(g) + ' · ' + fmt(h.v), val, 'Дж'), val, 'Дж', ['Принято g = ' + fmt(g) + ' м/с².']);
        }
        return fail('Для потенциальной энергии нужны масса и высота. ' + lack([['масса m', !!m], ['высота h', !!h]]));
      }
      if (target.id === 'v') {
        if (Ek && m) {
          if (m.v <= 0) return fail('Масса должна быть положительной.');
          x = 2 * Ek.v / m.v;
          if (x < -1e-9) return fail('Кинетическая энергия не может быть отрицательной.');
          val = Math.sqrt(Math.max(0, x));
          return oneStep('energy-v', TOPIC_ENERGY, 'Скорость через кинетическую энергию', [['Eк', 'кинетическая энергия', Ek], ['m', 'масса', m]], target,
            'Из формулы Eк = m·v² / 2 скорость равна v = √(2·Eк / m).', 'v = √(2·Eк / m)',
            chain('v = √(2·Eк / m)', '√(2 · ' + fmt(Ek.v) + ' / ' + fmt(m.v) + ')', val, 'м/с'), val, 'м/с');
        }
        return fail('Для скорости нужно знать кинетическую энергию и массу. ' + lack([['кинетическая энергия Eк', !!Ek], ['масса m', !!m]]));
      }
      if (target.id === 'h') {
        if (Ep && m && m.v * g !== 0) {
          val = Ep.v / (m.v * g);
          return oneStep('energy-h', TOPIC_ENERGY, 'Высота через потенциальную энергию', [['Eп', 'потенциальная энергия', Ep], ['m', 'масса', m]], target,
            'Из формулы Eп = m·g·h высота равна h = Eп / (m·g).', 'h = Eп / (m · g)',
            chain('h = Eп / (m · g)', fmt(Ep.v) + ' / (' + fmt(m.v) + ' · ' + fmt(g) + ')', val, 'м'), val, 'м', ['Принято g = ' + fmt(g) + ' м/с².']);
        }
        return fail('Для высоты нужны потенциальная энергия и масса. ' + lack([['потенциальная энергия Eп', !!Ep], ['масса m', !!m]]));
      }
      if (target.id === 'm') {
        if (Ek && v && v.v !== 0) {
          val = 2 * Ek.v / (v.v * v.v);
          return oneStep('energy-m-ek', TOPIC_ENERGY, 'Масса через кинетическую энергию', [['Eк', 'кинетическая энергия', Ek], ['v', 'скорость', v]], target,
            'Из формулы Eк = m·v² / 2 масса равна m = 2·Eк / v².', 'm = 2·Eк / v²',
            chain('m = 2·Eк / v²', '2 · ' + fmt(Ek.v) + ' / ' + fmt(v.v) + '²', val, 'кг'), val, 'кг');
        }
        if (Ep && h) {
          val = Ep.v / (g * h.v);
          return oneStep('energy-m-ep', TOPIC_ENERGY, 'Масса через потенциальную энергию', [['Eп', 'потенциальная энергия', Ep], ['h', 'высота', h]], target,
            'Из формулы Eп = m·g·h масса равна m = Eп / (g·h).', 'm = Eп / (g · h)',
            chain('m = Eп / (g · h)', fmt(Ep.v) + ' / (' + fmt(g) + ' · ' + fmt(h.v) + ')', val, 'кг'), val, 'кг', ['Принято g = ' + fmt(g) + ' м/с².']);
        }
        return fail('Для массы нужны энергия и скорость (для Eк) либо энергия и высота (для Eп). ' + lack([['кинетическая энергия Eк', !!Ek], ['скорость v', !!v], ['потенциальная энергия Eп', !!Ep], ['высота h', !!h]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на энергию.');
    }
  };

  /* ---------- импульс, неупругий удар ---------- */
  var H_IMPULSE = {
    id: 'impulse',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/импульс/i.test(t)) s += 6;
      if (/неупруг|слип|сцепк|общ[А-Яа-яЁёA-Za-z0-9_]*\s+скорост|навстречу|столкновени|удар/i.test(t)) s += 4;
      if (/закон[А-Яа-яЁёA-Za-z0-9_]*\s+сохранени[А-Яа-яЁёA-Za-z0-9_]*\s+импульс/i.test(t)) s += 3;
      return s;
    },
    targets: [
      {id: 'v', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v(?![А-Яа-яЁёA-Za-z0-9_])|скорост[А-Яа-яЁёA-Za-z0-9_]*|общ[А-Яа-яЁёA-Za-z0-9_]*\s+скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'скорость после удара', symbol: 'v', unit: 'м/с'},
      {id: 'p', re: /(?<![А-Яа-яЁёA-Za-z0-9_])p(?![А-Яа-яЁёA-Za-z0-9_])|импульс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'импульс', symbol: 'p', unit: 'кг·м/с'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['m', 'm1', 'm2', 'v', 'v1', 'v2', 'impulse']); if (cf) return cf;
      if (!target) return fail('Задача на импульс распознана, но не указано, что нужно найти.');
      var text = ctx.text, notes = [];
      var collision = /неупруг|слип|сцепк|соедин[А-Яа-яЁёA-Za-z0-9_]*|общ[А-Яа-яЁёA-Za-z0-9_]*\s+скорост|вместе|навстречу|покоящ|неподвижн|в\s+покое|удар/i.test(text) && (q.m1 || q.m2 || (ctx.byDim.mass || []).length >= 2);
      var v1 = q.v1 || q.v, v2 = q.v2, m1 = q.m1 || q.m, m2 = q.m2, val, u;
      if (collision && target.id === 'v') {
        if (!m1 || !m2 || !v1) return fail('Для неупругого удара нужны массы обоих тел и скорость. ' + lack([['масса первого тела m1', !!m1], ['масса второго тела m2', !!m2], ['скорость первого тела v1', !!v1]]));
        if (!v2) {
          if (/покоящ|неподвижн|в\s+покое|стоит\s+на/i.test(text)) { v2 = {v: 0, si: 'м/с', raw: 0, rawUnit: 'м/с', converted: false}; notes.push('Второе тело покоится, поэтому v2 = 0.'); }
          else return fail('Не указана скорость второго тела v2. Если оно покоится, напишите «покоится» или «неподвижно».');
        }
        var sign = /навстречу|противоположн/i.test(text) ? -1 : 1;
        var p1 = m1.v * v1.v, p2 = m2.v * v2.v * sign;
        if (m1.v + m2.v === 0) return fail('Суммарная масса равна нулю.');
        u = (p1 + p2) / (m1.v + m2.v);
        if (sign < 0) notes.push('Тела движутся навстречу друг другу, поэтому скорость второго тела взята со знаком «минус».');
        var steps = [
          st('Закон сохранения импульса', 'При абсолютно неупругом ударе тела движутся вместе, поэтому суммарный импульс сохраняется: m1·v1 + m2·v2 = (m1 + m2)·u.', 'm1·v1 + m2·v2 = (m1 + m2)·u'),
          st('Выражение для общей скорости', 'Отсюда общая скорость после удара: u = (m1·v1 + m2·v2) / (m1 + m2).', 'u = (m1·v1 + m2·v2) / (m1 + m2)'),
          st('Подстановка и расчёт', 'Подставим массы и скорости тел (с учётом направления).', chain('u = (m1·v1 + m2·v2) / (m1 + m2)', '(' + fmt(m1.v) + ' · ' + fmt(v1.v) + (sign < 0 ? ' − ' : ' + ') + fmt(m2.v) + ' · ' + fmt(v2.v) + ') / (' + fmt(m1.v) + ' + ' + fmt(m2.v) + ')', u, 'м/с'))
        ];
        return build('impulse-inelastic', TOPIC_IMPULSE, 'Неупругий удар: находим общую скорость', [['m1', 'масса первого тела', m1], ['m2', 'масса второго тела', m2], ['v1', 'скорость первого тела', v1], ['v2', 'скорость второго тела', v2]], target,
          ['m1·v1 + m2·v2 = (m1 + m2)·u', 'u = (m1·v1 + m2·v2) / (m1 + m2)'], steps, u, 'м/с', notes);
      }
      var p = q.impulse, m = m1, v = v1;
      if (target.id === 'p') {
        if (m && v) {
          val = m.v * v.v;
          return oneStep('impulse-p', TOPIC_IMPULSE, 'Импульс тела: p = m·v', [['m', 'масса', m], ['v', 'скорость', v]], target,
            'Импульс тела равен произведению массы на скорость: p = m·v.', 'p = m · v',
            chain('p = m · v', fmt(m.v) + ' · ' + fmt(v.v), val, 'кг·м/с'), val, 'кг·м/с');
        }
        return fail('Для импульса тела нужны масса и скорость. ' + lack([['масса m', !!m], ['скорость v', !!v]]));
      }
      if (target.id === 'v') {
        if (p && m && m.v !== 0) {
          val = p.v / m.v;
          return oneStep('impulse-v', TOPIC_IMPULSE, 'Скорость через импульс', [['p', 'импульс', p], ['m', 'масса', m]], target,
            'Из формулы p = m·v скорость равна v = p / m.', 'v = p / m',
            chain('v = p / m', fmt(p.v) + ' / ' + fmt(m.v), val, 'м/с'), val, 'м/с');
        }
        return fail('Для скорости нужны импульс и масса. ' + lack([['импульс p', !!p], ['масса m', !!m]]));
      }
      if (target.id === 'm') {
        if (p && v && v.v !== 0) {
          val = p.v / v.v;
          return oneStep('impulse-m', TOPIC_IMPULSE, 'Масса через импульс', [['p', 'импульс', p], ['v', 'скорость', v]], target,
            'Из формулы p = m·v масса равна m = p / v.', 'm = p / v',
            chain('m = p / v', fmt(p.v) + ' / ' + fmt(v.v), val, 'кг'), val, 'кг');
        }
        return fail('Для массы нужны импульс и скорость. ' + lack([['импульс p', !!p], ['скорость v', !!v]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на импульс.');
    }
  };

  /* ---------- плотность ---------- */
  var H_DENSITY = {
    id: 'density',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/плотност/i.test(t) && !/(?:давлени|архимед|выталкивающ|глубин|жидкост)/i.test(t)) s += 5;
      if (/объ[её]м/i.test(t) && /масс/i.test(t)) s += 3;
      if (/ρ\s*=/.test(t)) s += 3;
      return s;
    },
    targets: [
      {id: 'rho', re: /плотност[А-Яа-яЁёA-Za-z0-9_]*|ρ/, label: 'плотность', symbol: 'ρ', unit: 'кг/м³'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'},
      {id: 'V', re: /(?<![А-Яа-яЁёA-Za-z0-9_])V(?![А-Яа-яЁёA-Za-z0-9_])|объ[её]м[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'объём', symbol: 'V', unit: 'м³'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['rho', 'rhoL', 'rhoBody', 'm', 'V']); if (cf) return cf;
      if (!target) return fail('Задача на плотность распознана, но не указано, что нужно найти.');
      var rho = q.rho || q.rhoBody || q.rhoL, m = q.m, V = q.V, val, notes = [], used = [['ρ', 'плотность', rho], ['m', 'масса', m], ['V', 'объём', V]];
      if (target.id === 'rho') {
        if (m && V) {
          if (V.v === 0) return fail('Объём равен нулю — плотность определить нельзя.');
          val = m.v / V.v;
          return oneStep('density-rho', TOPIC_DENSITY, 'Плотность вещества: ρ = m / V', used, target, 'Плотность равна отношению массы тела к его объёму: ρ = m / V.', 'ρ = m / V', chain('ρ = m / V', fmt(m.v) + ' / ' + fmt(V.v), val, 'кг/м³'), val, 'кг/м³');
        }
        return fail('Для плотности нужны масса и объём. ' + lack([['масса m', !!m], ['объём V', !!V]]));
      }
      if (!rho) {
        var tab = tableLookup(ctx.text, RHO_TABLE);
        if (tab && tab.value > 0) { rho = {v: tab.value, si: 'кг/м³', raw: tab.value, rawUnit: 'кг/м³', converted: false}; notes.push('Плотность ' + tab.name + ' взята из таблицы: ρ = ' + fmt(rho.v) + ' кг/м³.'); used[0] = ['ρ', 'плотность (табличное значение)', rho]; }
      }
      if (target.id === 'm') {
        if (rho && V) {
          val = rho.v * V.v;
          return oneStep('density-m', TOPIC_DENSITY, 'Масса через плотность и объём: m = ρ·V', used, target, 'Масса тела равна произведению плотности на объём: m = ρ·V.', 'm = ρ · V', chain('m = ρ · V', fmt(rho.v) + ' · ' + fmt(V.v), val, 'кг'), val, 'кг', notes);
        }
        return fail('Для массы нужны плотность и объём. ' + lack([['плотность ρ', !!rho], ['объём V', !!V]]));
      }
      if (target.id === 'V') {
        if (m && rho && rho.v !== 0) {
          val = m.v / rho.v;
          return oneStep('density-V', TOPIC_DENSITY, 'Объём через плотность и массу: V = m / ρ', used, target, 'Объём тела равен отношению массы к плотности: V = m / ρ.', 'V = m / ρ', chain('V = m / ρ', fmt(m.v) + ' / ' + fmt(rho.v), val, 'м³'), val, 'м³', notes);
        }
        return fail('Для объёма нужны масса и плотность. ' + lack([['масса m', !!m], ['плотность ρ', !!rho]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на плотность.');
    }
  };

  /* ---------- давление твёрдого тела ---------- */
  var H_PRESS = {
    id: 'press',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/давлени/i.test(t) && /(?:площад|опор|поверхност|на\s+пол|на\s+земл|на\s+стол|на\s+снег|на\s+л[её]д|фундамент|гусениц)/i.test(t)) s += 5;
      if (/производит\s+давлени|оказыва[А-Яа-яЁёA-Za-z0-9_]*\s+давлени/i.test(t)) s += 4;
      if (/давлени[А-Яа-яЁёA-Za-z0-9_]*\s+(?:тел|брус|кирпич|груз|трактор|танк|человек)/i.test(t)) s += 4;
      if (/(?<![А-Яа-яЁёA-Za-z0-9_])p\s*=/.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'pressure', re: /(?<![А-Яа-яЁёA-Za-z0-9_])p(?![А-Яа-яЁёA-Za-z0-9_])|давлени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'давление', symbol: 'p', unit: 'Па'},
      {id: 'F', re: /(?<![А-Яа-яЁёA-Za-z0-9_])F(?![А-Яа-яЁёA-Za-z0-9_])|сил[А-Яа-яЁёA-Za-z0-9_]*|вес[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'сила давления', symbol: 'F', unit: 'Н'},
      {id: 'S', re: /(?<![А-Яа-яЁёA-Za-z0-9_])S(?![А-Яа-яЁёA-Za-z0-9_])|площад[А-Яа-яЁёA-Za-z0-9_]*|опор[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'площадь', symbol: 'S', unit: 'м²'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['pressure', 'F', 'weight', 'S', 'm']); if (cf) return cf;
      if (!target) return fail('Задача на давление твёрдого тела распознана, но не указано, что нужно найти.');
      var p = q.pressure, F = q.F, S = q.S, m = q.m, w = q.weight, g = ctx.g, val, notes = [];
      var used = [['F', 'сила давления', F], ['S', 'площадь', S], ['p', 'давление', p], ['m', 'масса', m]];
      if (!F && w) F = w;
      if (!F && m) { F = {v: m.v * g, si: 'Н', raw: m.v * g, rawUnit: 'Н', converted: false}; notes.push('Сила давления равна весу тела: F = m·g (g = ' + fmt(g) + ' м/с²).'); }
      if (target.id === 'pressure') {
        if (F && S) {
          if (S.v === 0) return fail('Площадь опоры равна нулю — давление определить нельзя.');
          val = F.v / S.v;
          return oneStep('press-p', TOPIC_PRESS, 'Давление твёрдого тела: p = F / S', used, target, 'Давление равно отношению силы давления к площади опоры: p = F / S.', 'p = F / S', chain('p = F / S', fmt(F.v) + ' / ' + fmt(S.v), val, 'Па'), val, 'Па', notes);
        }
        return fail('Для давления нужны сила давления (или масса тела) и площадь опоры. ' + lack([['сила F (или масса m)', !!F], ['площадь S', !!S]]));
      }
      if (target.id === 'F') {
        if (p && S) {
          val = p.v * S.v;
          return oneStep('press-f', TOPIC_PRESS, 'Сила давления из формулы p = F / S', used, target, 'Сила давления равна произведению давления на площадь: F = p·S.', 'F = p · S', chain('F = p · S', fmt(p.v) + ' · ' + fmt(S.v), val, 'Н'), val, 'Н', notes);
        }
        return fail('Для силы давления нужны давление и площадь. ' + lack([['давление p', !!p], ['площадь S', !!S]]));
      }
      if (target.id === 'S') {
        if (p && F && p.v !== 0) {
          val = F.v / p.v;
          return oneStep('press-s', TOPIC_PRESS, 'Площадь из формулы давления p = F / S', used, target, 'Площадь опоры равна отношению силы давления к давлению: S = F / p.', 'S = F / p', chain('S = F / p', fmt(F.v) + ' / ' + fmt(p.v), val, 'м²'), val, 'м²', notes);
        }
        return fail('Для площади нужны сила давления и давление. ' + lack([['сила F', !!F], ['давление p', !!p]]));
      }
      if (target.id === 'm') {
        if (p && S && g !== 0) {
          val = p.v * S.v / g;
          return oneStep('press-m', TOPIC_PRESS, 'Масса через давление и площадь', used, target, 'На горизонтальной опоре F = m·g, а p = F / S, поэтому m = p·S / g.', 'm = p · S / g', chain('m = p · S / g', fmt(p.v) + ' · ' + fmt(S.v) + ' / ' + fmt(g), val, 'кг'), val, 'кг', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для массы нужны давление и площадь опоры. ' + lack([['давление p', !!p], ['площадь S', !!S]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на давление твёрдого тела.');
    }
  };

  /* ---------- гидростатическое давление ---------- */
  var H_HYDRO = {
    id: 'hydro',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/давлени/i.test(t) && /(?:глубин|на\s+дно|дно\s+сосуда|жидкост|столб[А-Яа-яЁёA-Za-z0-9_]*\s+жидкост|вод[ыа]|керосин|нефт|ртут|уровн|погруж)/i.test(t)) s += 5;
      if (/гидростатическ/i.test(t)) s += 5;
      if (/давлени[А-Яа-яЁёA-Za-z0-9_]*\s+жидкост/i.test(t)) s += 4;
      return s;
    },
    targets: [
      {id: 'pressure', re: /(?<![А-Яа-яЁёA-Za-z0-9_])p(?![А-Яа-яЁёA-Za-z0-9_])|давлени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'давление', symbol: 'p', unit: 'Па'},
      {id: 'h', re: /(?<![А-Яа-яЁёA-Za-z0-9_])h(?![А-Яа-яЁёA-Za-z0-9_])|глубин[А-Яа-яЁёA-Za-z0-9_]*|высот[А-Яа-яЁёA-Za-z0-9_]*|уровн[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'глубина (высота столба)', symbol: 'h', unit: 'м'},
      {id: 'rhoL', re: /плотност[А-Яа-яЁёA-Za-z0-9_]*|ρ/, label: 'плотность жидкости', symbol: 'ρ', unit: 'кг/м³'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['pressure', 'h', 'rho', 'rhoL']); if (cf) return cf;
      if (!target) return fail('Задача на гидростатическое давление распознана, но не указано, что нужно найти.');
      var p = q.pressure, h = q.h, rho = q.rhoL || q.rho, g = ctx.g, val, notes = [], used;
      if (!rho) {
        var tab = tableLookup(ctx.text, RHO_TABLE);
        if (tab && tab.value > 0) { rho = {v: tab.value, si: 'кг/м³', raw: tab.value, rawUnit: 'кг/м³', converted: false}; notes.push('Плотность ' + tab.name + ' взята из таблицы: ρ = ' + fmt(rho.v) + ' кг/м³.'); }
      }
      used = [['ρ', 'плотность жидкости', rho], ['h', 'глубина', h], ['p', 'давление', p]];
      if (target.id === 'pressure') {
        if (rho && h) {
          val = rho.v * g * h.v;
          return oneStep('hydro-p', TOPIC_HYDRO, 'Гидростатическое давление: p = ρ·g·h', used, target, 'Гидростатическое давление жидкости на глубине h равно p = ρ·g·h. Принято g = ' + fmt(g) + ' м/с².', 'p = ρ · g · h', chain('p = ρ · g · h', fmt(rho.v) + ' · ' + fmt(g) + ' · ' + fmt(h.v), val, 'Па'), val, 'Па', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для гидростатического давления нужны плотность жидкости и глубина. ' + lack([['плотность жидкости ρ', !!rho], ['глубина h', !!h]]));
      }
      if (target.id === 'h') {
        if (p && rho && rho.v * g !== 0) {
          val = p.v / (rho.v * g);
          return oneStep('hydro-h', TOPIC_HYDRO, 'Глубина через гидростатическое давление', used, target, 'Из формулы p = ρ·g·h глубина равна h = p / (ρ·g).', 'h = p / (ρ · g)', chain('h = p / (ρ · g)', fmt(p.v) + ' / (' + fmt(rho.v) + ' · ' + fmt(g) + ')', val, 'м'), val, 'м', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для глубины нужны давление и плотность жидкости. ' + lack([['давление p', !!p], ['плотность жидкости ρ', !!rho]]));
      }
      if (target.id === 'rhoL') {
        if (p && h && g * h.v !== 0) {
          val = p.v / (g * h.v);
          return oneStep('hydro-rho', TOPIC_HYDRO, 'Плотность жидкости через давление', used, target, 'Из формулы p = ρ·g·h плотность жидкости равна ρ = p / (g·h).', 'ρ = p / (g · h)', chain('ρ = p / (g · h)', fmt(p.v) + ' / (' + fmt(g) + ' · ' + fmt(h.v) + ')', val, 'кг/м³'), val, 'кг/м³', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для плотности жидкости нужны давление и глубина. ' + lack([['давление p', !!p], ['глубина h', !!h]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на гидростатическое давление.');
    }
  };

  /* ---------- сила Архимеда ---------- */
  var H_ARCH = {
    id: 'arch',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/архимед|выталкивающ/i.test(t)) s += 6;
      if (/погруж|опустили\s+в|поместили\s+в|в\s+воду|в\s+керосин|в\s+нефть|в\s+спирт/i.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'FA', re: /архимед[А-Яа-яЁёA-Za-z0-9_]*|выталкивающ[А-Яа-яЁёA-Za-z0-9_]*|Fа|FA/i, label: 'сила Архимеда', symbol: 'Fа', unit: 'Н'},
      {id: 'V', re: /(?<![А-Яа-яЁёA-Za-z0-9_])V(?![А-Яа-яЁёA-Za-z0-9_])|объ[её]м[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'объём тела', symbol: 'V', unit: 'м³'},
      {id: 'rhoL', re: /плотност[А-Яа-яЁёA-Za-z0-9_]*|ρ|жидкост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'плотность жидкости', symbol: 'ρ', unit: 'кг/м³'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['FA', 'V', 'rho', 'rhoL', 'rhoBody', 'm']); if (cf) return cf;
      if (!target) return fail('Задача на силу Архимеда распознана, но не указано, что нужно найти.');
      var FA = q.FA, V = q.V, rho = q.rhoL || q.rho, m = q.m, g = ctx.g, val, notes = [];
      if (!rho && q.rhoBody) rho = q.rhoBody;
      if (!rho) {
        var tab = tableLookup(ctx.text, RHO_TABLE);
        if (tab && tab.value > 0) { rho = {v: tab.value, si: 'кг/м³', raw: tab.value, rawUnit: 'кг/м³', converted: false}; notes.push('Плотность ' + tab.name + ' взята из таблицы: ρ = ' + fmt(rho.v) + ' кг/м³.'); }
      }
      var used = [['ρ', 'плотность жидкости', rho], ['V', 'объём тела', V], ['m', 'масса тела', m]];
      if (target.id === 'FA') {
        if (!V && rho && m && rho.v !== 0) { V = {v: m.v / rho.v, si: 'м³', raw: m.v / rho.v, rawUnit: 'м³', converted: false}; notes.push('Объём тела найден через массу и плотность: V = m / ρ.'); used.push(['V', 'объём тела', V]); }
        if (rho && V) {
          val = rho.v * g * V.v;
          return oneStep('arch-fa', TOPIC_ARCH, 'Сила Архимеда: F = ρж·g·V', used, target, 'На тело, полностью погружённое в жидкость, действует выталкивающая сила, равная весу вытесненной жидкости: Fа = ρж·g·V, где V — объём погружённой части тела. Принято g = ' + fmt(g) + ' м/с².', 'Fа = ρж · g · V', chain('Fа = ρж · g · V', fmt(rho.v) + ' · ' + fmt(g) + ' · ' + fmt(V.v), val, 'Н'), val, 'Н', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для силы Архимеда нужны плотность жидкости и объём погружённой части тела. ' + lack([['плотность жидкости ρж', !!rho], ['объём V', !!V]]));
      }
      if (target.id === 'V') {
        if (FA && rho && rho.v * g !== 0) {
          val = FA.v / (rho.v * g);
          return oneStep('arch-v', TOPIC_ARCH, 'Объём тела через силу Архимеда', used.concat([['Fа', 'сила Архимеда', FA]]), target, 'Из формулы Fа = ρж·g·V объём равен V = Fа / (ρж·g).', 'V = Fа / (ρж · g)', chain('V = Fа / (ρж · g)', fmt(FA.v) + ' / (' + fmt(rho.v) + ' · ' + fmt(g) + ')', val, 'м³'), val, 'м³', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для объёма нужны сила Архимеда и плотность жидкости. ' + lack([['сила Архимеда Fа', !!FA], ['плотность жидкости ρж', !!rho]]));
      }
      if (target.id === 'rhoL') {
        if (FA && V && g * V.v !== 0) {
          val = FA.v / (g * V.v);
          return oneStep('arch-rho', TOPIC_ARCH, 'Плотность жидкости через силу Архимеда', used.concat([['Fа', 'сила Архимеда', FA]]), target, 'Из формулы Fа = ρж·g·V плотность жидкости равна ρж = Fа / (g·V).', 'ρж = Fа / (g · V)', chain('ρж = Fа / (g · V)', fmt(FA.v) + ' / (' + fmt(g) + ' · ' + fmt(V.v) + ')', val, 'кг/м³'), val, 'кг/м³', notes.concat(['Принято g = ' + fmt(g) + ' м/с².']));
        }
        return fail('Для плотности жидкости нужны сила Архимеда и объём тела. ' + lack([['сила Архимеда Fа', !!FA], ['объём V', !!V]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на силу Архимеда.');
    }
  };

  /* ---------- закон Ома для участка цепи ---------- */
  var H_OHM = {
    id: 'ohm',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/закон[А-Яа-яЁёA-Za-z0-9_]*\s+ома/i.test(t)) s += 6;
      if (/сил[А-Яа-яЁёA-Za-z0-9_]*\s+тока/i.test(t) && /напряжени|сопротивлени/i.test(t)) s += 3;
      if (/напряжени/i.test(t) && /сопротивлени/i.test(t)) s += 3;
      if (/(?:ампер|вольт)/i.test(t)) s += 1;
      return s;
    },
    targets: [
      {id: 'I', re: /сил[А-Яа-яЁёA-Za-z0-9_]*\s+тока|(?<![А-Яа-яЁёA-Za-z0-9_])I(?![А-Яа-яЁёA-Za-z0-9_])|ток[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'сила тока', symbol: 'I', unit: 'А'},
      {id: 'U', re: /напряжени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])U(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'напряжение', symbol: 'U', unit: 'В'},
      {id: 'R', re: /сопротивлени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])R(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'сопротивление', symbol: 'R', unit: 'Ом'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['I', 'U', 'R']); if (cf) return cf;
      if (!target) return fail('Закон Ома распознан, но не указано, что нужно найти (силу тока, напряжение или сопротивление).');
      var I = q.I, U = q.U, R = q.R, val;
      var used = [['I', 'сила тока', I], ['U', 'напряжение', U], ['R', 'сопротивление', R]];
      if (target.id === 'I') {
        if (U && R) {
          if (R.v === 0) return fail('Сопротивление равно нулю — силу тока определить нельзя.');
          val = U.v / R.v;
          return oneStep('ohm-i', TOPIC_OHM, 'Закон Ома: находим силу тока', used, target, 'Сила тока на участке цепи прямо пропорциональна напряжению и обратно пропорциональна сопротивлению: I = U / R.', 'I = U / R', chain('I = U / R', fmt(U.v) + ' / ' + fmt(R.v), val, 'А'), val, 'А');
        }
        return fail('Для силы тока по закону Ома нужны напряжение и сопротивление. ' + lack([['напряжение U', !!U], ['сопротивление R', !!R]]));
      }
      if (target.id === 'U') {
        if (I && R) {
          val = I.v * R.v;
          return oneStep('ohm-u', TOPIC_OHM, 'Закон Ома: находим напряжение', used, target, 'Напряжение на участке цепи равно произведению силы тока на сопротивление: U = I·R.', 'U = I · R', chain('U = I · R', fmt(I.v) + ' · ' + fmt(R.v), val, 'В'), val, 'В');
        }
        return fail('Для напряжения по закону Ома нужны сила тока и сопротивление. ' + lack([['сила тока I', !!I], ['сопротивление R', !!R]]));
      }
      if (target.id === 'R') {
        if (U && I && I.v !== 0) {
          val = U.v / I.v;
          return oneStep('ohm-r', TOPIC_OHM, 'Закон Ома: находим сопротивление', used, target, 'Из закона Ома I = U / R сопротивление равно R = U / I.', 'R = U / I', chain('R = U / I', fmt(U.v) + ' / ' + fmt(I.v), val, 'Ом'), val, 'Ом');
        }
        return fail('Для сопротивления по закону Ома нужны напряжение и сила тока. ' + lack([['напряжение U', !!U], ['сила тока I', !!I]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на закон Ома.');
    }
  };

  /* ---------- соединение проводников ---------- */
  var H_CIRCUIT = {
    id: 'circuit',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/последовательн|параллельн|соедин[её]н/i.test(t) && /(?:резистор|проводник|сопротивлени|ламп|участк|цеп)/i.test(t)) s += 6;
      if (/общ[А-Яа-яЁёA-Za-z0-9_]*\s+сопротивлени/i.test(t)) s += 4;
      return s;
    },
    targets: [
      {id: 'Rtot', re: /общ[А-Яа-яЁёA-Za-z0-9_]*\s+сопротивлени[А-Яа-яЁёA-Za-z0-9_]*|Rобщ|суммарн[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'общее сопротивление', symbol: 'R', unit: 'Ом'},
      {id: 'R1', re: /(?<![А-Яа-яЁёA-Za-z0-9_])R1(?![А-Яа-яЁёA-Za-z0-9_])|перв[А-Яа-яЁёA-Za-z0-9_]*\s+(?:проводник|резистор|сопротивлени)/i, label: 'сопротивление R1', symbol: 'R1', unit: 'Ом'},
      {id: 'R2', re: /(?<![А-Яа-яЁёA-Za-z0-9_])R2(?![А-Яа-яЁёA-Za-z0-9_])|втор[А-Яа-яЁёA-Za-z0-9_]*\s+(?:проводник|резистор|сопротивлени)/i, label: 'сопротивление R2', symbol: 'R2', unit: 'Ом'},
      {id: 'I', re: /сил[А-Яа-яЁёA-Za-z0-9_]*\s+тока|ток[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])I(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'сила тока', symbol: 'I', unit: 'А'},
      {id: 'U', re: /напряжени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])U(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'напряжение', symbol: 'U', unit: 'В'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['R1', 'R2', 'Rtot', 'I', 'U']); if (cf) return cf;
      if (!target) return fail('Задача на соединение проводников распознана, но не указано, что нужно найти.');
      var t = ctx.text;
      var pos = /последовательн/i.test(t), par = /параллельн/i.test(t);
      if (pos && par) return fail('В условии упомянуты и последовательное, и параллельное соединение — схема неоднозначна.');
      if (!pos && !par) return fail('Не указано, как соединены проводники (последовательно или параллельно).');
      var R1 = q.R1, R2 = q.R2, Rtot = q.Rtot, I = q.I, U = q.U, val, notes = [];
      if (!R1 && !R2 && q.R) {
        var rts = [], arr = ctx.byDim.resistance || [], k2;
        for (k2 = 0; k2 < arr.length; k2++) { if (!arr[k2].slot || arr[k2].slot === 'R' || arr[k2].slot === 'R1' || arr[k2].slot === 'R2') rts.push(makeQty(arr[k2].value, arr[k2].unit, SLOT_INFO.R, false)); }
        if (rts.length >= 2) { R1 = rts[0]; R2 = rts[1]; notes.push('Два сопротивления из условия приняты за R1 и R2 в порядке упоминания.'); }
      }
      var used = [['R1', 'сопротивление R1', R1], ['R2', 'сопротивление R2', R2], ['I', 'сила тока', I], ['U', 'напряжение', U]];
      function total(a, b) { return pos ? a + b : a * b / (a + b); }
      var fsym = pos ? 'R = R1 + R2' : '1/R = 1/R1 + 1/R2';
      var expl = pos ? 'При последовательном соединении общее сопротивление равно сумме сопротивлений проводников: R = R1 + R2.' : 'При параллельном соединении складываются величины, обратные сопротивлениям: 1/R = 1/R1 + 1/R2, откуда R = R1·R2 / (R1 + R2).';
      var id = pos ? 'circuit-series-' : 'circuit-parallel-';
      if (target.id === 'Rtot') {
        if (R1 && R2) {
          val = total(R1.v, R2.v);
          var nums = pos ? (fmt(R1.v) + ' + ' + fmt(R2.v)) : (fmt(R1.v) + ' · ' + fmt(R2.v) + ' / (' + fmt(R1.v) + ' + ' + fmt(R2.v) + ')');
          return oneStep(id + 'r', TOPIC_CIRCUIT, pos ? 'Последовательное соединение: общее сопротивление' : 'Параллельное соединение: общее сопротивление', used, target, expl, fsym, chain(fsym, nums, val, 'Ом'), val, 'Ом');
        }
        return fail('Для общего сопротивления нужны сопротивления обоих проводников (R1 и R2). ' + lack([['сопротивление R1', !!R1], ['сопротивление R2', !!R2]]));
      }
      if (target.id === 'R1' || target.id === 'R2') {
        var known = target.id === 'R1' ? R2 : R1, other = target.id === 'R1' ? 'R2' : 'R1';
        if (Rtot && known) {
          if (pos) { val = Rtot.v - known.v; }
          else { if (known.v === Rtot.v) return fail('При параллельном соединении общее сопротивление меньше каждого из сопротивлений — данные противоречивы.'); val = Rtot.v * known.v / (known.v - Rtot.v); }
          if (val <= 0) return fail('С такими данными сопротивление получается неположительным — проверьте условие.');
          used.push(['R', 'общее сопротивление', Rtot]);
          return oneStep(id + 'r1', TOPIC_CIRCUIT, 'Соединение проводников: находим неизвестное сопротивление', used, target, expl, fsym, chain(fsym, pos ? (fmt(Rtot.v) + ' − ' + fmt(known.v)) : (fmt(Rtot.v) + ' · ' + fmt(known.v) + ' / (' + fmt(known.v) + ' − ' + fmt(Rtot.v) + ')'), val, 'Ом'), val, 'Ом');
        }
        return fail('Для нахождения сопротивления нужны общее сопротивление и сопротивление второго проводника. ' + lack([['общее сопротивление R', !!Rtot], ['сопротивление ' + other, !!known]]));
      }
      if (target.id === 'I' || target.id === 'U') {
        var rt = Rtot ? Rtot.v : ((R1 && R2) ? total(R1.v, R2.v) : null);
        if (rt === null) return fail('Для нахождения силы тока или напряжения нужно общее сопротивление (или R1 и R2). ' + lack([['общее сопротивление R', !!Rtot], ['сопротивление R1', !!R1], ['сопротивление R2', !!R2]]));
        if (target.id === 'I') {
          if (!U) return fail('Для силы тока нужно напряжение на участке цепи. ' + lack([['напряжение U', !!U]]));
          val = U.v / rt;
          return oneStep(id + 'i', TOPIC_CIRCUIT, 'Соединение проводников: общая сила тока', used, target, 'По закону Ома общая сила тока равна I = U / R, где R — общее сопротивление участка.', 'I = U / R', chain('I = U / R', fmt(U.v) + ' / ' + fmt(rt), val, 'А'), val, 'А');
        }
        if (!I) return fail('Для напряжения нужна сила тока в цепи. ' + lack([['сила тока I', !!I]]));
        val = I.v * rt;
        return oneStep(id + 'u', TOPIC_CIRCUIT, 'Соединение проводников: общее напряжение', used, target, 'По закону Ома напряжение на участке равно U = I·R, где R — общее сопротивление.', 'U = I · R', chain('U = I · R', fmt(I.v) + ' · ' + fmt(rt), val, 'В'), val, 'В');
      }
      return fail('Не удалось определить, что нужно найти в задаче на соединение проводников.');
    }
  };

  /* ---------- работа и мощность тока, закон Джоуля — Ленца ---------- */
  var H_CURWORK = {
    id: 'curwork',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/работ[А-Яа-яЁёA-Za-z0-9_]*\s+(?:электрическ[А-Яа-яЁёA-Za-z0-9_]*\s+|постоянного\s+)?тока|работу\s+тока|работа\s+тока/i.test(t)) s += 5;
      if (/мощност[А-Яа-яЁёA-Za-z0-9_]*\s+(?:тока|электро|ламп|нагревател|прибор|электродвигател|чайник|утюг|плитк)/i.test(t)) s += 4;
      if (/джоул|ленц/i.test(t)) s += 4;
      if (/электроплитк|кипятильник|нагревательн[А-Яа-яЁёA-Za-z0-9_]*\s+элемент|спирал[А-Яа-яЁёA-Za-z0-9_]*\s+(?:плитк|обогреват|чайник)/i.test(t)) s += 4;
      if (/(?:напряжени|сила\s+тока|сопротивлени)[^.;]{0,50}(?:напряжени|сила\s+тока|сопротивлени)/i.test(t)) s += 2;
      if (/(?<![А-Яа-яЁёA-Za-z0-9_])(?:U|I|R)\s*=/.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'Q', re: /(?<![А-Яа-яЁёA-Za-z0-9_])Q(?![А-Яа-яЁёA-Za-z0-9_])|количеств[А-Яа-яЁёA-Za-z0-9_]*\s+теплот[А-Яа-яЁёA-Za-z0-9_]*|теплот[А-Яа-яЁёA-Za-z0-9_]*|выделит[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'количество теплоты', symbol: 'Q', unit: 'Дж'},
      {id: 'work', re: /(?<![А-Яа-яЁёA-Za-z0-9_])A(?![А-Яа-яЁёA-Za-z0-9_])|работ[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'работа тока', symbol: 'A', unit: 'Дж'},
      {id: 'power', re: /(?<![А-Яа-яЁёA-Za-z0-9_])P(?![А-Яа-яЁёA-Za-z0-9_])|мощност[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'мощность тока', symbol: 'P', unit: 'Вт'},
      {id: 'I', re: /сил[А-Яа-яЁёA-Za-z0-9_]*\s+тока|ток[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])I(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'сила тока', symbol: 'I', unit: 'А'},
      {id: 'U', re: /напряжени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])U(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'напряжение', symbol: 'U', unit: 'В'},
      {id: 'R', re: /сопротивлени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])R(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'сопротивление', symbol: 'R', unit: 'Ом'},
      {id: 't', re: /(?<![А-Яа-яЁёA-Za-z0-9_])t(?![А-Яа-яЁёA-Za-z0-9_])|время[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'время', symbol: 't', unit: 'с'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['I', 'U', 'R', 't', 'work', 'power', 'Q']); if (cf) return cf;
      if (!target) return fail('Задача на работу и мощность тока распознана, но не указано, что нужно найти.');
      var I = q.I, U = q.U, R = q.R, t = q.t, A = q.work, P = q.power, Q = q.Q, val, notes = [];
      var used = [['I', 'сила тока', I], ['U', 'напряжение', U], ['R', 'сопротивление', R], ['t', 'время', t], ['A', 'работа', A], ['P', 'мощность', P], ['Q', 'количество теплоты', Q]];
      var id = 'curwork-' + target.id;
      if (target.id === 'work') {
        if (U && I && t) { val = U.v * I.v * t.v; return oneStep(id, TOPIC_CURWORK, 'Работа электрического тока: A = U·I·t', used, target, 'Работа электрического тока равна произведению напряжения, силы тока и времени: A = U·I·t.', 'A = U · I · t', chain('A = U · I · t', fmt(U.v) + ' · ' + fmt(I.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        if (P && t) { val = P.v * t.v; return oneStep(id + '-pt', TOPIC_CURWORK, 'Работа тока через мощность: A = P·t', used, target, 'Работа тока равна произведению мощности на время: A = P·t.', 'A = P · t', chain('A = P · t', fmt(P.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        if (I && R && t) { val = I.v * I.v * R.v * t.v; return oneStep(id + '-irt', TOPIC_CURWORK, 'Работа тока через закон Джоуля — Ленца: A = I²·R·t', used, target, 'Если известно сопротивление, работу (и количество выделившейся теплоты) находят по закону Джоуля — Ленца: A = I²·R·t.', 'A = I² · R · t', chain('A = I² · R · t', fmt(I.v) + '² · ' + fmt(R.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        return fail('Для работы тока нужны напряжение, сила тока и время (либо мощность и время). ' + lack([['напряжение U', !!U], ['сила тока I', !!I], ['время t', !!t], ['мощность P', !!P]]));
      }
      if (target.id === 'power') {
        if (U && I) { val = U.v * I.v; return oneStep(id, TOPIC_CURWORK, 'Мощность электрического тока: P = U·I', used, target, 'Мощность тока равна произведению напряжения на силу тока: P = U·I.', 'P = U · I', chain('P = U · I', fmt(U.v) + ' · ' + fmt(I.v), val, 'Вт'), val, 'Вт'); }
        if (I && R) { val = I.v * I.v * R.v; return oneStep(id + '-ir', TOPIC_CURWORK, 'Мощность через силу тока и сопротивление: P = I²·R', used, target, 'По закону Ома U = I·R, поэтому P = U·I = I²·R.', 'P = I² · R', chain('P = I² · R', fmt(I.v) + '² · ' + fmt(R.v), val, 'Вт'), val, 'Вт'); }
        if (U && R && R.v !== 0) { val = U.v * U.v / R.v; return oneStep(id + '-ur', TOPIC_CURWORK, 'Мощность через напряжение и сопротивление: P = U² / R', used, target, 'По закону Ома I = U/R, поэтому P = U·I = U² / R.', 'P = U² / R', chain('P = U² / R', fmt(U.v) + '² / ' + fmt(R.v), val, 'Вт'), val, 'Вт'); }
        if (A && t && t.v !== 0) { val = A.v / t.v; return oneStep(id + '-at', TOPIC_CURWORK, 'Мощность через работу и время: P = A / t', used, target, 'Мощность — работа тока за единицу времени: P = A / t.', 'P = A / t', chain('P = A / t', fmt(A.v) + ' / ' + fmt(t.v), val, 'Вт'), val, 'Вт'); }
        return fail('Для мощности тока нужны напряжение и сила тока (или сила тока и сопротивление, напряжение и сопротивление). ' + lack([['напряжение U', !!U], ['сила тока I', !!I], ['сопротивление R', !!R]]));
      }
      if (target.id === 'Q') {
        if (I && R && t) { val = I.v * I.v * R.v * t.v; return oneStep(id, TOPIC_CURWORK, 'Закон Джоуля — Ленца: Q = I²·R·t', used, target, 'Количество теплоты, выделяемое проводником с током, равно Q = I²·R·t.', 'Q = I² · R · t', chain('Q = I² · R · t', fmt(I.v) + '² · ' + fmt(R.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        if (U && I && t) { val = U.v * I.v * t.v; return oneStep(id + '-uit', TOPIC_CURWORK, 'Количество теплоты через напряжение и силу тока: Q = U·I·t', used, target, 'По закону Джоуля — Ленца Q = I²·R·t, а так как U = I·R, то Q = U·I·t.', 'Q = U · I · t', chain('Q = U · I · t', fmt(U.v) + ' · ' + fmt(I.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        if (U && R && t && R.v !== 0) { val = U.v * U.v * t.v / R.v; return oneStep(id + '-urt', TOPIC_CURWORK, 'Количество теплоты через напряжение и сопротивление: Q = U²·t / R', used, target, 'Так как I = U/R, закон Джоуля — Ленца можно записать: Q = U²·t / R.', 'Q = U² · t / R', chain('Q = U² · t / R', fmt(U.v) + '² · ' + fmt(t.v) + ' / ' + fmt(R.v), val, 'Дж'), val, 'Дж'); }
        if (P && t) { val = P.v * t.v; return oneStep(id + '-pt', TOPIC_CURWORK, 'Количество теплоты через мощность и время: Q = P·t', used, target, 'Вся работа тока перешла в теплоту: Q = A = P·t.', 'Q = P · t', chain('Q = P · t', fmt(P.v) + ' · ' + fmt(t.v), val, 'Дж'), val, 'Дж'); }
        return fail('Для количества теплоты по закону Джоуля — Ленца нужны сила тока, сопротивление и время (или напряжение с силой тока и временем). ' + lack([['сила тока I', !!I], ['сопротивление R', !!R], ['время t', !!t], ['напряжение U', !!U]]));
      }
      if (target.id === 'I') {
        if (U && R && R.v !== 0) { val = U.v / R.v; return oneStep(id, TOPIC_CURWORK, 'Сила тока по закону Ома: I = U / R', used, target, 'По закону Ома для участка цепи I = U / R.', 'I = U / R', chain('I = U / R', fmt(U.v) + ' / ' + fmt(R.v), val, 'А'), val, 'А'); }
        if (P && U && U.v !== 0) { val = P.v / U.v; return oneStep(id + '-pu', TOPIC_CURWORK, 'Сила тока через мощность и напряжение: I = P / U', used, target, 'Из формулы мощности P = U·I сила тока равна I = P / U.', 'I = P / U', chain('I = P / U', fmt(P.v) + ' / ' + fmt(U.v), val, 'А'), val, 'А'); }
        if (A && U && t && U.v * t.v !== 0) { val = A.v / (U.v * t.v); return oneStep(id + '-aut', TOPIC_CURWORK, 'Сила тока через работу, напряжение и время: I = A / (U·t)', used, target, 'Из формулы A = U·I·t сила тока равна I = A / (U·t).', 'I = A / (U · t)', chain('I = A / (U · t)', fmt(A.v) + ' / (' + fmt(U.v) + ' · ' + fmt(t.v) + ')', val, 'А'), val, 'А'); }
        if (Q && R && t && R.v * t.v > 0) { val = Math.sqrt(Q.v / (R.v * t.v)); return oneStep(id + '-qrt', TOPIC_CURWORK, 'Сила тока через закон Джоуля — Ленца: I = √(Q / (R·t))', used, target, 'Из формулы Q = I²·R·t сила тока равна I = √(Q / (R·t)).', 'I = √(Q / (R · t))', chain('I = √(Q / (R · t))', '√(' + fmt(Q.v) + ' / (' + fmt(R.v) + ' · ' + fmt(t.v) + '))', val, 'А'), val, 'А'); }
        return fail('Для силы тока нужны напряжение и сопротивление (или мощность и напряжение). ' + lack([['напряжение U', !!U], ['сопротивление R', !!R], ['мощность P', !!P]]));
      }
      if (target.id === 'U') {
        if (I && R) { val = I.v * R.v; return oneStep(id, TOPIC_CURWORK, 'Напряжение по закону Ома: U = I·R', used, target, 'По закону Ома напряжение равно U = I·R.', 'U = I · R', chain('U = I · R', fmt(I.v) + ' · ' + fmt(R.v), val, 'В'), val, 'В'); }
        if (P && I && I.v !== 0) { val = P.v / I.v; return oneStep(id + '-pi', TOPIC_CURWORK, 'Напряжение через мощность и силу тока: U = P / I', used, target, 'Из формулы мощности P = U·I напряжение равно U = P / I.', 'U = P / I', chain('U = P / I', fmt(P.v) + ' / ' + fmt(I.v), val, 'В'), val, 'В'); }
        if (A && I && t && I.v * t.v !== 0) { val = A.v / (I.v * t.v); return oneStep(id + '-ait', TOPIC_CURWORK, 'Напряжение через работу, силу тока и время: U = A / (I·t)', used, target, 'Из формулы A = U·I·t напряжение равно U = A / (I·t).', 'U = A / (I · t)', chain('U = A / (I · t)', fmt(A.v) + ' / (' + fmt(I.v) + ' · ' + fmt(t.v) + ')', val, 'В'), val, 'В'); }
        return fail('Для напряжения нужны сила тока и сопротивление (или мощность и сила тока). ' + lack([['сила тока I', !!I], ['сопротивление R', !!R], ['мощность P', !!P]]));
      }
      if (target.id === 't') {
        if (A && U && I && U.v * I.v !== 0) { val = A.v / (U.v * I.v); return oneStep(id, TOPIC_CURWORK, 'Время из формулы работы тока: t = A / (U·I)', used, target, 'Из формулы A = U·I·t время равно t = A / (U·I).', 't = A / (U · I)', chain('t = A / (U · I)', fmt(A.v) + ' / (' + fmt(U.v) + ' · ' + fmt(I.v) + ')', val, 'с'), val, 'с'); }
        if (A && P && P.v !== 0) { val = A.v / P.v; return oneStep(id + '-ap', TOPIC_CURWORK, 'Время через работу и мощность: t = A / P', used, target, 'Из формулы A = P·t время равно t = A / P.', 't = A / P', chain('t = A / P', fmt(A.v) + ' / ' + fmt(P.v), val, 'с'), val, 'с'); }
        if (Q && I && R && I.v * I.v * R.v !== 0) { val = Q.v / (I.v * I.v * R.v); return oneStep(id + '-q', TOPIC_CURWORK, 'Время из закона Джоуля — Ленца: t = Q / (I²·R)', used, target, 'Из формулы Q = I²·R·t время равно t = Q / (I²·R).', 't = Q / (I² · R)', chain('t = Q / (I² · R)', fmt(Q.v) + ' / (' + fmt(I.v) + '² · ' + fmt(R.v) + ')', val, 'с'), val, 'с'); }
        return fail('Для времени нужны работа (или теплота) и напряжение с силой тока, либо работа и мощность. ' + lack([['работа A', !!A], ['теплота Q', !!Q], ['напряжение U', !!U], ['сила тока I', !!I], ['мощность P', !!P]]));
      }
      if (target.id === 'R') {
        if (U && I && I.v !== 0) { val = U.v / I.v; return oneStep(id, TOPIC_CURWORK, 'Сопротивление по закону Ома: R = U / I', used, target, 'По закону Ома сопротивление равно R = U / I.', 'R = U / I', chain('R = U / I', fmt(U.v) + ' / ' + fmt(I.v), val, 'Ом'), val, 'Ом'); }
        if (P && I && I.v !== 0) { val = P.v / (I.v * I.v); return oneStep(id + '-pi', TOPIC_CURWORK, 'Сопротивление через мощность и силу тока: R = P / I²', used, target, 'Из формулы P = I²·R сопротивление равно R = P / I².', 'R = P / I²', chain('R = P / I²', fmt(P.v) + ' / ' + fmt(I.v) + '²', val, 'Ом'), val, 'Ом'); }
        if (U && P && P.v !== 0) { val = U.v * U.v / P.v; return oneStep(id + '-up', TOPIC_CURWORK, 'Сопротивление через напряжение и мощность: R = U² / P', used, target, 'Из формулы P = U² / R сопротивление равно R = U² / P.', 'R = U² / P', chain('R = U² / P', fmt(U.v) + '² / ' + fmt(P.v), val, 'Ом'), val, 'Ом'); }
        if (Q && I && t && I.v * I.v * t.v !== 0) { val = Q.v / (I.v * I.v * t.v); return oneStep(id + '-q', TOPIC_CURWORK, 'Сопротивление через закон Джоуля — Ленца: R = Q / (I²·t)', used, target, 'Из формулы Q = I²·R·t сопротивление равно R = Q / (I²·t).', 'R = Q / (I² · t)', chain('R = Q / (I² · t)', fmt(Q.v) + ' / (' + fmt(I.v) + '² · ' + fmt(t.v) + ')', val, 'Ом'), val, 'Ом'); }
        return fail('Для сопротивления нужны напряжение и сила тока (или мощность с силой тока либо напряжением). ' + lack([['напряжение U', !!U], ['сила тока I', !!I], ['мощность P', !!P]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на работу и мощность тока.');
    }
  };

  /* ---------- количество теплоты при нагревании/охлаждении ---------- */
  var H_HEAT = {
    id: 'heat',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/нагре|охлад/i.test(t)) s += 4;
      if (/удельн[А-Яа-яЁёA-Za-z0-9_]*\s+тепло[её]мкост|тепло[её]мкост/i.test(t)) s += 4;
      if (/количеств[А-Яа-яЁёA-Za-z0-9_]*\s+теплот/i.test(t)) s += 2;
      if (/температур|градус|°\s*[CС]/i.test(t)) s += 2;
      return s;
    },
    targets: [
      {id: 'Q', re: /(?<![А-Яа-яЁёA-Za-z0-9_])Q(?![А-Яа-яЁёA-Za-z0-9_])|количеств[А-Яа-яЁёA-Za-z0-9_]*\s+теплот[А-Яа-яЁёA-Za-z0-9_]*|теплот[А-Яа-яЁёA-Za-z0-9_]*|выдел[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'количество теплоты', symbol: 'Q', unit: 'Дж'},
      {id: 'c', re: /тепло[её]мкост[А-Яа-яЁёA-Za-z0-9_]*|удельн[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'удельная теплоёмкость', symbol: 'c', unit: 'Дж/(кг·°С)'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'},
      {id: 'dt', re: /изменени[А-Яа-яЁёA-Za-z0-9_]*\s+температур[А-Яа-яЁёA-Za-z0-9_]*|на\s+сколько|Δ\s*t|температур[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'изменение температуры', symbol: 'Δt', unit: '°C'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['m', 'c', 'dt', 'Q']); if (cf) return cf;
      if (!target) return fail('Задача на нагревание или охлаждение распознана, но не указано, что нужно найти.');
      var Q = q.Q, m = q.m, c = q.c, dt = q.dt || extractDeltaT(ctx), val, notes = [], tab;
      var used = [['m', 'масса', m], ['c', 'удельная теплоёмкость', c], ['Δt', 'изменение температуры', dt], ['Q', 'количество теплоты', Q]];
      if (!c) {
        tab = tableLookup(ctx.text, C_TABLE);
        if (tab) { c = {v: tab.value, si: 'Дж/(кг·°С)', raw: tab.value, rawUnit: 'Дж/(кг·°С)', converted: false}; notes.push('Удельная теплоёмкость ' + tab.name + ' взята из таблицы: c = ' + fmt(c.v) + ' Дж/(кг·°С).'); used[1] = ['c', 'удельная теплоёмкость (табличное значение)', c]; }
      }
      var cool = /охлад|остыв|остынет|отдаст/i.test(ctx.text);
      if (target.id === 'Q') {
        if (c && m && dt) {
          val = c.v * m.v * dt.v;
          return oneStep('heat-q', TOPIC_HEAT, 'Количество теплоты при ' + (cool ? 'охлаждении' : 'нагревании') + ': Q = c·m·Δt', used, target,
            'Количество теплоты, необходимое для нагревания тела (или выделяющееся при охлаждении), равно Q = c·m·Δt, где c — удельная теплоёмкость вещества, m — масса, Δt — изменение температуры. Δt = ' + fmt(dt.v) + ' °C' + (dt.how ? ' (' + dt.how + ')' : '') + '.', 'Q = c · m · Δt',
            chain('Q = c · m · Δt', fmt(c.v) + ' · ' + fmt(m.v) + ' · ' + fmt(dt.v), val, 'Дж'), val, 'Дж', notes);
        }
        if (!dt) return fail('Не удалось определить изменение температуры Δt. Укажите, на сколько градусов нагрели (охладили) тело, например «нагрели на 20 °C» или «температура повысилась от 20 до 70 °C».');
        return fail('Для количества теплоты нужны удельная теплоёмкость, масса и изменение температуры. ' + lack([['удельная теплоёмкость c', !!c], ['масса m', !!m], ['изменение температуры Δt', !!dt]]));
      }
      if (target.id === 'dt') {
        if (Q && c && m && c.v * m.v !== 0) {
          val = Q.v / (c.v * m.v);
          return oneStep('heat-dt', TOPIC_HEAT, 'Изменение температуры: Δt = Q / (c·m)', [['Q', 'количество теплоты', Q], ['c', 'удельная теплоёмкость', c], ['m', 'масса', m]], target,
            'Из формулы Q = c·m·Δt изменение температуры равно Δt = Q / (c·m).', 'Δt = Q / (c · m)',
            chain('Δt = Q / (c · m)', fmt(Q.v) + ' / (' + fmt(c.v) + ' · ' + fmt(m.v) + ')', val, '°C'), val, '°C', notes);
        }
        return fail('Для изменения температуры нужны количество теплоты, удельная теплоёмкость и масса. ' + lack([['количество теплоты Q', !!Q], ['удельная теплоёмкость c', !!c], ['масса m', !!m]]));
      }
      if (target.id === 'm') {
        if (Q && c && dt && c.v * dt.v !== 0) {
          val = Q.v / (c.v * dt.v);
          return oneStep('heat-m', TOPIC_HEAT, 'Масса через количество теплоты: m = Q / (c·Δt)', [['Q', 'количество теплоты', Q], ['c', 'удельная теплоёмкость', c], ['Δt', 'изменение температуры', dt]], target,
            'Из формулы Q = c·m·Δt масса равна m = Q / (c·Δt).', 'm = Q / (c · Δt)',
            chain('m = Q / (c · Δt)', fmt(Q.v) + ' / (' + fmt(c.v) + ' · ' + fmt(dt.v) + ')', val, 'кг'), val, 'кг', notes);
        }
        return fail('Для массы нужны количество теплоты, удельная теплоёмкость и изменение температуры. ' + lack([['количество теплоты Q', !!Q], ['удельная теплоёмкость c', !!c], ['изменение температуры Δt', !!dt]]));
      }
      if (target.id === 'c') {
        if (Q && m && dt && m.v * dt.v !== 0) {
          val = Q.v / (m.v * dt.v);
          return oneStep('heat-c', TOPIC_HEAT, 'Удельная теплоёмкость: c = Q / (m·Δt)', [['Q', 'количество теплоты', Q], ['m', 'масса', m], ['Δt', 'изменение температуры', dt]], target,
            'Из формулы Q = c·m·Δt удельная теплоёмкость равна c = Q / (m·Δt).', 'c = Q / (m · Δt)',
            chain('c = Q / (m · Δt)', fmt(Q.v) + ' / (' + fmt(m.v) + ' · ' + fmt(dt.v) + ')', val, 'Дж/(кг·°С)'), val, 'Дж/(кг·°С)', notes);
        }
        return fail('Для удельной теплоёмкости нужны количество теплоты, масса и изменение температуры. ' + lack([['количество теплоты Q', !!Q], ['масса m', !!m], ['изменение температуры Δt', !!dt]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на нагревание или охлаждение.');
    }
  };

  /* ---------- сгорание топлива ---------- */
  var H_FUEL = {
    id: 'fuel',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/сгоран|сжечь|сжига|сожгл|сгорел|топлив/i.test(t)) s += 6;
      if (/удельн[А-Яа-яЁёA-Za-z0-9_]*\s+теплот[А-Яа-яЁёA-Za-z0-9_]*\s+сгоран/i.test(t)) s += 4;
      return s;
    },
    targets: [
      {id: 'Q', re: /(?<![А-Яа-яЁёA-Za-z0-9_])Q(?![А-Яа-яЁёA-Za-z0-9_])|теплот[А-Яа-яЁёA-Za-z0-9_]*|энерги[А-Яа-яЁёA-Za-z0-9_]*|выдел[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'количество теплоты', symbol: 'Q', unit: 'Дж'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса топлива', symbol: 'm', unit: 'кг'},
      {id: 'q', re: /сгорани[А-Яа-яЁёA-Za-z0-9_]*|удельн[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'удельная теплота сгорания', symbol: 'q', unit: 'Дж/кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['Q', 'm', 'mfuel', 'q']); if (cf) return cf;
      if (!target) return fail('Задача на сгорание топлива распознана, но не указано, что нужно найти.');
      var Q = q.Q, m = q.mfuel || q.m, qv = q.q, val, notes = [], tab;
      var used = [['m', 'масса топлива', m], ['q', 'удельная теплота сгорания', qv], ['Q', 'количество теплоты', Q]];
      if (!qv) {
        tab = tableLookup(ctx.text, Q_TABLE);
        if (tab && tab.value > 0) { qv = {v: tab.value, si: 'Дж/кг', raw: tab.value, rawUnit: 'Дж/кг', converted: false}; notes.push('Удельная теплота сгорания ' + tab.name + ' взята из таблицы: q = ' + tab.shown + ' = ' + fmt(qv.v) + ' Дж/кг.'); used[1] = ['q', 'удельная теплота сгорания (табличное значение)', qv]; }
      }
      if (target.id === 'Q') {
        if (qv && m) {
          val = qv.v * m.v;
          return oneStep('fuel-q', TOPIC_FUEL, 'Количество теплоты при сгорании топлива: Q = q·m', used, target,
            'При полном сгорании топлива выделяется количество теплоты Q = q·m, где q — удельная теплота сгорания топлива, m — его масса.', 'Q = q · m',
            chain('Q = q · m', fmt(qv.v) + ' · ' + fmt(m.v), val, 'Дж'), val, 'Дж', notes);
        }
        return fail('Для количества теплоты при сгорании нужны масса топлива и удельная теплота сгорания. ' + lack([['масса топлива m', !!m], ['удельная теплота сгорания q', !!qv]]));
      }
      if (target.id === 'm') {
        if (Q && qv && qv.v !== 0) {
          val = Q.v / qv.v;
          return oneStep('fuel-m', TOPIC_FUEL, 'Масса топлива: m = Q / q', used, target,
            'Из формулы Q = q·m масса сгоревшего топлива равна m = Q / q.', 'm = Q / q',
            chain('m = Q / q', fmt(Q.v) + ' / ' + fmt(qv.v), val, 'кг'), val, 'кг', notes);
        }
        return fail('Для массы топлива нужны количество теплоты и удельная теплота сгорания. ' + lack([['количество теплоты Q', !!Q], ['удельная теплота сгорания q', !!qv]]));
      }
      if (target.id === 'q') {
        if (Q && m && m.v !== 0) {
          val = Q.v / m.v;
          return oneStep('fuel-qv', TOPIC_FUEL, 'Удельная теплота сгорания: q = Q / m', used, target,
            'Из формулы Q = q·m удельная теплота сгорания равна q = Q / m.', 'q = Q / m',
            chain('q = Q / m', fmt(Q.v) + ' / ' + fmt(m.v), val, 'Дж/кг'), val, 'Дж/кг', notes);
        }
        return fail('Для удельной теплоты сгорания нужны количество теплоты и масса топлива. ' + lack([['количество теплоты Q', !!Q], ['масса топлива m', !!m]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на сгорание топлива.');
    }
  };

  /* ---------- КПД нагревателя ---------- */
  var H_HEATER = {
    id: 'heater',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/кпд|коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+полезн[А-Яа-яЁёA-Za-z0-9_]*\s+действ/i.test(t) && /(?:нагревател|плитк|горелк|котел|котл|чайник|печ|кипятильник|нагреван|топлив|сгора)/i.test(t)) s += 7;
      if (/кпд/i.test(t) && /(?:нагре|сгора|топлив)/i.test(t)) s += 3;
      return s;
    },
    targets: [
      {id: 'eta', re: /кпд|η|коэффициент[А-Яа-яЁёA-Za-z0-9_]*\s+полезн[А-Яа-яЁёA-Za-z0-9_]*\s+действ/i, label: 'КПД', symbol: 'η', unit: '%'},
      {id: 'Qp', re: /полезн[А-Яа-яЁёA-Za-z0-9_]*\s+(?:работ|количеств|теплот)|пошл[А-Яа-яЁёA-Za-z0-9_]*|Qп/i, label: 'полезная теплота', symbol: 'Qп', unit: 'Дж'},
      {id: 'Qz', re: /затраченн|затрат[А-Яа-яЁёA-Za-z0-9_]*|сгора|топлив|полн[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'затраченная энергия', symbol: 'Qз', unit: 'Дж'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['eta', 'Q', 'Qp', 'Az', 'Ap', 'c', 'm', 'dt', 'q', 'mfuel', 'm2']); if (cf) return cf;
      if (!target) return fail('Задача на КПД нагревателя распознана, но не указано, что нужно найти.');
      var eta = q.eta, Qp = q.Qp, Qz = q.Qz || q.Az || q.Q, mw = q.m, c = q.c, dt = q.dt || extractDeltaT(ctx), mf = q.mfuel || q.m2, qv = q.q, val, notes = [], tab;
      var used = [['η', 'КПД', eta], ['m', 'масса нагреваемой жидкости', mw], ['c', 'удельная теплоёмкость', c], ['Δt', 'изменение температуры', dt], ['mт', 'масса топлива', mf], ['q', 'удельная теплота сгорания', qv], ['Qп', 'полезное количество теплоты', Qp], ['Qз', 'затраченное количество теплоты', Qz]];
      var qpLine = '', qzLine = '';
      if (!Qp) {
        if (!c) {
          tab = tableLookup(ctx.text, C_TABLE);
          if (tab) { c = {v: tab.value, si: 'Дж/(кг·°С)', raw: tab.value, rawUnit: 'Дж/(кг·°С)', converted: false}; notes.push('Удельная теплоёмкость ' + tab.name + ' взята из таблицы: c = ' + fmt(c.v) + ' Дж/(кг·°С).'); used[2] = ['c', 'удельная теплоёмкость (таблица)', c]; }
        }
        if (c && mw && dt) { val = c.v * mw.v * dt.v; Qp = {v: val, si: 'Дж', raw: val, rawUnit: 'Дж', converted: false}; qpLine = 'Qп = c · m · Δt = ' + fmt(c.v) + ' · ' + fmt(mw.v) + ' · ' + fmt(dt.v) + ' = ' + fmt(val) + ' Дж'; used[6] = ['Qп', 'полезная теплота (на нагрев)', Qp]; }
      }
      if (!Qz) {
        if (!qv) {
          tab = tableLookup(ctx.text, Q_TABLE);
          if (tab && tab.value > 0) { qv = {v: tab.value, si: 'Дж/кг', raw: tab.value, rawUnit: 'Дж/кг', converted: false}; notes.push('Удельная теплота сгорания ' + tab.name + ' взята из таблицы: q = ' + tab.shown + ' = ' + fmt(qv.v) + ' Дж/кг.'); used[5] = ['q', 'удельная теплота сгорания (таблица)', qv]; }
        }
        if (qv && mf) { val = qv.v * mf.v; Qz = {v: val, si: 'Дж', raw: val, rawUnit: 'Дж', converted: false}; qzLine = 'Qз = q · m = ' + fmt(qv.v) + ' · ' + fmt(mf.v) + ' = ' + fmt(val) + ' Дж'; used[7] = ['Qз', 'затраченная энергия (сгорание топлива)', Qz]; }
      }
      var steps;
      if (target.id === 'eta') {
        if (!Qp || !Qz) return fail('Для КПД нагревателя нужны полезная теплота (на нагрев: c·m·Δt) и затраченная энергия (от сгорания топлива: q·m). ' + lack([['полезная теплота Qп', !!Qp], ['затраченная энергия Qз', !!Qz]]));
        if (Qz.v === 0) return fail('Затраченная энергия равна нулю — КПД определить нельзя.');
        val = Qp.v / Qz.v * 100;
        steps = [];
        if (qpLine || qzLine) steps.push(st('Полезная и затраченная энергия', 'Сначала найдём составляющие: полезная теплота идёт на нагрев, затраченная выделяется при сгорании топлива.', [qpLine, qzLine].filter(Boolean).join('; ')));
        steps.push(st('Анализ и формула', 'КПД нагревателя показывает, какая доля энергии сгоревшего топлива пошла на нагревание: η = Qп / Qз · 100%.', 'η = Qп / Qз · 100%'));
        steps.push(st('Подстановка и расчёт', 'Подставим найденные значения.', chain('η = Qп / Qз · 100%', fmt(Qp.v) + ' / ' + fmt(Qz.v) + ' · 100', val, '%')));
        return build('heater-eta', TOPIC_HEATER, 'КПД нагревателя: η = Qп / Qз · 100%', used, target, ['Qп = c · m · Δt', 'Qз = q · m', 'η = Qп / Qз · 100%'], steps, val, '%', notes);
      }
      if (target.id === 'Qp') {
        if (eta && Qz) { val = eta.v / 100 * Qz.v; return oneStep('heater-qp', TOPIC_HEATER, 'Полезная теплота через КПД', [['η', 'КПД', eta], ['Qз', 'затраченная энергия', Qz]], target, 'Из формулы η = Qп / Qз · 100% полезная теплота равна Qп = η·Qз / 100%.', 'Qп = η · Qз / 100%', chain('Qп = η · Qз / 100%', fmt(eta.v) + ' · ' + fmt(Qz.v) + ' / 100', val, 'Дж'), val, 'Дж'); }
        return fail('Для полезной теплоты нужны КПД и затраченная энергия. ' + lack([['КПД η', !!eta], ['затраченная энергия Qз', !!Qz]]));
      }
      if (target.id === 'Qz') {
        if (eta && Qp && eta.v !== 0) { val = Qp.v / (eta.v / 100); return oneStep('heater-qz', TOPIC_HEATER, 'Затраченная энергия через КПД', [['η', 'КПД', eta], ['Qп', 'полезная теплота', Qp]], target, 'Из формулы η = Qп / Qз · 100% затраченная энергия равна Qз = Qп / (η/100%) = Qп·100% / η.', 'Qз = Qп · 100% / η', chain('Qз = Qп · 100% / η', fmt(Qp.v) + ' · 100 / ' + fmt(eta.v), val, 'Дж'), val, 'Дж'); }
        return fail('Для затраченной энергии нужны КПД и полезная теплота. ' + lack([['КПД η', !!eta], ['полезная теплота Qп', !!Qp]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на КПД нагревателя.');
    }
  };

  /* ---------- скорость волны ---------- */
  var H_WAVE = {
    id: 'wave',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/волн/i.test(t) && /(?:скорост|длин|частот|распростран|λ|ν)/i.test(t)) s += 6;
      return s;
    },
    targets: [
      {id: 'v', re: /(?<![А-Яа-яЁёA-Za-z0-9_])v(?![А-Яа-яЁёA-Za-z0-9_])|скорост[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'скорость волны', symbol: 'v', unit: 'м/с'},
      {id: 'lambda', re: /λ|длин[А-Яа-яЁёA-Za-z0-9_]*\s+волн[А-Яа-яЁёA-Za-z0-9_]*|длин[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'длина волны', symbol: 'λ', unit: 'м'},
      {id: 'nu', re: /(?<![А-Яа-яЁёA-Za-z0-9_])ν(?![А-Яа-яЁёA-Za-z0-9_])|частот[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'частота', symbol: 'ν', unit: 'Гц'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['v', 'lambda', 'nu']); if (cf) return cf;
      if (!target) return fail('Задача на волны распознана, но не указано, что нужно найти.');
      var v = q.v, lam = q.lambda, nu = q.nu, val;
      var used = [['v', 'скорость волны', v], ['λ', 'длина волны', lam], ['ν', 'частота', nu]];
      if (target.id === 'v') {
        if (lam && nu) { val = lam.v * nu.v; return oneStep('wave-v', TOPIC_WAVE, 'Скорость волны: v = λ·ν', used, target, 'Скорость распространения волны равна произведению длины волны на частоту: v = λ·ν.', 'v = λ · ν', chain('v = λ · ν', fmt(lam.v) + ' · ' + fmt(nu.v), val, 'м/с'), val, 'м/с'); }
        return fail('Для скорости волны нужны длина волны и частота. ' + lack([['длина волны λ', !!lam], ['частота ν', !!nu]]));
      }
      if (target.id === 'lambda') {
        if (v && nu && nu.v !== 0) { val = v.v / nu.v; return oneStep('wave-lambda', TOPIC_WAVE, 'Длина волны: λ = v / ν', used, target, 'Из формулы v = λ·ν длина волны равна λ = v / ν.', 'λ = v / ν', chain('λ = v / ν', fmt(v.v) + ' / ' + fmt(nu.v), val, 'м'), val, 'м'); }
        return fail('Для длины волны нужны скорость волны и частота. ' + lack([['скорость волны v', !!v], ['частота ν', !!nu]]));
      }
      if (target.id === 'nu') {
        if (v && lam && lam.v !== 0) { val = v.v / lam.v; return oneStep('wave-nu', TOPIC_WAVE, 'Частота волны: ν = v / λ', used, target, 'Из формулы v = λ·ν частота равна ν = v / λ.', 'ν = v / λ', chain('ν = v / λ', fmt(v.v) + ' / ' + fmt(lam.v), val, 'Гц'), val, 'Гц'); }
        return fail('Для частоты нужны скорость волны и длина волны. ' + lack([['скорость волны v', !!v], ['длина волны λ', !!lam]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на волны.');
    }
  };

  /* ---------- механические колебания ---------- */
  var H_OSC = {
    id: 'osc',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/колебан|маятник|пружин[А-Яа-яЁёA-Za-z0-9_]*\s+(?:жесткост|маятник)|жесткост/i.test(t)) s += 5;
      if (/период|частот/i.test(t) && /колебан|маятник|пружин|жесткост|нить|подвес/i.test(t)) s += 3;
      return s;
    },
    targets: [
      {id: 'T', re: /период[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])T(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'период', symbol: 'T', unit: 'с'},
      {id: 'nu', re: /частот[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])ν(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'частота', symbol: 'ν', unit: 'Гц'},
      {id: 'l', re: /длин[А-Яа-яЁёA-Za-z0-9_]*|нити|маятник[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'длина нити', symbol: 'l', unit: 'м'},
      {id: 'k', re: /жёсткост[А-Яа-яЁёA-Za-z0-9_]*|жесткост[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])k(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'жёсткость', symbol: 'k', unit: 'Н/м'},
      {id: 'm', re: /(?<![А-Яа-яЁёA-Za-z0-9_])m(?![А-Яа-яЁёA-Za-z0-9_])|масс[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'масса', symbol: 'm', unit: 'кг'}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['T', 'nu', 'l', 'k', 'm', 'h', 's']); if (cf) return cf;
      if (!target) return fail('Задача на колебания распознана, но не указано, что нужно найти.');
      var text = ctx.text, g = ctx.g, notes = [];
      var T = q.T, nu = q.nu, l = q.l || q.h || q.s || singleLength(ctx), k = q.k, m = q.m, val;
      var spring = !!(k || /жёсткост|жесткост|пружин/i.test(text));
      var thread = /маятник|нить|подвес|стержн/i.test(text);
      if (spring && (k || m)) thread = false;
      if (!spring && !thread && l) thread = true;
      var twoPi = 2 * PI;
      var baseNotes = ['Использовано π ≈ 3,14, g = ' + fmt(g) + ' м/с².'];
      var used = [['l', 'длина нити', l], ['m', 'масса', m], ['k', 'жёсткость', k], ['T', 'период', T], ['ν', 'частота', nu]];
      function calcT() {
        if (thread) {
          if (!l) return null;
          var tt = twoPi * Math.sqrt(l.v / g);
          return {v: tt, fsym: 'T = 2π · √(l / g)', nums: fmt(twoPi) + ' · √(' + fmt(l.v) + ' / ' + fmt(g) + ')', expl: 'Период малых колебаний математического (нитяного) маятника: T = 2π·√(l / g).'};
        }
        if (spring) {
          if (!m || !k || k.v === 0) return null;
          var ts = twoPi * Math.sqrt(m.v / k.v);
          return {v: ts, fsym: 'T = 2π · √(m / k)', nums: fmt(twoPi) + ' · √(' + fmt(m.v) + ' / ' + fmt(k.v) + ')', expl: 'Период колебаний пружинного маятника: T = 2π·√(m / k).'};
        }
        return null;
      }
      if (target.id === 'T') {
        if (nu && !l && !k && !m) { val = 1 / nu.v; return oneStep('osc-T-nu', TOPIC_OSC, 'Период через частоту: T = 1 / ν', used, target, 'Период — время одного полного колебания, он связан с частотой: T = 1 / ν.', 'T = 1 / ν', chain('T = 1 / ν', '1 / ' + fmt(nu.v), val, 'с'), val, 'с'); }
        var ct = calcT();
        if (ct) return oneStep('osc-T', TOPIC_OSC, thread ? 'Нитяной маятник: период T = 2π·√(l / g)' : 'Пружинный маятник: период T = 2π·√(m / k)', used, target, ct.expl, ct.fsym, chain(ct.fsym, ct.nums, ct.v, 'с'), ct.v, 'с', baseNotes);
        return fail('Недостаточно данных для периода: для нитяного маятника нужна длина нити l, для пружинного — масса m и жёсткость k, либо частота ν. ' + lack([['длина нити l', !!l], ['масса m', !!m], ['жёсткость k', !!k], ['частота ν', !!nu]]));
      }
      if (target.id === 'nu') {
        if (T && T.v !== 0) { val = 1 / T.v; return oneStep('osc-nu', TOPIC_OSC, 'Частота колебаний: ν = 1 / T', used, target, 'Частота — число колебаний за секунду, она обратна периоду: ν = 1 / T.', 'ν = 1 / T', chain('ν = 1 / T', '1 / ' + fmt(T.v), val, 'Гц'), val, 'Гц'); }
        var ct2 = calcT();
        if (ct2 && ct2.v !== 0) {
          val = 1 / ct2.v;
          return build('osc-nu', TOPIC_OSC, 'Частота колебаний: ν = 1 / T', used, target, [ct2.fsym, 'ν = 1 / T'], [
            st('Анализ и формула', ct2.expl + ' Сначала найдём период, затем частоту: ν = 1 / T.', ct2.fsym + ';  ν = 1 / T'),
            st('Подстановка и расчёт', 'Подставим числовые значения.', chain(ct2.fsym, ct2.nums, ct2.v, 'с') + ';  ' + chain('ν = 1 / T', '1 / ' + fmt(ct2.v), val, 'Гц'))
          ], val, 'Гц', baseNotes);
        }
        return fail('Для частоты нужен период T (или данные маятника: длина нити либо масса и жёсткость). ' + lack([['период T', !!T], ['длина нити l', !!l], ['масса m', !!m], ['жёсткость k', !!k]]));
      }
      if (target.id === 'l') {
        if (!thread) return fail('Длина нити определяется только для нитяного (математического) маятника.');
        if (T) { val = g * T.v * T.v / (4 * PI * PI); return oneStep('osc-l', TOPIC_OSC, 'Длина нити маятника из периода: l = g·T² / (4π²)', used, target, 'Из формулы T = 2π·√(l / g) выразим длину нити: l = g·T² / (4π²).', 'l = g · T² / (4π²)', chain('l = g · T² / (4π²)', fmt(g) + ' · ' + fmt(T.v) + '² / (4 · 3,14²)', val, 'м'), val, 'м', baseNotes); }
        return fail('Для длины нити нужен период колебаний T. ' + lack([['период T', !!T]]));
      }
      if (target.id === 'k') {
        if (!spring) return fail('Жёсткость пружины определяется только для пружинного маятника.');
        if (T && m && T.v !== 0) { val = 4 * PI * PI * m.v / (T.v * T.v); return oneStep('osc-k', TOPIC_OSC, 'Жёсткость пружины из периода: k = 4π²·m / T²', used, target, 'Из формулы T = 2π·√(m / k) выразим жёсткость: k = 4π²·m / T².', 'k = 4π² · m / T²', chain('k = 4π² · m / T²', '4 · 3,14² · ' + fmt(m.v) + ' / ' + fmt(T.v) + '²', val, 'Н/м'), val, 'Н/м', baseNotes); }
        return fail('Для жёсткости нужны период колебаний и масса груза. ' + lack([['период T', !!T], ['масса m', !!m]]));
      }
      if (target.id === 'm') {
        if (!spring) return fail('Масса груза из периода определяется только для пружинного маятника.');
        if (T && k && T.v !== 0) { val = k.v * T.v * T.v / (4 * PI * PI); return oneStep('osc-m', TOPIC_OSC, 'Масса груза из периода: m = k·T² / (4π²)', used, target, 'Из формулы T = 2π·√(m / k) выразим массу: m = k·T² / (4π²).', 'm = k · T² / (4π²)', chain('m = k · T² / (4π²)', fmt(k.v) + ' · ' + fmt(T.v) + '² / (4 · 3,14²)', val, 'кг'), val, 'кг', baseNotes); }
        return fail('Для массы нужны период колебаний и жёсткость пружины. ' + lack([['период T', !!T], ['жёсткость k', !!k]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на колебания.');
    }
  };

  /* ---------- тонкая линза ---------- */
  var H_LENS = {
    id: 'lens',
    score: function (ctx) {
      var t = ctx.text, s = 0;
      if (/линз/i.test(t)) s += 6;
      if (/фокусн[А-Яа-яЁёA-Za-z0-9_]*\s+расстоян|оптическ[А-Яа-яЁёA-Za-z0-9_]*\s+сил/i.test(t)) s += 4;
      return s;
    },
    targets: [
      {id: 'D', re: /оптическ[А-Яа-яЁёA-Za-z0-9_]*\s+сил[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])D(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'оптическая сила', symbol: 'D', unit: 'дптр'},
      {id: 'Fopt', re: /фокусн[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])F(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'фокусное расстояние', symbol: 'F', unit: 'м'},
      {id: 'Himg', re: /высот[А-Яа-яЁёA-Za-z0-9_]*\s+изображени[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])H(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'высота изображения', symbol: 'H', unit: 'м'},
      {id: 'hobj', re: /высот[А-Яа-яЁёA-Za-z0-9_]*\s+предмет[А-Яа-яЁёA-Za-z0-9_]*|(?<![А-Яа-яЁёA-Za-z0-9_])h(?![А-Яа-яЁёA-Za-z0-9_])/i, label: 'высота предмета', symbol: 'h', unit: 'м'},
      {id: 'fdist', re: /изображени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'расстояние от линзы до изображения', symbol: 'f', unit: 'м'},
      {id: 'ddist', re: /предмет[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'расстояние от предмета до линзы', symbol: 'd', unit: 'м'},
      {id: 'mag', re: /увеличени[А-Яа-яЁёA-Za-z0-9_]*/i, label: 'увеличение', symbol: 'Г', unit: ''}
    ],
    solve: function (ctx, target) {
      var q = ctx.slots, cf = conflict(ctx, ['Fopt', 'D', 'ddist', 'fdist', 'hobj', 'Himg', 'mag']); if (cf) return cf;
      if (!target) return fail('Задача на линзу распознана, но не указано, что нужно найти.');
      var Fq = q.Fopt, Dq = q.D, d = q.ddist, f = q.fdist, h = q.hobj || q.h, H = q.Himg, F = Fq ? Fq.v : (Dq && Dq.v !== 0 ? 1 / Dq.v : null), dV = d ? d.v : null, fV = f ? f.v : null, val, notes = [];
      var used = [['F', 'фокусное расстояние', Fq], ['D', 'оптическая сила', Dq], ['d', 'расстояние до предмета', d], ['f', 'расстояние до изображения', f], ['h', 'высота предмета', h], ['H', 'высота изображения', H]];
      if (target.id === 'D') {
        if (Fq && Fq.v !== 0) { val = 1 / Fq.v; return oneStep('lens-d', TOPIC_LENS, 'Оптическая сила линзы: D = 1 / F', used, target, 'Оптическая сила линзы — величина, обратная фокусному расстоянию (в метрах): D = 1 / F.', 'D = 1 / F', chain('D = 1 / F', '1 / ' + fmt(Fq.v), val, 'дптр'), val, 'дптр'); }
        return fail('Для оптической силы нужно фокусное расстояние линзы. ' + lack([['фокусное расстояние F', !!Fq]]));
      }
      if (target.id === 'Fopt') {
        if (Dq && Dq.v !== 0) { val = 1 / Dq.v; return oneStep('lens-f-d', TOPIC_LENS, 'Фокусное расстояние через оптическую силу: F = 1 / D', used, target, 'Фокусное расстояние равно величине, обратной оптической силе: F = 1 / D.', 'F = 1 / D', chain('F = 1 / D', '1 / ' + fmt(Dq.v), val, 'м'), val, 'м'); }
        if (dV !== null && fV !== null) {
          if (dV + fV === 0) return fail('Сумма расстояний d + f равна нулю — данные противоречивы.');
          val = dV * fV / (dV + fV);
          return oneStep('lens-f', TOPIC_LENS, 'Фокусное расстояние из формулы тонкой линзы: F = d·f / (d + f)', used, target, 'Формула тонкой линзы: 1/F = 1/d + 1/f. Отсюда F = d·f / (d + f).', '1/F = 1/d + 1/f  →  F = d·f / (d + f)', chain('F = d·f / (d + f)', fmt(dV) + ' · ' + fmt(fV) + ' / (' + fmt(dV) + ' + ' + fmt(fV) + ')', val, 'м'), val, 'м');
        }
        return fail('Для фокусного расстояния нужны оптическая сила D либо расстояния d и f. ' + lack([['оптическая сила D', !!Dq], ['расстояние до предмета d', dV !== null], ['расстояние до изображения f', fV !== null]]));
      }
      if (target.id === 'fdist') {
        if (F !== null && dV !== null) {
          if (Math.abs(dV - F) < 1e-12) return fail('Предмет находится в фокусе линзы (d = F): изображение получается в бесконечности, расстояние f определить нельзя.');
          val = F * dV / (dV - F);
          return oneStep('lens-fdist', TOPIC_LENS, 'Расстояние до изображения по формуле тонкой линзы', used, target, 'Из формулы тонкой линзы 1/F = 1/d + 1/f выразим f: f = F·d / (d − F).', '1/F = 1/d + 1/f  →  f = F·d / (d − F)', chain('f = F·d / (d − F)', fmt(F) + ' · ' + fmt(dV) + ' / (' + fmt(dV) + ' − ' + fmt(F) + ')', val, 'м'), val, 'м', (Dq ? ['Фокусное расстояние найдено через оптическую силу: F = 1/D = ' + fmt(F) + ' м.'] : []));
        }
        return fail('Для расстояния до изображения нужны фокусное расстояние F (или D) и расстояние до предмета d. ' + lack([['фокусное расстояние F или D', F !== null], ['расстояние до предмета d', dV !== null]]));
      }
      if (target.id === 'ddist') {
        if (F !== null && fV !== null) {
          if (Math.abs(fV - F) < 1e-12) return fail('Расстояние до изображения равно фокусному (f = F): предмет должен находиться в бесконечности, расстояние d определить нельзя.');
          val = F * fV / (fV - F);
          return oneStep('lens-ddist', TOPIC_LENS, 'Расстояние до предмета по формуле тонкой линзы', used, target, 'Из формулы тонкой линзы 1/F = 1/d + 1/f выразим d: d = F·f / (f − F).', '1/F = 1/d + 1/f  →  d = F·f / (f − F)', chain('d = F·f / (f − F)', fmt(F) + ' · ' + fmt(fV) + ' / (' + fmt(fV) + ' − ' + fmt(F) + ')', val, 'м'), val, 'м');
        }
        return fail('Для расстояния до предмета нужны фокусное расстояние F (или D) и расстояние до изображения f. ' + lack([['фокусное расстояние F или D', F !== null], ['расстояние до изображения f', fV !== null]]));
      }
      if (target.id === 'mag') {
        if (fV !== null && dV !== null && dV !== 0) { val = fV / dV; return oneStep('lens-mag', TOPIC_LENS, 'Увеличение линзы: Г = f / d', used, target, 'Увеличение собирающей линзы равно отношению расстояния до изображения к расстоянию до предмета: Г = f / d (а также Г = H / h).', 'Г = f / d', chain('Г = f / d', fmt(fV) + ' / ' + fmt(dV), val, ''), val, ''); }
        if (H && h && h.v !== 0) { val = H.v / h.v; return oneStep('lens-mag-h', TOPIC_LENS, 'Увеличение линзы: Г = H / h', used, target, 'Увеличение равно отношению высоты изображения к высоте предмета: Г = H / h.', 'Г = H / h', chain('Г = H / h', fmt(H.v) + ' / ' + fmt(h.v), val, ''), val, ''); }
        return fail('Для увеличения нужны расстояния d и f (или высоты H и h). ' + lack([['расстояние до предмета d', dV !== null], ['расстояние до изображения f', fV !== null]]));
      }
      if (target.id === 'Himg') {
        if (h && fV !== null && dV !== null && dV !== 0) { val = h.v * fV / dV; return oneStep('lens-H', TOPIC_LENS, 'Высота изображения: H = h·f / d', used, target, 'Увеличение Г = H/h = f/d, поэтому высота изображения H = h·f / d.', 'H = h · f / d', chain('H = h · f / d', fmt(h.v) + ' · ' + fmt(fV) + ' / ' + fmt(dV), val, 'м'), val, 'м'); }
        return fail('Для высоты изображения нужны высота предмета h и расстояния d и f. ' + lack([['высота предмета h', !!h], ['расстояние до предмета d', dV !== null], ['расстояние до изображения f', fV !== null]]));
      }
      if (target.id === 'hobj') {
        if (H && fV !== null && dV !== null && fV !== 0) { val = H.v * dV / fV; return oneStep('lens-h', TOPIC_LENS, 'Высота предмета: h = H·d / f', used, target, 'Из увеличения Г = H/h = f/d высота предмета равна h = H·d / f.', 'h = H · d / f', chain('h = H · d / f', fmt(H.v) + ' · ' + fmt(dV) + ' / ' + fmt(fV), val, 'м'), val, 'м'); }
        return fail('Для высоты предмета нужны высота изображения H и расстояния d и f. ' + lack([['высота изображения H', !!H], ['расстояние до предмета d', dV !== null], ['расстояние до изображения f', fV !== null]]));
      }
      return fail('Не удалось определить, что нужно найти в задаче на линзу.');
    }
  };

  /* ======================= ОРКЕСТРАЦИЯ ======================= */
  var HANDLERS = [H_UNIFORM, H_ACCEL, H_NEWTON, H_FRICTION, H_WORKPOWER, H_ENERGY, H_IMPULSE, H_DENSITY, H_PRESS, H_HYDRO, H_ARCH, H_OHM, H_CIRCUIT, H_CURWORK, H_HEAT, H_FUEL, H_HEATER, H_WAVE, H_OSC, H_LENS];

  var TOPICS_LIST = [
    {id: 'uniform', title: TOPIC_UNIFORM, keywords: 'равномерное движение, скорость, путь, время'},
    {id: 'accel', title: TOPIC_ACCEL, keywords: 'равноускоренное движение, ускорение, тормозной путь, свободное падение'},
    {id: 'newton', title: TOPIC_NEWTON, keywords: 'F=ma, сила тяжести, вес, ускорение'},
    {id: 'friction', title: TOPIC_FRICTION, keywords: 'сила трения, коэффициент трения, N=mg'},
    {id: 'workpower', title: TOPIC_WORKPOWER, keywords: 'работа, мощность, КПД механизмов'},
    {id: 'energy', title: TOPIC_ENERGY, keywords: 'кинетическая и потенциальная энергия'},
    {id: 'impulse', title: TOPIC_IMPULSE, keywords: 'импульс тела, закон сохранения импульса, неупругий удар'},
    {id: 'density', title: TOPIC_DENSITY, keywords: 'плотность вещества, масса, объём'},
    {id: 'press', title: TOPIC_PRESS, keywords: 'давление твёрдого тела, сила давления, площадь опоры'},
    {id: 'hydro', title: TOPIC_HYDRO, keywords: 'гидростатическое давление столба жидкости'},
    {id: 'arch', title: TOPIC_ARCH, keywords: 'сила Архимеда, выталкивающая сила'},
    {id: 'ohm', title: TOPIC_OHM, keywords: 'закон Ома, I=U/R'},
    {id: 'circuit', title: TOPIC_CIRCUIT, keywords: 'последовательное и параллельное соединение'},
    {id: 'curwork', title: TOPIC_CURWORK, keywords: 'работа и мощность тока, закон Джоуля — Ленца'},
    {id: 'heat', title: TOPIC_HEAT, keywords: 'количество теплоты при нагревании и охлаждении, Q=cmΔt'},
    {id: 'fuel', title: TOPIC_FUEL, keywords: 'сгорание топлива, Q=qm'},
    {id: 'heater', title: TOPIC_HEATER, keywords: 'КПД нагревателя'},
    {id: 'wave', title: TOPIC_WAVE, keywords: 'скорость, длина волны и частота'},
    {id: 'osc', title: TOPIC_OSC, keywords: 'период и частота колебаний математического и пружинного маятника'},
    {id: 'lens', title: TOPIC_LENS, keywords: 'формула тонкой линзы, оптическая сила, увеличение'}
  ];

  function topics() {
    var out = [];
    for (var i = 0; i < TOPICS_LIST.length; i++) out.push({id: TOPICS_LIST[i].id, title: TOPICS_LIST[i].title, keywords: TOPICS_LIST[i].keywords});
    return out;
  }

  function pickTarget(zone, targets) {
    var best = null, bestPos = -1, bestLen = 0, j;
    for (j = 0; j < targets.length; j++) {
      var re = targets[j].re;
      if (!re) continue;
      var gre = globalRe(re);
      gre.lastIndex = 0;
      var mm = gre.exec(zone);
      if (mm) {
        var pos = mm.index, len = mm[0].length;
        if (best === null || pos < bestPos || (pos === bestPos && len > bestLen)) {
          best = {id: targets[j].id, label: targets[j].label, symbol: targets[j].symbol, unit: targets[j].unit};
          bestPos = pos; bestLen = len;
        }
      }
    }
    return best;
  }
  var reCache = [];
  function globalRe(re) {
    for (var i = 0; i < reCache.length; i++) if (reCache[i].src === re.source && reCache[i].raw === re) return reCache[i].g;
    var g = new RegExp(re.source, re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g');
    reCache.push({src: re.source, raw: re, g: g});
    return g;
  }

  function isPhysicsText(ctx) {
    var t = ctx.text;
    var score = 0;
    for (var i = 0; i < HANDLERS.length; i++) score += HANDLERS[i].score(ctx);
    var hasUnits = 0;
    for (var k in ctx.slots) if (Object.prototype.hasOwnProperty.call(ctx.slots, k) && ctx.slots[k].v !== undefined) hasUnits++;
    var symbols = /(?:^|[^А-Яа-яЁёA-Za-z0-9_])(?:v0|p|V|S|F|m|t|s|a|U|I|R|Q|A|N|P|D|q|c|η|λ|ν|Δt|μ|ρ)\s*=/.test(t);
    if (score >= 3) return true;
    if (symbols && ctx.tokens.length >= 1 && /(?:найти|найдите|определ|чему\s+равн|как[аоиуе]|вычислить|вычислите|рассчитат)/i.test(t)) return true;
    if (/^\s*дано[\s:]/i.test(t) && ctx.tokens.length >= 2 && /найти|определ|решит|вычислит|чему/i.test(t)) return true;
    if (score >= 2 && ctx.tokens.length >= 2 && hasUnits >= 2) return true;
    return false;
  }

  function solve(text) {
    if (text === null || text === undefined) return fail('Пустой ввод: нет текста задачи.');
    var src = String(text).trim();
    if (!src) return fail('Пустой ввод: нет текста задачи.');
    var ctx = buildContext(src);
    var scored = [], i;
    for (i = 0; i < HANDLERS.length; i++) {
      var sc = HANDLERS[i].score(ctx);
      if (sc > 0) scored.push({h: HANDLERS[i], s: sc});
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    if (!isPhysicsText(ctx)) {
      if (ctx.tokens.length === 0) return fail('В тексте не найдено числовых данных. Похоже, это не задача по физике и не «Дано: … Найти: …».');
      return fail('Не удалось распознать физическую тему задачи. Такая задача передаётся языковой модели.');
    }
    var res, h, target;
    if (!scored.length || scored[0].s < 2) {
      for (i = 0; i < HANDLERS.length; i++) {
        target = pickTarget(ctx.findZone, HANDLERS[i].targets);
        if (!target) continue;
        try { res = HANDLERS[i].solve(ctx, target); }
        catch (e) { res = null; }
        if (res && res.ok) return res;
      }
      return fail('Не удалось уверенно определить тему задачи. Такая задача передаётся языковой модели.');
    }
    if (scored.length > 1 && scored[0].s < 5 && scored[0].s - scored[1].s < 2) {
      return fail('Мы ограничились догадкой: в задаче смешаны несколько тем (' + TOPIC_NAME(scored[0].h.id) + ' / ' + TOPIC_NAME(scored[1].h.id) + '). Слишком неоднозначно — передаём языковой модели.');
    }
    h = scored[0].h;
    target = pickTarget(ctx.findZone, h.targets);
    try { res = h.solve(ctx, target); }
    catch (e) { return fail('Внутренняя ошибка разбора задачи: ' + (e && e.message ? e.message : String(e))); }
    if (!res || !res.ok) {
      if (res && res.reason) return res;
      return fail('Не удалось решить задачу по теме «' + TOPIC_NAME(h.id) + '».');
    }
    return res;
  }
  function TOPIC_NAME(id) {
    for (var i = 0; i < TOPICS_LIST.length; i++) if (TOPICS_LIST[i].id === id) return TOPICS_LIST[i].title;
    return id;
  }

  return {solve: solve, topics: topics, parseNumber: parseNumber, formatNumber: formatNumber, version: '1.0.0'};
});
