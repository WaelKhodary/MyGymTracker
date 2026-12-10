import { supabase } from "./supabase-client.js";

// Check whether the user is logged in
export async function protectPage() {
    const {
        data: { session },
        error
    } = await supabase.auth.getSession();

    if (error || !session) {
        window.location.replace("./login.html");
        return null;
    }

    return session;
}

// Redirect logged-in users away from login page
export async function redirectIfLoggedIn() {
    const {
        data: { session }
    } = await supabase.auth.getSession();

    if (session) {
        window.location.replace("./index.html");
    }
}

// Sign out
export async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
        alert("Unable to sign out: " + error.message);
        return;
    }

    window.location.replace("./login.html");
}
