
import { supabase } from "../supabase-client.js";
import { protectPage, signOut } from "./auth.js";

let allSessions = [];
let allEntries = [];
let exerciseMap = new Map();
let showAllHistory = false;

const $ = (id) => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatNumber(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 1
    }).format(value);
}

function formatDate(value) {
    if (!value) return "—";

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getMonthKey(date) {
    return `${date.getFullYear()}-${String(
        date.getMonth() + 1
    ).padStart(2, "0")}`;
}

function getWeekStart(date) {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);

    const day = result.getDay();
    result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));

    return result;
}

function showError(message) {
    const errorBox = $("dashboardError");
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
}

function calculateVolume(entries) {
    return entries.reduce((total, entry) => {
        return total +
            (Number(entry.weight) * Number(entry.reps));
    }, 0);
}

async function loadDashboard() {
    const session = await protectPage();

    if (!session) return;

    $("logoutButton").addEventListener("click", signOut);

    $("dashboardDate").textContent =
        new Date().toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    $("toggleHistoryButton").addEventListener("click", () => {
        showAllHistory = !showAllHistory;
        $("toggleHistoryButton").textContent =
            showAllHistory ? "Show Less" : "Show All";

        renderHistory();
    });

    try {
        const [sessionsResult, entriesResult, exercisesResult] =
            await Promise.all([

                supabase
                    .from("workout_sessions")
                    .select("id, workout_date, title, notes")
                    .order("workout_date", { ascending: false }),

                supabase
                    .from("workout_entries")
                    .select("id, session_id, exercise_id, weight, reps, set_number, entry_order"),

                supabase
                    .from("exercises")
                    .select("id, name, muscle_group")
            ]);

        if (sessionsResult.error) throw sessionsResult.error;
        if (entriesResult.error) throw entriesResult.error;
        if (exercisesResult.error) throw exercisesResult.error;

        allSessions = sessionsResult.data || [];
        allEntries = entriesResult.data || [];

        exerciseMap = new Map(
            (exercisesResult.data || []).map(exercise => [
                exercise.id,
                exercise
            ])
        );

        renderOverview();
        renderReports();
        renderPersonalRecords();
        renderHistory();

    } catch (error) {
        console.error("Dashboard loading error:", error);
        showError("Unable to load dashboard data: " + error.message);
    }
}

function renderOverview() {
    const today = new Date();
    const currentMonth = getMonthKey(today);

    const monthlySessions = allSessions.filter(session => {
        if (!session.workout_date) return false;

        const [year, month] = session.workout_date.split("-");
        return `${year}-${month}` === currentMonth;
    });

    const totalVolume = calculateVolume(allEntries);

    $("totalWorkouts").textContent =
        formatNumber(allSessions.length);

    $("monthlyWorkouts").textContent =
        formatNumber(monthlySessions.length);

    $("totalSets").textContent =
        formatNumber(allEntries.length);

    $("totalVolume").textContent =
        formatNumber(totalVolume) + " kg";
}

function getWeeklyData() {
    const today = new Date();
    const currentWeek = getWeekStart(today);

    const weeks = [];

    for (let i = 7; i >= 0; i--) {
        const start = new Date(currentWeek);
        start.setDate(start.getDate() - (i * 7));

        const end = new Date(start);
        end.setDate(end.getDate() + 7);

        weeks.push({
            start,
            end,
            label: start.toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short"
            }),
            workouts: 0,
            volume: 0
        });
    }

    const sessionWeekMap = new Map();

    for (const session of allSessions) {
        if (!session.workout_date) continue;

        const [year, month, day] =
            session.workout_date.split("-").map(Number);

        const date = new Date(year, month - 1, day);
        const week = weeks.find(item =>
            date >= item.start && date < item.end
        );

        if (week) {
            week.workouts++;
            sessionWeekMap.set(session.id, week);
        }
    }

    for (const entry of allEntries) {
        const week = sessionWeekMap.get(entry.session_id);

        if (week) {
            week.volume +=
                Number(entry.weight) * Number(entry.reps);
        }
    }

    return weeks;
}

