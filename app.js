/* Tiếng Anh Mỹ Từ Số 0 — Zero-XSS Mobile-First App Controller */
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

  let currentView = "roadmap";
  let activeStage = 0; // 0..5 or "all"
  let activeUnit = "all";
  let activeStatus = "all";
  let searchQuery = "";
  let visibleLimit = PAGE_SIZE;

  // Roleplay state
  let rpStageFilter = "all";
  let activeRpId = DATA.roleplays[0] ? DATA.roleplays[0].id : "";
  let rpPracticeMode = false;
  let rpPlaying = false;
  let rpPlayToken = 0;

  // Flashcard state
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
  let speakTarget = { text: "", ipa: "", ph: "", vi: "" };

  // Toast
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

  function getStageMeta(stageId) {
    return DATA.stages.find((s) => s.id === stageId) || null;
  }

  function getUnitMeta(unitId) {
    for (const s of DATA.stages) {
      for (const u of s.units) {
        if (u.id === unitId) return { ...u, stage: s.id, stageTitle: s.shortTitle };
      }
    }
    return { id: unitId, title: unitId, stage: 1, stageTitle: "Chặng 1" };
  }

  // ==================== AMERICAN ENGLISH TTS (en-US) ====================
  function pickUsVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const usVoices = voices.filter((v) => /^en[-_]US$/i.test(v.lang));
    const preferredNames = /google us english|samantha|ava|allison|aria|jenny|guy|alex|natural|enhanced/i;
    return (
      usVoices.find((v) => preferredNames.test(v.name)) ||
      usVoices[0] ||
      voices.find((v) => /^en/i.test(v.lang)) ||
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
    rpPlayToken += 1;
    updateRpPlayBtn();
    document.querySelectorAll(".rp-bubble.is-speaking").forEach((n) => n.classList.remove("is-speaking"));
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
      utter.lang = "en-US";
      const voice = cachedUsVoice || pickUsVoice();
      if (voice) utter.voice = voice;
      utter.rate = rateOverride || userState.speechRate || 1.0;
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

  // ==================== THEME & SPEED ====================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", userState.theme);
    $("btn-theme").textContent = userState.theme === "dark" ? "☀" : "🌙";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", userState.theme === "dark" ? "#020617" : "#f8fafc");
  }

  function applySpeedButtons() {
    const label = userState.speechRate === 0.72 ? "🐢 0.72×" : "🔊 1.0×";
    $("btn-speed").textContent = label;
    $("btn-rp-speed").textContent = label;
  }

  function applyToggleButtons() {
    const phBtn = $("btn-toggle-ph");
    phBtn.textContent = userState.showPh ? "🇻🇳 Mẹo đọc Việt: Bật" : "🇻🇳 Mẹo đọc Việt: Tắt";
    phBtn.classList.toggle("is-on", userState.showPh);

    const rpPh = $("btn-rp-ph");
    rpPh.classList.toggle("is-on", userState.showPh);

    const hideBtn = $("btn-toggle-hide-vi");
    hideBtn.textContent = userState.hideVi ? "👁 Ẩn nghĩa: Bật" : "👁 Ẩn nghĩa: Tắt";
    hideBtn.classList.toggle("is-on", userState.hideVi);
  }

  // ==================== VIEW SWITCHING ====================
  function switchView(viewName) {
    stopAllAudio();
    stopMic();
    currentView = viewName;

    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${viewName}`));
    document.querySelectorAll(".nav-tab, .bnav-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.view === viewName);
    });

    if (viewName === "roadmap") renderRoadmap();
    if (viewName === "roleplay") renderRoleplayView();
    if (viewName === "flashcard") initFlashcardDeck(false);
    if (viewName === "quiz") {
      updateMatchBestDisplay();
      if (!mtTiles.length) startMatchGame(false);
    }
    if (viewName === "progress") renderProgressView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== HEADER KPI & DUE BANNER ====================
  function updateHeaderStats() {
    const items = getAllItems();
    const prog = Core.computeProgress(items, DATA.stages, userState);

    $("header-sub").textContent = `Lộ trình Số 0 → C1 · ${items.length} mục · ${DATA.roleplays.length} hội thoại Mỹ`;
    $("kpi-learned").textContent = `${prog.learned}/${prog.total}`;
    $("kpi-due").textContent = String(prog.due);
    $("kpi-mastered").textContent = String(prog.mastered);
    $("kpi-streak").textContent = `${userState.streak.count} 🔥`;

    const banner = $("due-banner");
    if (prog.due > 0) {
      $("due-banner-title").textContent = `⏰ Có ${prog.due} mục đến hạn kiểm tra lại hôm nay!`;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
    return prog;
  }

  // ==================== VIEW 1: ROADMAP ====================
  function renderRoadmap() {
    const items = getAllItems();
    const prog = updateHeaderStats();

    // 1. Stage stepper
    const stepper = $("stage-stepper");
    stepper.textContent = "";

    const allBtn = el("button", `stage-pill${activeStage === "all" ? " is-active" : ""}`);
    allBtn.type = "button";
    allBtn.append(el("strong", "", "Tất cả 6 chặng"), el("small", "", `${prog.learned}/${prog.total} mục`));
    allBtn.addEventListener("click", () => {
      activeStage = "all";
      activeUnit = "all";
      visibleLimit = PAGE_SIZE;
      renderRoadmap();
    });
    stepper.append(allBtn);

    for (const s of DATA.stages) {
      const st = prog.byStage[s.id] || { learned: 0, total: s.count, due: 0 };
      const btn = el("button", `stage-pill${activeStage === s.id ? " is-active" : ""}`);
      btn.type = "button";
      const dueTxt = st.due > 0 ? ` · ⏰${st.due}` : "";
      btn.append(el("strong", "", s.shortTitle), el("small", "", `${st.learned}/${st.total}${dueTxt}`));
      btn.addEventListener("click", () => {
        activeStage = s.id;
        activeUnit = "all";
        visibleLimit = PAGE_SIZE;
        renderRoadmap();
      });
      stepper.append(btn);
    }

    // 2. Stage goal & Unit pills
    const unitWrap = $("unit-pills");
    unitWrap.textContent = "";

    if (activeStage === "all") {
      $("stage-cefr-badge").textContent = "0 → C1";
      $("stage-title").textContent = "Toàn bộ lộ trình Tiếng Anh Mỹ Từ Số 0";
      $("stage-stat").textContent = `${prog.learned}/${prog.total} đã học (${prog.pct}%)`;
      $("stage-goal-desc").textContent =
        "Chọn từng chặng từ Chặng 0 (Phát âm Mỹ) đến Chặng 5 (Bản xứ C1) để học theo thứ tự, hoặc tìm nhanh bất kỳ câu giao tiếp nào.";
    } else {
      const meta = getStageMeta(activeStage);
      const st = prog.byStage[activeStage] || { learned: 0, total: 0 };
      $("stage-cefr-badge").textContent = meta.cefr;
      $("stage-title").textContent = meta.title;
      $("stage-stat").textContent = `${st.learned}/${st.total} đã học`;
      $("stage-goal-desc").textContent = meta.goal;

      const allUnitChip = el("button", `chip${activeUnit === "all" ? " is-active" : ""}`, `Tất cả chủ điểm (${st.total})`);
      allUnitChip.type = "button";
      allUnitChip.addEventListener("click", () => {
        activeUnit = "all";
        visibleLimit = PAGE_SIZE;
        renderRoadmap();
      });
      unitWrap.append(allUnitChip);

      for (const u of meta.units) {
        const uStat = prog.byUnit[u.id] || { total: u.count, learned: 0 };
        const chip = el("button", `chip${activeUnit === u.id ? " is-active" : ""}`, `${u.title} (${uStat.learned}/${uStat.total})`);
        chip.type = "button";
        chip.addEventListener("click", () => {
          activeUnit = u.id;
          visibleLimit = PAGE_SIZE;
          renderRoadmap();
        });
        unitWrap.append(chip);
      }
    }

    // 3. Filter & Render cards
    const filtered = Core.filterItems(items, {
      stage: activeStage,
      unit: activeUnit,
      status: activeStatus,
      query: searchQuery
    }, userState);

    $("list-count").textContent = `Hiển thị ${Math.min(visibleLimit, filtered.length)} / ${filtered.length} mục`;

    const list = $("cards-list");
    list.textContent = "";

    if (!filtered.length) {
      const empty = el("div", "glass-card empty-box");
      empty.append(el("p", "muted", "Không tìm thấy mục nào khớp với bộ lọc hiện tại."));
      const resetBtn = el("button", "btn btn-amber btn-sm", "Xóa bộ lọc");
      resetBtn.type = "button";
      resetBtn.addEventListener("click", () => {
        activeStatus = "all";
        searchQuery = "";
        $("search-input").value = "";
        $("btn-clear-search").classList.add("hidden");
        document.querySelectorAll("#status-chips .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.status === "all"));
        renderRoadmap();
      });
      empty.append(resetBtn);
      list.append(empty);
      $("btn-load-more").classList.add("hidden");
      return;
    }

    const slice = filtered.slice(0, visibleLimit);
    const frag = document.createDocumentFragment();
    for (const item of slice) {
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
      info.status === "mastered"
        ? "pill-green"
        : info.isDue
          ? "pill-amber"
          : info.status === "learning"
            ? "pill-sky"
            : "pill-slate";
    head.append(el("span", `pill ${srsPillCls}`, info.label));
    card.append(head);

    card.append(el("div", "card-en", item.en));
    if (item.ipa) card.append(el("div", "ipa-text", item.ipa));
    if (userState.showPh && item.ph) {
      card.append(el("div", "ph-text", `Mẹo đọc: ${item.ph}`));
    }

    // Meaning (maskable)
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

    // Example
    if (item.ex) {
      const exBox = el("div", "card-ex");
      const exHead = el("div", "ex-head");
      exHead.append(el("strong", "", item.ex));
      const exSpeak = el("button", "mini-speak", "🔊");
      exSpeak.type = "button";
      exSpeak.title = "Nghe câu ví dụ giọng Mỹ";
      exSpeak.setAttribute("aria-label", "Nghe câu ví dụ");
      exSpeak.addEventListener("click", () => speakUS(Core.cleanEnglishForSpeech(item.ex)));
      exHead.append(exSpeak);
      exBox.append(exHead);
      if (item.exVi) exBox.append(el("div", "muted-small", item.exVi));
      card.append(exBox);
    }

    if (item.tip) {
      card.append(el("p", "tip-box", `💡 Mẹo Mỹ: ${item.tip}`));
    }
    if (userState.notes[item.id]) {
      card.append(el("p", "note-box", `📝 Ghi chú: ${userState.notes[item.id]}`));
    }

    // Actions
    const actions = el("div", "card-actions");

    const btnSpeak = el("button", "act-btn is-speak", "🔊 Mỹ");
    btnSpeak.type = "button";
    btnSpeak.addEventListener("click", () => speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), 1.0));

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
        vi: target === item.ex ? item.exVi || item.vi : item.vi
      });
    });

    const isDone = info.status === "learning" || info.status === "mastered";
    const btnDone = el(
      "button",
      `act-btn${isDone ? " is-done" : ""}`,
      info.isDue ? "✓ Đã ôn" : isDone ? "✓ Đang nhớ" : "✓ Đã học"
    );
    btnDone.type = "button";
    btnDone.addEventListener("click", () => {
      const rec = Core.recordReview(userState, item.id, "good");
      saveState();
      const nextDays = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      showToast(`Đã lưu SRS! Hẹn kiểm tra lại sau ${nextDays} ngày.`);
      renderRoadmap();
    });

    const isStar = Boolean(userState.starred[item.id]);
    const btnStar = el("button", `act-btn${isStar ? " is-star" : ""}`, isStar ? "★" : "☆");
    btnStar.type = "button";
    btnStar.setAttribute("aria-label", "Đánh dấu sao");
    btnStar.addEventListener("click", () => {
      if (userState.starred[item.id]) delete userState.starred[item.id];
      else userState.starred[item.id] = true;
      saveState();
      renderRoadmap();
    });

    const btnEdit = el("button", "act-btn", "✎ Sửa");
    btnEdit.type = "button";
    btnEdit.addEventListener("click", () => openEditModal(item));

    actions.append(btnSpeak, btnSlow, btnMic, btnDone, btnStar, btnEdit);
    card.append(actions);
    return card;
  }

  // ==================== VIEW 2: ROLEPLAY STUDIO ====================
  function updateRpPlayBtn() {
    const btn = $("btn-rp-play-all");
    if (!btn) return;
    btn.textContent = rpPlaying ? "⏹ Dừng nghe" : "▶ Nghe cả đoạn";
  }

  function renderRoleplayView() {
    const pillWrap = $("rp-stage-pills");
    pillWrap.textContent = "";

    const stageOpts = [
      { id: "all", label: `Tất cả (${DATA.roleplays.length})` },
      { id: 1, label: "Chặng 1 · A1" },
      { id: 2, label: "Chặng 2 · A2" },
      { id: 3, label: "Chặng 3 · B1" },
      { id: 4, label: "Chặng 4 · B2" },
      { id: 5, label: "Chặng 5 · C1" }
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
      tile.append(el("span", "", `${rp.level} · ${rp.turns.length} lượt`), el("strong", "", rp.title));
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
    $("btn-rp-practice").textContent = rpPracticeMode ? "🎭 Đóng vai: Đang ẩn vai B" : "🎭 Đóng vai (Ẩn chữ vai B)";
    updateRpPlayBtn();

    const chat = $("rp-turns");
    chat.textContent = "";
    active.turns.forEach((turn, idx) => {
      const bubble = el("div", `rp-bubble spk-${turn.spk}`);
      bubble.dataset.turnIdx = String(idx);

      const bHead = el("div", "rp-bubble-head");
      bHead.append(
        el("strong", "muted-small", turn.spk === "A" ? `🇺🇸 ${active.roleA}` : `🗣 ${active.roleB}`),
        el("span", "muted-small", `#${idx + 1}`)
      );
      bubble.append(bHead);

      const shouldHide = rpPracticeMode && turn.spk === "B";
      const contentWrap = el("div", "rp-content-wrap");

      const enLine = el("div", "rp-en", turn.en);
      const ipaLine = el("div", "ipa-text", turn.ipa);
      const phLine = userState.showPh ? el("div", "ph-text", `Đọc: ${turn.ph}`) : null;

      if (shouldHide) {
        const veil = el("div", "rp-veil", `🎯 Vai của bạn — Hãy nói tiếng Anh cho ý: "${turn.vi}" (Chạm để xem đáp án mẫu)`);
        const hiddenAnswer = el("div", "hidden");
        hiddenAnswer.append(enLine, ipaLine);
        if (phLine) hiddenAnswer.append(phLine);
        veil.addEventListener("click", () => {
          veil.classList.add("hidden");
          hiddenAnswer.classList.remove("hidden");
        });
        contentWrap.append(veil, hiddenAnswer);
      } else {
        contentWrap.append(enLine, ipaLine);
        if (phLine) contentWrap.append(phLine);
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

      const btnMic = el("button", "act-btn is-mic", turn.spk === "B" ? "🎤 Nói vai của bạn" : "🎤 Nhại theo");
      btnMic.type = "button";
      btnMic.addEventListener("click", () => {
        stopAllAudio();
        openSpeakModal({ text: turn.en, ipa: turn.ipa, ph: turn.ph, vi: turn.vi });
      });

      acts.append(btnListen, btnMic);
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
    const token = ++rpPlayToken;
    updateRpPlayBtn();

    const speakTurn = (idx) => {
      if (!rpPlaying || token !== rpPlayToken) return;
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
        if (!rpPlaying || token !== rpPlayToken) return;
        setTimeout(() => speakTurn(idx + 1), 350);
      });
    };
    speakTurn(0);
  }

  // ==================== VIEW 3: FLASHCARD 3D ====================
  function populateStageSelect(selectEl, includeAll) {
    selectEl.textContent = "";
    if (includeAll) {
      const opt = el("option", "", "Tất cả 6 chặng (0 → C1)");
      opt.value = "all";
      selectEl.append(opt);
    }
    for (const s of DATA.stages) {
      const opt = el("option", "", `${s.shortTitle} · ${s.title.split("·").pop().trim()}`);
      opt.value = String(s.id);
      selectEl.append(opt);
    }
  }

  function initFlashcardDeck(resetIdx) {
    const items = getAllItems();
    const stageVal = $("fc-stage").value;
    const mode = $("fc-mode").value;

    let pool = items.filter((it) => stageVal === "all" || it.stage === Number(stageVal));
    if (mode === "smart") {
      fcDeck = Core.pickDailyDeck(pool, userState, 0);
    } else if (mode === "due") {
      fcDeck = Core.filterItems(pool, { status: "due" }, userState);
    } else if (mode === "new") {
      fcDeck = Core.filterItems(pool, { status: "new" }, userState);
    } else if (mode === "starred") {
      fcDeck = Core.filterItems(pool, { status: "starred" }, userState);
    } else {
      fcDeck = pool;
    }

    if (resetIdx || fcIndex >= fcDeck.length) fcIndex = 0;
    renderFlashcard();
  }

  function renderFlashcard() {
    const wrap = $("fc-stage-wrap");
    const empty = $("fc-empty");

    if (!fcDeck.length) {
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      const mode = $("fc-mode").value;
      $("fc-empty-msg").textContent =
        mode === "due"
          ? "🎉 Tuyệt vời! Không còn thẻ nào đến hạn ôn trong chặng này."
          : "Không có thẻ nào khớp với bộ lọc hiện tại.";
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");

    const item = fcDeck[fcIndex];
    const info = Core.getSrsInfo(userState, item.id);
    const rev = $("fc-reverse").checked;
    const cardEl = $("fc-card");
    cardEl.classList.remove("is-flipped");

    $("fc-progress").textContent = `${fcIndex + 1} / ${fcDeck.length}`;
    $("fc-srs-badge").textContent = info.label;
    $("btn-fc-star").textContent = userState.starred[item.id] ? "★" : "☆";

    const unitMeta = getUnitMeta(item.unit);
    $("fc-front-tag").textContent = `${unitMeta.stageTitle} · ${unitMeta.title}`;

    if (rev) {
      $("fc-front-main").textContent = item.vi;
      $("fc-front-ipa").textContent = "Hãy tự nói câu tiếng Anh Mỹ tương ứng!";
      $("fc-front-ph").textContent = "";
      $("fc-back-vi").textContent = `${item.en}  ${item.ipa ? `(${item.ipa})` : ""}`;
    } else {
      $("fc-front-main").textContent = item.en;
      $("fc-front-ipa").textContent = item.ipa || "";
      $("fc-front-ph").textContent = userState.showPh && item.ph ? `Mẹo đọc: ${item.ph}` : "";
      $("fc-back-vi").textContent = item.vi;
    }

    $("fc-back-ex").textContent = item.ex || "";
    $("fc-back-exvi").textContent = item.exVi || "";
    $("fc-back-tip").textContent = item.tip ? `💡 Mẹo Mỹ: ${item.tip}` : "";

    const noteEl = $("fc-back-note");
    if (userState.notes[item.id]) {
      noteEl.textContent = `📝 Ghi chú: ${userState.notes[item.id]}`;
      noteEl.classList.remove("hidden");
    } else {
      noteEl.classList.add("hidden");
    }

    const nextGoodDays = Core.previewNextDays(userState.srs[item.id], "good");
    $("fc-good-days").textContent = `Hẹn ${nextGoodDays} ngày`;

    if ($("fc-autospeak").checked && !rev && currentView === "flashcard") {
      speakUS(Core.cleanEnglishForSpeech(item.en, item.ex), userState.speechRate);
    }
  }

  function rateCurrentFlashcard(quality) {
    if (!fcDeck.length) return;
    const item = fcDeck[fcIndex];
    const rec = Core.recordReview(userState, item.id, quality);
    saveState();
    updateHeaderStats();

    if (quality === "again") {
      showToast("Đã đặt lặp lại — thẻ sẽ quay lại ngay!");
      if (fcDeck.length > 1) {
        const [moved] = fcDeck.splice(fcIndex, 1);
        fcDeck.splice(Math.min(fcDeck.length, fcIndex + 2), 0, moved);
      }
    } else {
      const days = Core.SRS_INTERVALS[Math.max(0, rec.level - 1)];
      showToast(`Tuyệt vời! Hẹn kiểm tra lại sau ${days} ngày.`);
      fcIndex = (fcIndex + 1) % fcDeck.length;
    }
    renderFlashcard();
  }

  // ==================== VIEW 4A: QUIZ (LISTENING + MEANING) ====================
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
      if (dueOnly) {
        pool = Core.filterItems(pool, { status: "due" }, userState);
      }
    }

    if (pool.length < 2) {
      showToast(dueOnly ? "Chặng này hiện không đủ mục đến hạn ôn — hãy bỏ chọn lọc đến hạn!" : "Cần ít nhất 2 mục để tạo đề.");
      return;
    }

    qzQuestions = Core.buildQuizQuestions(pool, allItems, { count, direction: dir });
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
      $("qz-prompt-text").textContent = "🎧 Nghe giọng Mỹ và chọn nghĩa đúng";
      $("qz-prompt-sub").textContent = "Nhấn nút loa bên trên để nghe lại bất kỳ lúc nào";
      speakUS(q.speakText, userState.speechRate);
    } else if (q.direction === "en2vi") {
      listenBox.classList.remove("hidden");
      $("qz-prompt-text").textContent = q.prompt;
      $("qz-prompt-sub").textContent = q.item.ipa || "";
      speakUS(q.speakText, userState.speechRate);
    } else {
      listenBox.classList.add("hidden");
      $("qz-prompt-text").textContent = q.prompt;
      $("qz-prompt-sub").textContent = "Chọn câu tiếng Anh Mỹ tương ứng";
    }

    const choicesBox = $("qz-choices");
    choicesBox.textContent = "";
    q.choices.forEach((ch) => {
      const btn = el("button", "qz-choice");
      btn.type = "button";
      btn.append(el("span", "", ch.label));
      if (ch.sub) btn.append(el("small", "ipa-text", ch.sub));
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
      $("qz-fb-title").textContent = `✅ Chính xác! (${q.item.en} — hẹn ôn lại sau ${nextDays} ngày)`;
    } else {
      btn.classList.add("is-wrong");
      qzWrongItems.push(q.item);
      Core.recordReview(userState, q.item.id, "again");
      $("qz-fb-title").textContent = `❌ Chưa đúng! Đáp án: ${q.item.en} = ${q.item.vi}`;
    }

    saveState();
    updateHeaderStats();
    $("qz-score").textContent = `Đúng: ${qzScore}`;
    $("qz-fb-detail").textContent = `${q.item.ipa ? q.item.ipa + " · " : ""}${q.item.ex ? "VD: " + q.item.ex : ""}`;
    $("btn-qz-next").textContent = qzIndex + 1 >= qzQuestions.length ? "Xem kết quả →" : "Câu tiếp theo →";
    $("qz-feedback").classList.remove("hidden");

    if (q.direction === "listen2vi") {
      $("qz-prompt-text").textContent = q.item.en;
      $("qz-prompt-sub").textContent = q.item.ipa || "";
    }
  }

  function finishQuiz() {
    $("qz-active").classList.add("hidden");
    $("qz-summary").classList.remove("hidden");
    const pct = Math.round((qzScore / qzQuestions.length) * 100);
    $("qz-final-score").textContent = `${qzScore} / ${qzQuestions.length} (${pct}%)`;
    $("qz-final-msg").textContent =
      pct >= 90
        ? "Xuất sắc! Phản xạ tiếng Anh Mỹ của bạn lên trình rõ rệt!"
        : pct >= 70
          ? "Rất tốt! Hãy ôn nhanh lại các câu sai để nhớ sâu hơn."
          : "Khởi đầu tốt rồi! Luyện nghe chậm 0.72× và làm lại câu sai nhé.";

    const retryBtn = $("btn-qz-retry-wrong");
    if (qzWrongItems.length > 0) {
      retryBtn.textContent = `Ôn lại ${qzWrongItems.length} câu sai`;
      retryBtn.classList.remove("hidden");
    } else {
      retryBtn.classList.add("hidden");
    }
  }

  // ==================== VIEW 4B: TIMED MATCH GAME ====================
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
      btn.dataset.key = tile.key;
      btn.append(el("span", "", tile.text));
      if (tile.sub) btn.append(el("small", "ipa-text", tile.sub));
      btn.addEventListener("click", () => handleMatchClick(btn, tile));
      grid.append(btn);
    });

    if (autoStartTimer) {
      startMatchTicker();
    }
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

    if (tile.side === "en") {
      speakUS(Core.cleanEnglishForSpeech(tile.text), userState.speechRate);
    }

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
        $("mt-done-msg").textContent = isRecord
          ? "🏆 KỶ LỤC MỚI! Phản xạ nhận diện tiếng Anh Mỹ quá nhanh!"
          : `Kỷ lục hiện tại: ${(oldBest / 1000).toFixed(1)}s. Thử lại để vượt qua nhé!`;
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
    const items = getAllItems();
    const prog = updateHeaderStats();
    const newCount = Math.max(0, prog.total - prog.learned - prog.due);
    const learningCount = Math.max(0, prog.learned - prog.mastered);

    $("prog-overall-label").textContent = `${prog.learned} / ${prog.total} mục đã học (${prog.pct}%)`;
    $("prog-streak-text").textContent = `Chuỗi ${userState.streak.count} ngày 🔥`;
    $("prog-overall-bar").style.width = `${prog.pct}%`;
    $("prog-mastered").textContent = String(prog.mastered);
    $("prog-learning").textContent = String(learningCount);
    $("prog-due").textContent = String(prog.due);
    $("prog-new").textContent = String(newCount);

    const wrap = $("progress-stages");
    wrap.textContent = "";
    for (const s of DATA.stages) {
      const st = prog.byStage[s.id] || { total: s.count, learned: 0, due: 0, mastered: 0 };
      const pct = st.total ? Math.round((st.learned / st.total) * 100) : 0;

      const card = el("div", "prog-stage-card");
      const top = el("div", "prog-stage-top");
      top.append(el("strong", "", `${s.title} (${s.cefr})`), el("span", "pill pill-amber", `${pct}%`));
      card.append(top);
      card.append(el("div", "muted-small", `Đã học: ${st.learned}/${st.total} · Thuộc sâu: ${st.mastered} · Đến hạn: ${st.due}`));

      const bar = el("div", "progress-bar");
      const fill = el("div", "progress-fill");
      fill.style.width = `${pct}%`;
      bar.append(fill);
      card.append(bar);

      const acts = el("div", "prog-stage-actions");
      const bLearn = el("button", "btn btn-ghost btn-sm", "Học chặng này");
      bLearn.type = "button";
      bLearn.addEventListener("click", () => {
        activeStage = s.id;
        activeUnit = "all";
        switchView("roadmap");
      });

      const bQuiz = el("button", "btn btn-sky btn-sm", "🎧 Kiểm tra nghe");
      bQuiz.type = "button";
      bQuiz.addEventListener("click", () => {
        $("qz-stage").value = String(s.id);
        $("qz-dir").value = "listen2vi";
        $("qz-due-only").checked = false;
        switchView("quiz");
        showQuizSubtab("quiz");
        startQuiz();
      });

      acts.append(bLearn, bQuiz);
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
    $("speak-ipa").textContent = payload.ipa || "";
    $("speak-ph").textContent = userState.showPh && payload.ph ? `Mẹo đọc: ${payload.ph}` : "";
    $("speak-vi").textContent = payload.vi ? `Nghĩa: ${payload.vi}` : "";
    $("speak-result").classList.add("hidden");

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      $("speak-status").textContent =
        "Trình duyệt này chưa hỗ trợ nhận diện mic (Web Speech API). Hãy mở bằng Chrome/Safari hoặc bấm Nghe mẫu để nhại theo (Shadowing)!";
      $("btn-mic-toggle").disabled = true;
    } else {
      $("speak-status").textContent = "Nhấn nút Mic bên trên và đọc to câu tiếng Anh Mỹ.";
      $("btn-mic-toggle").disabled = false;
    }

    $("modal-speak").classList.remove("hidden");
  }

  function stopMic() {
    isListening = false;
    const btn = $("btn-mic-toggle");
    if (btn) {
      btn.classList.remove("is-listening");
      btn.textContent = "🎤 Bắt đầu nói";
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
      $("speak-status").textContent = "Đang thu âm giọng tiếng Anh Mỹ (en-US)...";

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
          res.score >= 85
            ? "🔥 Phát âm cực chuẩn Mỹ! Bạn có thể chuyển sang câu tiếp theo."
            : res.score >= 60
              ? "👍 Khá tốt rồi! Chú ý đọc rõ các từ màu đỏ rồi thử nói lại 1 lần nữa."
              : "💡 Bấm '🐢 Nghe chậm (0.72×)' rồi nhại chậm từng cụm từ trước nhé!";
        $("speak-result").classList.remove("hidden");
        $("speak-status").textContent = "Nhấn Mic để nói lại lần nữa bất cứ lúc nào.";
      };

      recognition.onerror = (e) => {
        const msg =
          e.error === "not-allowed"
            ? "Bạn chưa cấp quyền Micro cho trình duyệt. Hãy bật quyền Micro trong cài đặt trang web."
            : e.error === "no-speech"
              ? "Chưa nghe thấy tiếng nói — hãy ghé gần micro và thử lại!"
              : `Lỗi thu âm (${e.error}). Hãy thử lại bằng Chrome trên điện thoại.`;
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
    $("edit-modal-title").textContent = isNew ? "+ Thêm từ / câu tiếng Anh Mỹ mới" : "✎ Chỉnh sửa & Ghi chú cá nhân";
    $("edit-id").value = isNew ? "" : item.id;

    populateStageSelect($("edit-stage"), false);
    const st = isNew ? (activeStage === "all" ? 1 : activeStage) : item.stage;
    $("edit-stage").value = String(st);
    syncEditUnitSelect(st, isNew ? (activeUnit === "all" ? "" : activeUnit) : item.unit);
    $("edit-stage-row").classList.toggle("hidden", !isNew);

    $("edit-en").value = isNew ? "" : item.en || "";
    $("edit-ipa").value = isNew ? "" : item.ipa || "";
    $("edit-ph").value = isNew ? "" : item.ph || "";
    $("edit-vi").value = isNew ? "" : item.vi || "";
    $("edit-ex").value = isNew ? "" : item.ex || "";
    $("edit-exvi").value = isNew ? "" : item.exVi || "";
    $("edit-tip").value = isNew ? "" : item.tip || "";
    $("edit-note").value = isNew ? "" : userState.notes[item.id] || "";

    const delBtn = $("btn-edit-delete");
    delBtn.classList.toggle("hidden", !item || !item.isCustom);
    $("modal-edit").classList.remove("hidden");
  }

  // ==================== MODAL 3: SHARE ====================
  function openShareModal() {
    const baseUrl = window.location.origin + window.location.pathname;
    const params = new URLSearchParams();
    if (activeStage !== "all") params.set("stage", String(activeStage));
    if (activeUnit !== "all") params.set("unit", activeUnit);
    const curUrl = params.toString() ? `${baseUrl}?${params.toString()}` : baseUrl;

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

  function showQuizSubtab(which) {
    stopMatchTimer();
    const isQuiz = which === "quiz";
    $("btn-sub-quiz").classList.toggle("is-active", isQuiz);
    $("btn-sub-match").classList.toggle("is-active", !isQuiz);
    $("quiz-pane").classList.toggle("hidden", !isQuiz);
    $("match-pane").classList.toggle("hidden", isQuiz);
    if (!isQuiz) {
      updateMatchBestDisplay();
      if (!mtTiles.length) startMatchGame(false);
    }
  }

  // ==================== INIT & EVENT WIRING ====================
  function parseDeepLink() {
    try {
      const p = new URLSearchParams(window.location.search);
      const st = p.get("stage");
      const un = p.get("unit");
      const vw = p.get("view");
      if (st === "all") activeStage = "all";
      else if (st !== null && /^[0-5]$/.test(st)) activeStage = Number(st);
      if (un && DATA.stages.some((s) => s.units.some((u) => u.id === un))) {
        activeUnit = un;
        activeStage = getUnitMeta(un).stage;
      }
      if (vw && ["roadmap", "roleplay", "flashcard", "quiz", "progress"].includes(vw)) {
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
    $("btn-speed").addEventListener("click", () => {
      userState.speechRate = userState.speechRate === 1.0 ? 0.72 : 1.0;
      saveState();
      applySpeedButtons();
      showToast(userState.speechRate === 0.72 ? "Đã chuyển giọng Mỹ chậm (0.72×)" : "Đã chuyển giọng Mỹ chuẩn (1.0×)");
    });
    $("btn-share").addEventListener("click", openShareModal);
    $("btn-open-share2").addEventListener("click", openShareModal);

    // Navigation
    document.querySelectorAll(".nav-tab, .bnav-btn").forEach((b) => {
      b.addEventListener("click", () => switchView(b.dataset.view));
    });

    // Due banner quick launch
    $("btn-review-due-fc").addEventListener("click", () => {
      $("fc-stage").value = "all";
      $("fc-mode").value = "due";
      switchView("flashcard");
    });
    $("btn-review-due-qz").addEventListener("click", () => {
      $("qz-stage").value = "all";
      $("qz-dir").value = "listen2vi";
      $("qz-due-only").checked = true;
      switchView("quiz");
      showQuizSubtab("quiz");
      startQuiz();
    });

    // Roadmap controls
    $("search-input").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      $("btn-clear-search").classList.toggle("hidden", !searchQuery);
      visibleLimit = PAGE_SIZE;
      renderRoadmap();
    });
    $("btn-clear-search").addEventListener("click", () => {
      searchQuery = "";
      $("search-input").value = "";
      $("btn-clear-search").classList.add("hidden");
      renderRoadmap();
    });
    $("btn-toggle-ph").addEventListener("click", () => {
      userState.showPh = !userState.showPh;
      saveState();
      applyToggleButtons();
      renderRoadmap();
    });
    $("btn-toggle-hide-vi").addEventListener("click", () => {
      userState.hideVi = !userState.hideVi;
      saveState();
      applyToggleButtons();
      renderRoadmap();
    });
    $("btn-add-item").addEventListener("click", () => openEditModal(null));
    $("btn-load-more").addEventListener("click", () => {
      visibleLimit += PAGE_SIZE;
      renderRoadmap();
    });

    document.querySelectorAll("#status-chips .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        activeStatus = chip.dataset.status;
        document.querySelectorAll("#status-chips .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        visibleLimit = PAGE_SIZE;
        renderRoadmap();
      });
    });

    // Roleplay controls
    $("btn-rp-play-all").addEventListener("click", playFullRoleplay);
    $("btn-rp-practice").addEventListener("click", () => {
      rpPracticeMode = !rpPracticeMode;
      renderRoleplayView();
    });
    $("btn-rp-ph").addEventListener("click", () => {
      userState.showPh = !userState.showPh;
      saveState();
      applyToggleButtons();
      renderRoleplayView();
    });
    $("btn-rp-speed").addEventListener("click", () => {
      userState.speechRate = userState.speechRate === 1.0 ? 0.72 : 1.0;
      saveState();
      applySpeedButtons();
    });

    // Flashcard controls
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
    fcCard.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        fcCard.classList.toggle("is-flipped");
      }
    });

    let touchX = 0;
    fcCard.addEventListener("touchstart", (e) => {
      touchX = e.changedTouches[0].clientX;
    }, { passive: true });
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
      if (!fcDeck.length) return;
      const it = fcDeck[fcIndex];
      speakUS(Core.cleanEnglishForSpeech(it.en, it.ex), 1.0);
    });
    $("btn-fc-slow").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!fcDeck.length) return;
      const it = fcDeck[fcIndex];
      speakUS(Core.cleanEnglishForSpeech(it.en, it.ex), 0.72);
    });
    $("btn-fc-mic").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!fcDeck.length) return;
      const it = fcDeck[fcIndex];
      const target = Core.getSpeakPracticeTarget(it);
      openSpeakModal({ text: target, ipa: it.ipa, ph: it.ph, vi: it.vi });
    });
    $("btn-fc-speak-ex").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!fcDeck.length) return;
      speakUS(Core.cleanEnglishForSpeech(fcDeck[fcIndex].ex), userState.speechRate);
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

    // Quiz & Match controls
    $("btn-sub-quiz").addEventListener("click", () => showQuizSubtab("quiz"));
    $("btn-sub-match").addEventListener("click", () => showQuizSubtab("match"));
    $("btn-qz-start").addEventListener("click", () => startQuiz());
    $("btn-qz-play").addEventListener("click", () => {
      if (qzQuestions[qzIndex]) speakUS(qzQuestions[qzIndex].speakText, 1.0);
    });
    $("btn-qz-slow").addEventListener("click", () => {
      if (qzQuestions[qzIndex]) speakUS(qzQuestions[qzIndex].speakText, 0.72);
    });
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

    // Progress & Export/Import
    $("btn-export-md").addEventListener("click", () => {
      const md = Core.exportToMarkdown(getAllItems(), DATA.stages, userState);
      downloadFile("tieng-anh-my-tu-so-0.md", md, "text/markdown;charset=utf-8");
      showToast("Đã tải xuống Sổ tay Markdown (.md)!");
    });
    $("btn-export-json").addEventListener("click", () => {
      downloadFile(
        "tieng-anh-my-backup.json",
        JSON.stringify(userState, null, 2),
        "application/json;charset=utf-8"
      );
      showToast("Đã tải xuống bản sao lưu tiến độ (.json)!");
    });
    $("input-import-json").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || "{}"));
          userState = Core.sanitizeUserState(parsed);
          saveState();
          applyTheme();
          applySpeedButtons();
          applyToggleButtons();
          renderProgressView();
          showToast("Khôi phục tiến độ thành công!");
        } catch {
          showToast("Tệp JSON không hợp lệ — không thể khôi phục.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
    $("btn-reset-progress").addEventListener("click", () => {
      if (!window.confirm("Bạn chắc chắn muốn xóa toàn bộ tiến độ học, lịch SRS và ghi chú trên máy này?")) return;
      userState = Core.createEmptyUserState();
      saveState();
      applyTheme();
      applySpeedButtons();
      applyToggleButtons();
      renderProgressView();
      showToast("Đã đặt lại toàn bộ tiến độ.");
    });

    // Modals close
    document.querySelectorAll("[data-close]").forEach((node) => {
      node.addEventListener("click", () => closeModal(node.dataset.close));
    });

    // Speak modal controls
    $("btn-speak-sample").addEventListener("click", () => speakUS(speakTarget.text, 1.0));
    $("btn-speak-sample-slow").addEventListener("click", () => speakUS(speakTarget.text, 0.72));
    $("btn-mic-toggle").addEventListener("click", toggleMic);

    // Edit modal controls
    $("edit-stage").addEventListener("change", (e) => syncEditUnitSelect(e.target.value, ""));
    $("edit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("edit-id").value.trim();
      const en = $("edit-en").value.trim();
      const vi = $("edit-vi").value.trim();
      if (!en || !vi) return;

      const fields = {
        en,
        ipa: $("edit-ipa").value.trim(),
        ph: $("edit-ph").value.trim(),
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
          stage: Number($("edit-stage").value) || 1,
          unit: $("edit-unit").value || "s1_core",
          ...fields,
          isCustom: true
        });
        if (note) userState.notes[newId] = note;
        showToast("Đã thêm mục tiếng Anh Mỹ mới!");
      } else {
        const customIdx = userState.custom.findIndex((c) => c.id === id);
        if (customIdx >= 0) {
          userState.custom[customIdx] = { ...userState.custom[customIdx], ...fields };
        } else {
          userState.edits[id] = fields;
        }
        if (note) userState.notes[id] = note;
        else delete userState.notes[id];
        showToast("Đã lưu thay đổi!");
      }

      saveState();
      closeModal("modal-edit");
      renderRoadmap();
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
      renderRoadmap();
    });

    // Share modal controls
    $("btn-copy-all").addEventListener("click", () => copyText($("share-url-all").value, "Đã sao chép link toàn bộ lộ trình!"));
    $("btn-copy-cur").addEventListener("click", () => copyText($("share-url-cur").value, "Đã sao chép link chặng đang xem!"));
    $("btn-native-share").addEventListener("click", async () => {
      const url = $("share-url-all").value;
      if (navigator.share) {
        try {
          await navigator.share({
            title: "Tiếng Anh Mỹ Từ Số 0 — Giao Tiếp Thành Thạo",
            text: "Học tiếng Anh Mỹ từ con số 0 đến giao tiếp bản xứ (360 mục + 12 hội thoại + luyện nghe & mic chấm phát âm):",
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
  applySpeedButtons();
  applyToggleButtons();
  parseDeepLink();
  wireEvents();
  switchView(currentView);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
