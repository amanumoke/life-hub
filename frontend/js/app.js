(function () {
  const view = document.getElementById("view");
  const dock = document.getElementById("dock");
  const net = document.getElementById("net-status");
  const authModal = document.getElementById("auth-modal");
  const api = window.LifeHubAPI;

  let route = "home";
  let queue = JSON.parse(localStorage.getItem("lifehub_offline_queue") || "[]");

  function saveQueue() {
    localStorage.setItem("lifehub_offline_queue", JSON.stringify(queue));
  }

  function setOnline(online) {
    net.classList.toggle("offline", !online);
    net.textContent = online ? "●" : "○";
    net.title = online ? "Online" : "Offline";
  }

  window.addEventListener("online", () => setOnline(true));
  window.addEventListener("offline", () => setOnline(false));
  setOnline(navigator.onLine);

  function navTo(r) {
    route = r;
    dock.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.route === r);
    });
    render();
  }

  dock.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-route]");
    if (!btn) return;
    navTo(btn.dataset.route);
  });

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  async function trySyncQueue() {
    if (!navigator.onLine || !api.getToken() || !queue.length) return;
    const batch = queue.splice(0, queue.length);
    saveQueue();
    try {
      await api.syncPush({ client_version: Date.now() % 100000, pending_messages: batch });
    } catch {
      queue = batch.concat(queue);
      saveQueue();
    }
  }

  function homeHtml() {
    const token = api.getToken();
    return `
      <section class="hero">
        <span class="sync-pill">Offline-first · sync when online</span>
        <h1>Welcome to LifeHub</h1>
        <p>Learn, earn, trade, and care — built for low bandwidth and mobile money.</p>
        <div class="row" style="margin-top:14px">
          ${
            token
              ? '<span style="font-size:0.9rem">Signed in</span>'
              : '<button type="button" id="open-auth">Sign in to post & buy</button>'
          }
        </div>
      </section>
      <div class="section-title">Modules</div>
      <div class="grid">
        <button type="button" class="tile" data-go="edusmart">
          <span class="icon" aria-hidden="true">📚</span>
          <strong>EduSmart</strong>
          <span>Lessons & quizzes</span>
        </button>
        <button type="button" class="tile" data-go="trade">
          <span class="icon" aria-hidden="true">🛒</span>
          <strong>LocalTrade</strong>
          <span>Market & gigs</span>
        </button>
        <button type="button" class="tile" data-go="health">
          <span class="icon" aria-hidden="true">🏥</span>
          <strong>MediReach</strong>
          <span>Tips & consults</span>
        </button>
        <button type="button" class="tile" data-go="community">
          <span class="icon" aria-hidden="true">💬</span>
          <strong>Community</strong>
          <span>Forums & chat</span>
        </button>
      </div>
    `;
  }

  async function renderEdu() {
    view.innerHTML = "<p>Loading lessons…</p>";
    try {
      const lessons = await api.lessons();
      const cards = lessons
        .map(
          (l) => `
        <div class="card" data-lesson="${l.id}">
          <span class="tag">${esc(l.subject)}</span>
          <h3>${esc(l.title)}</h3>
          <p>${esc(l.summary || "")}</p>
          <button type="button" class="open-lesson secondary" data-id="${l.id}">Open quizzes</button>
        </div>`
        )
        .join("");
      view.innerHTML = `<h2 class="section-title" style="margin-top:0">EduSmart</h2><div class="list">${cards}</div>`;
      view.querySelectorAll(".open-lesson").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = Number(btn.dataset.id);
          await openLessonQuizzes(id);
        });
      });
    } catch (e) {
      view.innerHTML = `<p class="msg error">Could not load lessons. ${esc(e.message || "")}</p>`;
    }
  }

  async function openLessonQuizzes(lessonId) {
    view.innerHTML = "<p>Loading quizzes…</p>";
    try {
      const qs = await api.quizzes(lessonId);
      if (!qs.length) {
        view.innerHTML = "<p>No quizzes yet.</p>";
        return;
      }
      let idx = 0;
      function showOne() {
        const q = qs[idx];
        const opts = (q.choices || []).map(
          (c, i) => `<button type="button" data-i="${i}">${esc(c)}</button>`
        );
        view.innerHTML = `
          <h2>Quiz ${idx + 1}/${qs.length}</h2>
          <div class="card"><p>${esc(q.question)}</p>
          <div class="quiz-options" id="qo">${opts.join("")}</div>
          <p id="qz-msg" class="msg"></p>
          <button type="button" class="secondary" id="qz-back">Back to lessons</button></div>`;
        document.getElementById("qz-back").addEventListener("click", renderEdu);
        document.getElementById("qo").addEventListener("click", async (ev) => {
          const b = ev.target.closest("button[data-i]");
          if (!b) return;
          const i = Number(b.dataset.i);
          try {
            const r = await api.submitQuiz(q.id, i);
            const msg = document.getElementById("qz-msg");
            msg.textContent = r.correct ? "Correct!" : "Not quite.";
            msg.className = "msg " + (r.correct ? "" : "error");
            document.getElementById("qo").querySelectorAll("button").forEach((btn, bi) => {
              btn.disabled = true;
              if (bi === i) btn.classList.add(r.correct ? "correct" : "wrong");
            });
            setTimeout(() => {
              idx++;
              if (idx < qs.length) showOne();
              else renderEdu();
            }, 900);
          } catch (err) {
            document.getElementById("qz-msg").textContent = err.message;
            document.getElementById("qz-msg").className = "msg error";
          }
        });
      }
      showOne();
    } catch (e) {
      view.innerHTML = `<p class="msg error">${esc(e.message || "")}</p>`;
    }
  }

  async function renderTrade() {
    view.innerHTML = "<p>Loading marketplace…</p>";
    try {
      const [listings, gigs] = await Promise.all([api.listings(), api.gigs()]);
      const listHtml = listings
        .map(
          (x) => `
        <div class="card">
          <span class="tag">${esc(x.category)} · ${esc(x.region)}</span>
          <h3>${esc(x.title)}</h3>
          <p>${esc(x.description)}</p>
          <strong>${esc(x.price_etb)} ETB</strong> · ${esc(x.seller_name)}
        </div>`
        )
        .join("");
      const gigHtml = gigs
        .map(
          (g) => `
        <div class="card">
          <span class="tag">${esc(g.skill)}</span>
          <h3>${esc(g.title)}</h3>
          <p>${esc(g.description)}</p>
          <strong>~${esc(g.budget_etb)} ETB</strong> · ${esc(g.region)}
        </div>`
        )
        .join("");
      view.innerHTML = `
        <h2 class="section-title" style="margin-top:0">LocalTrade</h2>
        <div class="row" style="margin-bottom:12px">
          <button type="button" id="btn-new-listing">New listing (signed in)</button>
        </div>
        <div class="section-title">Listings</div>
        <div class="list">${listHtml || "<p>No listings.</p>"}</div>
        <div class="section-title">Freelance gigs</div>
        <div class="list">${gigHtml || "<p>No gigs.</p>"}</div>
        <p class="hint">Mobile money & USSD flows connect in production via payment provider APIs.</p>
      `;
      document.getElementById("btn-new-listing").addEventListener("click", async () => {
        if (!api.getToken()) {
          authModal.classList.remove("hidden");
          return;
        }
        const title = prompt("Item title?");
        if (!title) return;
        const price = prompt("Price (ETB)?");
        if (!price) return;
        try {
          await api.createListing({
            title,
            description: "",
            price_etb: Number(price),
            category: "general",
            region: "Addis Ababa",
          });
          renderTrade();
        } catch (e) {
          alert(e.message);
        }
      });
    } catch (e) {
      view.innerHTML = `<p class="msg error">${esc(e.message || "")}</p>`;
    }
  }

  async function renderHealth() {
    view.innerHTML = "<p>Loading…</p>";
    try {
      const tips = await api.tips();
      const tipHtml = tips
        .map((t) => `<div class="card"><span class="tag">${esc(t.category)}</span><h3>${esc(t.title)}</h3><p>${esc(t.body)}</p></div>`)
        .join("");
      view.innerHTML = `
        <h2 class="section-title" style="margin-top:0">MediReach</h2>
        <div class="list">${tipHtml}</div>
        <div class="card">
          <h3>Symptom check (non-diagnostic)</h3>
          <p class="hint">Not a substitute for a clinician.</p>
          <label>Symptoms (comma-separated) <input type="text" id="sym-in" placeholder="e.g. fever, cough" /></label>
          <button type="button" id="sym-go">Check</button>
          <pre id="sym-out" style="white-space:pre-wrap;font-size:0.85rem"></pre>
        </div>
        <div class="card">
          <h3>Book teleconsult</h3>
          <label>Notes <textarea id="cons-notes" rows="3"></textarea></label>
          <label>Preferred time <input type="text" id="cons-time" placeholder="e.g. Saturday morning" /></label>
          <button type="button" id="cons-go">Request</button>
          <p id="cons-msg" class="msg"></p>
        </div>
      `;
      document.getElementById("sym-go").addEventListener("click", async () => {
        const raw = document.getElementById("sym-in").value || "";
        const symptoms = raw.split(",").map((s) => s.trim()).filter(Boolean);
        const r = await api.symptomCheck({ symptoms, age_group: "adult" });
        document.getElementById("sym-out").textContent = JSON.stringify(r, null, 2);
      });
      document.getElementById("cons-go").addEventListener("click", async () => {
        if (!api.getToken()) {
          authModal.classList.remove("hidden");
          return;
        }
        const msg = document.getElementById("cons-msg");
        try {
          await api.bookConsult({
            notes: document.getElementById("cons-notes").value,
            preferred_time: document.getElementById("cons-time").value,
          });
          msg.textContent = "Request submitted.";
          msg.className = "msg";
        } catch (e) {
          msg.textContent = e.message;
          msg.className = "msg error";
        }
      });
    } catch (e) {
      view.innerHTML = `<p class="msg error">${esc(e.message || "")}</p>`;
    }
  }

  async function renderCommunity() {
    view.innerHTML = "<p>Loading…</p>";
    try {
      const threads = await api.threads();
      const thHtml = threads
        .map(
          (t) => `<button type="button" class="card thread-pick" style="width:100%;text-align:left;cursor:pointer;border:none" data-id="${t.id}"><span class="tag">${esc(t.tag)}</span><h3>${esc(t.title)}</h3></button>`
        )
        .join("");
      view.innerHTML = `
        <h2 class="section-title" style="margin-top:0">Community</h2>
        <div class="list">${thHtml}</div>
        <div class="section-title">Chat (room: public)</div>
        <div id="chat-box" class="list"></div>
        <div class="card">
          <label>Message <input type="text" id="chat-in" /></label>
          <button type="button" id="chat-send">Send</button>
        </div>
      `;
      async function loadChat() {
        const msgs = await api.chat("public");
        document.getElementById("chat-box").innerHTML = msgs
          .map((m) => `<div class="card"><strong>${esc(m.sender_name)}</strong><p>${esc(m.body)}</p></div>`)
          .join("");
      }
      await loadChat();
      document.getElementById("chat-send").addEventListener("click", async () => {
        const body = document.getElementById("chat-in").value.trim();
        if (!body) return;
        if (!api.getToken()) {
          authModal.classList.remove("hidden");
          return;
        }
        if (!navigator.onLine) {
          queue.push({ type: "chat", room_id: "public", body, t: Date.now() });
          saveQueue();
          document.getElementById("chat-in").value = "";
          await loadChat();
          return;
        }
        await api.sendChat({ room_id: "public", body });
        document.getElementById("chat-in").value = "";
        await loadChat();
        trySyncQueue();
      });
      view.querySelectorAll(".thread-pick").forEach((btn) => {
        btn.addEventListener("click", () => openThread(Number(btn.dataset.id)));
      });
    } catch (e) {
      view.innerHTML = `<p class="msg error">${esc(e.message || "")}</p>`;
    }
  }

  async function openThread(threadId) {
    view.innerHTML = "<p>Loading thread…</p>";
    try {
      const posts = await api.threadPosts(threadId);
      const html = posts.map((p) => `<div class="card"><strong>${esc(p.author_name)}</strong><p>${esc(p.body)}</p></div>`).join("");
      view.innerHTML = `
        <button type="button" class="secondary" id="th-back">← Threads</button>
        <h2>Thread</h2>
        <div class="list">${html || "<p>No posts yet.</p>"}</div>
        <div class="card">
          <label>Reply <textarea id="post-body" rows="3"></textarea></label>
          <button type="button" id="post-send">Post</button>
          <p id="post-msg" class="msg"></p>
        </div>
      `;
      document.getElementById("th-back").addEventListener("click", renderCommunity);
      document.getElementById("post-send").addEventListener("click", async () => {
        if (!api.getToken()) {
          authModal.classList.remove("hidden");
          return;
        }
        const msg = document.getElementById("post-msg");
        try {
          await api.addPost(threadId, { body: document.getElementById("post-body").value });
          msg.textContent = "Posted.";
          openThread(threadId);
        } catch (e) {
          msg.textContent = e.message;
          msg.className = "msg error";
        }
      });
    } catch (e) {
      view.innerHTML = `<p class="msg error">${esc(e.message || "")}</p>`;
    }
  }

  function render() {
    if (route === "home") {
      view.innerHTML = homeHtml();
      const open = document.getElementById("open-auth");
      if (open) open.addEventListener("click", () => authModal.classList.remove("hidden"));
      view.querySelectorAll(".tile[data-go]").forEach((t) => {
        t.addEventListener("click", () => navTo(t.dataset.go));
      });
      return;
    }
    if (route === "edusmart") return renderEdu();
    if (route === "trade") return renderTrade();
    if (route === "health") return renderHealth();
    if (route === "community") return renderCommunity();
  }

  document.getElementById("btn-login").addEventListener("click", async () => {
    const msg = document.getElementById("auth-msg");
    try {
      const phone = document.getElementById("login-phone").value.trim();
      const password = document.getElementById("login-pass").value;
      const r = await api.login({ phone, password });
      api.setToken(r.access_token);
      msg.textContent = "Logged in.";
      msg.className = "msg";
      authModal.classList.add("hidden");
      trySyncQueue();
      render();
    } catch (e) {
      msg.textContent = e.message || "Login failed";
      msg.className = "msg error";
    }
  });

  document.getElementById("btn-register").addEventListener("click", async () => {
    const msg = document.getElementById("auth-msg");
    try {
      const phone = document.getElementById("login-phone").value.trim();
      const password = document.getElementById("login-pass").value;
      const name = prompt("Your name?") || "User";
      const r = await api.register({ phone, password, name, locale: "am" });
      api.setToken(r.access_token);
      msg.textContent = "Registered.";
      authModal.classList.add("hidden");
      render();
    } catch (e) {
      msg.textContent = e.message || "Register failed";
      msg.className = "msg error";
    }
  });

  document.getElementById("auth-close").addEventListener("click", () => authModal.classList.add("hidden"));

  api.health().catch(() => {});
  render();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
})();
