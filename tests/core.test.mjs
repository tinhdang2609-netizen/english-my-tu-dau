import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const Core = require(path.join(ROOT, "core.js"));

// Load window.EN_DATA from data.js inside a clean VM sandbox
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data.js"), "utf8"), sandbox);
const DATA = sandbox.window.EN_DATA;

// 1. Dataset integrity
assert.equal(DATA.stages.length, 6, "Must have 6 stages (0..5)");
assert.equal(DATA.items.length, 360, "Must have 360 core items");
assert.equal(DATA.roleplays.length, 12, "Must have 12 American roleplays");
assert.equal(DATA.meta.accent, "en-US");
const totalUnits = DATA.stages.reduce((acc, s) => acc + s.units.length, 0);
assert.equal(totalUnits, 15, "Must have 15 units");

for (const it of DATA.items) {
  assert.ok(it.id && it.en && it.ipa && it.ph && it.vi && it.ex && it.exVi && it.tip, `Incomplete item ${it.id}`);
}
for (const rp of DATA.roleplays) {
  assert.ok(rp.turns.length >= 6, `Roleplay ${rp.id} should have >= 6 turns`);
}

// 2. en-US speech normalization & speaking target selection
assert.equal(Core.cleanEnglishForSpeech("A — Apple"), "A. Apple");
assert.equal(
  Core.cleanEnglishForSpeech("Flap T giọng Mỹ: water / better / city"),
  "water, better, city"
);
assert.equal(Core.cleanEnglishForSpeech("going to → gonna"), "going to. gonna");
assert.equal(
  Core.cleanEnglishForSpeech("Ngữ điệu câu hỏi Mỹ: Lên giọng vs Xuống giọng", "Are you busy? / Where do you live?"),
  "Are you busy?, Where do you live?"
);

const ipaItem = DATA.items.find((x) => x.id === "e0_ipa_01");
assert.equal(Core.getSpeakPracticeTarget(ipaItem), "The water in this city tastes better.");

// 3. Spoken scoring (with American contraction normalization)
const perfect = Core.scoreSpokenText("What are you gonna do tonight?", "what are you going to do tonight");
assert.equal(perfect.score, 100, "Contraction 'gonna' must match 'going to'");
assert.ok(perfect.words.every((w) => w.ok));

const partial = Core.scoreSpokenText("Can I get an iced latte?", "can I get a coffee");
assert.equal(partial.matched, 3);
assert.equal(partial.score, 50);

const emptySpoken = Core.scoreSpokenText("Hello there", "");
assert.equal(emptySpoken.score, 0);

// 4. SRS lifecycle (1 -> 3 -> 7 -> 14 -> 30 days)
const st = Core.createEmptyUserState();
const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);

let rec = Core.recordReview(st, "e0_a", "good", t0);
assert.equal(rec.level, 1);
assert.equal(rec.dueAt, t0 + 1 * Core.DAY_MS);
assert.equal(Core.getSrsInfo(st, "e0_a", t0 + 1000).status, "learning");
assert.equal(Core.getSrsInfo(st, "e0_a", t0 + Core.DAY_MS + 1000).isDue, true);

// Advance through levels 2..5
rec = Core.recordReview(st, "e0_a", "good", t0 + 1 * Core.DAY_MS);
assert.equal(rec.level, 2); // 3d
rec = Core.recordReview(st, "e0_a", "good", t0 + 4 * Core.DAY_MS);
assert.equal(rec.level, 3); // 7d
rec = Core.recordReview(st, "e0_a", "good", t0 + 11 * Core.DAY_MS);
assert.equal(rec.level, 4); // 14d
assert.equal(Core.getSrsInfo(st, "e0_a", t0 + 12 * Core.DAY_MS).status, "mastered");
rec = Core.recordReview(st, "e0_a", "good", t0 + 25 * Core.DAY_MS);
assert.equal(rec.level, 5); // 30d

// Forget resets to due immediately
rec = Core.recordReview(st, "e0_a", "again", t0 + 55 * Core.DAY_MS);
assert.equal(rec.level, 0);
assert.equal(Core.getSrsInfo(st, "e0_a", t0 + 55 * Core.DAY_MS).isDue, true);

// Daily deck prioritizes due cards first
const deck = Core.pickDailyDeck(DATA.items.slice(0, 10), st, 5, t0 + 55 * Core.DAY_MS);
assert.equal(deck[0].id, "e0_a");

// 5. Quiz (listen2vi, en2vi, vi2en) & Match game
const qsListen = Core.buildQuizQuestions(DATA.items.slice(0, 20), DATA.items, { count: 8, direction: "listen2vi" });
assert.equal(qsListen.length, 8);
for (const q of qsListen) {
  assert.equal(q.choices.length, 4);
  assert.equal(q.choices.filter((c) => c.isCorrect).length, 1);
  assert.ok(q.speakText.length > 0);
}

const qsVi2En = Core.buildQuizQuestions(DATA.items.slice(60, 90), DATA.items, { count: 5, direction: "vi2en" });
assert.equal(qsVi2En.length, 5);
assert.equal(qsVi2En[0].choices.filter((c) => c.isCorrect).length, 1);

const matchTiles = Core.buildMatchTiles(DATA.items.slice(0, 20), 6);
assert.equal(matchTiles.length, 12);
const enSide = matchTiles.filter((t) => t.side === "en");
const viSide = matchTiles.filter((t) => t.side === "vi");
assert.equal(enSide.length, 6);
assert.equal(viSide.length, 6);

// 6. Sanitizer security (prototype pollution guard)
const poisoned = JSON.parse('{"__proto__":{"polluted":true},"learned":{"__proto__":true,"e0_a":true},"notes":{"constructor":"bad","e0_a":"ok"},"theme":"light","showPh":false}');
const clean = Core.sanitizeUserState(poisoned);
assert.equal(({}).polluted, undefined);
assert.equal(Object.prototype.hasOwnProperty.call(clean.learned, "__proto__"), false);
assert.equal(clean.learned.e0_a, true);
assert.equal(clean.notes.e0_a, "ok");
assert.equal(clean.theme, "light");
assert.equal(clean.showPh, false);

// 7. Markdown export UTF-8 diacritics
const md = Core.exportToMarkdown(DATA.items, DATA.stages, st, t0);
assert.ok(md.includes("# Sổ Tay Tiếng Anh Mỹ Từ Số 0 (en-US)"));
assert.ok(md.includes("Nền tảng số 0 · Phát âm Mỹ"));
assert.ok(md.includes("Chặng 5 · Bản xứ Mỹ C1"));

// 8. Accent-insensitive search
const found = Core.filterItems(DATA.items, { stage: "all", query: "ca phe" }, st);
assert.ok(found.length >= 2, "Accent-insensitive Vietnamese search for 'ca phe' should match coffee items");

console.log("ALL TESTS PASSED: 360 items, 6 stages, 15 units, 12 roleplays, SRS, Mic scorer, Quiz, Match, Sanitizer & Markdown OK.");
