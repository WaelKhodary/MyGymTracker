
import { supabase } from "./supabase-client.js";
import { protectPage } from "./auth.js";

// =====================================
// ELEMENTS
// =====================================

const programSelect = document.getElementById("programSelect");
const programEditor = document.getElementById("programEditor");
const noPrograms = document.getElementById("noPrograms");
const loadingMessage = document.getElementById("loadingMessage");
const daysContainer = document.getElementById("daysContainer");

const programModal = document.getElementById("programModal");
const dayModal = document.getElementById("dayModal");

const programError = document.getElementById("programError");
const dayError = document.getElementById("dayError");

// =====================================
// STATE
// =====================================

let currentUser = null;
let programs = [];
let days = [];
let items = [];
let exercises = [];
let selectedProgramId = null;

// =====================================
// INITIALIZATION
// =====================================

async function initializePage() {

    const session = await protectPage();

    if (!session) return;

    currentUser = session.user;

    await loadExercises();
    await loadPrograms();
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// =====================================
// LOAD EXERCISES
// =====================================

async function loadExercises() {

   const { data, error } = await supabase
    .from("exercises")
    .select("id, user_id, name, muscle_group, image_url, is_active")
    .eq("user_id", currentUser.id)
    .order("name");

    if (error) throw error;

    exercises = data || [];

    // Diagnostic: helps identify why a saved exercise is not appearing.
    console.log("Exercises loaded for current user:", currentUser.id);
    console.table(exercises.map(exercise => ({
        name: exercise.name,
        user_id: exercise.user_id,
        is_active: exercise.is_active
    })));
}

// =====================================
// LOAD PROGRAMS
// =====================================

async function loadPrograms() {

    loadingMessage.classList.remove("hidden");
    programEditor.classList.add("hidden");
    noPrograms.classList.add("hidden");

    try {

        const { data, error } = await supabase
            .from("workout_programs")
            .select("*")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        programs = data || [];

        programSelect.innerHTML = "";

        if (programs.length === 0) {

            programEditor.classList.add("hidden");
            noPrograms.classList.remove("hidden");

            programSelect.innerHTML =
                '<option value="">No programs available</option>';

            return;
        }

        programs.forEach(program => {

            const option = document.createElement("option");

            option.value = program.id;

            option.textContent =
                `${program.name}${program.is_active ? " (Active)" : ""}`;

            programSelect.appendChild(option);
        });

        const activeProgram = programs.find(p => p.is_active);

        const preferredProgram =
            programs.find(p => p.id === selectedProgramId);

        selectedProgramId =
            preferredProgram?.id || activeProgram?.id || programs[0].id;

        programSelect.value = selectedProgramId;

        await loadSelectedProgram();

    } catch (error) {

        console.error(error);
        alert("Unable to load programs: " + error.message);

    } finally {

        loadingMessage.classList.add("hidden");
    }
}

// =====================================
// LOAD SELECTED PROGRAM
// =====================================

async function loadSelectedProgram() {

    const program = programs.find(
        p => p.id === selectedProgramId
    );

    if (!program) return;

    programEditor.classList.remove("hidden");
    noPrograms.classList.add("hidden");

    document.getElementById("programName").value =
        program.name;

    document.getElementById("programDescription").value =
        program.description || "";

    document.getElementById("activeProgramBadge").textContent =
        program.is_active ? "Active Program" : "Inactive Program";

    document.getElementById("activeProgramBadge").classList.toggle(
        "inactive-program-badge",
        !program.is_active
    );

    document.getElementById("activateProgramBtn").classList.toggle(
        "hidden",
        program.is_active
    );

    document.getElementById("programStatus").textContent =
        program.is_active ? "Currently active" : "Not active";

    await loadDays();
}

// =====================================
// LOAD DAYS AND ITEMS
// =====================================

async function loadDays() {

    const { data: dayData, error: dayLoadError } = await supabase
        .from("workout_program_days")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("program_id", selectedProgramId)
        .order("day_order");

    if (dayLoadError) throw dayLoadError;

    days = dayData || [];

    if (days.length === 0) {
        items = [];
        renderDays();
        return;
    }

    const dayIds = days.map(day => day.id);

    const { data: itemData, error: itemLoadError } = await supabase
        .from("workout_program_items")
        .select("*")
        .eq("user_id", currentUser.id)
        .in("program_day_id", dayIds)
        .order("item_order");

    if (itemLoadError) throw itemLoadError;

    items = itemData || [];

    renderDays();
}

// =====================================
// RENDER DAYS
// =====================================

function renderDays() {

    daysContainer.innerHTML = "";

    if (days.length === 0) {

        daysContainer.innerHTML = `
            <div class="empty-day-state">
                <h3>No Training Days</h3>
                <p>Add your first training day to this program.</p>
            </div>
        `;

        return;
    }

    days.forEach(day => {

        const dayItems = items
            .filter(item => item.program_day_id === day.id)
            .sort((a, b) => a.item_order - b.item_order);

        const card = document.createElement("section");

        card.className = "training-day-card";

        card.innerHTML = `

            <div class="training-day-header">

                <div class="day-title-group">

                    <span class="day-number">
                        ${day.day_order}
                    </span>

                    <div>
                        <h3>${escapeHTML(day.day_name)}</h3>
                        <p>${dayItems.length} exercises</p>
                    </div>

                </div>

                <div class="day-actions">

                    <button class="icon-action"
                        data-action="edit-day"
                        data-id="${day.id}"
                        title="Edit day">
                        Edit
                    </button>

                    <button class="icon-action danger-action"
                        data-action="delete-day"
                        data-id="${day.id}"
                        title="Delete day">
                        Delete
                    </button>

                </div>

            </div>

            <div class="day-exercises">

                ${dayItems.length === 0
                    ? '<p class="no-day-exercises">No exercises added yet.</p>'
                    : dayItems.map(item => renderItem(item)).join("")}

            </div>

            <form class="add-item-form" data-day-id="${day.id}">

                <div class="add-item-title">Add Exercise</div>

                <div class="add-item-fields">

                    <div class="form-field exercise-select-field">
                        <label>Exercise</label>
                        <select name="exercise_id" required>
                            <option value="">Select exercise</option>
                            ${exerciseOptions()}
                        </select>
                    </div>

                    <div class="form-field">
                        <label>Sets</label>
                        <input type="number" name="sets"
                            value="2" min="1" max="20" required>
                    </div>

                    <div class="form-field">
                        <label>Minimum Reps</label>
                        <input type="number" name="reps_min"
                            value="10" min="1" max="100" required>
                    </div>

                    <div class="form-field">
                        <label>Maximum Reps</label>
                        <input type="number" name="reps_max"
                            value="12" min="1" max="100" required>
                    </div>

                    <button type="submit" class="primary-btn">Add</button>

                </div>

            </form>
        `;

        daysContainer.appendChild(card);
    });
}

// =====================================
// EXERCISE OPTIONS
// =====================================

function exerciseOptions() {
    const activeExercises = exercises.filter(
        exercise => exercise.is_active === true
    );

    if (activeExercises.length === 0) {
        return '<option value="" disabled>No active exercises found — check Exercise Library</option>';
    }

    return activeExercises.map(exercise => `
        <option value="${exercise.id}">
            ${escapeHTML(exercise.name)}
        </option>
    `).join("");
}

// =====================================
// RENDER PROGRAM ITEM
// =====================================

function renderItem(item) {

    const exercise = exercises.find(
        e => e.id === item.exercise_id
    );

    const exerciseName = exercise?.name || "Unavailable exercise";

    const image = exercise?.image_url
        ? `<img src="${escapeHTML(exercise.image_url)}"
                alt="${escapeHTML(exerciseName)}">`
        : `<div class="program-exercise-placeholder">🏋️</div>`;

    return `

        <div class="program-exercise-row" data-item-id="${item.id}">

            <div class="program-exercise-image">
                ${image}
            </div>

            <div class="program-exercise-info">

                <strong>${escapeHTML(exerciseName)}</strong>

                <span>
                    ${item.prescribed_sets} sets ·
                    ${item.reps_min}-${item.reps_max} reps
                </span>

                <input type="text"
                    class="item-notes-input"
                    data-field="notes"
                    value="${escapeHTML(item.notes || "")}"
                    placeholder="Exercise notes">

            </div>

            <div class="program-exercise-settings">

                <label>Sets
                    <input type="number"
                        data-field="prescribed_sets"
                        min="1" max="20"
                        value="${item.prescribed_sets}">
                </label>

                <label>Min reps
                    <input type="number"
                        data-field="reps_min"
                        min="1" max="100"
                        value="${item.reps_min}">
                </label>

                <label>Max reps
                    <input type="number"
                        data-field="reps_max"
                        min="1" max="100"
                        value="${item.reps_max}">
                </label>

            </div>

            <div class="item-actions">

                <button class="icon-action"
                    data-action="move-up"
                    data-id="${item.id}">↑</button>

                <button class="icon-action"
                    data-action="move-down"
                    data-id="${item.id}">↓</button>

                <button class="icon-action"
                    data-action="save-item"
                    data-id="${item.id}">Save</button>

                <button class="icon-action danger-action"
                    data-action="delete-item"
                    data-id="${item.id}">×</button>

            </div>

        </div>
    `;
}

// =====================================
// CREATE PROGRAM
// =====================================

document.getElementById("newProgramForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        programError.textContent = "";

        const name = document.getElementById("newProgramName")
            .value.trim();

        const description = document.getElementById("newProgramDescription")
            .value.trim();

        if (!name) return;

        const button = document.getElementById("createProgramBtn");

        button.disabled = true;
        button.textContent = "Creating...";

        try {

            const { data, error } = await supabase
                .from("workout_programs")
                .insert({
                    user_id: currentUser.id,
                    name,
                    description: description || null,
                    is_active: programs.length === 0
                })
                .select()
                .single();

            if (error) throw error;

            selectedProgramId = data.id;

            closeModal(programModal);

            event.target.reset();

            await loadPrograms();

        } catch (error) {

            programError.textContent = error.message;

        } finally {

            button.disabled = false;
            button.textContent = "Create Program";
        }
    });

