// =========================================================
// Google Apps Script API สำหรับ "ฐานข้อมูลติว ก.พ. นิหน่า"
// รองรับทั้งชีทแบบ 9 คอลัมน์ (ไม่มีคอลัมน์รอบ) และ 10 คอลัมน์ (มีคอลัมน์รอบ) อัตโนมัติ
// =========================================================

function readQuestionsFromSheet(ss, sheetName, subjCode) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];

  const allRows = sheet.getDataRange().getValues();
  if (allRows.length < 2) return [];

  const headers = allRows[0].map(h => String(h || "").toLowerCase().trim());
  const rows = allRows.slice(1);

  // ตรวจจับอัตโนมัติว่าคอลัมน์ C (index 2) เป็น "รอบ (Round)" หรือ "XP"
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

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("Progress");
  const rows = sheet ? sheet.getDataRange().getValues().slice(1) : [];

  const tz = "Asia/Bangkok";
  const todayStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = Utilities.formatDate(yesterday, tz, "yyyy-MM-dd");

  let totalXP = 0;
  let totalGem = 0;
  let totalStudySec = 0;
  let completedLessons = new Set();
  let lessonStars = {};
  let activeDates = new Set();
  let topicStats = {};
  let wrongQuestionIds = new Set();
  let questionCorrectCounts = {};
  let redeemedRewards = [];

  rows.forEach(r => {
    const rawDate = r[0];
    if (!rawDate) return;
    const dateStr = (rawDate instanceof Date)
      ? Utilities.formatDate(rawDate, tz, "yyyy-MM-dd")
      : String(rawDate).substring(0, 10);

    const lessonId = String(r[1]);
    const subject  = String(r[2]);
    const scoreVal = Number(r[3]) || 0;
    const totalVal = Number(r[4]) || 0;
    const xp       = Number(r[5]) || 0;
    const timeSec  = Number(r[6]) || 0;
    const metaStr  = r[7] ? String(r[7]) : "";
    const gem      = Number(r[8]) || 0;

    if (lessonId === "REDEEM") {
      totalGem += gem;
      redeemedRewards.push({ date: dateStr, reward: subject, cost: Math.abs(gem) });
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

  const todayActive = activeDates.has(todayStr);
  let streakDays = 0;
  let checkDate = new Date();
  if (!todayActive) {
    if (activeDates.has(yesterdayStr)) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
  }
  if (todayActive || activeDates.has(yesterdayStr)) {
    while (true) {
      const dStr = Utilities.formatDate(checkDate, tz, "yyyy-MM-dd");
      if (activeDates.has(dStr)) {
        streakDays++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }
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
    streakDays: streakDays,
    todayActive: todayActive,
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
