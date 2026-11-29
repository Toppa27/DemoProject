// Lưu điểm cao nhất và tiến độ làm bài vào localStorage.
// Bọc try/catch vì localStorage có thể bị chặn (chế độ ẩn danh, file://...).
window.Store = {
  get: function (key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set: function (key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* bỏ qua */ }
  },
  remove: function (key) {
    try { localStorage.removeItem(key); } catch (e) { /* bỏ qua */ }
  }
};
