const L = require("../tracker/logic.js");

let pass = 0;
let fail = 0;

function check(name, condition, extra) {
  if (condition) { pass += 1; return; }
  fail += 1;
  console.log("FAIL: " + name + (extra ? " -> " + JSON.stringify(extra) : ""));
}

const samples = [
  ["Сбербанк: Покупка 1 250.00 RUB MAGNIT 12/03 14:22. Дос. 45 320.00. SMS 3821", { bank: "sber", amount: 1250, title: "Магнит", categoryId: "grocery", balance: 45320, code: "3821" }],
  ["ВТБ: Вы оплатили ПЯТЕРОЧКА 899.50 ₽ 12.03 14:22. Доступно 21 300.00 ₽. Код 4471", { bank: "vtb", amount: 899.5, categoryId: "grocery", balance: 21300, code: "4471" }],
  ["Альфа-Банк: Покупка: Перекрёсток - 1 540,00 RUB. Баланс: 38 120,50. Код 8842", { bank: "alfa", amount: 1540, categoryId: "grocery", balance: 38120.5, code: "8842" }],
  ["ГПБ: Операция ПОКУПКА на сумму 456.00 RUB в ПЕРЕКРЁСТОК. Доступно: 12 540.00. Код 1234", { bank: "gpdb", amount: 456, categoryId: "grocery", balance: 12540, code: "1234" }],
  ["Т-Банк: Покупка ВКУСВИЛЛ 2 340 ₽. 12.03 18:45. Остаток 51 200 ₽. Код 9931", { bank: "tbank", amount: 2340, categoryId: "grocery", balance: 51200, code: "9931" }],
  ["Сбербанк: Снятие наличных 5 000.00 RUB банкомат 7014 12/03 10:15. Дос. 40 320.00. SMS 4471", { bank: "sber", amount: 5000, categoryId: "cash" }],
  ["ВТБ: Перевод по СБП 1 500.00 ₽ Клиенту И.И. 12.03 13:47. Доступно 16 800.00 ₽. Код 7788", { bank: "vtb", amount: 1500, categoryId: "transfer" }],
  ["Т-Банк: Яндекс Такси 487 ₽. 12.03 08:12. Остаток 50 713 ₽. Код 2214", { bank: "tbank", amount: 487, categoryId: "transport" }],
  ["Альфа-Банк: Зачисление: 96 500,00 RUB зарплата. Баланс: 127 420,50", { bank: "alfa", amount: 96500, kind: "income", balance: 127420.5 }],
  ["Газпромбанк: Операция ПОКУПКА на сумму 12 900.00 RUB в OZON. Доступно: 2 640.00. Код 8127", { bank: "gpdb", amount: 12900, categoryId: "online" }]
];

samples.forEach(function (pair) {
  const r = L.parseSms(pair[0]);
  const want = pair[1];
  Object.keys(want).forEach(function (key) {
    check(pair[0].slice(0, 30) + " :: " + key, r.ok && r[key] === want[key], r);
  });
});

check("no amount", L.parseSms("Сбербанк: Код подтверждения 1234").ok === false);
check("not a bank", L.parseSms("Доставка заказа 554 прибыла в пункт выдачи").ok === false);
check("empty", L.parseSms("   ").ok === false);

// round-trip: сгенерированное демо-SMS должно читаться парсером
const sms = L.renderSms({ title: "ЛУКОЙЛ", bank: "sber" }, { amount: 2100, at: "2026-12-10T15:04", balance: 40000, code: "4411", bank: "sber" });
const back = L.parseSms(sms);
check("round-trip sber", back.ok && back.amount === 2100 && back.categoryId === "car", { sms: sms, back: back });

// автокатегоризация
check("cat cafe", L.detectCategory("Шоколадница", "expense") === "cafe");
check("cat health", L.detectCategory("АПТЕКА РИГА", "expense") === "health");
check("cat mobile", L.detectCategory("МТС", "expense") === "mobile");
check("cat fallback", L.detectCategory("Неизвестный магазин 24", "expense") === "other");

// дубликат
const state = L.demoState();
const first = L.parseSms(samples[0][0]);
check("dup detect", L.isDuplicate([{ source: "sms", bank: first.bank, amount: first.amount, code: first.code, at: first.at }], first));

