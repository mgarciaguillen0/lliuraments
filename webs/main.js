// DOM code: fetches the data, builds the grid model with the pure logic
// module, and renders it. Data text is always inserted with textContent.

import {
  addPractice,
  addStudent,
  buildViewModel,
  daysLeft,
  filterByGroup,
  filterStudentsByName,
  formatDate,
  groupOptions,
  parseDateUTC,
  removeDelivery,
  removePractice,
  removeStudent,
  updatePractice,
  updateStudent,
  upsertDelivery,
  validateDelivery,
  validatePractice,
  validateStudent,
} from "./lliuraments.js";

const STATUS_LABELS = {
  "on-time": "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

const container = document.getElementById("grid-container");
const saveMessage = document.getElementById("save-message");
const dialog = document.getElementById("delivery-dialog");
const dialogForm = document.getElementById("delivery-form");
const dialogTitle = document.getElementById("delivery-dialog-title");
const dialogContext = document.getElementById("delivery-dialog-context");
const dateInput = document.getElementById("delivery-date");
const saveButton = document.getElementById("delivery-save");
const cancelButton = document.getElementById("delivery-cancel");
const undoButton = document.getElementById("delivery-undo");
const undoDialog = document.getElementById("undo-dialog");
const undoQuestion = document.getElementById("undo-dialog-question");
const undoConfirmButton = document.getElementById("undo-confirm");
const undoCancelButton = document.getElementById("undo-cancel");
const addStudentButton = document.getElementById("add-student");
const studentDialog = document.getElementById("student-dialog");
const studentForm = document.getElementById("student-form");
const studentDialogTitle = document.getElementById("student-dialog-title");
const studentNameInput = document.getElementById("student-name");
const studentGroupInput = document.getElementById("student-group");
const studentObservationsInput = document.getElementById(
  "student-observations"
);
const studentSaveButton = document.getElementById("student-save");
const studentCancelButton = document.getElementById("student-cancel");
const studentDeleteDialog = document.getElementById("student-delete-dialog");
const studentDeleteQuestion = document.getElementById("student-delete-question");
const studentDeleteConfirmButton = document.getElementById(
  "student-delete-confirm"
);
const studentDeleteCancelButton = document.getElementById(
  "student-delete-cancel"
);
const addPracticeButton = document.getElementById("add-practice");
const practiceDialog = document.getElementById("practice-dialog");
const practiceForm = document.getElementById("practice-form");
const practiceDialogTitle = document.getElementById("practice-dialog-title");
const practiceTitleInput = document.getElementById("practice-title");
const practiceDueDateInput = document.getElementById("practice-due-date");
const practiceSaveButton = document.getElementById("practice-save");
const practiceCancelButton = document.getElementById("practice-cancel");
const practiceDeleteDialog = document.getElementById("practice-delete-dialog");
const practiceDeleteQuestion = document.getElementById(
  "practice-delete-question"
);
const practiceDeleteConfirmButton = document.getElementById(
  "practice-delete-confirm"
);
const practiceDeleteCancelButton = document.getElementById(
  "practice-delete-cancel"
);
const groupFilter = document.getElementById("group-filter");
const nameFilter = document.getElementById("name-filter");
const themeToggle = document.getElementById("theme-toggle");

// The last snapshot received from the server. The page always repaints
// from this, never from data written into the code or the HTML.
let currentData = null;
// The cell being marked or corrected:
// { studentId, practiceId, studentName, practiceTitle }.
let pendingCell = null;
// The cell being unmarked: { studentId, practiceId, studentName, practiceTitle }.
let undoCell = null;
// The student being edited: null when adding a new one, otherwise the
// student object being edited.
let editingStudent = null;
// The student being deleted: { id, name }.
let deletingStudent = null;
// The practice being edited: null when adding a new one, otherwise the
// practice object being edited.
let editingPractice = null;
// The practice being deleted: { id, title }.
let deletingPractice = null;
// The group selected in the filter: "" means all groups.
let selectedGroup = "";
// The text typed in the name filter: "" means no name filter.
let nameQuery = "";
// Whether the dark theme is active.
let darkTheme = false;

// Rebuild the group filter options from the data, keeping the current
// selection when it still exists. The first option is always
// "Tots els grups" (value "").
function renderGroupOptions(data) {
  const options = groupOptions(data);
  groupFilter.textContent = "";

  const all = document.createElement("option");
  all.value = "";
  all.textContent = "Tots els grups";
  groupFilter.appendChild(all);

  for (const group of options) {
    const option = document.createElement("option");
    option.value = group;
    option.textContent = group;
    groupFilter.appendChild(option);
  }

  // Fall back to all groups when the selected one no longer exists.
  if (selectedGroup !== "" && !options.includes(selectedGroup)) {
    selectedGroup = "";
  }
  groupFilter.value = selectedGroup;
}

// Apply the current theme to the page and label the toggle button with
// the theme it switches to: "Tema fosc" in the light theme, "Tema clar"
// in the dark theme.
function applyTheme() {
  if (darkTheme) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  themeToggle.textContent = darkTheme ? "Tema clar" : "Tema fosc";
}

function todayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showMessage(text, isError) {
  container.textContent = "";
  const p = document.createElement("p");
  p.className = isError ? "message message--error" : "message";
  p.textContent = text;
  container.appendChild(p);
}

function makeStatusBadge(status) {
  const badge = document.createElement("span");
  badge.className = `status status--${status}`;
  badge.textContent = STATUS_LABELS[status] ?? status;
  return badge;
}

function makeCellButton(cell, studentName, practiceTitle) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cell-button";
  button.dataset.studentId = String(cell.studentId);
  button.dataset.practiceId = String(cell.practiceId);
  button.setAttribute(
    "aria-label",
    `${STATUS_LABELS[cell.status] ?? cell.status}` +
      (cell.date ? `, ${formatDate(parseDateUTC(cell.date))}` : "")
  );
  button.addEventListener("click", () => {
    openDialog(cell, studentName, practiceTitle);
  });
  button.appendChild(makeStatusBadge(cell.status));
  if (cell.date) {
    const date = document.createElement("span");
    date.className = "cell-date";
    date.textContent = formatDate(parseDateUTC(cell.date));
    button.appendChild(date);
  }
  return button;
}

