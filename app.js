const STORAGE_KEY = "homework-checker-students-v1";
const DEFAULT_STUDENT = "未命名学生";
const problems = window.HOMEWORK_PROBLEMS.map((item) => ({
  ...item,
  expanded: false,
  status: "ungraded",
}));

const listEl = document.querySelector("#problemList");
const gridEl = document.querySelector("#numberGrid");
const searchInput = document.querySelector("#searchInput");
const summaryEl = document.querySelector("#summary");
const studentNameInput = document.querySelector("#studentNameInput");
const studentSelect = document.querySelector("#studentSelect");
const saveStudentBtn = document.querySelector("#saveStudentBtn");
const switchStudentBtn = document.querySelector("#switchStudentBtn");
const exportStudentBtn = document.querySelector("#exportStudentBtn");
const clearRecordsBtn = document.querySelector("#clearRecordsBtn");
const filterButtons = [...document.querySelectorAll(".filter")];

let activeId = problems[0]?.id ?? null;
let activeFilter = "all";
let query = "";
let records = loadRecords();
let currentStudent = records.lastStudent || DEFAULT_STUDENT;

function loadRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      lastStudent: saved.lastStudent || DEFAULT_STUDENT,
      students: saved.students || {},
    };
  } catch {
    return { lastStudent: DEFAULT_STUDENT, students: {} };
  }
}

