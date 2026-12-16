/* =====================================================
   INKLEARN
   Cinematic Writing & Learning Community
   JavaScript Application
===================================================== */

import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    doc,
    getDoc,
    setDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";



/* =====================================================
   1. APPLICATION CONFIGURATION
===================================================== */

const CONFIG = {
    storageKey: "inklearn_data_v2",
    themeKey: "inklearn_theme",
    sessionKey: "inklearn_session"
};


const $ = (selector, parent = document) =>
    parent.querySelector(selector);


const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];


const createId = () =>
    crypto.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;


const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);


const formatDate = date =>
    new Date(date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });


const wordCount = text =>
    text.trim() ? text.trim().split(/\s+/).length : 0;


/* =====================================================
   2. DEFAULT APPLICATION DATA
===================================================== */

const defaultData = {

    user: {
        name: "Writer",
        email: "",
        bio: "Student writer · Finding my voice.",
        joined: new Date().toISOString()
    },

    works: [],

    drafts: [],

    suggestions: [],

    collaborations: [],

    requests: [],

    exercise: "",

    mentor: false,

    premium: false,

    verification: "Not applied"

};


/* =====================================================
   3. STORAGE MANAGEMENT
===================================================== */

function loadData() {

    try {

        const saved = localStorage.getItem(CONFIG.storageKey);

        if (!saved) {
            return structuredClone(defaultData);
        }

        return {
            ...structuredClone(defaultData),
            ...JSON.parse(saved)
        };

    } catch (error) {

        console.error("Storage loading failed:", error);

        return structuredClone(defaultData);

    }

}


let appData = loadData();



let cloudSaveQueue = Promise.resolve();

function saveData() {

    try {

        localStorage.setItem(
            CONFIG.storageKey,
            JSON.stringify(appData)
        );

    } catch (error) {

        console.error("Local storage saving failed:", error);

        showToast("Unable to save. Check browser storage.");

        return false;

    }


    // Save to Firebase when a user is authenticated

    if (auth.currentUser) {

        const userId = auth.currentUser.uid;

        const cloudData = structuredClone(appData);

        cloudSaveQueue = cloudSaveQueue
            .then(() => {

                return setDoc(
                    doc(db, "users", userId, "data", "main"),
                    cloudData
                );

            })
            .catch(error => {

                console.error("Cloud saving failed:", error);

                showToast("Saved locally. Cloud sync failed.");

            });

    }


    return true;

}



/* =====================================================
   4. TOAST NOTIFICATIONS
===================================================== */

let toastTimer;


function showToast(message) {

    const toast = $("#toast");

    if (!toast) return;

    toast.textContent = message;

    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {

        toast.classList.remove("show");

    }, 3000);

}




/* =====================================================
   5. AUTHENTICATION
===================================================== */

let isSignup = false;

const authForm = $("#authForm");


function updateAuthScreen() {

    $("#authEyebrow").textContent =
        isSignup ? "BEGIN YOUR JOURNEY" : "WELCOME BACK";

    $("#authTitle").textContent =
        isSignup ? "Create your account" : "Sign in to InkLearn";

    $("#authSubtitle").textContent =
        isSignup
            ? "Your creative journey begins here."
            : "Continue your writing journey.";

    $("#authSubmit").textContent =
        isSignup ? "Create account" : "Sign in";

    $("#authSwitchText").textContent =
        isSignup ? "Already a member?" : "New to InkLearn?";

    $("#authSwitch").textContent =
        isSignup ? "Sign in" : "Create an account";

    $("#nameLabel").classList.toggle("hidden", !isSignup);

    $("#authName").required = isSignup;

    $("#authPassword").autocomplete =
        isSignup ? "new-password" : "current-password";

    $("#authMessage").textContent = "";
}


$("#authSwitch").addEventListener("click", () => {

    isSignup = !isSignup;

    updateAuthScreen();

});


function showApplication() {

    $("#authScreen").classList.add("hidden");

    $("#app").classList.remove("hidden");

    renderApplication();

    navigateTo("home");

}


