(function () {
  const API = "/api/v1";

  function getToken() {
    return localStorage.getItem("lifehub_token");
  }

  function setToken(t) {
    if (t) localStorage.setItem("lifehub_token", t);
    else localStorage.removeItem("lifehub_token");
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    if (options.body && typeof options.body === "object" && !(options.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(options.body);
    }
    const res = await fetch(API + path, { ...options, headers });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const err = new Error((data && data.detail) || res.statusText || "Request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  window.LifeHubAPI = {
    getToken,
    setToken,
    request,
    health: () => request("/health"),
    register: (body) => request("/auth/register", { method: "POST", body }),
    login: (body) => request("/auth/login", { method: "POST", body }),
    me: () => request("/auth/me"),
    lessons: () => request("/edusmart/lessons"),
    quizzes: (lessonId) => request("/edusmart/lessons/" + lessonId + "/quizzes"),
    submitQuiz: (quizId, answerIndex) =>
      request("/edusmart/quizzes/" + quizId + "/submit", {
        method: "POST",
        body: { answer_index: answerIndex },
      }),
    listings: () => request("/localtrade/listings"),
    createListing: (body) => request("/localtrade/listings", { method: "POST", body }),
    gigs: () => request("/localtrade/gigs"),
    tips: () => request("/medireach/tips"),
    bookConsult: (body) => request("/medireach/consults", { method: "POST", body }),
    symptomCheck: (body) => request("/medireach/symptom-check", { method: "POST", body }),
    threads: () => request("/community/threads"),
    threadPosts: (id) => request("/community/threads/" + id + "/posts"),
    addPost: (threadId, body) =>
      request("/community/threads/" + threadId + "/posts", { method: "POST", body }),
    chat: (roomId) => request("/community/chat/" + encodeURIComponent(roomId)),
    sendChat: (body) => request("/community/chat", { method: "POST", body }),
    syncPush: (body) => request("/sync/push", { method: "POST", body }),
  };
})();
