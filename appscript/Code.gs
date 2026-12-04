// =========================================================
// Google Apps Script API สำหรับ "ฐานข้อมูลติว ก.พ. นิหน่า"
// รองรับชีทแบบ 9 หรือ 10 คอลัมน์อัตโนมัติ + ระบบไฟต่อเนื่อง & น้ำแข็ง (กู้คืนได้ 5 ครั้ง/เดือน ภายในวันที่เป็นน้ำแข็ง)
// =========================================================

const MAX_MONTHLY_RECOVERIES = 5;

function readQuestionsFromSheet(ss, sheetName, subjCode) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];

  const allRows = sheet.getDataRange().getValues();
  if (allRows.length < 2) return [];

  const headers = allRows[0].map(h => String(h || "").toLowerCase().trim());
  const rows = allRows.slice(1);

  const hasRoundCol = headers[2] && (headers[2].includes("รอบ") || headers[2].includes("round"));

  let list = [];
  rows.forEach((r, idx) => {
    const roundVal = hasRoundCol ? (Number(r[2]) || 0) : 0;
    const xpVal    = hasRoundCol ? (Number(r[3]) || 10) : (Number(r[2]) || 10);
    const qText    = String((hasRoundCol ? r[4] : r[3]) || "").trim();
    if (!qText) return;

    const optStart = hasRoundCol ? 5 : 4;
    const expIdx   = hasRoundCol ? 9 : 8;

    list.push({
      id: `${subjCode}_${idx + 1}`,
      subj: subjCode,
      section: String(r[0] || "ทั่วไป").trim(),
      level: String(r[1] || "ระดับ 1").trim(),
      round: roundVal,
      xp: xpVal,
      q: qText,
      correctOpt: String(r[optStart] || "").trim(),
      opts: [
        String(r[optStart]     || "").trim(),
        String(r[optStart + 1] || "").trim(),
        String(r[optStart + 2] || "").trim(),
        String(r[optStart + 3] || "").trim()
      ].filter(o => o !== ""),
      exp: String(r[expIdx] || "").trim()
    });
  });

  return list;
}

function calcStars(score, total) {
  if (!total || total <= 0 || score <= 0) return 0;
  const ratio = score / total;
  if (ratio === 1) return 3;
  if (ratio >= 0.6) return 2;
  return 1;
}

function formatDateTz(dateObj, tz) {
  return Utilities.formatDate(dateObj, tz, "yyyy-MM-dd");
}