authForm.addEventListener("submit", async event => {

    event.preventDefault();

    const email = $("#authEmail").value.trim();

    const password = $("#authPassword").value;

    const name = $("#authName").value.trim();

    const submitButton = $("#authSubmit");

    const message = $("#authMessage");

    message.textContent = "";

    submitButton.disabled = true;


    try {

        if (isSignup) {

            if (!name) {

                message.textContent =
                    "Please enter your display name.";

                return;

            }


            const credential =
                await createUserWithEmailAndPassword(
                    auth,
                    email,
                    password
                );


            // Start with fresh account data
            appData = structuredClone(defaultData);


            appData.user = {

                name: name,

                email: credential.user.email,

                bio: "Student writer · Finding my voice.",

                joined: new Date().toISOString()

            };


            // Save profile to Firestore
            await setDoc(
                doc(db, "users", credential.user.uid),
                appData.user
            );


            saveData();


            localStorage.setItem(
                CONFIG.sessionKey,
                "active"
            );


            authForm.reset();

            showApplication();

            showToast("Welcome to InkLearn!");


        } else {

            const credential =
                await signInWithEmailAndPassword(
                    auth,
                    email,
                    password
                );


            const userId = credential.user.uid;


            // Fetch cloud profile
            const userDoc = await getDoc(
                doc(db, "users", userId)
            );


            // Fetch cloud application data
            const dataDoc = await getDoc(
                doc(db, "users", userId, "data", "main")
            );


            const cloudUser = userDoc.exists()
                ? userDoc.data()
                : {};


            // Restore cloud data
            if (dataDoc.exists()) {

                appData = {

                    ...structuredClone(defaultData),

                    ...dataDoc.data()

                };


                appData.user = {

                    ...appData.user,

                    ...cloudUser,

                    email: credential.user.email

                };

            } else {

                appData = structuredClone(defaultData);


                appData.user = {

                    ...appData.user,

                    ...cloudUser,

                    email: credential.user.email

                };

            }


            // Save restored data locally and to cloud
            saveData();


            localStorage.setItem(
                CONFIG.sessionKey,
                "active"
            );


            authForm.reset();

            showApplication();

            showToast("Welcome back!");

        }

    } catch (error) {

        console.error("Authentication error:", error);


        const errorMessages = {

            "auth/email-already-in-use":
                "This email already has an account.",

            "auth/invalid-email":
                "Please enter a valid email address.",

            "auth/invalid-credential":
                "Incorrect email or password.",

            "auth/weak-password":
                "Your password is too weak.",

            "auth/user-not-found":
                "Account not found.",

            "auth/wrong-password":
                "Incorrect password.",

            "auth/network-request-failed":
                "Network error. Check your internet connection."

        };


        message.textContent =
            errorMessages[error.code] ||
            error.message ||
            "Something went wrong. Please try again.";

    } finally {

        submitButton.disabled = false;

    }

});



/* =====================================================
   6. SIGN OUT
===================================================== */

$("#logoutBtn").addEventListener("click", async () => {

    try {

        await signOut(auth);

        localStorage.removeItem(CONFIG.sessionKey);

        $("#app").classList.add("hidden");

        $("#authScreen").classList.remove("hidden");

        authForm.reset();

        isSignup = false;

        updateAuthScreen();

        showToast("You have signed out.");

    } catch (error) {

        console.error("Sign out error:", error);

        showToast("Unable to sign out. Please try again.");

    }

});

/* =====================================================
   7. PAGE NAVIGATION
===================================================== */

const pageTitles = {

    home: "Your creative space",

    explore: "Explore writing",

    write: "Writing studio",

    workshop: "Writer's Workshop",

    cowrite: "Co-Write",

    learn: "Learn and grow",

    contests: "Literary contests",

    league: "Writers' League",

    earnings: "Creator Opportunities",

    profile: "Author Profile"

};


function navigateTo(page) {

    const target = $(`#page-${page}`);

    if (!target) return;


    $$(".page").forEach(section => {

        section.classList.remove("active");

    });


    target.classList.add("active");


    $$(".nav-item[data-page]").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.page === page
        );

    });


    $("#pageHeading").textContent =
        pageTitles[page] || "InkLearn";


    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });


    if (page === "profile") {
        renderProfile();
    }

    if (page === "explore") {
        renderExplore();
    }

    if (page === "workshop") {
        renderWorkshop();
    }

    if (page === "cowrite") {
        renderCollaborations();
    }

}


document.addEventListener("click", event => {

    const pageButton = event.target.closest("[data-page]");

    if (pageButton) {

        event.preventDefault();

        navigateTo(pageButton.dataset.page);

        return;

    }


    const goButton = event.target.closest("[data-go]");

    if (goButton) {

        navigateTo(goButton.dataset.go);

    }

});