function renderBarChart(containerId, weeks, field, suffix = "") {
    const container = $(containerId);
    const maxValue = Math.max(
        1,
        ...weeks.map(week => week[field])
    );

    container.innerHTML = `
        <div class="chart-bars">
            ${weeks.map(week => {
                const value = week[field];
                const height = Math.max(
                    value > 0 ? 5 : 0,
                    (value / maxValue) * 100
                );

                return `
                    <div class="chart-column">
                        <div class="chart-value">
                            ${formatNumber(value)}${suffix}
                        </div>
                        <div class="chart-bar-track">
                            <div class="chart-bar"
                                 style="height:${height}%">
                            </div>
                        </div>
                        <div class="chart-label">
                            ${escapeHTML(week.label)}
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

function renderReports() {
    const weeks = getWeeklyData();

    renderBarChart(
        "weeklyWorkoutChart",
        weeks,
        "workouts"
    );

    renderBarChart(
        "weeklyVolumeChart",
        weeks,
        "volume",
        " kg"
    );
}

function renderPersonalRecords() {
    const records = new Map();

    for (const entry of allEntries) {
        const exercise = exerciseMap.get(entry.exercise_id);

        if (!exercise) continue;

        const existing = records.get(entry.exercise_id);
        const weight = Number(entry.weight);

        const session = allSessions.find(
            item => item.id === entry.session_id
        );

        const date = session?.workout_date || "";

        if (
            !existing ||
            weight > existing.weight ||
            (weight === existing.weight && date > existing.date)
        ) {
            records.set(entry.exercise_id, {
                name: exercise.name,
                muscle: exercise.muscle_group,
                weight,
                date
            });
        }
    }

    const sortedRecords = [...records.values()].sort(
        (a, b) => b.weight - a.weight
    );

    if (!sortedRecords.length) {
        $("personalRecords").innerHTML = `
            <div class="dashboard-empty">
                No personal records yet. Record your workouts
                to start tracking your progress.
            </div>
        `;
        return;
    }

    $("personalRecords").innerHTML = `
        <div class="dashboard-table-wrap">
            <table class="dashboard-table">
                <thead>
                    <tr>
                        <th>Exercise</th>
                        <th>Muscle Group</th>
                        <th>Best Weight</th>
                        <th>Date</th>
                    </tr>
                </thead>
                <tbody>
                    ${sortedRecords.map(record => `
                        <tr>
                            <td>
                                <strong>${escapeHTML(record.name)}</strong>
                            </td>
                            <td>${escapeHTML(record.muscle || "—")}</td>
                            <td>
                                <span class="record-weight">
                                    ${formatNumber(record.weight)} kg
                                </span>
                            </td>
                            <td>${formatDate(record.date)}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderHistory() {
    const container = $("workoutHistory");

    if (!allSessions.length) {
        container.innerHTML = `
            <div class="dashboard-empty">
                No workouts recorded yet.
            </div>
        `;
        return;
    }

    const sessions = showAllHistory
        ? allSessions
        : allSessions.slice(0, 5);

    container.innerHTML = sessions.map(session => {
        const entries = allEntries.filter(
            entry => entry.session_id === session.id
        );

        const volume = calculateVolume(entries);

        const exerciseGroups = new Map();

        for (const entry of entries) {
            const exercise = exerciseMap.get(entry.exercise_id);
            const name = exercise?.name || "Unknown exercise";

            if (!exerciseGroups.has(entry.exercise_id)) {
                exerciseGroups.set(entry.exercise_id, {
                    name,
                    sets: []
                });
            }

            exerciseGroups.get(entry.exercise_id).sets.push(entry);
        }

        return `
            <article class="history-card">
                <div class="history-card-header">
                    <div>
                        <span class="history-date">
                            ${formatDate(session.workout_date)}
                        </span>
                        <h3>${escapeHTML(session.title || "Workout Session")}</h3>
                        <p>
                            ${exerciseGroups.size} exercises
                            · ${entries.length} sets
                            · ${formatNumber(volume)} kg volume
                        </p>
                    </div>

                    <span class="history-arrow">⌄</span>
                </div>

                <details class="history-details">
                    <summary>View workout details</summary>

                    ${[...exerciseGroups.values()].map(group => `
                        <div class="history-exercise">
                            <strong>${escapeHTML(group.name)}</strong>

                            <div class="history-set-list">
                                ${group.sets
                                    .sort((a, b) =>
                                        Number(a.set_number || 0) -
                                        Number(b.set_number || 0)
                                    )
                                    .map(entry => `
                                        <span>
                                            Set ${entry.set_number ?? "—"}:
                                            ${formatNumber(Number(entry.weight))} kg
                                            × ${formatNumber(Number(entry.reps))}
                                            reps
                                        </span>
                                    `).join("")}
                            </div>
                        </div>
                    `).join("")}

                    ${session.notes ? `
                        <p class="history-notes">
                            ${escapeHTML(session.notes)}
                        </p>
                    ` : ""}
                </details>
            </article>
        `;
    }).join("");
}

loadDashboard();
