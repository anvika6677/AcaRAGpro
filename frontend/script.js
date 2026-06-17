/* ================================================================
   AcaRAG Pro — Frontend Logic
   Served from FastAPI at http://localhost:8000  (same origin)
   ================================================================ */

// Empty string = relative URL → works when served by FastAPI at :8000
// Fallback to explicit port when opened as file:// (dev convenience)
const BACKEND_URL = window.location.protocol === "file:"
  ? "http://localhost:8000"
  : "";

// ── State ────────────────────────────────────────────────────────
let sessionId      = null;   // assigned by backend on first message
let isWaiting      = false;
let studentProfile = null;   // { name, year, semester, branch }
let sidebarOpen    = true;

// ── DOM shortcuts ─────────────────────────────────────────────────
const chatBody   = document.getElementById("chatBody");
const userInput  = document.getElementById("userInput");
const emojiPanel = document.getElementById("emojiPanel");

// ================================================================
//  PROFILE MANAGEMENT
// ================================================================

const PROFILE_KEY    = "acarag_profile_v2";
const SESSION_ID_KEY = "acarag_session_id";

function loadSavedProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return null;
}

function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

const YEAR_LABEL = { "1": "1st Year", "2": "2nd Year", "3": "3rd Year", "4": "4th Year" };

function applyProfile(profile) {
  studentProfile = profile;

  // Restore session from storage so conversation survives page refresh
  const savedSession = localStorage.getItem(SESSION_ID_KEY);
  if (savedSession) sessionId = savedSession;

  const displayName = profile.name || "Student";
  const yearLabel   = YEAR_LABEL[profile.year] || `Year ${profile.year}`;
  const details     = `${yearLabel} · Sem ${profile.semester} · ${profile.branch}`;

  // Update sidebar profile card
  const nameEl    = document.getElementById("spName");
  const detailEl  = document.getElementById("spDetails");
  const chipEl    = document.getElementById("topbarChip");
  if (nameEl)   nameEl.textContent   = displayName;
  if (detailEl) detailEl.textContent = details;
  if (chipEl)   chipEl.innerHTML     =
    `<span class="chip-name">${displayName}</span><span class="chip-detail">${yearLabel} · Sem ${profile.semester}</span>`;

  // Show app, hide profile overlay
  document.getElementById("profileOverlay").style.display = "none";
  document.getElementById("appLayout").style.display      = "flex";

  // Render welcome only for fresh sessions
  if (!savedSession) renderWelcome(profile);
}

function renderWelcome(profile) {
  const yearLabel   = YEAR_LABEL[profile.year] || `Year ${profile.year}`;
  const displayName = profile.name ? ` ${profile.name}` : "";

  chatBody.innerHTML = `
    <div class="msg-wrapper bot-wrapper">
      <div class="bot-avatar">AR</div>
      <div class="bot-msg">
        <p>Hi${displayName}! 👋 I'm your Academic Assistant for <strong>SVECW, Bhimavaram</strong>.</p>
        <p>I see you are a <strong>${yearLabel}, Semester ${profile.semester}</strong> student in <strong>${profile.branch}</strong>.
           I'll automatically filter exam schedules, syllabus, and regulations for your year and semester.</p>
        <div class="quick-replies">
          <button onclick="askQuick('What are my exam dates?')">📅 My Exam Dates</button>
          <button onclick="askQuick('Show me the academic calendar for this semester.')">🗓 Academic Calendar</button>
          <button onclick="askQuick('What are the exam regulations and attendance rules?')">📋 Exam Regulations</button>
          <button onclick="askQuick('What subjects do I have this semester?')">📚 My Subjects</button>
        </div>
      </div>
    </div>`;
}

function editProfile() {
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(SESSION_ID_KEY);
  sessionId = null;
  document.getElementById("profileOverlay").style.display = "flex";
  document.getElementById("appLayout").style.display      = "none";
}

// Profile form submit
document.getElementById("profileForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const year     = document.getElementById("pYear").value;
  const semester = document.getElementById("pSemester").value;
  const branch   = document.getElementById("pBranch").value;
  const name     = document.getElementById("pName").value.trim();

  if (!year || !semester || !branch) {
    document.getElementById("profileError").style.display = "block";
    return;
  }
  document.getElementById("profileError").style.display = "none";

  const profile = { name, year, semester, branch };
  saveProfile(profile);
  applyProfile(profile);
});