/* =====================================================
   8. THEME MANAGEMENT
===================================================== */

function applyTheme(theme) {

    document.body.classList.toggle(
        "light-mode",
        theme === "light"
    );


    localStorage.setItem(CONFIG.themeKey, theme);

}


function toggleTheme() {

    const current =
        document.body.classList.contains("light-mode")
            ? "light"
            : "dark";


    const next = current === "dark" ? "light" : "dark";

    applyTheme(next);

    showToast(
        next === "light"
            ? "Light theme enabled."
            : "Dark theme enabled."
    );

}


$("#themeToggle").addEventListener("click", toggleTheme);

$("#topTheme").addEventListener("click", toggleTheme);


applyTheme(
    localStorage.getItem(CONFIG.themeKey) || "dark"
);


/* =====================================================
   9. TOP AVATAR AND USER PROFILE
===================================================== */

function updateUserDetails() {

    const name = appData.user.name || "Writer";

    const initial = name.charAt(0).toUpperCase();


    $("#sideName").textContent = name;

    $("#sideAvatar").textContent = initial;

    $("#topAvatar").textContent = initial;

    $("#profileAvatar").textContent = initial;

    $("#profileName").textContent = name;

    $("#profileBio").textContent = appData.user.bio;

}


function renderProfile() {

    updateUserDetails();


    $("#profileNameInput").value =
        appData.user.name;


    $("#profileBioInput").value =
        appData.user.bio;


    const published = appData.works;


    $("#profilePublishedCount").textContent =
        published.length;


    $("#profileWordsCount").textContent =
        published.reduce(
            (total, work) => total + wordCount(work.body),
            0
        );


    $("#profileCollaborationsCount").textContent =
        appData.collaborations.length;


    $("#profileAchievementsCount").textContent =
        getBadges().length;


    renderProfileWorks();

    renderProfileCollaborations();

    renderProfileBadges();


    $("#profileVerifyStatus").textContent =
        appData.verification;

}


function renderProfileWorks() {

    const container = $("#profileWorks");

    if (!container) return;


    if (!appData.works.length) {

        container.innerHTML = `
            <div class="panel">
                <p class="muted">
                    Your published writing will appear here.
                    Start by creating your first piece.
                </p>
                <button class="btn btn-primary" data-go="write">
                    Start writing
                </button>
            </div>
        `;

        return;

    }


    container.innerHTML = appData.works.map(work => `

        <article class="work-card">

            <span class="pill">${escapeHTML(work.type)}</span>

            <h3>${escapeHTML(work.title)}</h3>

            <p>${escapeHTML(work.body.slice(0, 140))}...</p>

            <div class="work-meta">

                <span>${escapeHTML(work.genre)}</span>

                <span>${formatDate(work.date)}</span>

            </div>

            <div class="work-actions">

                <button
                    class="btn btn-outline"
                    data-read="${escapeHTML(work.id)}">
                    Read work
                </button>

            </div>

        </article>

    `).join("");

}


function renderProfileCollaborations() {

    const container = $("#profileCollaborations");

    if (!container) return;


    if (!appData.collaborations.length) {

        container.innerHTML = `
            <div class="panel">
                <p class="muted">
                    Your collaborative projects will appear here.
                </p>
            </div>
        `;

        return;

    }


    container.innerHTML = appData.collaborations.map(project => `

        <div class="panel">

            <h3>${escapeHTML(project.title)}</h3>

            <p class="muted">
                ${escapeHTML(project.description)}
            </p>

            <span class="pill">
                ${escapeHTML(project.type)}
            </span>

        </div>

    `).join("");

}


$("#editProfileBtn").addEventListener("click", () => {

    const form = $("#profileForm");

    form.classList.toggle("hidden");

});


$("#profileForm").addEventListener("submit", event => {

    event.preventDefault();


    const name = $("#profileNameInput").value.trim();

    const bio = $("#profileBioInput").value.trim();


    if (!name) {

        showToast("Please enter your name.");

        return;

    }


    appData.user.name = name;

    appData.user.bio = bio;


    if (!saveData()) return;


    renderProfile();

    $("#profileForm").classList.add("hidden");


    showToast("Your profile has been updated.");

});


/* =====================================================
   10. DASHBOARD
===================================================== */

