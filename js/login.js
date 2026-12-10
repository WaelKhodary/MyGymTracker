import { supabase } from "./supabase-client.js";
import { redirectIfLoggedIn } from "./auth.js";

const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");

redirectIfLoggedIn();

loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    loginError.textContent = "";
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            throw error;
        }

        window.location.replace("./index.html");

    } catch (error) {

        loginError.textContent =
            error.message || "Login failed. Please try again.";

        loginButton.disabled = false;
        loginButton.textContent = "Sign In";
    }
});
