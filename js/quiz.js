// Trang làm bài: đọc ?exam=<id>, dựng câu hỏi từ window.EXAMS, chấm điểm khi nộp bài.
(function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  var examId = params.get("exam");
  var exam = (window.EXAMS || []).find(function (e) { return e.id === examId; });

  var $ = function (id) { return document.getElementById(id); };
  var quizEl = $("quiz");

  if (!exam) {
    document.title = "Không tìm thấy đề";
    $("exam-title").textContent = "Không tìm thấy đề";
    $("submit-btn").hidden = true;
    quizEl.innerHTML = '<p class="notice">Không tìm thấy đề này. <a href="index.html">← Về trang chủ chọn đề</a></p>';
    return;
  }

  /* ---------- Dữ liệu & trạng thái ---------- */
  var PROGRESS_KEY = "n3:progress:" + exam.id;
  var BEST_KEY = "n3:best:" + exam.id;

  var questions = [];
  exam.sections.forEach(function (s) {
    s.questions.forEach(function (q) { questions.push({ sec: s.no, n: q.n, a: q.a }); });
  });
  var total = questions.length;

  var saved = Store.get(PROGRESS_KEY, {}) || {};
  var answers = {};        // { số câu: đáp án đã chọn (1-4) }
  Object.keys(saved.answers || {}).forEach(function (n) {
    var v = saved.answers[n];
    if (v >= 1 && v <= 4) answers[n] = v;
  });
  var submitted = !!saved.submitted;

  /* ---------- Đồng hồ đếm ngược ---------- */
  // Mặc định 30 phút; muốn đề nào khác thì thêm timeLimit: 45 * 60 (giây) vào file data của đề đó.
  var TIME_LIMIT = exam.timeLimit || 30 * 60;
  var WARN_AT = 5 * 60;                  // còn 5 phút thì cảnh báo
  var startedAt = saved.startedAt || 0;  // mốc bắt đầu (ms) – lưu lại để tải lại trang không bị reset giờ
  var warned = !!saved.warned;           // đã hiện cảnh báo chưa
  var timedOut = !!saved.timedOut;       // bài có bị tự nộp do hết giờ không
  var elapsed = saved.elapsed || 0;      // số giây đã làm (chỉ có sau khi nộp)
  var timerId = null;

  /* ---------- Tiện ích ---------- */
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  // {từ} -> <u>từ</u>; （　　） -> ô trống
  function fmt(s) {
    return esc(s)
      .replace(/\{(.+?)\}/g, "<u>$1</u>")
      .replace(/（\s*）/g, '<span class="blank" role="img" aria-label="chỗ trống"></span>');
  }
  function persist() {
    Store.set(PROGRESS_KEY, {
      answers: answers, submitted: submitted,
      startedAt: startedAt, warned: warned, timedOut: timedOut, elapsed: elapsed
    });
  }
  function answeredCount() { return Object.keys(answers).length; }

  /* ---------- Dựng giao diện ---------- */
  function optionColsClass(secNo) {
    if (secNo === 5) return "cols-1";
    if (secNo === 4) return "cols-2";
    return "cols-4";
  }

  function renderQuestion(sec, q) {
    var picked = answers[q.n];
    var state = "";
    if (submitted) state = picked === q.a ? " is-correct" : " is-wrong";

    var head = sec.no === 5
      ? '<p class="q-word">' + fmt(q.q) + "</p>"
      : '<p class="q-text">' + fmt(q.q) + "</p>";

    var opts = q.o.map(function (text, i) {
      var v = i + 1;
      var cls = "opt";
      if (submitted) {
        if (v === q.a) cls += " right";
        else if (v === picked) cls += " wrong";
      }
      return (
        '<label class="' + cls + '">' +
          '<input type="radio" name="q' + q.n + '" value="' + v + '" data-n="' + q.n + '"' +
            (picked === v ? " checked" : "") + (submitted ? " disabled" : "") + ">" +
          '<span class="opt-no">' + v + "</span>" +
          '<span class="opt-text">' + fmt(text) + "</span>" +
        "</label>"
      );
    }).join("");

    var feedback = "";
    if (submitted) {
      if (picked === q.a) feedback = '<p class="q-feedback ok">✓ Chính xác</p>';
      else if (picked) feedback = '<p class="q-feedback bad">✗ Bạn chọn ' + picked + " — đáp án đúng: <b>" + q.a + "</b></p>";
      else feedback = '<p class="q-feedback bad">— Chưa trả lời · đáp án đúng: <b>' + q.a + "</b></p>";
    }

    return (
      '<article class="q' + state + '" id="q-' + q.n + '" role="group" aria-label="Câu ' + q.n + '">' +
        '<div class="q-head"><span class="q-num">' + q.n + "</span>" + head + "</div>" +
        '<div class="opts ' + optionColsClass(sec.no) + '">' + opts + "</div>" +
        feedback +
      "</article>"
    );
  }

  function renderQuiz() {
    quizEl.innerHTML = exam.sections.map(function (sec) {
      return (
        '<section class="section" id="sec-' + sec.no + '">' +
          '<header class="section-head">' +
            '<h2>' + esc(sec.title) + "</h2>" +
            '<p class="instr-jp">' + fmt(sec.instruction.replace(/＿＿＿/g, "{　　　}")) + "</p>" +
            '<p class="instr-vi">' + esc(sec.hint) + "</p>" +
          "</header>" +
          sec.questions.map(function (q) { return renderQuestion(sec, q); }).join("") +
        "</section>"
      );
    }).join("");
  }

  function renderNav() {
    $("nav-grid").innerHTML = questions.map(function (q) {
      var cls = "nav-item";
      if (submitted) cls += answers[q.n] === q.a ? " correct" : " wrong";
      else if (answers[q.n]) cls += " done";
      return '<a class="' + cls + '" href="#q-' + q.n + '" data-n="' + q.n + '">' + q.n + "</a>";
    }).join("");
  }

  function updateProgress() {
    var n = answeredCount();
    $("answered").textContent = n;
    $("total").textContent = total;
    $("bar-fill").style.width = (n / total * 100) + "%";
    $("nav-count").textContent = "(" + n + "/" + total + ")";
    renderNav();
  }

  function renderResult() {
    var box = $("result");
    if (!submitted) { box.hidden = true; box.innerHTML = ""; return; }

    var score = 0;
    var perSection = exam.sections.map(function (sec) {
      var ok = sec.questions.filter(function (q) { return answers[q.n] === q.a; }).length;
      score += ok;
      return { title: sec.title, ok: ok, all: sec.questions.length };
    });
    var pct = Math.round(score / total * 100);
    var msg = pct >= 90 ? "Rất tốt!" : pct >= 70 ? "Khá tốt" : pct >= 50 ? "Cần ôn thêm" : "Hãy xem lại các câu sai bên dưới";

    box.innerHTML =
      '<div class="result-top">' +
        '<div class="score"><b>' + score + "</b><span>/" + total + "</span></div>" +
        '<div><p class="result-pct">' + pct + "% đúng</p><p class=\"result-msg\">" + msg + "</p>" +
          '<p class="result-time">⏱ Thời gian: ' + fmtTime(elapsed) + " / " + fmtTime(TIME_LIMIT) +
          (timedOut ? " · hết giờ, bài được tự động nộp" : "") + "</p></div>" +
      "</div>" +
      '<ul class="breakdown">' +
        perSection.map(function (s) {
          return "<li><span>" + esc(s.title) + '</span><span class="mini"><i style="width:' + (s.ok / s.all * 100) +
                 '%"></i></span><span>' + s.ok + "/" + s.all + "</span></li>";
        }).join("") +
      "</ul>" +
      '<div class="result-actions">' +
        '<label class="toggle"><input type="checkbox" id="only-wrong"> Chỉ hiện câu sai</label>' +
        '<button type="button" class="btn" id="retry-btn">Làm lại đề này</button>' +
        '<a class="btn" href="index.html">Chọn đề khác</a>' +
      "</div>";
    box.hidden = false;

    $("retry-btn").addEventListener("click", reset);
    $("only-wrong").addEventListener("change", function (e) {
      quizEl.classList.toggle("only-wrong", e.target.checked);
    });
  }

  function renderAll() {
    $("exam-title").textContent = exam.title;
    document.title = exam.title + " – Làm bài";
    $("submit-btn").textContent = submitted ? "Làm lại" : "Nộp bài";
    $("submit-btn").classList.toggle("primary", !submitted);
    quizEl.classList.remove("only-wrong");
    renderQuiz();
    renderResult();
    updateProgress();
  }

  /* ---------- Hành động ---------- */
  function doSubmit(byTimeout) {
    submitted = true;
    timedOut = byTimeout === true;
    elapsed = Math.min(TIME_LIMIT, Math.round((Date.now() - startedAt) / 1000));
    stopTimer();
    hideTimeWarning();
    var score = questions.filter(function (q) { return answers[q.n] === q.a; }).length;
    var best = Store.get(BEST_KEY, null);
    if (!best || score >= best.score) {
      Store.set(BEST_KEY, { score: score, total: total, date: new Date().toISOString() });
    }
    persist();
    renderAll();
    var box = $("result");
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    box.focus({ preventScroll: true });
  }

  function reset() {
    answers = {};
    submitted = false;
    warned = false;
    timedOut = false;
    elapsed = 0;
    startedAt = Date.now();   // bắt đầu tính giờ lại từ đầu
    persist();
    renderAll();
    startTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- Hàm đồng hồ ---------- */
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  var warnTimer = null;
  function showTimeWarning() {
    var box = $("time-warning");
    box.textContent = "⏰ Sắp hết giờ! Chỉ còn " + Math.round(WARN_AT / 60) + " phút.";
    box.hidden = false;
    clearTimeout(warnTimer);
    warnTimer = setTimeout(hideTimeWarning, 10000); // tự ẩn sau 10 giây
  }
  function hideTimeWarning() {
    clearTimeout(warnTimer);
    $("time-warning").hidden = true;
  }

  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
    var box = $("timer");
    box.classList.remove("warn");
    box.classList.toggle("done", submitted);
    if (submitted) $("timer-text").textContent = "✓ " + fmtTime(elapsed);
  }

  function tick() {
    var left = TIME_LIMIT - (Date.now() - startedAt) / 1000; // tính theo đồng hồ hệ thống nên không bị lệch
    $("timer-text").textContent = fmtTime(left);
    $("timer").classList.toggle("warn", left <= WARN_AT);

    if (left <= WARN_AT && !warned) {
      warned = true;
      persist();
      showTimeWarning();
    }
    if (left <= 0) {
      if (dialog.open) dialog.close();
      doSubmit(true); // hết giờ → tự nộp
    }
  }

  function startTimer() {
    clearInterval(timerId);
    $("timer").classList.remove("done");
    if (submitted) { stopTimer(); return; }
    if (!startedAt) { startedAt = Date.now(); persist(); }
    tick();
    if (!submitted) timerId = setInterval(tick, 250);
  }

  function firstUnanswered() {
    for (var i = 0; i < questions.length; i++) if (!answers[questions[i].n]) return questions[i].n;
    return null;
  }

  var dialog = $("confirm-dialog");
  function askConfirm() {
    var left = total - answeredCount();
    var msg = "Bạn còn " + left + " câu chưa trả lời (những câu này sẽ tính là sai).";
    if (typeof dialog.showModal !== "function") {
      if (window.confirm(msg + " Vẫn nộp bài?")) doSubmit();
      return;
    }
    $("confirm-text").textContent = msg;
    dialog.showModal();
  }

  $("submit-btn").addEventListener("click", function () {
    if (submitted) { reset(); return; }
    if (answeredCount() < total) askConfirm(); else doSubmit();
  });
  $("dlg-ok").addEventListener("click", function () { dialog.close(); doSubmit(); });
  $("dlg-back").addEventListener("click", function () {
    dialog.close();
    var n = firstUnanswered();
    if (n) $("q-" + n).scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Chọn đáp án (event delegation)
  quizEl.addEventListener("change", function (e) {
    var t = e.target;
    if (!t.matches('input[type="radio"]') || submitted) return;
    answers[t.dataset.n] = Number(t.value);
    persist();
    updateProgress();
  });

  // Danh sách câu: cuộn mượt tới câu được bấm
  $("nav-grid").addEventListener("click", function (e) {
    var a = e.target.closest("a.nav-item");
    if (!a) return;
    e.preventDefault();
    $("q-" + a.dataset.n).scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Màn hình rộng: danh sách câu luôn mở; màn hình nhỏ: thu gọn
  var wide = window.matchMedia("(min-width: 960px)");
  function syncNav() { $("nav-details").open = wide.matches; }
  syncNav();
  if (wide.addEventListener) wide.addEventListener("change", syncNav);

  renderAll();
  startTimer(); // bắt đầu đếm ngược ngay khi vào đề
})();