function renderDashboard() {

    const totalWords = appData.works.reduce(
        (total, work) => total + wordCount(work.body),
        0
    );


    $("#statWorks").textContent =
        appData.works.length;


    $("#statWords").textContent =
        totalWords.toLocaleString("en-IN");


    $("#statSuggestions").textContent =
        appData.suggestions.length;


    $("#statBadges").textContent =
        getBadges().length;


    const hour = new Date().getHours();


    let greeting = "Good evening";


    if (hour < 12) greeting = "Good morning";

    else if (hour < 17) greeting = "Good afternoon";


    $("#pageHeading").textContent =
        `${greeting}, ${appData.user.name}`;


    renderHomeFeed();

}


function renderHomeFeed() {

    const container = $("#homeFeed");

    if (!container) return;


    const latestWorks = [...appData.works]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 6);


    if (!latestWorks.length) {

        container.innerHTML = `
            <div class="panel">
                <h3>The community is waiting for your words.</h3>
                <p class="muted">
                    Publish your first story to begin.
                </p>
                <button class="btn btn-primary" data-go="write">
                    Write something
                </button>
            </div>
        `;

        return;

    }


    container.innerHTML = latestWorks.map(work =>
        createWorkCard(work)
    ).join("");

}


/* =====================================================
   11. WRITING CARD COMPONENT
===================================================== */

function createWorkCard(work) {

    return `

        <article class="work-card">

            <span class="pill">
                ${escapeHTML(work.type)}
            </span>

            <h3>${escapeHTML(work.title)}</h3>

            <p>
                ${escapeHTML(work.body.slice(0, 130))}
                ${work.body.length > 130 ? "..." : ""}
            </p>

            <div class="work-meta">

                <span>${escapeHTML(work.author)}</span>

                <span>${formatDate(work.date)}</span>

            </div>

            <div class="work-actions">

                <button
                    class="btn btn-outline"
                    data-read="${escapeHTML(work.id)}">
                    Read
                </button>

                <button
                    class="btn btn-outline"
                    data-suggest="${escapeHTML(work.id)}">
                    Suggest
                </button>

            </div>

        </article>

    `;

}


/* =====================================================
   12. EXPLORE PAGE
===================================================== */

function renderExplore() {

    const container = $("#exploreFeed");

    if (!container) return;


    const search =
        $("#exploreSearch").value.toLowerCase().trim();


    const type =
        $("#typeFilter").value;


    const genre =
        $("#genreFilter").value;


    const filtered = appData.works.filter(work => {

        const matchesSearch =
            work.title.toLowerCase().includes(search) ||
            work.author.toLowerCase().includes(search) ||
            work.body.toLowerCase().includes(search);


        const matchesType =
            type === "All" || work.type === type;


        const matchesGenre =
            genre === "All" || work.genre === genre;


        return matchesSearch && matchesType && matchesGenre;

    });


    container.innerHTML = filtered.length

        ? filtered.map(createWorkCard).join("")

        : `
            <div class="panel">
                <h3>No writing found.</h3>
                <p class="muted">
                    Try a different search or filter.
                </p>
            </div>
        `;

}


$("#exploreSearch").addEventListener(
    "input",
    renderExplore
);


$("#typeFilter").addEventListener(
    "change",
    renderExplore
);


$("#genreFilter").addEventListener(
    "change",
    renderExplore
);


/* =====================================================
   13. WRITING STUDIO
===================================================== */

const workBody = $("#workBody");


function updateWordCount() {

    const count = wordCount(workBody.value);

    $("#wordCount").textContent =
        `${count.toLocaleString("en-IN")} words`;

}


workBody.addEventListener("input", updateWordCount);


function getEditorData() {

    return {

        id: createId(),

        title: $("#workTitle").value.trim(),

        type: $("#workType").value,

        genre: $("#workGenre").value,

        body: workBody.value.trim(),

        author: appData.user.name,

        date: new Date().toISOString()

    };

}


function clearEditor() {

    $("#writeForm").reset();

    updateWordCount();

}


