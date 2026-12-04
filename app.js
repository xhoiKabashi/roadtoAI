const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const html = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
})[char]);

const themeKey = "ai-field-guide-theme";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const themeButton = $("#theme-toggle");
let explicitTheme = false;
try { explicitTheme = ["light","dark"].includes(localStorage.getItem(themeKey)); } catch {}

function updateTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  $("#theme-symbol").textContent = isDark ? "☀" : "☾";
  $("#theme-label").textContent = isDark ? "Light" : "Dark";
  themeButton.setAttribute("aria-label",isDark ? "Switch to light mode" : "Switch to dark mode");
  $('meta[name="theme-color"]').content = isDark ? "#1b1e1a" : "#f8f7f3";
}

updateTheme(document.documentElement.dataset.theme);
themeButton.addEventListener("click",() => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  explicitTheme = true;
  updateTheme(next);
  try { localStorage.setItem(themeKey,next); } catch {}
});
systemTheme.addEventListener("change",event => {
  if (!explicitTheme) updateTheme(event.matches ? "dark" : "light");
});

const weeks = phases.flatMap((phase, phaseIndex) => phase.weeks.map(week => ({...week, phaseIndex})))
  .map((week, index) => ({...week, number:index + 1}));
const byId = new Map(resources.map(resource => [resource.id, resource]));
const phasesByResource = new Map(resources.map(resource => [
  resource.id,
  phases.map((phase, index) => phase.weeks.some(week => [...week.core,...week.extra].includes(resource.id)) ? index : -1)
    .filter(index => index !== -1)
]));
const applicationStages = ["Exploring","Applied","Interviewing","Offer","Closed"];
const storageKey = "ai-field-guide-v1";
let storageAvailable = true;

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return ["https:","http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function cleanState(raw = {}) {
  const list = (key) => Array.isArray(raw?.[key]) ? raw[key] : [];
  const textField = (value, length) => typeof value === "string" ? value.trim().slice(0,length) : "";
  return {
    complete:[...new Set(list("complete").filter(n => Number.isInteger(n) && n >= 1 && n <= weeks.length))],
    saved:[...new Set(list("saved").filter(id => byId.has(id)))],
    career:[...new Set(list("career").filter(n => Number.isInteger(n) && n >= 0 && n < career.length))],
    applications:list("applications").slice(0,250)
      .filter(item => typeof item?.id === "string" && /^[a-z0-9-]{1,80}$/i.test(item.id))
      .map(item => ({
        id:item.id,
        role:textField(item.role,100),
        organization:textField(item.organization,100),
        proof:safeHttpUrl(textField(item.proof,250)),
        next:textField(item.next,160),
        date:/^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : "",
        stage:applicationStages.includes(item.stage) ? item.stage : applicationStages[0]
      }))
      .filter(item => item.role && item.organization)
  };
}

function readProgress() {
  try {
    return cleanState(JSON.parse(localStorage.getItem(storageKey) || "{}"));
  } catch {
    return cleanState();
  }
}

let state = readProgress();
let selectedPhase = 0;
let activeView = "";
let activeType = "";
let savedOnly = false;

function saveProgress() {
  try {
    localStorage.setItem(storageKey,JSON.stringify(state));
  } catch {
    storageAvailable = false;
  }
  $("#storage-note").textContent = storageAvailable ? "Progress is saved in this browser." :
    "Browser storage is unavailable. Export progress from Career to keep a copy.";
}

function toggle(list, item) {
  return list.includes(item) ? list.filter(value => value !== item) : [...list,item];
}

function firstIncomplete() {
  return weeks.find(week => !state.complete.includes(week.number));
}

