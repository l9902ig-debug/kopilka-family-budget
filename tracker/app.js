(function () {
  "use strict";

  const L = window.ExpenseLogic;
  const KEY_DATA = "kopilka:workspace";
  const KEY_USER = "kopilka:user";
  const KEY_THEME = "kopilka:theme";

  const ICONS = {
    grocery: "🛒", cafe: "☕", transport: "🚕", car: "⛽", health: "💊",
    home: "🏠", kids: "🧸", clothes: "👕", fun: "🎬", mobile: "📱",
    online: "📦", cash: "💵", transfer: "↔️", other: "🧾"
  };

  const TABS = [
    { key: "overview", label: "Обзор", ico: "🏠" },
    { key: "expenses", label: "Траты", ico: "🧾" },
    { key: "budget", label: "Бюджет", ico: "🎯" },
    { key: "family", label: "Семья", ico: "👪" }
  ];

  const app = document.getElementById("app");
  let state = null;
  let user = null;
  let tab = "overview";
  let pickedMonth = null;
  let filters = { q: "", categoryId: "", memberId: "", source: "" };
  let logCursor = 0;

  // ---------- Хранение ----------

  function load() {
    const raw = localStorage.getItem(KEY_DATA);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (data && data.members && data.expenses) return data;
      } catch (e) { /* повреждённые данные — начинаем с демо */ }
    }
    return L.demoState();
  }

  function save() {
    localStorage.setItem(KEY_DATA, JSON.stringify(state));
  }

  function month() {
    return pickedMonth || state.month || L.currentMonthKey();
  }

  // ---------- Тема ----------

  function applyTheme(name) {
    document.documentElement.setAttribute("data-theme", name);
    localStorage.setItem(KEY_THEME, name);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", name === "dark" ? "#171216" : "#5C2E4A");
  }

  // ---------- Утилиты вывода ----------

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function toast(text, bad) {
    const box = document.getElementById("toast");
    box.textContent = text;
    box.className = "toast on" + (bad ? " bad" : "");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { box.className = "toast"; }, 2600);
  }

  function pluralDays(count) {
    return count + " " + L.plural(count, "день", "дня", "дней");
  }

  // Подзаголовок экрана: «за декабрь 2026».
  function forMonth(key) {
    return "за " + L.monthLabel(key || month()).toLowerCase();
  }

  function sheet(id, html) {
    const dialog = document.getElementById(id);
    dialog.innerHTML = '<div class="sheet-inner">' + html + "</div>";
    dialog.showModal();
    return dialog;
  }

  function closeSheets() {
    ["expense-dialog", "sms-dialog", "limits-dialog", "member-dialog", "profile-dialog", "confirm-dialog"]
      .forEach(function (id) {
        const dialog = document.getElementById(id);
        if (dialog.open) dialog.close();
      });
  }

  // ---------- Вход ----------

  function renderLogin() {
    const cards = state.members.map(function (member) {
      const role = L.roleByKey(member.role);
      const banks = (member.banks || []).map(function (id) {
        const bank = L.bankById(id);
        return bank ? bank.short : "";
      }).filter(Boolean).join(", ");
      return '<button class="login-card" data-enter="' + esc(member.id) + '">' +
        '<span class="avatar" style="background:' + esc(member.color) + '22;border-color:' + esc(member.color) + '55">' + esc(member.emoji) + "</span>" +
        '<div class="login-name">' + esc(member.name) + "</div>" +
        '<div class="login-note">' + esc(member.note || role.label) + "</div>" +
        '<span class="login-role">' + esc(role.short) + "</span>" +
        (banks ? '<div class="login-banks">' + esc(banks) + "</div>" : "") +
        "</button>";
    }).join("");

    app.innerHTML = '<div class="login">' +
      '<img class="login-logo" src="assets/logo.svg" alt="Копилка">' +
      "<h1>Копилка</h1>" +
      '<p class="login-sub">' + esc(state.family) + "<br>траты семьи — в одном месте</p>" +
      '<div class="login-grid">' + cards + "</div>" +
      '<div class="login-foot">Выбери, кто считает деньги.<br>Данные хранятся только на этом устройстве.</div>' +
      "</div>";
  }

  // ---------- Шапка ----------

  function renderHeader(title, sub) {
    const months = L.monthsOf(state);
    const current = month();
    const options = months.map(function (key) {
      return '<option value="' + esc(key) + '"' + (key === current ? " selected" : "") + ">" + esc(L.monthLabel(key)) + "</option>";
    }).join("");
    return '<header class="header">' +
      '<div class="header-title">' + esc(title) +
      (sub ? '<span class="header-sub">' + esc(sub) + "</span>" : "") + "</div>" +
      '<label class="month-picker"><select data-month>' + options + "</select></label>" +
      '<button class="icon-btn" data-profile title="Профиль">' + esc(user.emoji) + "</button>" +
      "</header>";
  }

  // ---------- Обзор ----------

  function renderOverview() {
    const s = L.summary(state, user, month());
    const isChild = user.role === "child";
    const status = L.statusOfLeft(s.left, s.percent);
    const bar = Math.min(100, s.percent);

    let hero = '<div class="hero">' +
      '<div class="hero-label">' + (isChild ? "Осталось от карманных" : "Осталось в этом месяце") + "</div>" +
      '<div class="hero-sum' + (s.left < 0 ? " over" : "") + '">' + esc(L.money(Math.abs(s.left))) + "</div>" +
      '<span class="hero-status tone-' + status.tone + '">' +
      (s.left < 0 ? esc(L.money(s.over)) + " сверх лимита" : esc(status.label)) + "</span>" +
      '<div class="progress' + (s.left < 0 ? " over" : "") + '"><span style="width:' + bar + '%"></span></div>' +
      '<div class="hero-foot"><span>Потрачено ' + esc(L.money(s.total)) + "</span><span>" +
      (isChild ? "выдано " + esc(L.money(s.limit)) : "лимит " + esc(L.money(s.limit))) + "</span></div>" +
      "</div>";

    const tiles = isChild
      ? '<div class="tiles">' +
        tile("Мои траты", L.money(s.total), s.count + " " + L.plural(s.count, "операция", "операции", "операций")) +
        tile("Средний день", L.money(s.avg), "за " + pluralDays(s.passed)) +
        "</div>"
      : '<div class="tiles">' +
        tile("Потрачено", L.money(s.total), s.count + " " + L.plural(s.count, "трата", "траты", "трат")) +
        tile("Хватит на день", s.remaining ? L.money(s.perDayLeft) : "—", s.remaining ? pluralDays(s.remaining) + " до конца" : "месяц закрыт") +
        tile("Средний день", L.money(s.avg), "за " + pluralDays(s.passed)) +
        tile("Столько же в " + L.monthIn(s.prevKey), L.money(s.prevSame),
          s.diffPercent === null ? "нет данных" :
          (s.diff <= 0 ? "тратим на " + Math.abs(s.diffPercent) + "% меньше" : "тратим на " + s.diffPercent + "% больше")) +
        "</div>";

    const cats = s.categories.slice(0, isChild ? 4 : 5);
    const catRows = cats.length ? cats.map(function (row) {
      const percent = row.category.limit ? Math.min(100, Math.round((row.amount / row.category.limit) * 100)) : 0;
      return '<div class="cat-row">' +
        '<div class="cat-top"><span class="cat-name"><i class="cat-dot" style="background:' + esc(row.category.color) + '"></i>' +
        esc(row.category.name) + '</span><span class="cat-sum">' + esc(L.money(row.amount)) + "</span></div>" +
        (row.category.limit ? '<div class="cat-bar"><span style="width:' + percent + "%;background:" +
          esc(row.over ? L.categoryById(row.category.id).color : row.category.color) + ";opacity:" +
          (row.over ? "1" : ".75") + '"></span></div>' +
          '<div class="cat-foot' + (row.over ? " over" : "") + '">' +
          (row.over ? "превышение на " + esc(L.money(row.over)) : "из " + esc(L.money(row.category.limit))) +
          "</div>" : '<div class="cat-foot">без лимита</div>') +
        "</div>";
    }).join("") : '<div class="empty"><b>Пока нет трат</b>Добавь первую — кнопкой внизу справа.</div>';

    const bars = renderBars(s);
    const recent = s.list.filter(function (e) { return e.kind !== "income"; }).slice(0, 5);

    return renderHeader(isChild ? "Привет, " + user.name : user.name, forMonth()) +
      '<div class="page">' + hero +
      '<div class="section">' + tiles + "</div>" +
      '<div class="section"><div class="section-head"><span class="section-title">Куда ушли деньги</span>' +
      '<button class="section-link" data-goto="expenses">Все траты</button></div>' +
      '<div class="card">' + catRows + "</div></div>" +
      (isChild ? "" : '<div class="section"><div class="section-head"><span class="section-title">По дням</span>' +
        '<span class="stat-inline">максимум ' + esc(L.money(Math.max.apply(null, s.days.map(function (d) { return d.amount; }).concat([0])))) + "</span></div>" +
        '<div class="card">' + bars + "</div></div>") +
      '<div class="section"><div class="section-head"><span class="section-title">Последние траты</span>' +
      '<button class="section-link" data-add="manual">Добавить</button></div>' +
      (recent.length ? renderList(recent) : '<div class="empty"><b>Пусто</b>Нажми «+», чтобы записать трату или вставить SMS.</div>') +
      "</div></div>" + renderTabs();
  }

  function tile(label, value, note, tone) {
    return '<div class="tile"><div class="tile-label">' + esc(label) + "</div>" +
      '<div class="tile-sum' + (tone ? " " + tone : "") + '">' + esc(value) + "</div>" +
      (note ? '<div class="tile-note">' + esc(note) + "</div>" : "") + "</div>";
  }

  function renderBars(s) {
    const max = Math.max.apply(null, s.days.map(function (d) { return d.amount; }).concat([1]));
    const today = L.todayISO();
    const step = s.days.length > 20 ? 3 : 1;
    const cols = s.days.map(function (day, index) {
      const height = Math.round((day.amount / max) * 84) + (day.amount > 0 ? 4 : 2);
      const label = (index + 1) % step === 0 ? String(L.dayOf(day.date + "T00:00")) : "";
      return '<div class="bar-col" title="' + esc(L.shortDate(day.date)) + ": " + esc(L.money(day.amount)) + '">' +
        '<span class="bar' + (day.date === today ? " today" : "") + '" style="height:' + height + 'px"></span>' +
        '<span class="bar-label">' + esc(label) + "</span></div>";
    }).join("");
    return '<div class="bars">' + cols + "</div>";
  }

  // ---------- Траты ----------

  function filtered() {
    const list = L.visibleExpenses(state, user, month());
    const q = filters.q.trim().toLowerCase();
    return list.filter(function (expense) {
      if (filters.categoryId && expense.categoryId !== filters.categoryId) return false;
      if (filters.memberId && expense.memberId !== filters.memberId) return false;
      if (filters.source && expense.source !== filters.source) return false;
      if (!q) return true;
      const member = L.memberName(state, expense.memberId);
      return (expense.title || "").toLowerCase().includes(q) ||
        member.toLowerCase().includes(q) ||
        L.categoryById(expense.categoryId).name.toLowerCase().includes(q) ||
        (expense.note || "").toLowerCase().includes(q);
    });
  }

  function renderList(list) {
    const groups = [];
    const map = {};
    list.forEach(function (expense) {
      const day = String(expense.at).slice(0, 10);
      if (!map[day]) { map[day] = { date: day, items: [], sum: 0 }; groups.push(map[day]); }
      map[day].items.push(expense);
      if (expense.kind !== "income") map[day].sum = L.round2(map[day].sum + expense.amount);
    });
    return groups.map(function (group) {
      return '<div class="day-group"><div class="day-head"><span>' + dayCaption(group.date) + "</span>" +
        '<span class="day-sum">' + esc(L.money(group.sum)) + "</span></div>" +
        group.items.map(renderExpense).join("") + "</div>";
    }).join("");
  }

  function isoShift(date, days) {
    const parts = String(date).split("-").map(Number);
    return L.isoDate(new Date(parts[0], parts[1] - 1, parts[2] + days));
  }

  function dayCaption(date) {
    const today = L.todayISO();
    if (date === today) return "Сегодня";
    if (isoShift(date, 1) === today) return "Вчера";
    const parts = String(date).split("-").map(Number);
    const names = { 0: "Вс", 1: "Пн", 2: "Вт", 3: "Ср", 4: "Чт", 5: "Пт", 6: "Сб" };
    return names[new Date(parts[0], parts[1] - 1, parts[2]).getDay()] + ", " + L.shortDate(date);
  }

  function renderExpense(expense) {
    const cat = L.categoryById(expense.categoryId);
    const member = L.memberById(state, expense.memberId);
    const bank = expense.bank ? L.bankById(expense.bank) : null;
    const isIncome = expense.kind === "income";
    const sign = isIncome ? "+" : "−";
    const meta = [
      isIncome ? "доход" : cat.name,
      user.role !== "child" && member ? member.name : "",
      L.timeOf(expense.at),
      bank ? bank.short : ""
    ].filter(Boolean);
    return '<button class="expense" data-open="' + esc(expense.id) + '">' +
      '<span class="expense-icon" style="background:' + esc(cat.color) + '">' + esc(ICONS[cat.id] || "🧾") + "</span>" +
      '<span class="expense-main"><span class="expense-title">' + esc(expense.title) + "</span>" +
      '<span class="expense-meta">' + meta.map(function (m) { return esc(m); }).join(" · ") +
      (expense.source === "sms" ? ' <span class="badge-sms">SMS</span>' : ' <span class="badge-manual">вручную</span>') +
      "</span></span>" +
      '<span class="expense-right"><span class="expense-sum' + (isIncome ? " income" : "") + '">' +
      esc(sign + L.money(expense.amount).replace("-", "")) + "</span>" +
      (expense.balance !== null && expense.balance !== undefined && !isIncome
        ? '<span class="expense-meta">' + esc(L.money(expense.balance)) + "</span>" : "") +
      "</span></button>";
  }

  function renderExpenses() {
    const s = L.summary(state, user, month());
    const list = filtered();
    const canExport = L.can(user, "export");

    const chips = [{ id: "", name: "Все" }].concat(L.CATEGORIES.filter(function (cat) {
      return s.categories.some(function (row) { return row.category.id === cat.id; });
    }));
    const catChips = chips.map(function (cat) {
      return '<button class="chip' + (filters.categoryId === cat.id ? " on" : "") + '" data-cat="' + esc(cat.id) + '">' +
        (cat.id ? esc(ICONS[cat.id] || "") + " " : "") + esc(cat.name) + "</button>";
    }).join("");

    const sourceChips = [["", "Всё"], ["sms", "Из SMS"], ["manual", "Вручную"]].map(function (pair) {
      return '<button class="chip' + (filters.source === pair[0] ? " on" : "") + '" data-source="' + esc(pair[0]) + '">' + esc(pair[1]) + "</button>";
    }).join("");

    const memberChips = user.role === "child" ? "" :
      '<button class="chip' + (filters.memberId === "" ? " on" : "") + '" data-person="">Все</button>' +
      state.members.map(function (m) {
        return '<button class="chip' + (filters.memberId === m.id ? " on" : "") + '" data-person="' + esc(m.id) + '">' +
          esc(m.emoji + " " + m.name) + "</button>";
      }).join("");

    return renderHeader("Траты", forMonth() + " · " + L.money(s.total)) +
      '<div class="page">' +
      '<input class="search" data-search placeholder="Поиск: магазин, категория, человек" value="' + esc(filters.q) + '">' +
      '<div class="filters">' + catChips + "</div>" +
      (memberChips ? '<div class="filters">' + memberChips + "</div>" : "") +
      '<div class="filters">' + sourceChips +
      (canExport ? '<button class="chip" data-csv="1">⬇ CSV</button>' : "") + "</div>" +
      (list.length ? '<div data-list>' + renderList(list) + "</div>" : '<div class="empty"><b>Ничего не найдено</b>Попробуй сбросить фильтры или добавить трату.</div>') +
      "</div>" + renderTabs();
  }

  // ---------- Бюджет ----------

  function renderBudget() {
    const s = L.summary(state, user, month());
    const isChild = user.role === "child";

    if (isChild) {
      const a = L.allowanceLeft(state, user, month());
      return renderHeader("Мои деньги", forMonth()) +
        '<div class="page">' +
        '<div class="hero"><div class="hero-label">Осталось от карманных</div>' +
        '<div class="hero-sum' + (a.left < 0 ? " over" : "") + '">' + esc(L.money(Math.abs(a.left))) + "</div>" +
        '<span class="hero-status tone-' + L.statusOfLeft(a.left, a.given ? (a.spent / a.given) * 100 : 0).tone + '">' +
        (a.left < 0 ? "потратил больше, чем получил" : "расходую спокойно") + "</span>" +
        '<div class="progress' + (a.left < 0 ? " over" : "") + '"><span style="width:' +
        (a.given ? Math.min(100, Math.round((a.spent / a.given) * 100)) : 0) + '%"></span></div>' +
        '<div class="hero-foot"><span>потрачено ' + esc(L.money(a.spent)) + "</span><span>выдано " + esc(L.money(a.given)) + "</span></div></div>" +
        '<div class="note-card">Карманные деньги выдаёт папа. Если нужно больше — поговори с ним: он может изменить сумму в разделе «Семья».</div>' +
        "</div>" + renderTabs();
    }

    const percent = s.limit ? Math.min(100, Math.round((s.total / s.limit) * 100)) : 0;
    const limitRows = L.CATEGORIES.filter(function (cat) {
      return s.categories.some(function (row) { return row.category.id === cat.id; }) || cat.limit;
    }).map(function (cat) {
      const row = s.categories.find(function (r) { return r.category.id === cat.id; });
      const amount = row ? row.amount : 0;
      const width = cat.limit ? Math.min(100, Math.round((amount / cat.limit) * 100)) : 0;
      return '<div class="cat-row">' +
        '<div class="cat-top"><span class="cat-name">' +
        esc(ICONS[cat.id] || "") + " " + esc(cat.name) + '</span><span class="cat-sum">' + esc(L.money(amount)) +
        (cat.limit ? ' <span style="color:var(--muted);font-weight:500">/ ' + esc(L.moneyPlain(cat.limit)) + "</span>" : "") +
        "</span></div>" +
        (cat.limit ? '<div class="cat-bar"><span style="width:' + width + "%;background:" + esc(cat.color) +
          (row && row.over ? "" : ";opacity:.75") + '"></span></div>' +
          '<div class="cat-foot' + (row && row.over ? " over" : "") + '">' +
          (row && row.over ? "превышение на " + esc(L.money(row.over)) : "остаток " + esc(L.money(cat.limit - amount))) +
          "</div>" : '<div class="cat-foot">без лимита</div>') +
        "</div>";
    }).join("");

    const kids = state.members.filter(function (m) { return m.role === "child"; }).map(function (m) {
      const a = L.allowanceLeft(state, m, month());
      return '<div class="kid"><span class="avatar sm" style="background:' + esc(m.color) + '22;border-color:' + esc(m.color) + '55">' + esc(m.emoji) + "</span>" +
        '<span class="kid-main"><span class="kid-name">' + esc(m.name) + "</span>" +
        '<span class="kid-meta">выдано ' + esc(L.money(a.given)) + " · потрачено " + esc(L.money(a.spent)) + "</span></span>" +
        '<span class="kid-right"><span class="kid-left' + (a.left < 0 ? " bad" : "") + '">' + esc(L.money(a.left)) + "</span>" +
        (L.can(user, "setLimits") ? '<span class="kid-meta"><button class="section-link" data-allow="' + esc(m.id) + '">изменить выдачу</button></span>' : "") +
        "</span></div>";
    }).join("");

    const adults = state.members.filter(function (m) { return m.role !== "child"; }).map(function (m) {
      const row = s.members.find(function (r) { return r.member.id === m.id; });
      const amount = row ? row.amount : 0;
      const width = s.total ? Math.round((amount / s.total) * 100) : 0;
      return '<div class="cat-row">' +
        '<div class="cat-top"><span class="cat-name"><span class="avatar xs" style="background:' + esc(m.color) + '22">' + esc(m.emoji) + "</span>" +
        esc(m.name) + '</span><span class="cat-sum">' + esc(L.money(amount)) + " <span style=\"color:var(--muted);font-weight:500\">" + width + "%</span></span></div>" +
        '<div class="cat-bar"><span style="width:' + width + "%;background:" + esc(m.color) + ';opacity:.75"></span></div></div>';
    }).join("");

    return renderHeader("Бюджет", forMonth()) +
      '<div class="page">' +
      '<div class="hero"><div class="hero-label">Общий лимит семьи</div>' +
      '<div class="hero-sum' + (s.left < 0 ? " over" : "") + '">' + esc(L.money(Math.abs(s.left))) + "</div>" +
      '<span class="hero-status tone-' + L.statusOfLeft(s.left, s.percent).tone + '">' +
      (s.left < 0 ? "лимит исчерпан" : "из " + L.money(s.limit)) + "</span>" +
      '<div class="progress' + (s.left < 0 ? " over" : "") + '"><span style="width:' + percent + '%"></span></div>' +
      '<div class="hero-foot"><span>потрачено ' + esc(L.money(s.total)) + "</span><span>" +
      (s.remaining ? pluralDays(s.remaining) + " до конца месяца" : "месяц закрыт") + "</span></div></div>" +

      (L.can(user, "setLimits")
        ? '<div class="btn-row" style="margin-bottom:18px"><button class="btn ghost" data-limits="1">Настроить лимиты</button></div>'
        : "") +

      '<div class="section"><div class="section-head"><span class="section-title">Лимиты по категориям</span></div>' +
      '<div class="card">' + (limitRows || '<div class="empty">В этом месяце трат пока нет</div>') + "</div></div>" +

      (kids ? '<div class="section"><div class="section-head"><span class="section-title">Карманные деньги</span></div>' +
        '<div class="card">' + kids + "</div></div>" : "") +

      '<div class="section"><div class="section-head"><span class="section-title">Кто сколько потратил</span></div>' +
      '<div class="card">' + adults + "</div></div>" +
      "</div>" + renderTabs();
  }

  // ---------- Семья ----------

  function renderFamily() {
    const s = L.summary(state, user, month());
    const manage = L.can(user, "manageFamily");

    const rows = state.members.map(function (m) {
      const row = s.members.find(function (r) { return r.member.id === m.id; });
      const role = L.roleByKey(m.role);
      const banks = (m.banks || []).map(function (id) {
        const bank = L.bankById(id);
        return bank ? bank.short : "";
      }).filter(Boolean).join(", ");
      const a = m.role === "child" ? L.allowanceLeft(state, m, month()) : null;
      return '<div class="person"><span class="avatar sm" style="background:' + esc(m.color) + '22;border-color:' + esc(m.color) + '55">' + esc(m.emoji) + "</span>" +
        '<span class="person-main"><span class="person-name">' + esc(m.name) +
        ' <span class="role-tag ' + esc(m.role) + '">' + esc(role.short) + "</span></span>" +
        '<span class="person-meta">' + esc(m.note || "") + (banks ? " · " + esc(banks) : "") + "</span></span>" +
        '<span class="person-right"><span class="person-sum">' + esc(L.money(row ? row.amount : 0)) + "</span>" +
        '<span class="person-meta">' + (m.id === user.id ? "это ты" : (a ? "остаток " + esc(L.money(a.left)) : "")) + "</span></span>" +
        (manage ? '<button class="icon-btn" data-edit-member="' + esc(m.id) + '">✎</button>' : "") +
        "</div>";
    }).join("");

    const smsShare = '<div class="tiles">' +
      tile("Всего операций", String(s.list.length), forMonth()) +
      tile("Из SMS", s.smsCount + " из " + s.count, s.smsShare + "% трат распознано", "good") +
      tile("Введено вручную", String(s.count - s.smsCount), "без сообщения банка") +
      tile("Участников", String(state.members.length), manage ? "можно добавить" : "управляет папа") +
      "</div>";

    const bankRows = L.BANKS.map(function (bank) {
      const used = state.members.some(function (m) { return (m.banks || []).includes(bank.id); });
      const owner = state.members.find(function (m) { return (m.banks || []).includes(bank.id); });
      return '<div class="bank-row' + (used ? "" : " off") + '">' +
        '<span class="bank-check">' + (used ? "✓" : "") + "</span>" +
        "<span>" + esc(bank.name) + "</span>" +
        '<span class="bank-owner">' + esc(used && owner ? owner.name : "не подключён") + "</span></div>";
    }).join("");

    return renderHeader("Семья", forMonth() + " · " + state.members.length + " " + L.plural(state.members.length, "человек", "человека", "человек")) +
      '<div class="page">' +
      '<div class="section">' + smsShare + "</div>" +
      '<div class="section"><div class="section-head"><span class="section-title">Участники</span>' +
      (manage ? '<button class="section-link" data-add-member="1">+ человек</button>' : "") + "</div>" +
      '<div class="card">' + rows + "</div></div>" +
      '<div class="section"><div class="section-head"><span class="section-title">Как попасть в семью</span></div>' +
      '<div class="card">Код приглашения:<div class="invite">' + esc(state.invite) + "</div>" +
      '<div class="hint" style="margin:0">Родственник вводит код на своём телефоне — и видит общие траты. В демо-версии данные не синхронизируются между устройствами.</div>' +
      (manage ? '<button class="btn ghost" style="margin-top:10px" data-new-invite="1">Выдать новый код</button>' : "") +
      "</div></div>" +
      '<div class="section"><div class="section-head"><span class="section-title">Подключённые банки</span></div>' +
      '<div class="card">' + bankRows +
      '<div class="hint" style="margin:12px 0 0">SMS читается вставкой текста: в настоящей версии для Android приложение само читает сообщения банка после разрешения.</div>' +
      "</div></div>" +
      "</div>" + renderTabs();
  }

  // ---------- Каркас ----------

  function renderTabs() {
    return '<nav class="tabs">' + TABS.map(function (t) {
      return '<button class="tab' + (tab === t.key ? " on" : "") + '" data-tab="' + t.key + '">' +
        '<span class="ico">' + t.ico + "</span>" + t.label + "</button>";
    }).join("") + "</nav>" + '<button class="fab" data-add="manual" aria-label="Добавить трату">+</button>';
  }

  function render() {
    if (!user) { renderLogin(); return; }
    const pages = { overview: renderOverview, expenses: renderExpenses, budget: renderBudget, family: renderFamily };
    app.innerHTML = (pages[tab] || renderOverview)();
  }

  // ---------- Диалог траты ----------

  function expenseDialog(expense) {
    const editing = !!expense;
    const catOptions = L.CATEGORIES.map(function (c) {
      return '<option value="' + c.id + '"' + (expense && expense.categoryId === c.id ? " selected" : (!expense && c.id === "grocery" ? " selected" : "")) + ">" +
        esc(ICONS[c.id] + " " + c.name) + "</option>";
    }).join("");
    const members = state.members.filter(function (m) {
      if (user.role === "child") return m.id === user.id;
      if (user.role === "adult") return m.role !== "owner";
      return true;
    }).map(function (m) {
      return '<option value="' + m.id + '"' + (expense && expense.memberId === m.id ? " selected" : (!expense && m.id === user.id ? " selected" : "")) + ">" +
        esc(m.emoji + " " + m.name) + "</option>";
    }).join("");
    const canOther = L.can(user, "addOther");

    sheet("expense-dialog", '<div class="sheet-head"><span class="sheet-title">' + (editing ? "Трата" : "Новая трата") + "</span>" +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      (!editing ? '<div class="seg"><button data-mode="manual" class="on">Вручную</button>' +
        '<button data-mode="sms">Из SMS</button></div>' : "") +
      '<div class="field"><span class="field-label">Сколько</span>' +
      '<input type="number" inputmode="decimal" step="0.01" min="0" data-amount placeholder="0" value="' +
      (expense ? L.moneyPlain(expense.amount) : "") + '"></div>' +
      '<div class="field"><span class="field-label">Где или на что</span>' +
      '<input data-title placeholder="Магнит, такси, аптека" value="' + esc(expense ? expense.title : "") + '"></div>' +
      '<div class="field-row">' +
      '<div class="field"><span class="field-label">Категория</span><select data-cat>' + catOptions + "</select></div>" +
      '<div class="field"><span class="field-label">Кто потратил</span><select data-person-select' + (canOther ? "" : " disabled") + ">" + members + "</select></div>" +
      "</div>" +
      '<div class="field-row">' +
      '<div class="field"><span class="field-label">Дата</span><input type="date" data-date value="' +
      esc(expense ? String(expense.at).slice(0, 10) : L.todayISO()) + '"></div>' +
      '<div class="field"><span class="field-label">Время</span><input type="time" data-time value="' +
      esc(expense ? L.timeOf(expense.at) : String(new Date().toTimeString().slice(0, 5))) + '"></div>' +
      "</div>" +
      '<div class="field"><span class="field-label">Комментарий</span>' +
      '<input data-note placeholder="необязательно" value="' + esc(expense ? expense.note : "") + '"></div>' +
      (editing && L.can(user, "deleteExpense", expense, state.members)
        ? '<button class="btn danger" data-delete="' + esc(expense.id) + '" style="margin-top:6px">Удалить трату</button>'
        : "") +
      '<button class="btn" data-save="' + esc(expense ? expense.id : "") + '" style="margin-top:14px">' +
      (editing ? "Сохранить" : "Добавить") + "</button>");
  }

  function smsDialog() {
    const samples = L.SMS_SAMPLES.slice(0, 5).map(function (pair) {
      const bank = L.bankById(pair.bank);
      return '<button class="sample" data-sample="' + esc(pair.text) + '"><b>' + esc(bank ? bank.name : "") + "</b>" + esc(pair.text) + "</button>";
    }).join("");
    sheet("sms-dialog", '<div class="sheet-head"><span class="sheet-title">Вставь SMS банка</span>' +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<div class="field"><span class="field-label">Сообщение</span>' +
      '<textarea data-sms placeholder="Сбербанк: Покупка 1 250.00 RUB MAGNIT 12/03 14:22. Дос. 45 320.00. SMS 3821"></textarea></div>' +
      '<div id="sms-preview"></div>' +
      '<button class="btn" data-parse="1">Разобрать</button>' +
      '<div class="divider"></div>' +
      '<div class="hint" style="margin:0 0 8px">Примеры сообщений пяти банков — нажми, чтобы подставить:</div>' +
      '<div class="samples">' + samples + "</div>");
  }

  function showSmsPreview(parsed, raw) {
    const box = document.getElementById("sms-preview");
    if (!box) return;
    if (!parsed.ok) {
      box.innerHTML = '<div class="picked err"><div class="picked-title">Не получилось</div>' +
        '<div class="picked-meta">' + esc(parsed.error) + "</div>" +
        '<button class="btn ghost sm" style="margin-top:10px" data-fill-manual="' + esc(raw) + '">Ввести вручную</button></div>';
      return;
    }
    const cat = L.categoryById(parsed.categoryId);
    const bank = L.bankById(parsed.bank);
    box.innerHTML = '<div class="picked"><div class="picked-title">' + esc(parsed.title) + " · " + esc(L.money(parsed.amount)) + "</div>" +
      '<div class="picked-meta">' + esc(bank.name) + " · " + esc(ICONS[cat.id] + " " + cat.name) +
      " · " + esc(L.fullDate(parsed.at) + " " + L.timeOf(parsed.at)) +
      (parsed.balance !== null ? " · остаток " + esc(L.money(parsed.balance)) : "") +
      (parsed.code ? " · код " + esc(parsed.code) : "") + "</div>" +
      '<button class="btn" style="margin-top:10px" data-add-sms="1">Добавить трату</button></div>';
    const dialog = document.getElementById("sms-dialog");
    dialog.dataset.parsed = JSON.stringify(parsed);
  }

  function limitsDialog() {
    const rows = L.CATEGORIES.filter(function (c) { return c.limit; }).map(function (c) {
      return '<div class="field-row" style="align-items:end">' +
        '<div class="field" style="margin-bottom:9px"><span class="field-label">' + esc(ICONS[c.id] + " " + c.name) + "</span>" +
        '<input type="number" min="0" step="500" data-cat-limit="' + c.id + '" value="' + c.limit + '"></div>' +
        '<div class="field" style="margin-bottom:9px"><span class="field-label">Потрачено</span>' +
        '<div class="tile-sum" style="font-size:15px;padding:11px 0">' + esc(L.money((L.summary(state, user, month()).categories.find(function (r) { return r.category.id === c.id; }) || {}).amount || 0)) + "</div></div>" +
        "</div>";
    }).join("");
    sheet("limits-dialog", '<div class="sheet-head"><span class="sheet-title">Лимиты</span>' +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<div class="field"><span class="field-label">Общий лимит семьи на месяц</span>' +
      '<input type="number" min="0" step="1000" data-limit value="' + state.limit + '"></div>' +
      '<div class="divider"></div><div class="hint" style="margin:0 0 8px">Лимиты по категориям</div>' + rows +
      '<button class="btn" data-save-limits="1" style="margin-top:12px">Сохранить</button>');
  }

  function allowanceDialog(member) {
    const a = L.allowanceLeft(state, member, month());
    sheet("limits-dialog", '<div class="sheet-head"><span class="sheet-title">Карманные: ' + esc(member.name) + "</span>" +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<div class="tiles" style="margin-bottom:14px">' +
      tile("Выдано в этом месяце", L.money(a.given)) +
      tile("Потрачено", L.money(a.spent), "остаток " + L.money(a.left), a.left < 0 ? "bad" : "good") +
      "</div>" +
      '<div class="field"><span class="field-label">Сколько выдавать каждый месяц</span>' +
      '<input type="number" min="0" step="100" data-allowance value="' + member.allowance + '"></div>' +
      '<div class="field"><span class="field-label">Разовое пополнение сейчас</span>' +
      '<input type="number" min="0" step="100" data-give placeholder="0"></div>' +
      '<button class="btn" data-save-allowance="' + esc(member.id) + '">Сохранить</button>');
  }

  function memberDialog(member) {
    const isNew = !member;
    const roleOptions = ["owner", "adult", "child"].map(function (key) {
      return '<option value="' + key + '"' + (member && member.role === key ? " selected" : (!member && key === "child" ? " selected" : "")) + ">" +
        esc(L.roleByKey(key).label) + "</option>";
    }).join("");
    const bankOptions = L.BANKS.map(function (bank) {
      const on = member && (member.banks || []).includes(bank.id);
      return '<label class="chip" style="display:inline-flex;gap:6px;align-items:center">' +
        '<input type="checkbox" data-bank="' + bank.id + '"' + (on ? " checked" : "") + ' style="width:auto">' + esc(bank.name) + "</label>";
    }).join("");
    sheet("member-dialog", '<div class="sheet-head"><span class="sheet-title">' + (isNew ? "Новый участник" : esc(member.name)) + "</span>" +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<div class="field"><span class="field-label">Имя</span><input data-m-name value="' + esc(member ? member.name : "") + '" placeholder="Например, Артём"></div>' +
      '<div class="field"><span class="field-label">Кто в семье</span><input data-m-note value="' + esc(member ? member.note : "") + '" placeholder="сын, 12 лет"></div>' +
      '<div class="field-row">' +
      '<div class="field"><span class="field-label">Роль</span><select data-m-role>' + roleOptions + "</select></div>" +
      '<div class="field"><span class="field-label">Значок</span><input data-m-emoji maxlength="2" value="' + esc(member ? member.emoji : "🙂") + '"></div>' +
      "</div>" +
      '<div class="field"><span class="field-label">Карманные в месяц (для ребёнка)</span>' +
      '<input type="number" min="0" step="100" data-m-allow value="' + (member ? member.allowance : 1000) + '"></div>' +
      '<div class="field"><span class="field-label">Банки</span><div class="filters" style="flex-wrap:wrap">' + bankOptions + "</div></div>" +
      '<button class="btn" data-save-member="' + esc(member ? member.id : "") + '">' + (isNew ? "Добавить" : "Сохранить") + "</button>");
  }

  function profileDialog() {
    const s = L.summary(state, user, month());
    const theme = document.documentElement.getAttribute("data-theme");
    sheet("profile-dialog", '<div class="sheet-head"><span class="sheet-title">' + esc(user.name) + "</span>" +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<div class="tiles" style="margin-bottom:14px">' +
      tile("Роль", L.roleByKey(user.role).label, user.note) +
      tile("Трат за месяц", String(s.count), L.money(s.total)) +
      "</div>" +
      '<div class="field"><span class="field-label">Имя</span><input data-rename value="' + esc(user.name) + '"></div>' +
      '<button class="btn ghost" data-theme="1" style="margin-bottom:8px">' +
      (theme === "dark" ? "☀️ Светлая тема" : "🌙 Тёмная тема") + "</button>" +
      '<button class="btn ghost" data-logout="1" style="margin-bottom:8px">Выйти и выбрать другого</button>' +
      '<button class="btn danger" data-reset="1">Сбросить к демо-данным</button>' +
      '<div class="hint" style="margin:14px 0 0">Данные лежат в памяти браузера на этом устройстве. На сервер ничего не уходит.</div>');
  }

  function confirmDialog(text, onYes) {
    sheet("confirm-dialog", '<div class="sheet-head"><span class="sheet-title">Точно?</span>' +
      '<button class="sheet-close" data-close="1">×</button></div>' +
      '<p style="margin:0 0 16px;color:var(--muted)">' + esc(text) + "</p>" +
      '<div class="btn-row"><button class="btn ghost" data-close="1">Отмена</button>' +
      '<button class="btn danger" data-yes="1">Да</button></div>');
    document.getElementById("confirm-dialog")._yes = onYes;
  }

  // ---------- Действия ----------

  function saveExpense(id) {
    const dialog = document.getElementById("expense-dialog");
    const amount = Number(dialog.querySelector("[data-amount]").value);
    const title = dialog.querySelector("[data-title]").value.trim();
    const categoryId = dialog.querySelector("[data-cat]").value;
    const person = dialog.querySelector("[data-person-select]");
    const memberId = person && !person.disabled ? person.value : user.id;
    const date = dialog.querySelector("[data-date]").value;
    const time = dialog.querySelector("[data-time]").value || "12:00";
    const note = dialog.querySelector("[data-note]").value;
    const data = {
      amount: amount, title: title || "Без названия", categoryId: categoryId,
      memberId: memberId, at: (date || L.todayISO()) + "T" + time, note: note
    };
    if (!title) data.title = L.categoryById(categoryId).name;
    const result = id ? L.updateExpense(state, user, id, data) : L.addExpense(state, user, data);
    if (!result.ok) { toast(result.error, true); return; }
    save();
    closeSheets();
    toast(id ? "Сохранили" : "Добавили трату");
    render();
  }

  function addFromSms(parsed) {
    const result = L.addFromSms(state, user, parsed.raw);
    if (!result.ok) { toast(result.error, true); return; }
    save();
    closeSheets();
    toast("Трата из SMS добавлена");
    tab = "expenses";
    render();
  }

  function saveLimits() {
    const dialog = document.getElementById("limits-dialog");
    const general = dialog.querySelector("[data-limit]");
    if (general) {
      const result = L.setLimits(state, user, { limit: Number(general.value) });
      if (!result.ok) { toast(result.error, true); return; }
    }
    dialog.querySelectorAll("[data-cat-limit]").forEach(function (input) {
      L.setLimits(state, user, { categoryId: input.getAttribute("data-cat-limit"), categoryLimit: Number(input.value) });
    });
    save();
    closeSheets();
    toast("Лимиты обновлены");
    render();
  }

  function saveAllowance(memberId) {
    const dialog = document.getElementById("limits-dialog");
    const value = Number(dialog.querySelector("[data-allowance]").value);
    const give = Number(dialog.querySelector("[data-give]").value);
    L.setAllowance(state, user, memberId, value);
    if (give > 0) {
      const member = L.memberById(state, memberId);
      L.addExpense(state, user, {
        amount: give, kind: "income", title: "Карманные деньги",
        categoryId: "transfer", memberId: memberId, note: "Разовое пополнение"
      });
      toast("Выдано " + L.money(give) + " · " + member.name);
    } else {
      toast("Суму обновили");
    }
    save();
    closeSheets();
    render();
  }

  function saveMember(id) {
    const dialog = document.getElementById("member-dialog");
    const banks = [];
    dialog.querySelectorAll("[data-bank]").forEach(function (box) {
      if (box.checked) banks.push(box.getAttribute("data-bank"));
    });
    const data = {
      name: dialog.querySelector("[data-m-name]").value,
      note: dialog.querySelector("[data-m-note]").value,
      role: dialog.querySelector("[data-m-role]").value,
      emoji: dialog.querySelector("[data-m-emoji]").value || "🙂",
      allowance: Number(dialog.querySelector("[data-m-allow]").value),
      banks: banks
    };
    if (id) {
      const member = L.memberById(state, id);
      if (!member) return;
      Object.assign(member, {
        name: data.name.trim() || member.name, note: data.note, role: data.role,
        emoji: data.emoji, allowance: Math.max(0, data.allowance), banks: banks
      });
      toast("Обновили");
    } else {
      const result = L.addMember(state, user, data);
      if (!result.ok) { toast(result.error, true); return; }
      toast(result.member.name + " в семье");
    }
    save();
    closeSheets();
    render();
  }

  function exportCsv() {
    const csv = L.buildCsv(state, user, month());
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kopilka-" + month() + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 800);
    toast("Файл CSV готов");
  }

  // ---------- События ----------

  app.addEventListener("click", function (event) {
    const enter = event.target.closest("[data-enter]");
    if (enter) {
      user = L.memberById(state, enter.getAttribute("data-enter"));
      sessionStorage.setItem(KEY_USER, user.id);
      tab = "overview";
      render();
      return;
    }
    const btn = event.target.closest("button[data-tab],button[data-goto]");
    if (btn) {
      tab = btn.getAttribute("data-tab") || btn.getAttribute("data-goto");
      filters = { q: "", categoryId: "", memberId: "", source: "" };
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (event.target.closest("[data-add='manual']")) { expenseDialog(null); return; }
    if (event.target.closest("[data-add='sms']")) { smsDialog(); return; }
    if (event.target.closest("[data-limits]")) { limitsDialog(); return; }
    if (event.target.closest("[data-csv]")) { exportCsv(); return; }
    if (event.target.closest("[data-profile]")) { profileDialog(); return; }
    if (event.target.closest("[data-add-member]")) { memberDialog(null); return; }

    const editMember = event.target.closest("[data-edit-member]");
    if (editMember) { memberDialog(L.memberById(state, editMember.getAttribute("data-edit-member"))); return; }

    const allow = event.target.closest("[data-allow]");
    if (allow) { allowanceDialog(L.memberById(state, allow.getAttribute("data-allow"))); return; }

    const open = event.target.closest("[data-open]");
    if (open) {
      const expense = state.expenses.find(function (e) { return e.id === open.getAttribute("data-open"); });
      if (expense) expenseDialog(expense);
      return;
    }

    const cat = event.target.closest("[data-cat]");
    if (cat && cat.classList.contains("chip")) {
      filters.categoryId = cat.getAttribute("data-cat") === filters.categoryId ? "" : cat.getAttribute("data-cat");
      render();
      return;
    }
    const source = event.target.closest("[data-source]");
    if (source) {
      filters.source = source.getAttribute("data-source") === filters.source ? "" : source.getAttribute("data-source");
      render();
      return;
    }
    const person = event.target.closest("[data-person]");
    if (person && person.classList.contains("chip")) {
      filters.memberId = person.getAttribute("data-person") === filters.memberId ? "" : person.getAttribute("data-person");
      render();
      return;
    }

    const invite = event.target.closest("[data-new-invite]");
    if (invite) {
      state.invite = "KOPI-" + (1000 + Math.floor(Math.random() * 8999));
      save();
      toast("Новый код: " + state.invite);
      render();
    }
  });

  app.addEventListener("change", function (event) {
    const select = event.target.closest("[data-month]");
    if (select) { pickedMonth = select.value; render(); }
  });

  app.addEventListener("input", function (event) {
    if (!event.target.matches("[data-search]")) return;
    filters.q = event.target.value;
    const holder = app.querySelector("[data-list]");
    if (!holder) return;
    const list = filtered();
    holder.innerHTML = list.length ? renderList(list) : "<b>Ничего не найдено</b>Попробуй другое слово.";
    holder.classList.toggle("empty", !list.length);
  });

  // Диалоги: делегируем на document
  document.addEventListener("click", function (event) {
    const dialog = event.target.closest("dialog");
    if (!dialog) return;
    const inside = event.target.closest("[data-close],[data-save],[data-save-limits],[data-save-allowance],[data-save-member],[data-delete],[data-parse],[data-add-sms],[data-sample],[data-fill-manual],[data-theme],[data-logout],[data-reset],[data-yes],[data-mode]");
    if (!inside) {
      // клик по затемнению под dialog == клик мимо контента
      if (event.target === dialog) {
        const rect = dialog.querySelector(".sheet-inner").getBoundingClientRect();
        if (event.clientY < rect.top) dialog.close();
      }
      return;
    }
    const id = dialog.id;

    if (inside.matches("[data-close]")) { dialog.close(); return; }
    if (inside.matches("[data-mode]")) {
      const mode = inside.getAttribute("data-mode");
      dialog.querySelectorAll(".seg button").forEach(function (b) { b.classList.toggle("on", b === inside); });
      if (mode === "sms") { dialog.close(); smsDialog(); }
      return;
    }
    if (inside.matches("[data-save]")) {
      const expenseId = inside.getAttribute("data-save");
      saveExpense(expenseId || null);
      return;
    }
    if (inside.matches("[data-delete]")) {
      const expenseId = inside.getAttribute("data-delete");
      confirmDialog("Удалить эту трату? Её не вернуть.", function () {
        const result = L.removeExpense(state, user, expenseId);
        if (!result.ok) { toast(result.error, true); return; }
        save(); closeSheets(); toast("Удалили"); render();
      });
      return;
    }
    if (inside.matches("[data-parse]")) {
      const raw = dialog.querySelector("[data-sms]").value.trim();
      showSmsPreview(L.parseSms(raw), raw);
      return;
    }
    if (inside.matches("[data-add-sms]")) {
      let parsed = null;
      try { parsed = JSON.parse(dialog.dataset.parsed || "null"); } catch (e) { parsed = null; }
      if (parsed) addFromSms(parsed);
      return;
    }
    if (inside.matches("[data-sample]")) {
      dialog.querySelector("[data-sms]").value = inside.getAttribute("data-sample");
      showSmsPreview(L.parseSms(inside.getAttribute("data-sample")), inside.getAttribute("data-sample"));
      return;
    }
    if (inside.matches("[data-fill-manual]")) {
      dialog.close();
      expenseDialog(null);
      return;
    }
    if (inside.matches("[data-save-limits]")) { saveLimits(); return; }
    if (inside.matches("[data-save-allowance]")) { saveAllowance(inside.getAttribute("data-save-allowance")); return; }
    if (inside.matches("[data-save-member]")) {
      const memberId = inside.getAttribute("data-save-member");
      saveMember(memberId || null);
      return;
    }
    if (inside.matches("[data-theme]")) {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
      profileDialog();
      return;
    }
    if (inside.matches("[data-logout]")) {
      sessionStorage.removeItem(KEY_USER);
      user = null;
      closeSheets();
      renderLogin();
      return;
    }
    if (inside.matches("[data-reset]")) {
      confirmDialog("Вернуть демо-данные? Твои траты удалится.", function () {
        localStorage.removeItem(KEY_DATA);
        state = L.demoState();
        save();
        closeSheets();
        toast("Готово, данные демо");
        render();
      });
      return;
    }
    if (inside.matches("[data-yes]")) {
      const yes = document.getElementById("confirm-dialog")._yes;
      document.getElementById("confirm-dialog").close();
      if (yes) yes();
      return;
    }
  });

  // Сохранение имени при переименовании в профиле
  document.addEventListener("change", function (event) {
    if (event.target.matches("[data-rename]")) {
      const name = event.target.value.trim();
      if (name) {
        user.name = name.slice(0, 20);
        save();
        toast("Имя обновлено");
        render();
      }
    }
  });

  // ---------- Старт ----------

  function start() {
    const params = new URLSearchParams(location.search);
    applyTheme(params.get("theme") || localStorage.getItem(KEY_THEME) || "light");
    state = load();
    if (params.has("reset")) {
      localStorage.removeItem(KEY_DATA);
      state = L.demoState();
      save();
    }
    save();
    const savedUser = sessionStorage.getItem(KEY_USER);
    user = savedUser ? L.memberById(state, savedUser) : null;
    // Демопараметры: ?as=<member-id> и ?view=<tab>.
    if (params.has("as")) {
      const id = params.get("as");
      const member = L.memberById(state, id);
      if (member) {
        user = member;
        sessionStorage.setItem(KEY_USER, member.id);
      }
    }
    if (params.has("view")) {
      tab = params.get("view");
    }
    render();
  }

  start();
})();
