
import { supabase } from "./supabase-client.js";
import { protectPage, signOut } from "./auth.js";

// =====================================
// ELEMENTS
// =====================================

const exerciseGrid = document.getElementById("exerciseGrid");
const totalExercises = document.getElementById("totalExercises");
const activeExercises = document.getElementById("activeExercises");

const loadingMessage = document.getElementById("loadingMessage");
const emptyMessage = document.getElementById("emptyMessage");

const modal = document.getElementById("exerciseModal");
const form = document.getElementById("exerciseForm");

const searchInput = document.getElementById("searchExercises");
const muscleFilter = document.getElementById("muscleFilter");

const imageInput = document.getElementById("exerciseImage");
const imagePreview = document.getElementById("imagePreview");

const saveButton = document.getElementById("saveExerciseBtn");
const formError = document.getElementById("formError");

// =====================================
// STATE
// =====================================

let currentUser = null;
let exercises = [];
let selectedImage = null;
let currentImageUrl = null;

// =====================================
// INITIALIZATION
// =====================================

async function initializePage() {

    const session = await protectPage();

    if (!session) return;

    currentUser = session.user;

    await loadExercises();
}

// =====================================
// LOAD EXERCISES
// =====================================

async function loadExercises() {

    loadingMessage.classList.remove("hidden");
    emptyMessage.classList.add("hidden");
    exerciseGrid.innerHTML = "";

    try {

        const { data, error } = await supabase
            .from("exercises")
            .select("*")
            .eq("user_id", currentUser.id)
            .order("name", { ascending: true });

        if (error) throw error;

        exercises = data || [];

        renderExercises();

        updateStatistics();

    } catch (error) {

        console.error(error);

        exerciseGrid.innerHTML =
            `<p class="error-message">Unable to load exercises: ${escapeHTML(error.message)}</p>`;

    } finally {

        loadingMessage.classList.add("hidden");
    }
}

// =====================================
// STATISTICS
// =====================================

function updateStatistics() {

    totalExercises.textContent = exercises.length;

    activeExercises.textContent =
        exercises.filter(exercise => exercise.is_active).length;
}

// =====================================
// RENDER EXERCISES
// =====================================

function renderExercises() {

    const search = searchInput.value.toLowerCase().trim();
    const muscle = muscleFilter.value;

    const filtered = exercises.filter(exercise => {

        const matchesSearch =
            exercise.name.toLowerCase().includes(search);

        const matchesMuscle =
            !muscle || exercise.muscle_group === muscle;

        return matchesSearch && matchesMuscle;
    });

    exerciseGrid.innerHTML = "";

    if (filtered.length === 0) {

        emptyMessage.classList.remove("hidden");
        return;
    }

    emptyMessage.classList.add("hidden");

    filtered.forEach(exercise => {

        const card = document.createElement("article");

        card.className = "exercise-card";

        const image = exercise.image_url
            ? `<img src="${escapeHTML(exercise.image_url)}"
                    alt="${escapeHTML(exercise.name)}"
                    loading="lazy">`
            : `<div class="exercise-placeholder">🏋️</div>`;

        card.innerHTML = `
            <div class="exercise-image">
                ${image}
                ${exercise.is_active
                    ? ""
                    : '<span class="inactive-badge">Inactive</span>'}
            </div>

            <div class="exercise-card-body">

                <span class="muscle-tag">
                    ${escapeHTML(exercise.muscle_group || "Other")}
                </span>

                <h3>${escapeHTML(exercise.name)}</h3>

                <p class="exercise-category">
                    ${escapeHTML(exercise.category || "Not specified")}
                </p>

                <p class="exercise-description">
                    ${escapeHTML(exercise.description || "No instructions added yet.")}
                </p>

                <div class="exercise-actions">
                    <button class="edit-btn" data-action="edit"
                        data-id="${exercise.id}">
                        Edit
                    </button>

                    <button class="toggle-btn" data-action="toggle"
                        data-id="${exercise.id}">
                        ${exercise.is_active ? "Deactivate" : "Activate"}
                    </button>
                </div>

            </div>
        `;

        exerciseGrid.appendChild(card);
    });
}

// =====================================
// SAFE HTML
// =====================================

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
// MODAL
// =====================================

function openModal(exercise = null) {

    form.reset();

    formError.textContent = "";

    selectedImage = null;
    currentImageUrl = null;

    imagePreview.innerHTML = "";

    if (exercise) {

        document.getElementById("modalTitle").textContent =
            "Edit Exercise";

        document.getElementById("exerciseId").value =
            exercise.id;

        document.getElementById("exerciseName").value =
            exercise.name;

        document.getElementById("exerciseCategory").value =
            exercise.category || "";

        document.getElementById("muscleGroup").value =
            exercise.muscle_group || "";

        document.getElementById("exerciseDescription").value =
            exercise.description || "";

        currentImageUrl = exercise.image_url;

        if (currentImageUrl) {
            showImage(currentImageUrl);
        }

    } else {

        document.getElementById("modalTitle").textContent =
            "Add New Exercise";

        document.getElementById("exerciseId").value = "";
    }

    modal.classList.remove("hidden");
}

