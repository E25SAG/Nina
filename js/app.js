// =========================================================
// ลอจิกหลักของเว็บติวสอบ ก.พ. ภาค ก. — นิหน่า
// =========================================================

let sheetQuestions = [...FALLBACK_QUESTIONS];
let sheetCheers = [];
let lastCheerIdx = -1;
let cheerTimer = null;

let currentSubject = "math";
let expandedSectionBySubject = {};
let userStats = {
  streakDays: 0,
  todayActive: false,
  totalXP: 0,
  totalGem: 0,
  totalStudyMinutes: 0,
  completedLessons: [],
  lessonStars: {},
  topicStats: {},
  wrongQuestionIds: [],
  questionCorrectCounts: {},
  redeemedRewards: []
};

let activeLevelObj = null;
let currentExIndex = 0;

let sessionMode = "lesson";
let sessionTitle = "";
let sessionLessonId = "";
let sessionQuestions = [];
let qIdx = 0;
let score = 0;
let earnedQuestionXP = 0;
let currentShuffledOptions = [];
let sessionTopicResults = {};
let sessionWrongIds = [];
let sessionFixedIds = [];
let timerInterval = null;
let sessionStartTime = 0;

// ---------- สถานะการซิงค์ ----------
function setSyncStatus(state) {
  const dot = document.getElementById("sync-dot");
  if (!dot) return;
  dot.className = "sync-dot " + state;
  if (state === "syncing") dot.title = "กำลังซิงค์ข้อมูลกับ Google Sheet...";
  else if (state === "synced") dot.title = "ซิงค์กับ Google Sheet ล่าสุดแล้ว";
  else if (state === "error") dot.title = "เชื่อมต่อไม่สำเร็จ (แสดงข้อมูลสำรอง)";
}

// ---------- กล่องกำลังใจ ----------
function getNextCheerText() {
  if (sheetCheers.length === 0) {
    return "📋 ยังไม่มีข้อความในชีท Cheers";
  }
  if (sheetCheers.length === 1) {
    lastCheerIdx = 0;
    return sheetCheers[0].replace(/เค้า/g, "พี่");
  }
  let idx = Math.floor(Math.random() * sheetCheers.length);
  if (idx === lastCheerIdx) {
    idx = (idx + 1) % sheetCheers.length;
  }
  lastCheerIdx = idx;
  return sheetCheers[idx].replace(/เค้า/g, "พี่");
}

function randomCheer(useFade = true) {
  const cheerEl = document.getElementById("cheer-text");
  if (!cheerEl) return;

  if (!useFade) {
    cheerEl.innerText = getNextCheerText();
    cheerEl.classList.remove("fade-out");
    return;
  }

  cheerEl.classList.add("fade-out");
  setTimeout(() => {
    cheerEl.innerText = getNextCheerText();
    cheerEl.classList.remove("fade-out");
  }, 450);
}

function startAutoCheer() {
  if (cheerTimer) clearInterval(cheerTimer);
  randomCheer(false);
  cheerTimer = setInterval(() => randomCheer(true), 5000);
}

// ---------- ยูทิลิตี้ดาวและโหนด ----------
function computeStars(sc, tot) {
  if (!tot || tot <= 0 || sc <= 0) return 0;
  const ratio = sc / tot;
  if (ratio === 1) return 3;
  if (ratio >= 0.6) return 2;
  return 1;
}

function buildStarsHtml(starsCount) {
  let html = `<div class="node-stars-row">`;
  for (let i = 1; i <= 3; i++) {
    html += i <= starsCount ? `<span class="star-on">★</span>` : `<span class="star-off">★</span>`;
  }
  html += `</div>`;
  return html;
}

function makeSubNodeId(subj, secIdx, lvlIdx, roundIdx) {
  return `${subj}_s${secIdx + 1}_l${lvlIdx + 1}_r${roundIdx + 1}`;
}

// ---------- สลับหน้าและสลับวิชา ----------
function switchView(viewName, btn) {
  document.querySelectorAll(".view-section").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("view-" + viewName).classList.add("active");
  btn.classList.add("active");

  if (viewName === "mock") updateMasteredCountUI();
  if (viewName === "weakness") renderWeaknessAnalysis();
  if (viewName === "rewards") renderRewardShop();
}

