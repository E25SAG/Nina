// =========================================================
// ลอจิกหลักของเว็บติวสอบ ก.พ. ภาค ก. — นิหน่า
// (พร้อมระบบไฟต่อเนื่อง & น้ำแข็ง, เอฟเฟกต์ฟุ้งฟิ้ง และจิตวิทยาการศึกษา)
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
  streakState: "broken",
  frozenDays: 0,
  canRecoverToday: false,
  recoveryTargetDate: "",
  monthlyRecoveriesUsed: 0,
  monthlyRecoveriesLeft: APP_CONFIG.MAX_MONTHLY_RECOVERIES,
  maxMonthlyRecoveries: APP_CONFIG.MAX_MONTHLY_RECOVERIES,
  recentDays: [],
  activeDates: [],
  recoveredDates: [],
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

// สถานะจิตวิทยาการเรียน (เก็บใน localStorage)
let psychState = {
  mood: "energetic",
  activeRecallMode: false,
  recallCount: 0,
  uncertainQuestionIds: [],
  dailyIntention: "หลังอาหารเย็น จะติววันละ 1–2 รอบเพื่อรักษาไฟ",
  dailyDate: "",
  dailyEarnedXP: 0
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
let currentCombo = 0;
let currentConfidence = "sure";
let currentShuffledOptions = [];
let sessionTopicResults = {};
let sessionWrongIds = [];
let sessionFixedIds = [];
let timerInterval = null;
let sessionStartTime = 0;
let appOpenedAt = Date.now();
let pomodoroNotified = false;

// ---------- จัดการวันที่ตามเวลาประเทศไทย ----------
function getBangkokDateStr(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const y = parts.find(p => p.type === "year").value;
  const m = parts.find(p => p.type === "month").value;
  const d = parts.find(p => p.type === "day").value;
  return `${y}-${m}-${d}`;
}

function getThaiDayShortLocal(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const weekday = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "short"
  }).format(now);
  return weekday;
}

// ---------- เอฟเฟกต์ฟุ้งฟิ้ง: ละอองดาวพื้นหลัง & ประกายแสง ----------
function initAmbientSparkles() {
  const layer = document.getElementById("ambient-layer");
  if (!layer) return;
  const symbols = ["✦", "✨", "⋆", "˚", "♡"];
  const colors = ["#ff85b3", "#f472b6", "#c084fc", "#60a5fa", "#fbbf24"];

  for (let i = 0; i < 18; i++) {
    const sp = document.createElement("span");
    sp.className = "ambient-sparkle";
    sp.innerText = symbols[i % symbols.length];
    sp.style.left = (Math.random() * 96 + 2) + "%";
    sp.style.top = (Math.random() * 92 + 4) + "%";
    sp.style.color = colors[i % colors.length];
    sp.style.fontSize = (Math.random() * 0.55 + 0.65) + "rem";
    sp.style.animationDuration = (Math.random() * 6 + 6) + "s";
    sp.style.animationDelay = (-Math.random() * 10) + "s";
    layer.appendChild(sp);
  }
}

function spawnSparkleBurst(x, y, theme = "pink") {
  const palettes = {
    pink: ["✨", "💖", "✦", "🌸", "⭐"],
    fire: ["🔥", "✨", "🌟", "🧡", "⚡"],
    ice:  ["❄️", "💎", "✨", "🩵", "✦"],
    gem:  ["💎", "✨", "🌿", "⭐", "✦"]
  };
  const icons = palettes[theme] || palettes.pink;
  const count = 12;

  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.className = "sparkle-particle";
    el.innerText = icons[i % icons.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.4 - 0.2);
    const dist = 42 + Math.random() * 58;
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    el.style.setProperty("--dy", `${Math.sin(angle) * dist - 14}px`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 980);
  }
}

function spawnFloatingGain(x, y, text, color = "#d97706") {
  const el = document.createElement("div");
  el.className = "floating-gain";
  el.innerText = text;
  el.style.left = Math.max(16, Math.min(window.innerWidth - 130, x - 35)) + "px";
  el.style.top = Math.max(20, y - 16) + "px";
  el.style.color = color;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

// ---------- สถานะจิตวิทยาการเรียน ----------
function loadPsychState() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.PSYCH_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      psychState = { ...psychState, ...parsed };
    }
  } catch (e) {}

  const today = getBangkokDateStr(0);
  if (psychState.dailyDate !== today) {
    psychState.dailyDate = today;
    psychState.dailyEarnedXP = 0;
  }
}

function savePsychState() {
  try {
    localStorage.setItem(APP_CONFIG.PSYCH_STATE_KEY, JSON.stringify(psychState));
  } catch (e) {}
}

function setStudyMood(moodKey) {
  if (!MOOD_PROFILES[moodKey]) return;
  psychState.mood = moodKey;
  savePsychState();
  updatePsychUI();
}

function saveStudyIntention(val) {
  psychState.dailyIntention = val;
  savePsychState();
}