// ================================================================
//  SEND MESSAGE
// ================================================================

// Enter = send · Shift+Enter = newline
userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !isWaiting) {
    e.preventDefault();
    sendMessage();
  }
});

function autoResize(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 160) + "px";
}

function askQuick(text) {
  userInput.value = text;
  sendMessage();
}

function sendMessage() {
  const msg = userInput.value.trim();
  if (!msg || isWaiting) return;

  addUserMessage(msg);
  userInput.value = "";
  userInput.style.height = "auto";

  // Local short-circuit for greetings
  const lower = msg.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const greetings = ["hi", "hello", "hii", "hey", "hey there", "hello there",
    "hi there", "good morning", "good afternoon", "good evening", "greetings"];
  if (greetings.some(g => lower.startsWith(g))) {
    const n = studentProfile?.name ? `, ${studentProfile.name}` : "";
    addBotMessage(`<p>Hi${n}! 👋 How can I help you academically today?</p>`, [], null);
    return;
  }
  if (lower === "how are you") {
    addBotMessage(`<p>I'm ready to assist! What academic question do you have?</p>`, [], null);
    return;
  }

  const typingEl = addTypingIndicator();
  isWaiting = true;
  setInputState(false);

  const payload = { question: msg, session_id: sessionId };
  if (studentProfile) {
    payload.year     = studentProfile.year;
    payload.semester = studentProfile.semester;
    payload.branch   = studentProfile.branch;
    payload.name     = studentProfile.name || "";
  }

  fetch(`${BACKEND_URL}/chat`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(payload),
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(data => {
      typingEl.remove();

      if (data.session_id) {
        sessionId = data.session_id;
        localStorage.setItem(SESSION_ID_KEY, sessionId);
      }

      const answer = data.answer ||
        "Information not available in provided academic documents.";
      addBotMessage(formatText(answer), data.sources || [], data.cache_hit || null);
    })
    .catch(err => {
      typingEl.remove();
      addBotMessage(
        `<p>⚠️ Could not connect to the academic server. Make sure the backend is running:<br>
        <code>uvicorn app:app --host 0.0.0.0 --port 8000</code></p>`,
        [], null
      );
      console.error("AcaRAG error:", err);
    })
    .finally(() => {
      isWaiting = false;
      setInputState(true);
      userInput.focus();
    });
}

// ================================================================
//  TEXT FORMATTER
// ================================================================

function formatText(text) {
  text = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  const lines = text.split("\n");
  let html = "", inList = "";

  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("- ") || t.startsWith("• ")) {
      if (inList !== "ul") { if (inList) html += `</${inList}>`; html += "<ul>"; inList = "ul"; }
      html += `<li>${t.slice(2)}</li>`;
    } else if (/^\d+\.\s/.test(t)) {
      if (inList !== "ol") { if (inList) html += `</${inList}>`; html += "<ol>"; inList = "ol"; }
      html += `<li>${t.replace(/^\d+\.\s/, "")}</li>`;
    } else {
      if (inList) { html += `</${inList}>`; inList = ""; }
      if (t) html += `<p>${t}</p>`;
    }
  }
  if (inList) html += `</${inList}>`;
  return html || `<p>${text}</p>`;
}

// ================================================================
//  MESSAGE RENDERERS
// ================================================================

