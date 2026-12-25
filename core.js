/* Pure, zero-dependency core logic for Tiếng Anh Từ Số 0 (Browser + Node ESM/CJS). */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.EnglishCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DAY_MS = 86400000;
  const SRS_INTERVALS = [1, 3, 7, 14, 30];
  const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

  const CONTRACTIONS = {
    "im": ["i", "am"],
    "ive": ["i", "have"],
    "ill": ["i", "will"],
    "id": ["i", "would"],
    "youre": ["you", "are"],
    "youve": ["you", "have"],
    "youll": ["you", "will"],
    "youd": ["you", "would"],
    "hes": ["he", "is"],
    "shes": ["she", "is"],
    "its": ["it", "is"],
    "were": ["we", "are"],
    "weve": ["we", "have"],
    "well": ["we", "will"],
    "theyre": ["they", "are"],
    "theyve": ["they", "have"],
    "theyll": ["they", "will"],
    "thats": ["that", "is"],
    "theres": ["there", "is"],
    "heres": ["here", "is"],
    "whats": ["what", "is"],
    "wheres": ["where", "is"],
    "hows": ["how", "is"],
    "whos": ["who", "is"],
    "lets": ["let", "us"],
    "dont": ["do", "not"],
    "doesnt": ["does", "not"],
    "didnt": ["did", "not"],
    "cant": ["can", "not"],
    "cannot": ["can", "not"],
    "wont": ["will", "not"],
    "wouldnt": ["would", "not"],
    "couldnt": ["could", "not"],
    "shouldnt": ["should", "not"],
    "isnt": ["is", "not"],
    "arent": ["are", "not"],
    "wasnt": ["was", "not"],
    "werent": ["were", "not"],
    "havent": ["have", "not"],
    "hasnt": ["has", "not"],
    "hadnt": ["had", "not"],
    "gonna": ["going", "to"],
    "wanna": ["want", "to"],
    "gotta": ["got", "to"],
    "kinda": ["kind", "of"],
    "sorta": ["sort", "of"],
    "outta": ["out", "of"],
    "lotta": ["lot", "of"],
    "gimme": ["give", "me"],
    "lemme": ["let", "me"],
    "dunno": ["do", "not", "know"],
    "whatcha": ["what", "are", "you"],
    "didja": ["did", "you"],
    "couldja": ["could", "you"],
    "wouldja": ["would", "you"],
    "doncha": ["do", "not", "you"],
    "shoulda": ["should", "have"],
    "coulda": ["could", "have"],
    "whaddaya": ["what", "do", "you"],
    "yep": ["yes"],
    "yeah": ["yes"]
  };

  function stripDiacritics(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, (m) => (m === "đ" ? "d" : "D"))
      .toLowerCase();
  }

  function hasVietnameseText(text) {
    return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(
      String(text || "")
    );
  }

  function cleanEnglishForSpeech(enText, fallbackEx) {
    let raw = String(enText || "").trim();
    if (!raw) return String(fallbackEx || "").trim();

    if (raw.includes(":")) {
      const idx = raw.indexOf(":");
      const head = raw.slice(0, idx).trim();
      const tail = raw.slice(idx + 1).trim();
      if (hasVietnameseText(head) || /^(numbers|tens|days|telling time)/i.test(head)) {
        raw = tail || String(fallbackEx || "").trim();
      }
    }

    if (hasVietnameseText(raw)) {
      const cleanedParts = raw
        .split(/[→/|()]/)
        .map((s) => s.trim())
        .filter((s) => s && !hasVietnameseText(s) && /[a-zA-Z]/.test(s));
      if (cleanedParts.length > 0 && cleanedParts.join(" ").length >= 4) {
        raw = cleanedParts.join(", ");
      } else if (fallbackEx) {
        raw = String(fallbackEx).trim();
      }
    }

    raw = raw.replace(/^([A-Z])\s*[—–-]\s*/, "$1. ");
    raw = raw.replace(/\s*→\s*/g, ". ");
    raw = raw
      .replace(/\s+\/\s+/g, ", ")
      .replace(/\/[^\s/][^/]*\//g, " ")
      .replace(/\s*\/\s*/g, ", ")
      .replace(/\s*\.\.\.\s*/g, " ")
      .replace(/[↗↘①②③]/g, "")
      .replace(/\([^)]*\)/g, (m) => (hasVietnameseText(m) ? "" : m.slice(1, -1)))
      .replace(/\s+/g, " ")
      .trim();

    return raw || String(fallbackEx || "").trim();
  }

  function getSpeakPracticeTarget(item) {
    if (!item) return "";
    if (
      item.unit === "z0_phonics" ||
      item.stage === 1 ||
      item.unit === "s2_gram" ||
      hasVietnameseText(item.en) ||
      String(item.en).includes("→") ||
      String(item.en).includes("/") ||
      String(item.en).includes("...")
    ) {
      return cleanEnglishForSpeech(item.ex || item.en, item.ex);
    }
    return cleanEnglishForSpeech(item.en, item.ex);
  }

  function tokenizeEnglish(text) {
    const clean = String(text || "")
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/[^a-z0-9'\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return [];
    const out = [];
    for (const rawWord of clean.split(" ")) {
      const compact = rawWord.replace(/'/g, "");
      if (!compact) continue;
      if (CONTRACTIONS[compact]) {
        out.push(...CONTRACTIONS[compact]);
      } else {
        out.push(compact);
      }
    }
    return out;
  }

  function displayWords(text) {
    return String(text || "")
      .replace(/[↗↘①②③]/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function scoreSpokenText(expected, spoken) {
    const expDisplay = displayWords(expected);
    const spokenTokens = tokenizeEnglish(spoken);
    if (!expDisplay.length) {
      return { score: 0, matched: 0, total: 0, words: [] };
    }
    if (!spokenTokens.length) {
      return {
        score: 0,
        matched: 0,
        total: expDisplay.length,
        words: expDisplay.map((w) => ({ word: w, ok: false }))
      };
    }

    const bag = Object.create(null);
    for (const tok of spokenTokens) {
      bag[tok] = (bag[tok] || 0) + 1;
    }

    let matched = 0;
    const words = expDisplay.map((word) => {
      const toks = tokenizeEnglish(word);
      if (!toks.length) return { word, ok: true };
      const allPresent = toks.every((t) => (bag[t] || 0) > 0);
      if (allPresent) {
        for (const t of toks) bag[t] -= 1;
        matched += 1;
        return { word, ok: true };
      }
      return { word, ok: false };
    });

    const total = expDisplay.length;
    const score = Math.round((matched / total) * 100);
    return { score, matched, total, words };
  }

  // ==================== GUIDED MINI-LESSONS & SENTENCE PUZZLE ====================

  function buildMiniLessons(items, stages, chunkSize) {
    const size = Math.max(3, Number(chunkSize) || 5);
    const byUnit = Object.create(null);
    for (const it of items) {
      if (!byUnit[it.unit]) byUnit[it.unit] = [];
      byUnit[it.unit].push(it);
    }

    const lessons = [];
    let num = 1;
    for (const s of stages) {
      for (const u of s.units) {
        const uItems = byUnit[u.id] || [];
        if (!uItems.length) continue;

        const chunks = [];
        for (let i = 0; i < uItems.length; i += size) {
          chunks.push(uItems.slice(i, i + size));
        }
        // Avoid tiny trailing 1-2 item chunks by merging into previous chunk
        if (chunks.length > 1 && chunks[chunks.length - 1].length <= 2) {
          const tail = chunks.pop();
          chunks[chunks.length - 1] = chunks[chunks.length - 1].concat(tail);
        }

        chunks.forEach((chunk, idx) => {
          const partLabel = chunks.length > 1 ? ` (Phần ${idx + 1}/${chunks.length})` : "";
          lessons.push({
            id: `lesson_${u.id}_${idx + 1}`,
            num,
            stage: s.id,
            stageTitle: s.shortTitle,
            stageFullTitle: s.title,
            cefr: s.cefr,
            unitId: u.id,
            unitTitle: u.title,
            partIdx: idx + 1,
            partTotal: chunks.length,
            title: `Bài ${num} · ${u.title}${partLabel}`,
            shortName: `${u.title}${partLabel}`,
            items: chunk
          });
          num += 1;
        });
      }
    }
    return lessons;
  }

  function getNextRecommendedLesson(lessons, state) {
    if (!lessons || !lessons.length) return null;
    const completed = (state && state.completedLessons) || {};
    const learned = (state && state.learned) || {};
    for (const les of lessons) {
      if (completed[les.id]) continue;
      const allDone = les.items.every((it) => Boolean(learned[it.id]));
      if (!allDone) return les;
    }
    return lessons[0];
  }

  function cleanPuzzleSentence(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    // If multiple sentences separated by "/" or "—" or ".", pick first clear sentence (3..9 words)
    const parts = raw
      .split(/\s*\/\s*|\s*—\s*|(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s && !hasVietnameseText(s));
    const chosen = parts.find((p) => {
      const wc = displayWords(p).length;
      return wc >= 3 && wc <= 9;
    }) || parts[0] || raw;
    const words = displayWords(chosen);
    return words.length > 9 ? words.slice(0, 9).join(" ") : chosen;
  }

  function buildSentencePuzzle(item, rng) {
    const sentence = cleanPuzzleSentence(item.ex || item.en);
    const words = displayWords(sentence).map((w) => w.replace(/^[.,!?;:"]+|[.,!?;:"]+$/g, "")).filter(Boolean);
    if (words.length < 2) {
      return {
        itemId: item.id,
        expectedText: sentence,
        vi: item.exVi || item.vi,
        expectedWords: words,
        tiles: words.map((w, i) => ({ id: i, word: w }))
      };
    }

    let tiles = words.map((w, i) => ({ id: i, word: w }));
    let shuffled = shuffle(tiles, rng);
    // Ensure scrambled order differs from answer when > 2 unique words
    const uniqueCount = new Set(words.map((w) => w.toLowerCase())).size;
    if (uniqueCount > 1 && shuffled.every((t, i) => t.word === words[i])) {
      shuffled = shuffled.slice(1).concat(shuffled[0]);
    }

    return {
      itemId: item.id,
      expectedText: sentence,
      vi: item.exVi || item.vi,
      expectedWords: words,
      tiles: shuffled
    };
  }

  function checkSentencePuzzle(pickedWords, expectedWords) {
    if (!Array.isArray(pickedWords) || !Array.isArray(expectedWords)) return false;
    if (pickedWords.length !== expectedWords.length) return false;
    const norm = (w) => String(w || "").toLowerCase().replace(/[^a-z0-9']/g, "");
    return pickedWords.every((w, i) => norm(w) === norm(expectedWords[i]));
  }

  // ==================== BEGINNER 3-TAP SENTENCE BUILDER ====================

  const BUILDER_SUBJECTS = [
    { id: "i", en: "I", ph: "ai", vi: "Tôi", third: false, be: "am", bePh: "am" },
    { id: "you", en: "You", ph: "diu", vi: "Bạn", third: false, be: "are", bePh: "a-r" },
    { id: "he", en: "He", ph: "hi", vi: "Anh ấy", third: true, be: "is", bePh: "iz" },
    { id: "she", en: "She", ph: "shi", vi: "Cô ấy", third: true, be: "is", bePh: "iz" },
    { id: "we", en: "We", ph: "wi", vi: "Chúng tôi", third: false, be: "are", bePh: "a-r" }
  ];

  const BUILDER_VERBS = [
    { id: "want", vi: "muốn" },
    { id: "need", vi: "cần" },
    { id: "like", vi: "thích" },
    { id: "dont_want", vi: "không muốn" },
    { id: "dont_like", vi: "không thích" },
    { id: "looking_for", vi: "đang tìm" },
    { id: "ask_want", vi: "Hỏi: có muốn ... không?" },
    { id: "can_have", vi: "Xin lịch sự: cho ... xin ... nhé?" }
  ];

  const BUILDER_OBJECTS = [
    { id: "coffee", en: "some coffee", ph: "xăm co-phi", vi: "cà phê", nounOnly: true },
    { id: "water", en: "some water", ph: "xăm woa-đờ", vi: "nước uống", nounOnly: true },
    { id: "help", en: "some help", ph: "xăm heo-p", vi: "sự giúp đỡ", nounOnly: true },
    { id: "restroom", en: "the restroom", ph: "đờ rét-x-t-rum", vi: "nhà vệ sinh", nounOnly: true },
    { id: "check", en: "the check", ph: "đờ chéc", vi: "hóa đơn", nounOnly: true },
    { id: "menu", en: "the menu", ph: "đờ men-niu", vi: "thực đơn", nounOnly: true },
    { id: "english", en: "to learn English", ph: "tờ lớ-r-n inh-g-lịch", vi: "học tiếng Anh", nounFallbackEn: "an English class", nounFallbackPh: "ần inh-g-lịch k-lát-x", nounFallbackVi: "một lớp tiếng Anh" },
    { id: "rest", en: "some rest", ph: "xăm rét-x-t", vi: "nghỉ ngơi", nounOnly: true }
  ];

  function composeBeginnerSentence(subjId, verbId, objId) {
    const s = BUILDER_SUBJECTS.find((x) => x.id === subjId) || BUILDER_SUBJECTS[0];
    const v = BUILDER_VERBS.find((x) => x.id === verbId) || BUILDER_VERBS[0];
    const o = BUILDER_OBJECTS.find((x) => x.id === objId) || BUILDER_OBJECTS[0];

    const useNounObj = (v.id === "looking_for" || v.id === "can_have") && o.nounFallbackEn;
    const objEn = useNounObj ? o.nounFallbackEn : o.en;
    const objPh = useNounObj ? o.nounFallbackPh : o.ph;
    const objVi = useNounObj ? o.nounFallbackVi : o.vi;

    let en = "";
    let ph = "";
    let vi = "";
    let ruleVi = "";
    let parts = [];

    if (v.id === "want" || v.id === "need" || v.id === "like") {
      const baseMap = {
        want: { base: "want", basePh: "woan-t", sForm: "wants", sPh: "woan-t-x" },
        need: { base: "need", basePh: "ni-đ", sForm: "needs", sPh: "ni-đ-z" },
        like: { base: "like", basePh: "lai-k", sForm: "likes", sPh: "lai-k-x" }
      }[v.id];
      const vEn = s.third ? baseMap.sForm : baseMap.base;
      const vPh = s.third ? baseMap.sPh : baseMap.basePh;
      en = `${s.en} ${vEn} ${objEn}.`;
      ph = `${s.ph} ${vPh} ${objPh}.`;
      vi = `${s.vi} ${v.vi} ${objVi}.`;
      ruleVi = s.third
        ? `Mẹo siêu dễ: Với "${s.vi}" (${s.en}), động từ chỉ cần thêm chữ -s ở cuối → "${vEn}".`
        : `Mẹo siêu dễ: Với "${s.vi}" (${s.en}), giữ nguyên động từ "${vEn}" — ghép thẳng 3 mảnh là xong!`;
      parts = [
        { en: s.en, vi: s.vi, role: "subj" },
        { en: vEn, vi: v.vi, role: "verb" },
        { en: objEn, vi: objVi, role: "obj" }
      ];
    } else if (v.id === "dont_want" || v.id === "dont_like") {
      const auxEn = s.third ? "doesn't" : "don't";
      const auxPh = s.third ? "đă-dần-t" : "đôn";
      const mainEn = v.id === "dont_want" ? "want" : "like";
      const mainPh = v.id === "dont_want" ? "woan-t" : "lai-k";
      en = `${s.en} ${auxEn} ${mainEn} ${objEn}.`;
      ph = `${s.ph} ${auxPh} ${mainPh} ${objPh}.`;
      vi = `${s.vi} ${v.vi} ${objVi}.`;
      ruleVi = s.third
        ? `Muốn nói KHÔNG với "${s.vi}" (${s.en}): đặt "doesn't" trước động từ gốc "${mainEn}" (không thêm -s nữa!).`
        : `Muốn nói KHÔNG với "${s.vi}" (${s.en}): chỉ cần nhét "don't" ngay trước "${mainEn}"!`;
      parts = [
        { en: s.en, vi: s.vi, role: "subj" },
        { en: `${auxEn} ${mainEn}`, vi: v.vi, role: "verb" },
        { en: objEn, vi: objVi, role: "obj" }
      ];
    } else if (v.id === "looking_for") {
      en = `${s.en} ${s.be} looking for ${objEn}.`;
      ph = `${s.ph} ${s.bePh} lúc-kinh pho-r ${objPh}.`;
      vi = `${s.vi} đang tìm ${objVi}.`;
      ruleVi = `Nói đang làm gì: ghép ${s.en} + ${s.be} + động từ đuôi -ing ("looking for" = đang tìm kiếm).`;
      parts = [
        { en: s.en, vi: s.vi, role: "subj" },
        { en: `${s.be} looking for`, vi: "đang tìm", role: "verb" },
        { en: objEn, vi: objVi, role: "obj" }
      ];
    } else if (v.id === "ask_want") {
      const auxEn = s.third ? "Does" : "Do";
      const auxPh = s.third ? "đăz" : "đu";
      const subLower = s.id === "i" ? "I" : s.en.toLowerCase();
      en = `${auxEn} ${subLower} want ${objEn}?`;
      ph = `${auxPh} ${s.ph} woan-t ${objPh}?`;
      vi = `${s.vi} có muốn ${objVi} không?`;
      ruleVi = s.third
        ? `Muốn hỏi với "${s.vi}": đặt "Does" lên đầu câu, lên giọng nhẹ ở cuối câu hỏi!`
        : `Muốn hỏi với "${s.vi}": chỉ cần đặt "Do" lên đầu câu, lên giọng nhẹ ở cuối câu hỏi!`;
      parts = [
        { en: auxEn, vi: "Có ... không?", role: "verb" },
        { en: subLower, vi: s.vi, role: "subj" },
        { en: `want ${objEn}?`, vi: `muốn ${objVi}?`, role: "obj" }
      ];
    } else {
      const subLower = s.id === "i" ? "I" : s.en.toLowerCase();
      en = `Can ${subLower} have ${objEn}, please?`;
      ph = `ken ${s.ph} hev ${objPh}, p-li-z?`;
      vi = `Cho ${s.vi.toLowerCase()} xin ${objVi} được không ạ?`;
      ruleVi = `Câu xin đồ cực lịch sự: "Can + người + have + thứ cần, please?" — dùng được ở mọi quán ăn & cửa hàng!`;
      parts = [
        { en: `Can ${subLower} have`, vi: `Cho ${s.vi.toLowerCase()} xin`, role: "verb" },
        { en: objEn, vi: objVi, role: "obj" },
        { en: "please?", vi: "nhé / làm ơn?", role: "subj" }
      ];
    }

    return { en, ph, vi, ruleVi, parts };
  }

  // ==================== SRS (1 -> 3 -> 7 -> 14 -> 30 days) ====================

  function createEmptyUserState() {
    return {
      version: 2,
      theme: "dark",
      beginnerMode: true,
      showPh: true,
      showIpa: false,
      hideVi: false,
      speechRate: 0.85,
      learned: {},
      starred: {},
      notes: {},
      edits: {},
      custom: [],
      srs: {},
      completedLessons: {},
      bestMatch: {},
      streak: { count: 0, lastDay: "" }
    };
  }

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function safeBoolMap(obj) {
    const out = {};
    if (!isPlainObject(obj)) return out;
    for (const [k, v] of Object.entries(obj)) {
      if (FORBIDDEN_KEYS.has(k) || !v) continue;
      out[String(k)] = true;
    }
    return out;
  }

  function safeStringMap(obj) {
    const out = {};
    if (!isPlainObject(obj)) return out;
    for (const [k, v] of Object.entries(obj)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const str = String(v || "").trim();
      if (str) out[String(k)] = str.slice(0, 1000);
    }
    return out;
  }

  function sanitizeUserState(raw) {
    const base = createEmptyUserState();
    if (!isPlainObject(raw)) return base;

    base.theme = raw.theme === "light" ? "light" : "dark";
    base.beginnerMode = raw.beginnerMode === false ? false : true;
    base.showPh = raw.showPh === false ? false : true;
    base.showIpa = raw.showIpa === true ? true : !base.beginnerMode;
    base.hideVi = Boolean(raw.hideVi);
    if (raw.speechRate === 0.72 || raw.speechRate === 0.85 || raw.speechRate === 1.0) {
      base.speechRate = raw.speechRate;
    }
    base.learned = safeBoolMap(raw.learned);
    base.starred = safeBoolMap(raw.starred);
    base.completedLessons = safeBoolMap(raw.completedLessons);
    base.notes = safeStringMap(raw.notes);

    if (isPlainObject(raw.edits)) {
      for (const [id, patch] of Object.entries(raw.edits)) {
        if (FORBIDDEN_KEYS.has(id) || !isPlainObject(patch)) continue;
        const cleanPatch = {};
        for (const field of ["en", "ipa", "ph", "vi", "ex", "exVi", "tip"]) {
          if (typeof patch[field] === "string" && patch[field].trim()) {
            cleanPatch[field] = patch[field].trim().slice(0, 600);
          }
        }
        if (Object.keys(cleanPatch).length) base.edits[String(id)] = cleanPatch;
      }
    }

    if (Array.isArray(raw.custom)) {
      const seen = new Set();
      for (const item of raw.custom) {
        if (!isPlainObject(item)) continue;
        const id = String(item.id || "").trim();
        const en = String(item.en || "").trim();
        const vi = String(item.vi || "").trim();
        if (!id || FORBIDDEN_KEYS.has(id) || seen.has(id) || !en || !vi) continue;
        seen.add(id);
        const stage = Number.isInteger(item.stage) && item.stage >= 0 && item.stage <= 6 ? item.stage : 0;
        base.custom.push({
          id: id.slice(0, 64),
          stage,
          unit: String(item.unit || "z0_familiar").slice(0, 40),
          en: en.slice(0, 300),
          ipa: String(item.ipa || "").trim().slice(0, 200),
          ph: String(item.ph || "").trim().slice(0, 200),
          vi: vi.slice(0, 400),
          ex: String(item.ex || "").trim().slice(0, 400),
          exVi: String(item.exVi || "").trim().slice(0, 400),
          tip: String(item.tip || "").trim().slice(0, 500),
          isCustom: true
        });
      }
    }

    if (isPlainObject(raw.srs)) {
      for (const [id, rec] of Object.entries(raw.srs)) {
        if (FORBIDDEN_KEYS.has(id) || !isPlainObject(rec)) continue;
        const level = Number.isFinite(rec.level) ? Math.max(0, Math.min(SRS_INTERVALS.length, Math.floor(rec.level))) : 0;
        const dueAt = Number.isFinite(rec.dueAt) ? Math.floor(rec.dueAt) : 0;
        const lastAt = Number.isFinite(rec.lastAt) ? Math.floor(rec.lastAt) : 0;
        const reps = Number.isFinite(rec.reps) ? Math.max(0, Math.floor(rec.reps)) : 0;
        const lapses = Number.isFinite(rec.lapses) ? Math.max(0, Math.floor(rec.lapses)) : 0;
        base.srs[String(id)] = { level, dueAt, lastAt, reps, lapses };
      }
    }

    if (isPlainObject(raw.bestMatch)) {
      for (const [k, v] of Object.entries(raw.bestMatch)) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        if (Number.isFinite(v) && v > 0 && v < 3600000) {
          base.bestMatch[String(k)] = Math.round(v);
        }
      }
    }

    if (isPlainObject(raw.streak)) {
      base.streak = {
        count: Number.isFinite(raw.streak.count) ? Math.max(0, Math.floor(raw.streak.count)) : 0,
        lastDay: typeof raw.streak.lastDay === "string" ? raw.streak.lastDay.slice(0, 16) : ""
      };
    }

    return base;
  }

  function previewNextDays(srsRec, quality) {
    const curLevel = srsRec && Number.isFinite(srsRec.level) ? srsRec.level : 0;
    if (quality === "again") return 0;
    if (quality === "hard") return SRS_INTERVALS[0];
    const nextLevel = Math.min(SRS_INTERVALS.length, Math.max(1, curLevel + 1));
    return SRS_INTERVALS[nextLevel - 1];
  }

  function recordReview(state, itemId, quality, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const prev = state.srs[itemId] || { level: 0, dueAt: 0, lastAt: 0, reps: 0, lapses: 0 };
    let level = prev.level;
    let lapses = prev.lapses;
    let days = 0;

    if (quality === "again") {
      level = 0;
      lapses += 1;
      days = 0;
      delete state.learned[itemId];
    } else if (quality === "hard") {
      level = 1;
      days = SRS_INTERVALS[0];
      state.learned[itemId] = true;
    } else {
      level = Math.min(SRS_INTERVALS.length, Math.max(1, prev.level + 1));
      days = SRS_INTERVALS[level - 1];
      state.learned[itemId] = true;
    }

    const rec = {
      level,
      dueAt: days > 0 ? now + days * DAY_MS : now,
      lastAt: now,
      reps: prev.reps + 1,
      lapses
    };
    state.srs[itemId] = rec;

    const today = new Date(now).toISOString().slice(0, 10);
    if (state.streak.lastDay !== today) {
      const yesterday = new Date(now - DAY_MS).toISOString().slice(0, 10);
      state.streak.count = state.streak.lastDay === yesterday ? state.streak.count + 1 : 1;
      state.streak.lastDay = today;
    }

    return rec;
  }

  function getSrsInfo(state, itemId, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const rec = state.srs[itemId];
    const isLearned = Boolean(state.learned[itemId]);

    if (!rec) {
      if (isLearned) {
        return { status: "due", level: 1, daysLeft: 0, label: "Cần ôn lại", isDue: true };
      }
      return { status: "new", level: 0, daysLeft: null, label: "Chưa học", isDue: false };
    }

    if (rec.level === 0 || rec.dueAt <= now) {
      const overdueDays = rec.dueAt > 0 ? Math.max(0, Math.floor((now - rec.dueAt) / DAY_MS)) : 0;
      return {
        status: "due",
        level: rec.level,
        daysLeft: -overdueDays,
        label: overdueDays > 0 ? `Quá hạn ${overdueDays} ngày` : "Cần ôn hôm nay",
        isDue: true
      };
    }

    const daysLeft = Math.max(1, Math.ceil((rec.dueAt - now) / DAY_MS));
    if (rec.level >= 4) {
      return { status: "mastered", level: rec.level, daysLeft, label: `Thuộc sâu · ôn sau ${daysLeft} ngày`, isDue: false };
    }
    return { status: "learning", level: rec.level, daysLeft, label: `Đang nhớ · ôn sau ${daysLeft} ngày`, isDue: false };
  }

  function mergeItems(baseItems, state) {
    const edits = (state && state.edits) || {};
    const custom = (state && state.custom) || [];
    const merged = baseItems.map((it) => {
      const patch = edits[it.id];
      return patch ? { ...it, ...patch } : it;
    });
    return merged.concat(custom);
  }

  function filterItems(items, opts, state, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const stageFilter = opts.stage === "all" || opts.stage === undefined || opts.stage === null ? "all" : Number(opts.stage);
    const unitFilter = opts.unit && opts.unit !== "all" ? String(opts.unit) : "all";
    const statusFilter = opts.status || "all";
    const q = stripDiacritics(opts.query || "").trim();

    return items.filter((it) => {
      if (stageFilter !== "all" && it.stage !== stageFilter) return false;
      if (unitFilter !== "all" && it.unit !== unitFilter) return false;

      if (statusFilter !== "all") {
        const info = getSrsInfo(state, it.id, now);
        if (statusFilter === "due" && !info.isDue) return false;
        if (statusFilter === "new" && info.status !== "new") return false;
        if (statusFilter === "learning" && info.status !== "learning") return false;
        if (statusFilter === "mastered" && info.status !== "mastered") return false;
        if (statusFilter === "starred" && !state.starred[it.id]) return false;
        if (statusFilter === "notes" && !state.notes[it.id]) return false;
      }

      if (q) {
        const hay = stripDiacritics(
          [it.en, it.ipa, it.ph, it.vi, it.ex, it.exVi, it.tip, state.notes[it.id] || ""].join(" ")
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function pickDailyDeck(items, state, limit, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const due = [];
    const fresh = [];
    const later = [];

    for (const it of items) {
      const info = getSrsInfo(state, it.id, now);
      if (info.isDue) {
        due.push({ item: it, dueAt: (state.srs[it.id] && state.srs[it.id].dueAt) || 0 });
      } else if (info.status === "new") {
        fresh.push(it);
      } else {
        later.push(it);
      }
    }

    due.sort((a, b) => a.dueAt - b.dueAt);
    const combined = due.map((d) => d.item).concat(fresh, later);
    return Number.isFinite(limit) && limit > 0 ? combined.slice(0, limit) : combined;
  }

  function shuffle(arr, rng) {
    const rand = typeof rng === "function" ? rng : Math.random;
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildQuizQuestions(pool, allItems, opts, rng) {
    const count = Math.min(pool.length, Math.max(1, Number(opts.count) || 10));
    const dir = opts.direction || "listen2vi";
    const choiceCount = Math.min(4, Math.max(2, Number(opts.choiceCount) || 4));
    const chosen = shuffle(pool, rng).slice(0, count);
    const fallbackPool = allItems && allItems.length >= choiceCount ? allItems : pool;

    return chosen.map((target) => {
      const sameStage = fallbackPool.filter((x) => x.id !== target.id && x.stage === target.stage);
      const others = fallbackPool.filter((x) => x.id !== target.id && x.stage !== target.stage);
      const distractors = [];
      const seenLabels = new Set([dir === "vi2en" ? target.en : target.vi]);

      for (const cand of shuffle(sameStage, rng).concat(shuffle(others, rng))) {
        const label = dir === "vi2en" ? cand.en : cand.vi;
        if (seenLabels.has(label)) continue;
        seenLabels.add(label);
        distractors.push(cand);
        if (distractors.length === choiceCount - 1) break;
      }

      const choices = shuffle([target, ...distractors], rng).map((c) => ({
        id: c.id,
        label: dir === "vi2en" ? c.en : c.vi,
        sub: dir === "vi2en" ? c.ph : "",
        isCorrect: c.id === target.id
      }));

      return {
        item: target,
        direction: dir,
        speakText: cleanEnglishForSpeech(target.en, target.ex),
        prompt: dir === "vi2en" ? target.vi : target.en,
        choices
      };
    });
  }

  function buildMatchTiles(pool, pairCount, rng) {
    const n = Math.min(pool.length, Math.max(2, Number(pairCount) || 6));
    const chosen = shuffle(pool, rng).slice(0, n);
    const tiles = [];
    for (const it of chosen) {
      tiles.push({ key: `${it.id}:en`, pairId: it.id, side: "en", text: it.en, sub: it.ph });
      tiles.push({ key: `${it.id}:vi`, pairId: it.id, side: "vi", text: it.vi, sub: "" });
    }
    return shuffle(tiles, rng);
  }

  function computeProgress(items, stages, state, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    let learned = 0;
    let due = 0;
    let mastered = 0;
    let starred = 0;

    const byStage = {};
    const byUnit = {};
    for (const s of stages) {
      byStage[s.id] = { total: 0, learned: 0, due: 0, mastered: 0 };
      for (const u of s.units) {
        byUnit[u.id] = { total: 0, learned: 0, due: 0, mastered: 0 };
      }
    }

    for (const it of items) {
      const info = getSrsInfo(state, it.id, now);
      const isL = info.status === "learning" || info.status === "mastered" || Boolean(state.learned[it.id]);
      if (isL) learned += 1;
      if (info.isDue) due += 1;
      if (info.status === "mastered") mastered += 1;
      if (state.starred[it.id]) starred += 1;

      if (byStage[it.stage]) {
        byStage[it.stage].total += 1;
        if (isL) byStage[it.stage].learned += 1;
        if (info.isDue) byStage[it.stage].due += 1;
        if (info.status === "mastered") byStage[it.stage].mastered += 1;
      }
      if (byUnit[it.unit]) {
        byUnit[it.unit].total += 1;
        if (isL) byUnit[it.unit].learned += 1;
        if (info.isDue) byUnit[it.unit].due += 1;
        if (info.status === "mastered") byUnit[it.unit].mastered += 1;
      }
    }

    const total = items.length;
    const pct = total ? Math.round((learned / total) * 100) : 0;
    return { total, learned, due, mastered, starred, pct, byStage, byUnit };
  }

  function exportToMarkdown(items, stages, state, nowMs) {
    const prog = computeProgress(items, stages, state, nowMs);
    const lines = [
      "# Sổ Tay Tiếng Anh Từ Số 0",
      "",
      `- **Tổng số mục:** ${prog.total} | **Đã học:** ${prog.learned} (${prog.pct}%) | **Thuộc sâu:** ${prog.mastered} | **Đến hạn ôn:** ${prog.due} | **Đánh dấu ★:** ${prog.starred}`,
      ""
    ];
    for (const s of stages) {
      const stItems = items.filter((x) => x.stage === s.id);
      if (!stItems.length) continue;
      lines.push(`## ${s.title} (${s.cefr} · ${stItems.length} mục)`);
      lines.push("");
      lines.push("| Trạng thái | Tiếng Anh | Mẹo đọc Việt | IPA | Nghĩa tiếng Việt | Ghi chú |");
      lines.push("|---|---|---|---|---|---|");
      for (const it of stItems) {
        const info = getSrsInfo(state, it.id, nowMs);
        const star = state.starred[it.id] ? "★ " : "";
        const esc = (v) => String(v || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
        lines.push(
          `| ${star}${esc(info.label)} | **${esc(it.en)}** | ${esc(it.ph)} | \`${esc(it.ipa)}\` | ${esc(it.vi)} | ${esc(state.notes[it.id] || "")} |`
        );
      }
      lines.push("");
    }
    return lines.join("\n");
  }

  function buildGrammarQuiz(rules, opts, state, nowMs, rng) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const level = (opts && opts.level) || "all";
    const ruleId = (opts && opts.ruleId) || "";
    const dueOnly = Boolean(opts && opts.dueOnly);
    const count = Math.max(1, Number(opts && opts.count) || 10);

    let pool = (rules || []).filter((gr) => {
      if (ruleId) return gr.id === ruleId;
      if (level !== "all" && gr.level !== level) return false;
      if (dueOnly && state) {
        return getSrsInfo(state, gr.id, now).isDue;
      }
      return true;
    });

    const flat = [];
    for (const gr of pool) {
      for (const ex of gr.exercises || []) {
        const indexed = ex.choices.map((label, idx) => ({ label, isCorrect: idx === ex.ans }));
        const mixed = shuffle(indexed, rng);
        flat.push({
          ruleId: gr.id,
          ruleTitle: gr.title,
          levelLabel: gr.levelLabel,
          q: ex.q,
          vi: ex.vi,
          choices: mixed,
          full: ex.full,
          exp: ex.exp
        });
      }
    }

    const ordered = ruleId ? flat : shuffle(flat, rng);
    return ordered.slice(0, Math.min(ordered.length, count));
  }

  function computeGrammarProgress(rules, state, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const list = rules || [];
    let learned = 0;
    let due = 0;
    let mastered = 0;
    for (const gr of list) {
      const info = getSrsInfo(state, gr.id, now);
      if (info.status === "learning" || info.status === "mastered" || Boolean(state.learned[gr.id])) learned += 1;
      if (info.isDue) due += 1;
      if (info.status === "mastered") mastered += 1;
    }
    const total = list.length;
    return { total, learned, due, mastered, pct: total ? Math.round((learned / total) * 100) : 0 };
  }

  return {
    DAY_MS,
    SRS_INTERVALS,
    BUILDER_SUBJECTS,
    BUILDER_VERBS,
    BUILDER_OBJECTS,
    stripDiacritics,
    hasVietnameseText,
    cleanEnglishForSpeech,
    getSpeakPracticeTarget,
    tokenizeEnglish,
    displayWords,
    scoreSpokenText,
    buildMiniLessons,
    getNextRecommendedLesson,
    buildSentencePuzzle,
    checkSentencePuzzle,
    composeBeginnerSentence,
    createEmptyUserState,
    sanitizeUserState,
    previewNextDays,
    recordReview,
    getSrsInfo,
    mergeItems,
    filterItems,
    pickDailyDeck,
    shuffle,
    buildQuizQuestions,
    buildMatchTiles,
    computeProgress,
    exportToMarkdown,
    buildGrammarQuiz,
    computeGrammarProgress
  };
});