function toggleActiveRecallMode() {
  psychState.activeRecallMode = !psychState.activeRecallMode;
  savePsychState();
  updateRecallToggleBtn();
  applyActiveRecallVeil();
}

function updateRecallToggleBtn() {
  const btn = document.getElementById("recall-toggle-btn");
  if (!btn) return;
  if (psychState.activeRecallMode) {
    btn.classList.add("active");
    btn.innerText = "🧠 คิดคำตอบก่อนเปิดช้อยส์: เปิด";
  } else {
    btn.classList.remove("active");
    btn.innerText = "🧠 คิดคำตอบก่อนเปิดช้อยส์: ปิด";
  }
}

function applyActiveRecallVeil() {
  const veil = document.getElementById("active-recall-veil");
  const optList = document.getElementById("opt-list");
  if (!veil || !optList) return;

  if (psychState.activeRecallMode) {
    veil.style.display = "block";
    optList.style.display = "none";
  } else {
    veil.style.display = "none";
    optList.style.display = "flex";
  }
}

function revealQuizChoices() {
  const veil = document.getElementById("active-recall-veil");
  const optList = document.getElementById("opt-list");
  if (veil) veil.style.display = "none";
  if (optList) optList.style.display = "flex";
  psychState.recallCount = (psychState.recallCount || 0) + 1;
  savePsychState();
}

function setQuestionConfidence(level) {
  currentConfidence = level;
  const sureBtn = document.getElementById("conf-sure-btn");
  const unsureBtn = document.getElementById("conf-unsure-btn");
  if (sureBtn && unsureBtn) {
    sureBtn.className = "conf-btn" + (level === "sure" ? " active sure" : "");
    unsureBtn.className = "conf-btn" + (level === "unsure" ? " active unsure" : "");
  }
}

function updatePsychUI() {
  // Endowed Progress Effect: เริ่มต้นวันใหม่ให้มีพลังตั้งต้น 10 XP เสมอเพื่อให้รู้สึกว่าเริ่มก้าวไปแล้ว
  const endowedBase = 10;
  const currentDaily = endowedBase + (psychState.dailyEarnedXP || 0);
  const goal = APP_CONFIG.DAILY_XP_GOAL;
  const pct = Math.min(100, Math.round((currentDaily / goal) * 100));

  const xpTextEl = document.getElementById("daily-xp-text");
  const barEl = document.getElementById("daily-xp-bar");
  if (xpTextEl) {
    xpTextEl.innerText = currentDaily >= goal
      ? `${currentDaily} / ${goal} XP (ครบเป้าหมายวันนี้แล้ว 🌟)`
      : `${currentDaily} / ${goal} XP`;
  }
  if (barEl) {
    barEl.style.width = `${pct}%`;
  }

  // อัปเดตปุ่มอารมณ์
  const profile = MOOD_PROFILES[psychState.mood] || MOOD_PROFILES.energetic;
  document.querySelectorAll(".mood-chip").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mood === profile.id);
  });
  const tipEl = document.getElementById("mood-tip-text");
  if (tipEl) {
    tipEl.innerText = `${profile.tip} • เป้าหมาย: "${psychState.dailyIntention}"`;
  }

  // อัปเดตสถิติใน Modal จิตวิทยา
  const recallEl = document.getElementById("stat-recall-count");
  const uncEl = document.getElementById("stat-uncertain-count");
  const selEl = document.getElementById("daily-intention-select");
  if (recallEl) recallEl.innerText = `${psychState.recallCount || 0} ครั้ง`;
  if (uncEl) uncEl.innerText = `${(psychState.uncertainQuestionIds || []).length} ข้อ`;
  if (selEl && psychState.dailyIntention) selEl.value = psychState.dailyIntention;
}

function startFocusTracker() {
  setInterval(() => {
    const mins = Math.floor((Date.now() - appOpenedAt) / 60000);
    const pill = document.getElementById("session-focus-pill");
    if (pill) {
      pill.innerText = mins >= 25 ? `🧠 โฟกัส ${mins} นาที (พักสายตาได้นะ 💧)` : `🧠 โฟกัส ${mins} นาที`;
    }
    if (mins >= 25 && !pomodoroNotified) {
      pomodoroNotified = true;
      const cheerEl = document.getElementById("cheer-text");
      if (cheerEl) {
        cheerEl.innerText = "🧠 ติวต่อเนื่องครบ 25 นาทีแล้ว! พักสายตาสัก 2 นาทีหรือจิบน้ำเย็นๆ ให้สมองจัดเก็บความจำนะนิหน่า 💧✨";
      }
    }
  }, 15000);
}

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
    const profile = MOOD_PROFILES[psychState.mood] || MOOD_PROFILES.energetic;
    return `💖 ${profile.sub}`;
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
  }, 500);
}

function startAutoCheer() {
  if (cheerTimer) clearInterval(cheerTimer);
  randomCheer(false);
  cheerTimer = setInterval(() => randomCheer(true), 5500);
}