function updateProgress() {
  const count = state.complete.length;
  const percent = Math.round(count / weeks.length * 100);
  const next = firstIncomplete();
  $("#header-count").textContent = count + "/" + weeks.length;
  $("#progress-count").textContent = count + " / " + weeks.length + " complete";
  $("#percent").textContent = percent + "%";
  $("#next-label").textContent = next ? "UP NEXT" : "ROADMAP COMPLETE";
  $("#next-title").textContent = next?.title || "Review your portfolio";
  $("#next-week").textContent = next ? "Week " + next.number + " · " + phases[next.phaseIndex].name : "Visit Career for your next steps.";
  $("#continue").textContent = next ? (count ? "Continue to Week " : "Start Week ") + next.number : "Open career checklist";
  $("#mini-track").innerHTML = weeks.map(week => {
    const label = state.complete.includes(week.number) ? "done" : week === next ? "next" : "";
    return '<span class="' + label + '" aria-hidden="true"></span>';
  }).join("");
  $("#mini-track").setAttribute("aria-label",count + " of " + weeks.length + " weeks complete");
}

function resourceLink(id) {
  const resource = byId.get(id);
  return '<a href="' + html(resource.url) + '" target="_blank" rel="noopener noreferrer">' +
    html(resource.title) + '</a>';
}

function renderPhases(openWeek) {
  $("#phase-grid").innerHTML = phases.map((phase,index) => {
    const total = weeks.filter(week => week.phaseIndex === index && state.complete.includes(week.number)).length;
    return '<button class="phase-button" type="button" data-phase="' + index +
      '" aria-controls="phase-detail" aria-pressed="' + (selectedPhase === index) + '"><span class="phase-month">Month ' + (index + 1) +
      '</span><strong>' + html(phase.short) + '</strong><small>' + html(phase.range) + ' · ' + total + '/' + phase.weeks.length + '</small></button>';
  }).join("");
  const phase = phases[selectedPhase];
  const visibleWeeks = weeks.filter(week => week.phaseIndex === selectedPhase);
  const defaultWeek = visibleWeeks.find(week => !state.complete.includes(week.number)) || visibleWeeks[0];
  $("#phase-detail").innerHTML = '<div class="phase-detail">' +
    '<div class="phase-head"><div><h3>' + html(phase.name) + '</h3><p>' + html(phase.summary) +
    '</p></div><div class="phase-goal"><small>Phase deliverable</small><strong>' + html(phase.goal) + '</strong></div></div>' +
    visibleWeeks.map(week => {
      const complete = state.complete.includes(week.number);
      const cards = [["Study",week.study],["Practice",week.practice],["Build this",week.deliver],["Completion check",week.gate]];
      return '<details id="week-' + week.number + '"' + (week.number === (openWeek || defaultWeek.number) ? " open" : "") + '>' +
        '<summary><span class="week-num">Week ' + week.number + '</span><span class="week-title">' + html(week.title) +
        '</span><span class="complete-tag"' + (complete ? "" : " hidden") + '>Complete</span></summary><div class="week-content">' +
        '<p class="week-outcome">' + html(week.outcome) + '</p><div class="week-body">' +
        cards.map(([heading,body]) => '<div><h4>' + heading + '</h4><p>' + html(body) + '</p></div>').join("") + '</div>' +
        '<h4 class="links-label">Core links</h4><div class="week-links">' + week.core.map(resourceLink).join("") + '</div>' +
        (week.extra.length ? '<h4 class="links-label">Extra reference</h4><div class="week-links">' + week.extra.map(resourceLink).join("") + '</div>' : "") +
        '<div class="week-actions"><button class="button ' + (complete ? "secondary" : "primary") +
        ' small" type="button" data-complete="' + week.number + '" aria-pressed="' + complete + '">' +
        (complete ? "Mark incomplete" : "Mark complete") + '</button><button type="button" class="button secondary small" data-next="' +
        week.number + '">' + (week.number === weeks.length ? "Go to Career" : "Open next week") + '</button></div></div></details>';
    }).join("") + '</div>';
}

function navigateWeek(number) {
  const path = "#week-" + number;
  if (location.hash === path) route(true);
  else location.hash = path;
}