function switchSubject(subj, btn) {
  currentSubject = subj;
  document.querySelectorAll(".sub-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderSections();
}

function toggleSection(secIdx) {
  if (expandedSectionBySubject[currentSubject] === secIdx) {
    expandedSectionBySubject[currentSubject] = -1;
  } else {
    expandedSectionBySubject[currentSubject] = secIdx;
  }
  renderSections();
}

// ---------- ระบบคัดเลือกข้อสอบ ----------
function getActiveQuestionPool(baseList) {
  const counts = userStats.questionCorrectCounts || {};
  const filtered = baseList.filter(q => (counts[q.id] || 0) <= 3);
  return filtered.length > 0 ? filtered : baseList;
}

function updateMasteredCountUI() {
  const counts = userStats.questionCorrectCounts || {};
  const mastered = Object.values(counts).filter(c => c > 3).length;
  const el = document.getElementById("mastered-count");
  if (el) el.innerText = mastered;
}

function pickBalancedQuestionsForSubject(subj, countNeeded) {
  const subjRawPool = sheetQuestions.filter(q => q.subj === subj);
  const activePool = getActiveQuestionPool(subjRawPool);
  if (activePool.length === 0) return [];

  let sectionMap = {};
  activePool.forEach(q => {
    const sec = q.section || "ทั่วไป";
    if (!sectionMap[sec]) sectionMap[sec] = [];
    sectionMap[sec].push(q);
  });

  const sectionNames = Object.keys(sectionMap).sort(() => 0.5 - Math.random());
  sectionNames.forEach(sec => sectionMap[sec].sort(() => 0.5 - Math.random()));

  let picked = [];
  let usedIds = new Set();

  let addedInPass = true;
  while (picked.length < countNeeded && addedInPass) {
    addedInPass = false;
    for (let sec of sectionNames) {
      if (picked.length >= countNeeded) break;
      const nextQ = sectionMap[sec].find(item => !usedIds.has(item.id));
      if (nextQ) {
        picked.push(nextQ);
        usedIds.add(nextQ.id);
        addedInPass = true;
      }
    }
  }

  while (picked.length < countNeeded) {
    for (let sec of sectionNames) {
      if (picked.length >= countNeeded) break;
      const list = sectionMap[sec];
      if (list.length > 0) {
        picked.push(list[Math.floor(Math.random() * list.length)]);
      }
    }
  }

  return picked.sort(() => 0.5 - Math.random());
}

function getQuestionsForLevel(subj, sectionKey, levelName, roundNum, countNeeded) {
  const limit = Number(countNeeded) || 3;

  // 1. ค้นหาข้อสอบที่ตรงทั้ง วิชา + Section + ระดับ + รอบ (1-5)
  let exactPool = sheetQuestions.filter(q =>
    q.subj === subj &&
    q.section === sectionKey &&
    q.level === levelName &&
    Number(q.round) === Number(roundNum)
  );
  if (exactPool.length >= limit) {
    return [...exactPool].sort(() => 0.5 - Math.random()).slice(0, limit);
  }

  // 2. กรณีในชีทยังไม่มีคอลัมน์รอบ (round = 0) ให้แบ่งช่วงข้อสอบตามรอบไม่ให้ซ้ำกัน
  let levelPool = sheetQuestions.filter(q =>
    q.subj === subj &&
    q.section === sectionKey &&
    q.level === levelName
  );
  if (levelPool.length >= limit * 5) {
    const sliceSize = Math.floor(levelPool.length / 5);
    const startIdx = (roundNum - 1) * sliceSize;
    const sliced = levelPool.slice(startIdx, startIdx + sliceSize);
    if (sliced.length >= limit) {
      return [...sliced].sort(() => 0.5 - Math.random()).slice(0, limit);
    }
  }

  // 3. กรณีฉุกเฉิน: ดึงจาก Pool ที่ยังไม่ถูกตัดออกโดยไม่ให้ซ้ำ ID ภายในรอบเดียว
  let pool = getActiveQuestionPool(levelPool.length > 0 ? levelPool : sheetQuestions.filter(q => q.subj === subj));
  let uniqueList = [];
  let usedIds = new Set();
  const shuffled = [...pool].sort(() => 0.5 - Math.random());

  for (let item of shuffled) {
    if (!usedIds.has(item.id)) {
      uniqueList.push(item);
      usedIds.add(item.id);
    }
    if (uniqueList.length >= limit) break;
  }

  while (uniqueList.length < limit && shuffled.length > 0) {
    uniqueList.push(shuffled[uniqueList.length % shuffled.length]);
  }
  return uniqueList.slice(0, limit);
}

// ---------- เรนเดอร์แผนที่เส้นทางเรียน ----------
function renderSections() {
  const sections = CURRICULUM_BLUEPRINT[currentSubject];
  const container = document.getElementById("sections-container");
  container.innerHTML = "";

  let allSubNodes = [];
  sections.forEach((sec, sIdx) => {
    sec.levels.forEach((lvl, lIdx) => {
      for (let r = 0; r < lvl.roundsCount; r++) {
        allSubNodes.push(makeSubNodeId(currentSubject, sIdx, lIdx, r));
      }
    });
  });

  if (expandedSectionBySubject[currentSubject] === undefined) {
    let defaultOpenIdx = 0;
    for (let i = 0; i < sections.length; i++) {
      let tot = 0, comp = 0;
      sections[i].levels.forEach((lvl, lIdx) => {
        for (let r = 0; r < lvl.roundsCount; r++) {
          tot++;
          if (userStats.completedLessons.includes(makeSubNodeId(currentSubject, i, lIdx, r))) comp++;
        }
      });
      if (comp < tot) {
        defaultOpenIdx = i;
        break;
      }
      if (i === sections.length - 1) defaultOpenIdx = i;
    }
    expandedSectionBySubject[currentSubject] = defaultOpenIdx;
  }

  const activeOpenIdx = expandedSectionBySubject[currentSubject];
  let previousSectionCompleted = true;

  sections.forEach((sec, sIdx) => {
    let secTotalNodes = 0;
    let secCompletedNodes = 0;
    sec.levels.forEach((lvl, lIdx) => {
      for (let r = 0; r < lvl.roundsCount; r++) {
        secTotalNodes++;
        if (userStats.completedLessons.includes(makeSubNodeId(currentSubject, sIdx, lIdx, r))) {
          secCompletedNodes++;
        }
      }
    });

    const isThisSectionUnlocked = previousSectionCompleted;
    const isThisSectionDone = (secCompletedNodes === secTotalNodes && secTotalNodes > 0);
    const isExpanded = isThisSectionUnlocked && (activeOpenIdx === sIdx);

    if (!isThisSectionUnlocked) {
      container.innerHTML += `
        <div class="section-block locked-section collapsed-section">
          <div class="section-header locked">
            <div>
              <h3>🔒 ${sec.sectionTitle}</h3>
              <p>ผ่านด่านทั้งหมดใน Section ${sIdx} เพื่อปลดล็อก</p>
            </div>
            <div class="sec-right-status">
              <span style="font-size:1.25rem;">🔒</span>
            </div>
          </div>
        </div>
      `;
      previousSectionCompleted = false;
      return;
    }

    if (!isExpanded) {
      container.innerHTML += `
        <div class="section-block collapsed-section">
          <div class="section-header ${sec.color}" onclick="toggleSection(${sIdx})">
            <div>
              <h3>${sec.sectionTitle}</h3>
              <p>${sec.sectionSub}</p>
            </div>
            <div class="sec-right-status">
              <span class="sec-badge-pill">${isThisSectionDone ? 'ครบแล้ว 🌟' : `${secCompletedNodes}/${secTotalNodes}`}</span>
              <span style="font-size:0.74rem; opacity:0.9;">แตะเพื่อเปิด ▼</span>
            </div>
          </div>
        </div>
      `;
      previousSectionCompleted = isThisSectionDone;
      return;
    }

    let levelsHtml = "";
    sec.levels.forEach((lvl, lIdx) => {
      const totalRounds = lvl.roundsCount;
      let completedInThisLevel = 0;
      let nodesHtml = "";

      for (let rIdx = 0; rIdx < totalRounds; rIdx++) {
        const subNodeId = makeSubNodeId(currentSubject, sIdx, lIdx, rIdx);
        const globalIdx = allSubNodes.indexOf(subNodeId);

        const isCompleted = userStats.completedLessons.includes(subNodeId);
        if (isCompleted) completedInThisLevel++;

        const prevCompleted = globalIdx === 0 || userStats.completedLessons.includes(allSubNodes[globalIdx - 1]);
        const isUnlocked = !isCompleted && prevCompleted;

        const isBoss = (rIdx === totalRounds - 1);
        const earnedStars = (userStats.lessonStars && userStats.lessonStars[subNodeId] !== undefined)
          ? userStats.lessonStars[subNodeId]
          : (isCompleted ? 3 : 0);

        let statusClass = isCompleted ? "completed" : (isUnlocked ? "unlocked" : "locked");
        if (isCompleted && earnedStars === 3) statusClass += " perfect-3";
        let bossClass = isBoss ? "boss-node" : "";

        let nodeInnerHtml = "";
        if (isCompleted) {
          const topIcon = isBoss ? "👑" : "🎯";
          nodeInnerHtml = `<span class="node-main-icon">${topIcon}</span>${buildStarsHtml(earnedStars)}`;
        } else if (isUnlocked) {
          const openIcon = rIdx === 0 ? "📖" : (isBoss ? "🏆" : "⚡");
          nodeInnerHtml = `<span class="node-main-icon">${openIcon}</span>`;
        } else {
          nodeInnerHtml = `<span class="node-main-icon">🔒</span>`;
        }

        let labelText = isBoss ? `${rIdx + 1}/${totalRounds} 🏆` : `${rIdx + 1}/${totalRounds}`;
        let tag = isUnlocked ? `<div class="start-tag">${rIdx === 0 ? 'เริ่มเรียน! 👇' : 'ลุยต่อ! 👇'}</div>` : "";

        nodesHtml += `
          <div class="step-node">
            ${tag}
            <button class="node-circle ${statusClass} ${bossClass}" ${statusClass === 'locked' ? 'disabled' : ''} onclick="openSubNode(${sIdx}, ${lIdx}, ${rIdx})">
              ${nodeInnerHtml}
            </button>
            <div class="node-label">${labelText}</div>
          </div>
        `;
      }

      const isLevelDone = (completedInThisLevel === totalRounds);
      levelsHtml += `
        <div class="level-group">
          <div class="level-pill-header ${isLevelDone ? 'done' : ''}">
            <span class="level-pill-title">${lvl.title}</span>
            <span class="level-progress-text">${isLevelDone ? 'ผ่านแล้ว 🌟' : `${completedInThisLevel}/${totalRounds}`}</span>
          </div>
          <div class="nodes-wrapper">${nodesHtml}</div>
        </div>
      `;
    });

    container.innerHTML += `
      <div class="section-block">
        <div class="section-header ${sec.color}" onclick="toggleSection(${sIdx})">
          <div>
            <h3>${sec.sectionTitle}</h3>
            <p>${sec.sectionSub}</p>
          </div>
          <div class="sec-right-status">
            <span class="sec-badge-pill">${isThisSectionDone ? 'ครบแล้ว 🌟' : `${secCompletedNodes}/${secTotalNodes}`}</span>
            <span style="font-size:0.74rem; opacity:0.9;">พับเก็บ ▲</span>
          </div>
        </div>
        <div class="section-body">
          ${levelsHtml}
        </div>
      </div>
    `;

    previousSectionCompleted = isThisSectionDone;
  });
}

// ---------- Modal บทเรียน & ตัวอย่าง ----------
function openSubNode(secIdx, lvlIdx, roundIdx) {
  expandedSectionBySubject[currentSubject] = secIdx;

  const sec = CURRICULUM_BLUEPRINT[currentSubject][secIdx];
  const lvl = sec.levels[lvlIdx];

  activeLevelObj = lvl;
  currentExIndex = 0;

  const totalRounds = lvl.roundsCount;
  const isBoss = (roundIdx === totalRounds - 1);
  const roundNumber = roundIdx + 1;

  sessionMode = "lesson";
  sessionLessonId = makeSubNodeId(currentSubject, secIdx, lvlIdx, roundIdx);
  sessionTitle = `${lvl.title} (${roundNumber}/${totalRounds})`;

  const qCount = isBoss ? 4 : 3;
  sessionQuestions = getQuestionsForLevel(currentSubject, sec.sectionKey, lvl.levelName, roundNumber, qCount);
  sessionStartTime = Date.now();

  document.getElementById("modal-title").innerText = sessionTitle;
  document.getElementById("modal-timer").style.display = "none";
  document.getElementById("study-concept").innerHTML = lvl.concept;
  document.getElementById("open-review-btn").style.display = "inline-block";

  renderSingleExample();

  if (roundIdx === 0) {
    switchToStudyPhase();
  } else {
    beginQuestions();
  }

  document.getElementById("lesson-modal").style.display = "flex";
}

function switchToStudyPhase() {
  currentExIndex = 0;
  renderSingleExample();
  document.getElementById("study-phase").style.display = "block";
  document.getElementById("quiz-phase").style.display = "none";
}

function renderSingleExample() {
  const totalEx = activeLevelObj.examples.length;
  const ex = activeLevelObj.examples[currentExIndex];
  const stepsHtml = ex.steps.map(st => `<div class="ex-step">${st}</div>`).join("");

  document.getElementById("single-example-container").innerHTML = `
    <div class="single-example-card">
      <div class="ex-counter">📚 ตัวอย่างที่ ${currentExIndex + 1} จาก ${totalEx}</div>
      <div class="ex-problem">${ex.prob}</div>
      ${stepsHtml}
    </div>
  `;

  document.getElementById("prev-ex-btn").disabled = (currentExIndex === 0);

  const nextBtn = document.getElementById("next-ex-btn");
  if (currentExIndex < totalEx - 1) {
    nextBtn.className = "duo-btn blue";
    nextBtn.innerText = `ตัวอย่างที่ ${currentExIndex + 2} ➡️`;
    nextBtn.onclick = nextExample;
  } else {
    nextBtn.className = "duo-btn";
    nextBtn.innerText = "เข้าใจแล้ว! เริ่มทำควิซ ⚡";
    nextBtn.onclick = beginQuestions;
  }
}

function nextExample() {
  if (currentExIndex < activeLevelObj.examples.length - 1) {
    currentExIndex++;
    renderSingleExample();
  }
}

function prevExample() {
  if (currentExIndex > 0) {
    currentExIndex--;
    renderSingleExample();
  }
}

// ---------- โหมดข้อสอบจำลอง & ติวซ่อมจุดอ่อน ----------
function startMockExam(subj, count, seconds) {
  sessionMode = "mock";
  sessionLessonId = "Mock_" + subj;
  const subjNames = {
    math: "คณิต & วิเคราะห์",
    thai: "ภาษาไทย",
    english: "ภาษาอังกฤษ",
    general: "ความรู้รอบตัว",
    law: "กฎหมาย",
    all: "รวม 5 วิชา (วิชาละ 10 ข้อ) 🏆"
  };
  sessionTitle = `ข้อสอบจำลอง: ${subjNames[subj] || subj}`;
  sessionStartTime = Date.now();

  if (subj === "all") {
    const subjectsList = ["math", "thai", "english", "general", "law"];
    const perSubj = Math.max(1, Math.floor(count / subjectsList.length));
    let combined = [];
    subjectsList.forEach(s => {
      combined = combined.concat(pickBalancedQuestionsForSubject(s, perSubj));
    });
    sessionQuestions = combined.sort(() => 0.5 - Math.random());
  } else {
    sessionQuestions = pickBalancedQuestionsForSubject(subj, count);
  }

  if (sessionQuestions.length === 0) {
    sessionQuestions = [...FALLBACK_QUESTIONS].slice(0, count);
  }

  document.getElementById("modal-title").innerText = sessionTitle;
  document.getElementById("open-review-btn").style.display = "none";
  document.getElementById("study-phase").style.display = "none";
  document.getElementById("quiz-phase").style.display = "block";
  document.getElementById("lesson-modal").style.display = "flex";

  startTimer(seconds);
  beginQuestions();
}

function startWeaknessDrill() {
  sessionMode = "weakness";
  sessionLessonId = "Weakness_Drill";
  sessionTitle = "ติวซ่อมจุดอ่อนเฉพาะทาง 🎯";
  sessionStartTime = Date.now();

  let weakSet = new Set();
  userStats.wrongQuestionIds.forEach(id => {
    const q = sheetQuestions.find(item => item.id === id);
    if (q) weakSet.add(q);
  });

  for (let topic in userStats.topicStats) {
    const st = userStats.topicStats[topic];
    if ((st.correct / st.total) < 0.6) {
      sheetQuestions
        .filter(q => `${q.section} (${q.level})` === topic || q.section === topic)
        .forEach(q => weakSet.add(q));
    }
  }

  let pool = getActiveQuestionPool(Array.from(weakSet));
  sessionQuestions = pool.sort(() => 0.5 - Math.random()).slice(0, 6);
  if (sessionQuestions.length === 0) {
    sessionQuestions = getActiveQuestionPool(sheetQuestions).sort(() => 0.5 - Math.random()).slice(0, 5);
  }

  document.getElementById("modal-title").innerText = sessionTitle;
  document.getElementById("open-review-btn").style.display = "none";
  document.getElementById("modal-timer").style.display = "none";
  document.getElementById("study-phase").style.display = "none";
  document.getElementById("quiz-phase").style.display = "block";
  document.getElementById("lesson-modal").style.display = "flex";

  beginQuestions();
}

function startTimer(sec) {
  clearInterval(timerInterval);
  const timerEl = document.getElementById("modal-timer");
  timerEl.style.display = "inline-block";
  let left = sec;
  timerInterval = setInterval(() => {
    left--;
    let m = Math.floor(left / 60);
    let s = left % 60;
    timerEl.innerText = `⏱️ ${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    if (left <= 0) {
      clearInterval(timerInterval);
      finishSession();
    }
  }, 1000);
}

// ---------- ระบบทำควิซ ----------
function beginQuestions() {
  if (!sessionQuestions || sessionQuestions.length === 0) {
    sessionQuestions = [...FALLBACK_QUESTIONS].slice(0, 3);
  }
  document.getElementById("study-phase").style.display = "none";
  document.getElementById("quiz-phase").style.display = "block";
  qIdx = 0;
  score = 0;
  earnedQuestionXP = 0;
  sessionTopicResults = {};
  sessionWrongIds = [];
  sessionFixedIds = [];
  renderQuestion();
}

function renderQuestion() {
  const q = sessionQuestions[qIdx];
  const correctCount = (userStats.questionCorrectCounts && userStats.questionCorrectCounts[q.id]) || 0;
  const topicLabel = `${q.section} (${q.level})`;
  document.getElementById("q-topic-badge").innerText = `${topicLabel} • ถูกแล้ว ${correctCount}/3 ครั้ง`;
  document.getElementById("q-progress").innerText = `${qIdx + 1}/${sessionQuestions.length}`;
  document.getElementById("q-text").innerText = q.q;

  let choices = q.opts.map((text, idx) => ({
    text: text,
    isCorrect: idx === 0
  }));
  currentShuffledOptions = choices.sort(() => 0.5 - Math.random());

  const optList = document.getElementById("opt-list");
  optList.innerHTML = "";
  currentShuffledOptions.forEach((choiceObj, idx) => {
    const btn = document.createElement("button");
    btn.className = "opt-item";
    btn.innerText = choiceObj.text;
    btn.onclick = () => checkAnswer(idx, btn);
    optList.appendChild(btn);
  });

  document.getElementById("feedback-banner").style.display = "none";
  document.getElementById("next-q-btn").style.display = "none";
}

function checkAnswer(selectedIdx, btn) {
  const q = sessionQuestions[qIdx];
  const topicLabel = `${q.section} (${q.level})`;
  const allBtns = document.querySelectorAll(".opt-item");
  allBtns.forEach(b => b.disabled = true);

  if (!sessionTopicResults[topicLabel]) sessionTopicResults[topicLabel] = { correct: 0, total: 0 };
  sessionTopicResults[topicLabel].total++;

  const chosen = currentShuffledOptions[selectedIdx];
  const fb = document.getElementById("feedback-banner");

  if (chosen.isCorrect) {
    btn.classList.add("correct");
    score++;
    earnedQuestionXP += (q.xp || 10);
    sessionTopicResults[topicLabel].correct++;
    sessionFixedIds.push(q.id);

    const newCount = ((userStats.questionCorrectCounts && userStats.questionCorrectCounts[q.id]) || 0) + 1;
    const masterMsg = newCount > 3 ? " <span style='color:#047857;'>(แม่นครบ 4 ครั้งแล้ว! ตัดข้อนี้ออกจากคลังสุ่ม ✅)</span>" : "";
    const mockGemHint = sessionMode === "mock" ? " +2 💎" : "";

    fb.style.background = "#dcfce7";
    fb.style.color = "#15803d";
    fb.innerHTML = `<b>เก่งมากนิหน่า! (+${q.xp || 10} XP${mockGemHint}) 🎉</b>${masterMsg}<br>${q.exp}`;
  } else {
    btn.classList.add("wrong");
    currentShuffledOptions.forEach((c, i) => {
      if (c.isCorrect) allBtns[i].classList.add("correct");
    });
    sessionWrongIds.push(q.id);
    fb.style.background = "#fee2e2";
    fb.style.color = "#b91c1c";
    fb.innerHTML = `<b>ยังไม่ถูกน้า จำหลักการไว้นะ 💡</b><br>${q.exp}`;
  }

  fb.style.display = "block";
  document.getElementById("next-q-btn").style.display = "block";
}

async function nextQuestion() {
  qIdx++;
  if (qIdx < sessionQuestions.length) {
    renderQuestion();
  } else {
    await finishSession();
  }
}

function closeModal() {
  clearInterval(timerInterval);
  document.getElementById("lesson-modal").style.display = "none";
}

async function finishSession() {
  closeModal();
  const timeSpentSec = Math.round((Date.now() - sessionStartTime) / 1000);
  const totalEarnedXP = 20 + earnedQuestionXP;

  const earnedStars = computeStars(score, sessionQuestions.length);
  const wasTodayActive = userStats.todayActive;

  let earnedGem = 0;
  let isFirstClear = false;

  if (sessionMode === "lesson") {
    isFirstClear = !userStats.completedLessons.includes(sessionLessonId);
    if (isFirstClear) {
      if (earnedStars === 3) earnedGem = 10;
      else if (earnedStars === 2) earnedGem = 5;
      else if (earnedStars === 1) earnedGem = 1;
      else earnedGem = 0;

      userStats.completedLessons.push(sessionLessonId);
    }

    if (!userStats.lessonStars) userStats.lessonStars = {};
    const prevStars = userStats.lessonStars[sessionLessonId] || 0;
    if (earnedStars > prevStars || userStats.lessonStars[sessionLessonId] === undefined) {
      userStats.lessonStars[sessionLessonId] = earnedStars;
    }

    const secMatch = sessionLessonId.match(/_s(\d+)_/);
    if (secMatch) {
      const playedSecIdx = parseInt(secMatch[1], 10) - 1;
      const secObj = CURRICULUM_BLUEPRINT[currentSubject][playedSecIdx];
      if (secObj) {
        let tot = 0, comp = 0;
        secObj.levels.forEach((lvl, lIdx) => {
          for (let r = 0; r < lvl.roundsCount; r++) {
            tot++;
            if (userStats.completedLessons.includes(makeSubNodeId(currentSubject, playedSecIdx, lIdx, r))) comp++;
          }
        });
        if (comp === tot && playedSecIdx + 1 < CURRICULUM_BLUEPRINT[currentSubject].length) {
          expandedSectionBySubject[currentSubject] = playedSecIdx + 1;
        } else {
          expandedSectionBySubject[currentSubject] = playedSecIdx;
        }
      }
    }
  } else if (sessionMode === "mock") {
    earnedGem = score * 2;
  } else if (sessionMode === "weakness") {
    earnedGem = score * 1;
  }

  if (!userStats.questionCorrectCounts) userStats.questionCorrectCounts = {};
  sessionFixedIds.forEach(id => {
    userStats.questionCorrectCounts[id] = (userStats.questionCorrectCounts[id] || 0) + 1;
  });

  userStats.totalXP += totalEarnedXP;
  userStats.totalGem += earnedGem;
  userStats.todayActive = true;
  updateTopBarUI();
  updateMasteredCountUI();
  renderSections();

  showCelebration(totalEarnedXP, earnedGem, earnedStars, !wasTodayActive, `${score}/${sessionQuestions.length}`, isFirstClear);

  setSyncStatus("syncing");
  try {
    await SheetAPI.saveProgress({
      lessonId: sessionLessonId,
      subject: sessionTitle,
      score: score,
      total: sessionQuestions.length,
      xp: totalEarnedXP,
      gem: earnedGem,
      timeSec: timeSpentSec,
      meta: {
        topics: sessionTopicResults,
        wrongIds: sessionWrongIds,
        fixedIds: sessionFixedIds
      }
    });
    await loadUserStats();
  } catch (err) {
    console.error("Save error:", err);
    setSyncStatus("error");
  }
}

// ---------- วิเคราะห์จุดแข็ง-จุดอ่อน ----------
function renderWeaknessAnalysis() {
  document.getElementById("total-study-mins").innerText = userStats.totalStudyMinutes || 0;
  const chart = document.getElementById("skills-chart");
  const topics = Object.keys(userStats.topicStats || {});
  let hasWeakness = (userStats.wrongQuestionIds || []).length > 0;

  if (topics.length === 0) {
    chart.innerHTML = `<div style="text-align:center; color:#999; padding:20px;">ยังไม่มีข้อมูลการทำข้อสอบ ลองเริ่มเรียนในเส้นทางเรียนก่อนนะที่รัก!</div>`;
    return;
  }

  chart.innerHTML = "";
  topics.forEach(t => {
    const st = userStats.topicStats[t];
    const pct = Math.round((st.correct / st.total) * 100);
    const isWeak = pct < 60;
    if (isWeak) hasWeakness = true;

    const color = isWeak ? "#ef4444" : (pct >= 80 ? "#22c55e" : "#f59e0b");
    const badge = isWeak
      ? `<span class="tag-weak">จุดอ่อน (ควรติวเพิ่ม)</span>`
      : `<span class="tag-strong">จุดแข็ง (แม่นแล้ว 🌟)</span>`;

    chart.innerHTML += `
      <div class="skill-row">
        <div class="skill-header">
          <span>${t} ${badge}</span>
          <span style="color:${color};">${pct}% (${st.correct}/${st.total} ข้อ)</span>
        </div>
        <div class="bar-bg">
          <div class="bar-fill" style="width:${pct}%; background:${color};"></div>
        </div>
      </div>
    `;
  });

  const alertBox = document.getElementById("weakness-alert");
  if (hasWeakness) {
    alertBox.style.display = "block";
    document.getElementById("wrong-count").innerText = userStats.wrongQuestionIds.length || "หลาย";
  } else {
    alertBox.style.display = "none";
  }
}

// ---------- ร้านแลกรางวัล ----------
function renderRewardShop() {
  const currentGems = userStats.totalGem || 0;
  document.getElementById("shop-gem").innerText = currentGems;
  const grid = document.getElementById("reward-grid");
  grid.innerHTML = "";

  REWARD_CATALOG.forEach(r => {
    const canAfford = currentGems >= r.cost;
    const missingGems = r.cost - currentGems;
    grid.innerHTML += `
      <div class="reward-card">
        <div class="reward-icon">${r.icon}</div>
        <div class="reward-title">${r.title}</div>
        <div class="reward-cost">💎 ใช้ ${r.cost} Gem</div>
        <button class="duo-btn gem" ${canAfford ? '' : 'disabled'} onclick="redeemReward('${r.title}', ${r.cost})">
          ${canAfford ? 'แลกรางวัลเลย 🎁' : `ขาดอีก ${missingGems} Gem`}
        </button>
      </div>
    `;
  });

  const hist = document.getElementById("redeem-history");
  if (!userStats.redeemedRewards || userStats.redeemedRewards.length === 0) {
    hist.innerHTML = "ยังไม่มีประวัติการแลกรางวัล สะสม Gem แล้วมาแลกกับพี่นะ!";
  } else {
    hist.innerHTML = userStats.redeemedRewards.map(item =>
      `<div style="padding:8px 0; border-bottom:1px solid #f1f5f9;">🎟️ <b>${item.reward}</b> (ใช้ไป ${item.cost} Gem) - วันที่ ${item.date}</div>`
    ).join("");
  }
}

async function redeemReward(title, cost) {
  if (!confirm(`นิหน่ายืนยันใช้ ${cost} Gem เพื่อแลก "${title}" ใช่ไหมงับ?`)) return;

  setSyncStatus("syncing");
  try {
    await SheetAPI.saveProgress({
      lessonId: "REDEEM",
      subject: title,
      score: 0,
      total: 0,
      xp: 0,
      gem: -cost,
      timeSec: 0
    });
    alert(`🎉 แลกรางวัล "${title}" สำเร็จแล้ว! แคปหน้าจอนี้ส่งมาให้พี่แซ็กได้เลยครับ 💖`);
    await loadUserStats();
    renderRewardShop();
  } catch (err) {
    setSyncStatus("error");
    alert("เกิดข้อผิดพลาดในการแลกรางวัล กรุณาลองใหม่");
  }
}

// ---------- หน้าจอเฉลิมฉลอง ----------
function showCelebration(xp, gem, earnedStars, isFirstTimeToday, scoreText, isFirstClear) {
  const overlay = document.getElementById("celebration-overlay");
  const flame = document.getElementById("celeb-flame");
  const starsEl = document.getElementById("celeb-stars");
  const title = document.getElementById("celeb-title");
  const sub = document.getElementById("celeb-sub");
  const gemBadge = document.getElementById("celeb-gem");

  starsEl.innerText = "⭐".repeat(earnedStars) + "☆".repeat(3 - earnedStars);

  if (isFirstTimeToday) {
    flame.innerText = "🔥";
    title.innerText = `จุดไฟสำเร็จ! (${userStats.streakDays + 1} วันติด)`;
    sub.innerText = `นิหน่าทำคะแนนได้ ${scoreText} (${earnedStars} ดาว) วันนี้ไฟติดแล้ว 💖`;
  } else if (sessionMode === "mock") {
    flame.innerText = "📝";
    title.innerText = `ส่งข้อสอบจำลองแล้ว! (${scoreText} ข้อ)`;
    sub.innerText = `ตอบถูก ${score} ข้อ รับเพชรข้อละ 2 เม็ด รวม +${gem} Gem!`;
  } else {
    flame.innerText = earnedStars === 3 ? "🏆" : "🎯";
    title.innerText = `ผ่านด่านแล้ว! (${scoreText} คะแนน)`;
    if (!isFirstClear && sessionMode === "lesson") {
      sub.innerText = `อัปเดตดาวเป็น ${earnedStars} ดาวแล้ว (ด่านนี้เคยรับเพชรไปแล้วนะคร้าบ 🌟)`;
    } else if (earnedStars === 3) {
      sub.innerText = "เก่งมากเบบี๋! ทำถูกครบทุกข้อ 3 ดาวเต็ม รับไปเลย 10 Gem 🌟";
    } else {
      sub.innerText = `ได้ ${earnedStars} ดาว กลับมาเก็บให้ครบ 3 ดาวเต็มทีหลังได้นะที่รัก!`;
    }
  }

  document.getElementById("celeb-xp").innerText = `+${xp} XP ⚡`;
  gemBadge.innerText = gem > 0 ? `+${gem} Gem 💎` : `0 Gem 💎`;
  overlay.style.display = "flex";
  spawnConfetti();
}

function closeCelebration() {
  document.getElementById("celebration-overlay").style.display = "none";
}

function spawnConfetti() {
  const colors = ["#ff6b9d", "#ff9600", "#58cc02", "#1cb0f6", "#00cd9c"];
  for (let i = 0; i < 45; i++) {
    const conf = document.createElement("div");
    conf.className = "confetti";
    conf.style.left = Math.random() * 100 + "vw";
    conf.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    conf.style.animationDuration = (Math.random() * 2 + 1.5) + "s";
    conf.style.borderRadius = Math.random() > 0.5 ? "50%" : "0";
    document.body.appendChild(conf);
    setTimeout(() => conf.remove(), 3500);
  }
}

// ---------- UI อัปเดต & โหลดข้อมูล ----------
function updateCountdown() {
  const diff = Math.ceil((new Date(APP_CONFIG.EXAM_DATE) - new Date()) / (1000 * 60 * 60 * 24));
  document.getElementById("top-countdown").innerText = diff > 0 ? diff : "0";
}

function updateTopBarUI() {
  document.getElementById("top-streak").innerText = userStats.streakDays || 0;
  document.getElementById("top-xp").innerText = userStats.totalXP || 0;
  document.getElementById("top-gem").innerText = userStats.totalGem || 0;
  document.getElementById("user-level").innerText = Math.floor((userStats.totalXP || 0) / 250) + 1;

  const firePill = document.getElementById("fire-pill");
  if (userStats.todayActive) {
    firePill.classList.add("fire-on");
    document.getElementById("top-flame").innerText = "🔥";
  } else {
    firePill.classList.remove("fire-on");
    document.getElementById("top-flame").innerText = "🕯️";
  }
}

function applyDataToApp(data) {
  userStats = data;
  if (data.questions && data.questions.length > 0) {
    sheetQuestions = data.questions;
  }
  if (data.cheers && data.cheers.length > 0) {
    sheetCheers = data.cheers;
  } else {
    sheetCheers = [];
  }
  startAutoCheer();
  updateTopBarUI();
  updateMasteredCountUI();
  renderSections();
}

async function loadUserStats() {
  setSyncStatus("syncing");
  try {
    const data = await SheetAPI.fetchStats();
    applyDataToApp(data);
    setSyncStatus("synced");
  } catch (err) {
    console.error("Load error:", err);
    setSyncStatus("error");
    if (sheetCheers.length === 0) {
      document.getElementById("cheer-text").innerText = "⚠️ โหลดข้อมูลไม่สำเร็จ (กำลังใช้ข้อมูลสำรอง)";
    }
    updateTopBarUI();
    renderSections();
  }
}

// เริ่มต้นแอป (โหลดจาก Cache ก่อนทันที แล้วค่อยซิงค์จาก Google Sheet)
document.addEventListener("DOMContentLoaded", () => {
  updateCountdown();
  const cached = SheetAPI.loadCache();
  if (cached) {
    applyDataToApp(cached);
  } else {
    renderSections();
  }
  loadUserStats();
});