// ---------- คำนวณสถานะไฟต่อเนื่อง & น้ำแข็ง (Client-side Mirror สำหรับความลื่นไหลทันที) ----------
function recalculateLocalStreakState() {
  const todayStr = getBangkokDateStr(0);
  const yesterdayStr = getBangkokDateStr(-1);
  const dayBeforeStr = getBangkokDateStr(-2);
  const currentMonth = todayStr.substring(0, 7);

  const activeSet = new Set(userStats.activeDates || []);
  if (userStats.todayActive) activeSet.add(todayStr);
  const recoveredSet = new Set(userStats.recoveredDates || []);

  function countStreakFrom(offsetStart) {
    let count = 0;
    let offset = offsetStart;
    while (true) {
      const dStr = getBangkokDateStr(offset);
      if (activeSet.has(dStr)) {
        count++;
        offset--;
      } else if (recoveredSet.has(dStr)) {
        offset--;
      } else {
        break;
      }
    }
    return count;
  }

  const todayActive = activeSet.has(todayStr);
  const yesterdayProtected = activeSet.has(yesterdayStr) || recoveredSet.has(yesterdayStr);
  const dayBeforeProtected = activeSet.has(dayBeforeStr) || recoveredSet.has(dayBeforeStr);

  // นับสิทธิ์ที่ใช้ในเดือนปัจจุบัน
  let usedThisMonth = userStats.monthlyRecoveriesUsed || 0;
  const monthRecs = Array.from(recoveredSet).filter(d => d.startsWith(currentMonth));
  if (monthRecs.length > usedThisMonth) {
    usedThisMonth = monthRecs.length;
  }
  const maxRec = APP_CONFIG.MAX_MONTHLY_RECOVERIES;
  const leftThisMonth = Math.max(0, maxRec - usedThisMonth);

  let streakState = "broken";
  let streakDays = 0;
  let frozenDays = 0;
  let canRecoverToday = false;
  let recoveryTargetDate = "";

  if (yesterdayProtected) {
    if (todayActive) {
      streakState = "active";
      streakDays = countStreakFrom(0);
    } else {
      streakState = "pending";
      streakDays = countStreakFrom(-1);
    }
  } else if (dayBeforeProtected) {
    const trapped = countStreakFrom(-2);
    if (trapped > 0) {
      streakState = "frozen";
      frozenDays = trapped;
      streakDays = todayActive ? (trapped + 1) : trapped;
      canRecoverToday = (leftThisMonth > 0);
      recoveryTargetDate = yesterdayStr;
    } else {
      streakState = todayActive ? "active" : "broken";
      streakDays = todayActive ? 1 : 0;
    }
  } else {
    if (todayActive) {
      streakState = "active";
      streakDays = 1;
    } else {
      streakState = "broken";
      streakDays = 0;
    }
  }

  // สร้างปฏิทิน 7 วันล่าสุด
  let recentDays = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dStr = getBangkokDateStr(offset);
    let st = "missed";
    if (activeSet.has(dStr)) st = "active";
    else if (recoveredSet.has(dStr)) st = "recovered";
    else if (dStr === yesterdayStr && streakState === "frozen") st = "frozen";
    else if (dStr === todayStr) st = "today_pending";

    recentDays.push({
      date: dStr,
      dayLabel: getThaiDayShortLocal(offset),
      dayNum: Number(dStr.slice(-2)),
      status: st
    });
  }

  userStats.todayActive = todayActive;
  userStats.streakState = streakState;
  userStats.streakDays = streakDays;
  userStats.frozenDays = frozenDays;
  userStats.canRecoverToday = canRecoverToday;
  userStats.recoveryTargetDate = recoveryTargetDate;
  userStats.monthlyRecoveriesUsed = usedThisMonth;
  userStats.monthlyRecoveriesLeft = leftThisMonth;
  userStats.maxMonthlyRecoveries = maxRec;
  userStats.recentDays = recentDays;
}