function renderDrafts() {

    const container = $("#draftList");

    $("#draftCount").textContent =
        `${appData.drafts.length} saved`;


    if (!appData.drafts.length) {

        container.innerHTML = `
            <p class="muted">
                Your saved drafts will appear here.
            </p>
        `;

        return;

    }


    container.innerHTML = appData.drafts.map(draft => `

        <div class="draft-item panel">

            <div>

                <h3>${escapeHTML(draft.title)}</h3>

                <small class="muted">
                    ${wordCount(draft.body)} words
                </small>

            </div>

            <div class="button-row">

                <button
                    class="btn btn-outline"
                    data-load-draft="${escapeHTML(draft.id)}">
                    Continue
                </button>

                <button
                    class="btn btn-outline"
                    data-delete-draft="${escapeHTML(draft.id)}">
                    Delete
                </button>

            </div>

        </div>

    `).join("");

}


$("#saveDraft").addEventListener("click", () => {

    const title = $("#workTitle").value.trim();

    const body = workBody.value.trim();


    if (!title || !body) {

        showToast("Add a title and some writing first.");

        return;

    }


    const draft = getEditorData();


    appData.drafts.push(draft);


    if (!saveData()) return;


    renderDrafts();

    clearEditor();

    showToast("Draft saved successfully.");

});


$("#writeForm").addEventListener("submit", event => {

    event.preventDefault();


    const work = getEditorData();


    if (!work.title || !work.body) {

        showToast("Please complete your writing.");

        return;

    }


    appData.works.push(work);


    if (!saveData()) return;


    clearEditor();

    renderApplication();

    showToast("Your writing has been published!");

});


/* =====================================================
   14. DRAFT MANAGEMENT
===================================================== */

document.addEventListener("click", event => {

    const loadButton =
        event.target.closest("[data-load-draft]");


    if (loadButton) {

        const draft = appData.drafts.find(
            item => item.id === loadButton.dataset.loadDraft
        );


        if (!draft) return;


        $("#workTitle").value = draft.title;

        $("#workType").value = draft.type;

        $("#workGenre").value = draft.genre;

        workBody.value = draft.body;


        updateWordCount();

        navigateTo("write");

        showToast("Draft loaded.");

    }


    const deleteButton =
        event.target.closest("[data-delete-draft]");


    if (deleteButton) {

        const confirmed = confirm(
            "Delete this draft permanently?"
        );


        if (!confirmed) return;


        appData.drafts = appData.drafts.filter(
            item => item.id !== deleteButton.dataset.deleteDraft
        );


        saveData();

        renderDrafts();

        showToast("Draft deleted.");

    }

});


/* =====================================================
   15. READING DIALOG
===================================================== */

function openWork(workId) {

    const work = appData.works.find(
        item => item.id === workId
    );


    if (!work) return;


    $("#workDialogContent").innerHTML = `

        <span class="eyebrow">
            ${escapeHTML(work.type)} · ${escapeHTML(work.genre)}
        </span>

        <h2 id="workDialogTitle">
            ${escapeHTML(work.title)}
        </h2>

        <p class="muted">
            Written by ${escapeHTML(work.author)}
        </p>

        <hr style="border:0;border-top:1px solid var(--border);margin:20px 0;">

        <div style="white-space:pre-wrap;line-height:2;">
            ${escapeHTML(work.body)}
        </div>

    `;


    const dialog = $("#workDialog");

    if (!dialog.open) {
        dialog.showModal();
    }

    $("#workDialogContent").focus();

}


document.addEventListener("click", event => {

    const button = event.target.closest("[data-read]");

    if (!button) return;


    openWork(button.dataset.read);

});


/* =====================================================
   16. DIALOG CLOSE MANAGEMENT
===================================================== */

$$(".close-dialog").forEach(button => {

    button.addEventListener("click", () => {

        button.closest("dialog").close();

    });

});


$$("dialog").forEach(dialog => {

    dialog.addEventListener("click", event => {

        if (event.target === dialog) {

            dialog.close();

        }

    });

});


/* =====================================================
   17. WRITER'S WORKSHOP
===================================================== */

function renderWorkshop() {

    const feed = $("#workshopFeed");

    const inbox = $("#suggestionInbox");


    const otherWorks = appData.works.filter(
        work => work.author !== appData.user.name
    );


    feed.innerHTML = otherWorks.length

        ? otherWorks.map(work => `

            <div class="work-card">

                <h3>${escapeHTML(work.title)}</h3>

                <p class="muted">
                    By ${escapeHTML(work.author)}
                </p>

                <button
                    class="btn btn-outline"
                    data-suggest="${escapeHTML(work.id)}">
                    Give feedback
                </button>

            </div>

        `).join("")

        : `
            <p class="muted">
                Community submissions from other accounts
                will appear here.
            </p>
        `;


    inbox.innerHTML = appData.suggestions.length

        ? appData.suggestions.map(item => `

            <div class="panel">

                <strong>${escapeHTML(item.title)}</strong>

                <p>
                    ${escapeHTML(item.text)}
                </p>

                <small class="muted">
                    ${formatDate(item.date)}
                </small>

            </div>

        `).join("")

        : `
            <p class="muted">
                You haven't received any suggestions yet.
            </p>
        `;

}


