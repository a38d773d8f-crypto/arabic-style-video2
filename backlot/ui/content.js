import { el, getJSON, subscribe } from "/ui/lib.js";

const STATUS_LABELS = {
  idea: "فكرة",
  script: "كتابة النص",
  production: "قيد الإنتاج",
  review: "مراجعة",
  published: "منشور",
};
const PLATFORM_LABELS = {
  youtube: "YouTube",
  youtube_shorts: "YouTube Shorts",
  instagram: "Instagram Reels",
  tiktok: "TikTok",
  other: "أخرى",
};
const READY_STATUSES = new Set(["review"]);
const dialog = document.getElementById("contentDialog");
const form = document.getElementById("contentForm");
const grid = document.getElementById("contentGrid");
const emptyState = document.getElementById("emptyState");
const search = document.getElementById("search");
const statusFilter = document.getElementById("statusFilter");
const projectSelect = document.getElementById("fieldProject");
const saveButton = document.getElementById("saveContent");
const formError = document.getElementById("formError");
let contents = [];
let projects = [];
let noticeTimer;

function showNotice(message) {
  const notice = document.getElementById("notice");
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 5000);
}

function setFormError(message) {
  formError.textContent = message;
  formError.hidden = !message;
}

function updateStats() {
  document.getElementById("statAll").textContent = contents.length;
  document.getElementById("statActive").textContent = contents.filter((item) => item.status !== "published").length;
  document.getElementById("statReady").textContent = contents.filter((item) => READY_STATUSES.has(item.status)).length;
  document.getElementById("statPublished").textContent = contents.filter((item) => item.status === "published").length;
}

function safeDate(value) {
  if (!value) return "";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("ar", { day: "numeric", month: "short", year: "numeric" });
}

function contentCard(item) {
  const project = projects.find((entry) => entry.project_id === item.project_id);
  const description = item.topic || item.script || "أضف وصفًا أو اكتب نص هذا المحتوى.";
  const card = el("article", { class: "content-card" });
  const title = el("h3", { class: "card-title" }, item.title);
  const status = el("span", { class: `status-pill ${item.status}` }, STATUS_LABELS[item.status] || item.status);
  const platform = el("span", { class: "platform-pill" }, PLATFORM_LABELS[item.platform] || "أخرى");
  const tags = el("div", { class: "card-tags" }, platform);
  if (item.due_date) tags.append(el("span", { class: "card-date" }, "◷ ", safeDate(item.due_date)));
  if (project) {
    tags.append(el("a", {
      class: "card-project",
      href: `/p/${encodeURIComponent(project.project_id)}`,
      title: `فتح إنتاج ${project.title || project.project_id}`,
    }, "↗ ", project.title || project.project_id));
  }
  const edit = el("button", {
    class: "card-button",
    type: "button",
    onclick: () => openEditor(item),
  }, "تعديل");
  const remove = el("button", {
    class: "card-button danger",
    type: "button",
    onclick: () => removeContent(item),
  }, "حذف");
  card.append(
    el("div", { class: "card-top" }, el("div", {}, title), status),
    el("p", { class: "card-description" }, description),
    tags,
    el("div", { class: "card-actions" }, edit, remove),
  );
  return card;
}

function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const status = statusFilter.value;
  const visible = contents.filter((item) => {
    const matchesStatus = status === "all" || item.status === status;
    const haystack = [item.title, item.topic, item.script, PLATFORM_LABELS[item.platform], STATUS_LABELS[item.status]]
      .filter(Boolean).join(" ").toLocaleLowerCase();
    return matchesStatus && (!query || haystack.includes(query));
  });
  grid.replaceChildren(...visible.map(contentCard));
  emptyState.hidden = visible.length > 0;
  if (!contents.length) {
    document.getElementById("emptyTitle").textContent = "مساحتك جاهزة لأول فكرة";
    document.getElementById("emptyCopy").textContent = "أضف فكرة فيديو، اكتب نصّها، ثم اربطها بإنتاجك عند بدء العمل.";
    document.getElementById("emptyCreate").hidden = false;
  } else {
    document.getElementById("emptyTitle").textContent = "لا توجد نتائج";
    document.getElementById("emptyCopy").textContent = "جرّب تغيير البحث أو فلتر الحالة.";
    document.getElementById("emptyCreate").hidden = true;
  }
  updateStats();
}