// ---------- กู้คืนไฟที่กลายเป็นน้ำแข็ง (ต้องกู้คืนภายในวันที่เป็นน้ำแข็งเท่านั้น) ----------
async function recoverFrozenStreak(evt) {
  if (userStats.streakState !== "frozen") {
    alert("ตอนนี้ไฟของนิหน่าไม่ได้เป็นน้ำแข็งงับ 🔥");
    return;
  }
  if ((userStats.monthlyRecoveriesLeft || 0) <= 0) {
    alert("สิทธิ์กู้คืนไฟน้ำแข็งเดือนนี้ครบ 5/5 ครั้งแล้ว รอรีเซ็ตวันที่ 1 เดือนหน้านะงับ 🧊");
    return;
  }

  const targetDate = userStats.recoveryTargetDate || getBangkokDateStr(-1);
  const currentMonth = getBangkokDateStr(0).substring(0, 7);

  // เอฟเฟกต์ประกายไฟละลายน้ำแข็งทันที
  if (evt && evt.clientX) {
    spawnSparkleBurst(evt.clientX, evt.clientY, "fire");
    spawnFloatingGain(evt.clientX, evt.clientY, "🔥 ละลายน้ำแข็งสำเร็จ!", "#ea580c");
  }

  // Optimistic UI Update
  if (!userStats.recoveredDates) userStats.recoveredDates = [];
  if (!userStats.recoveredDates.includes(targetDate)) {
    userStats.recoveredDates.push(targetDate);
  }
  userStats.monthlyRecoveriesUsed = (userStats.monthlyRecoveriesUsed || 0) + 1;
  recalculateLocalStreakState();
  updateTopBarUI();
  renderStreakModalContent();

  setSyncStatus("syncing");
  try {
    await SheetAPI.saveProgress({
      lessonId: "STREAK_RECOVER",
      subject: `กู้คืนไฟน้ำแข็ง (${targetDate})`,
      score: 0,
      total: 0,
      xp: 0,
      gem: 0,
      timeSec: 0,
      meta: {
        recoveredDate: targetDate,
        recoverMonth: currentMonth
      }
    });
    setSyncStatus("synced");
    await loadUserStats();
  } catch (err) {
    console.error("Streak recovery error:", err);
    setSyncStatus("error");
  }
}

function openStreakModal() {
  renderStreakModalContent();
  openModalAnimated("streak-modal");
}

function closeStreakModal() {
  closeModalAnimated("streak-modal");
}

function renderStreakModalContent() {
  const heroBox = document.getElementById("streak-hero-box");
  const iconEl = document.getElementById("streak-modal-icon");
  const titleEl = document.getElementById("streak-modal-title");
  const subEl = document.getElementById("streak-modal-sub");
  const quotaEl = document.getElementById("modal-quota-count");
  const recBtn = document.getElementById("modal-recover-btn");
  const weekStrip = document.getElementById("streak-week-strip");

  const st = userStats.streakState;
  const days = userStats.streakDays || 0;
  const frozen = userStats.frozenDays || 0;
  const left = userStats.monthlyRecoveriesLeft ?? 5;
  const maxRec = userStats.maxMonthlyRecoveries || 5;

  if (quotaEl) quotaEl.innerText = `เหลือ ${left} / ${maxRec} ครั้ง`;

  if (st === "frozen") {
    heroBox.className = "streak-hero-box mode-ice";
    iconEl.innerText = "🧊";
    titleEl.style.color = "#0369a1";
    titleEl.innerText = `ไฟ ${frozen} วัน กลายเป็นน้ำแข็ง!`;
    subEl.style.color = "#0c4a6e";
    subEl.innerHTML = left > 0
      ? `เมื่อวานไม่ได้เข้าติว ไฟเลยแข็งตัว! กดปุ่มด้านล่างเพื่อกู้คืน <b>ภายในวันนี้เท่านั้น</b> (เหลือสิทธิ์ ${left}/${maxRec} ครั้งในเดือนนี้)`
      : `เมื่อวานไม่ได้เข้าติว และสิทธิ์กู้คืนเดือนนี้ครบ ${maxRec}/${maxRec} ครั้งแล้ว ❄️`;
    if (recBtn) {
      recBtn.style.display = "block";
      recBtn.disabled = (left <= 0);
      recBtn.innerText = left > 0
        ? `🔥 ละลายน้ำแข็ง กู้คืนไฟทันที (เหลือสิทธิ์ ${left}/${maxRec})`
        : `หมดสิทธิ์กู้คืนเดือนนี้แล้ว (0/${maxRec})`;
    }
  } else if (st === "active") {
    heroBox.className = "streak-hero-box mode-fire";
    iconEl.innerText = "🔥";
    titleEl.style.color = "#c2410c";
    titleEl.innerText = `ไฟลุกโชน ${days} วันต่อเนื่อง!`;
    subEl.style.color = "#7c2d12";
    subEl.innerText = "วันนี้นิหน่าจุดไฟเรียบร้อยแล้ว เก่งมากคนเก่ง! พรุ่งนี้มาต่อไฟกันอีกนะ 💖";
    if (recBtn) recBtn.style.display = "none";
  } else if (st === "pending") {
    heroBox.className = "streak-hero-box mode-fire";
    iconEl.innerText = "🕯️";
    titleEl.style.color = "#b45309";
    titleEl.innerText = `สะสมมาแล้ว ${days} วัน (รอจุดไฟวันนี้!)`;
    subEl.style.color = "#78350f";
    subEl.innerText = "ทำแบบฝึกหัดหรือข้อสอบอย่างน้อย 1 รอบวันนี้ เพื่อต่อไฟเป็น " + (days + 1) + " วันติด ไม่งั้นพรุ่งนี้ไฟจะเป็นน้ำแข็งนะ!";
    if (recBtn) recBtn.style.display = "none";
  } else {
    heroBox.className = "streak-hero-box mode-fire";
    iconEl.innerText = "🕯️";
    titleEl.style.color = "#475569";
    titleEl.innerText = "เริ่มต้นจุดไฟวันแรกกันเลย!";
    subEl.style.color = "#64748b";
    subEl.innerText = "เข้าติวทุกวันเพื่อสะสมไฟต่อเนื่อง หากเผลอเว้นวัน ไฟจะกลายเป็นน้ำแข็งและกู้คืนได้เดือนละ 5 ครั้งภายในวันที่เป็นน้ำแข็ง";
    if (recBtn) recBtn.style.display = "none";
  }

  // เรนเดอร์ปฏิทิน 7 วัน
  if (weekStrip) {
    const rDays = userStats.recentDays || [];
    weekStrip.innerHTML = rDays.map(d => {
      let cls = "";
      let ico = "⚪";
      if (d.status === "active") { cls = "st-active"; ico = "🔥"; }
      else if (d.status === "recovered") { cls = "st-recovered"; ico = "✨"; }
      else if (d.status === "frozen") { cls = "st-frozen"; ico = "🧊"; }
      else if (d.status === "today_pending") { cls = "st-today"; ico = "🕯️"; }
      return `
        <div class="day-cell ${cls}" title="${d.date}">
          <span class="day-cell-lbl">${d.dayLabel}</span>
          <span class="day-cell-ico">${ico}</span>
          <span class="day-cell-num">${d.dayNum}</span>
        </div>
      `;
    }).join("");
  }
}

