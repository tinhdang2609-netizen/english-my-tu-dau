/* Tiếng Anh Từ Số 0 v2.1 — Beginner-First Guided Learning & Zero-XSS App Controller */
(function () {
  "use strict";

  const Core = window.EnglishCore;
  const DATA = window.EN_DATA;
  if (!Core || !DATA) return;

  const STORAGE_KEY = "english_my_tu_dau_state_v1";
  const PAGE_SIZE = 30;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };

  // ==================== STATE ====================
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? Core.sanitizeUserState(JSON.parse(raw)) : Core.createEmptyUserState();
    } catch {
      return Core.createEmptyUserState();
    }
  }

  let userState = loadState();
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      /* ignore quota/private-mode errors */
    }
  }

  let currentView = "learn";
  let learnStageTab = 0; // stage shown in mini-lesson ladder
  let builderOpen = true;
  let builderSubj = "i";
  let builderVerb = "want";
  let builderObj = "water";

  // Active 4-step Guided Lesson state
  let activeLesson = null;
  let lpStep = 1; // 1=learn, 2=listen, 3=puzzle, 4=speak, 5=done
  let lp1Idx = 0;
  let lp2Questions = [];
  let lp2Idx = 0;
  let lp2Solved = false;
  let lp3Puzzles = [];
  let lp3Idx = 0;
  let lp3Picked = []; // array of tile objects
  let lp3Solved = false;
  let lp4Items = [];
  let lp4Idx = 0;

  // Library state
  let libStage = 0;
  let libUnit = "all";
  let libStatus = "all";
  let searchQuery = "";
  let visibleLimit = PAGE_SIZE;

  // Roleplay state
  let rpStageFilter = "all";
  let activeRpId = DATA.roleplays[0] ? DATA.roleplays[0].id : "";
  let rpPracticeMode = false;
  let rpPlaying = false;
  let audioToken = 0;

  // Grammar & Rules state
  let grammarSubtab = "rules"; // rules | drill
  let grLevelFilter = "all"; // all | zero | a1a2 | b1 | b2c1 | due
  let grqQuestions = [];
  let grqIndex = 0;
  let grqScore = 0;
  let grqAnswered = false;
  let grqWrong = [];
  let grqRuleId = "";

  // Practice subtab state (fc | quiz | match | lib)
  let practiceSubtab = "fc";
  let fcDeck = [];
  let fcIndex = 0;

  // Quiz state
  let qzQuestions = [];
  let qzIndex = 0;
  let qzScore = 0;
  let qzAnswered = false;
  let qzWrongItems = [];

  // Match game state
  let mtTiles = [];
  let mtSelected = null;
  let mtMatched = 0;
  let mtPenalties = 0;
  let mtStartMs = 0;
  let mtTimerId = null;
  let mtLock = false;

  // Speech & Mic state
  let cachedUsVoice = null;
  let recognition = null;
  let isListening = false;
  let speakTarget = { text: "", ipa: "", ph: "", vi: "", fromLessonStep4: false };

  let toastTimer = null;
  function showToast(msg) {
    const box = $("toast");
    box.textContent = msg;
    box.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add("hidden"), 2600);
  }

  function getAllItems() {
    return Core.mergeItems(DATA.items, userState);
  }

  function getMiniLessons() {
    return Core.buildMiniLessons(DATA.items, DATA.stages, 5);
  }

  function getStageMeta(stageId) {
    return DATA.stages.find((s) => s.id === stageId) || null;
  }

  function getUnitMeta(unitId) {
    for (const s of DATA.stages) {
      for (const u of s.units) {
        if (u.id === unitId) return { ...u, stage: s.id, stageTitle: s.shortTitle };
      }
    }
    return { id: unitId, title: unitId, stage: 0, stageTitle: "0 · Khởi động" };
  }

  // ==================== ENGLISH TTS (ANY CLEAR ENGLISH VOICE) ====================
  function pickUsVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const enVoices = voices.filter((v) => /^en\b/i.test(v.lang));
    const preferredNames = /google.*english|samantha|daniel|ava|aria|jenny|guy|alex|natural|enhanced/i;
    return (
      enVoices.find((v) => preferredNames.test(v.name)) ||
      enVoices[0] ||
      null
    );
  }

  if ("speechSynthesis" in window) {
    cachedUsVoice = pickUsVoice();
    window.speechSynthesis.onvoiceschanged = () => {
      cachedUsVoice = pickUsVoice();
    };
  }

  function stopAllAudio() {
    rpPlaying = false;
    audioToken += 1;
    updateRpPlayBtn();
    document.querySelectorAll(".rp-bubble.is-speaking").forEach((n) => n.classList.remove("is-speaking"));
    document.querySelectorAll(".wt-word.is-lit").forEach((n) => n.classList.remove("is-lit"));
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }

  function speakUS(text, rateOverride, onEnd) {
    const clean = String(text || "").trim();
    if (!clean) {
      if (onEnd) onEnd();
      return;
    }
    if (!("speechSynthesis" in window)) {
      showToast("Trình duyệt này chưa hỗ trợ đọc giọng nói (TTS).");
      if (onEnd) onEnd();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      const voice = cachedUsVoice || pickUsVoice();
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || "en";
      } else {
        utter.lang = "en";
      }
      utter.rate = rateOverride || userState.speechRate || 0.85;
      utter.pitch = 1.0;
      if (onEnd) {
        utter.onend = onEnd;
        utter.onerror = onEnd;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      if (onEnd) onEnd();
    }
  }

  function renderWordTrack(container, text) {
    container.textContent = "";
    const words = Core.displayWords(text);
    words.forEach((w, idx) => {
      const sp = el("span", "wt-word", w);
      sp.dataset.widx = String(idx);
      sp.addEventListener("click", () => {
        stopAllAudio();
        sp.classList.add("is-lit");
        speakUS(Core.cleanEnglishForSpeech(w), 0.78, () => sp.classList.remove("is-lit"));
      });
      container.append(sp);
    });
  }

  function speakWordByWord(sentence, container) {
    stopAllAudio();
    const words = Core.displayWords(sentence);
    if (!words.length) return;
    if (container && !container.querySelector(".wt-word")) {
      renderWordTrack(container, sentence);
    }
    const token = ++audioToken;
    const spans = container ? Array.from(container.querySelectorAll(".wt-word")) : [];

    const step = (idx) => {
      if (token !== audioToken) return;
      spans.forEach((s) => s.classList.remove("is-lit"));
      if (idx >= words.length) return;
      if (spans[idx]) spans[idx].classList.add("is-lit");
      speakUS(Core.cleanEnglishForSpeech(words[idx]), 0.78, () => {
        if (token !== audioToken) return;
        setTimeout(() => step(idx + 1), 170);
      });
    };
    step(0);
  }

  // ==================== THEME, MODE & TOGGLES ====================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", userState.theme);
    $("btn-theme").textContent = userState.theme === "dark" ? "☀" : "🌙";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", userState.theme === "dark" ? "#020617" : "#f8fafc");
  }

  function applyModeUI() {
    const btn = $("btn-mode");
    btn.textContent = userState.beginnerMode ? "🌱 Số 0" : "🚀 Nâng cao";
    btn.classList.toggle("is-beginner", userState.beginnerMode);

    $("btn-rp-speed").textContent =
      userState.speechRate === 0.72 ? "🐢 0.72×" : userState.speechRate === 0.85 ? "🔊 0.85×" : "🔊 1.0×";

    $("btn-toggle-ph").textContent = userState.showPh ? "🇻🇳 Mẹo đọc: Bật" : "🇻🇳 Mẹo đọc: Tắt";
    $("btn-toggle-ph").classList.toggle("is-on", userState.showPh);
    $("btn-rp-ph").classList.toggle("is-on", userState.showPh);

    $("btn-toggle-ipa").textContent = userState.showIpa ? "IPA: Hiện" : "IPA: Ẩn";
    $("btn-toggle-ipa").classList.toggle("is-on", userState.showIpa);

    $("btn-toggle-hide-vi").textContent = userState.hideVi ? "👁 Ẩn nghĩa: Bật" : "👁 Ẩn nghĩa: Tắt";
    $("btn-toggle-hide-vi").classList.toggle("is-on", userState.hideVi);
  }

  function updateDueBanner() {
    const items = getAllItems();
    const prog = Core.computeProgress(items, DATA.stages, userState);
    const grProg = Core.computeGrammarProgress(DATA.grammar || [], userState);
    const totalDue = prog.due + grProg.due;
    const banner = $("due-banner");
    if (totalDue > 0 && !activeLesson) {
      const parts = [];
      if (prog.due > 0) parts.push(`${prog.due} từ/câu`);
      if (grProg.due > 0) parts.push(`${grProg.due} quy tắc ngữ pháp`);
      $("due-banner-title").textContent = `⏰ Có ${parts.join(" & ")} đến hạn ôn lại hôm nay!`;
      $("btn-review-due-fc").classList.toggle("hidden", prog.due === 0);
      $("btn-review-due-qz").classList.toggle("hidden", prog.due === 0);
      $("btn-review-due-gr").classList.toggle("hidden", grProg.due === 0);
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
    return prog;
  }

  // ==================== VIEW SWITCHING ====================
  function switchView(viewName) {
    stopAllAudio();
    stopMic();
    if (viewName === "library") {
      viewName = "practice";
      practiceSubtab = "lib";
    }
    currentView = viewName;

    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${viewName}`));
    document.querySelectorAll(".nav-tab, .bnav-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.view === viewName);
    });

    if (viewName === "learn") renderLearnView();
    if (viewName === "grammar") showGrammarSubtab(grammarSubtab);
    if (viewName === "roleplay") renderRoleplayView();
    if (viewName === "practice") showPracticeSubtab(practiceSubtab);
    if (viewName === "progress") renderProgressView();
    updateDueBanner();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== VIEW 1: HỌC NGAY (GUIDED HOME + BUILDER + LADDER) ====================
  function renderLearnView() {
    const prog = updateDueBanner();
    if (activeLesson) {
      $("learn-home").classList.add("hidden");
      $("lesson-player").classList.remove("hidden");
      return;
    }

    $("lesson-player").classList.add("hidden");
    $("learn-home").classList.remove("hidden");

    const lessons = getMiniLessons();
    const doneCount = lessons.filter((l) => userState.completedLessons[l.id]).length;
    const grProg = Core.computeGrammarProgress(DATA.grammar || [], userState);
    const nextLes = Core.getNextRecommendedLesson(lessons, userState) || lessons[0];

    $("hero-streak").textContent = `${userState.streak.count} ngày 🔥`;
    $("hero-lessons-done").textContent = `Đã xong ${doneCount}/${lessons.length} bài ngắn`;
    $("hero-grammar-done").textContent = `Ngữ pháp ${grProg.learned}/${grProg.total}`;
    $("hero-words-done").textContent = `Đã học ${prog.learned}/${prog.total} mục`;

    const cta = $("btn-start-next-lesson");
    if (doneCount === 0) {
      $("hero-title").textContent = "Chưa biết 1 chữ nào cũng bắt đầu được ngay!";
      cta.textContent = `▶ Bắt đầu ${nextLes.title} (5 phút)`;
    } else {
      $("hero-title").textContent = `Chào mừng trở lại! Tiếp tục hành trình nhé`;
      cta.textContent = `▶ Học tiếp: ${nextLes.title}`;
    }
    cta.onclick = () => openLesson(nextLes);

    renderSentenceBuilder();
    renderLessonLadder(lessons, nextLes);
  }

  function renderSentenceBuilder() {
    $("builder-body").classList.toggle("hidden", !builderOpen);
    $("btn-toggle-builder").textContent = builderOpen ? "Thu gọn" : "Mở ra";

    const sRow = $("b-subj-row");
    sRow.textContent = "";
    Core.BUILDER_SUBJECTS.forEach((s) => {
      const c = el("button", `chip${builderSubj === s.id ? " is-active" : ""}`, `${s.vi} (${s.en})`);
      c.type = "button";
      c.addEventListener("click", () => {
        builderSubj = s.id;
        renderSentenceBuilder();
        speakUS(Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj).en, userState.speechRate);
      });
      sRow.append(c);
    });

    const vRow = $("b-verb-row");
    vRow.textContent = "";
    Core.BUILDER_VERBS.forEach((v) => {
      const c = el("button", `chip${builderVerb === v.id ? " is-active" : ""}`, v.vi);
      c.type = "button";
      c.addEventListener("click", () => {
        builderVerb = v.id;
        renderSentenceBuilder();
        speakUS(Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj).en, userState.speechRate);
      });
      vRow.append(c);
    });

    const oRow = $("b-obj-row");
    oRow.textContent = "";
    Core.BUILDER_OBJECTS.forEach((o) => {
      const c = el("button", `chip${builderObj === o.id ? " is-active" : ""}`, o.vi);
      c.type = "button";
      c.addEventListener("click", () => {
        builderObj = o.id;
        renderSentenceBuilder();
        speakUS(Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj).en, userState.speechRate);
      });
      oRow.append(c);
    });

    const built = Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj);
    const partsBox = $("b-parts");
    partsBox.textContent = "";
    built.parts.forEach((p) => {
      const span = el("span", `b-part role-${p.role}`);
      span.append(el("span", "", p.en), el("small", "", p.vi));
      partsBox.append(span);
    });

    renderWordTrack($("b-out-en"), built.en);
    $("b-out-ph").textContent = `Đọc: ${built.ph}`;
    $("b-out-vi").textContent = `Nghĩa: ${built.vi}`;
    $("b-out-rule").textContent = `💡 ${built.ruleVi}`;
  }

  function renderLessonLadder(lessons, nextLes) {
    const stepper = $("learn-stage-pills");
    stepper.textContent = "";

    for (const s of DATA.stages) {
      const stLessons = lessons.filter((l) => l.stage === s.id);
      const stDone = stLessons.filter((l) => userState.completedLessons[l.id]).length;
      const btn = el("button", `stage-pill${learnStageTab === s.id ? " is-active" : ""}`);
      btn.type = "button";
      btn.append(el("strong", "", s.shortTitle), el("small", "", `${stDone}/${stLessons.length} bài`));
      btn.addEventListener("click", () => {
        learnStageTab = s.id;
        renderLessonLadder(lessons, nextLes);
      });
      stepper.append(btn);
    }

    const stMeta = getStageMeta(learnStageTab) || DATA.stages[0];
    $("learn-stage-banner").textContent = `🎯 ${stMeta.title}: ${stMeta.goal}`;

    const grid = $("lessons-grid");
    grid.textContent = "";
    const list = lessons.filter((l) => l.stage === learnStageTab);

    for (const les of list) {
      const isDone = Boolean(userState.completedLessons[les.id]);
      const isNext = nextLes && nextLes.id === les.id;
      const tile = el("button", `lesson-tile${isDone ? " is-done" : ""}${isNext ? " is-next" : ""}`);
      tile.type = "button";

      const numBox = el("div", "lesson-num", isDone ? "✓" : String(les.num));
      const info = el("div", "lesson-info");
      info.append(
        el("strong", "", `Bài ${les.num}: ${les.shortName}`),
        el("small", "", `${les.items.length} mục · ${les.items.slice(0, 3).map((x) => x.en.split("—")[0].split(":")[0].trim()).join(", ")}...`)
      );
      const badge = el(
        "span",
        `pill ${isDone ? "pill-green" : isNext ? "pill-amber" : "pill-slate"}`,
        isDone ? "Ôn lại" : isNext ? "Học ngay" : "Mở"
      );

      tile.append(numBox, info, badge);
      tile.addEventListener("click", () => openLesson(les));
      grid.append(tile);
    }
  }

  // ==================== 4-STEP GUIDED MINI-LESSON PLAYER ====================
  function openLesson(lesson) {
    stopAllAudio();
    stopMic();
    activeLesson = lesson;
    lpStep = 1;
    lp1Idx = 0;

    // Prepare Step 2: 3-choice gentle listening questions from this lesson
    const sameStage = DATA.items.filter((x) => x.stage === lesson.stage);
    lp2Questions = Core.buildQuizQuestions(lesson.items, sameStage.length >= 4 ? sameStage : DATA.items, {
      count: lesson.items.length,
      direction: "listen2vi",
      choiceCount: 3
    });
    lp2Idx = 0;
    lp2Solved = false;

    // Prepare Step 3: up to 3 sentence tile puzzles from this lesson
    const puzzlePool = lesson.items.filter((it) => Core.displayWords(it.ex || "").length >= 3);
    lp3Puzzles = (puzzlePool.length ? puzzlePool : lesson.items).slice(0, 3).map((it) => Core.buildSentencePuzzle(it));
    lp3Idx = 0;
    lp3Picked = [];
    lp3Solved = false;

    // Prepare Step 4: up to 3 short phrases to speak aloud
    lp4Items = lesson.items.slice(0, 3);
    lp4Idx = 0;

    $("learn-home").classList.add("hidden");
    $("lesson-player").classList.remove("hidden");
    $("due-banner").classList.add("hidden");
    $("lp-title").textContent = `Bài ${lesson.num} · ${lesson.unitTitle}`;
    renderLessonStep();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function exitLesson() {
    stopAllAudio();
    stopMic();
    activeLesson = null;
    renderLearnView();
  }

  function renderLessonStep() {
    if (!activeLesson) return;

    document.querySelectorAll(".lp-step-dot").forEach((dot) => {
      const s = Number(dot.dataset.step);
      dot.classList.toggle("is-active", s === lpStep);
      dot.classList.toggle("is-done", s < lpStep);
    });

    ["lp-step-1", "lp-step-2", "lp-step-3", "lp-step-4", "lp-step-done"].forEach((id, i) => {
      $(id).classList.toggle("hidden", i + 1 !== lpStep);
    });

    $("lp-step-pill").textContent = lpStep <= 4 ? `Bước ${lpStep}/4` : "Hoàn thành! ⭐";

    if (lpStep === 1) renderStep1Learn();
    else if (lpStep === 2) renderStep2Listen();
    else if (lpStep === 3) renderStep3Puzzle();
    else if (lpStep === 4) renderStep4Speak();
    else renderStep5Done();
  }

  function renderStep1Learn() {
    const items = activeLesson.items;
    const item = items[lp1Idx];
    const pct = Math.round(((lp1Idx + 1) / items.length) * 25);
    $("lp-progress-fill").style.width = `${pct}%`;
    $("lp1-counter").textContent = `Từ ${lp1Idx + 1} / ${items.length}`;

    $("lp1-en").textContent = item.en;
    $("lp1-ph").textContent = `Đọc gần giống: ${item.ph}`;
    const ipaEl = $("lp1-ipa");
    if (userState.showIpa && item.ipa) {
      ipaEl.textContent = item.ipa;
      ipaEl.classList.remove("hidden");
    } else {
      ipaEl.classList.add("hidden");
    }
    $("lp1-vi").textContent = item.vi;

    renderWordTrack($("lp1-ex-words"), item.ex || item.en);
    $("lp1-ex-vi").textContent = item.exVi || "";
    $("lp1-tip").textContent = `💡 Mẹo dễ nhớ: ${item.tip}`;

    $("btn-lp1-prev").disabled = lp1Idx === 0;
    $("btn-lp1-next").textContent = lp1Idx + 1 >= items.length ? "Sang Bước 2: Nghe chọn →" : `Từ tiếp theo (${lp1Idx + 2}/${items.length}) →`;

    speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), 0.82);
  }

  function renderStep2Listen() {
    const q = lp2Questions[lp2Idx];
    lp2Solved = false;
    const pct = 25 + Math.round(((lp2Idx + 1) / lp2Questions.length) * 25);
    $("lp-progress-fill").style.width = `${pct}%`;
    $("lp2-counter").textContent = `Nghe chọn ${lp2Idx + 1} / ${lp2Questions.length}`;

    const fb = $("lp2-feedback");
    fb.classList.add("hidden");
    $("btn-lp2-next").classList.add("hidden");

    const box = $("lp2-choices");
    box.textContent = "";
    q.choices.forEach((ch) => {
      const btn = el("button", "qz-choice", ch.label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        if (lp2Solved) return;
        if (ch.isCorrect) {
          lp2Solved = true;
          btn.classList.add("is-correct");
          Array.from(box.querySelectorAll("button")).forEach((b) => (b.disabled = true));
          $("lp2-fb-msg").textContent = `✅ Chuẩn luôn! "${q.item.en}" (đọc: ${q.item.ph}) = ${q.item.vi}`;
          $("btn-lp2-next").textContent = lp2Idx + 1 >= lp2Questions.length ? "Sang Bước 3: Xếp câu →" : "Câu tiếp theo →";
          $("btn-lp2-next").classList.remove("hidden");
          fb.classList.remove("hidden");
        } else {
          btn.classList.add("is-wrong");
          btn.disabled = true;
          $("lp2-fb-msg").textContent = "Chưa đúng rồi — bấm nghe chậm lại rồi chọn thử ô khác nhé!";
          fb.classList.remove("hidden");
          speakUS(q.speakText, 0.72);
        }
      });
      box.append(btn);
    });

    speakUS(q.speakText, 0.82);
  }

  function renderStep3Puzzle() {
    const puz = lp3Puzzles[lp3Idx];
    lp3Picked = [];
    lp3Solved = false;
    const pct = 50 + Math.round(((lp3Idx + 1) / lp3Puzzles.length) * 25);
    $("lp-progress-fill").style.width = `${pct}%`;
    $("lp3-counter").textContent = `Xếp câu ${lp3Idx + 1} / ${lp3Puzzles.length}`;
    $("lp3-vi").textContent = puz.vi;
    $("lp3-feedback").classList.add("hidden");
    $("btn-lp3-next").classList.add("hidden");
    drawPuzzleTiles();
  }

  function drawPuzzleTiles() {
    const puz = lp3Puzzles[lp3Idx];
    const tray = $("lp3-answer-tray");
    const bank = $("lp3-bank");
    tray.textContent = "";
    bank.textContent = "";

    if (!lp3Picked.length) {
      tray.append(el("span", "muted-small", "Chạm lần lượt các từ bên dưới để xếp thành câu ở đây..."));
    } else {
      lp3Picked.forEach((tile, idx) => {
        const b = el("button", "p-tile in-tray", tile.word);
        b.type = "button";
        b.addEventListener("click", () => {
          if (lp3Solved) return;
          lp3Picked.splice(idx, 1);
          drawPuzzleTiles();
        });
        tray.append(b);
      });
    }

    const usedIds = new Set(lp3Picked.map((t) => t.id));
    puz.tiles.forEach((tile) => {
      const b = el("button", `p-tile${usedIds.has(tile.id) ? " is-used" : ""}`, tile.word);
      b.type = "button";
      b.addEventListener("click", () => {
        if (lp3Solved || usedIds.has(tile.id)) return;
        lp3Picked.push(tile);
        speakUS(tile.word, 0.85);
        drawPuzzleTiles();
      });
      bank.append(b);
    });
  }

  function renderStep4Speak() {
    const item = lp4Items[lp4Idx];
    const target = Core.getSpeakPracticeTarget(item);
    const pct = 75 + Math.round(((lp4Idx + 1) / lp4Items.length) * 20);
    $("lp-progress-fill").style.width = `${pct}%`;
    $("lp4-counter").textContent = `Tập nói ${lp4Idx + 1} / ${lp4Items.length}`;

    $("lp4-en").textContent = target;
    $("lp4-ph").textContent = target === item.en || !item.ex ? `Đọc gần giống: ${item.ph}` : `Mẹo: bấm "🐢 Tách từng từ" để đọc chậm từng chữ`;
    $("lp4-vi").textContent = target === item.ex ? item.exVi || item.vi : item.vi;
    renderWordTrack($("lp4-word-track"), target);

    $("btn-lp4-self-ok").textContent =
      lp4Idx + 1 >= lp4Items.length ? "✓ Mình đã đọc to rồi · Hoàn thành bài!" : "✓ Mình đã đọc to theo rồi (Câu tiếp →)";

    speakUS(target, 0.82);
  }

  function advanceStep4() {
    lp4Idx += 1;
    if (lp4Idx >= lp4Items.length) {
      lpStep = 5;
      completeActiveLesson();
    }
    renderLessonStep();
  }

  function completeActiveLesson() {
    userState.completedLessons[activeLesson.id] = true;
    const now = Date.now();
    for (const it of activeLesson.items) {
      const info = Core.getSrsInfo(userState, it.id, now);
      if (info.status === "new" || info.isDue) {
        Core.recordReview(userState, it.id, "good", now);
      }
    }
    saveState();
  }

  function renderStep5Done() {
    $("lp-progress-fill").style.width = "100%";
    $("lp-done-title").textContent = `🎉 Tuyệt vời! Bạn đã hoàn thành Bài ${activeLesson.num}!`;
    $("lp-done-msg").textContent =
      `Bạn vừa làm quen, nghe chọn, xếp câu và tập nói ${activeLesson.items.length} mục tiếng Anh. Hệ thống đã tự đặt lịch nhắc ôn vào ngày mai để bạn nhớ chắc không quên!`;

    const list = $("lp-done-list");
    list.textContent = "";
    activeLesson.items.forEach((it) => {
      list.append(el("span", "pill pill-green", `✓ ${it.en.split("—")[0].split(":")[0].trim()}`));
    });

    const lessons = getMiniLessons();
    const curIdx = lessons.findIndex((l) => l.id === activeLesson.id);
    const nextLes = lessons[curIdx + 1] || Core.getNextRecommendedLesson(lessons, userState);
    const nextBtn = $("btn-lp-next-lesson");
    if (nextLes && nextLes.id !== activeLesson.id) {
      nextBtn.textContent = `▶ Học tiếp Bài ${nextLes.num}: ${nextLes.shortName}`;
      nextBtn.classList.remove("hidden");
      nextBtn.onclick = () => openLesson(nextLes);
    } else {
      nextBtn.classList.add("hidden");
    }
  }

  // ==================== VIEW 2: NGỮ PHÁP & QUY TẮC (24 BÀI + 72 BÀI TẬP) ====================
  function showGrammarSubtab(which) {
    stopAllAudio();
    grammarSubtab = which;
    const isRules = which === "rules";
    $("btn-gr-sub-rules").classList.toggle("is-active", isRules);
    $("btn-gr-sub-drill").classList.toggle("is-active", !isRules);
    $("gr-rules-pane").classList.toggle("hidden", !isRules);
    $("gr-drill-pane").classList.toggle("hidden", isRules);
    if (isRules) renderGrammarRules();
  }

  function renderGrammarRules() {
    const rules = DATA.grammar || [];
    const list = $("gr-cards-list");
    list.textContent = "";

    const filtered = rules.filter((gr) => {
      if (grLevelFilter === "all") return true;
      if (grLevelFilter === "due") return Core.getSrsInfo(userState, gr.id).isDue;
      return gr.level === grLevelFilter;
    });

    if (!filtered.length) {
      const empty = el("div", "glass-card empty-box");
      empty.append(
        el(
          "p",
          "muted",
          grLevelFilter === "due"
            ? "🎉 Hiện chưa có quy tắc ngữ pháp nào đến hạn ôn!"
            : "Không có quy tắc nào trong bộ lọc này."
        )
      );
      const btn = el("button", "btn btn-amber btn-sm", "Xem tất cả 24 quy tắc");
      btn.type = "button";
      btn.addEventListener("click", () => {
        grLevelFilter = "all";
        document.querySelectorAll("#gr-level-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.glevel === "all"));
        renderGrammarRules();
      });
      empty.append(btn);
      list.append(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const gr of filtered) {
      const info = Core.getSrsInfo(userState, gr.id);
      const card = el(
        "article",
        `gr-card${info.isDue ? " is-due" : ""}${info.status === "mastered" ? " is-mastered" : ""}`
      );

      const head = el("div", "card-head");
      head.append(el("span", "pill pill-sky", gr.levelLabel));
      const srsCls =
        info.status === "mastered" ? "pill-green" : info.isDue ? "pill-amber" : info.status === "learning" ? "pill-sky" : "pill-slate";
      head.append(el("span", `pill ${srsCls}`, info.label));
      card.append(head);

      card.append(el("h3", "gr-title", gr.title));
      card.append(el("p", "muted", gr.summary));
      card.append(el("div", "gr-formula", `📌 Công thức: ${gr.formula}`));

      const ul = el("ul", "gr-rules-list");
      gr.rules.forEach((r) => ul.append(el("li", "", r)));
      card.append(ul);

      const cmp = el("div", "gr-compare");
      cmp.append(el("div", "gr-right", `✅ Đúng: ${gr.right}`));
      cmp.append(el("div", "gr-wrong", `❌ Hay sai: ${gr.wrong}`));
      card.append(cmp);

      const exBox = el("div", "gr-examples");
      gr.examples.forEach((ex) => {
        const row = el("div", "gr-ex-row");
        const txt = el("div", "");
        txt.append(el("strong", "", ex.en), el("small", "", ex.vi));
        const sp = el("button", "mini-speak", "🔊");
        sp.type = "button";
        sp.setAttribute("aria-label", "Nghe ví dụ");
        sp.addEventListener("click", () => speakUS(ex.en, userState.speechRate));
        row.append(txt, sp);
        exBox.append(row);
      });
      card.append(exBox);

      const acts = el("div", "card-actions");
      const btnDrill = el("button", "act-btn is-mic", "✏️ Làm 3 câu bài tập");
      btnDrill.type = "button";
      btnDrill.addEventListener("click", () => {
        showGrammarSubtab("drill");
        startGrammarDrill({ ruleId: gr.id, count: 3 });
      });

      const isDone = info.status === "learning" || info.status === "mastered";
      const btnDone = el(
        "button",
        `act-btn${isDone ? " is-done" : ""}`,
        info.isDue ? "✓ Đã ôn quy tắc" : isDone ? "✓ Đang nhớ" : "✓ Đã hiểu (Hẹn ôn)"
      );
      btnDone.type = "button";
      btnDone.addEventListener("click", () => {
        const rec = Core.recordReview(userState, gr.id, "good");
        saveState();
        const days = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
        showToast(`Đã lưu quy tắc! Hệ thống sẽ nhắc ôn sau ${days} ngày.`);
        updateDueBanner();
        renderGrammarRules();
      });

      acts.append(btnDrill, btnDone);
      card.append(acts);
      frag.append(card);
    }
    list.append(frag);
  }

  function renderBlankQuestion(container, qText) {
    container.textContent = "";
    const parts = String(qText || "").split("___");
    parts.forEach((part, idx) => {
      container.append(document.createTextNode(part));
      if (idx < parts.length - 1) {
        container.append(el("span", "gr-blank", "___"));
      }
    });
  }

  function startGrammarDrill(overrideOpts) {
    stopAllAudio();
    const rules = DATA.grammar || [];
    let questions;

    if (overrideOpts && Array.isArray(overrideOpts.customQuestions)) {
      questions = overrideOpts.customQuestions;
      grqRuleId = "";
    } else {
      const ruleId = (overrideOpts && overrideOpts.ruleId) || "";
      grqRuleId = ruleId;
      const level = ruleId ? "all" : $("grq-level").value;
      const count = (overrideOpts && overrideOpts.count) || Number($("grq-count").value) || 10;
      const dueOnly = ruleId ? false : $("grq-due-only").checked;
      questions = Core.buildGrammarQuiz(rules, { level, ruleId, dueOnly, count }, userState);
    }

    if (!questions.length) {
      showToast("Chưa có quy tắc nào đến hạn ôn trong nhóm này — hãy bỏ chọn lọc đến hạn để luyện tất cả!");
      return;
    }

    grqQuestions = questions;
    grqIndex = 0;
    grqScore = 0;
    grqWrong = [];
    $("grq-summary").classList.add("hidden");
    $("grq-active").classList.remove("hidden");
    renderGrammarQuestion();
  }

  function renderGrammarQuestion() {
    const q = grqQuestions[grqIndex];
    grqAnswered = false;

    $("grq-progress").textContent = `Câu ${grqIndex + 1} / ${grqQuestions.length}`;
    $("grq-score").textContent = `Đúng: ${grqScore}`;
    $("grq-bar").style.width = `${Math.round((grqIndex / grqQuestions.length) * 100)}%`;
    $("grq-rule-badge").textContent = `${q.levelLabel} · ${q.ruleTitle}`;
    renderBlankQuestion($("grq-q"), q.q);
    $("grq-vi").textContent = q.vi;

    const box = $("grq-choices");
    box.textContent = "";
    q.choices.forEach((ch) => {
      const btn = el("button", "qz-choice", ch.label);
      btn.type = "button";
      btn.addEventListener("click", () => handleGrammarAnswer(btn, ch, q));
      box.append(btn);
    });
    $("grq-feedback").classList.add("hidden");
  }

  function handleGrammarAnswer(btn, choice, q) {
    if (grqAnswered) return;
    grqAnswered = true;

    const allBtns = Array.from($("grq-choices").querySelectorAll(".qz-choice"));
    allBtns.forEach((b, idx) => {
      b.disabled = true;
      if (q.choices[idx].isCorrect) b.classList.add("is-correct");
    });

    if (choice.isCorrect) {
      grqScore += 1;
      const rec = Core.recordReview(userState, q.ruleId, "good");
      const nextDays = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      $("grq-fb-title").textContent = `✅ Chính xác! "${q.full}" (hẹn ôn quy tắc sau ${nextDays} ngày)`;
    } else {
      btn.classList.add("is-wrong");
      grqWrong.push(q);
      Core.recordReview(userState, q.ruleId, "again");
      const correctOpt = q.choices.find((c) => c.isCorrect);
      $("grq-fb-title").textContent = `❌ Chưa đúng! Đáp án là "${correctOpt ? correctOpt.label : ""}" → ${q.full}`;
    }

    saveState();
    updateDueBanner();
    $("grq-score").textContent = `Đúng: ${grqScore}`;
    $("grq-fb-exp").textContent = `💡 Giải thích: ${q.exp}`;
    $("btn-grq-next").textContent = grqIndex + 1 >= grqQuestions.length ? "Xem kết quả →" : "Câu tiếp theo →";
    $("grq-feedback").classList.remove("hidden");
    speakUS(q.full, userState.speechRate);
  }

  function finishGrammarDrill() {
    $("grq-active").classList.add("hidden");
    $("grq-summary").classList.remove("hidden");
    const pct = Math.round((grqScore / grqQuestions.length) * 100);
    $("grq-final-score").textContent = `${grqScore} / ${grqQuestions.length} (${pct}%)`;
    $("grq-final-msg").textContent =
      pct >= 90
        ? "Xuất sắc! Bạn đã nắm rất chắc quy tắc ngữ pháp — hệ thống đã tự lên lịch nhắc ôn lại!"
        : pct >= 70
          ? "Làm rất tốt! Hãy làm lại nhanh các câu sai để nhớ sâu quy tắc nhé."
          : "Không sao cả — xem lại công thức ngắn gọn rồi làm lại các câu sai sẽ thuộc ngay!";

    const retryBtn = $("btn-grq-retry-wrong");
    if (grqWrong.length > 0) {
      retryBtn.textContent = `Làm lại ${grqWrong.length} câu sai`;
      retryBtn.classList.remove("hidden");
    } else {
      retryBtn.classList.add("hidden");
    }
  }

  // ==================== VIEW 3: ROLEPLAY STUDIO (14 DIALOGUES) ====================
  function updateRpPlayBtn() {
    const btn = $("btn-rp-play-all");
    if (btn) btn.textContent = rpPlaying ? "⏹ Dừng nghe" : "▶ Nghe cả đoạn";
  }

  function renderRoleplayView() {
    const pillWrap = $("rp-stage-pills");
    pillWrap.textContent = "";

    const stageOpts = [
      { id: "all", label: `Tất cả (${DATA.roleplays.length})` },
      { id: 0, label: "🌱 Số 0 · Siêu dễ" },
      { id: 2, label: "A1 Sinh tồn" },
      { id: 3, label: "A2 Đời thường" },
      { id: 4, label: "B1 Phản xạ" },
      { id: 5, label: "B2 Công việc" },
      { id: 6, label: "C1 Tự nhiên" }
    ];
    for (const opt of stageOpts) {
      const c = el("button", `chip${rpStageFilter === opt.id ? " is-active" : ""}`, opt.label);
      c.type = "button";
      c.addEventListener("click", () => {
        rpStageFilter = opt.id;
        renderRoleplayView();
      });
      pillWrap.append(c);
    }

    const filtered = rpStageFilter === "all"
      ? DATA.roleplays
      : DATA.roleplays.filter((r) => r.stage === rpStageFilter);

    if (filtered.length && !filtered.some((r) => r.id === activeRpId)) {
      activeRpId = filtered[0].id;
    }

    const sel = $("rp-selector");
    sel.textContent = "";
    for (const rp of filtered) {
      const tile = el("button", `rp-tile${rp.id === activeRpId ? " is-active" : ""}`);
      tile.type = "button";
      tile.append(el("span", "", `${rp.level} · ${rp.turns.length} câu`), el("strong", "", rp.title));
      tile.addEventListener("click", () => {
        stopAllAudio();
        activeRpId = rp.id;
        renderRoleplayView();
      });
      sel.append(tile);
    }

    const active = DATA.roleplays.find((r) => r.id === activeRpId) || DATA.roleplays[0];
    if (!active) return;

    $("rp-active-level").textContent = active.level;
    $("rp-active-title").textContent = active.title;
    $("rp-active-setting").textContent = active.setting;
    $("rp-role-a").textContent = `A: ${active.roleA}`;
    $("rp-role-b").textContent = `B: ${active.roleB}`;
    $("btn-rp-practice").classList.toggle("is-on", rpPracticeMode);
    $("btn-rp-practice").textContent = rpPracticeMode ? "🎭 Đóng vai: Đang ẩn vai B" : "🎭 Đóng vai (Ẩn vai B)";
    updateRpPlayBtn();

    const chat = $("rp-turns");
    chat.textContent = "";
    active.turns.forEach((turn, idx) => {
      const bubble = el("div", `rp-bubble spk-${turn.spk}`);
      bubble.dataset.turnIdx = String(idx);

      const bHead = el("div", "rp-bubble-head");
      bHead.append(
        el("strong", "muted-small", turn.spk === "A" ? `💬 ${active.roleA}` : `🗣 ${active.roleB}`),
        el("span", "muted-small", `#${idx + 1}`)
      );
      bubble.append(bHead);

      const shouldHide = rpPracticeMode && turn.spk === "B";
      const contentWrap = el("div", "rp-content-wrap");
      const wordTrack = el("div", "word-track");
      renderWordTrack(wordTrack, turn.en);

      const phLine = userState.showPh ? el("div", "ph-text", `Đọc: ${turn.ph}`) : null;
      const ipaLine = userState.showIpa ? el("div", "ipa-text", turn.ipa) : null;

      if (shouldHide) {
        const veil = el("div", "rp-veil", `🎯 Lượt của bạn — Hãy nói tiếng Anh cho ý: "${turn.vi}" (Chạm để xem câu mẫu)`);
        const hiddenAnswer = el("div", "hidden");
        hiddenAnswer.append(wordTrack);
        if (phLine) hiddenAnswer.append(phLine);
        if (ipaLine) hiddenAnswer.append(ipaLine);
        veil.addEventListener("click", () => {
          veil.classList.add("hidden");
          hiddenAnswer.classList.remove("hidden");
        });
        contentWrap.append(veil, hiddenAnswer);
      } else {
        contentWrap.append(wordTrack);
        if (phLine) contentWrap.append(phLine);
        if (ipaLine) contentWrap.append(ipaLine);
        contentWrap.append(el("div", "muted", turn.vi));
      }
      bubble.append(contentWrap);

      if (turn.tip) bubble.append(el("p", "tip-box", `💡 ${turn.tip}`));

      const acts = el("div", "rp-bubble-actions");
      const btnListen = el("button", "act-btn is-speak", "🔊 Nghe");
      btnListen.type = "button";
      btnListen.addEventListener("click", () => {
        stopAllAudio();
        bubble.classList.add("is-speaking");
        speakUS(turn.en, userState.speechRate, () => bubble.classList.remove("is-speaking"));
      });

      const btnSlowWords = el("button", "act-btn", "🐢 Tách từng từ");
      btnSlowWords.type = "button";
      btnSlowWords.addEventListener("click", () => speakWordByWord(turn.en, wordTrack));

      const btnMic = el("button", "act-btn is-mic", turn.spk === "B" ? "🎤 Nói vai của bạn" : "🎤 Nhại theo");
      btnMic.type = "button";
      btnMic.addEventListener("click", () => {
        stopAllAudio();
        openSpeakModal({ text: turn.en, ipa: turn.ipa, ph: turn.ph, vi: turn.vi, fromLessonStep4: false });
      });

      acts.append(btnListen, btnSlowWords, btnMic);
      bubble.append(acts);
      chat.append(bubble);
    });
  }

  function playFullRoleplay() {
    if (rpPlaying) {
      stopAllAudio();
      return;
    }
    const active = DATA.roleplays.find((r) => r.id === activeRpId);
    if (!active || !active.turns.length) return;

    stopAllAudio();
    rpPlaying = true;
    const token = ++audioToken;
    updateRpPlayBtn();

    const speakTurn = (idx) => {
      if (!rpPlaying || token !== audioToken) return;
      if (idx >= active.turns.length) {
        stopAllAudio();
        return;
      }
      document.querySelectorAll(".rp-bubble.is-speaking").forEach((n) => n.classList.remove("is-speaking"));
      const bubble = document.querySelector(`.rp-bubble[data-turn-idx="${idx}"]`);
      if (bubble) {
        bubble.classList.add("is-speaking");
        bubble.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      speakUS(active.turns[idx].en, userState.speechRate, () => {
        if (!rpPlaying || token !== audioToken) return;
        setTimeout(() => speakTurn(idx + 1), 380);
      });
    };
    speakTurn(0);
  }

  // ==================== VIEW 3: LIBRARY (440 ITEMS) ====================
  function renderLibrary() {
    const items = getAllItems();
    const prog = updateDueBanner();

    const stepper = $("stage-stepper");
    stepper.textContent = "";

    const allBtn = el("button", `stage-pill${libStage === "all" ? " is-active" : ""}`);
    allBtn.type = "button";
    allBtn.append(el("strong", "", "Tất cả 7 chặng"), el("small", "", `${prog.learned}/${prog.total} mục`));
    allBtn.addEventListener("click", () => {
      libStage = "all";
      libUnit = "all";
      visibleLimit = PAGE_SIZE;
      renderLibrary();
    });
    stepper.append(allBtn);

    for (const s of DATA.stages) {
      const st = prog.byStage[s.id] || { learned: 0, total: s.count, due: 0 };
      const btn = el("button", `stage-pill${libStage === s.id ? " is-active" : ""}`);
      btn.type = "button";
      const dueTxt = st.due > 0 ? ` · ⏰${st.due}` : "";
      btn.append(el("strong", "", s.shortTitle), el("small", "", `${st.learned}/${st.total}${dueTxt}`));
      btn.addEventListener("click", () => {
        libStage = s.id;
        libUnit = "all";
        visibleLimit = PAGE_SIZE;
        renderLibrary();
      });
      stepper.append(btn);
    }

    const unitWrap = $("unit-pills");
    unitWrap.textContent = "";

    if (libStage === "all") {
      $("stage-cefr-badge").textContent = "0 → C1";
      $("stage-title").textContent = `Toàn bộ Sổ từ Tiếng Anh (${items.length} mục)`;
      $("stage-stat").textContent = `${prog.learned}/${prog.total} đã học (${prog.pct}%)`;
      $("stage-goal-desc").textContent = "Tra cứu nhanh, nghe tiếng Anh, đọc tách từng từ hoặc thêm cụm câu cá nhân của riêng bạn.";
    } else {
      const meta = getStageMeta(libStage);
      const st = prog.byStage[libStage] || { learned: 0, total: 0 };
      $("stage-cefr-badge").textContent = meta.cefr;
      $("stage-title").textContent = meta.title;
      $("stage-stat").textContent = `${st.learned}/${st.total} đã học`;
      $("stage-goal-desc").textContent = meta.goal;

      const allU = el("button", `chip${libUnit === "all" ? " is-active" : ""}`, `Tất cả (${st.total})`);
      allU.type = "button";
      allU.addEventListener("click", () => {
        libUnit = "all";
        visibleLimit = PAGE_SIZE;
        renderLibrary();
      });
      unitWrap.append(allU);

      for (const u of meta.units) {
        const uStat = prog.byUnit[u.id] || { total: u.count, learned: 0 };
        const chip = el("button", `chip${libUnit === u.id ? " is-active" : ""}`, `${u.title} (${uStat.learned}/${uStat.total})`);
        chip.type = "button";
        chip.addEventListener("click", () => {
          libUnit = u.id;
          visibleLimit = PAGE_SIZE;
          renderLibrary();
        });
        unitWrap.append(chip);
      }
    }

    const filtered = Core.filterItems(items, {
      stage: libStage,
      unit: libUnit,
      status: libStatus,
      query: searchQuery
    }, userState);

    $("list-count").textContent = `Hiển thị ${Math.min(visibleLimit, filtered.length)} / ${filtered.length} mục`;

    const list = $("cards-list");
    list.textContent = "";

    if (!filtered.length) {
      const empty = el("div", "glass-card empty-box");
      empty.append(el("p", "muted", "Không tìm thấy mục nào khớp với bộ lọc."));
      const resetBtn = el("button", "btn btn-amber btn-sm", "Xóa bộ lọc");
      resetBtn.type = "button";
      resetBtn.addEventListener("click", () => {
        libStatus = "all";
        searchQuery = "";
        $("search-input").value = "";
        $("btn-clear-search").classList.add("hidden");
        document.querySelectorAll("#status-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.status === "all"));
        renderLibrary();
      });
      empty.append(resetBtn);
      list.append(empty);
      $("btn-load-more").classList.add("hidden");
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of filtered.slice(0, visibleLimit)) {
      frag.append(buildItemCard(item));
    }
    list.append(frag);

    const moreBtn = $("btn-load-more");
    if (filtered.length > visibleLimit) {
      moreBtn.textContent = `Xem thêm (${filtered.length - visibleLimit} mục còn lại)`;
      moreBtn.classList.remove("hidden");
    } else {
      moreBtn.classList.add("hidden");
    }
  }

  function buildItemCard(item) {
    const info = Core.getSrsInfo(userState, item.id);
    const unitMeta = getUnitMeta(item.unit);
    const card = el(
      "article",
      `item-card${info.isDue ? " is-due" : ""}${info.status === "mastered" ? " is-mastered" : ""}`
    );

    const head = el("div", "card-head");
    head.append(el("span", "pill pill-slate", `${unitMeta.stageTitle} · ${unitMeta.title}`));
    const srsPillCls =
      info.status === "mastered" ? "pill-green" : info.isDue ? "pill-amber" : info.status === "learning" ? "pill-sky" : "pill-slate";
    head.append(el("span", `pill ${srsPillCls}`, info.label));
    card.append(head);

    card.append(el("div", "card-en", item.en));
    if (userState.showPh && item.ph) card.append(el("div", "ph-text", `Đọc: ${item.ph}`));
    if (userState.showIpa && item.ipa) card.append(el("div", "ipa-text", item.ipa));

    const viBox = el("div", `card-vi${userState.hideVi ? " is-masked" : ""}`);
    if (userState.hideVi) {
      viBox.textContent = "👁 Chạm để hiện nghĩa tiếng Việt";
      viBox.addEventListener("click", () => {
        viBox.classList.toggle("is-masked");
        viBox.textContent = viBox.classList.contains("is-masked") ? "👁 Chạm để hiện nghĩa tiếng Việt" : item.vi;
      });
    } else {
      viBox.textContent = item.vi;
    }
    card.append(viBox);

    if (item.ex) {
      const exBox = el("div", "card-ex");
      const exHead = el("div", "ex-head");
      const exTrack = el("div", "word-track");
      renderWordTrack(exTrack, item.ex);
      const exSpeak = el("button", "mini-speak", "🔊");
      exSpeak.type = "button";
      exSpeak.setAttribute("aria-label", "Nghe câu ví dụ");
      exSpeak.addEventListener("click", () => speakUS(Core.cleanEnglishForSpeech(item.ex), userState.speechRate));
      exHead.append(exTrack, exSpeak);
      exBox.append(exHead);
      if (item.exVi) exBox.append(el("div", "muted-small", item.exVi));
      card.append(exBox);
    }

    if (item.tip) card.append(el("p", "tip-box", `💡 ${item.tip}`));
    if (userState.notes[item.id]) card.append(el("p", "note-box", `📝 ${userState.notes[item.id]}`));

    const actions = el("div", "card-actions");

    const btnSpeak = el("button", "act-btn is-speak", "🔊 Nghe");
    btnSpeak.type = "button";
    btnSpeak.addEventListener("click", () => speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), userState.speechRate));

    const btnSlow = el("button", "act-btn", "🐢 Chậm");
    btnSlow.type = "button";
    btnSlow.addEventListener("click", () => speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), 0.72));

    const btnMic = el("button", "act-btn is-mic", "🎤 Nói thử");
    btnMic.type = "button";
    btnMic.addEventListener("click", () => {
      const target = Core.getSpeakPracticeTarget(item);
      openSpeakModal({
        text: target,
        ipa: target === item.ex ? "" : item.ipa,
        ph: target === item.ex ? "" : item.ph,
        vi: target === item.ex ? item.exVi || item.vi : item.vi,
        fromLessonStep4: false
      });
    });

    const isDone = info.status === "learning" || info.status === "mastered";
    const btnDone = el("button", `act-btn${isDone ? " is-done" : ""}`, info.isDue ? "✓ Đã ôn" : isDone ? "✓ Đang nhớ" : "✓ Đã học");
    btnDone.type = "button";
    btnDone.addEventListener("click", () => {
      const rec = Core.recordReview(userState, item.id, "good");
      saveState();
      const nextDays = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      showToast(`Đã lưu! Hệ thống sẽ nhắc ôn sau ${nextDays} ngày.`);
      renderLibrary();
    });

    const isStar = Boolean(userState.starred[item.id]);
    const btnStar = el("button", `act-btn${isStar ? " is-star" : ""}`, isStar ? "★" : "☆");
    btnStar.type = "button";
    btnStar.setAttribute("aria-label", "Đánh dấu sao");
    btnStar.addEventListener("click", () => {
      if (userState.starred[item.id]) delete userState.starred[item.id];
      else userState.starred[item.id] = true;
      saveState();
      renderLibrary();
    });

    const btnEdit = el("button", "act-btn", "✎ Sửa");
    btnEdit.type = "button";
    btnEdit.addEventListener("click", () => openEditModal(item));

    actions.append(btnSpeak, btnSlow, btnMic, btnDone, btnStar, btnEdit);
    card.append(actions);
    return card;
  }

  // ==================== VIEW 4: PRACTICE (FLASHCARD / QUIZ / MATCH) ====================
  function populateStageSelect(selectEl, includeAll) {
    selectEl.textContent = "";
    if (includeAll) {
      const opt = el("option", "", "Tất cả 7 chặng (Số 0 → C1)");
      opt.value = "all";
      selectEl.append(opt);
    }
    for (const s of DATA.stages) {
      const opt = el("option", "", `${s.shortTitle} · ${s.cefr}`);
      opt.value = String(s.id);
      selectEl.append(opt);
    }
  }

  function showPracticeSubtab(which) {
    stopAllAudio();
    stopMatchTimer();
    practiceSubtab = which;
    $("btn-sub-fc").classList.toggle("is-active", which === "fc");
    $("btn-sub-quiz").classList.toggle("is-active", which === "quiz");
    $("btn-sub-match").classList.toggle("is-active", which === "match");
    $("btn-sub-lib").classList.toggle("is-active", which === "lib");
    $("fc-pane").classList.toggle("hidden", which !== "fc");
    $("quiz-pane").classList.toggle("hidden", which !== "quiz");
    $("match-pane").classList.toggle("hidden", which !== "match");
    $("lib-pane").classList.toggle("hidden", which !== "lib");

    if (which === "fc") initFlashcardDeck(false);
    if (which === "lib") renderLibrary();
    if (which === "match") {
      updateMatchBestDisplay();
      if (!mtTiles.length) startMatchGame(false);
    }
  }

  function initFlashcardDeck(resetIdx) {
    const items = getAllItems();
    const stageVal = $("fc-stage").value;
    const mode = $("fc-mode").value;

    const pool = items.filter((it) => stageVal === "all" || it.stage === Number(stageVal));
    if (mode === "smart") fcDeck = Core.pickDailyDeck(pool, userState, 0);
    else if (mode === "due") fcDeck = Core.filterItems(pool, { status: "due" }, userState);
    else if (mode === "new") fcDeck = Core.filterItems(pool, { status: "new" }, userState);
    else if (mode === "starred") fcDeck = Core.filterItems(pool, { status: "starred" }, userState);
    else fcDeck = pool;

    if (resetIdx || fcIndex >= fcDeck.length) fcIndex = 0;
    renderFlashcard();
  }

  function renderFlashcard() {
    const wrap = $("fc-stage-wrap");
    const empty = $("fc-empty");

    if (!fcDeck.length) {
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      $("fc-empty-msg").textContent =
        $("fc-mode").value === "due"
          ? "🎉 Tuyệt vời! Không còn thẻ nào đến hạn ôn trong chặng này."
          : "Không có thẻ nào khớp với bộ lọc hiện tại.";
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");

    const item = fcDeck[fcIndex];
    const info = Core.getSrsInfo(userState, item.id);
    const rev = $("fc-reverse").checked;
    $("fc-card").classList.remove("is-flipped");

    $("fc-progress").textContent = `${fcIndex + 1} / ${fcDeck.length}`;
    $("fc-srs-badge").textContent = info.label;
    $("btn-fc-star").textContent = userState.starred[item.id] ? "★" : "☆";

    const unitMeta = getUnitMeta(item.unit);
    $("fc-front-tag").textContent = `${unitMeta.stageTitle} · ${unitMeta.title}`;

    if (rev) {
      $("fc-front-main").textContent = item.vi;
      $("fc-front-ph").textContent = "Hãy tự nói câu tiếng Anh tương ứng!";
      $("fc-front-ipa").textContent = "";
      $("fc-back-vi").textContent = `${item.en} (${item.ph})`;
    } else {
      $("fc-front-main").textContent = item.en;
      $("fc-front-ph").textContent = userState.showPh && item.ph ? `Đọc: ${item.ph}` : "";
      $("fc-front-ipa").textContent = userState.showIpa && item.ipa ? item.ipa : "";
      $("fc-back-vi").textContent = item.vi;
    }

    $("fc-back-ex").textContent = item.ex || "";
    $("fc-back-exvi").textContent = item.exVi || "";
    $("fc-back-tip").textContent = item.tip ? `💡 ${item.tip}` : "";

    const noteEl = $("fc-back-note");
    if (userState.notes[item.id]) {
      noteEl.textContent = `📝 ${userState.notes[item.id]}`;
      noteEl.classList.remove("hidden");
    } else {
      noteEl.classList.add("hidden");
    }

    $("fc-good-days").textContent = `Hẹn ${Core.previewNextDays(userState.srs[item.id], "good")} ngày`;

    if ($("fc-autospeak").checked && !rev && currentView === "practice" && practiceSubtab === "fc") {
      speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), userState.speechRate);
    }
  }

  function rateCurrentFlashcard(quality) {
    if (!fcDeck.length) return;
    const item = fcDeck[fcIndex];
    const rec = Core.recordReview(userState, item.id, quality);
    saveState();
    updateDueBanner();

    if (quality === "again") {
      showToast("Đã đặt lặp lại — thẻ sẽ quay lại ngay!");
      if (fcDeck.length > 1) {
        const [moved] = fcDeck.splice(fcIndex, 1);
        fcDeck.splice(Math.min(fcDeck.length, fcIndex + 2), 0, moved);
      }
    } else {
      const days = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      showToast(`Tuyệt vời! Hẹn ôn lại sau ${days} ngày.`);
      fcIndex = (fcIndex + 1) % fcDeck.length;
    }
    renderFlashcard();
  }

  function startQuiz(customPool) {
    stopAllAudio();
    const allItems = getAllItems();
    const stageVal = $("qz-stage").value;
    const dir = $("qz-dir").value;
    const count = Number($("qz-count").value) || 10;
    const dueOnly = $("qz-due-only").checked;

    let pool = customPool;
    if (!pool) {
      pool = allItems.filter((it) => stageVal === "all" || it.stage === Number(stageVal));
      if (dueOnly) pool = Core.filterItems(pool, { status: "due" }, userState);
    }

    if (pool.length < 2) {
      showToast(dueOnly ? "Chặng này hiện chưa có đủ mục đến hạn ôn — hãy bỏ chọn lọc đến hạn!" : "Cần ít nhất 2 mục để tạo đề.");
      return;
    }

    qzQuestions = Core.buildQuizQuestions(pool, allItems, { count, direction: dir, choiceCount: 4 });
    qzIndex = 0;
    qzScore = 0;
    qzWrongItems = [];
    $("qz-summary").classList.add("hidden");
    $("qz-active").classList.remove("hidden");
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const q = qzQuestions[qzIndex];
    qzAnswered = false;
    $("qz-progress").textContent = `Câu ${qzIndex + 1} / ${qzQuestions.length}`;
    $("qz-score").textContent = `Đúng: ${qzScore}`;
    $("qz-bar").style.width = `${Math.round((qzIndex / qzQuestions.length) * 100)}%`;

    const listenBox = $("qz-listen-controls");
    if (q.direction === "listen2vi") {
      listenBox.classList.remove("hidden");
      $("qz-prompt-text").textContent = "🎧 Nghe tiếng Anh và chọn nghĩa đúng";
      $("qz-prompt-sub").textContent = "Nhấn loa để nghe lại hoặc nghe chậm";
      speakUS(q.speakText, userState.speechRate);
    } else if (q.direction === "en2vi") {
      listenBox.classList.remove("hidden");
      $("qz-prompt-text").textContent = q.prompt;
      $("qz-prompt-sub").textContent = userState.showPh ? `Đọc: ${q.item.ph}` : q.item.ipa || "";
      speakUS(q.speakText, userState.speechRate);
    } else {
      listenBox.classList.add("hidden");
      $("qz-prompt-text").textContent = q.prompt;
      $("qz-prompt-sub").textContent = "Chọn câu tiếng Anh đúng";
    }

    const choicesBox = $("qz-choices");
    choicesBox.textContent = "";
    q.choices.forEach((ch) => {
      const btn = el("button", "qz-choice");
      btn.type = "button";
      btn.append(el("span", "", ch.label));
      if (ch.sub && userState.showPh) btn.append(el("small", "ph-text", ch.sub));
      btn.addEventListener("click", () => handleQuizAnswer(btn, ch, q));
      choicesBox.append(btn);
    });
    $("qz-feedback").classList.add("hidden");
  }

  function handleQuizAnswer(btn, choice, q) {
    if (qzAnswered) return;
    qzAnswered = true;

    const allBtns = Array.from($("qz-choices").querySelectorAll(".qz-choice"));
    allBtns.forEach((b, idx) => {
      b.disabled = true;
      if (q.choices[idx].isCorrect) b.classList.add("is-correct");
    });

    if (choice.isCorrect) {
      qzScore += 1;
      const rec = Core.recordReview(userState, q.item.id, "good");
      const nextDays = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      $("qz-fb-title").textContent = `✅ Chính xác! (${q.item.en} — hẹn ôn sau ${nextDays} ngày)`;
    } else {
      btn.classList.add("is-wrong");
      qzWrongItems.push(q.item);
      Core.recordReview(userState, q.item.id, "again");
      $("qz-fb-title").textContent = `❌ Chưa đúng! Đáp án: ${q.item.en} = ${q.item.vi}`;
    }

    saveState();
    updateDueBanner();
    $("qz-score").textContent = `Đúng: ${qzScore}`;
    $("qz-fb-detail").textContent = `Đọc: ${q.item.ph}${q.item.ex ? " · VD: " + q.item.ex : ""}`;
    $("btn-qz-next").textContent = qzIndex + 1 >= qzQuestions.length ? "Xem kết quả →" : "Câu tiếp theo →";
    $("qz-feedback").classList.remove("hidden");

    if (q.direction === "listen2vi") {
      $("qz-prompt-text").textContent = q.item.en;
      $("qz-prompt-sub").textContent = `Đọc: ${q.item.ph}`;
    }
  }

  function finishQuiz() {
    $("qz-active").classList.add("hidden");
    $("qz-summary").classList.remove("hidden");
    const pct = Math.round((qzScore / qzQuestions.length) * 100);
    $("qz-final-score").textContent = `${qzScore} / ${qzQuestions.length} (${pct}%)`;
    $("qz-final-msg").textContent =
      pct >= 90 ? "Xuất sắc! Phản xạ nghe–hiểu của bạn rất chắc!" : pct >= 70 ? "Làm rất tốt! Ôn lại nhanh mấy câu sai nhé." : "Khởi đầu ổn rồi! Cứ nghe chậm và làm lại câu sai là thuộc ngay.";

    const retryBtn = $("btn-qz-retry-wrong");
    if (qzWrongItems.length > 0) {
      retryBtn.textContent = `Ôn lại ${qzWrongItems.length} câu sai`;
      retryBtn.classList.remove("hidden");
    } else {
      retryBtn.classList.add("hidden");
    }
  }

  function stopMatchTimer() {
    if (mtTimerId) {
      clearInterval(mtTimerId);
      mtTimerId = null;
    }
  }

  function updateMatchBestDisplay() {
    const scope = $("mt-stage").value || "all";
    const best = userState.bestMatch[scope];
    $("mt-best").textContent = best ? `🏆 ${(best / 1000).toFixed(1)} giây` : "Chưa có kỷ lục";
  }

  function startMatchGame(autoStartTimer) {
    stopMatchTimer();
    const stageVal = $("mt-stage").value;
    const pool = getAllItems().filter((it) => stageVal === "all" || it.stage === Number(stageVal));
    mtTiles = Core.buildMatchTiles(pool, 6);
    mtSelected = null;
    mtMatched = 0;
    mtPenalties = 0;
    mtLock = false;
    mtStartMs = autoStartTimer ? Date.now() : 0;

    $("mt-done").classList.add("hidden");
    $("mt-pairs").textContent = `Cặp: 0/${mtTiles.length / 2}`;
    $("mt-penalties").textContent = "Phạt: +0s";
    $("mt-timer").textContent = "⏱ 0.0s";
    updateMatchBestDisplay();

    const grid = $("mt-grid");
    grid.textContent = "";
    mtTiles.forEach((tile) => {
      const btn = el("button", `match-tile side-${tile.side}`);
      btn.type = "button";
      btn.append(el("span", "", tile.text));
      if (tile.sub && userState.showPh) btn.append(el("small", "ph-text", tile.sub));
      btn.addEventListener("click", () => handleMatchClick(btn, tile));
      grid.append(btn);
    });

    if (autoStartTimer) startMatchTicker();
  }

  function startMatchTicker() {
    if (mtTimerId) return;
    if (!mtStartMs) mtStartMs = Date.now();
    mtTimerId = setInterval(() => {
      const elapsed = (Date.now() - mtStartMs + mtPenalties * 1000) / 1000;
      $("mt-timer").textContent = `⏱ ${elapsed.toFixed(1)}s`;
    }, 100);
  }

  function handleMatchClick(btn, tile) {
    if (mtLock || btn.classList.contains("is-matched")) return;
    startMatchTicker();
    if (tile.side === "en") speakUS(Core.cleanEnglishForSpeech(tile.text), userState.speechRate);

    if (!mtSelected) {
      mtSelected = { btn, tile };
      btn.classList.add("is-selected");
      return;
    }
    if (mtSelected.tile.key === tile.key) {
      btn.classList.remove("is-selected");
      mtSelected = null;
      return;
    }

    const prev = mtSelected;
    mtSelected = null;

    if (prev.tile.pairId === tile.pairId && prev.tile.side !== tile.side) {
      prev.btn.classList.remove("is-selected");
      prev.btn.classList.add("is-matched");
      btn.classList.add("is-matched");
      mtMatched += 1;
      const totalPairs = mtTiles.length / 2;
      $("mt-pairs").textContent = `Cặp: ${mtMatched}/${totalPairs}`;

      if (mtMatched === totalPairs) {
        stopMatchTimer();
        const totalMs = Math.max(100, Date.now() - mtStartMs + mtPenalties * 1000);
        const scope = $("mt-stage").value || "all";
        const oldBest = userState.bestMatch[scope];
        const isRecord = !oldBest || totalMs < oldBest;
        if (isRecord) {
          userState.bestMatch[scope] = totalMs;
          saveState();
          updateMatchBestDisplay();
        }
        $("mt-done-time").textContent = `${(totalMs / 1000).toFixed(1)} giây`;
        $("mt-done-msg").textContent = isRecord ? "🏆 KỶ LỤC MỚI!" : `Kỷ lục hiện tại: ${(oldBest / 1000).toFixed(1)}s.`;
        $("mt-done").classList.remove("hidden");
      }
    } else {
      mtLock = true;
      mtPenalties += 1;
      $("mt-penalties").textContent = `Phạt: +${mtPenalties}s`;
      prev.btn.classList.remove("is-selected");
      prev.btn.classList.add("is-wrong");
      btn.classList.add("is-wrong");
      setTimeout(() => {
        prev.btn.classList.remove("is-wrong");
        btn.classList.remove("is-wrong");
        mtLock = false;
      }, 360);
    }
  }

  // ==================== VIEW 5: PROGRESS & DATA ====================
  function renderProgressView() {
    const prog = updateDueBanner();
    const newCount = Math.max(0, prog.total - prog.learned - prog.due);
    const learningCount = Math.max(0, prog.learned - prog.mastered);

    $("prog-overall-label").textContent = `${prog.learned} / ${prog.total} mục đã học (${prog.pct}%)`;
    $("prog-streak-text").textContent = `Chuỗi ${userState.streak.count} ngày 🔥`;
    $("prog-overall-bar").style.width = `${prog.pct}%`;
    $("prog-mastered").textContent = String(prog.mastered);
    $("prog-learning").textContent = String(learningCount);
    $("prog-due").textContent = String(prog.due);
    $("prog-new").textContent = String(newCount);

    const grProg = Core.computeGrammarProgress(DATA.grammar || [], userState);
    $("prog-gr-pct").textContent = `${grProg.pct}%`;
    $("prog-gr-label").textContent = `Đã học: ${grProg.learned}/${grProg.total} · Thuộc sâu: ${grProg.mastered} · Cần ôn: ${grProg.due}`;
    $("prog-gr-bar").style.width = `${grProg.pct}%`;

    const wrap = $("progress-stages");
    wrap.textContent = "";
    for (const s of DATA.stages) {
      const st = prog.byStage[s.id] || { total: s.count, learned: 0, due: 0, mastered: 0 };
      const pct = st.total ? Math.round((st.learned / st.total) * 100) : 0;

      const card = el("div", "prog-stage-card");
      const top = el("div", "prog-stage-top");
      top.append(el("strong", "", `${s.title}`), el("span", "pill pill-amber", `${pct}%`));
      card.append(top);
      card.append(el("div", "muted-small", `Đã học: ${st.learned}/${st.total} · Thuộc sâu: ${st.mastered} · Cần ôn: ${st.due}`));

      const bar = el("div", "progress-bar");
      const fill = el("div", "progress-fill");
      fill.style.width = `${pct}%`;
      bar.append(fill);
      card.append(bar);

      const acts = el("div", "prog-stage-actions");
      const bStep = el("button", "btn btn-amber btn-sm", "🌱 Học từng bài");
      bStep.type = "button";
      bStep.addEventListener("click", () => {
        learnStageTab = s.id;
        activeLesson = null;
        switchView("learn");
      });

      const bQuiz = el("button", "btn btn-sky btn-sm", "🎧 Kiểm tra nghe");
      bQuiz.type = "button";
      bQuiz.addEventListener("click", () => {
        $("qz-stage").value = String(s.id);
        $("qz-dir").value = "listen2vi";
        $("qz-due-only").checked = false;
        switchView("practice");
        showPracticeSubtab("quiz");
        startQuiz();
      });

      acts.append(bStep, bQuiz);
      card.append(acts);
      wrap.append(card);
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==================== MODAL 1: MIC SPEAKING EVALUATOR ====================
  function openSpeakModal(payload) {
    stopAllAudio();
    stopMic();
    speakTarget = payload;
    $("speak-target").textContent = payload.text;
    $("speak-ph").textContent = userState.showPh && payload.ph ? `Đọc gần giống: ${payload.ph}` : "";
    $("speak-ipa").textContent = userState.showIpa && payload.ipa ? payload.ipa : "";
    $("speak-vi").textContent = payload.vi ? `Nghĩa: ${payload.vi}` : "";
    $("speak-result").classList.add("hidden");

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      $("speak-status").textContent =
        "Trình duyệt này chưa hỗ trợ Micro (Web Speech API). Hãy mở bằng Chrome/Safari hoặc bấm Nghe mẫu rồi tự đọc to theo nhé!";
      $("btn-mic-toggle").disabled = true;
    } else {
      $("speak-status").textContent = "Bấm nút Mic bên trên và đọc to câu tiếng Anh.";
      $("btn-mic-toggle").disabled = false;
    }
    $("modal-speak").classList.remove("hidden");
  }

  function stopMic() {
    isListening = false;
    const btn = $("btn-mic-toggle");
    if (btn) {
      btn.classList.remove("is-listening");
      btn.textContent = "🎤 Bấm để nói";
    }
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        /* ignore */
      }
      recognition = null;
    }
  }

  function toggleMic() {
    if (isListening) {
      stopMic();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;

    stopAllAudio();
    try {
      recognition = new SR();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      isListening = true;
      const btn = $("btn-mic-toggle");
      btn.classList.add("is-listening");
      btn.textContent = "⏹ Đang nghe... (nói ngay)";
      $("speak-status").textContent = "Đang thu âm giọng tiếng Anh của bạn...";

      recognition.onresult = (event) => {
        const spoken = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : "";
        const res = Core.scoreSpokenText(speakTarget.text, spoken);

        $("speak-score-val").textContent = `${res.score}%`;
        $("speak-heard").textContent = `Máy nghe thấy: "${spoken || "(chưa rõ)"}"`;

        const wordsBox = $("speak-words");
        wordsBox.textContent = "";
        res.words.forEach((w) => {
          wordsBox.append(el("span", `w-pill ${w.ok ? "w-ok" : "w-miss"}`, w.word));
        });

        $("speak-coach").textContent =
          res.score >= 80
            ? "🔥 Phát âm rất rõ và tự nhiên!"
            : res.score >= 55
              ? "👍 Tốt rồi! Đọc rõ thêm các từ màu đỏ rồi thử lại nhé."
              : "💡 Bấm '🐢 Nghe chậm' trước rồi đọc từng từ một thật chậm nhé!";
        $("speak-result").classList.remove("hidden");
        $("speak-status").textContent = "Bấm Mic để thử lại lần nữa hoặc đóng để đi tiếp.";
      };

      recognition.onerror = (e) => {
        const msg =
          e.error === "not-allowed"
            ? "Bạn chưa cấp quyền Micro cho trình duyệt. Hãy bật quyền Micro trong cài đặt trang web."
            : e.error === "no-speech"
              ? "Chưa nghe thấy tiếng nói — hãy ghé gần micro và thử lại!"
              : `Lỗi thu âm (${e.error}). Hãy mở bằng Chrome trên điện thoại.`;
        $("speak-status").textContent = msg;
      };

      recognition.onend = () => {
        isListening = false;
        btn.classList.remove("is-listening");
        btn.textContent = "🎤 Nói lại lần nữa";
      };

      recognition.start();
    } catch {
      stopMic();
      $("speak-status").textContent = "Không thể khởi động Micro trên trình duyệt này.";
    }
  }

  // ==================== MODAL 2: ADD / EDIT / NOTE ====================
  function syncEditUnitSelect(stageId, selectedUnit) {
    const meta = getStageMeta(Number(stageId)) || DATA.stages[0];
    const uSel = $("edit-unit");
    uSel.textContent = "";
    for (const u of meta.units) {
      const opt = el("option", "", u.title);
      opt.value = u.id;
      uSel.append(opt);
    }
    if (selectedUnit && meta.units.some((u) => u.id === selectedUnit)) {
      uSel.value = selectedUnit;
    }
  }

  function openEditModal(item) {
    const isNew = !item;
    $("edit-modal-title").textContent = isNew ? "+ Thêm từ / câu tiếng Anh mới" : "✎ Chỉnh sửa & Ghi chú cá nhân";
    $("edit-id").value = isNew ? "" : item.id;

    populateStageSelect($("edit-stage"), false);
    const st = isNew ? (libStage === "all" ? 0 : libStage) : item.stage;
    $("edit-stage").value = String(st);
    syncEditUnitSelect(st, isNew ? (libUnit === "all" ? "" : libUnit) : item.unit);
    $("edit-stage-row").classList.toggle("hidden", !isNew);

    $("edit-en").value = isNew ? "" : item.en || "";
    $("edit-ph").value = isNew ? "" : item.ph || "";
    $("edit-ipa").value = isNew ? "" : item.ipa || "";
    $("edit-vi").value = isNew ? "" : item.vi || "";
    $("edit-ex").value = isNew ? "" : item.ex || "";
    $("edit-exvi").value = isNew ? "" : item.exVi || "";
    $("edit-tip").value = isNew ? "" : item.tip || "";
    $("edit-note").value = isNew ? "" : userState.notes[item.id] || "";

    $("btn-edit-delete").classList.toggle("hidden", !item || !item.isCustom);
    $("modal-edit").classList.remove("hidden");
  }

  // ==================== MODAL 3: SHARE ====================
  function openShareModal() {
    const baseUrl = window.location.origin + window.location.pathname;
    const params = new URLSearchParams();
    if (currentView === "library" && libStage !== "all") params.set("stage", String(libStage));
    else params.set("stage", String(learnStageTab));
    const curUrl = `${baseUrl}?${params.toString()}`;

    $("share-url-all").value = baseUrl;
    $("share-url-cur").value = curUrl;
    $("modal-share").classList.remove("hidden");
  }

  async function copyText(txt, okMsg) {
    try {
      await navigator.clipboard.writeText(txt);
      showToast(okMsg || "Đã sao chép đường link!");
    } catch {
      showToast("Hãy bôi đen đường link trong ô để sao chép.");
    }
  }

  function closeModal(id) {
    if (id === "modal-speak") stopMic();
    const m = $(id);
    if (m) m.classList.add("hidden");
  }

  // ==================== INIT & WIRING ====================
  function parseDeepLink() {
    try {
      const p = new URLSearchParams(window.location.search);
      const st = p.get("stage");
      const un = p.get("unit");
      const vw = p.get("view");
      if (st !== null && /^[0-6]$/.test(st)) {
        learnStageTab = Number(st);
        libStage = Number(st);
      }
      if (un && DATA.stages.some((s) => s.units.some((u) => u.id === un))) {
        libUnit = un;
        libStage = getUnitMeta(un).stage;
        learnStageTab = libStage;
      }
      if (vw && ["learn", "grammar", "roleplay", "library", "practice", "progress"].includes(vw)) {
        currentView = vw;
      }
    } catch {
      /* ignore */
    }
  }

  function wireEvents() {
    // Top bar
    $("btn-theme").addEventListener("click", () => {
      userState.theme = userState.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });

    $("btn-mode").addEventListener("click", () => {
      userState.beginnerMode = !userState.beginnerMode;
      if (userState.beginnerMode) {
        userState.showPh = true;
        userState.showIpa = false;
        userState.speechRate = 0.85;
        showToast("Đã bật chế độ Người mới (Số 0): mẹo đọc to rõ, ẩn ký hiệu IPA, đọc 0.85×.");
      } else {
        userState.showIpa = true;
        userState.speechRate = 1.0;
        showToast("Đã bật chế độ Nâng cao: hiện đầy đủ IPA, tốc độ tự nhiên 1.0×.");
      }
      saveState();
      applyModeUI();
      if (currentView === "learn") {
        if (activeLesson) renderLessonStep();
        else renderLearnView();
      }
      if (currentView === "roleplay") renderRoleplayView();
      if (currentView === "practice" && practiceSubtab === "lib") renderLibrary();
      if (currentView === "practice" && practiceSubtab === "fc") renderFlashcard();
    });

    $("btn-share").addEventListener("click", openShareModal);
    $("btn-open-share2").addEventListener("click", openShareModal);

    // Nav
    document.querySelectorAll(".nav-tab, .bnav-btn").forEach((b) => {
      b.addEventListener("click", () => {
        if (b.dataset.view === "learn") activeLesson = null;
        switchView(b.dataset.view);
      });
    });

    // Due banner
    $("btn-review-due-fc").addEventListener("click", () => {
      $("fc-stage").value = "all";
      $("fc-mode").value = "due";
      practiceSubtab = "fc";
      switchView("practice");
    });
    $("btn-review-due-qz").addEventListener("click", () => {
      $("qz-stage").value = "all";
      $("qz-dir").value = "listen2vi";
      $("qz-due-only").checked = true;
      practiceSubtab = "quiz";
      switchView("practice");
      startQuiz();
    });
    $("btn-review-due-gr").addEventListener("click", () => {
      $("grq-level").value = "all";
      $("grq-due-only").checked = true;
      grammarSubtab = "drill";
      switchView("grammar");
      startGrammarDrill();
    });

    // Hero shortcuts
    $("btn-jump-grammar").addEventListener("click", () => {
      grammarSubtab = "rules";
      switchView("grammar");
    });

    // Grammar & Rules Studio controls
    $("btn-gr-sub-rules").addEventListener("click", () => showGrammarSubtab("rules"));
    $("btn-gr-sub-drill").addEventListener("click", () => {
      showGrammarSubtab("drill");
      if (!grqQuestions.length) startGrammarDrill();
    });
    $("btn-gr-quick-drill").addEventListener("click", () => {
      $("grq-level").value = grLevelFilter === "due" ? "all" : grLevelFilter;
      $("grq-due-only").checked = grLevelFilter === "due";
      showGrammarSubtab("drill");
      startGrammarDrill();
    });
    document.querySelectorAll("#gr-level-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        grLevelFilter = chip.dataset.glevel;
        document.querySelectorAll("#gr-level-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderGrammarRules();
      });
    });
    $("btn-grq-start").addEventListener("click", () => startGrammarDrill());
    $("btn-grq-speak").addEventListener("click", () => {
      const q = grqQuestions[grqIndex];
      if (q) speakUS(q.full, userState.speechRate);
    });
    $("btn-grq-next").addEventListener("click", () => {
      grqIndex += 1;
      if (grqIndex >= grqQuestions.length) finishGrammarDrill();
      else renderGrammarQuestion();
    });
    $("btn-grq-retry-wrong").addEventListener("click", () => startGrammarDrill({ customQuestions: grqWrong.slice() }));
    $("btn-grq-restart").addEventListener("click", () => startGrammarDrill(grqRuleId ? { ruleId: grqRuleId, count: 3 } : undefined));
    $("btn-grq-back-rules").addEventListener("click", () => showGrammarSubtab("rules"));

    // Progress Grammar shortcuts
    $("btn-prog-go-grammar").addEventListener("click", () => {
      grammarSubtab = "rules";
      switchView("grammar");
    });
    $("btn-prog-drill-grammar").addEventListener("click", () => {
      $("grq-level").value = "all";
      $("grq-due-only").checked = false;
      grammarSubtab = "drill";
      switchView("grammar");
      startGrammarDrill();
    });

    // Learn Home: Sentence Builder
    $("btn-jump-builder").addEventListener("click", () => {
      builderOpen = true;
      renderSentenceBuilder();
      $("sentence-builder-card").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("btn-toggle-builder").addEventListener("click", () => {
      builderOpen = !builderOpen;
      renderSentenceBuilder();
    });
    $("btn-b-speak").addEventListener("click", () => {
      const built = Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj);
      speakUS(built.en, userState.speechRate);
    });
    $("btn-b-slow-words").addEventListener("click", () => {
      const built = Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj);
      speakWordByWord(built.en, $("b-out-en"));
    });
    $("btn-b-mic").addEventListener("click", () => {
      const built = Core.composeBeginnerSentence(builderSubj, builderVerb, builderObj);
      openSpeakModal({ text: built.en, ph: built.ph, ipa: "", vi: built.vi, fromLessonStep4: false });
    });

    // Guided Lesson Player controls
    $("btn-lp-exit").addEventListener("click", exitLesson);
    $("btn-lp-back-home").addEventListener("click", exitLesson);

    $("btn-lp1-speak").addEventListener("click", () => {
      const it = activeLesson.items[lp1Idx];
      speakUS(Core.cleanEnglishForSpeech(it.en, it.ex), 0.9);
    });
    $("btn-lp1-slow").addEventListener("click", () => {
      const it = activeLesson.items[lp1Idx];
      speakUS(Core.cleanEnglishForSpeech(it.en, it.ex), 0.68);
    });
    $("btn-lp1-word-by-word").addEventListener("click", () => {
      const it = activeLesson.items[lp1Idx];
      speakWordByWord(it.ex || it.en, $("lp1-ex-words"));
    });
    $("btn-lp1-prev").addEventListener("click", () => {
      if (lp1Idx > 0) {
        lp1Idx -= 1;
        renderStep1Learn();
      }
    });
    $("btn-lp1-next").addEventListener("click", () => {
      lp1Idx += 1;
      if (lp1Idx >= activeLesson.items.length) {
        lpStep = 2;
        renderLessonStep();
      } else {
        renderStep1Learn();
      }
    });

    $("btn-lp2-play").addEventListener("click", () => {
      const q = lp2Questions[lp2Idx];
      if (q) speakUS(q.speakText, 0.85);
    });
    $("btn-lp2-slow").addEventListener("click", () => {
      const q = lp2Questions[lp2Idx];
      if (q) speakUS(q.speakText, 0.68);
    });
    $("btn-lp2-next").addEventListener("click", () => {
      lp2Idx += 1;
      if (lp2Idx >= lp2Questions.length) {
        lpStep = 3;
        renderLessonStep();
      } else {
        renderStep2Listen();
      }
    });

    $("btn-lp3-listen-hint").addEventListener("click", () => {
      const puz = lp3Puzzles[lp3Idx];
      if (puz) speakUS(puz.expectedText, 0.78);
    });
    $("btn-lp3-hint").addEventListener("click", () => {
      if (lp3Solved) return;
      const puz = lp3Puzzles[lp3Idx];
      const nextPos = lp3Picked.length;
      if (nextPos >= puz.expectedWords.length) return;
      const wanted = puz.expectedWords[nextPos].toLowerCase();
      const usedIds = new Set(lp3Picked.map((t) => t.id));
      const matchTile = puz.tiles.find((t) => !usedIds.has(t.id) && t.word.toLowerCase() === wanted);
      if (matchTile) {
        lp3Picked.push(matchTile);
        speakUS(matchTile.word, 0.85);
        drawPuzzleTiles();
      }
    });
    $("btn-lp3-clear").addEventListener("click", () => {
      if (lp3Solved) return;
      lp3Picked = [];
      $("lp3-feedback").classList.add("hidden");
      drawPuzzleTiles();
    });
    $("btn-lp3-check").addEventListener("click", () => {
      if (lp3Solved) return;
      const puz = lp3Puzzles[lp3Idx];
      const ok = Core.checkSentencePuzzle(
        lp3Picked.map((t) => t.word),
        puz.expectedWords
      );
      const fb = $("lp3-feedback");
      fb.classList.remove("hidden");
      if (ok) {
        lp3Solved = true;
        $("lp3-fb-msg").textContent = `✅ Đúng chính xác! "${puz.expectedText}"`;
        $("btn-lp3-next").textContent = lp3Idx + 1 >= lp3Puzzles.length ? "Sang Bước 4: Tập nói →" : "Xếp câu tiếp theo →";
        $("btn-lp3-next").classList.remove("hidden");
        speakUS(puz.expectedText, 0.85);
      } else {
        $("lp3-fb-msg").textContent = "Chưa đúng thứ tự rồi — chạm vào từ ở ô trên để bỏ ra hoặc bấm '💡 Gợi ý 1 từ' nhé!";
        $("btn-lp3-next").classList.add("hidden");
      }
    });
    $("btn-lp3-next").addEventListener("click", () => {
      lp3Idx += 1;
      if (lp3Idx >= lp3Puzzles.length) {
        lpStep = 4;
        renderLessonStep();
      } else {
        renderStep3Puzzle();
      }
    });

    $("btn-lp4-speak").addEventListener("click", () => {
      const target = Core.getSpeakPracticeTarget(lp4Items[lp4Idx]);
      speakUS(target, 0.82);
    });
    $("btn-lp4-words").addEventListener("click", () => {
      const target = Core.getSpeakPracticeTarget(lp4Items[lp4Idx]);
      speakWordByWord(target, $("lp4-word-track"));
    });
    $("btn-lp4-mic").addEventListener("click", () => {
      const it = lp4Items[lp4Idx];
      const target = Core.getSpeakPracticeTarget(it);
      openSpeakModal({ text: target, ph: it.ph, ipa: it.ipa, vi: it.vi, fromLessonStep4: true });
    });
    $("btn-lp4-self-ok").addEventListener("click", advanceStep4);

    // Roleplay controls
    $("btn-rp-play-all").addEventListener("click", playFullRoleplay);
    $("btn-rp-practice").addEventListener("click", () => {
      rpPracticeMode = !rpPracticeMode;
      renderRoleplayView();
    });
    $("btn-rp-ph").addEventListener("click", () => {
      userState.showPh = !userState.showPh;
      saveState();
      applyModeUI();
      renderRoleplayView();
    });
    $("btn-rp-speed").addEventListener("click", () => {
      userState.speechRate = userState.speechRate === 0.72 ? 0.85 : userState.speechRate === 0.85 ? 1.0 : 0.72;
      saveState();
      applyModeUI();
    });

    // Library controls
    $("search-input").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      $("btn-clear-search").classList.toggle("hidden", !searchQuery);
      visibleLimit = PAGE_SIZE;
      renderLibrary();
    });
    $("btn-clear-search").addEventListener("click", () => {
      searchQuery = "";
      $("search-input").value = "";
      $("btn-clear-search").classList.add("hidden");
      renderLibrary();
    });
    $("btn-toggle-ph").addEventListener("click", () => {
      userState.showPh = !userState.showPh;
      saveState();
      applyModeUI();
      renderLibrary();
    });
    $("btn-toggle-ipa").addEventListener("click", () => {
      userState.showIpa = !userState.showIpa;
      saveState();
      applyModeUI();
      renderLibrary();
    });
    $("btn-toggle-hide-vi").addEventListener("click", () => {
      userState.hideVi = !userState.hideVi;
      saveState();
      applyModeUI();
      renderLibrary();
    });
    $("btn-add-item").addEventListener("click", () => openEditModal(null));
    $("btn-load-more").addEventListener("click", () => {
      visibleLimit += PAGE_SIZE;
      renderLibrary();
    });
    document.querySelectorAll("#status-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        libStatus = chip.dataset.status;
        document.querySelectorAll("#status-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        visibleLimit = PAGE_SIZE;
        renderLibrary();
      });
    });

    // Practice subtabs
    $("btn-sub-fc").addEventListener("click", () => showPracticeSubtab("fc"));
    $("btn-sub-quiz").addEventListener("click", () => showPracticeSubtab("quiz"));
    $("btn-sub-match").addEventListener("click", () => showPracticeSubtab("match"));
    $("btn-sub-lib").addEventListener("click", () => showPracticeSubtab("lib"));

    // Flashcard
    $("fc-stage").addEventListener("change", () => initFlashcardDeck(true));
    $("fc-mode").addEventListener("change", () => initFlashcardDeck(true));
    $("fc-reverse").addEventListener("change", renderFlashcard);
    $("btn-fc-reset-filter").addEventListener("click", () => {
      $("fc-mode").value = "smart";
      $("fc-stage").value = "all";
      initFlashcardDeck(true);
    });

    const fcCard = $("fc-card");
    fcCard.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      fcCard.classList.toggle("is-flipped");
    });
    let touchX = 0;
    fcCard.addEventListener("touchstart", (e) => (touchX = e.changedTouches[0].clientX), { passive: true });
    fcCard.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 55 && fcDeck.length > 1) {
        fcIndex = dx < 0 ? (fcIndex + 1) % fcDeck.length : (fcIndex - 1 + fcDeck.length) % fcDeck.length;
        renderFlashcard();
      }
    }, { passive: true });

    $("btn-fc-flip").addEventListener("click", () => fcCard.classList.toggle("is-flipped"));
    $("btn-fc-prev").addEventListener("click", () => {
      if (!fcDeck.length) return;
      fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
      renderFlashcard();
    });
    $("btn-fc-next").addEventListener("click", () => {
      if (!fcDeck.length) return;
      fcIndex = (fcIndex + 1) % fcDeck.length;
      renderFlashcard();
    });
    $("btn-fc-speak").addEventListener("click", (e) => {
      e.stopPropagation();
      if (fcDeck.length) speakUS(Core.cleanEnglishForSpeech(fcDeck[fcIndex].en, fcDeck[fcIndex].ex), userState.speechRate);
    });
    $("btn-fc-slow").addEventListener("click", (e) => {
      e.stopPropagation();
      if (fcDeck.length) speakUS(Core.cleanEnglishForSpeech(fcDeck[fcIndex].en, fcDeck[fcIndex].ex), 0.72);
    });
    $("btn-fc-mic").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!fcDeck.length) return;
      const it = fcDeck[fcIndex];
      openSpeakModal({ text: Core.getSpeakPracticeTarget(it), ph: it.ph, ipa: it.ipa, vi: it.vi, fromLessonStep4: false });
    });
    $("btn-fc-speak-ex").addEventListener("click", (e) => {
      e.stopPropagation();
      if (fcDeck.length) speakUS(Core.cleanEnglishForSpeech(fcDeck[fcIndex].ex), userState.speechRate);
    });
    $("btn-fc-star").addEventListener("click", () => {
      if (!fcDeck.length) return;
      const id = fcDeck[fcIndex].id;
      if (userState.starred[id]) delete userState.starred[id];
      else userState.starred[id] = true;
      saveState();
      renderFlashcard();
    });
    $("btn-fc-again").addEventListener("click", () => rateCurrentFlashcard("again"));
    $("btn-fc-hard").addEventListener("click", () => rateCurrentFlashcard("hard"));
    $("btn-fc-good").addEventListener("click", () => rateCurrentFlashcard("good"));

    // Quiz & Match
    $("btn-qz-start").addEventListener("click", () => startQuiz());
    $("btn-qz-play").addEventListener("click", () => qzQuestions[qzIndex] && speakUS(qzQuestions[qzIndex].speakText, userState.speechRate));
    $("btn-qz-slow").addEventListener("click", () => qzQuestions[qzIndex] && speakUS(qzQuestions[qzIndex].speakText, 0.72));
    $("btn-qz-speak-fb").addEventListener("click", () => {
      const q = qzQuestions[qzIndex];
      if (q) speakUS(Core.cleanEnglishForSpeech(q.item.ex || q.item.en), userState.speechRate);
    });
    $("btn-qz-next").addEventListener("click", () => {
      qzIndex += 1;
      if (qzIndex >= qzQuestions.length) finishQuiz();
      else renderQuizQuestion();
    });
    $("btn-qz-retry-wrong").addEventListener("click", () => startQuiz(qzWrongItems.slice()));
    $("btn-qz-restart").addEventListener("click", () => startQuiz());

    $("mt-stage").addEventListener("change", () => startMatchGame(false));
    $("btn-mt-start").addEventListener("click", () => startMatchGame(true));
    $("btn-mt-again").addEventListener("click", () => startMatchGame(true));

    // Export / Import / Reset
    $("btn-export-md").addEventListener("click", () => {
      downloadFile("tieng-anh-tu-so-0.md", Core.exportToMarkdown(getAllItems(), DATA.stages, userState), "text/markdown;charset=utf-8");
      showToast("Đã tải xuống Sổ tay Markdown (.md)!");
    });
    $("btn-export-json").addEventListener("click", () => {
      downloadFile("tieng-anh-tu-so-0-backup.json", JSON.stringify(userState, null, 2), "application/json;charset=utf-8");
      showToast("Đã tải xuống bản sao lưu tiến độ (.json)!");
    });
    $("input-import-json").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          userState = Core.sanitizeUserState(JSON.parse(String(reader.result || "{}")));
          saveState();
          applyTheme();
          applyModeUI();
          renderProgressView();
          showToast("Khôi phục tiến độ thành công!");
        } catch {
          showToast("Tệp JSON không hợp lệ.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
    $("btn-reset-progress").addEventListener("click", () => {
      if (!window.confirm("Bạn chắc chắn muốn đặt lại toàn bộ bài học đã xong, lịch ôn và ghi chú?")) return;
      userState = Core.createEmptyUserState();
      saveState();
      applyTheme();
      applyModeUI();
      renderProgressView();
      showToast("Đã đặt lại toàn bộ tiến độ.");
    });

    // Modals
    document.querySelectorAll("[data-close]").forEach((node) => {
      node.addEventListener("click", () => closeModal(node.dataset.close));
    });
    $("btn-speak-sample").addEventListener("click", () => speakUS(speakTarget.text, userState.speechRate));
    $("btn-speak-sample-slow").addEventListener("click", () => speakUS(speakTarget.text, 0.72));
    $("btn-mic-toggle").addEventListener("click", toggleMic);

    $("edit-stage").addEventListener("change", (e) => syncEditUnitSelect(e.target.value, ""));
    $("edit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("edit-id").value.trim();
      const en = $("edit-en").value.trim();
      const vi = $("edit-vi").value.trim();
      if (!en || !vi) return;

      const fields = {
        en,
        ph: $("edit-ph").value.trim(),
        ipa: $("edit-ipa").value.trim(),
        vi,
        ex: $("edit-ex").value.trim(),
        exVi: $("edit-exvi").value.trim(),
        tip: $("edit-tip").value.trim()
      };
      const note = $("edit-note").value.trim();

      if (!id) {
        const newId = `custom_${Date.now()}`;
        userState.custom.unshift({
          id: newId,
          stage: Number($("edit-stage").value) || 0,
          unit: $("edit-unit").value || "z0_familiar",
          ...fields,
          isCustom: true
        });
        if (note) userState.notes[newId] = note;
        showToast("Đã thêm mục mới!");
      } else {
        const customIdx = userState.custom.findIndex((c) => c.id === id);
        if (customIdx >= 0) userState.custom[customIdx] = { ...userState.custom[customIdx], ...fields };
        else userState.edits[id] = fields;
        if (note) userState.notes[id] = note;
        else delete userState.notes[id];
        showToast("Đã lưu thay đổi!");
      }
      saveState();
      closeModal("modal-edit");
      renderLibrary();
    });

    $("btn-edit-delete").addEventListener("click", () => {
      const id = $("edit-id").value.trim();
      if (!id) return;
      userState.custom = userState.custom.filter((c) => c.id !== id);
      delete userState.notes[id];
      delete userState.srs[id];
      delete userState.learned[id];
      delete userState.starred[id];
      saveState();
      closeModal("modal-edit");
      showToast("Đã xóa mục tự thêm.");
      renderLibrary();
    });

    $("btn-copy-all").addEventListener("click", () => copyText($("share-url-all").value, "Đã sao chép link toàn bộ lộ trình!"));
    $("btn-copy-cur").addEventListener("click", () => copyText($("share-url-cur").value, "Đã sao chép link chặng đang xem!"));
    $("btn-native-share").addEventListener("click", async () => {
      const url = $("share-url-all").value;
      if (navigator.share) {
        try {
          await navigator.share({
            title: "Tiếng Anh Từ Số 0 — Cầm Tay Chỉ Việc",
            text: "Học tiếng Anh từ con số 0 tuyệt đối cho người chưa biết gì (bài ngắn 5 phút, tự ghép câu 3 chạm, đọc tách từng từ, 14 hội thoại thực tế):",
            url
          });
        } catch {
          /* cancelled */
        }
      } else {
        copyText(url, "Đã sao chép link chia sẻ!");
      }
    });
  }

  // ==================== BOOTSTRAP ====================
  populateStageSelect($("fc-stage"), true);
  populateStageSelect($("qz-stage"), true);
  populateStageSelect($("mt-stage"), true);
  applyTheme();
  applyModeUI();
  parseDeepLink();
  wireEvents();
  switchView(currentView);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