function saveRecords() {
  records.lastStudent = currentStudent;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function ensureStudent(name) {
  const cleanName = name.trim() || DEFAULT_STUDENT;
  if (!records.students[cleanName]) {
    records.students[cleanName] = {
      updatedAt: new Date().toISOString(),
      answers: {},
    };
  }
  currentStudent = cleanName;
  applyStudentRecord();
  saveRecords();
  render();
}

function switchStudent(name) {
  const cleanName = name.trim() || DEFAULT_STUDENT;
  if (!records.students[cleanName]) return;
  currentStudent = cleanName;
  applyStudentRecord();
  saveRecords();
  render();
}

function clearAllRecords() {
  const confirmed = window.confirm("确定清空所有学生的保存记录吗？这个操作不能撤销。");
  if (!confirmed) return;
  localStorage.removeItem(STORAGE_KEY);
  records = { lastStudent: DEFAULT_STUDENT, students: {} };
  currentStudent = DEFAULT_STUDENT;
  problems.forEach((problem) => {
    problem.status = "ungraded";
    problem.expanded = false;
  });
  ensureStudent(DEFAULT_STUDENT);
}

function applyStudentRecord() {
  const student = records.students[currentStudent] || { answers: {} };
  problems.forEach((problem) => {
    problem.status = student.answers?.[problem.id] || "ungraded";
  });
}

function updateStudentProblem(id, status) {
  if (!records.students[currentStudent]) {
    records.students[currentStudent] = { updatedAt: new Date().toISOString(), answers: {} };
  }
  records.students[currentStudent].answers[id] = status;
  records.students[currentStudent].updatedAt = new Date().toISOString();
  saveRecords();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function matchesProblem(problem) {
  const haystack = [
    problem.id,
    problem.question,
    problem.answer,
    ...problem.analysis,
    ...problem.solution,
    ...problem.tips,
  ]
    .join(" ")
    .toLowerCase();

  const matchesQuery = !query || haystack.includes(query.toLowerCase());
  const matchesFilter = activeFilter === "all" || problem.status === activeFilter;
  return matchesQuery && matchesFilter;
}

function statusText(status) {
  return {
    ungraded: "未判",
    correct: "正确",
    partial: "订正",
    wrong: "错误",
  }[status];
}

function renderStudentControls() {
  const names = Object.keys(records.students).sort((a, b) => a.localeCompare(b, "zh-CN"));
  studentSelect.innerHTML = names
    .map((name) => `<option value="${escapeHtml(name)}" ${name === currentStudent ? "selected" : ""}>${escapeHtml(name)}</option>`)
    .join("");
  studentNameInput.value = "";
}

function renderSummary(visibleProblems) {
  const counts = problems.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    { ungraded: 0, correct: 0, partial: 0, wrong: 0 }
  );

  summaryEl.innerHTML = `
    <strong>${escapeHtml(currentStudent)}</strong>
    <br />
    显示 ${visibleProblems.length} / ${problems.length} 题
    <br />
    正确 ${counts.correct} · 订正 ${counts.partial} · 错误 ${counts.wrong} · 未判 ${counts.ungraded}
  `;
}

function renderNumberGrid(visibleProblems) {
  const visibleIds = new Set(visibleProblems.map((item) => item.id));
  gridEl.innerHTML = problems
    .map((problem) => {
      const hidden = visibleIds.has(problem.id) ? "" : "hidden";
      const active = problem.id === activeId ? "is-active" : "";
      return `
        <button
          class="number-btn ${problem.status} ${active}"
          type="button"
          data-id="${problem.id}"
          ${hidden}
          aria-label="第${problem.id}题，${statusText(problem.status)}"
        >
          ${problem.id}
        </button>
      `;
    })
    .join("");
}

function renderProblem(problem) {
  const openClass = problem.expanded ? "is-open" : "";
  const detailLabel = problem.expanded ? "收起" : "展开";
  const activeClass = problem.id === activeId ? "is-current" : "";
  const analysis = problem.analysis.length
    ? problem.analysis.map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    : "<p>暂无分析。</p>";
  const solution = problem.solution.length
    ? `<ol class="step-list">${problem.solution.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ol>`
    : "<p>暂无详解。</p>";
  const tips = problem.tips.length
    ? `<section class="detail-section"><h3>点睛</h3>${problem.tips.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}</section>`
    : "";

  return `
    <article class="problem-card ${openClass} ${activeClass}" id="problem-${problem.id}">
      <button class="problem-head" type="button" data-toggle="${problem.id}">
        <span class="problem-no">${problem.id}</span>
        <span>
          <span class="meta">第${problem.id}题 · ${statusText(problem.status)}</span>
          <span class="question">${escapeHtml(problem.question)}</span>
          <span class="answer">最终答案：${escapeHtml(problem.answer)}</span>
        </span>
        <span class="toggle-btn">${detailLabel}</span>
      </button>
      <div class="problem-body">
        <section class="detail-section">
          <h3>分析</h3>
          ${analysis}
        </section>
        <section class="detail-section">
          <h3>详解</h3>
          ${solution}
        </section>
        ${tips}
        <div class="mark-row" aria-label="判题状态">
          ${["correct", "partial", "wrong", "ungraded"]
            .map(
              (status) => `
                <button
                  class="mark-btn ${problem.status === status ? "is-selected" : ""}"
                  type="button"
                  data-mark="${problem.id}"
                  data-status="${status}"
                >
                  ${statusText(status)}
                </button>
              `
            )
            .join("")}
        </div>
      </div>
    </article>
  `;
}

function render() {
  const visibleProblems = problems.filter(matchesProblem);
  if (visibleProblems.length && !visibleProblems.some((item) => item.id === activeId)) {
    activeId = visibleProblems[0].id;
  }

  renderStudentControls();
  renderSummary(visibleProblems);
  renderNumberGrid(visibleProblems);
  listEl.innerHTML = visibleProblems.length
    ? visibleProblems.map(renderProblem).join("")
    : '<div class="empty">没有匹配的题目。</div>';
}

function scrollToProblem(id) {
  const target = document.querySelector(`#problem-${id}`);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function exportCurrentStudent() {
  const counts = problems.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    { ungraded: 0, correct: 0, partial: 0, wrong: 0 }
  );
  const wrongIds = problems.filter((item) => item.status === "wrong").map((item) => item.id);
  const partialIds = problems.filter((item) => item.status === "partial").map((item) => item.id);
  const text = [
    `学生：${currentStudent}`,
    `正确：${counts.correct}，订正：${counts.partial}，错误：${counts.wrong}，未判：${counts.ungraded}`,
    `需要订正：${[...wrongIds, ...partialIds].join("、") || "无"}`,
  ].join("\n");

  navigator.clipboard?.writeText(text);
  exportStudentBtn.textContent = "已复制";
  setTimeout(() => {
    exportStudentBtn.textContent = "复制记录";
  }, 1200);
}

gridEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  activeId = Number(button.dataset.id);
  const problem = problems.find((item) => item.id === activeId);
  if (problem) problem.expanded = true;
  render();
  requestAnimationFrame(() => scrollToProblem(activeId));
});

listEl.addEventListener("click", (event) => {
  const mark = event.target.closest("[data-mark]");
  if (mark) {
    event.stopPropagation();
    const problem = problems.find((item) => item.id === Number(mark.dataset.mark));
    if (problem) {
      problem.status = mark.dataset.status;
      problem.expanded = true;
      activeId = problem.id;
      updateStudentProblem(problem.id, problem.status);
      render();
    }
    return;
  }

  const toggle = event.target.closest("[data-toggle]");
  if (toggle) {
    activeId = Number(toggle.dataset.toggle);
    const problem = problems.find((item) => item.id === activeId);
    if (problem) problem.expanded = !problem.expanded;
    render();
  }
});

searchInput.addEventListener("input", (event) => {
  query = event.target.value.trim();
  render();
});

saveStudentBtn.addEventListener("click", () => ensureStudent(studentNameInput.value));
switchStudentBtn.addEventListener("click", () => switchStudent(studentSelect.value));

studentNameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    ensureStudent(studentNameInput.value);
  }
});

studentSelect.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    switchStudent(studentSelect.value);
  }
});

exportStudentBtn.addEventListener("click", exportCurrentStudent);
clearRecordsBtn.addEventListener("click", clearAllRecords);

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    filterButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    render();
  });
});

ensureStudent(currentStudent);