function addBotMessage(htmlContent, sources = [], cacheHit = null) {
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const wrapper = document.createElement("div");
  wrapper.className = "msg-wrapper bot-wrapper";

  const avatar = document.createElement("div");
  avatar.className = "bot-avatar";
  avatar.textContent = "AR";

  const bubble = document.createElement("div");
  bubble.className = "bot-msg";
  bubble.innerHTML = htmlContent;

  // Source citation card
  if (sources && sources.length > 0) {
    const card = document.createElement("div");
    card.className = "source-card";
    card.innerHTML = `<div class="source-label"><span class="source-icon">📄</span> Sources</div>`;
    sources.forEach(src => {
      const item = document.createElement("div");
      item.className = "source-item";
      item.innerHTML =
        `<span class="doc-name">${src.document || "Unknown"}</span>` +
        `<span class="page-badge">p.${src.page_number || src.page || "?"}</span>`;
      card.appendChild(item);
    });
    bubble.appendChild(card);
  }

  // Cache badge
  if (cacheHit) {
    const badge = document.createElement("div");
    badge.className = "cache-badge";
    badge.textContent = cacheHit === "exact"
      ? "⚡ Instant reply (cached)"
      : "🔁 Fast reply (semantic cache)";
    bubble.appendChild(badge);
  }

  // Timestamp
  const ts = document.createElement("div");
  ts.className = "msg-time";
  ts.textContent = timeStr;
  bubble.appendChild(ts);

  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  chatBody.appendChild(wrapper);
  scrollDown();
}

function addUserMessage(text) {
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const wrapper = document.createElement("div");
  wrapper.className = "msg-wrapper user-wrapper";
  const bubble = document.createElement("div");
  bubble.className = "user-msg";
  bubble.innerHTML = `<p>${text.replace(/</g, "&lt;")}</p><div class="msg-time user-time">${timeStr}</div>`;
  wrapper.appendChild(bubble);
  chatBody.appendChild(wrapper);
  scrollDown();
}

function addTypingIndicator() {
  const wrapper = document.createElement("div");
  wrapper.className = "msg-wrapper bot-wrapper";
  const avatar = document.createElement("div");
  avatar.className = "bot-avatar";
  avatar.textContent = "AR";
  const bubble = document.createElement("div");
  bubble.className = "bot-msg typing-bubble";
  bubble.innerHTML = `<span class="dot"></span><span class="dot"></span><span class="dot"></span>`;
  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  chatBody.appendChild(wrapper);
  scrollDown();
  return wrapper;
}

function scrollDown() {
  chatBody.scrollTop = chatBody.scrollHeight;
}

function setInputState(enabled) {
  userInput.disabled = !enabled;
  document.querySelector(".send-btn").disabled = !enabled;
}

// ================================================================
//  UI CONTROLS
// ================================================================

function newChat() {
  sessionId = null;
  localStorage.removeItem(SESSION_ID_KEY);
  if (studentProfile) renderWelcome(studentProfile);
}

function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  document.getElementById("sidebar").classList.toggle("sidebar-hidden", !sidebarOpen);
  document.getElementById("appLayout").classList.toggle("sidebar-collapsed", !sidebarOpen);
}

function toggleTheme() {
  document.body.classList.toggle("dark");
  const btn = document.querySelector(".theme-toggle-btn");
  if (btn) btn.textContent = document.body.classList.contains("dark")
    ? "☀️ Light Mode" : "🌙 Dark Mode";
}

function toggleEmoji() {
  emojiPanel.style.display = emojiPanel.style.display === "flex" ? "none" : "flex";
}

function addEmoji(emoji) {
  userInput.value += emoji;
  emojiPanel.style.display = "none";
  userInput.focus();
}

// ================================================================
//  HEALTH CHECK
// ================================================================

function checkHealth() {
  const dot   = document.getElementById("statusDot");
  const label = document.getElementById("statusLabel");
  fetch(`${BACKEND_URL}/health`)
    .then(r => r.json())
    .then(() => {
      if (dot)   dot.className   = "status-dot online";
      if (label) label.textContent = "Backend online";
    })
    .catch(() => {
      if (dot)   dot.className   = "status-dot offline";
      if (label) label.textContent = "Backend offline";
    });
}

// ================================================================
//  INIT
// ================================================================

window.addEventListener("load", () => {
  const saved = loadSavedProfile();
  if (saved) {
    // Populate form fields with saved values in case they edit later
    document.getElementById("pYear").value     = saved.year     || "";
    document.getElementById("pSemester").value = saved.semester || "";
    document.getElementById("pBranch").value   = saved.branch   || "";
    document.getElementById("pName").value     = saved.name     || "";
    applyProfile(saved);
  }
  checkHealth();
  setInterval(checkHealth, 30000);  // re-check every 30 seconds
});