function refreshProjects() {
  return getJSON("/api/projects").then((result) => {
    projects = result;
    const selected = projectSelect.value;
    projectSelect.replaceChildren(el("option", { value: "" }, "بدون إنتاج مرتبط"));
    for (const project of projects) {
      projectSelect.append(el("option", { value: project.project_id }, project.title || project.project_id));
    }
    if (projects.some((project) => project.project_id === selected)) projectSelect.value = selected;
    render();
  });
}

async function refreshContents() {
  contents = await getJSON("/api/content");
  render();
}

function resetForm() {
  form.reset();
  document.getElementById("contentId").value = "";
  document.getElementById("fieldPlatform").value = "youtube_shorts";
  document.getElementById("fieldStatus").value = "idea";
  document.getElementById("dialogTitle").textContent = "إضافة فكرة";
  saveButton.textContent = "حفظ المحتوى";
  setFormError("");
}

function openEditor(item = null) {
  resetForm();
  if (item) {
    document.getElementById("contentId").value = item.id;
    document.getElementById("fieldTitle").value = item.title;
    document.getElementById("fieldTopic").value = item.topic || "";
    document.getElementById("fieldScript").value = item.script || "";
    document.getElementById("fieldPlatform").value = item.platform || "youtube_shorts";
    document.getElementById("fieldStatus").value = item.status || "idea";
    document.getElementById("fieldDate").value = item.due_date || "";
    document.getElementById("fieldProject").value = item.project_id || "";
    document.getElementById("dialogTitle").textContent = "تعديل المحتوى";
    saveButton.textContent = "حفظ التعديلات";
  }
  dialog.showModal();
  document.getElementById("fieldTitle").focus();
}

function formPayload() {
  const data = new FormData(form);
  const dueDate = data.get("due_date");
  return {
    title: data.get("title").trim(),
    topic: data.get("topic").trim(),
    script: data.get("script").trim(),
    platform: data.get("platform"),
    status: data.get("status"),
    due_date: dueDate || null,
    project_id: data.get("project_id") || null,
  };
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  setFormError("");
  const id = document.getElementById("contentId").value;
  try {
    const response = await fetch(id ? `/api/content/${encodeURIComponent(id)}` : "/api/content", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formPayload()),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || `تعذر حفظ المحتوى (${response.status})`);
    }
    dialog.close();
    resetForm();
    await refreshContents();
    showNotice(id ? "تم حفظ التعديلات." : "أُضيفت الفكرة إلى مكتبتك.");
  } catch (error) {
    setFormError(error.message);
  } finally {
    saveButton.disabled = false;
  }
});

async function removeContent(item) {
  if (!window.confirm(`هل تريد حذف «${item.title}»؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
  try {
    const response = await fetch(`/api/content/${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || `تعذر حذف المحتوى (${response.status})`);
    }
    await refreshContents();
    showNotice("تم حذف المحتوى.");
  } catch (error) {
    showNotice(error.message);
  }
}

document.getElementById("newContent").addEventListener("click", () => openEditor());
document.getElementById("emptyCreate").addEventListener("click", () => openEditor());
document.getElementById("closeDialog").addEventListener("click", () => dialog.close());
document.getElementById("cancelDialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", resetForm);
search.addEventListener("input", render);
statusFilter.addEventListener("change", render);

Promise.all([refreshProjects(), refreshContents()]).catch((error) => {
  showNotice(`تعذر تحميل لوحة المحتوى: ${error.message}`);
});
subscribe("/api/library/events", () => {
  Promise.all([refreshProjects(), refreshContents()]).catch((error) => {
    showNotice(`تعذر تحديث البيانات: ${error.message}`);
  });
});