// видимость по ролям
const owner = state.members[0];
const adult = state.members[1];
const child = state.members[2];
const all = L.visibleExpenses(state, owner, state.month);
const kid = L.visibleExpenses(state, child, state.month);
check("child sees only own", kid.length > 0 && kid.every(function (e) { return e.memberId === child.id; }));
check("adult sees all", L.visibleExpenses(state, adult, state.month).length === all.length);

// сводка
const s = L.summary(state, owner, state.month);
check("summary total > 0", s.total > 0, s.total);
check("left = limit - total", L.round2(s.left) === L.round2(s.limit - s.total));
check("percent bounded", s.percent >= 0 && s.percent <= 100);
check("categories sorted", s.categories.every(function (c, i) { return i === 0 || s.categories[i - 1].amount >= c.amount; }));
check("days = month length", s.days.length === L.daysInMonth(state.month));

// карманные
const a = L.allowanceLeft(state, child, state.month);
check("allowance math", L.round2(a.left) === L.round2(a.given - a.spent), a);

// права
check("child cannot see limits", L.can(child, "seeLimits") === false);
check("owner can set limits", L.can(owner, "setLimits") === true);
check("adult cannot delete foreign", L.can(adult, "deleteExpense", { memberId: owner.id }, state.members) === false);
check("child cannot delete foreign", L.can(child, "deleteExpense", { memberId: adult.id }, state.members) === false);
check("owner can edit child", L.can(owner, "editExpense", { memberId: child.id }, state.members) === true);
check("adult can edit child", L.can(adult, "editExpense", { memberId: child.id }, state.members) === true);
check("adult can delete child", L.can(adult, "deleteExpense", { memberId: child.id }, state.members) === true);
check("child can edit own", L.can(child, "editExpense", { memberId: child.id }, state.members) === true);
check("child can delete own", L.can(child, "deleteExpense", { memberId: child.id }, state.members) === true);
check("child cannot edit foreign", L.can(child, "editExpense", { memberId: owner.id }, state.members) === false);
check("child can export", L.can(child, "export") === true);

// добавление
const before = state.expenses.length;
const added = L.addExpense(state, child, { amount: 150, title: "Мороженое", categoryId: "grocery" });
check("child adds own", added.ok && added.expense.memberId === child.id && state.expenses.length === before + 1);
const denied = L.addExpense(state, child, { amount: 150, memberId: owner.id });
check("child cannot add for owner", denied.ok === false);
const kidExpense = added.expense;
const adultEdit = L.updateExpense(state, adult, kidExpense.id, { title: "Мороженое и сок" });
check("adult edits child expense", adultEdit.ok && kidExpense.title === "Мороженое и сок");
const adultDel = L.removeExpense(state, adult, kidExpense.id);
check("adult deletes child expense", adultDel.ok);
const kidOwn = L.addExpense(state, child, { amount: 90, title: "Жвачка", categoryId: "grocery" }).expense;
check("child deletes own expense", L.removeExpense(state, child, kidOwn.id).ok);
const badAmount = L.addExpense(state, owner, { amount: 0 });
check("zero amount rejected", badAmount.ok === false);

// лимиты
check("set limits owner", L.setLimits(state, owner, { limit: 100000 }).ok);
check("set limits adult", L.setLimits(state, adult, { limit: 1 }).ok === false);

// CSV
const csv = L.buildCsv(state, owner, state.month);
check("csv BOM", csv.charCodeAt(0) === 0xFEFF);
check("csv header", csv.split("\n")[0].indexOf("Дата,Время,Участник") === 1);
check("csv rows", csv.trim().split("\n").length - 1 === L.visibleExpenses(state, owner, state.month).length);
const parsedCsv = L.parseCsv(csv);
check("csv parse", parsedCsv.ok && parsedCsv.rows.length > 0 && parsedCsv.rows[0].amount > 0);
const kidCsv = L.parseCsv(L.buildCsv(state, child, state.month));
check("child csv only own", kidCsv.ok && kidCsv.rows.length > 0 && kidCsv.rows.every(function (row) { return row.member === child.name; }));

// деньги
check("money format", L.money(1250) === "1 250 ₽", L.money(1250));
check("money frac", L.money(899.5) === "899,50 ₽", L.money(899.5));

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
