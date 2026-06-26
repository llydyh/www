const problems = window.HOMEWORK_PROBLEMS.map((item) => ({ ...item }));

const listEl = document.querySelector("#problemList");
const gridEl = document.querySelector("#numberGrid");
const searchInput = document.querySelector("#searchInput");
const summaryEl = document.querySelector("#summary");
const filterButtons = [...document.querySelectorAll(".filter")];

let activeId = problems[0]?.id ?? null;
let activeFilter = "all";
let query = "";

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

function renderSummary(visibleProblems) {
  const counts = problems.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    { ungraded: 0, correct: 0, partial: 0, wrong: 0 }
  );

  summaryEl.innerHTML = `
    <strong>${visibleProblems.length}</strong> / ${problems.length} 题
    <br />
    正确 ${counts.correct} · 订正 ${counts.partial} · 错误 ${counts.wrong}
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
  const openClass = problem.id === activeId || problem.expanded ? "is-open" : "";
  const detailLabel = openClass ? "收起" : "展开";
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
    <article class="problem-card ${openClass}" id="problem-${problem.id}">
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
  const toggle = event.target.closest("[data-toggle]");
  const mark = event.target.closest("[data-mark]");

  if (toggle) {
    activeId = Number(toggle.dataset.toggle);
    const problem = problems.find((item) => item.id === activeId);
    if (problem) problem.expanded = !problem.expanded;
    render();
    return;
  }

  if (mark) {
    const problem = problems.find((item) => item.id === Number(mark.dataset.mark));
    if (problem) {
      problem.status = mark.dataset.status;
      problem.expanded = true;
      activeId = problem.id;
      render();
    }
  }
});

searchInput.addEventListener("input", (event) => {
  query = event.target.value.trim();
  render();
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    filterButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    render();
  });
});

render();