function openPsychModal() {
  updatePsychUI();
  openModalAnimated("psych-modal");
}

function closePsychModal() {
  closeModalAnimated("psych-modal");
}

// ---------- ยูทิลิตี้เปิด/ปิด Modal แบบนุ่มนวล ----------
function openModalAnimated(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.style.display = "flex";
  requestAnimationFrame(() => {
    modal.classList.add("open");
  });
}

function closeModalAnimated(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove("open");
  setTimeout(() => {
    if (!modal.classList.contains("open")) {
      modal.style.display = "none";
    }
  }, 260);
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
  const target = document.getElementById("view-" + viewName);
  if (target) target.classList.add("active");
  if (btn) btn.classList.add("active");

  if (viewName === "mock") updateMasteredCountUI();
  if (viewName === "weakness") renderWeaknessAnalysis();
  if (viewName === "rewards") renderRewardShop();
}

function switchSubject(subj, btn) {
  currentSubject = subj;
  document.querySelectorAll(".sub-btn").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderSections();
}

function toggleSection(secIdx) {
  const isCurrentlyOpen = (expandedSectionBySubject[currentSubject] === secIdx);
  expandedSectionBySubject[currentSubject] = isCurrentlyOpen ? -1 : secIdx;

  // ถ้ามี DOM อยู่แล้ว สลับคลาสแบบ Smooth Accordion ทันทีไม่ต้องกระพริบทั้งหน้า
  const blocks = document.querySelectorAll("#sections-container .section-block[data-sec-idx]");
  if (blocks.length > 0) {
    blocks.forEach(block => {
      const idx = Number(block.dataset.secIdx);
      const shouldOpen = (!isCurrentlyOpen && idx === secIdx);
      const wrap = block.querySelector(".section-body-wrap");
      const hint = block.querySelector(".sec-toggle-hint");
      if (wrap) {
        wrap.classList.toggle("collapsed", !shouldOpen);
      }
      block.classList.toggle("collapsed-section", !shouldOpen);
      if (hint) {
        hint.innerText = shouldOpen ? "พับเก็บ ▲" : "แตะเพื่อเปิด ▼";
      }
    });
  } else {
    renderSections();
  }
}