// Open the mark/correct dialog for one cell. The title depends on the
// current state: "Marcar lliurament" when pending, "Corregir lliurament"
// when the cell already has a date. A filled cell also offers the
// "Desmarcar" action, which opens the undo confirmation dialog.
function openDialog(cell, studentName, practiceTitle) {
  pendingCell = {
    studentId: cell.studentId,
    practiceId: cell.practiceId,
    studentName,
    practiceTitle,
  };
  dialogTitle.textContent = cell.date
    ? "Corregir lliurament"
    : "Marcar lliurament";
  dialogContext.textContent = `${studentName} — ${practiceTitle}`;
  dateInput.value = cell.date ?? todayString();
  undoButton.hidden = !cell.date;
  dialog.showModal();
  dateInput.focus();
}

// Focus the cell button of one (student, practice) pair after a repaint.
function focusCell(studentId, practiceId) {
  const button = container.querySelector(
    `button.cell-button[data-student-id="${studentId}"][data-practice-id="${practiceId}"]`
  );
  if (button) button.focus();
}

function showSaveError(message) {
  saveMessage.textContent = message;
  saveMessage.hidden = false;
}

function hideSaveMessage() {
  saveMessage.hidden = true;
  saveMessage.textContent = "";
}

// Send the date to the server. On success the page repaints with the
// data the server responds with; on failure the cell rolls back to the
// previous snapshot and a visible message appears.
async function saveDelivery() {
  if (!pendingCell || !currentData) return;
  const { studentId, practiceId } = pendingCell;

  const validation = validateDelivery({ date: dateInput.value });
  if (!validation.ok) {
    showSaveError("No s'ha pogut desar el lliurament.");
    return;
  }

  const previousData = currentData;
  // Optimistic repaint: the cell changes colour and letter at once.
  currentData = upsertDelivery(
    currentData,
    studentId,
    practiceId,
    validation.date
  );
  renderGrid(currentData);
  hideSaveMessage();

  saveButton.disabled = true;
  try {
    const response = await fetch(
      `./api/deliveries/${studentId}/${practiceId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: validation.date }),
      }
    );
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    dialog.close();
  } catch {
    // Roll the cell back to the previous snapshot.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut desar el lliurament.");
  } finally {
    saveButton.disabled = false;
    focusCell(studentId, practiceId);
  }
}

// Open the undo confirmation dialog for a filled cell. The question
// names the student and the practice, for example:
// "Desmarcar el lliurament d'Ada Lovelace a la Pràctica 1?"
function openUndoDialog(cell, studentName, practiceTitle) {
  undoCell = {
    studentId: cell.studentId,
    practiceId: cell.practiceId,
    studentName,
    practiceTitle,
  };
  undoQuestion.textContent = `Desmarcar el lliurament de ${studentName} a ${practiceTitle}?`;
  undoDialog.showModal();
  undoConfirmButton.focus();
}

// Send the undo to the server. On success the page repaints with the
// data the server responds with and the cell returns to Pendent; on
// failure the cell keeps its previous state and a visible message
// appears.
async function confirmUndo() {
  if (!undoCell || !currentData) return;
  const { studentId, practiceId } = undoCell;

  const previousData = currentData;
  // Optimistic repaint: the cell returns to pending at once.
  currentData = removeDelivery(currentData, studentId, practiceId);
  renderGrid(currentData);
  hideSaveMessage();

  undoConfirmButton.disabled = true;
  try {
    const response = await fetch(
      `./api/deliveries/${studentId}/${practiceId}`,
      { method: "DELETE" }
    );
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    undoDialog.close();
  } catch {
    // Keep the cell as it was.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut desmarcar el lliurament.");
  } finally {
    undoConfirmButton.disabled = false;
    focusCell(studentId, practiceId);
  }
}

// Open the student dialog. When student is null the dialog adds a new
// student ("Nou estudiant"); otherwise it edits the given one
// ("Edita estudiant") with its name, group and observations pre-filled.
function openStudentDialog(student) {
  editingStudent = student;
  studentDialogTitle.textContent = student
    ? "Edita estudiant"
    : "Nou estudiant";
  studentNameInput.value = student ? student.name : "";
  studentGroupInput.value = student ? student.group ?? "" : "";
  studentObservationsInput.value = student ? student.observations ?? "" : "";
  studentDialog.showModal();
  studentNameInput.focus();
}

// Send the student to the server. On success the page repaints with the
// data the server responds with, so the grid gains or renames the row
// immediately; on failure the grid stays unchanged and a visible message
// appears.
async function saveStudent() {
  if (!currentData) return;

  const validation = validateStudent({
    name: studentNameInput.value,
    group: studentGroupInput.value,
    observations: studentObservationsInput.value,
  });
  if (!validation.ok) {
    showSaveError("No s'ha pogut desar l'estudiant.");
    return;
  }

  const previousData = currentData;
  const body = JSON.stringify({
    name: validation.name,
    group: validation.group,
    observations: validation.observations,
  });

  studentSaveButton.disabled = true;
  try {
    const response = editingStudent
      ? await fetch(`./api/students/${editingStudent.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
        })
      : await fetch("./api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    studentDialog.close();
  } catch {
    // Keep the grid as it was.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut desar l'estudiant.");
  } finally {
    studentSaveButton.disabled = false;
  }
}

// Open the delete confirmation dialog for a student. The question names
// the student, for example: "Eliminar Ada Lovelace?"
function openStudentDeleteDialog(student) {
  deletingStudent = { id: student.id, name: student.name };
  studentDeleteQuestion.textContent = `Eliminar ${student.name}?`;
  studentDeleteDialog.showModal();
  studentDeleteConfirmButton.focus();
}

// Send the deletion to the server. On success the page repaints with the
// data the server responds with, so the row and that student's deliveries
// disappear from the totals immediately; on failure the grid stays
// unchanged and a visible message appears.
async function confirmStudentDelete() {
  if (!deletingStudent || !currentData) return;
  const { id } = deletingStudent;

  const previousData = currentData;

  studentDeleteConfirmButton.disabled = true;
  try {
    const response = await fetch(`./api/students/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    studentDeleteDialog.close();
  } catch {
    // Keep the grid as it was.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut eliminar l'estudiant.");
  } finally {
    studentDeleteConfirmButton.disabled = false;
  }
}

// Open the practice dialog. When practice is null the dialog adds a new
// practice ("Nova pràctica"); otherwise it edits the given one
// ("Edita pràctica") with its title and due date pre-filled.
function openPracticeDialog(practice) {
  editingPractice = practice;
  practiceDialogTitle.textContent = practice
    ? "Edita pràctica"
    : "Nova pràctica";
  practiceTitleInput.value = practice ? practice.title : "";
  practiceDueDateInput.value = practice ? practice.dueDate : "";
  practiceDialog.showModal();
  practiceTitleInput.focus();
}

// Send the practice to the server. On success the page repaints with the
// data the server responds with, so the grid gains or renames the column
// immediately; on failure the grid stays unchanged and a visible message
// appears.
async function savePractice() {
  if (!currentData) return;

  const validation = validatePractice({
    title: practiceTitleInput.value,
    dueDate: practiceDueDateInput.value,
  });
  if (!validation.ok) {
    showSaveError("No s'ha pogut desar la pràctica.");
    return;
  }

  const previousData = currentData;
  const body = JSON.stringify({
    title: validation.title,
    dueDate: validation.dueDate,
  });

  practiceSaveButton.disabled = true;
  try {
    const response = editingPractice
      ? await fetch(`./api/practices/${editingPractice.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
        })
      : await fetch("./api/practices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    practiceDialog.close();
  } catch {
    // Keep the grid as it was.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut desar la pràctica.");
  } finally {
    practiceSaveButton.disabled = false;
  }
}

// Open the delete confirmation dialog for a practice. The question names
// the practice, for example: "Eliminar Pràctica 1?"
function openPracticeDeleteDialog(practice) {
  deletingPractice = { id: practice.id, title: practice.title };
  practiceDeleteQuestion.textContent = `Eliminar ${practice.title}?`;
  practiceDeleteDialog.showModal();
  practiceDeleteConfirmButton.focus();
}

// Send the deletion to the server. On success the page repaints with the
// data the server responds with, so the column and that practice's
// deliveries disappear from the totals immediately; on failure the grid
// stays unchanged and a visible message appears.
async function confirmPracticeDelete() {
  if (!deletingPractice || !currentData) return;
  const { id } = deletingPractice;

  const previousData = currentData;

  practiceDeleteConfirmButton.disabled = true;
  try {
    const response = await fetch(`./api/practices/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    // Repaint with the full updated data the server responded with.
    currentData = await response.json();
    renderGrid(currentData);
    hideSaveMessage();
    practiceDeleteDialog.close();
  } catch {
    // Keep the grid as it was.
    currentData = previousData;
    renderGrid(currentData);
    showSaveError("No s'ha pogut eliminar la pràctica.");
  } finally {
    practiceDeleteConfirmButton.disabled = false;
  }
}

dialogForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveDelivery();
});

cancelButton.addEventListener("click", () => {
  dialog.close();
});

dialog.addEventListener("close", () => {
  pendingCell = null;
});

// The mark/correct dialog offers "Desmarcar" only for filled cells;
// clicking it closes that dialog and opens the confirmation one.
undoButton.addEventListener("click", () => {
  if (!pendingCell) return;
  const { studentId, practiceId, studentName, practiceTitle } = pendingCell;
  dialog.close();
  openUndoDialog({ studentId, practiceId }, studentName, practiceTitle);
});

undoConfirmButton.addEventListener("click", () => {
  confirmUndo();
});

undoCancelButton.addEventListener("click", () => {
  undoDialog.close();
});

undoDialog.addEventListener("close", () => {
  undoCell = null;
});

addStudentButton.addEventListener("click", () => {
  openStudentDialog(null);
});

studentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveStudent();
});

studentCancelButton.addEventListener("click", () => {
  studentDialog.close();
});

studentDialog.addEventListener("close", () => {
  editingStudent = null;
});

studentDeleteConfirmButton.addEventListener("click", () => {
  confirmStudentDelete();
});

studentDeleteCancelButton.addEventListener("click", () => {
  studentDeleteDialog.close();
});

studentDeleteDialog.addEventListener("close", () => {
  deletingStudent = null;
});

addPracticeButton.addEventListener("click", () => {
  openPracticeDialog(null);
});

practiceForm.addEventListener("submit", (event) => {
  event.preventDefault();
  savePractice();
});

practiceCancelButton.addEventListener("click", () => {
  practiceDialog.close();
});

practiceDialog.addEventListener("close", () => {
  editingPractice = null;
});

practiceDeleteConfirmButton.addEventListener("click", () => {
  confirmPracticeDelete();
});

practiceDeleteCancelButton.addEventListener("click", () => {
  practiceDeleteDialog.close();
});

practiceDeleteDialog.addEventListener("close", () => {
  deletingPractice = null;
});

// The group filter repaints the grid with the students of the selected
// group; "" shows all of them.
groupFilter.addEventListener("change", () => {
  selectedGroup = groupFilter.value;
  if (currentData) renderGrid(currentData);
});

// The name filter repaints the grid in real time with the students whose
// name contains the typed text; "" shows all of them.
nameFilter.addEventListener("input", () => {
  nameQuery = nameFilter.value;
  if (currentData) renderGrid(currentData);
});

// The theme button switches between the light and the dark theme and
// relabels itself with the theme it switches to.
themeToggle.addEventListener("click", () => {
  darkTheme = !darkTheme;
  applyTheme();
});

function makePracticeHeader(practice, today) {
  const th = document.createElement("th");
  th.scope = "col";
  th.className = "col-practice";

  const title = document.createElement("span");
  title.className = "practice-title";
  title.textContent = practice.title;
  th.appendChild(title);

  const meta = document.createElement("span");
  meta.className = "practice-meta";
  const due = formatDate(parseDateUTC(practice.dueDate));
  const left = daysLeft(practice, today);
  let countdown;
  if (!Number.isFinite(left)) {
    countdown = "";
  } else if (left === 0) {
    countdown = "Venç avui";
  } else if (left > 0) {
    countdown = `Queden ${left} ${left === 1 ? "dia" : "dies"}`;
  } else {
    const past = -left;
    countdown = `Vençut fa ${past} ${past === 1 ? "dia" : "dies"}`;
  }
  meta.textContent = countdown ? `${due} · ${countdown}` : due;
  th.appendChild(meta);
  th.appendChild(makePracticeActions(practice));
  return th;
}

// Small text-only actions for a practice column: "Edita" opens the edit
// dialog, "Elimina" opens the delete confirmation dialog.
function makePracticeActions(practice) {
  const actions = document.createElement("span");
  actions.className = "practice-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "row-action";
  editButton.textContent = "Edita";
  editButton.addEventListener("click", () => {
    openPracticeDialog(practice);
  });
  actions.appendChild(editButton);

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "row-action row-action--danger";
  deleteButton.textContent = "Elimina";
  deleteButton.addEventListener("click", () => {
    openPracticeDeleteDialog(practice);
  });
  actions.appendChild(deleteButton);

  return actions;
}

// Small text-only actions for a student row: "Edita" opens the edit
// dialog, "Elimina" opens the delete confirmation dialog.
function makeRowActions(student) {
  const actions = document.createElement("span");
  actions.className = "row-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "row-action";
  editButton.textContent = "Edita";
  editButton.addEventListener("click", () => {
    openStudentDialog(student);
  });
  actions.appendChild(editButton);

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "row-action row-action--danger";
  deleteButton.textContent = "Elimina";
  deleteButton.addEventListener("click", () => {
    openStudentDeleteDialog(student);
  });
  actions.appendChild(deleteButton);

  return actions;
}

// Repaint the grid from a data snapshot: refresh the group options,
// apply the group and name filters, and render the table (wide screens)
// plus the compact card list (narrow screens). When the filters produce
// no rows, a message replaces the grid.
function renderGrid(data) {
  renderGroupOptions(data);

  const filtered = filterStudentsByName(
    filterByGroup(data, selectedGroup),
    nameQuery
  );
  const model = buildViewModel(filtered);
  const today = todayString();

  container.textContent = "";

  if (model.rows.length === 0) {
    const message = document.createElement("p");
    message.className = "message";
    message.textContent =
      nameQuery !== ""
        ? "No hi ha alumnes que coincideixin."
        : "No hi ha estudis per a aquest grup.";
    container.appendChild(message);
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "table-wrapper";
  wrapper.appendChild(makeTable(model, today));
  container.appendChild(wrapper);

  const cards = document.createElement("div");
  cards.className = "card-list";
  for (const row of model.rows) {
    cards.appendChild(makeStudentCard(row, model.columns));
  }
  container.appendChild(cards);
}

function makeTable(model, today) {
  const table = document.createElement("table");

  const caption = document.createElement("caption");
  caption.textContent =
    "Estat de lliuraments de cada estudiant per pràctica";
  table.appendChild(caption);

  // Header: corner + one column per practice + summary columns.
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");

  const corner = document.createElement("th");
  corner.scope = "col";
  corner.className = "corner";
  corner.textContent = "Estudiant";
  headRow.appendChild(corner);

  for (const practice of model.columns) {
    headRow.appendChild(makePracticeHeader(practice, today));
  }

  for (const label of ["Lliurades a temps", "Tardes", "Pendents"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = "col-summary";
    th.textContent = label;
    headRow.appendChild(th);
  }

  const observationsHeader = document.createElement("th");
  observationsHeader.scope = "col";
  observationsHeader.className = "col-observations";
  observationsHeader.textContent = "Observacions";
  headRow.appendChild(observationsHeader);

  thead.appendChild(headRow);
  table.appendChild(thead);

  // Body: one row per student.
  const tbody = document.createElement("tbody");
  for (const row of model.rows) {
    const tr = document.createElement("tr");

    const name = document.createElement("th");
    name.scope = "row";
    name.className = "row-student";
    name.textContent = row.name;
    name.appendChild(makeRowActions(row));
    tr.appendChild(name);

    for (const cell of row.cells) {
      const td = document.createElement("td");
      const practice = model.columns.find(
        (column) => column.id === cell.practiceId
      );
      td.dataset.label = practice ? practice.title : "";
      td.appendChild(makeCellButton(cell, row.name, practice ? practice.title : ""));
      tr.appendChild(td);
    }

    const summaryValues = [
      row.totals.onTime,
      row.totals.late,
      row.totals.pending,
    ];
    for (const value of summaryValues) {
      const td = document.createElement("td");
      td.className = "col-summary";
      td.textContent = String(value);
      tr.appendChild(td);
    }

    const observations = document.createElement("td");
    observations.className = "col-observations";
    observations.dataset.label = "Observacions";
    if (row.observations) {
      const text = document.createElement("span");
      text.className = "observations-text";
      text.textContent = row.observations;
      observations.appendChild(text);
      observations.title = row.observations;
    }
    tr.appendChild(observations);

    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  // Footer: per-practice totals and rate, plus overall totals.
  const tfoot = document.createElement("tfoot");
  const footRow = document.createElement("tr");

  const footCorner = document.createElement("th");
  footCorner.scope = "row";
  footCorner.dataset.label = "Total";
  footCorner.textContent = "Total";
  footRow.appendChild(footCorner);

  let totalOnTime = 0;
  let totalLate = 0;
  let totalPending = 0;

  for (const practice of model.columns) {
    const td = document.createElement("td");
    td.className = "col-summary";
    td.dataset.label = practice.title;
    const rate = document.createElement("span");
    rate.className = "rate";
    rate.textContent = `${practice.delivered}/${practice.total} · ${practice.rate}%`;
    td.appendChild(rate);
    footRow.appendChild(td);

    for (const row of model.rows) {
      const cell = row.cells.find(
        (candidate) => candidate.practiceId === practice.id
      );
      if (cell.status === "on-time") totalOnTime += 1;
      else if (cell.status === "late") totalLate += 1;
      else totalPending += 1;
    }
  }

  const footSummary = [totalOnTime, totalLate, totalPending];
  for (const value of footSummary) {
    const td = document.createElement("td");
    td.className = "col-summary";
    td.textContent = String(value);
    footRow.appendChild(td);
  }

  // The observations column has no total.
  const footObservations = document.createElement("td");
  footObservations.className = "col-observations";
  footRow.appendChild(footObservations);

  tfoot.appendChild(footRow);
  table.appendChild(tfoot);

  return table;
}

// One compact card per student for narrow screens: the name with its
// actions, one line per practice with the status badge and the date,
// and the totals. Every cell button keeps the same behaviour as in the
// table, so it stays reachable with Tab and activatable with Enter or
// Space.
function makeStudentCard(row, columns) {
  const card = document.createElement("article");
  card.className = "student-card";

  const header = document.createElement("div");
  header.className = "student-card-header";

  const name = document.createElement("h3");
  name.className = "student-card-name";
  name.textContent = row.name;
  header.appendChild(name);
  header.appendChild(makeRowActions(row));

  card.appendChild(header);

  const list = document.createElement("ul");
  list.className = "student-card-list";

  for (const cell of row.cells) {
    const practice = columns.find((column) => column.id === cell.practiceId);
    const title = practice ? practice.title : "";

    const item = document.createElement("li");
    item.className = "student-card-item";

    const label = document.createElement("span");
    label.className = "student-card-label";
    label.textContent = title;
    item.appendChild(label);

    const content = document.createElement("span");
    content.className = "student-card-content";
    content.appendChild(makeCellButton(cell, row.name, title));
    item.appendChild(content);

    list.appendChild(item);
  }

  card.appendChild(list);

  const totals = document.createElement("p");
  totals.className = "student-card-totals";
  totals.textContent =
    `Lliurades a temps: ${row.totals.onTime} · ` +
    `Tardes: ${row.totals.late} · Pendents: ${row.totals.pending}`;
  card.appendChild(totals);

  // Observations, when the student has any.
  if (row.observations) {
    const observations = document.createElement("p");
    observations.className = "student-card-observations";
    const label = document.createElement("span");
    label.className = "student-card-observations-label";
    label.textContent = "Observacions: ";
    observations.appendChild(label);
    observations.appendChild(document.createTextNode(row.observations));
    card.appendChild(observations);
  }

  return card;
}

async function load() {
  applyTheme();
  showMessage("Carregant dades...", false);
  try {
    const response = await fetch("./api/data", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    currentData = data;
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut carregar les dades.", true);
  }
}

load();