// =====================================
// SAVE PROGRAM INFORMATION
// =====================================

document.getElementById("saveProgramBtn")
    .addEventListener("click", async () => {

        const name = document.getElementById("programName")
            .value.trim();

        const description = document.getElementById("programDescription")
            .value.trim();

        if (!name) {
            alert("Program name is required.");
            return;
        }

        const { error } = await supabase
            .from("workout_programs")
            .update({
                name,
                description: description || null
            })
            .eq("id", selectedProgramId)
            .eq("user_id", currentUser.id);

        if (error) {
            alert(error.message);
            return;
        }

        await loadPrograms();
    });

// =====================================
// ACTIVATE PROGRAM
// =====================================

document.getElementById("activateProgramBtn")
    .addEventListener("click", async () => {

        const confirmed = confirm(
            "Set this program as your active program?"
        );

        if (!confirmed) return;

        try {

            const { error: deactivateError } = await supabase
                .from("workout_programs")
                .update({ is_active: false })
                .eq("user_id", currentUser.id);

            if (deactivateError) throw deactivateError;

            const { error: activateError } = await supabase
                .from("workout_programs")
                .update({ is_active: true })
                .eq("id", selectedProgramId)
                .eq("user_id", currentUser.id);

            if (activateError) throw activateError;

            await loadPrograms();

        } catch (error) {

            alert("Unable to activate program: " + error.message);
        }
    });