function closeModal() {

    modal.classList.add("hidden");

    form.reset();

    selectedImage = null;
    currentImageUrl = null;
    imagePreview.innerHTML = "";
}

// =====================================
// IMAGE PREVIEW
// =====================================

function showImage(url) {

    imagePreview.innerHTML = "";

    const img = document.createElement("img");

    img.src = url;
    img.alt = "Exercise preview";

    imagePreview.appendChild(img);
}

imageInput.addEventListener("change", () => {

    const file = imageInput.files[0];

    selectedImage = file || null;

    imagePreview.innerHTML = "";

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {

        formError.textContent = "Please select a JPG, PNG or WEBP image.";

        selectedImage = null;
        imageInput.value = "";

        return;
    }

    if (file.size > 5 * 1024 * 1024) {

        formError.textContent = "Image size must not exceed 5 MB.";

        selectedImage = null;
        imageInput.value = "";

        return;
    }

    formError.textContent = "";

    const previewUrl = URL.createObjectURL(file);

    showImage(previewUrl);
});

// =====================================
// UPLOAD IMAGE
// =====================================

async function uploadExerciseImage(file) {

    const extension = file.name.split(".").pop().toLowerCase();

    const fileName =
        `${currentUser.id}/${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
        .from("exercise-images")
        .upload(fileName, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
        });

    if (error) throw error;

    const { data } = supabase.storage
        .from("exercise-images")
        .getPublicUrl(fileName);

    return data.publicUrl;
}

// =====================================
// SAVE EXERCISE
// =====================================

form.addEventListener("submit", async event => {

    event.preventDefault();

    formError.textContent = "";

    const id = document.getElementById("exerciseId").value;

    const name =
        document.getElementById("exerciseName").value.trim();

    const category =
        document.getElementById("exerciseCategory").value || null;

    const muscle =
        document.getElementById("muscleGroup").value;

    const description =
        document.getElementById("exerciseDescription").value.trim();

    if (!name || !muscle) {

        formError.textContent =
            "Exercise name and target muscle are required.";

        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {

        let imageUrl = currentImageUrl;

        if (selectedImage) {
            imageUrl = await uploadExerciseImage(selectedImage);
        }

        const exerciseData = {
            user_id: currentUser.id,
            name,
            category,
            muscle_group: muscle,
            description: description || null,
            image_url: imageUrl
        };

        let result;

        if (id) {

            result = await supabase
                .from("exercises")
                .update(exerciseData)
                .eq("id", id)
                .eq("user_id", currentUser.id);

        } else {

            result = await supabase
                .from("exercises")
                .insert(exerciseData);
        }

        if (result.error) throw result.error;

        closeModal();

        await loadExercises();

    } catch (error) {

        console.error(error);

        formError.textContent = error.message;

    } finally {

        saveButton.disabled = false;
        saveButton.textContent = "Save Exercise";
    }
});

// =====================================
// EDIT / ACTIVATE / DEACTIVATE
// =====================================

exerciseGrid.addEventListener("click", async event => {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    const exercise = exercises.find(item => item.id === id);

    if (!exercise) return;

    if (action === "edit") {

        openModal(exercise);

        return;
    }

    if (action === "toggle") {

        const newStatus = !exercise.is_active;

        const confirmed = window.confirm(
            `${newStatus ? "Activate" : "Deactivate"} ${exercise.name}?`
        );

        if (!confirmed) return;

        button.disabled = true;

        try {

            const { error } = await supabase
                .from("exercises")
                .update({ is_active: newStatus })
                .eq("id", id)
                .eq("user_id", currentUser.id);

            if (error) throw error;

            await loadExercises();

        } catch (error) {

            alert("Unable to update exercise: " + error.message);

        } finally {

            button.disabled = false;
        }
    }
});

// =====================================
// SEARCH AND FILTER
// =====================================

searchInput.addEventListener("input", renderExercises);

muscleFilter.addEventListener("change", renderExercises);

// =====================================
// BUTTONS
// =====================================

document.getElementById("addExerciseBtn")
    .addEventListener("click", () => openModal());

document.getElementById("closeModalBtn")
    .addEventListener("click", closeModal);

document.getElementById("cancelBtn")
    .addEventListener("click", closeModal);

document.getElementById("backButton")
    .addEventListener("click", () => {
        window.location.href = "./index.html";
    });

// =====================================
// START
// =====================================

initializePage();
