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

// 1. Dataset integrity (v2: 440 items, 7 stages, 19 units, 14 roleplays)
assert.equal(DATA.stages.length, 7, "Must have 7 stages (0..6)");
assert.equal(DATA.items.length, 440, "Must have 440 core items");
assert.equal(DATA.roleplays.length, 14, "Must have 14 roleplays");
assert.equal(DATA.meta.accent, "en");
const totalUnits = DATA.stages.reduce((acc, s) => acc + s.units.length, 0);
assert.equal(totalUnits, 19, "Must have 19 units");
assert.equal(DATA.stages[0].count, 80, "Stage 0 Absolute Zero must have 80 starter items");
assert.equal(DATA.roleplays[0].stage, 0, "First roleplay must be Stage 0 ultra-easy");
assert.equal(DATA.roleplays[1].stage, 0, "Second roleplay must be Stage 0 ultra-easy");

for (const it of DATA.items) {
  assert.ok(it.id && it.en && it.ipa && it.ph && it.vi && it.ex && it.exVi && it.tip, `Incomplete item ${it.id}`);
  const speech = Core.cleanEnglishForSpeech(it.en, it.ex);
  assert.ok(speech && !Core.hasVietnameseText(speech), `Speech text should be clean English on ${it.id}: "${speech}"`);
}
for (const rp of DATA.roleplays) {
  assert.ok(rp.turns.length >= 6, `Roleplay ${rp.id} should have >= 6 turns`);
}

// 2. Guided Mini-Lessons chunking & recommendation
const lessons = Core.buildMiniLessons(DATA.items, DATA.stages, 5);
assert.ok(lessons.length >= 80, `Expected >= 80 mini-lessons, got ${lessons.length}`);
assert.equal(lessons[0].stage, 0);
assert.equal(lessons[0].unitId, "z0_familiar");
assert.ok(lessons.every((l) => l.items.length >= 3 && l.items.length <= 7), "Every lesson must be bite-sized (3..7 items)");
const lessonItemSum = lessons.reduce((acc, l) => acc + l.items.length, 0);
assert.equal(lessonItemSum, 440, "Mini-lessons must cover all 440 items without loss");

const st = Core.createEmptyUserState();
assert.equal(st.beginnerMode, true, "New users must start in beginnerMode");
assert.equal(st.showIpa, false, "IPA should be hidden by default in beginnerMode");
assert.equal(Core.getNextRecommendedLesson(lessons, st).id, lessons[0].id);
st.completedLessons[lessons[0].id] = true;
assert.equal(Core.getNextRecommendedLesson(lessons, st).id, lessons[1].id);

// 3. Interactive Sentence Tile Puzzle
const sampleItem = DATA.items.find((x) => x.id === "z0_f_10"); // "I want water."
const puz = Core.buildSentencePuzzle(sampleItem);
assert.deepEqual(puz.expectedWords, ["I", "want", "water"]);
assert.equal(puz.tiles.length, 3);
assert.equal(Core.checkSentencePuzzle(["I", "want", "water"], puz.expectedWords), true);
assert.equal(Core.checkSentencePuzzle(["want", "I", "water"], puz.expectedWords), false);

// 4. Beginner 3-Tap Grammar-Correct Sentence Builder (all 5x8x8 = 320 combos)
let comboCount = 0;
for (const s of Core.BUILDER_SUBJECTS) {
  for (const v of Core.BUILDER_VERBS) {
    for (const o of Core.BUILDER_OBJECTS) {
      const built = Core.composeBeginnerSentence(s.id, v.id, o.id);
      assert.ok(built.en && built.ph && built.vi && built.ruleVi && built.parts.length === 3);
      assert.equal(Core.hasVietnameseText(built.en), false, `English sentence must have no Vietnamese: ${built.en}`);
      comboCount += 1;
    }
  }
}
assert.equal(comboCount, 320);
assert.equal(Core.composeBeginnerSentence("she", "want", "coffee").en, "She wants some coffee.");
assert.equal(Core.composeBeginnerSentence("he", "dont_like", "water").en, "He doesn't like some water.");
assert.equal(Core.composeBeginnerSentence("i", "looking_for", "english").en, "I am looking for an English class.");
assert.equal(Core.composeBeginnerSentence("you", "ask_want", "help").en, "Do you want some help?");
assert.equal(Core.composeBeginnerSentence("i", "can_have", "check").en, "Can I have the check, please?");

// 5. en-US speech normalization & spoken scorer
assert.equal(Core.cleanEnglishForSpeech("A — Apple"), "A. Apple");
assert.equal(Core.cleanEnglishForSpeech("Flap T giọng Mỹ: water / better / city"), "water, better, city");
assert.equal(Core.cleanEnglishForSpeech("going to → gonna"), "going to. gonna");