// =====================================
// CREATE DAY
// =====================================

document.getElementById("newDayForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        dayError.textContent = "";

        const name = document.getElementById("newDayName")
            .value.trim();

        const order = Number(
            document.getElementById("newDayOrder").value
        );

        const button = document.getElementById("createDayBtn");

        button.disabled = true;
        button.textContent = "Adding...";

        try {

            const { error } = await supabase
                .from("workout_program_days")
                .insert({
                    user_id: currentUser.id,
                    program_id: selectedProgramId,
                    day_name: name,
                    day_order: order
                });

            if (error) throw error;

            closeModal(dayModal);
            event.target.reset();

            await loadDays();

        } catch (error) {

            dayError.textContent = error.message;

        } finally {

            button.disabled = false;
            button.textContent = "Add Day";
        }
    });

// =====================================
// ADD EXERCISE TO DAY
// =====================================

daysContainer.addEventListener("submit", async event => {

    const form = event.target.closest(".add-item-form");

    if (!form) return;

    event.preventDefault();

    const values = new FormData(form);

    const exerciseId = values.get("exercise_id");
    const sets = Number(values.get("sets"));
    const repsMin = Number(values.get("reps_min"));
    const repsMax = Number(values.get("reps_max"));

    if (!exerciseId || repsMax < repsMin) {
        alert("Please check the exercise and repetition values.");
        return;
    }

    const dayId = form.dataset.dayId;

    const existingItems = items.filter(
        item => item.program_day_id === dayId
    );

    const { error } = await supabase
        .from("workout_program_items")
        .insert({
            user_id: currentUser.id,
            program_day_id: dayId,
            exercise_id: exerciseId,
            prescribed_sets: sets,
            reps_min: repsMin,
            reps_max: repsMax,
            item_order: existingItems.length + 1
        });

    if (error) {
        alert(error.message);
        return;
    }

    await loadDays();
});

// =====================================
// DAY AND ITEM ACTIONS
// =====================================

