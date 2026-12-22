// UniConnect frontend: browser JavaScript that communicates with the Express API.
"use strict";

const API_BASE = "http://localhost:5000/api";
const TYPES = ["internship", "hackathon", "scholarship", "research", "event"];
const $ = selector => document.querySelector(selector);
const appRoot = $("#app");
const navRoot = $("#nav");

let token = localStorage.getItem("token") || "";
let user = null;
try {
  user = JSON.parse(localStorage.getItem("user") || "null");
} catch {
  localStorage.removeItem("user");
}
let filters = { q: "", type: "" };

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

function showError(message) {
  appRoot.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
  } catch {
    throw new Error("Cannot connect to the backend. Make sure node server.js is running on port 5000.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}

function saveSession(result) {
  token = result.token;
  user = result.user;
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}

function clearSession() {
  token = "";
  user = null;
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

function navigate(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}

function renderNav() {
  if (user) {
    navRoot.innerHTML = `
      <a href="#/">Explore</a>
      ${user.role === "organizer" ? '<a href="#/new">+ Post opportunity</a>' : '<a href="#/mine">My applications</a>'}
      <span>Hi, ${escapeHtml(user.name)}</span>
      <button type="button" data-action="logout">Logout</button>`;
  } else {
    navRoot.innerHTML = '<a href="#/login">Login</a><a href="#/register">Register</a>';
  }
}

function typeOptions(selected = "") {
  return TYPES.map(type =>
    `<option value="${type}" ${selected === type ? "selected" : ""}>${type[0].toUpperCase() + type.slice(1)}</option>`
  ).join("");
}

function renderOpportunityCard(item) {
  const description = String(item.description || "");
  const owner = item.createdBy?.name || "UniConnect member";
  return `
    <article class="card">
      <span class="chip">${escapeHtml(item.type)}</span>
      <h3>${escapeHtml(item.title)}</h3>
      <div class="muted">${escapeHtml(item.organization)} · ${escapeHtml(item.location || "Remote")}</div>
      <p>${escapeHtml(description.slice(0, 150))}${description.length > 150 ? "…" : ""}</p>
      <div class="muted">Deadline: ${formatDate(item.deadline)} · Posted by ${escapeHtml(owner)}</div>
      <div class="card-actions"><a class="btn" href="#/opp/${encodeURIComponent(item._id)}">View details</a></div>
    </article>`;
}

async function listView() {
  appRoot.innerHTML = "<p>Loading opportunities...</p>";
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);

  const [stats, opportunities] = await Promise.all([
    api("/opportunities/stats"),
    api(`/opportunities?${params.toString()}`)
  ]);

  appRoot.innerHTML = `
    <h2>Explore opportunities</h2>
    <div class="toolbar">
      <input id="searchInput" type="search" placeholder="Search internships, events, organizations..." value="${escapeHtml(filters.q)}">
      <select id="typeFilter"><option value="">All types</option>${typeOptions(filters.type)}</select>
      <button type="button" data-action="search">Search</button>
      <button type="button" class="secondary" data-action="clear-search">Clear</button>
    </div>
    <div class="stats">
      ${stats.length ? stats.map(item => `<span class="chip">${escapeHtml(item.type)}: ${Number(item.count) || 0}</span>`).join("") : '<span class="muted">No opportunities posted yet.</span>'}
    </div>
    <div class="grid">
      ${opportunities.length ? opportunities.map(renderOpportunityCard).join("") : '<div class="empty">No opportunities found. Try another search or check back later.</div>'}
    </div>`;
}

function authView(mode) {
  const isLogin = mode === "login";
  appRoot.innerHTML = `
    <form id="authForm" class="form-card">
      <h2>${isLogin ? "Welcome back" : "Create your account"}</h2>
      ${isLogin ? "" : `
        <label for="name">Full name</label>
        <input id="name" name="name" required minlength="2" maxlength="100" autocomplete="name">
      `}
      <label for="email">Email</label>
      <input id="email" name="email" type="email" required autocomplete="email">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required minlength="6" autocomplete="${isLogin ? "current-password" : "new-password"}">
      ${isLogin ? "" : `
        <label for="role">Account type</label>
        <select id="role" name="role">
          <option value="student">Student</option>
          <option value="organizer">Organizer (club / faculty)</option>
        </select>
      `}
      <div class="form-actions">
        <button type="submit">${isLogin ? "Login" : "Register"}</button>
        <a href="#/${isLogin ? "register" : "login"}">${isLogin ? "Create an account" : "Already registered? Login"}</a>
      </div>
    </form>`;
}

function opportunityFormView() {
  if (!user || user.role !== "organizer") {
    showError("Only organizer accounts can post opportunities.");
    return;
  }
  appRoot.innerHTML = `
    <form id="opportunityForm" class="form-card">
      <h2>Post an opportunity</h2>
      <label for="title">Opportunity title</label>
      <input id="title" name="title" required maxlength="150">
      <label for="organization">Organization</label>
      <input id="organization" name="organization" required maxlength="150">
      <label for="type">Type</label>
      <select id="type" name="type" required>${typeOptions()}</select>
      <label for="location">Location</label>
      <input id="location" name="location" placeholder="Remote / Bengaluru / Mysuru">
      <label for="deadline">Application deadline</label>
      <input id="deadline" name="deadline" type="date" required>
      <label for="description">Description</label>
      <textarea id="description" name="description" required maxlength="10000"></textarea>
      <label for="tags">Tags (comma separated)</label>
      <input id="tags" name="tags" placeholder="Java, Python, Web Development">
      <div class="form-actions">
        <button type="submit">Publish opportunity</button>
        <a href="#/">Cancel</a>
      </div>
    </form>`;
}

async function detailView(id) {
  const item = await api(`/opportunities/${encodeURIComponent(id)}`);
  const isOwner = Boolean(user && item.createdBy && String(user._id) === String(item.createdBy._id));
  const isOpen = new Date(item.deadline) > new Date();

  appRoot.innerHTML = `
    <a href="#/">← Back to opportunities</a>
    <article class="card" style="margin-top:16px">
      <span class="chip">${escapeHtml(item.type)}</span>
      <h2>${escapeHtml(item.title)}</h2>
      <p class="muted">${escapeHtml(item.organization)} · ${escapeHtml(item.location || "Remote")}</p>
      <p class="muted">Deadline: ${formatDate(item.deadline)} · Posted by ${escapeHtml(item.createdBy?.name || "Member")}</p>
      <p class="detail">${escapeHtml(item.description)}</p>
      <p>${(item.tags || []).map(tag => `<span class="chip">${escapeHtml(tag)}</span>`).join(" ")}</p>
      ${!isOpen ? '<p class="error">Applications are closed.</p>' : ""}
      ${user?.role === "student" && !isOwner && isOpen ? `
        <form id="applyForm">
          <label for="applicationMessage">Message to organizer (optional)</label>
          <textarea id="applicationMessage" name="message" maxlength="1000"></textarea>
          <button type="submit">Apply now</button>
        </form>` : ""}
      ${!user ? '<p><a href="#/login">Log in</a> to apply or comment.</p>' : ""}
      ${isOwner ? '<button type="button" class="danger" data-action="delete-opportunity">Delete opportunity</button>' : ""}
    </article>
    <section class="card" style="margin-top:18px">
      <h3>Discussion</h3>
      ${(item.comments || []).length
        ? item.comments.map(comment => `<div class="comment"><strong>${escapeHtml(comment.authorName || comment.author?.name || "Member")}</strong><p>${escapeHtml(comment.text)}</p><span class="muted">${formatDate(comment.createdAt)}</span></div>`).join("")
        : '<p class="muted">No comments yet.</p>'}
      ${user ? `
        <form id="commentForm">
          <label for="commentText">Add a comment</label>
          <textarea id="commentText" name="text" required maxlength="2000"></textarea>
          <button type="submit">Post comment</button>
        </form>` : ""}
    </section>
    ${isOwner ? '<section id="applicants" class="card" style="margin-top:18px"><h3>Applicants</h3><p>Loading applicants...</p></section>' : ""}`;

  if (isOwner) await loadApplicants(item._id);
}

async function loadApplicants(opportunityId) {
  const target = $("#applicants");
  if (!target) return;
  try {
    const applications = await api(`/opportunities/${opportunityId}/applications`);
    target.innerHTML = `
      <h3>Applicants (${applications.length})</h3>
      ${applications.length ? applications.map(application => `
        <div class="comment">
          <strong>${escapeHtml(application.applicant?.name || "Applicant")}</strong>
          <div class="muted">${escapeHtml(application.applicant?.email || "")}</div>
          <p>${escapeHtml(application.message || "No message provided.")}</p>
          <span class="status">${escapeHtml(application.status)}</span>
          ${application.status === "pending" ? `
            <div class="form-actions">
              <button type="button" data-action="application-status" data-id="${application._id}" data-status="accepted" data-opp="${opportunityId}">Accept</button>
              <button type="button" class="danger" data-action="application-status" data-id="${application._id}" data-status="rejected" data-opp="${opportunityId}">Reject</button>
            </div>` : ""}
        </div>`).join("") : '<p class="muted">No applicants yet.</p>'}`;
  } catch (error) {
    target.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`;
  }
}

async function myApplicationsView() {
  const applications = await api("/applications/mine");
  appRoot.innerHTML = `
    <h2>My applications</h2>
    ${applications.length ? `<div class="grid">${applications.map(application => `
      <article class="card">
        <h3>${escapeHtml(application.opportunity?.title || "Opportunity unavailable")}</h3>
        <p>${escapeHtml(application.opportunity?.organization || "")}</p>
        <p class="muted">Applied: ${formatDate(application.createdAt)}</p>
        <p class="status">Status: ${escapeHtml(application.status)}</p>
      </article>`).join("")}</div>` : '<div class="empty">You have not applied anywhere yet. <a href="#/">Browse opportunities</a>.</div>'}`;
}

async function renderRoute() {
  renderNav();
  const hash = location.hash || "#/";
  try {
    if (hash === "#/" || hash === "#") return await listView();
    if (hash === "#/login") return authView("login");
    if (hash === "#/register") return authView("register");
    if (hash === "#/new") {
      if (!token) return navigate("#/login");
      return opportunityFormView();
    }
    if (hash === "#/mine") {
      if (!token) return navigate("#/login");
      if (user?.role !== "student") return showError("My applications is available to student accounts.");
      return await myApplicationsView();
    }
    const match = hash.match(/^#\/opp\/([a-f\d]{24})$/i);
    if (match) return await detailView(match[1]);
    showError("Page not found.");
  } catch (error) {
    showError(error.message);
  }
}

async function handleSubmit(event) {
  if (event.target.id === "authForm") {
    event.preventDefault();
    const form = new FormData(event.target);
    const mode = location.hash === "#/register" ? "register" : "login";
    const payload = Object.fromEntries(form.entries());
    try {
      const result = await api(`/auth/${mode}`, { method: "POST", body: payload });
      saveSession(result);
      navigate("#/");
    } catch (error) {
      alert(error.message);
    }
  }

  if (event.target.id === "opportunityForm") {
    event.preventDefault();
    const form = new FormData(event.target);
    const payload = Object.fromEntries(form.entries());
    payload.tags = String(payload.tags || "").split(",").map(tag => tag.trim()).filter(Boolean);
    payload.location = payload.location || "Remote";
    try {
      const result = await api("/opportunities", { method: "POST", body: payload });
      navigate(`#/opp/${result._id}`);
    } catch (error) {
      alert(error.message);
    }
  }

  if (event.target.id === "applyForm") {
    event.preventDefault();
    const id = location.hash.split("/").pop();
    try {
      await api(`/opportunities/${id}/apply`, {
        method: "POST",
        body: { message: $("#applicationMessage")?.value || "" }
      });
      alert("Application submitted successfully.");
      navigate("#/mine");
    } catch (error) {
      alert(error.message);
    }
  }

  if (event.target.id === "commentForm") {
    event.preventDefault();
    const id = location.hash.split("/").pop();
    try {
      await api(`/opportunities/${id}/comments`, {
        method: "POST",
        body: { text: $("#commentText").value.trim() }
      });
      await detailView(id);
    } catch (error) {
      alert(error.message);
    }
  }
}

async function handleClick(event) {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const action = control.dataset.action;

  if (action === "logout") {
    clearSession();
    navigate("#/");
  } else if (action === "search") {
    filters.q = $("#searchInput")?.value.trim() || "";
    filters.type = $("#typeFilter")?.value || "";
    await renderRoute();
  } else if (action === "clear-search") {
    filters = { q: "", type: "" };
    await renderRoute();
  } else if (action === "delete-opportunity") {
    const id = location.hash.split("/").pop();
    if (confirm("Delete this opportunity and its applications?")) {
      try {
        await api(`/opportunities/${id}`, { method: "DELETE" });
        alert("Opportunity deleted.");
        navigate("#/");
      } catch (error) {
        alert(error.message);
      }
    }
  } else if (action === "application-status") {
    try {
      await api(`/applications/${control.dataset.id}`, {
        method: "PATCH",
        body: { status: control.dataset.status }
      });
      await loadApplicants(control.dataset.opp);
    } catch (error) {
      alert(error.message);
    }
  }
}

appRoot.addEventListener("submit", handleSubmit);
document.addEventListener("click", handleClick);
window.addEventListener("hashchange", renderRoute);
renderRoute();
