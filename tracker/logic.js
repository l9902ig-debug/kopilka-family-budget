(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ExpenseLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ---------- Справочники ----------

  const BANKS = [
    { id: "sber", name: "Сбербанк", short: "Сбер" },
    { id: "vtb", name: "ВТБ", short: "ВТБ" },
    { id: "alfa", name: "Альфа-Банк", short: "Альфа" },
    { id: "gpdb", name: "Газпромбанк", short: "ГПБ" },
    { id: "tbank", name: "Т-Банк", short: "Т-Банк" }
  ];

  const ROLES = {
    owner: { key: "owner", label: "Владелец", short: "Владелец" },
    adult: { key: "adult", label: "Взрослый", short: "Взрослый" },
    child: { key: "child", label: "Ребёнок", short: "Ребёнок" }
  };

  const CATEGORIES = [
    { id: "grocery", name: "Продукты", color: "#2E7D5B", limit: 32000, words: ["магнит", "пятер", "перекр", "вкусвилл", "лент", "ашан", "spar", "монетк", "азбука", "автобус продуктов"] },
    { id: "cafe", name: "Кафе", color: "#C4632F", limit: 12000, words: ["кафе", "ресторан", "кофейн", "шоколадн", "starbucks", "kfc", "mcdonald", "бургер", "пицц", "суши", "коржов", "пекин"] },
    { id: "transport", name: "Транспорт", color: "#2F6DA8", limit: 9000, words: ["такси", "таксо", "метро", "тройка", "подорожник", "ржд", "автобус", "трамва", "троллейб", "каршеринг", "бензин на заправке"] },
    { id: "car", name: "Авто", color: "#4A5A78", limit: 8000, words: ["лукойл", "газпромнефть", "татнефть", "shell", "роснефть", "заправ", "гсц", "mytanki", "парковк", "гибдд", "штраф", "омыва", "шиномонтаж"] },
    { id: "health", name: "Здоровье", color: "#B4453F", limit: 6000, words: ["аптек", "health", "гемохелп", "инвитро", "клиник", "стоматол", "медси", "врач", "лекарств"] },
    { id: "home", name: "Дом и ЖКХ", color: "#7A5C9E", limit: 18000, words: ["мосэнерг", "водоканал", "жилик", "ерц", "домофон", "россети", "квартплат", "газ меж", "управляющ", "ремонт"] },
    { id: "kids", name: "Дети", color: "#D1685F", limit: 10000, words: ["школ", "гимназ", "детский сад", "кружок", "секция", "детмир", "детский мир", "игрушк", "продленк", "репетитор"] },
    { id: "clothes", name: "Одежда", color: "#A8477E", limit: 8000, words: ["одежд", "бутик", "zara", "lamoda", "gloria", "спортмастер", "обув", "денним", "бери"] },
    { id: "fun", name: "Развлечения", color: "#9C6BC7", limit: 6000, words: ["кино", "театр", "концерт", "игровая", "steam", "playstation", "боулинг", "кинотеатр", "подписка кино", "парк"] },
    { id: "mobile", name: "Связь", color: "#2A8C93", limit: 2500, words: ["мтс", "билайн", "мегафон", "tele2", "т-мобайл", "ростелеком", "интернет дом", "мобильн"] },
    { id: "online", name: "Покупки онлайн", color: "#D19A2E", limit: 10000, words: ["ozon", "wildberries", "wb", "маркет", "алиэкспресс", "dns", "мвидео", " deliveries", "samokat", "ynet.market"] },
    { id: "cash", name: "Наличные", color: "#8A6B4F", limit: 5000, words: [] },
    { id: "transfer", name: "Переводы", color: "#6E6A63", limit: 0, words: [] },
    { id: "other", name: "Прочее", color: "#9A918A", limit: 3000, words: [] }
  ];

  const KINDS = {
    expense: { key: "expense", label: "расход" },
    income: { key: "income", label: "доход" }
  };

  const CSV_HEADER = ["Дата", "Время", "Участник", "Магазин или назначение", "Категория", "Сумма", "Тип", "Откуда", "Банк", "Остаток", "Комментарий"];

  // Известные написания магазинов: транслит и сокращения приводим к русскому виду.
  const STORE_MAP = [
    [/^MAGNIT\b/i, "Магнит"],
    [/^PYATEROS?/i, "Пятёрочка"],
    [/^PEREKREST/i, "Перекрёсток"],
    [/^VKUSVILL/i, "ВкусВилл"],
    [/^LENTA\b/i, "Лента"],
    [/^LUKOIL/i, "Лукойл"],
    [/^GAZPROMNEFT/i, "Газпромнефть"],
    [/^YANDEX|^\u042F\u041DDEKSI/i, "Яндекс"],
    [/^MVIDEO/i, "М.Видео"],
    [/^DNS\b/i, "DNS"],
    [/^WILDBERRIES|^PB\b/i, "Wildberries"],
    [/^OZON/i, "Ozon"],
    [/^KFC\b/i, "KFC"],
    [/^MCDonald/i, "McDonald's"]
  ];

  const STOP_WORDS = ["операция", "покупка", "покупки", "наличных", "банкомат", "магазин", "рф", "sum", "на", "в", "от", "summa"];

  // ---------- Малые утилиты ----------

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function isoDate(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function parseISODate(value) {
    const parts = String(value).slice(0, 10).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function todayISO() {
    return isoDate(new Date());
  }

  function nowISO() {
    const date = new Date();
    return isoDate(date) + "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function makeId(prefix) {
    return String(prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function plural(count, one, few, many) {
    const abs = Math.abs(count) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  function round2(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  // Детерминированный генератор: на одной дате демо-данные всегда одинаковые.
  function makeRng(seed) {
    let state = seed >>> 0 || 1;
    return function () {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  // ---------- Формат ----------

  function money(value, withSign) {
    const amount = round2(value);
    const sign = amount < 0 ? "-" : (withSign === "+" && amount > 0 ? "+" : "");
    const abs = Math.abs(amount);
    const frac = Math.round((abs - Math.floor(abs)) * 100);
    const whole = Math.floor(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    const text = frac ? whole + "," + pad(frac) : whole;
    return sign + text + " " + String.fromCharCode(0x20BD);
  }

  function moneyPlain(value) {
    const abs = Math.abs(round2(value));
    const frac = Math.round((abs - Math.floor(abs)) * 100);
    const whole = Math.floor(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return frac ? whole + "," + pad(frac) : whole;
  }

  function shortDate(value) {
    if (!value) return "";
    const parts = String(value).slice(0, 10).split("-");
    return parts[2] + "." + parts[1];
  }

  function fullDate(value) {
    if (!value) return "";
    const parts = String(value).slice(0, 10).split("-");
    return parts[2] + "." + parts[1] + "." + parts[0];
  }

  const MONTH_NAMES = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const MONTH_IN = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
  const MONTH_NOM = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

  function monthLabel(monthKey) {
    const parts = String(monthKey).split("-").map(Number);
    return MONTH_NOM[parts[1] - 1] + " " + parts[0];
  }

  function monthLabelGenitive(monthKey) {
    const parts = String(monthKey).split("-").map(Number);
    return MONTH_NAMES[parts[1] - 1] + " " + parts[0];
  }

  // Предложный падеж: «в ноябре», «в декабре».
  function monthIn(monthKey) {
    const parts = String(monthKey).split("-").map(Number);
    return MONTH_IN[parts[1] - 1];
  }

  function dayName(date, shortName) {
    const names = shortName
      ? ["вс", "пн", "вт", "ср", "чт", "пт", "сб"]
      : ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
    return names[date.getDay()];
  }

  function weekdayShort(isoValue) {
    return dayName(parseISODate(isoValue), true);
  }

  function timeOf(at) {
    return String(at || "").slice(11, 16);
  }

  function dayOf(at) {
    return Number(String(at || "").slice(8, 10));
  }

  function monthKeyOf(at) {
    return String(at || "").slice(0, 7);
  }

  function currentMonthKey() {
    return todayISO().slice(0, 7);
  }

  function prevMonthKey(monthKey) {
    const parts = String(monthKey).split("-").map(Number);
    const date = new Date(parts[0], parts[1] - 2, 1);
    return isoDate(date).slice(0, 7);
  }

  function daysInMonth(monthKey) {
    const parts = String(monthKey).split("-").map(Number);
    return new Date(parts[0], parts[1], 0).getDate();
  }

  function monthDays(monthKey) {
    const out = [];
    const total = daysInMonth(monthKey);
    for (let i = 1; i <= total; i += 1) out.push(monthKey + "-" + pad(i));
    return out;
  }

  function bankById(id) {
    return BANKS.find(function (bank) { return bank.id === id; }) || null;
  }

  function bankByName(name) {
    return BANKS.find(function (bank) { return bank.name === name || bank.short === name; }) || null;
  }

  function categoryById(id) {
    return CATEGORIES.find(function (cat) { return cat.id === id; }) || CATEGORIES[CATEGORIES.length - 1];
  }

  function roleByKey(key) {
    return ROLES[key] || ROLES.child;
  }

  // ---------- Автокатегоризация ----------

  function normalizeStore(text) {
    let value = String(text || "").replace(/\s+/g, " ").trim();
    if (!value) return "";
    STORE_MAP.forEach(function (pair) {
      if (pair[0].test(value)) value = value.replace(pair[0], pair[1]);
    });
    // Убираем служебные слова и лишние знаки, оставляем читаемое название.
    value = value.replace(/[.,;:!?"'`()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
    const words = value.split(" ").filter(function (word) {
      const lower = word.toLowerCase();
      if (!word || STOP_WORDS.includes(lower)) return false;
      // Оставляем только слова с буквами: «7014», «12/03», «+7» — мусор из SMS, а не название.
      return /[A-Za-zА-Яа-яЁё]/.test(word);
    });
    if (words.length) value = words.slice(0, 3).join(" ");
    if (value && value === value.toUpperCase() && /[A-Za-zА-Яа-яЁё]/.test(value)) {
      value = value.charAt(0) + value.slice(1).toLowerCase();
    }
    return value.slice(0, 40);
  }

  function detectCategory(title, kind) {
    const text = String(title || "").toLowerCase().replace(/\s+/g, "");
    if (kind === "income") return "transfer";
    if (kind === "cash") return "cash";
    if (kind === "transfer") return "transfer";
    for (let i = 0; i < CATEGORIES.length; i += 1) {
      const cat = CATEGORIES[i];
      for (let j = 0; j < cat.words.length; j += 1) {
        const word = cat.words[j].replace(/\s+/g, "");
        if (word && text.includes(word)) return cat.id;
      }
    }
    return "other";
  }

  // ---------- Парсер SMS ----------

  const NBSP = String.fromCharCode(0x00A0);
  const THIN = String.fromCharCode(0x2009);
  const RUB = String.fromCharCode(0x20BD);
  const SPACE_CLASS = " \\t" + NBSP + THIN;

  function cleanNumber(raw) {
    const value = String(raw).replace(new RegExp("[" + SPACE_CLASS + "\\-]", "g"), "");
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) ? round2(parsed) : null;
  }

  // Число с разделителями тысяч и дробной частью; вся сумма в одной группе.
  const NUM = "((?:\\d{1,3}(?:[" + SPACE_CLASS + "]\\d{3})*|\\d+)(?:[.,]\\d{1,2})?)";
  // То же число без захватывающей группы — нужно в правилах поиска магазина.
  const NUM_NC = "(?:" + NUM.slice(1, -1) + ")";
  const CUR = "(?:RUB|руб|" + RUB + ")";

  function findBank(text) {
    const lower = text.toLowerCase();
    if (lower.includes("сбербанк") || lower.includes("сбер ")) return "sber";
    if (lower.includes("втб")) return "vtb";
    if (lower.includes("альфа")) return "alfa";
    if (lower.includes("газпромбанк") || lower.includes("гпб")) return "gpdb";
    if (lower.includes("т-банк") || lower.includes("t-bank") || lower.includes("тинькофф")) return "tbank";
    return null;
  }

  function detectKind(text) {
    const lower = text.toLowerCase();
    if (/зачисл|пополнен|пополнение|зарплат|поступлен|возврат средств/.test(lower)) return "income";
    if (/снял|снятие|снятии|снятой|наличн|банкомат|\batm\b/.test(lower)) return "cash";
    if (/перевод|перевели|\bсбп\b|на карту|на счёт|на счет/.test(lower)) return "transfer";
    return "expense";
  }

  function findBalancePosition(text) {
    const match = text.match(/(?:Доступный остаток|Дос\.|Доступно|Баланс|Остаток)/i);
    return match && typeof match.index === "number" ? match.index : -1;
  }

  function findBalance(text) {
    const match = text.match(new RegExp("(?:Доступный остаток|Дос\\.|Доступно|Баланс|Остаток)[:\\s]*" + NUM, "i"));
    if (!match) return null;
    return cleanNumber(match[1]);
  }

  function findAmount(text) {
    const balanceStart = findBalancePosition(text);
    const head = balanceStart >= 0 ? text.slice(0, balanceStart) : text;
    // Сумма — первое число при валюте; у Альфы сумма стоит перед валютой после тире.
    const withCurrency = head.match(new RegExp(NUM + "\\s*" + CUR, "i"));
    if (withCurrency) {
      const value = cleanNumber(withCurrency[1]);
      if (value !== null && value > 0) return value;
    }
    const afterDash = head.match(new RegExp("[-\u2013\u2014:]\\s*" + NUM + "\\s*(?:" + CUR + ")?", "i"));
    if (afterDash) {
      const value = cleanNumber(afterDash[1]);
      if (value !== null && value > 0) return value;
    }
    const bare = head.match(new RegExp("(?:на сумму|сумму|операция)[^\\d]{0,12}" + NUM, "i"));
    if (bare) {
      const value = cleanNumber(bare[1]);
      if (value !== null && value > 0) return value;
    }
    return null;
  }

  function findCode(text) {
    // Убираем маскированные номера карт и телефонов, чтобы не спутать их с кодом.
    const masked = text.replace(/(?:\+\d[\d\s\-]{5,}|\d{4}[\s\-]*\d{4}[\s\-]*\d{4}[\s\-]*\d{4}|\d{3,4}\*+\d{0,4}|\*{2,}\d{2,}|\b\d{4}\s+\d{2,}\b)/g, " ");
    const named = masked.match(/(?:код|sms|смс)[:\s]*(\d{4})(?!\d)/i);
    if (named) return named[1];
    const bare = masked.match(/(?:^|\s)(\d{4})(?!\d)(?:\s|$)/);
    return bare ? bare[1] : null;
  }

  function findDate(text, now) {
    const reference = now ? new Date(now) : new Date();
    const monthNames = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
    let day = null;
    let month = null;
    let hours = null;
    let minutes = 0;
    // Дата и время рядом — самый надёжный признак: «12/03 14:22», «12.03 18:45».
    const pair = text.match(new RegExp("(\\d{1,2})[.\\/\\-](\\d{1,2})[^\\d]{0,4}(\\d{1,2}):(\\d{2})", "i"));
    if (pair) {
      day = Number(pair[1]);
      month = Number(pair[2]);
      hours = Number(pair[3]);
      minutes = Number(pair[4]);
    }
    if (!day || !month) {
      const named = text.toLowerCase().match(new RegExp("(\\d{1,2})\\s*(" + monthNames.join("|") + ")"));
      if (named) {
        day = Number(named[1]);
        month = monthNames.indexOf(named[2]) + 1;
      }
    }
    if (!day || !month) {
      const time = text.match(new RegExp("(?:^|[^\\d])(\\d{1,2}):(\\d{2})(?!\\d)"));
      if (time) {
        const date = isoDate(reference);
        return date + "T" + pad(Math.min(23, Number(time[1]))) + ":" + pad(Math.min(59, Number(time[2])));
      }
      return null;
    }
    if (day < 1 || day > 31 || month < 1 || month > 12) return null;
    if (hours === null) hours = 12;
    hours = Math.min(23, hours);
    minutes = Math.min(59, minutes);
    let date = new Date(reference.getFullYear(), month - 1, day, hours, minutes);
    if (Number.isNaN(date.getTime())) return null;
    // Дата сильно в будущем — вероятно, операция была в прошлом году.
    if (date.getTime() - reference.getTime() > 2 * 86400000) {
      date = new Date(reference.getFullYear() - 1, month - 1, day, hours, minutes);
    }
    return isoDate(date) + "T" + pad(hours) + ":" + pad(minutes);
  }

  // Правила поиска магазина: у каждого банка свой порядок слов в SMS.
  const STORE_RULES = {
    sber: [
      new RegExp(CUR + "\\s+(?:в\\s+)?([^\\d]{2,40}?)(?=\\s+\\d{1,2}[.\\/\u2011-]\\d{1,2}|\\s+Дос\\.|\\s+SMS|\\s+Код|код|\\.|,|$)", "i")
    ],
    vtb: [
      /оплатили\s+([^\d]{2,40}?)\s+\d/i,
      new RegExp(CUR + "\\s+([^\\d]{2,40}?)(?=\\s+\\d{1,2}[.\\/-]\\d{1,2}|\\s+Доступно|\\s+Код|код|\\.|,|$)", "i")
    ],
    alfa: [
      /покупка[:\s]+([^\d]{2,40}?)\s*(?:[-\u2013\u2014]\s*\d|\d)/i,
      new RegExp(CUR + "\\s+([^\\d]{2,40}?)(?=\\s*(?:\\.|,|Баланс|Код|код|$))", "i")
    ],
    gpdb: [
      new RegExp(CUR + "\s+в\s+(.{2,40}?)(?=\.|,|\s+Доступно|\s+Код|код|$)", "i"),
      /\sв\s+([^\d]{2,40}?)(?=\.|,|\s+Доступно|\s+Код|код|$)/i,
      new RegExp("(?:на сумму|сумму)[^\d]{0,20}" + CUR + "[^\d]{0,6}([^\d]{2,40}?)(?=\.|,|\s+Доступно|$)", "i")
    ],
    tbank: [
      /покупка\s+([^\d]{2,40}?)\s+\d/i
    ]
  };

  function findStore(text, bankId, kind) {
    const balanceStart = findBalancePosition(text);
    const head = balanceStart >= 0 ? text.slice(0, balanceStart) : text;
    let candidate = "";

    // Для Т-Банка: назначение может стоять перед словом «Покупка» — «Яндекс Такси 487 ₽» или после него — «Покупка ВКУСВИЛЛ 2 340 ₽».
    if (bankId === "tbank") {
      const body = head.replace(/^[^:]{1,24}:/, "").trim();
      const cleaned = body.replace(/^(покупк|оплат|сня|перевод|пополн|операция)\s+/i, "").trim();
      const m = cleaned.match(/^([^\d]{2,40}?)\s*(?:\d|RUB|руб|₽)/i);
      if (m) candidate = m[1];
    }

    if (!candidate) {
      const rules = STORE_RULES[bankId] || [];
      for (let i = 0; i < rules.length; i += 1) {
        const match = head.match(rules[i]);
        if (match && match[1] && /[A-Za-zА-Яа-яЁё]/.test(match[1])) {
          candidate = match[1];
          break;
        }
      }
    }
    if (kind === "transfer") {
      const to = head.match(/(?:клиенту|получател\w+|на карту)\s+([A-Za-zА-Яа-яЁё.]{2,20})/i);
      const cleaned = normalizeStore(candidate);
      if (to) return ("Перевод " + normalizeStore(to[1])).slice(0, 60);
      if (cleaned && !/^перевод/i.test(cleaned)) return ("Перевод " + cleaned).slice(0, 60);
      return "Перевод";
    }
    const cleaned = normalizeStore(candidate);
    if (cleaned) return cleaned;
    if (kind === "cash") {
      return /банкомат/i.test(head) ? "Банкомат" : "Наличные";
    }
    if (kind === "income") return "Пополнение";
    return "";
  }

  function parseSms(text, options) {
    const opts = options || {};
    const raw = String(text || "").replace(/\s+/g, " ").trim();
    if (!raw) return { ok: false, error: "Пустое сообщение" };
    if (raw.length < 12) return { ok: false, error: "Слишком короткое сообщение" };

    const bankId = findBank(raw);
    if (!bankId) {
      return { ok: false, error: "Не похоже на банковское сообщение: неизвестный банк" };
    }
    const kind = detectKind(raw);
    const amount = findAmount(raw);
    if (amount === null) {
      return { ok: false, error: "Не удалось найти сумму", bank: bankId };
    }
    const store = findStore(raw, bankId, kind);
    if (!store) {
      return { ok: false, error: "Не удалось найти магазин или назначение", bank: bankId, amount: amount };
    }
    const at = findDate(raw, opts.now) || nowISO();
    const categoryId = detectCategory(store, kind === "expense" ? "expense" : kind);
    return {
      ok: true,
      bank: bankId,
      amount: amount,
      kind: kind === "income" ? "income" : "expense",
      title: store,
      at: at,
      balance: findBalance(raw),
      code: findCode(raw),
      categoryId: categoryId,
      source: "sms",
      raw: raw
    };
  }

  function isDuplicate(expenses, parsed) {
    if (!parsed || !parsed.ok) return false;
    return (expenses || []).some(function (expense) {
      if (expense.source !== "sms") return false;
      if (expense.bank !== parsed.bank) return false;
      if (round2(expense.amount) !== round2(parsed.amount)) return false;
      if (parsed.code && expense.code && parsed.code !== expense.code) return false;
      return String(expense.at).slice(0, 10) === String(parsed.at).slice(0, 10);
    });
  }

  // ---------- Демо-данные ----------

  function demoState() {
    const today = new Date();
    const members = [
      { id: "m-andrey", name: "Андрей", role: "owner", note: "папа", emoji: "🦁", color: "#5C2E4A", banks: ["sber"], allowance: 0, active: true },
      { id: "m-elena", name: "Елена", role: "adult", note: "мама", emoji: "🌿", color: "#2E7D5B", banks: ["vtb", "alfa"], allowance: 0, active: true },
      { id: "m-maxim", name: "Максим", role: "child", note: "сын, 14 лет", emoji: "⚡", color: "#2F6DA8", banks: ["tbank"], allowance: 4000, active: true },
      { id: "m-sofia", name: "Софья", role: "child", note: "дочь, 9 лет", emoji: "🍀", color: "#C4632F", banks: ["gpdb"], allowance: 2000, active: true }
    ];

    const templates = [
      { title: "Магнит", categoryId: "grocery", memberId: "m-andrey", source: "sms", bank: "sber", min: 450, max: 2400 },
      { title: "Пятёрочка", categoryId: "grocery", memberId: "m-elena", source: "sms", bank: "vtb", min: 380, max: 1800 },
      { title: "Перекрёсток", categoryId: "grocery", memberId: "m-elena", source: "sms", bank: "alfa", min: 900, max: 3200 },
      { title: "ВкусВилл", categoryId: "grocery", memberId: "m-maxim", source: "sms", bank: "tbank", min: 240, max: 900 },
      { title: "Яндекс Такси", categoryId: "transport", memberId: "m-andrey", source: "sms", bank: "sber", min: 220, max: 890 },
      { title: "Метро", categoryId: "transport", memberId: "m-maxim", source: "sms", bank: "tbank", min: 62, max: 90 },
      { title: "Лукойл", categoryId: "car", memberId: "m-andrey", source: "sms", bank: "gpdb", min: 1200, max: 2600 },
      { title: "Парковка", categoryId: "car", memberId: "m-andrey", source: "manual", bank: null, min: 120, max: 480 },
      { title: "Аптека", categoryId: "health", memberId: "m-elena", source: "manual", bank: null, min: 320, max: 1600 },
      { title: "Инвитро", categoryId: "health", memberId: "m-elena", source: "sms", bank: "alfa", min: 900, max: 3400 },
      { title: "Квартплата", categoryId: "home", memberId: "m-andrey", source: "manual", bank: null, min: 4800, max: 6400 },
      { title: "Домофон", categoryId: "home", memberId: "m-sofia", source: "manual", bank: null, min: 180, max: 450 },
      { title: "Детский мир", categoryId: "kids", memberId: "m-sofia", source: "manual", bank: null, min: 450, max: 2100 },
      { title: "Секция плавания", categoryId: "kids", memberId: "m-maxim", source: "manual", bank: null, min: 1200, max: 1800 },
      { title: "Lamoda", categoryId: "clothes", memberId: "m-elena", source: "manual", bank: null, min: 1400, max: 5200 },
      { title: "Спортмастер", categoryId: "clothes", memberId: "m-maxim", source: "sms", bank: "tbank", min: 900, max: 3200 },
      { title: "Кинотеатр", categoryId: "fun", memberId: "m-elena", source: "manual", bank: null, min: 700, max: 1900 },
      { title: "Steam", categoryId: "fun", memberId: "m-maxim", source: "sms", bank: "tbank", min: 300, max: 1500 },
      { title: "МТС", categoryId: "mobile", memberId: "m-andrey", source: "sms", bank: "sber", min: 550, max: 850 },
      { title: "Озон", categoryId: "online", memberId: "m-elena", source: "sms", bank: "vtb", min: 600, max: 4200 },
      { title: "Wildberries", categoryId: "online", memberId: "m-andrey", source: "sms", bank: "sber", min: 700, max: 3900 },
      { title: "Кофейня", categoryId: "cafe", memberId: "m-andrey", source: "sms", bank: "sber", min: 190, max: 520 },
      { title: "Коржов", categoryId: "cafe", memberId: "m-maxim", source: "manual", bank: null, min: 250, max: 780 },
      { title: "Суши", categoryId: "cafe", memberId: "m-andrey", source: "manual", bank: null, min: 1200, max: 2600 },
      { title: "Перевод маме", categoryId: "transfer", memberId: "m-andrey", source: "sms", bank: "sber", min: 1000, max: 3000 },
      { title: "Наличные", categoryId: "cash", memberId: "m-andrey", source: "sms", bank: "sber", min: 2000, max: 5000 }
    ];

    const expenses = [];
    const rng = makeRng(today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate());
    let balance = 96000;

    function pushExpense(template, date, hour, minute) {
      const span = Math.max(1, template.max - template.min);
      const amount = round2(template.min + rng() * span);
      balance = round2(Math.max(1200, Math.min(balance - amount, 148000)));
      const at = isoDate(date) + "T" + pad(hour) + ":" + pad(minute);
      const entry = {
        id: makeId("e"),
        amount: amount,
        kind: "expense",
        title: template.title,
        categoryId: template.categoryId,
        memberId: template.memberId,
        at: at,
        source: template.source,
        bank: template.bank,
        balance: template.source === "sms" ? Math.max(0, balance) : null,
        code: template.source === "sms" ? String(1000 + Math.floor(rng() * 8999)) : null,
        raw: "",
        note: ""
      };
      if (template.source === "sms") entry.raw = renderSms(template, entry);
      expenses.push(entry);
      return entry;
    }

    function fillMonth(year, month, upTo) {
      const total = upTo || daysInMonth(isoDate(new Date(year, month, 1)).slice(0, 7));
      for (let day = 1; day <= total; day += 1) {
        const date = new Date(year, month, day);
        if (day === 3 || day === 18) {
          const income = day === 3 ? 96000 : 42000;
          balance = round2(Math.min(balance + income, 98000));
          const salary = {
            id: makeId("e"),
            amount: income,
            kind: "income",
            title: day === 3 ? "Зарплата" : "Премия",
            categoryId: "transfer",
            memberId: day === 3 ? "m-andrey" : "m-elena",
            at: isoDate(date) + "T09:00",
            source: "sms",
            bank: day === 3 ? "sber" : "alfa",
            balance: balance,
            code: null,
            raw: "",
            note: ""
          };
          salary.raw = renderSms({ title: salary.title, bank: salary.bank }, salary, income);
          expenses.push(salary);
        }
        if (day === 5) {
          const rent = {
            id: makeId("e"),
            amount: 5600,
            kind: "expense",
            title: "Квартплата",
            categoryId: "home",
            memberId: "m-andrey",
            at: isoDate(date) + "T11:20",
            source: "manual",
            bank: null,
            balance: null,
            code: null,
            raw: "",
            note: "ЕЖК за прошлый месяц"
          };
          balance = round2(Math.max(1200, balance - rent.amount));
          expenses.push(rent);
        }
        if (day === 7 || day === 21) {
          ["m-maxim", "m-sofia"].forEach(function (id, index) {
            const kid = members.find(function (m) { return m.id === id; });
            expenses.push({
              id: makeId("e"),
              amount: kid.allowance,
              kind: "income",
              title: "Карманные деньги",
              categoryId: "transfer",
              memberId: id,
              at: isoDate(date) + "T" + (index ? "10:30" : "10:00"),
              source: "manual",
              bank: null,
              balance: null,
              code: null,
              raw: "",
              note: "Выдал папа"
            });
          });
        }
        const count = day === 1 || day === 2 ? 2 : 2 + Math.floor(rng() * 3);
        for (let i = 0; i < count; i += 1) {
          const template = templates[Math.floor(rng() * templates.length)];
          const hour = 8 + Math.floor(rng() * 13);
          const minute = Math.floor(rng() * 60);
          pushExpense(template, date, hour, minute);
        }
      }
    }

    const currentKey = isoDate(today).slice(0, 7);
    fillMonth(today.getFullYear(), today.getMonth(), today.getDate());
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    fillMonth(prev.getFullYear(), prev.getMonth(), daysInMonth(isoDate(prev).slice(0, 7)));

    expenses.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });

    return {
      family: "Семья Кузнецовых",
      invite: "KOPI-4821",
      limit: 120000,
      members: members,
      expenses: expenses,
      month: currentKey,
      version: 1
    };
  }

  // ---------- Формирование SMS (для демо и подсказок) ----------

  function renderSms(template, entry, fixedAmount) {
    const amount = fixedAmount !== undefined ? fixedAmount : round2(entry.amount);
    const amountText = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    const dateText = String(entry.at || nowISO()).slice(8, 10) + "." + String(entry.at || nowISO()).slice(5, 7);
    const timeText = timeOf(entry.at) || "12:00";
    const balanceText = entry.balance !== null && entry.balance !== undefined
      ? String(round2(entry.balance)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")
      : "0";
    const code = entry.code || "1234";
    const store = (template.title || entry.title || "Магазин").toUpperCase();
    const rub = String.fromCharCode(0x20BD);
    switch (template.bank || entry.bank) {
      case "sber":
        return "Сбербанк: Покупка " + amountText + ".00 RUB " + store + " " + dateText.replace(".", "/") + " " + timeText +
          ". Дос. " + balanceText + ".00. SMS " + code;
      case "vtb":
        return "ВТБ: Вы оплатили " + store + " " + amountText + ".50 " + rub + " " + dateText + " " + timeText +
          ". Доступно " + balanceText + ".00 " + rub + ". Код " + code;
      case "alfa":
        return "Альфа-Банк: Покупка: " + store + " - " + amountText + ",00 RUB. Баланс: " + balanceText + ",50. Код " + code;
      case "gpdb":
        return "ГПБ: Операция ПОКУПКА на сумму " + amountText + ".00 RUB в " + store + ". Доступно: " + balanceText + ".00. Код " + code;
      case "tbank":
        return "Т-Банк: Покупка " + store + " " + amountText + " " + rub + ". " + dateText + " " + timeText +
          ". Остаток " + balanceText + " " + rub + ". Код " + code;
      default:
        return "Сбербанк: Покупка " + amountText + ".00 RUB " + store + " " + dateText.replace(".", "/") + " " + timeText +
          ". Дос. " + balanceText + ".00. SMS " + code;
    }
  }

  const SMS_SAMPLES = [
    { bank: "sber", text: "Сбербанк: Покупка 1 250.00 RUB MAGNIT 12/03 14:22. Дос. 45 320.00. SMS 3821" },
    { bank: "vtb", text: "ВТБ: Вы оплатили ПЯТЕРОЧКА 899.50 " + String.fromCharCode(0x20BD) + " 12.03 14:22. Доступно 21 300.00 " + String.fromCharCode(0x20BD) + ". Код 4471" },
    { bank: "alfa", text: "Альфа-Банк: Покупка: ПерекрЁСТОК - 1 540,00 RUB. Баланс: 38 120,50. Код 8842" },
    { bank: "gpdb", text: "ГПБ: Операция ПОКУПКА на сумму 456.00 RUB в ПЕРЕКРЁСТОК. Доступно: 12 540.00. Код 1234" },
    { bank: "tbank", text: "Т-Банк: Покупка ВКУСВИЛЛ 2 340 " + String.fromCharCode(0x20BD) + ". 12.03 18:45. Остаток 51 200 " + String.fromCharCode(0x20BD) + ". Код 9931" },
    { bank: "sber", text: "Сбербанк: Снятие наличных 5 000.00 RUB банкомат 7014 12/03 10:15. Дос. 40 320.00. SMS 4471" },
    { bank: "vtb", text: "ВТБ: Перевод по СБП 1 500.00 " + String.fromCharCode(0x20BD) + " Клиенту И.И. 12.03 13:47. Доступно 16 800.00 " + String.fromCharCode(0x20BD) + ". Код 7788" },
    { bank: "tbank", text: "Т-Банк: Яндекс Такси 487 " + String.fromCharCode(0x20BD) + ". 12.03 08:12. Остаток 50 713 " + String.fromCharCode(0x20BD) + ". Код 2214" },
    { bank: "alfa", text: "Альфа-Банк: Зачисление: 96 500,00 RUB зарплата. Баланс: 127 420,50" },
    { bank: "gpdb", text: "Газпромбанк: Операция ПОКУПКА на сумму 12 900.00 RUB в OZON. Доступно: 2 640.00. Код 8127" }
  ];

  // ---------- Права ----------

  function can(user, action, target, members) {
    if (!user) return false;
    const role = user.role;
    switch (action) {
      case "seeAll":
        return role === "owner" || role === "adult";
      case "seeLimits":
        return role === "owner" || role === "adult";
      case "addOwn":
        return true;
      case "addOther":
        return role === "owner";
      case "editExpense":
        if (role === "owner") return true;
        if (role === "adult") return !target || target.memberId === user.id || isChildExpense(members, target);
        return !!target && target.memberId === user.id;
      case "deleteExpense":
        if (role === "owner") return true;
        if (role === "adult") return !target || target.memberId === user.id || isChildExpense(members, target);
        return !!target && target.memberId === user.id;
      case "setLimits":
        return role === "owner";
      case "manageFamily":
        return role === "owner";
      case "export":
        return true;
      default:
        return false;
    }
  }

  function isChildExpense(members, expense) {
    if (!expense || !members) return false;
    const member = members.find(function (item) { return item.id === expense.memberId; });
    return !!member && member.role === "child";
  }

  function memberById(state, id) {
    return (state.members || []).find(function (member) { return member.id === id; }) || null;
  }

  function memberColor(state, id) {
    const member = memberById(state, id);
    return member ? member.color : "#9A918A";
  }

  function memberName(state, id) {
    const member = memberById(state, id);
    return member ? member.name : "Кто-то";
  }

  function visibleExpenses(state, user, monthKey) {
    const list = (state.expenses || []).filter(function (expense) {
      if (monthKey && monthKeyOf(expense.at) !== monthKey) return false;
      if (!user) return false;
      if (user.role === "child") return expense.memberId === user.id;
      return true;
    });
    return list.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  }

  // ---------- Расчёты ----------

  function sum(list) {
    return round2(list.reduce(function (acc, item) { return acc + (Number(item.amount) || 0); }, 0));
  }

  function spent(list) {
    return sum(list.filter(function (e) { return e.kind !== "income"; }));
  }

  function income(list) {
    return sum(list.filter(function (e) { return e.kind === "income"; }));
  }

  function byCategory(list) {
    const map = {};
    list.forEach(function (expense) {
      if (expense.kind === "income") return;
      const id = expense.categoryId || "other";
      map[id] = round2((map[id] || 0) + expense.amount);
    });
    return CATEGORIES
      .filter(function (cat) { return map[cat.id]; })
      .map(function (cat) { return { category: cat, amount: map[cat.id], over: cat.limit ? Math.max(0, round2(map[cat.id] - cat.limit)) : 0 }; })
      .sort(function (a, b) { return b.amount - a.amount; });
  }

  function byDay(list, monthKey) {
    const days = monthDays(monthKey);
    const map = {};
    days.forEach(function (day) { map[day] = 0; });
    list.forEach(function (expense) {
      if (expense.kind === "income") return;
      const key = String(expense.at).slice(0, 10);
      if (map[key] !== undefined) map[key] = round2(map[key] + expense.amount);
    });
    return days.map(function (day) { return { date: day, amount: map[day] }; });
  }

  function byMember(state, list) {
    const map = {};
    list.forEach(function (expense) {
      if (expense.kind === "income") return;
      map[expense.memberId] = round2((map[expense.memberId] || 0) + expense.amount);
    });
    return (state.members || [])
      .filter(function (member) { return map[member.id]; })
      .map(function (member) { return { member: member, amount: map[member.id] }; })
      .sort(function (a, b) { return b.amount - a.amount; });
  }

  function summary(state, user, monthKey) {
    const key = monthKey || state.month || currentMonthKey();
    const list = visibleExpenses(state, user, key);
    const total = spent(list);
    const incomeTotal = income(list);
    const isChild = user && user.role === "child";
    const limit = isChild ? (user.allowance || 0) : (state.limit || 0);
    const left = round2(limit - total);
    const percent = limit > 0 ? Math.min(100, Math.round((total / limit) * 100)) : 0;
    const over = left < 0 ? round2(Math.abs(left)) : 0;

    const days = monthDays(key);
    const today = todayISO();
    const passed = days.filter(function (d) { return d <= today; }).length || days.length;
    const isCurrent = key === currentMonthKey();
    const remaining = isCurrent ? Math.max(0, days.length - passed) : 0;
    const avg = passed ? round2(total / passed) : 0;
    const perDayLeft = remaining ? round2(Math.max(0, left) / remaining) : 0;

    const prevKey = prevMonthKey(key);
    const prevList = visibleExpenses(state, user, prevKey);
    const prevTotal = spent(prevList);
    // Честное сравнение: прошлый месяц берём за то же число дней, что прошло сейчас.
    const prevSame = spent(prevList.filter(function (expense) {
      return dayOf(expense.at) <= passed;
    }));
    const diff = round2(total - prevSame);
    const diffPercent = prevSame ? Math.round((diff / prevSame) * 100) : null;

    const categories = byCategory(list);
    const smsCount = list.filter(function (e) { return e.source === "sms" && e.kind !== "income"; }).length;
    const expenseCount = list.filter(function (e) { return e.kind !== "income"; }).length;

    return {
      monthKey: key,
      list: list,
      total: total,
      income: incomeTotal,
      limit: limit,
      left: left,
      percent: percent,
      over: over,
      categories: categories,
      days: byDay(list, key),
      members: byMember(state, list),
      avg: avg,
      perDayLeft: perDayLeft,
      remaining: remaining,
      passed: passed,
      prevKey: prevKey,
      prevTotal: prevTotal,
      prevSame: prevSame,
      diff: diff,
      diffPercent: diffPercent,
      count: expenseCount,
      smsCount: smsCount,
      smsShare: expenseCount ? Math.round((smsCount / expenseCount) * 100) : 0
    };
  }

  function allowanceLeft(state, member, monthKey) {
    const key = monthKey || state.month || currentMonthKey();
    const given = (state.expenses || []).filter(function (expense) {
      return expense.kind === "income" && expense.memberId === member.id && monthKeyOf(expense.at) === key;
    }).reduce(function (acc, item) { return acc + item.amount; }, 0);
    const base = round2(given || member.allowance || 0);
    const spentTotal = spent(visibleExpenses(state, member, key));
    return { given: base, spent: spentTotal, left: round2(base - spentTotal) };
  }

  function statusOfLeft(left, percent) {
    if (left < 0) return { key: "over", label: "Лимит исчерпан", tone: "bad" };
    if (percent >= 90) return { key: "soon", label: "Почти всё потрачено", tone: "warn" };
    if (percent >= 70) return { key: "mid", label: "Расход выше среднего", tone: "warn" };
    return { key: "ok", label: "В рамках лимита", tone: "good" };
  }

  // ---------- CSV ----------

  function csvEscape(value) {
    const text = String(value === null || value === undefined ? "" : value);
    if (/[",;\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function buildCsv(state, user, monthKey) {
    const key = monthKey || state.month || currentMonthKey();
    const rows = visibleExpenses(state, user, key).map(function (expense) {
      const member = memberById(state, expense.memberId);
      const bank = expense.bank ? bankById(expense.bank) : null;
      return [
        String(expense.at).slice(0, 10),
        timeOf(expense.at),
        member ? member.name : "",
        expense.title,
        categoryById(expense.categoryId).name,
        moneyPlain(expense.amount),
        expense.kind === "income" ? "доход" : "расход",
        expense.source === "sms" ? "SMS" : "вручную",
        bank ? bank.name : "",
        expense.balance === null || expense.balance === undefined ? "" : moneyPlain(expense.balance),
        expense.note || ""
      ].map(csvEscape).join(",");
    });
    // BOM в начале, чтобы Excel открыл русский текст без вопросов.
    return "\uFEFF" + CSV_HEADER.join(",") + "\n" + rows.join("\n") + "\n";
  }

  function parseCsv(text) {
    const lines = String(text || "").replace(/^\s*/, "").split(/\r?\n/).filter(function (line) { return line.trim(); });
    if (!lines.length) return { ok: false, error: "Пустой файл" };
    const out = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cells = splitCsvLine(lines[i]);
      if (cells.length < 6) continue;
      out.push({
        date: cells[0],
        time: cells[1],
        member: cells[2],
        title: cells[3],
        category: cells[4],
        amount: cleanNumber(cells[5]),
        kind: cells[6] === "доход" ? "income" : "expense"
      });
    }
    return { ok: true, rows: out };
  }

  function splitCsvLine(line) {
    const out = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') {
        if (quoted && line[i + 1] === '"') { current += '"'; i += 1; }
        else quoted = !quoted;
      } else if (char === "," && !quoted) {
        out.push(current);
        current = "";
      } else {
        current += char;
      }
    }
    out.push(current);
    return out;
  }

  // ---------- CRUD ----------

  function addExpense(state, user, data) {
    const amount = round2(data.amount);
    if (!(amount > 0)) return { ok: false, error: "Введите сумму больше нуля" };
    const member = data.memberId ? memberById(state, data.memberId) : user;
    if (!member) return { ok: false, error: "Не выбран участник" };
    if (user.role === "child" && member.id !== user.id) return { ok: false, error: "Ребёнок может записывать только свои траты" };
    if (user.role === "adult" && member.role === "owner") return { ok: false, error: "Нельзя записать трату на владельца" };
    const entry = {
      id: makeId("e"),
      amount: amount,
      kind: data.kind === "income" ? "income" : "expense",
      title: String(data.title || "Без названия").trim().slice(0, 60),
      categoryId: categoryById(data.categoryId || "other").id,
      memberId: member.id,
      at: data.at || nowISO(),
      source: data.source || "manual",
      bank: data.bank || null,
      balance: data.balance === undefined ? null : round2(data.balance),
      code: data.code || null,
      raw: data.raw || "",
      note: String(data.note || "").trim().slice(0, 120)
    };
    state.expenses.push(entry);
    return { ok: true, expense: entry };
  }

  function addFromSms(state, user, text) {
    const parsed = parseSms(text);
    if (!parsed.ok) return parsed;
    if (isDuplicate(state.expenses, parsed)) {
      return { ok: false, duplicate: true, error: "Такая трата уже добавлена", parsed: parsed };
    }
    const memberId = user.role === "child" ? user.id
      : (state.members.find(function (m) { return (m.banks || []).includes(parsed.bank); }) || state.members[0]).id;
    return addExpense(state, user, Object.assign({}, parsed, { memberId: memberId, source: "sms" }));
  }

  function updateExpense(state, user, id, patch) {
    const expense = state.expenses.find(function (item) { return item.id === id; });
    if (!expense) return { ok: false, error: "Трата не найдена" };
    if (!can(user, "editExpense", expense, state.members)) return { ok: false, error: "Нет прав на изменение" };
    if (patch.amount !== undefined) {
      const amount = round2(patch.amount);
      if (!(amount > 0)) return { ok: false, error: "Сумма должна быть больше нуля" };
      expense.amount = amount;
    }
    if (patch.title !== undefined) expense.title = String(patch.title).trim().slice(0, 60) || expense.title;
    if (patch.categoryId !== undefined) expense.categoryId = categoryById(patch.categoryId).id;
    if (patch.memberId !== undefined && can(user, "addOther")) expense.memberId = patch.memberId;
    if (patch.at !== undefined) expense.at = patch.at;
    if (patch.note !== undefined) expense.note = String(patch.note).trim().slice(0, 120);
    return { ok: true, expense: expense };
  }

  function removeExpense(state, user, id) {
    const expense = state.expenses.find(function (item) { return item.id === id; });
    if (!expense) return { ok: false, error: "Трата не найдена" };
    if (!can(user, "deleteExpense", expense, state.members)) return { ok: false, error: "Нет прав на удаление" };
    state.expenses = state.expenses.filter(function (item) { return item.id !== id; });
    return { ok: true };
  }

  function setLimits(state, user, patch) {
    if (!can(user, "setLimits")) return { ok: false, error: "Лимиты меняет только владелец" };
    if (patch.limit !== undefined) {
      const value = round2(patch.limit);
      if (value < 0) return { ok: false, error: "Лимит не может быть отрицательным" };
      state.limit = value;
    }
    if (patch.categoryId && patch.categoryLimit !== undefined) {
      const cat = categoryById(patch.categoryId);
      cat.limit = Math.max(0, round2(patch.categoryLimit));
    }
    return { ok: true };
  }

  function setAllowance(state, user, memberId, value) {
    if (!can(user, "setLimits")) return { ok: false, error: "Карманные деньги меняет только владелец" };
    const member = memberById(state, memberId);
    if (!member) return { ok: false, error: "Участник не найден" };
    member.allowance = Math.max(0, round2(value));
    return { ok: true, member: member };
  }

  function addMember(state, user, data) {
    if (!can(user, "manageFamily")) return { ok: false, error: "Состав семьи меняет только владелец" };
    const name = String(data.name || "").trim();
    if (!name) return { ok: false, error: "Введите имя" };
    if (state.members.length >= 8) return { ok: false, error: "Не больше 8 участников" };
    const member = {
      id: makeId("m"),
      name: name.slice(0, 20),
      role: ROLES[data.role] ? data.role : "child",
      note: String(data.note || "").slice(0, 40),
      emoji: data.emoji || "🙂",
      color: data.color || "#7A5C9E",
      banks: data.banks || [],
      allowance: Math.max(0, round2(data.allowance || 0)),
      active: true
    };
    state.members.push(member);
    return { ok: true, member: member };
  }

  function monthsOf(state) {
    const set = {};
    (state.expenses || []).forEach(function (expense) { set[monthKeyOf(expense.at)] = true; });
    set[currentMonthKey()] = true;
    return Object.keys(set).sort().reverse();
  }

  return {
    BANKS: BANKS,
    ROLES: ROLES,
    CATEGORIES: CATEGORIES,
    KINDS: KINDS,
    CSV_HEADER: CSV_HEADER,
    SMS_SAMPLES: SMS_SAMPLES,
    demoState: demoState,
    parseSms: parseSms,
    isDuplicate: isDuplicate,
    detectCategory: detectCategory,
    normalizeStore: normalizeStore,
    renderSms: renderSms,
    can: can,
    memberById: memberById,
    memberName: memberName,
    memberColor: memberColor,
    bankById: bankById,
    bankByName: bankByName,
    categoryById: categoryById,
    roleByKey: roleByKey,
    visibleExpenses: visibleExpenses,
    summary: summary,
    byCategory: byCategory,
    byDay: byDay,
    byMember: byMember,
    allowanceLeft: allowanceLeft,
    statusOfLeft: statusOfLeft,
    addExpense: addExpense,
    addFromSms: addFromSms,
    updateExpense: updateExpense,
    removeExpense: removeExpense,
    setLimits: setLimits,
    setAllowance: setAllowance,
    addMember: addMember,
    monthsOf: monthsOf,
    buildCsv: buildCsv,
    parseCsv: parseCsv,
    money: money,
    moneyPlain: moneyPlain,
    round2: round2,
    shortDate: shortDate,
    fullDate: fullDate,
    timeOf: timeOf,
    dayOf: dayOf,
    monthKeyOf: monthKeyOf,
    currentMonthKey: currentMonthKey,
    prevMonthKey: prevMonthKey,
    monthLabel: monthLabel,
    monthLabelGenitive: monthLabelGenitive,
    monthIn: monthIn,
    daysInMonth: daysInMonth,
    monthDays: monthDays,
    weekdayShort: weekdayShort,
    isoDate: isoDate,
    todayISO: todayISO,
    nowISO: nowISO,
    makeId: makeId,
    plural: plural
  };
});