document.addEventListener("click", event => {

    const button = event.target.closest("[data-suggest]");

    if (!button) return;


    $("#suggestWorkId").value = button.dataset.suggest;

    $("#suggestForm").reset();

    $("#suggestWorkId").value = button.dataset.suggest;

    $("#suggestDialog").showModal();

});


$("#suggestForm").addEventListener("submit", event => {

    event.preventDefault();


    const work = appData.works.find(
        item => item.id === $("#suggestWorkId").value
    );


    if (!work) {

        showToast("Writing not found.");

        return;

    }


    const suggestion = {

        id: createId(),

        workId: work.id,

        title: work.title,

        excerpt: $("#suggestExcerpt").value.trim(),

        text: $("#suggestText").value.trim(),

        date: new Date().toISOString(),

        from: appData.user.name

    };


    if (!suggestion.text) return;


    // Suggestions for the current user's own writing
    // are added to their inbox.

    if (work.author === appData.user.name) {

        appData.suggestions.push(suggestion);

    }


    saveData();

    $("#suggestDialog").close();

    renderWorkshop();

    showToast("Suggestion submitted.");

});


/* =====================================================
   18. CO-WRITE PROJECTS
===================================================== */

function renderCollaborations() {

    const projects = $("#coProjectList");

    const requests = $("#coRequestList");


    projects.innerHTML = appData.collaborations.length

        ? appData.collaborations.map(project => `

            <div class="panel">

                <span class="pill">
                    ${escapeHTML(project.type)}
                </span>

                <h3>${escapeHTML(project.title)}</h3>

                <p class="muted">
                    ${escapeHTML(project.description)}
                </p>

                <small>
                    Started by ${escapeHTML(project.author)}
                </small>

                ${project.author !== appData.user.name ? `

                    <button
                        class="btn btn-outline"
                        data-request="${escapeHTML(project.id)}">
                        Request to join
                    </button>

                ` : ""}

            </div>

        `).join("")

        : `
            <p class="muted">
                No collaboration projects yet.
                Create the first one.
            </p>
        `;


    requests.innerHTML = appData.requests.length

        ? appData.requests.map(request => `

            <div class="panel">

                <h3>${escapeHTML(request.title)}</h3>

                <p>${escapeHTML(request.note)}</p>

                <span class="pill">
                    ${escapeHTML(request.status)}
                </span>

            </div>

        `).join("")

        : `
            <p class="muted">
                Your collaboration requests will appear here.
            </p>
        `;

}


$("#coWriteForm").addEventListener("submit", event => {

    event.preventDefault();


    const project = {

        id: createId(),

        title: $("#coTitle").value.trim(),

        type: $("#coType").value,

        description: $("#coDescription").value.trim(),

        author: appData.user.name,

        date: new Date().toISOString()

    };


    if (!project.title || !project.description) return;


    appData.collaborations.push(project);


    if (!saveData()) return;


    $("#coWriteForm").reset();

    renderCollaborations();

    renderProfileCollaborations();

    showToast("Collaboration project created.");

});


document.addEventListener("click", event => {

    const button = event.target.closest("[data-request]");

    if (!button) return;


    $("#requestProjectId").value = button.dataset.request;

    $("#requestNote").value = "";

    $("#requestDialog").showModal();

});


$("#requestForm").addEventListener("submit", event => {

    event.preventDefault();


    const project = appData.collaborations.find(
        item => item.id === $("#requestProjectId").value
    );


    if (!project) return;


    const request = {

        id: createId(),

        projectId: project.id,

        title: project.title,

        note: $("#requestNote").value.trim(),

        status: "Pending",

        from: appData.user.name

    };


    if (!request.note) return;


    appData.requests.push(request);


    if (!saveData()) return;


    $("#requestDialog").close();

    renderCollaborations();

    showToast("Collaboration request sent.");

});


/* =====================================================
   19. LEARNING MASTERCLASS
===================================================== */

