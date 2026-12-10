import { supabase } from "../supabase-client.js";
import { protectPage } from "../auth.js";

// =====================================
// ELEMENTS
// =====================================

const programNameElement = document.getElementById("programName");
const workoutDate = document.getElementById("workoutDate");
const trainingDaySelect = document.getElementById("trainingDaySelect");

const dayDescription = document.getElementById("dayDescription");

const loadingMessage = document.getElementById("loadingMessage");
const noProgramMessage = document.getElementById("noProgramMessage");
const noExercisesMessage = document.getElementById("noExercisesMessage");

const workoutContent = document.getElementById("workoutContent");
const exercisesContainer = document.getElementById("exercisesContainer");

const exerciseCount = document.getElementById("exerciseCount");
const sessionNotes = document.getElementById("sessionNotes");

const saveWorkoutBtn = document.getElementById("saveWorkoutBtn");
const saveMessage = document.getElementById("saveMessage");

// =====================================
// STATE
// =====================================

let currentUser = null;
let activeProgram = null;
let trainingDays = [];
let programItems = [];
let exercises = [];

let selectedDay = null;

// =====================================
// INITIALIZATION
// =====================================

async function initializePage() {

    const session = await protectPage();

    if (!session) return;

    currentUser = session.user;

    workoutDate.value = getLocalDateString();

    await loadActiveProgram();
}

// =====================================
// HELPERS
// =====================================