function route(scroll = true) {
  const hash = location.hash.slice(1);
  if (hash === "main") return;
  const match = /^week-(\d+)$/.exec(hash);
  const week = match ? weeks[Number(match[1]) - 1] : undefined;
  const view = ["resources","projects","career"].includes(hash) ? hash : "roadmap";
  const changed = view !== activeView;
  activeView = view;
  $$("[data-view]").forEach(section => section.hidden = section.dataset.view !== view);
  $$("[data-nav]").forEach(link => {
    if (link.dataset.nav === view) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  if (week) {
    selectedPhase = week.phaseIndex;
    renderPhases(week.number);
  } else if (view === "roadmap" && changed) {
    renderPhases();
  }
  if (!scroll) return;
  if (week) {
    const target = $("#week-" + week.number);
    target.scrollIntoView({block:"start"});
    target.querySelector("summary").focus({preventScroll:true});
  } else {
    window.scrollTo(0,0);
    if (changed) {
      const heading = $("[data-view=" + view + "] h1");
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
  }
}

function renderResourceFilters() {
  const phaseSelect = $("#resource-phase");
  phases.forEach((phase,index) => phaseSelect.add(new Option(phase.name,String(index))));
  const types = ["",...new Set(resources.map(resource => resource.type))];
  $("#resource-types").innerHTML = types.map(type => '<button class="chip" type="button" data-type="' + type +
    '" aria-pressed="' + (type === activeType) + '">' + (type || "All types") + '</button>').join("");
}

function renderResources() {
  const query = $("#resource-search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const phase = $("#resource-phase").value;
  const filtered = resources.filter(resource => {
    const associated = phasesByResource.get(resource.id);
    const searchable = [resource.title,resource.source,resource.type,resource.note,...associated.map(index => phases[index].name)].join(" ").toLowerCase();
    return (!activeType || activeType === resource.type) && (!phase || associated.includes(Number(phase))) &&
      (!savedOnly || state.saved.includes(resource.id)) && query.every(word => searchable.includes(word));
  });
  $("#results-count").textContent = filtered.length + (filtered.length === 1 ? " resource" : " resources");
  $("#saved-count").textContent = state.saved.length;
  $("#resource-grid").innerHTML = filtered.length ? filtered.map(resource => {
    const saved = state.saved.includes(resource.id);
    return '<article class="course-card"><span class="chip">' + html(resource.type) + '</span><div class="resource-title">' +
      '<h2><a href="' + html(resource.url) + '" target="_blank" rel="noopener noreferrer">' + html(resource.title) +
      '</a></h2><p class="source-provider">' + html(resource.source) + '</p></div><p class="resource-note">' +
      html(resource.note) + '</p><div class="card-actions"><button class="button secondary small" type="button" data-save="' + resource.id +
      '" aria-label="' + (saved ? "Unsave " : "Save ") + html(resource.title) + '" aria-pressed="' + saved + '">' +
      (saved ? "Saved" : "Save") + '</button></div></article>';
  }).join("") : '<p class="muted empty-results">No resources match these filters.</p>';
}

function renderProjects() {
  $("#project-grid").innerHTML = projects.map(project =>
    '<article class="project-card"><div class="project-meta"><span class="chip">' + html(project.tag) + '</span><a href="#week-' +
    project.weeks.match(/\d+/)[0] + '">' + html(project.weeks) + '</a></div><h2>' + html(project.title) +
    '</h2><p class="stack">' + html(project.stack) + '</p><p>' + html(project.pitch) + '</p><h3>Build requirements</h3><ul>' +
    project.build.map(item => '<li>' + html(item) + '</li>').join("") + '</ul><div class="deliverable"><h3>Portfolio evidence</h3><p>' +
    html(project.proof) + '</p><p class="stretch"><strong>Optional extension.</strong> ' + html(project.stretch) + '</p></div></article>').join("");
}

function renderCareerChecklist() {
  $("#career-count").textContent = state.career.length + " of " + career.length + " steps complete";
  $("#career-checklist").innerHTML = career.map(([week,title,body],index) =>
    '<div class="career-entry"><input type="checkbox" id="career-' + index + '" data-career="' + index + '"' +
    (state.career.includes(index) ? " checked" : "") + '><div><label for="career-' + index + '"><small>' +
    html(week) + '</small><strong>' + html(title) + '</strong></label><p>' + html(body) + '</p></div></div>').join("");
}

function renderQuestions() {
  $("#questions").innerHTML = questions.map(([topic,question,answer]) =>
    '<details class="question"><summary><span><small>' + html(topic) + '</small><strong>' + html(question) +
    '</strong></span></summary><p>' + html(answer) + '</p></details>').join("");
}

function renderApplications() {
  $("#application-list").innerHTML = state.applications.length ? state.applications.map(item =>
    '<div class="application-row"><div><strong>' + html(item.role) + '</strong><p>' + html(item.organization) +
    (item.date ? ' · ' + html(item.date) : "") + (item.proof ? ' · <a target="_blank" rel="noopener noreferrer" href="' +
    html(item.proof) + '">Proof</a>' : "") + '</p></div><input data-action-for="' + item.id + '" aria-label="Next action for ' +
    html(item.role) + '" placeholder="Next action" maxlength="160" value="' + html(item.next) + '"><select data-stage-for="' +
    item.id + '" aria-label="Stage for ' + html(item.role) + '">' + applicationStages.map(stage =>
    '<option' + (stage === item.stage ? " selected" : "") + '>' + stage + '</option>').join("") +
    '</select><button class="button secondary small" type="button" data-remove="' + item.id + '" aria-label="Remove ' +
    html(item.role) + '">Remove</button></div>').join("") : '<p class="muted">Add a role when you’re ready to track it.</p>';
}

$("#phase-grid").addEventListener("click",event => {
  const button = event.target.closest("[data-phase]");
  if (!button) return;
  selectedPhase = Number(button.dataset.phase);
  if (location.hash !== "#roadmap") history.replaceState(null,"","#roadmap");
  renderPhases();
  $("#phase-grid [data-phase='" + selectedPhase + "']").focus();
});

$("#phase-detail").addEventListener("click",event => {
  const completion = event.target.closest("[data-complete]");
  if (completion) {
    const number = Number(completion.dataset.complete);
    state.complete = toggle(state.complete,number);
    saveProgress();
    updateProgress();
    const complete = state.complete.includes(number);
    completion.textContent = complete ? "Mark incomplete" : "Mark complete";
    completion.classList.toggle("primary",!complete);
    completion.classList.toggle("secondary",complete);
    completion.setAttribute("aria-pressed",String(complete));
    completion.closest("details").querySelector(".complete-tag").hidden = !complete;
    const phase = phases[selectedPhase];
    const count = weeks.filter(week => week.phaseIndex === selectedPhase && state.complete.includes(week.number)).length;
    $("#phase-grid [data-phase='" + selectedPhase + "'] small").textContent = phase.range + " · " + count + "/" + phase.weeks.length;
  }
  const next = event.target.closest("[data-next]");
  if (next) {
    const number = Number(next.dataset.next);
    if (number === weeks.length) location.hash = "#career";
    else navigateWeek(number + 1);
  }
});

$("#continue").addEventListener("click",() => {
  const next = firstIncomplete();
  if (next) navigateWeek(next.number);
  else location.hash = "#career";
});
$("#header-progress").addEventListener("click",() => {
  if (activeView !== "roadmap") {
    history.pushState(null,"","#roadmap");
    route(false);
  }
  $("#progress").tabIndex = -1;
  $("#progress").scrollIntoView({block:"center"});
  $("#progress").focus({preventScroll:true});
});
$("#rhythm").addEventListener("click",() => $("#study-dialog").showModal());
$("#resource-search").addEventListener("input",renderResources);
$("#resource-phase").addEventListener("change",renderResources);
$("#saved-toggle").addEventListener("click",event => {
  savedOnly = !savedOnly;
  event.currentTarget.setAttribute("aria-pressed",String(savedOnly));
  renderResources();
});
$("#resource-types").addEventListener("click",event => {
  const button = event.target.closest("[data-type]");
  if (!button) return;
  activeType = button.dataset.type;
  $$("#resource-types button").forEach(item => item.setAttribute("aria-pressed",String(item === button)));
  renderResources();
});
$("#resource-grid").addEventListener("click",event => {
  const button = event.target.closest("[data-save]");
  if (!button) return;
  const id = button.dataset.save;
  state.saved = toggle(state.saved,id);
  saveProgress();
  renderResources();
  ($("#resource-grid [data-save='" + id + "']") || $("#saved-toggle")).focus();
});

$("#career-checklist").addEventListener("change",event => {
  const index = Number(event.target.dataset.career);
  if (!Number.isInteger(index)) return;
  state.career = toggle(state.career,index);
  saveProgress();
  $("#career-count").textContent = state.career.length + " of " + career.length + " steps complete";
});
$("#application-form").addEventListener("submit",event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const role = fields.get("role").trim();
  const organization = fields.get("organization").trim();
  if (!role || !organization) {
    $("#backup-status").textContent = "Enter a role and an organization.";
    return;
  }
  const proof = safeHttpUrl(fields.get("proof"));
  if (fields.get("proof") && !proof) {
    $("#backup-status").textContent = "Enter an HTTP or HTTPS link for your portfolio proof.";
    return;
  }
  if (state.applications.length >= 250) {
    $("#backup-status").textContent = "The tracker is full. Export a backup and remove roles you no longer need.";
    return;
  }
  const date = new Date();
  const localDate = [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  state.applications.unshift({
    id:globalThis.crypto?.randomUUID?.() || "app-" + Date.now().toString(36),
    role,organization,proof,next:fields.get("next").trim(),date:localDate,stage:applicationStages[0]
  });
  saveProgress();
  renderApplications();
  form.reset();
  $("#backup-status").textContent = "Role added.";
});
$("#application-list").addEventListener("change",event => {
  const {stageFor,actionFor} = event.target.dataset;
  const item = state.applications.find(entry => entry.id === (stageFor || actionFor));
  if (!item) return;
  if (stageFor && applicationStages.includes(event.target.value)) item.stage = event.target.value;
  else if (actionFor) item.next = event.target.value.trim().slice(0,160);
  saveProgress();
});
$("#application-list").addEventListener("click",event => {
  const button = event.target.closest("[data-remove]");
  if (!button || !window.confirm("Remove this role from your tracker?")) return;
  state.applications = state.applications.filter(item => item.id !== button.dataset.remove);
  saveProgress();
  renderApplications();
  $("#backup-status").textContent = "Role removed.";
  $("#application-form input").focus();
});

$("#export").addEventListener("click",() => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1,...state},null,2)],{type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ai-engineering-progress.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  $("#backup-status").textContent = "Progress backup exported.";
});
$("#import").addEventListener("change",async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 500000) throw new Error("File too large");
    const data = JSON.parse(await file.text());
    if (data?.version !== 1 || !["complete","saved","career","applications"].every(key => Array.isArray(data[key]))) {
      throw new Error("Invalid backup");
    }
    const imported = cleanState(data);
    const applications = new Map(imported.applications.map(item => [item.id,item]));
    state.applications.forEach(item => applications.set(item.id,item));
    state = cleanState({
      complete:[...state.complete,...imported.complete],
      saved:[...state.saved,...imported.saved],
      career:[...state.career,...imported.career],
      applications:[...applications.values()]
    });
    saveProgress();
    updateProgress();
    renderPhases();
    renderResources();
    renderCareerChecklist();
    renderApplications();
    $("#backup-status").textContent = "Backup merged with your current progress.";
  } catch {
    $("#backup-status").textContent = "This file could not be read as a roadmap progress backup.";
  } finally {
    input.value = "";
  }
});

renderResourceFilters();
renderResources();
renderProjects();
renderCareerChecklist();
renderQuestions();
renderApplications();
updateProgress();
route(Boolean(/^#week-\d+$/.test(location.hash)));
window.addEventListener("hashchange",() => route());
