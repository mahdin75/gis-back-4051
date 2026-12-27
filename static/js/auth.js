const TourismAuth = (() => {
  const state = {
    user: null,
    authenticated: false,
  };

  const els = {
    guest: document.getElementById("nav-guest"),
    userNav: document.getElementById("nav-user"),
    username: document.getElementById("nav-username"),
    loginForm: document.getElementById("login-form"),
    registerForm: document.getElementById("register-form"),
    loginError: document.getElementById("login-error"),
    registerError: document.getElementById("register-error"),
    logoutBtn: document.getElementById("logout-btn"),
  };

  function showError(el, message) {
    el.textContent = message;
    el.classList.remove("hidden");
  }

  function clearError(el) {
    el.textContent = "";
    el.classList.add("hidden");
  }

  function renderNav() {
    if (state.authenticated && state.user) {
      els.guest.classList.add("hidden");
      els.userNav.classList.remove("hidden");
      els.username.textContent = state.user.username;
    } else {
      els.guest.classList.remove("hidden");
      els.userNav.classList.add("hidden");
      els.username.textContent = "";
    }
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await response.json().catch(() => ({ ok: false, error: "Unexpected server response." }));
    if (!response.ok || data.ok === false) {
      const error = new Error(data.error || "Request failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function refresh() {
    const data = await request("/auth/me", { method: "GET", headers: {} });
    state.authenticated = Boolean(data.authenticated);
    state.user = data.user;
    renderNav();
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: { ...state } }));
    return state;
  }

  async function login(username, password) {
    const data = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    state.authenticated = true;
    state.user = data.user;
    renderNav();
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: { ...state } }));
    return data.user;
  }

  async function register(username, email, password) {
    const data = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    });
    state.authenticated = true;
    state.user = data.user;
    renderNav();
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: { ...state } }));
    return data.user;
  }

  async function logout() {
    await request("/auth/logout", { method: "POST", body: "{}" });
    state.authenticated = false;
    state.user = null;
    renderNav();
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: { ...state } }));
  }

  function bindForms() {
    els.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearError(els.loginError);
      const form = new FormData(els.loginForm);
      try {
        await login(form.get("username"), form.get("password"));
        TourismApp.closeModals();
        TourismApp.toast("Signed in.");
        els.loginForm.reset();
      } catch (error) {
        showError(els.loginError, error.message);
      }
    });

    els.registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearError(els.registerError);
      const form = new FormData(els.registerForm);
      try {
        await register(form.get("username"), form.get("email"), form.get("password"));
        TourismApp.closeModals();
        TourismApp.toast("Account created.");
        els.registerForm.reset();
      } catch (error) {
        showError(els.registerError, error.message);
      }
    });

    els.logoutBtn.addEventListener("click", async () => {
      try {
        await logout();
        TourismApp.toast("Signed out.");
      } catch (error) {
        TourismApp.toast(error.message);
      }
    });
  }

  return {
    state,
    refresh,
    login,
    register,
    logout,
    bindForms,
    isAuthenticated: () => state.authenticated,
    currentUser: () => state.user,
  };
})();