const perfect = Core.scoreSpokenText("What are you gonna do tonight?", "what are you going to do tonight");
assert.equal(perfect.score, 100);
const partial = Core.scoreSpokenText("Can I get an iced latte?", "can I get a coffee");
assert.equal(partial.score, 50);

// 6. SRS lifecycle (1 -> 3 -> 7 -> 14 -> 30 days)
const srsState = Core.createEmptyUserState();
const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
let rec = Core.recordReview(srsState, "z0_f_01", "good", t0);
assert.equal(rec.level, 1);
assert.equal(rec.dueAt, t0 + 1 * Core.DAY_MS);
assert.equal(Core.getSrsInfo(srsState, "z0_f_01", t0 + Core.DAY_MS + 1000).isDue, true);

rec = Core.recordReview(srsState, "z0_f_01", "good", t0 + 1 * Core.DAY_MS);
assert.equal(rec.level, 2);
rec = Core.recordReview(srsState, "z0_f_01", "good", t0 + 4 * Core.DAY_MS);
assert.equal(rec.level, 3);
rec = Core.recordReview(srsState, "z0_f_01", "good", t0 + 11 * Core.DAY_MS);
assert.equal(rec.level, 4);
assert.equal(Core.getSrsInfo(srsState, "z0_f_01", t0 + 12 * Core.DAY_MS).status, "mastered");
rec = Core.recordReview(srsState, "z0_f_01", "again", t0 + 25 * Core.DAY_MS);
assert.equal(rec.level, 0);
assert.equal(Core.getSrsInfo(srsState, "z0_f_01", t0 + 25 * Core.DAY_MS).isDue, true);

// 7. Quiz (3-choice beginner & 4-choice standard) + Match game
const q3 = Core.buildQuizQuestions(DATA.items.slice(0, 5), DATA.items.slice(0, 20), { count: 5, direction: "listen2vi", choiceCount: 3 });
assert.equal(q3.length, 5);
assert.equal(q3[0].choices.length, 3);
assert.equal(q3[0].choices.filter((c) => c.isCorrect).length, 1);

const matchTiles = Core.buildMatchTiles(DATA.items.slice(0, 20), 6);
assert.equal(matchTiles.length, 12);

// 8. Sanitizer security (prototype pollution guard)
const poisoned = JSON.parse('{"__proto__":{"polluted":true},"completedLessons":{"__proto__":true,"lesson_z0_familiar_1":true},"beginnerMode":false,"showIpa":true}');
const clean = Core.sanitizeUserState(poisoned);
assert.equal(({}).polluted, undefined);
assert.equal(Object.prototype.hasOwnProperty.call(clean.completedLessons, "__proto__"), false);
assert.equal(clean.completedLessons.lesson_z0_familiar_1, true);
assert.equal(clean.beginnerMode, false);
assert.equal(clean.showIpa, true);

// 9. Markdown export UTF-8
const md = Core.exportToMarkdown(DATA.items, DATA.stages, srsState, t0);
assert.ok(md.includes("# Sổ Tay Tiếng Anh Từ Số 0"));
assert.ok(md.includes("Khởi động Số 0 · Chưa biết gì bắt đầu ở đây"));

// 10. Grammar & Rules (v2.2)
assert.equal(DATA.grammar.length, 24, "Must have 24 grammar rules");
assert.equal(DATA.grammar.reduce((a, g) => a + g.exercises.length, 0), 72, "Must have 72 grammar exercises");
const grZero = Core.buildGrammarQuiz(DATA.grammar, { level: "zero", count: 10 }, null, t0);
assert.equal(grZero.length, 10);
for (const q of grZero) {
  assert.equal(q.choices.length, 3);
  assert.equal(q.choices.filter((c) => c.isCorrect).length, 1);
  assert.ok(q.q && q.full && q.exp); // some items are direct questions, not "___" blanks
}
assert.equal(Core.buildGrammarQuiz(DATA.grammar, { ruleId: "gr_01", count: 3 }, null, t0).length, 3);
const grState = Core.createEmptyUserState();
Core.recordReview(grState, "gr_01", "good", t0);
const grProg = Core.computeGrammarProgress(DATA.grammar, grState, t0 + Core.DAY_MS + 1000);
assert.equal(grProg.learned, 1);
assert.equal(grProg.due, 1);
assert.equal(Core.buildGrammarQuiz(DATA.grammar, { dueOnly: true, count: 20 }, grState, t0 + Core.DAY_MS + 1000).length, 3);

console.log(`ALL v2.2 TESTS PASSED: 440 items, ${lessons.length} mini-lessons, 14 roleplays, 24 grammar rules (72 exercises), SRS & Security OK.`);