const lessons = [

    {
        title: "The art of storytelling",
        category: "Storytelling",
        description:
            "Understand characters, conflict, narrative structure and meaningful endings."
    },

    {
        title: "Writing memorable characters",
        category: "Character development",
        description:
            "Build believable characters through decisions, dialogue and motivation."
    },

    {
        title: "The poetry of language",
        category: "Poetry",
        description:
            "Explore imagery, rhythm, metaphor and emotional expression."
    },

    {
        title: "Writing effective dialogue",
        category: "Dialogue",
        description:
            "Make conversations natural while revealing character and moving the story forward."
    },

    {
        title: "Building fictional worlds",
        category: "World building",
        description:
            "Create settings that feel consistent, detailed and meaningful."
    },

    {
        title: "Editing your first draft",
        category: "Editing",
        description:
            "Improve clarity, structure, pacing and sentence flow."
    }

];


function renderLessons() {

    $("#lessonGrid").innerHTML = lessons.map(lesson => `

        <article class="lesson-card">

            <span class="pill">
                ${escapeHTML(lesson.category)}
            </span>

            <h3>${escapeHTML(lesson.title)}</h3>

            <p>${escapeHTML(lesson.description)}</p>

        </article>

    `).join("");

}


$("#lessonExercise").value = appData.exercise;


$("#saveExercise").addEventListener("click", () => {

    const value = $("#lessonExercise").value.trim();


    if (!value) {

        showToast("Write your exercise first.");

        return;

    }


    appData.exercise = value;


    if (!saveData()) return;


    $("#exerciseMessage").textContent =
        "Your exercise has been saved.";


    showToast("Exercise saved.");

});


$("#mentorInterest").addEventListener("click", () => {

    appData.mentor = !appData.mentor;

    if (!saveData()) return;


    $("#mentorStatus").textContent =
        appData.mentor
            ? "Interest registered."
            : "Interest withdrawn.";

    showToast("Mentorship preference updated.");

});


/* =====================================================
   20. CONTESTS
===================================================== */

const contests = [

    {
        title: "The Unwritten Letter",
        type: "Short Story",
        description:
            "Write a story around a letter that changes someone's understanding of the past.",
        status: "Practice prompt"
    },

    {
        title: "Verses of Silence",
        type: "Poetry",
        description:
            "Explore the emotions hidden in silence through an original poem.",
        status: "Practice prompt"
    },

    {
        title: "Beyond the Last Page",
        type: "Flash Fiction",
        description:
            "Create a meaningful story in which the final page changes everything.",
        status: "Practice prompt"
    },

    {
        title: "A Different Tomorrow",
        type: "Creative Writing",
        description:
            "Imagine a future that begins with one unexpected decision.",
        status: "Practice prompt"
    }

];


function renderContests() {

    $("#contestGrid").innerHTML = contests.map(contest => `

        <article class="contest-card">

            <span class="pill">
                ${escapeHTML(contest.type)}
            </span>

            <h3>${escapeHTML(contest.title)}</h3>

            <p class="muted">
                ${escapeHTML(contest.description)}
            </p>

            <span class="pill">
                ${escapeHTML(contest.status)}
            </span>

            <button
                class="btn btn-outline"
                data-go="write">
                Write an entry
            </button>

        </article>

    `).join("");

}


/* =====================================================
   21. WRITERS' LEAGUE
===================================================== */

function getBadges() {

    const badges = [];


    if (appData.works.length >= 1) {

        badges.push({
            icon: "✍",
            title: "First Publication",
            description: "Published your first piece."
        });

    }


    if (appData.works.length >= 5) {

        badges.push({
            icon: "📚",
            title: "Story Collector",
            description: "Published five pieces."
        });

    }


    const totalWords = appData.works.reduce(
        (total, work) => total + wordCount(work.body),
        0
    );


    if (totalWords >= 1000) {

        badges.push({
            icon: "🖋",
            title: "Wordsmith",
            description: "Published 1,000 words."
        });

    }


    if (appData.collaborations.length >= 1) {

        badges.push({
            icon: "🤝",
            title: "Collaborator",
            description: "Created a collaborative project."
        });

    }


    if (appData.suggestions.length >= 1) {

        badges.push({
            icon: "💡",
            title: "Feedback Giver",
            description: "Contributed a writing suggestion."
        });

    }


    return badges;

}


