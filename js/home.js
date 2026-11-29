// Trang chủ: hiển thị danh sách đề theo năm, mỗi đề là 1 thẻ dẫn tới quiz.html?exam=<id>
(function () {
  "use strict";

  var exams = (window.EXAMS || []).slice().sort(function (a, b) {
    return b.year - a.year || a.month - b.month; // năm mới nhất trước, trong năm: tháng tăng dần
  });

  function countQuestions(exam) {
    return exam.sections.reduce(function (sum, s) { return sum + s.questions.length; }, 0);
  }

  function card(exam) {
    var total = countQuestions(exam);
    var best = Store.get("n3:best:" + exam.id, null);
    var badge = best
      ? '<span class="badge done">Cao nhất: ' + best.score + "/" + best.total + "</span>"
      : '<span class="badge">Chưa làm</span>';
    return (
      '<a class="exam-card" href="quiz.html?exam=' + encodeURIComponent(exam.id) + '">' +
        '<span class="exam-month"><b>' + exam.month + "</b>月</span>" +
        '<span class="exam-info">' +
          "<strong>Đề tháng " + exam.month + "/" + exam.year + "</strong>" +
          "<small>" + total + " câu · " + exam.sections.length + " phần</small>" +
        "</span>" +
        badge +
        '<span class="exam-go" aria-hidden="true">→</span>' +
      "</a>"
    );
  }

  var list = document.getElementById("exam-list");
  if (!exams.length) {
    list.innerHTML = '<p class="notice">Chưa có đề nào. Hãy kiểm tra thư mục <code>data/</code>.</p>';
    return;
  }

  var html = "";
  var currentYear = null;
  exams.forEach(function (exam) {
    if (exam.year !== currentYear) {
      if (currentYear !== null) html += "</div></section>";
      currentYear = exam.year;
      html += '<section class="year-block"><h2 class="year-title">' + exam.year +
              '<small>年</small></h2><div class="exam-grid">';
    }
    html += card(exam);
  });
  html += "</div></section>";
  list.innerHTML = html;

  // Thống kê nhanh
  var totalQ = exams.reduce(function (s, e) { return s + countQuestions(e); }, 0);
  var doneCount = exams.filter(function (e) { return Store.get("n3:best:" + e.id, null); }).length;
  document.getElementById("stats").innerHTML =
    "<li>" + exams.length + " đề</li><li>" + totalQ + " câu</li><li>Đã làm " + doneCount + "/" + exams.length + "</li>";
})();
