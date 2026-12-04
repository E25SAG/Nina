// =========================================================
// API Layer เชื่อมต่อ Google Apps Script + LocalStorage Cache
// =========================================================

const SheetAPI = {
  loadCache() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  saveCache(data) {
    try {
      localStorage.setItem(APP_CONFIG.CACHE_KEY, JSON.stringify(data));
    } catch (e) {
      // ignore quota errors
    }
  },

  async fetchStats() {
    const res = await fetch(APP_CONFIG.SCRIPT_URL, {
      method: "GET",
      redirect: "follow"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    this.saveCache(data);
    return data;
  },

  async saveProgress(payload) {
    // ใช้ text/plain เพื่อหลีกเลี่ยง CORS Preflight (OPTIONS) ของ Google Apps Script
    const res = await fetch(APP_CONFIG.SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }
};