// ---------- ระบบคัดเลือกข้อสอบ (รวม Spaced Repetition & ข้อที่ตอบแบบไม่แน่ใจ) ----------
function getActiveQuestionPool(baseList) {
  const counts = userStats.questionCorrectCounts || {};
  const uncertainSet = new Set(psychState.uncertainQuestionIds || []);
  // ข้อที่ตอบแบบไม่แน่ใจ ต้องตอบถูกเพิ่มอีกจนกว่าจะมั่นใจจริง
  const filtered = baseList.filter(q => {
    const threshold = uncertainSet.has(q.id) ? 4 : 3;
    return (counts[q.id] || 0) <= threshold;
  });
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

  let exactPool = sheetQuestions.filter(q =>
    q.subj === subj &&
    q.section === sectionKey &&
    q.level === levelName &&
    Number(q.round) === Number(roundNum)
  );
  if (exactPool.length >= limit) {
    return [...exactPool].sort(() => 0.5 - Math.random()).slice(0, limit);
  }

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
      <div class="section-block ${isExpanded ? '' : 'collapsed-section'}" data-sec-idx="${sIdx}">
        <div class="section-header ${sec.color}" onclick="toggleSection(${sIdx})">
          <div>
            <h3>${sec.sectionTitle}</h3>
            <p>${sec.sectionSub}</p>
          </div>
          <div class="sec-right-status">
            <span class="sec-badge-pill">${isThisSectionDone ? 'ครบแล้ว 🌟' : `${secCompletedNodes}/${secTotalNodes}`}</span>
            <span class="sec-toggle-hint" style="font-size:0.74rem; opacity:0.9;">${isExpanded ? 'พับเก็บ ▲' : 'แตะเพื่อเปิด ▼'}</span>
          </div>
        </div>
        <div class="section-body-wrap ${isExpanded ? '' : 'collapsed'}">
          <div class="section-body-inner">
            <div class="section-body">
              ${levelsHtml}
            </div>
          </div>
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

  openModalAnimated("lesson-modal");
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
  openModalAnimated("lesson-modal");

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

  // รวมข้อที่เคยตอบถูกแบบไม่แน่ใจ (Metacognition Review)
  (psychState.uncertainQuestionIds || []).forEach(id => {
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
  openModalAnimated("lesson-modal");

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
  currentCombo = 0;
  sessionTopicResults = {};
  sessionWrongIds = [];
  sessionFixedIds = [];
  updateRecallToggleBtn();
  renderQuestion();
}

function updateComboBadge() {
  const badge = document.getElementById("quiz-combo-badge");
  if (!badge) return;
  if (currentCombo >= 2) {
    badge.classList.add("hot");
    badge.innerText = `🔥 Flow Combo x${currentCombo}!`;
  } else if (currentCombo === 1) {
    badge.classList.remove("hot");
    badge.innerText = "✨ ถูก 1 ข้อติด กำลังเข้าโฟลว์";
  } else {
    badge.classList.remove("hot");
    badge.innerText = "🌱 โฟกัสทีละข้อ";
  }
}

function renderQuestion() {
  const q = sessionQuestions[qIdx];
  const correctCount = (userStats.questionCorrectCounts && userStats.questionCorrectCounts[q.id]) || 0;
  const topicLabel = `${q.section} (${q.level})`;
  document.getElementById("q-topic-badge").innerText = `${topicLabel} • ถูกแล้ว ${correctCount}/3 ครั้ง`;
  document.getElementById("q-progress").innerText = `${qIdx + 1}/${sessionQuestions.length}`;
  document.getElementById("q-text").innerText = q.q;

  setQuestionConfidence("sure");
  updateComboBadge();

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
    btn.onclick = (e) => checkAnswer(idx, btn, e);
    optList.appendChild(btn);
  });

  applyActiveRecallVeil();

  document.getElementById("feedback-banner").style.display = "none";
  document.getElementById("next-q-btn").style.display = "none";
}

