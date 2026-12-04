# 👩‍🎓 เว็บติวสอบ ก.พ. ภาค ก. — นิหน่า (GitHub Pages Edition)

โปรเจกต์นี้แยกโครงสร้างจากไฟล์ HTML เดี่ยวบน Google Sites ออกมาเป็นเว็บแอปแบบ Modular สำหรับโฮสต์บน **GitHub Pages** โดยยังคงใช้ **Google Sheets + Google Apps Script** เป็นฐานข้อมูลและ API หลังบ้านเหมือนเดิม

## 📁 โครงสร้างไฟล์
```
ninha-exam-prep/
├── index.html            # หน้าเว็บหลัก + รองรับ Add to Home Screen (PWA)
├── manifest.json         # ค่าตั้งแอปมือถือ (เปิดเต็มจอเหมือนแอปจริง)
├── css/
│   └── style.css         # สไตล์ทั้งหมด
├── js/
│   ├── config.js         # SCRIPT_URL, วันสอบ, ร้านแลกรางวัล, ข้อสอบสำรอง
│   ├── curriculum.js     # โครงสร้างบทเรียน 5 วิชา (Sections & Levels)
│   ├── api.js            # ตัวเชื่อมต่อ Apps Script + LocalStorage Cache
│   └── app.js            # ลอจิกหลักทั้งหมด (เส้นทางเรียน, สอบจำลอง, จุดอ่อน, รางวัล)
└── appscript/
    └── Code.gs           # โค้ด Apps Script เวอร์ชันอัปเกรด (ตรวจจับชีท 9 หรือ 10 คอลัมน์อัตโนมัติ)
```

## 🚀 วิธีอัปขึ้น GitHub Pages
1. สร้าง Repository ใหม่บน GitHub (เช่น `ninha-exam-prep`) แบบ Public
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ขึ้นไปที่ Root ของ Repository (ให้ `index.html` อยู่ชั้นนอกสุด)
3. ไปที่ **Settings → Pages**
4. ในหัวข้อ **Build and deployment → Branch** เลือก `main` และโฟลเดอร์ `/ (root)` แล้วกด **Save**
5. รอประมาณ 1–2 นาที จะได้ลิงก์ `https://<username>.github.io/ninha-exam-prep/` พร้อมใช้งานทันที!

## 💡 จุดที่อัปเกรดเพิ่มจาก Google Sites เดิม
- **เปิดเร็วทันใจ (Cache-First):** เก็บข้อมูลล่าสุดไว้ใน `localStorage` เปิดมาเห็นสถิติและด่านทันที แล้วค่อยซิงค์ข้อมูลใหม่จาก Google Sheet เบื้องหลัง (มีจุดสีเขียว/ส้มที่มุมบนซ้ายบอกสถานะซิงค์)
- **ไม่มีปัญหา iframe ของ Google Sites:** มือถือแสดงผลเต็มจอ, Modal ลอยกลางจอเป๊ะ, กด **Add to Home Screen** บน iPhone/Android เปิดเหมือนแอปจริงได้
- **แก้บั๊กคอลัมน์ชีทไม่ตรงกัน:** ใน `appscript/Code.gs` เพิ่มระบบตรวจจับอัตโนมัติว่าชีทข้อสอบมี 9 คอลัมน์ (แบบที่ใช้อยู่จริงตอนนี้) หรือ 10 คอลัมน์ (มีคอลัมน์ `รอบ`) ป้องกันข้อมูลเลื่อน