function getLocalDateString() {

    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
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
// LOAD ACTIVE PROGRAM
// =====================================

async function loadActiveProgram() {

    try {

        const { data, error } = await supabase
            .from("workout_programs")
            .select("id, name")
            .eq("user_id", currentUser.id)
            .eq("is_active", true)
            .maybeSingle();

        if (error) throw error;

        if (!data) {

            showNoProgram();
            return;
        }

        activeProgram = data;

        programNameElement.textContent = activeProgram.name;

        await loadTrainingDays();

    } catch (error) {

        console.error(error);

        loadingMessage.textContent =
            "Unable to load your training program: " + error.message;
    }
}

// =====================================
// LOAD TRAINING DAYS
// =====================================

async function loadTrainingDays() {

    const { data, error } = await supabase
        .from("workout_program_days")
        .select("id, day_name, day_order")
        .eq("user_id", currentUser.id)
        .eq("program_id", activeProgram.id)
        .order("day_order");

    if (error) throw error;

    trainingDays = data || [];

    if (trainingDays.length === 0) {

        loadingMessage.textContent =
            "Your active program does not contain any training days.";

        return;
    }

    trainingDaySelect.innerHTML = trainingDays.map(day => `
        <option value="${day.id}">
            Day ${day.day_order} - ${escapeHTML(day.day_name)}
        </option>
    `).join("");

    trainingDaySelect.disabled = false;

    await loadProgramItems();

    loadingMessage.classList.add("hidden");

    selectedDay = trainingDays[0];

    trainingDaySelect.value = selectedDay.id;

    await renderSelectedDay();
}

// =====================================
// LOAD PROGRAM ITEMS AND EXERCISES
// =====================================

async function loadProgramItems() {

    const dayIds = trainingDays.map(day => day.id);

    const { data: itemData, error: itemError } = await supabase
        .from("workout_program_items")
        .select(`
            id,
            program_day_id,
            exercise_id,
            prescribed_sets,
            reps_min,
            reps_max,
            item_order,
            notes
        `)
        .eq("user_id", currentUser.id)
        .in("program_day_id", dayIds)
        .order("item_order");

    if (itemError) throw itemError;

    programItems = itemData || [];

    const exerciseIds = [
        ...new Set(programItems.map(item => item.exercise_id))
    ];

    if (exerciseIds.length === 0) {

        exercises = [];
        return;
    }

    const { data: exerciseData, error: exerciseError } = await supabase
        .from("exercises")
        .select("id, name, muscle_group, image_url")
        .eq("user_id", currentUser.id)
        .in("id", exerciseIds);

    if (exerciseError) throw exerciseError;

    exercises = exerciseData || [];
}

// =====================================
// RENDER SELECTED DAY
// =====================================

async function renderSelectedDay() {

    selectedDay = trainingDays.find(
        day => day.id === trainingDaySelect.value
    );

    if (!selectedDay) return;

    saveMessage.textContent = "";
    sessionNotes.value = "";

    dayDescription.textContent =
        `Day ${selectedDay.day_order} · ${selectedDay.day_name}`;

    const dayItems = programItems
        .filter(item => item.program_day_id === selectedDay.id)
        .sort((a, b) => a.item_order - b.item_order);

    exercisesContainer.innerHTML = "";

    workoutContent.classList.add("hidden");
    noExercisesMessage.classList.add("hidden");

    if (dayItems.length === 0) {

        noExercisesMessage.classList.remove("hidden");
        return;
    }

    exerciseCount.textContent =
        `${dayItems.length} Exercises`;

    dayItems.forEach((item, index) => {

        const exercise = exercises.find(
            entry => entry.id === item.exercise_id
        );

        const card = createExerciseCard(item, exercise, index);

        exercisesContainer.appendChild(card);
    });

    workoutContent.classList.remove("hidden");
}

// =====================================
// CREATE EXERCISE CARD
// =====================================

function createExerciseCard(item, exercise, index) {

    const card = document.createElement("section");

    card.className = "workout-exercise-card";

    const exerciseName = exercise?.name || "Unavailable exercise";

    const imageHTML = exercise?.image_url
        ? `
            <img
                src="${escapeHTML(exercise.image_url)}"
                alt="${escapeHTML(exerciseName)}"
            >
        `
        : `<div class="workout-exercise-placeholder">🏋️</div>`;

    const muscleGroup = exercise?.muscle_group
        ? escapeHTML(exercise.muscle_group)
        : "Exercise";

    const setRows = Array.from(
        { length: item.prescribed_sets },
        (_, setIndex) => `
            <div class="workout-set-row">

                <div class="set-number">
                    ${setIndex + 1}
                </div>

                <div class="set-input-group">
                    <label>Weight (kg)</label>
                    <input
                        type="number"
                        min="0"
                        step="0.25"
                        inputmode="decimal"
                        placeholder="kg"
                        data-set-weight
                        data-set-number="${setIndex + 1}"
                    >
                </div>

                <div class="set-input-group">
                    <label>Reps</label>
                    <input
                        type="number"
                        min="1"
                        step="1"
                        inputmode="numeric"
                        placeholder="Reps"
                        data-set-reps
                        data-set-number="${setIndex + 1}"
                    >
                </div>

            </div>
        `
    ).join("");

    card.innerHTML = `

        <div class="workout-exercise-header">

            <div class="workout-exercise-image">
                ${imageHTML}
            </div>

            <div class="workout-exercise-info">

                <span class="workout-exercise-number">
                    EXERCISE ${index + 1}
                </span>

                <h3>${escapeHTML(exerciseName)}</h3>

                <span class="workout-muscle-group">
                    ${muscleGroup}
                </span>

                <div class="prescribed-info">
                    <strong>${item.prescribed_sets} Sets</strong>
                    <span>${item.reps_min}–${item.reps_max} Reps</span>
                </div>

                ${
                    item.notes
                        ? `<p class="exercise-program-note">${escapeHTML(item.notes)}</p>`
                        : ""
                }

            </div>

        </div>

        <div class="workout-sets">

            <div class="workout-sets-heading">
                <span>SET</span>
                <span>WEIGHT</span>
                <span>REPS</span>
            </div>

            ${setRows}

        </div>
    `;

    card.dataset.exerciseId = item.exercise_id;
    card.dataset.entryOrder = item.item_order;

    return card;
}

// =====================================
// SAVE WORKOUT
// =====================================

async function saveWorkout() {

    saveMessage.textContent = "";

    if (!selectedDay) {
        saveMessage.textContent = "Please select a training day.";
        return;
    }

    if (!workoutDate.value) {
        saveMessage.textContent = "Please select the workout date.";
        return;
    }

    const entries = [];

    const exerciseCards = [
        ...exercisesContainer.querySelectorAll(".workout-exercise-card")
    ];

    for (const card of exerciseCards) {

        const exerciseId = card.dataset.exerciseId;
        const entryOrder = Number(card.dataset.entryOrder);

        const weightInputs = [
            ...card.querySelectorAll("[data-set-weight]")
        ];

        const repsInputs = [
            ...card.querySelectorAll("[data-set-reps]")
        ];

        for (let i = 0; i < weightInputs.length; i++) {

            const weightValue = weightInputs[i].value.trim();
            const repsValue = repsInputs[i].value.trim();

            // Skip a completely empty set.
            if (weightValue === "" && repsValue === "") {
                continue;
            }

            // Both values are required for a completed set.
            if (weightValue === "" || repsValue === "") {

                saveMessage.textContent =
                    `Please complete both weight and reps for set ${i + 1}.`;

                return;
            }

            const weight = Number(weightValue);
            const reps = Number(repsValue);

            if (!Number.isFinite(weight) || weight < 0) {

                saveMessage.textContent =
                    `Invalid weight in set ${i + 1}.`;

                return;
            }

            if (!Number.isInteger(reps) || reps < 1) {

                saveMessage.textContent =
                    `Invalid repetitions in set ${i + 1}.`;

                return;
            }

            entries.push({

                user_id: currentUser.id,
                exercise_id: exerciseId,

                weight,
                reps,

                entry_order: entryOrder,
                set_number: i + 1,

                sets_completed: null,
                notes: null
            });
        }
    }

    if (entries.length === 0) {

        saveMessage.textContent =
            "Please record at least one completed set before saving.";

        return;
    }

    saveWorkoutBtn.disabled = true;
    saveWorkoutBtn.textContent = "Saving...";

    try {

        // Create workout session first.

        const { data: sessionData, error: sessionError } = await supabase
            .from("workout_sessions")
            .insert({
                user_id: currentUser.id,
                workout_date: workoutDate.value,
                title: `${activeProgram.name} - ${selectedDay.day_name}`,
                notes: sessionNotes.value.trim() || null
            })
            .select("id")
            .single();

        if (sessionError) throw sessionError;

        const sessionId = sessionData.id;

        // Attach all completed sets to this session.

        const rowsToInsert = entries.map(entry => ({
            ...entry,
            session_id: sessionId
        }));

        const { error: entriesError } = await supabase
            .from("workout_entries")
            .insert(rowsToInsert);

        if (entriesError) {

            // Remove the empty session if saving its entries failed.

            const { error: rollbackError } = await supabase
                .from("workout_sessions")
                .delete()
                .eq("id", sessionId)
                .eq("user_id", currentUser.id);

            if (rollbackError) {
                throw new Error(
                    entriesError.message +
                    " | Also unable to remove the empty session: " +
                    rollbackError.message
                );
            }

            throw entriesError;
        }

        saveMessage.textContent =
            `Workout saved successfully. ${entries.length} sets recorded.`;

        saveMessage.classList.add("success-message");

        // Clear the inputs for the next workout.

        await renderSelectedDay();

    } catch (error) {

        console.error(error);

        saveMessage.textContent =
            "Unable to save workout: " + error.message;

        saveMessage.classList.remove("success-message");

    } finally {

        saveWorkoutBtn.disabled = false;
        saveWorkoutBtn.textContent = "Save Workout";
    }
}

// =====================================
// EMPTY STATES
// =====================================

function showNoProgram() {

    loadingMessage.classList.add("hidden");
    noProgramMessage.classList.remove("hidden");

    programNameElement.textContent = "No active program";
}

// =====================================
// EVENTS
// =====================================

trainingDaySelect.addEventListener("change", async () => {

    await renderSelectedDay();
});

saveWorkoutBtn.addEventListener("click", saveWorkout);

document.getElementById("backButton")
    .addEventListener("click", () => {

        window.location.href = "./index.html";
    });

document.getElementById("openProgramsBtn")
    .addEventListener("click", () => {

        window.location.href = "./program.html";
    });

// =====================================
// START
// =====================================

initializePage().catch(error => {

    console.error(error);

    loadingMessage.textContent =
        "Application initialization failed: " + error.message;
});