function getThaiDayShort(dateObj, tz) {
  const dow = Number(Utilities.formatDate(dateObj, tz, "u")); // 1=Mon ... 7=Sun
  const map = { 1: "จ.", 2: "อ.", 3: "พ.", 4: "พฤ.", 5: "ศ.", 6: "ส.", 7: "อา." };
  return map[dow] || "";
}

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("Progress");
  const rows = sheet ? sheet.getDataRange().getValues().slice(1) : [];

  const tz = "Asia/Bangkok";
  const now = new Date();
  const todayStr = formatDateTz(now, tz);
  const currentMonthStr = todayStr.substring(0, 7);

  const yesterday = new Date(now.getTime());
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = formatDateTz(yesterday, tz);

  const dayBeforeYesterday = new Date(now.getTime());
  dayBeforeYesterday.setDate(dayBeforeYesterday.getDate() - 2);
  const dayBeforeYesterdayStr = formatDateTz(dayBeforeYesterday, tz);

  let totalXP = 0;
  let totalGem = 0;
  let totalStudySec = 0;
  let completedLessons = new Set();
  let lessonStars = {};
  let activeDates = new Set();
  let recoveredDates = new Set();
  let recoveredDatesThisMonth = new Set();
  let topicStats = {};
  let wrongQuestionIds = new Set();
  let questionCorrectCounts = {};
  let redeemedRewards = [];

  rows.forEach(r => {
    const rawDate = r[0];
    if (!rawDate) return;
    const dateStr = (rawDate instanceof Date)
      ? formatDateTz(rawDate, tz)
      : String(rawDate).substring(0, 10);

    const lessonId = String(r[1] || "").trim();
    const subject  = String(r[2] || "").trim();
    const scoreVal = Number(r[3]) || 0;
    const totalVal = Number(r[4]) || 0;
    const xp       = Number(r[5]) || 0;
    const timeSec  = Number(r[6]) || 0;
    const metaStr  = r[7] ? String(r[7]) : "";
    const gem      = Number(r[8]) || 0;

    if (lessonId === "REDEEM") {
      totalGem += gem;
      redeemedRewards.push({ date: dateStr, reward: subject, cost: Math.abs(gem) });
    } else if (lessonId === "STREAK_RECOVER") {
      let targetDate = "";
      let recMonth = dateStr.substring(0, 7);
      if (metaStr) {
        try {
          const meta = JSON.parse(metaStr);
          if (meta.recoveredDate) targetDate = String(meta.recoveredDate).substring(0, 10);
          if (meta.recoverMonth) recMonth = String(meta.recoverMonth).substring(0, 7);
        } catch (err) {}
      }
      if (targetDate) {
        recoveredDates.add(targetDate);
      }
      if (recMonth === currentMonthStr) {
        recoveredDatesThisMonth.add(targetDate || dateStr);
      }
    } else {
      totalXP += xp;
      totalGem += gem;
      totalStudySec += timeSec;
      activeDates.add(dateStr);

      if (lessonId && !lessonId.startsWith("Mock_") && lessonId !== "Weakness_Drill") {
        completedLessons.add(lessonId);
        const st = calcStars(scoreVal, totalVal);
        if (lessonStars[lessonId] === undefined || st > lessonStars[lessonId]) {
          lessonStars[lessonId] = st;
        }
      }

      if (metaStr) {
        try {
          const meta = JSON.parse(metaStr);
          if (meta.topics) {
            for (let t in meta.topics) {
              if (!topicStats[t]) topicStats[t] = { correct: 0, total: 0 };
              topicStats[t].correct += meta.topics[t].correct;
              topicStats[t].total += meta.topics[t].total;
            }
          }
          if (meta.wrongIds) meta.wrongIds.forEach(id => wrongQuestionIds.add(id));
          if (meta.fixedIds) {
            meta.fixedIds.forEach(id => {
              wrongQuestionIds.delete(id);
              questionCorrectCounts[id] = (questionCorrectCounts[id] || 0) + 1;
            });
          }
        } catch (err) {}
      }
    }
  });

  // ฟังก์ชันนับวันต่อเนื่องย้อนหลัง (วันที่กู้คืนน้ำแข็งจะทำหน้าที่เป็นสะพานเชื่อมให้ไฟไม่ขาด)
  function countStreakEndingAt(endDateObj) {
    let count = 0;
    let cursor = new Date(endDateObj.getTime());
    while (true) {
      const dStr = formatDateTz(cursor, tz);
      if (activeDates.has(dStr)) {
        count++;
        cursor.setDate(cursor.getDate() - 1);
      } else if (recoveredDates.has(dStr)) {
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return count;
  }

  const todayActive = activeDates.has(todayStr);
  const yesterdayProtected = activeDates.has(yesterdayStr) || recoveredDates.has(yesterdayStr);
  const dayBeforeYesterdayProtected = activeDates.has(dayBeforeYesterdayStr) || recoveredDates.has(dayBeforeYesterdayStr);

  const monthlyRecoveriesUsed = recoveredDatesThisMonth.size;
  const monthlyRecoveriesLeft = Math.max(0, MAX_MONTHLY_RECOVERIES - monthlyRecoveriesUsed);

  let streakState = "broken"; // "active" | "pending" | "frozen" | "broken"
  let streakDays = 0;
  let frozenDays = 0;
  let canRecoverToday = false;
  let recoveryTargetDate = "";

  if (yesterdayProtected) {
    if (todayActive) {
      streakState = "active";
      streakDays = countStreakEndingAt(now);
    } else {
      streakState = "pending";
      streakDays = countStreakEndingAt(yesterday);
    }
  } else if (dayBeforeYesterdayProtected) {
    const trapped = countStreakEndingAt(dayBeforeYesterday);
    if (trapped > 0) {
      streakState = "frozen";
      frozenDays = trapped;
      streakDays = todayActive ? (trapped + 1) : trapped;
      canRecoverToday = (monthlyRecoveriesLeft > 0);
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

  // สร้างประวัติ 7 วันล่าสุดสำหรับแสดงบนปฏิทินไฟและน้ำแข็ง
  let recentDays = [];
  for (let offset = 6; offset >= 0; offset--) {
    let d = new Date(now.getTime());
    d.setDate(d.getDate() - offset);
    let dStr = formatDateTz(d, tz);
    let status = "missed";
    if (activeDates.has(dStr)) {
      status = "active";
    } else if (recoveredDates.has(dStr)) {
      status = "recovered";
    } else if (dStr === yesterdayStr && streakState === "frozen") {
      status = "frozen";
    } else if (dStr === todayStr) {
      status = "today_pending";
    }
    recentDays.push({
      date: dStr,
      dayLabel: getThaiDayShort(d, tz),
      dayNum: Number(dStr.slice(-2)),
      status: status
    });
  }

  const allQuestions = [
    ...readQuestionsFromSheet(ss, "Math", "math"),
    ...readQuestionsFromSheet(ss, "Thai", "thai"),
    ...readQuestionsFromSheet(ss, "English", "english"),
    ...readQuestionsFromSheet(ss, "General", "general"),
    ...readQuestionsFromSheet(ss, "Law", "law")
  ];

  const cSheet = ss.getSheetByName("Cheers");
  let cheersList = [];
  if (cSheet) {
    const cRows = cSheet.getDataRange().getValues().slice(1);
    cheersList = cRows.map(r => String(r[0] || "").trim()).filter(s => s !== "");
  }

  const result = {
    serverDate: todayStr,
    serverMonth: currentMonthStr,
    streakDays: streakDays,
    todayActive: todayActive,
    streakState: streakState,
    frozenDays: frozenDays,
    canRecoverToday: canRecoverToday,
    recoveryTargetDate: recoveryTargetDate,
    monthlyRecoveriesUsed: monthlyRecoveriesUsed,
    monthlyRecoveriesLeft: monthlyRecoveriesLeft,
    maxMonthlyRecoveries: MAX_MONTHLY_RECOVERIES,
    recentDays: recentDays,
    activeDates: Array.from(activeDates),
    recoveredDates: Array.from(recoveredDates),
    totalXP: totalXP,
    totalGem: totalGem,
    totalStudyMinutes: Math.round(totalStudySec / 60),
    completedLessons: Array.from(completedLessons),
    lessonStars: lessonStars,
    topicStats: topicStats,
    wrongQuestionIds: Array.from(wrongQuestionIds),
    questionCorrectCounts: questionCorrectCounts,
    redeemedRewards: redeemedRewards.reverse(),
    questions: allQuestions,
    cheers: cheersList
  };

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Progress");
  if (!sheet) {
    sheet = ss.insertSheet("Progress");
    sheet.appendRow(["Date", "LessonID", "Subject", "Score", "Total", "XP", "TimeSec", "MetaJSON", "Gem"]);
  }

  const params = JSON.parse(e.postData.contents);
  const tz = "Asia/Bangkok";
  const nowStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm:ss");

  sheet.appendRow([
    nowStr,
    params.lessonId || "",
    params.subject || "",
    params.score || 0,
    params.total || 0,
    params.xp || 0,
    params.timeSec || 0,
    params.meta ? JSON.stringify(params.meta) : "",
    params.gem || 0
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ status: "success" }))
    .setMimeType(ContentService.MimeType.JSON);
}