function checkAnswer(selectedIdx, btn, evt) {
  const q = sessionQuestions[qIdx];
  const topicLabel = `${q.section} (${q.level})`;
  const allBtns = document.querySelectorAll(".opt-item");
  allBtns.forEach(b => b.disabled = true);

  if (!sessionTopicResults[topicLabel]) sessionTopicResults[topicLabel] = { correct: 0, total: 0 };
  sessionTopicResults[topicLabel].total++;

  const chosen = currentShuffledOptions[selectedIdx];
  const fb = document.getElementById("feedback-banner");

  const rect = btn.getBoundingClientRect();
  const cx = (evt && evt.clientX) ? evt.clientX : (rect.left + rect.width / 2);
  const cy = (evt && evt.clientY) ? evt.clientY : (rect.top + rect.height / 2);

  if (chosen.isCorrect) {
    btn.classList.add("correct");
    score++;
    currentCombo++;
    updateComboBadge();

    const comboBonus = currentCombo >= 3 ? 2 : 0;
    const qXP = (q.xp || 10) + comboBonus;
    earnedQuestionXP += qXP;
    sessionTopicResults[topicLabel].correct++;
    sessionFixedIds.push(q.id);

    // เอฟเฟกต์ฟุ้งฟิ้งตอนตอบถูก
    spawnSparkleBurst(cx, cy, currentCombo >= 3 ? "fire" : "pink");
    const mockGemHint = sessionMode === "mock" ? " +2 💎" : "";
    spawnFloatingGain(cx, cy, `+${qXP} XP${mockGemHint}`, "#059669");

    // ตรวจสอบ Metacognition (ตอบถูกแต่กดว่าไม่แน่ใจ -> กัน Illusion of Competence)
    let psychCue = "";
    if (currentConfidence === "unsure") {
      if (!psychState.uncertainQuestionIds.includes(q.id)) {
        psychState.uncertainQuestionIds.push(q.id);
      }
      psychCue = PSYCH_MESSAGES.growthLuckyCorrect[Math.floor(Math.random() * PSYCH_MESSAGES.growthLuckyCorrect.length)];
    } else {
      psychState.uncertainQuestionIds = (psychState.uncertainQuestionIds || []).filter(id => id !== q.id);
      psychCue = PSYCH_MESSAGES.growthCorrect[Math.floor(Math.random() * PSYCH_MESSAGES.growthCorrect.length)];
    }
    savePsychState();

    const newCount = ((userStats.questionCorrectCounts && userStats.questionCorrectCounts[q.id]) || 0) + 1;
    const masterMsg = newCount > 3 ? " <span style='color:#047857;'>(แม่นครบ 4 ครั้งแล้ว! ตัดข้อนี้ออกจากคลังสุ่ม ✅)</span>" : "";
    const comboTag = comboBonus > 0 ? ` <span style='color:#c2410c;'>(Combo +${comboBonus} XP 🔥)</span>` : "";

    fb.style.background = "#dcfce7";
    fb.style.color = "#15803d";
    fb.innerHTML = `
      <b>เก่งมากนิหน่า! (+${qXP} XP${mockGemHint}) 🎉</b>${comboTag}${masterMsg}<br>${q.exp}
      <div class="psych-feedback-note">🧠 ${psychCue}</div>
    `;
  } else {
    btn.classList.add("wrong");
    currentCombo = 0;
    updateComboBadge();

    currentShuffledOptions.forEach((c, i) => {
      if (c.isCorrect) allBtns[i].classList.add("correct");
    });
    sessionWrongIds.push(q.id);

    const growthMsg = PSYCH_MESSAGES.growthWrong[Math.floor(Math.random() * PSYCH_MESSAGES.growthWrong.length)];
    fb.style.background = "#fee2e2";
    fb.style.color = "#b91c1c";
    fb.innerHTML = `
      <b>ยังไม่ถูกน้า จำหลักการไว้นะ 💡</b><br>${q.exp}
      <div class="psych-feedback-note">🌱 ${growthMsg}</div>
    `;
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
  closeModalAnimated("lesson-modal");
}

async function finishSession() {
  closeModal();
  const timeSpentSec = Math.round((Date.now() - sessionStartTime) / 1000);
  let totalEarnedXP = 20 + earnedQuestionXP;

  const earnedStars = computeStars(score, sessionQuestions.length);
  const wasTodayActive = userStats.todayActive;
  const previousStreak = userStats.streakDays || 0;
  const wasFrozen = (userStats.streakState === "frozen");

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

  // Variable-Ratio Reinforcement: สุ่มแจกกล่องพลังใจโบนัส (~35% โอกาสเมื่อทำคะแนนได้ดี)
  let mysteryBonus = null;
  if (score > 0 && Math.random() < 0.35) {
    const bonusXP = [10, 15, 20][Math.floor(Math.random() * 3)];
    const bonusGem = [2, 3, 5][Math.floor(Math.random() * 3)];
    totalEarnedXP += bonusXP;
    earnedGem += bonusGem;
    mysteryBonus = {
      xp: bonusXP,
      gem: bonusGem,
      note: PSYCH_MESSAGES.mysteryNotes[Math.floor(Math.random() * PSYCH_MESSAGES.mysteryNotes.length)]
    };
  }

  if (!userStats.questionCorrectCounts) userStats.questionCorrectCounts = {};
  sessionFixedIds.forEach(id => {
    userStats.questionCorrectCounts[id] = (userStats.questionCorrectCounts[id] || 0) + 1;
  });

  // อัปเดตวันที่ใช้งานวันนี้และคำนวณสถานะไฟ/น้ำแข็งใหม่ทันที
  const todayStr = getBangkokDateStr(0);
  if (!userStats.activeDates) userStats.activeDates = [];
  if (!userStats.activeDates.includes(todayStr)) {
    userStats.activeDates.push(todayStr);
  }
  userStats.todayActive = true;
  recalculateLocalStreakState();

  userStats.totalXP += totalEarnedXP;
  userStats.totalGem += earnedGem;
  psychState.dailyEarnedXP = (psychState.dailyEarnedXP || 0) + totalEarnedXP;
  savePsychState();

  updateTopBarUI();
  updatePsychUI();
  updateMasteredCountUI();
  renderSections();

  const newStreakDisplay = userStats.streakDays || (previousStreak + 1);
  showCelebration(
    totalEarnedXP,
    earnedGem,
    earnedStars,
    !wasTodayActive,
    `${score}/${sessionQuestions.length}`,
    isFirstClear,
    newStreakDisplay,
    wasFrozen,
    mysteryBonus
  );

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
  const uncertainCount = (psychState.uncertainQuestionIds || []).length;
  let hasWeakness = (userStats.wrongQuestionIds || []).length > 0 || uncertainCount > 0;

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
    const totalToDrill = (userStats.wrongQuestionIds || []).length + uncertainCount;
    document.getElementById("wrong-count").innerText = totalToDrill || "หลาย";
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
function showCelebration(xp, gem, earnedStars, isFirstTimeToday, scoreText, isFirstClear, newStreakDisplay, wasFrozen, mysteryBonus) {
  const overlay = document.getElementById("celebration-overlay");
  const flame = document.getElementById("celeb-flame");
  const starsEl = document.getElementById("celeb-stars");
  const title = document.getElementById("celeb-title");
  const sub = document.getElementById("celeb-sub");
  const gemBadge = document.getElementById("celeb-gem");
  const chestBox = document.getElementById("mystery-chest-box");

  starsEl.innerText = "⭐".repeat(earnedStars) + "☆".repeat(3 - earnedStars);

  if (wasFrozen && userStats.streakState === "frozen") {
    flame.innerText = "🧊";
    title.innerText = `ติววันนี้แล้ว! (${scoreText} ข้อ)`;
    sub.innerText = `อย่าลืมกด "ละลายน้ำแข็ง" ภายในวันนี้เพื่อกู้คืนไฟเดิม ${userStats.frozenDays} วันด้วยนะงับ!`;
  } else if (isFirstTimeToday) {
    flame.innerText = "🔥";
    title.innerText = `จุดไฟสำเร็จ! (${newStreakDisplay} วันติด)`;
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

  if (mysteryBonus && chestBox) {
    chestBox.style.display = "block";
    document.getElementById("mystery-chest-title").innerText = `🎁 กล่องสุ่มพลังใจ! (+${mysteryBonus.xp} XP & +${mysteryBonus.gem} Gem)`;
    document.getElementById("mystery-chest-desc").innerText = mysteryBonus.note;
  } else if (chestBox) {
    chestBox.style.display = "none";
  }

  overlay.style.display = "flex";
  spawnConfetti();
}

function closeCelebration() {
  document.getElementById("celebration-overlay").style.display = "none";
}

function spawnConfetti() {
  const colors = ["#ff6b9d", "#ff9600", "#58cc02", "#1cb0f6", "#00cd9c", "#c084fc"];
  for (let i = 0; i < 55; i++) {
    const conf = document.createElement("div");
    conf.className = "confetti";
    conf.style.left = Math.random() * 100 + "vw";
    conf.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    conf.style.animationDuration = (Math.random() * 2 + 1.6) + "s";
    conf.style.borderRadius = Math.random() > 0.5 ? "50%" : "3px";
    document.body.appendChild(conf);
    setTimeout(() => conf.remove(), 3700);
  }
}

// ---------- UI อัปเดต & โหลดข้อมูล ----------
function updateCountdown() {
  const diff = Math.ceil((new Date(APP_CONFIG.EXAM_DATE) - new Date()) / (1000 * 60 * 60 * 24));
  document.getElementById("top-countdown").innerText = diff > 0 ? diff : "0";
}

function updateTopBarUI() {
  document.getElementById("top-xp").innerText = userStats.totalXP || 0;
  document.getElementById("top-gem").innerText = userStats.totalGem || 0;
  document.getElementById("user-level").innerText = Math.floor((userStats.totalXP || 0) / 250) + 1;

  const firePill = document.getElementById("fire-pill");
  const flameIcon = document.getElementById("top-flame");
  const streakNum = document.getElementById("top-streak");
  const iceBanner = document.getElementById("ice-alert-banner");

  firePill.classList.remove("fire-on", "fire-frozen");

  if (userStats.streakState === "frozen") {
    firePill.classList.add("fire-frozen");
    flameIcon.innerText = "🧊";
    streakNum.innerText = userStats.frozenDays || userStats.streakDays || 0;

    if (iceBanner) {
      iceBanner.style.display = "flex";
      document.getElementById("ice-frozen-days").innerText = userStats.frozenDays || 0;
      const left = userStats.monthlyRecoveriesLeft ?? 5;
      const maxRec = userStats.maxMonthlyRecoveries || 5;
      document.getElementById("ice-quota-text").innerText = `${left}/${maxRec}`;

      const recBtn = document.getElementById("ice-recover-btn");
      if (recBtn) {
        recBtn.disabled = (left <= 0);
        recBtn.innerText = left > 0
          ? `🔥 ละลายน้ำแข็ง กู้คืนไฟทันที (เหลือสิทธิ์ ${left}/${maxRec})`
          : `หมดสิทธิ์กู้คืนเดือนนี้แล้ว (0/${maxRec})`;
      }
    }
  } else {
    if (iceBanner) iceBanner.style.display = "none";
    streakNum.innerText = userStats.streakDays || 0;
    if (userStats.streakState === "active" || userStats.todayActive) {
      firePill.classList.add("fire-on");
      flameIcon.innerText = "🔥";
    } else {
      flameIcon.innerText = "🕯️";
    }
  }
}

function applyDataToApp(data) {
  userStats = { ...userStats, ...data };
  recalculateLocalStreakState();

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
  updatePsychUI();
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
    recalculateLocalStreakState();
    updateTopBarUI();
    updatePsychUI();
    renderSections();
  }
}

// เริ่มต้นแอป
document.addEventListener("DOMContentLoaded", () => {
  initAmbientSparkles();
  loadPsychState();
  updateCountdown();
  updatePsychUI();
  startFocusTracker();

  const cached = SheetAPI.loadCache();
  if (cached) {
    applyDataToApp(cached);
  } else {
    recalculateLocalStreakState();
    updateTopBarUI();
    renderSections();
  }
  loadUserStats();
});
