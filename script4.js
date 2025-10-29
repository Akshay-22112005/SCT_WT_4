(function () {
  // DOM refs
  const listsCol = document.getElementById("lists");
  const newListBtn = document.getElementById("newListBtn");
  const currentListTitle = document.getElementById("currentListTitle");
  const listMeta = document.getElementById("listMeta");
  const addTaskBtn = document.getElementById("addTaskBtn");
  const taskText = document.getElementById("taskText");
  const taskDue = document.getElementById("taskDue");
  const taskPriority = document.getElementById("taskPriority");
  const taskListArea = document.getElementById("taskListArea");
  const sortSelect = document.getElementById("sortSelect");
  const clearCompleted = document.getElementById("clearCompleted");
  const filters = document.querySelectorAll("[data-filter]");
  const statsArea = document.getElementById("statsArea");
  const searchInput = document.getElementById("searchInput");
  const exportBtn = document.getElementById("exportBtn");
  const importBtn = document.getElementById("importBtn");
  const fileInput = document.getElementById("fileInput");
  const downloadSample = document.getElementById("downloadSample");

  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCancel = document.getElementById("modalCancel");
  const modalSave = document.getElementById("modalSave");

  // Storage key
  const KEY = "skillcraft_todo_v1";

  // state
  let store = { lists: [], selectedListId: null };

  // helpers
  const uid = (p = "id") => p + "_" + Math.random().toString(36).slice(2, 9);
  const nowISO = () => new Date().toISOString();

  // load/save
  function saveStore() {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch (e) {
      console.warn("save failed", e);
    }
  }
  function loadStore() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    try {
      store = JSON.parse(raw);
    } catch (e) {
      console.warn("invalid json", e);
    }
  }

  // init sample if empty
  function seedIfEmpty() {
    if (store.lists.length === 0) {
      const inbox = {
        id: uid("list"),
        title: "Inbox",
        color: "#7c3aed",
        createdAt: nowISO(),
        tasks: [],
        orderIndex: 0,
      };
      const personal = {
        id: uid("list"),
        title: "Personal",
        color: "#06b6d4",
        createdAt: nowISO(),
        tasks: [],
        orderIndex: 1,
      };
      store.lists.push(inbox, personal);
      store.selectedListId = inbox.id;
      saveStore();
    }
  }

  // UI render lists
  function renderLists() {
    listsCol.innerHTML = "";
    if (store.lists.length === 0) {
      listsCol.innerHTML = '<div class="small">No lists. Create one.</div>';
      return;
    }
    store.lists
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .forEach((lst) => {
        const node = document.createElement("div");
        node.className =
          "list-item" + (lst.id === store.selectedListId ? " active" : "");
        node.dataset.id = lst.id;
        node.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><div style="width:10px;height:10px;border-radius:4px;background:${
          lst.color
        }"></div><div><strong>${escapeHtml(
          lst.title
        )}</strong><div class='small'>${
          lst.tasks.length
        } tasks</div></div></div><div style='display:flex;gap:6px'><button title='Rename' data-action='rename' class='btn'>✎</button><button title='Delete' data-action='delete' class='btn warn'>🗑</button></div>`;
        // click select
        node.addEventListener("click", (e) => {
          // when clicking the rename/delete buttons, don't select
          if (e.target && e.target.dataset && e.target.dataset.action) return;
          selectList(lst.id);
        });
        // right click options
        node.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          showListContext(e.clientX, e.clientY, lst);
          return false;
        });
        // action buttons
        node.querySelectorAll("button[data-action]").forEach((b) => {
          b.addEventListener("click", (ev) => {
            const act = ev.currentTarget.dataset.action;
            if (act === "rename") openRenameListModal(lst);
            if (act === "delete") deleteList(lst.id);
          });
        });
        listsCol.appendChild(node);
      });
  }

  // escape html
  function escapeHtml(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[c])
    );
  }

  // select list
  function selectList(id) {
    store.selectedListId = id;
    saveStore();
    renderLists();
    renderTasks();
    renderStats();
  }

  // create new list
  newListBtn.addEventListener("click", () => {
    openModal("New list", createListForm(), ({ title, color }) => {
      const l = {
        id: uid("list"),
        title: title || "Untitled",
        color: color || "#06b6d4",
        createdAt: nowISO(),
        tasks: [],
        orderIndex: store.lists.length,
      };
      store.lists.push(l);
      store.selectedListId = l.id;
      saveStore();
      renderLists();
      renderTasks();
      renderStats();
      closeModal();
    });
  });

  function createListForm(existing) {
    return function build(body) {
      body.innerHTML = `<div style='display:flex;flex-direction:column;gap:8px'><input id='lstTitle' placeholder='List title' value='${
        existing ? escapeHtml(existing.title) : ""
      }' style='padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit'><div style='display:flex;gap:8px;align-items:center'><label class='small'>Color</label><input id='lstColor' type='color' value='${
        existing ? existing.color : "#06b6d4"
      }'></div></div>`;
    };
  }

  function openRenameListModal(list) {
    openModal("Rename list", createListForm(list), ({ title, color }) => {
      list.title = title || list.title;
      list.color = color || list.color;
      saveStore();
      renderLists();
      renderTasks();
      renderStats();
      closeModal();
    });
  }

  function deleteList(id) {
    if (!confirm("Delete this list and all its tasks?")) return;
    store.lists = store.lists.filter((l) => l.id !== id);
    if (store.selectedListId === id)
      store.selectedListId = store.lists[0] ? store.lists[0].id : null;
    saveStore();
    renderLists();
    renderTasks();
    renderStats();
  }

  // task operations
  function getSelectedList() {
    return store.lists.find((l) => l.id === store.selectedListId);
  }

  addTaskBtn.addEventListener("click", () => {
    const title = taskText.value.trim();
    if (!title) {
      alert("Please enter a task title.");
      taskText.focus();
      return;
    }
    const list = getSelectedList();
    if (!list) {
      alert("Select a list first.");
      return;
    }
    const task = {
      id: uid("task"),
      title,
      notes: "",
      completed: false,
      due: taskDue.value ? new Date(taskDue.value).toISOString() : null,
      priority: taskPriority.value || "medium",
      createdAt: nowISO(),
      order: list.tasks.length,
    };
    list.tasks.push(task);
    taskText.value = "";
    taskDue.value = "";
    taskPriority.value = "medium";
    saveStore();
    renderTasks();
    renderLists();
    renderStats();
  });

  // render tasks with filters/sorting/search
  let currentFilter = "all";
  filters.forEach((f) =>
    f.addEventListener("click", () => {
      currentFilter = f.dataset.filter;
      applyFilterButtons();
      renderTasks();
    })
  );

  function applyFilterButtons() {
    filters.forEach((f) =>
      f.classList.toggle("selected", f.dataset.filter === currentFilter)
    );
  }

  sortSelect.addEventListener("change", renderTasks);
  searchInput.addEventListener(
    "input",
    debounce(() => renderTasks(), 220)
  );

  function renderTasks() {
    const list = getSelectedList();
    if (!list) {
      currentListTitle.textContent = "Select or create a list";
      listMeta.textContent = "No list selected";
      taskListArea.innerHTML =
        '<div class="empty">No tasks — choose a list or create one.</div>';
      return;
    }
    currentListTitle.textContent = list.title;
    listMeta.textContent = list.tasks.length + " task(s)";

    // filter
    const q = (searchInput.value || "").toLowerCase().trim();
    let items = list.tasks.slice();

    // sorting
    const sort = sortSelect.value;
    if (sort === "manual")
      items.sort((a, b) => (a.order || 0) - (b.order || 0));
    if (sort === "due-asc")
      items.sort(
        (a, b) =>
          (a.due ? new Date(a.due) : 1e18) - (b.due ? new Date(b.due) : 1e18)
      );
    if (sort === "due-desc")
      items.sort(
        (a, b) =>
          (b.due ? new Date(b.due) : 1e18) - (a.due ? new Date(a.due) : 1e18)
      );
    if (sort === "priority")
      items.sort(
        (a, b) => priorityValue(b.priority) - priorityValue(a.priority)
      );
    if (sort === "created-desc")
      items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // apply filter
    const now = new Date();
    items = items.filter((t) => {
      if (currentFilter === "active") return !t.completed;
      if (currentFilter === "completed") return t.completed;
      if (currentFilter === "today")
        return t.due && sameDay(new Date(t.due), now);
      if (currentFilter === "overdue")
        return t.due && new Date(t.due) < now && !t.completed;
      return true;
    });

    // apply search
    if (q) {
      items = items.filter(
        (t) =>
          (t.title && t.title.toLowerCase().includes(q)) ||
          (t.notes && t.notes.toLowerCase().includes(q))
      );
    }

    // render
    taskListArea.innerHTML = "";
    if (items.length === 0) {
      taskListArea.innerHTML = '<div class="empty">No tasks match.</div>';
      return;
    }

    items.forEach((t) => {
      const el = document.createElement("div");
      el.className = "task";
      el.dataset.taskId = t.id;
      el.draggable = true;
      el.innerHTML = `<div class='left'><div style='display:flex;gap:8px;align-items:center'><div class='checkbox ${
        t.completed ? "checked" : ""
      }' aria-hidden='true'>${
        t.completed ? "✓" : ""
      }</div><div style='flex:1'><h4>${escapeHtml(
        t.title
      )}</nobr></h4><div class='meta'>${
        t.notes ? escapeHtml(t.notes) + " • " : ""
      }${
        t.due ? "Due " + formatLocal(t.due) : ""
      }</div></div></div></div><div class='actions'><div class='priority ${
        t.priority === "low"
          ? "prio-low"
          : t.priority === "medium"
          ? "prio-med"
          : "prio-high"
      }'>${
        t.priority
      }</div><button class='btn' data-action='edit'>Edit</button><button class='btn' data-action='delete'>Delete</button></div>`;

      // interactions
      el.querySelector(".checkbox").addEventListener("click", () =>
        toggleComplete(list.id, t.id)
      );
      el.querySelector("button[data-action='edit']").addEventListener(
        "click",
        () => openEditTaskModal(list, t)
      );
      el.querySelector("button[data-action='delete']").addEventListener(
        "click",
        () => {
          if (confirm("Delete task?")) {
            deleteTask(list.id, t.id);
          }
        }
      );

      // drag events
      el.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", t.id);
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        saveStore();
        renderTasks();
      });
      // allow drop to reorder
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.style.border = "1px dashed rgba(255,255,255,0.08)";
      });
      el.addEventListener("dragleave", () => (el.style.border = ""));
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        el.style.border = "";
        const draggedId = e.dataTransfer.getData("text/plain");
        reorderTasks(list.id, draggedId, t.id);
      });

      // overdue highlight
      if (t.due && new Date(t.due) < new Date() && !t.completed) {
        el.style.boxShadow = "0 8px 30px rgba(239,68,68,0.06)";
      }

      taskListArea.appendChild(el);
    });
  }

  function priorityValue(p) {
    return p === "low" ? 1 : p === "medium" ? 2 : 3;
  }
  function formatLocal(iso) {
    const d = new Date(iso);
    return d.toLocaleString();
  }
  function sameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function toggleComplete(listId, taskId) {
    const list = store.lists.find((l) => l.id === listId);
    if (!list) return;
    const t = list.tasks.find((x) => x.id === taskId);
    if (!t) return;
    t.completed = !t.completed;
    saveStore();
    renderTasks();
    renderLists();
    renderStats();
  }
  function deleteTask(listId, taskId) {
    const list = store.lists.find((l) => l.id === listId);
    if (!list) return;
    list.tasks = list.tasks.filter((x) => x.id !== taskId);
    saveStore();
    renderTasks();
    renderLists();
    renderStats();
  }

  function reorderTasks(listId, draggedId, targetId) {
    const list = store.lists.find((l) => l.id === listId);
    if (!list) return;
    const draggedIndex = list.tasks.findIndex((t) => t.id === draggedId);
    const targetIndex = list.tasks.findIndex((t) => t.id === targetId);
    if (draggedIndex < 0 || targetIndex < 0) return;
    const [d] = list.tasks.splice(draggedIndex, 1);
    list.tasks.splice(targetIndex, 0, d); // reassign order
    list.tasks.forEach((t, i) => (t.order = i));
    saveStore();
    renderTasks();
  }

  function openEditTaskModal(list, task) {
    openModal("Edit task", buildTaskEditor(list, task), (data) => {
      task.title = data.title || task.title;
      task.notes = data.notes || task.notes;
      task.due = data.due || null;
      task.priority = data.priority || task.priority;
      saveStore();
      renderTasks();
      renderLists();
      renderStats();
      closeModal();
    });
  }

  function buildTaskEditor(list, task) {
    return function build(body) {
      body.innerHTML = `<div style='display:flex;flex-direction:column;gap:8px'><label class='small'>Title</label><input id='tTitle' value='${escapeHtml(
        task.title
      )}' style='padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit'><label class='small'>Notes</label><textarea id='tNotes' style='padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit'>${escapeHtml(
        task.notes || ""
      )}</textarea><label class='small'>Due</label><input id='tDue' type='datetime-local' value='${
        task.due ? new Date(task.due).toISOString().slice(0, 16) : ""
      }'><label class='small'>Priority</label><select id='tPrio'><option value='low' ${
        task.priority === "low" ? "selected" : ""
      }>Low</option><option value='medium' ${
        task.priority === "medium" ? "selected" : ""
      }>Medium</option><option value='high' ${
        task.priority === "high" ? "selected" : ""
      }>High</option></select></div>`;
    };
  }

  // Modal utilities
  function openModal(title, buildBodyFn, onSave) {
    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    modalTitle.textContent = title;
    modalBody.innerHTML = "";
    buildBodyFn(modalBody);
    modalSave.onclick = () => {
      // collect fields generically
      const inputs = modalBody.querySelectorAll("input,textarea,select");
      const out = {};
      inputs.forEach((i) => {
        if (i.type === "checkbox") out[i.id || i.name] = i.checked;
        else out[i.id || i.name] = i.value;
      });
      try {
        onSave(out);
      } catch (e) {
        console.warn("modal save failed", e);
      }
    };
  }
  function closeModal() {
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    modalBody.innerHTML = "";
  }
  modalCancel.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  // clear completed tasks in list
  clearCompleted.addEventListener("click", () => {
    const list = getSelectedList();
    if (!list) return;
    if (!confirm("Clear completed tasks in this list?")) return;
    list.tasks = list.tasks.filter((t) => !t.completed);
    saveStore();
    renderTasks();
    renderLists();
    renderStats();
  });

  // stats
  function renderStats() {
    const list = getSelectedList();
    if (!list) {
      statsArea.innerHTML = '<div class="small">No list selected</div>';
      return;
    }
    const total = list.tasks.length;
    const completed = list.tasks.filter((t) => t.completed).length;
    const upcoming = list.tasks.filter(
      (t) => t.due && new Date(t.due) > new Date()
    ).length;
    statsArea.innerHTML = `<div class='small'>Total: ${total}</div><div class='small'>Completed: ${completed}</div><div class='small'>Upcoming: ${upcoming}</div>`;
  }

  // export json
  exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `todo-backup-${new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // import json (open file dialog)
  importBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!confirm("Import will replace your current lists. Continue?"))
          return;
        store = parsed;
        if (!store.selectedListId && store.lists && store.lists[0])
          store.selectedListId = store.lists[0].id;
        saveStore();
        renderLists();
        renderTasks();
        renderStats();
      } catch (err) {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(f);
  });

  // sample download
  downloadSample.addEventListener("click", () => {
    const sample = {
      lists: [
        {
          id: uid("list"),
          title: "Inbox",
          color: "#7c3aed",
          createdAt: nowISO(),
          tasks: [
            {
              id: uid("task"),
              title: "Welcome to SkillCraft To‑Do",
              notes: "Edit, set due date, mark complete, and drag to reorder.",
              completed: false,
              due: null,
              priority: "medium",
              createdAt: nowISO(),
              order: 0,
            },
          ],
        },
      ],
      selectedListId: null,
    };
    const blob = new Blob([JSON.stringify(sample, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "todo-sample.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // simple import/export via prompt (also provide button)

  // search debounce
  function debounce(fn, wait = 200) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  // helper reorder on drop between tasks if needed (already handled)

  // open modal generic rename
  function showListContext(x, y, list) {
    // small context menu
    const menu = document.createElement("div");
    menu.style.position = "fixed";
    menu.style.left = x + "px";
    menu.style.top = y + "px";
    menu.style.background =
      "linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.01))";
    menu.style.padding = "8px";
    menu.style.borderRadius = "8px";
    menu.style.zIndex = "9999";
    menu.innerHTML = `<div style='display:flex;flex-direction:column;gap:6px'><button class='btn' data-act='rename'>Rename</button><button class='btn' data-act='export'>Export List</button><button class='btn warn' data-act='delete'>Delete</button></div>`;
    document.body.appendChild(menu);
    const cleanup = () => {
      menu.remove();
      window.removeEventListener("click", cleanup);
    };
    window.addEventListener("click", cleanup);
    menu.addEventListener("click", (e) => {
      e.stopPropagation();
      const act = e.target.dataset.act;
      if (act === "rename") {
        openRenameListModal(list);
      }
      if (act === "export") {
        const blob = new Blob([JSON.stringify(list, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `list-${list.title.replace(/\s+/g, "_")}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      if (act === "delete") {
        deleteList(list.id);
      }
      cleanup();
    });
  }

  // reorder lists via drag
  // allow dragging of list items by holding and dropping to reorder (simple implementation)
  listsCol.addEventListener("dragstart", (e) => {
    const li = e.target.closest(".list-item");
    if (!li) return;
    e.dataTransfer.setData("text/plain", li.dataset.id);
    li.classList.add("dragging");
  });
  listsCol.addEventListener("dragover", (e) => {
    e.preventDefault();
    const over = e.target.closest(".list-item");
    if (over) over.style.border = "1px dashed rgba(255,255,255,0.06)";
  });
  listsCol.addEventListener("dragleave", (e) => {
    const over = e.target.closest(".list-item");
    if (over) over.style.border = "";
  });
  listsCol.addEventListener("drop", (e) => {
    e.preventDefault();
    const target = e.target.closest(".list-item");
    if (!target) return;
    const draggedId = e.dataTransfer.getData("text/plain");
    target.style.border = "";
    const draggedIndex = store.lists.findIndex((l) => l.id === draggedId);
    const targetIndex = store.lists.findIndex(
      (l) => l.id === target.dataset.id
    );
    if (draggedIndex < 0 || targetIndex < 0) return;
    const [d] = store.lists.splice(draggedIndex, 1);
    store.lists.splice(targetIndex, 0, d);
    store.lists.forEach((l, i) => (l.orderIndex = i));
    saveStore();
    renderLists();
  });

  // utility: find task by id across lists
  function findTask(id) {
    for (const l of store.lists) {
      const t = l.tasks.find((x) => x.id === id);
      if (t) return { list: l, task: t };
    }
    return null;
  }

  // open modal to edit title/notes/due/prio when creating new list or task
  function openModalWithInputs(title, fields, onSave) {
    openModal(
      title,
      (body) => {
        body.innerHTML = fields
          .map((f) => {
            if (f.type === "text")
              return `<div style='display:flex;flex-direction:column;gap:6px'><label class='small'>${
                f.label
              }</label><input id='fld_${f.id}' value='${
                f.value ? escapeHtml(f.value) : ""
              }' style='padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit'></div>`;
            if (f.type === "textarea")
              return `<div style='display:flex;flex-direction:column;gap:6px'><label class='small'>${
                f.label
              }</label><textarea id='fld_${
                f.id
              }' style='padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit'>${
                f.value ? escapeHtml(f.value) : ""
              }</textarea></div>`;
            if (f.type === "datetime")
              return `<div style='display:flex;flex-direction:column;gap:6px'><label class='small'>${
                f.label
              }</label><input id='fld_${f.id}' type='datetime-local' value='${
                f.value || ""
              }'></div>`;
            if (f.type === "select")
              return `<div style='display:flex;flex-direction:column;gap:6px'><label class='small'>${
                f.label
              }</label><select id='fld_${f.id}'>${f.options
                .map(
                  (o) =>
                    `<option value='${o.value}' ${
                      o.value === f.value ? "selected" : ""
                    }>${o.label}</option>`
                )
                .join("")}</select></div>`;
          })
          .join("");
      },
      (vals) => {
        const inputs = modalBody.querySelectorAll("input,textarea,select");
        const out = {};
        inputs.forEach((i) => (out[i.id.replace(/^fld_/, "")] = i.value));
        onSave(out);
      }
    );
  }

  // open modal helper wrapper
  function openModal(title, buildBodyFn, onSave) {
    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    modalTitle.textContent = title;
    modalBody.innerHTML = "";
    buildBodyFn(modalBody);
    modalSave.onclick = () => {
      const inputs = modalBody.querySelectorAll("input,textarea,select");
      const out = {};
      inputs.forEach((i) => (out[i.id || i.name] = i.value));
      try {
        onSave(out);
      } catch (e) {
        console.warn("modal save failed", e);
      }
    };
  }
  function closeModal() {
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    modalBody.innerHTML = "";
  }
  modalCancel.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  // open generic editor used earlier
  function openModal(title, buildBodyFn, onSave) {
    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    modalTitle.textContent = title;
    modalBody.innerHTML = "";
    buildBodyFn(modalBody);
    modalSave.onclick = () => {
      const inputs = modalBody.querySelectorAll("input,textarea,select");
      const out = {};
      inputs.forEach((i) => {
        out[i.id || i.name] = i.value;
      });
      try {
        onSave(out);
      } catch (e) {
        console.warn("modal save failed", e);
      }
    };
  }
  // modal close already set

  // save order when switching list
  function saveOrderIndices() {
    store.lists.forEach((l, i) => (l.orderIndex = i));
    store.lists.forEach((l) => l.tasks.forEach((t, i) => (t.order = i)));
    saveStore();
  }

  // import/export via text prompt (not used by default) — could be added

  // initial load
  loadStore();
  seedIfEmpty();
  renderLists();
  renderTasks();
  renderStats();
  applyFilterButtons();

  // keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.key === "n" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      newListBtn.click();
    }
    if (e.key === "k" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  // expose handy functions for debugging
  window.__SC_TODO = { store, saveStore, loadStore };

  // ensure modal functions exist unique (avoid duplicate definitions from earlier)
  // Note: This file intentionally keeps modal open/close functions defined clearly above.
})();