function renderProfileBadges() {

    const badges = getBadges();


    $("#profileBadges").innerHTML = badges.map(badge => `

        <span class="pill">
            ${escapeHTML(badge.icon)}
            ${escapeHTML(badge.title)}
        </span>

    `).join("");

}


function renderLeague() {

    const badges = getBadges();


    $("#badgeGrid").innerHTML = badges.length

        ? badges.map(badge => `

            <article class="badge-card">

                <div class="badge-icon">
                    ${escapeHTML(badge.icon)}
                </div>

                <h4>${escapeHTML(badge.title)}</h4>

                <p>${escapeHTML(badge.description)}</p>

            </article>

        `).join("")

        : `
            <div class="panel">
                <p class="muted">
                    Your achievements will appear as you participate.
                </p>
            </div>
        `;


    const totalWords = appData.works.reduce(
        (total, work) => total + wordCount(work.body),
        0
    );


    $("#communityRanking").innerHTML = `

        <div class="rank-item">

            <span>
                <span class="rank-number">01</span>
                ${escapeHTML(appData.user.name)}
            </span>

            <strong>${totalWords} words</strong>

        </div>

    `;


    $("#editorRanking").innerHTML = `

        <div class="rank-item">

            <span>
                <span class="rank-number">01</span>
                ${escapeHTML(appData.user.name)}
            </span>

            <strong>${appData.works.length} works</strong>

        </div>

    `;

}


/* =====================================================
   22. CREATOR OPPORTUNITIES
===================================================== */

$("#verifyForm").addEventListener("submit", event => {

    event.preventDefault();


    const reason = $("#verifyReason").value.trim();


    if (!reason) {

        showToast("Please explain your application.");

        return;

    }


    appData.verification = "Pending review";


    if (!saveData()) return;


    $("#verificationStatus").textContent =
        appData.verification;


    $("#profileVerifyStatus").textContent =
        appData.verification;


    $("#verifyMessage").textContent =
        "Your demo application has been recorded locally.";


    $("#verifyForm").reset();


    showToast("Verification request recorded.");

});


$("#premiumBtn").addEventListener("click", () => {

    appData.premium = !appData.premium;


    if (!saveData()) return;


    $("#premiumStatus").textContent =
        appData.premium
            ? "Interest registered."
            : "Interest withdrawn.";


    showToast("Premium interest updated.");

});


/* =====================================================
   23. SCROLL BUTTON
===================================================== */

$("#scrollToJourney").addEventListener("click", () => {

    $("#journeySection").scrollIntoView({

        behavior: "smooth",

        block: "start"

    });

});


/* =====================================================
   24. APPLICATION RENDERING
===================================================== */

function renderApplication() {

    updateUserDetails();

    renderDashboard();

    renderExplore();

    renderDrafts();

    renderWorkshop();

    renderCollaborations();

    renderLessons();

    renderContests();

    renderLeague();

    renderProfile();

}



/* =====================================================
   25. APPLICATION INITIALIZATION
===================================================== */

function initializeApp() {

    updateWordCount();

    $("#app").classList.add("hidden");
    $("#authScreen").classList.remove("hidden");

    onAuthStateChanged(auth, async (user) => {

        if (!user) {

            localStorage.removeItem(CONFIG.sessionKey);

            $("#app").classList.add("hidden");
            $("#authScreen").classList.remove("hidden");

            return;

        }

        try {

            const userId = user.uid;

            const userDoc = await getDoc(
                doc(db, "users", userId)
            );

            const dataDoc = await getDoc(
                doc(db, "users", userId, "data", "main")
            );

            const cloudUser = userDoc.exists()
                ? userDoc.data()
                : {};

            if (dataDoc.exists()) {

                appData = {
                    ...structuredClone(defaultData),
                    ...dataDoc.data()
                };

                appData.user = {
                    ...appData.user,
                    ...cloudUser,
                    email: user.email
                };

            } else {

                appData = structuredClone(defaultData);

                appData.user = {
                    ...appData.user,
                    ...cloudUser,
                    email: user.email
                };

            }

            saveData();

            localStorage.setItem(
                CONFIG.sessionKey,
                "active"
            );

            showApplication();

        } catch (error) {

            console.error("App initialization error:", error);

            showToast("Unable to load your cloud data.");

        }

    });

}

initializeApp();

/* =====================================================
   END OF INKLEARN JAVASCRIPT
===================================================== */