daysContainer.addEventListener("click", async event => {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    // EDIT DAY

    if (action === "edit-day") {

        const day = days.find(d => d.id === id);

        const name = prompt("Training day name:", day.day_name);

        if (name === null || !name.trim()) return;

        const orderInput = prompt("Display order:", day.day_order);

        if (orderInput === null) return;

        const order = Number(orderInput);

        if (!Number.isInteger(order) || order < 1) {
            alert("Please enter a valid order.");
            return;
        }

        const { error } = await supabase
            .from("workout_program_days")
            .update({
                day_name: name.trim(),
                day_order: order
            })
            .eq("id", id)
            .eq("user_id", currentUser.id);

        if (error) {
            alert(error.message);
            return;
        }

        await loadDays();
        return;
    }

    // DELETE DAY

    if (action === "delete-day") {

        if (!confirm("Delete this training day and all its exercises?")) {
            return;
        }

        const { error } = await supabase
            .from("workout_program_days")
            .delete()
            .eq("id", id)
            .eq("user_id", currentUser.id);

        if (error) {
            alert(error.message);
            return;
        }

        await loadDays();
        return;
    }

    // SAVE ITEM

    if (action === "save-item") {

        const row = button.closest(".program-exercise-row");

        const sets = Number(
            row.querySelector('[data-field="prescribed_sets"]').value
        );

        const min = Number(
            row.querySelector('[data-field="reps_min"]').value
        );

        const max = Number(
            row.querySelector('[data-field="reps_max"]').value
        );

        const notes = row.querySelector('[data-field="notes"]').value.trim();

        if (
            !Number.isInteger(sets) || sets < 1 ||
            !Number.isInteger(min) || min < 1 ||
            !Number.isInteger(max) || max < min
        ) {
            alert("Please enter valid sets and repetition values.");
            return;
        }

        const { error } = await supabase
            .from("workout_program_items")
            .update({
                prescribed_sets: sets,
                reps_min: min,
                reps_max: max,
                notes: notes || null
            })
            .eq("id", id)
            .eq("user_id", currentUser.id);

        if (error) {
            alert(error.message);
            return;
        }

        await loadDays();
        return;
    }

    // DELETE ITEM

    if (action === "delete-item") {

        if (!confirm("Remove this exercise from the program?")) return;

        const { error } = await supabase
            .from("workout_program_items")
            .delete()
            .eq("id", id)
            .eq("user_id", currentUser.id);

        if (error) {
            alert(error.message);
            return;
        }

        await loadDays();
        return;
    }

    // REORDER ITEMS

    if (action === "move-up" || action === "move-down") {

        const item = items.find(i => i.id === id);

        const siblings = items
            .filter(i => i.program_day_id === item.program_day_id)
            .sort((a, b) => a.item_order - b.item_order);

        const index = siblings.findIndex(i => i.id === id);

        const otherIndex = action === "move-up"
            ? index - 1
            : index + 1;

        if (otherIndex < 0 || otherIndex >= siblings.length) return;

        const other = siblings[otherIndex];

        const firstOrder = item.item_order;
        const secondOrder = other.item_order;

        const { error: firstError } = await supabase
            .from("workout_program_items")
            .update({ item_order: -1 })
            .eq("id", item.id)
            .eq("user_id", currentUser.id);

        if (firstError) {
            alert(firstError.message);
            return;
        }

        const { error: secondError } = await supabase
            .from("workout_program_items")
            .update({ item_order: firstOrder })
            .eq("id", other.id)
            .eq("user_id", currentUser.id);

        if (secondError) {
            await supabase.from("workout_program_items")
                .update({ item_order: firstOrder })
                .eq("id", item.id)
                .eq("user_id", currentUser.id);

            alert(secondError.message);
            return;
        }

        const { error: restoreError } = await supabase
            .from("workout_program_items")
            .update({ item_order: secondOrder })
            .eq("id", item.id)
            .eq("user_id", currentUser.id);

        if (restoreError) {
            alert(restoreError.message);
            return;
        }

        await loadDays();
    }
});

// =====================================
// MODALS
// =====================================

function openModal(modal) {
    modal.classList.remove("hidden");
}

function closeModal(modal) {
    modal.classList.add("hidden");
}

document.getElementById("newProgramBtn")
    .addEventListener("click", () => openModal(programModal));

document.getElementById("emptyCreateBtn")
    .addEventListener("click", () => openModal(programModal));

document.getElementById("addDayBtn")
    .addEventListener("click", () => {

        document.getElementById("newDayOrder").value =
            days.length + 1;

        openModal(dayModal);
    });

document.addEventListener("click", event => {

    const button = event.target.closest("[data-action]");

    if (!button) return;

    if (button.dataset.action === "close-program-modal") {
        closeModal(programModal);
    }

    if (button.dataset.action === "close-day-modal") {
        closeModal(dayModal);
    }
});

// =====================================
// PROGRAM SELECTION
// =====================================

programSelect.addEventListener("change", async () => {

    selectedProgramId = programSelect.value;

    await loadSelectedProgram();
});

// =====================================
// NAVIGATION
// =====================================

document.getElementById("backButton")
    .addEventListener("click", () => {
        window.location.href = "./index.html";
    });

// =====================================
// START
// =====================================

initializePage().catch(error => {
    console.error(error);
    alert("Application initialization failed: " + error.message);
});
