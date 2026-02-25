// ========================================
// API ENDPOINTS
// ========================================

const API_BASE_URL = "https://seppp.pythonanywhere.com";
const API_TRENDS_URL = `${API_BASE_URL}/trends`;
const API_HOOK_URL = `${API_BASE_URL}/hook/`;

// ========================================
// AUTH SERVICE
// ========================================
class AuthService {
  static SESSION_KEY = "th_session";

  static login(username, password) {
    if (username === "admin" && password === "admin") {
      const session = {
        id: Utils.uniqueId(),
        expiresAt: Date.now() + 1000 * 60 * 60 * 6,
      };
      localStorage.setItem(AuthService.SESSION_KEY, JSON.stringify(session));
      return { success: true, session };
    }
    return { success: false };
  }

  static getSession() {
    const data = localStorage.getItem(AuthService.SESSION_KEY);
    if (!data) return null;
    const session = JSON.parse(data);
    if (Date.now() > session.expiresAt) {
      localStorage.removeItem(AuthService.SESSION_KEY);
      return null;
    }
    return session;
  }

  static logout() {
    localStorage.removeItem(AuthService.SESSION_KEY);
  }
}

/* ========================================
  TRENDHUB - JavaScript Logic
  ======================================== */

class Storage {
  static getTrends() {
    const data = localStorage.getItem("th_trends");
    return data ? JSON.parse(data) : [];
  }

  static saveTrends(trends) {
    localStorage.setItem("th_trends", JSON.stringify(trends));
  }

  static getApiTrends() {
    const data = localStorage.getItem("th_api_trends");
    return data ? JSON.parse(data) : [];
  }

  static saveApiTrends(trends) {
    localStorage.setItem("th_api_trends", JSON.stringify(trends));
  }

  static getOffers() {
    const data = localStorage.getItem("th_offers");
    return data ? JSON.parse(data) : [];
  }

  static saveOffers(offers) {
    localStorage.setItem("th_offers", JSON.stringify(offers));
  }

  static getAnalytics() {
    const data = localStorage.getItem("th_analytics");
    return data
      ? JSON.parse(data)
      : {
          trendViews: {},
          hookCopies: {},
          offerClicks: {},
        };
  }

  static saveAnalytics(analytics) {
    localStorage.setItem("th_analytics", JSON.stringify(analytics));
  }

  static getTheme() {
    return localStorage.getItem("th_theme") || "dark";
  }

  static saveTheme(theme) {
    localStorage.setItem("th_theme", theme);
  }
}

// ========================================
// UTILITIES
// ========================================

class Utils {
  static escapeHtml(text) {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
  }

  static clearAuthForm() {
    const usernameInput = document.getElementById("authUsername");
    const passwordInput = document.getElementById("authPassword");
    if (usernameInput) usernameInput.value = "";
    if (passwordInput) passwordInput.value = "";
  }

  static capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  static formatMoney(value) {
    if (!value) return "$0";
    const num = parseFloat(value.replace(/[^\d.-]/g, ""));
    return "$" + num.toFixed(2);
  }

  static getCategoryEmoji(category) {
    const emojis = {
      finance: "💰",
      ecommerce: "🛍️",
      health: "💪",
      insurance: "🛡️",
      tech: "💻",
      legal: "⚖️",
    };
    return emojis[category] || "📌";
  }

  static getTimeLeft(expiryHours) {
    const hours = parseInt(expiryHours);
    if (hours > 24) {
      const days = Math.floor(hours / 24);
      return `${days}d`;
    }
    return `${hours}h`;
  }

  static showToast(message, type = "success", duration = 3000) {
    console.log(message);
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = `toast show ${type}`;

    setTimeout(() => {
      toast.classList.remove("show");
    }, duration);
  }

  static uniqueId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }
}

// ========================================
// UI MANAGER
// ========================================

class UI {
  static async switchView(viewName) {
    // Hide all views
    document.querySelectorAll(".view").forEach((view) => {
      view.classList.remove("active");
    });

    // Show selected view
    document.getElementById(viewName).classList.add("active");

    // Update active menu item
    document.querySelectorAll(".menu-item").forEach((item) => {
      item.classList.remove("active");
    });
    document.querySelector(`[data-view="${viewName}"]`).classList.add("active");

    // Render content
    if (viewName === "trending") AppManager.renderTrending();
    if (viewName === "manage-trends") await AppManager.renderManageTrends();
    if (viewName === "manage-offers") AppManager.renderManageOffers();
    if (viewName === "analytics") AppManager.renderAnalytics();
  }

  static openTrendModal(trendId = null) {
    const modal = document.getElementById("trendModal");
    const backdrop = document.getElementById("trendModalBackdrop");
    const form = document.getElementById("trendForm");
    const titleEl = document.getElementById("trendModalTitle");

    form.reset();
    document.getElementById("trendId").value = "";
    document.getElementById("trendSource").value = ""; // Track if trend is from API or local
    document.getElementById("suggestedHooksSection").style.display = "none";
    document.getElementById("hooksContainer").innerHTML = "";
    UI._suggestedHooks = [];
    UI.initHeadlineDebounce();
    this.renderOfferCheckboxes();

    if (trendId) {
      titleEl.textContent = "Edit Trend";
      // First check API trends, then fallback to storage
      let trend = AppManager.apiTrends.find((t) => t.id === trendId);
      const isApiTrend = !!trend;
      if (!trend) {
        trend = Storage.getTrends().find((t) => t.id === trendId);
      }
      document.getElementById("trendSource").value = isApiTrend
        ? "api"
        : "local";
      if (trend) {
        document.getElementById("trendHeadline").value = trend.headline;
        document.getElementById("trendCategory").value = trend.category;
        document.getElementById("trendExpiry").value = trend.expiryHours;
        document.getElementById("trendStatus").value = trend.status;
        document.getElementById("trendId").value = trend.id;

        // Clear hooks container and add existing hooks
        const container = document.getElementById("hooksContainer");
        container.innerHTML = "";
        trend.hooks.forEach((hook, idx) => {
          this.addHook(hook);
        });

        // Check linked offers - handle both offer IDs and offer names from API
        const offers = Storage.getOffers();
        trend.linkedOffers?.forEach((offerIdOrName) => {
          let checkbox = document.querySelector(
            `input[value="${offerIdOrName}"]`,
          );

          // If not found by ID, try to find by name (for API data)
          if (!checkbox && typeof offerIdOrName === "string") {
            const matchingOffer = offers.find((o) => o.name === offerIdOrName);
            if (matchingOffer) {
              checkbox = document.querySelector(
                `input[value="${matchingOffer.id}"]`,
              );
            }
          }

          if (checkbox) checkbox.checked = true;
        });
      }
    } else {
      titleEl.textContent = "Add New Trend";
    }

    modal.classList.add("active");
    backdrop.classList.add("active");
  }

  static closeTrendModal() {
    document.getElementById("trendModal").classList.remove("active");
    document.getElementById("trendModalBackdrop").classList.remove("active");
    document.getElementById("suggestedHooksSection").style.display = "none";
    UI._suggestedHooks = [];
  }

  static openConfirmModal(title, message, service, onConfirm) {
    document.getElementById("confirmModalTitle").textContent = title;
    document.getElementById("confirmModalMessage").textContent = message;
    document.getElementById("confirmModal").classList.add("active");
    document.getElementById("confirmModalBackdrop").classList.add("active");
    const okBtn = document.getElementById("confirmModalOkBtn");
    okBtn.innerText = service === "delete" ? "Delete" : "Sign Out";
    okBtn.onclick = () => {
      UI.closeConfirmModal();
      onConfirm();
    };
  }

  static closeConfirmModal() {
    document.getElementById("confirmModal").classList.remove("active");
    document.getElementById("confirmModalBackdrop").classList.remove("active");
  }

  static addHook(hookText = "") {
    const container = document.getElementById("hooksContainer");
    const div = document.createElement("div");
    div.className = "hook-input-group";
    div.style.display = "flex";
    div.style.gap = "0.5rem";
    div.style.marginBottom = "0.75rem";
    div.innerHTML = `
      <input type="text" class="form-control" value="${Utils.escapeHtml(hookText)}" placeholder="Enter a marketing hook..." required style="flex: 1;">
      <button type="button" onclick="UI.removeHook(this)" class="btn-remove-hook" title="Remove">&#10005;</button>
    `;
    container.appendChild(div);
    div.querySelector("input").focus();
  }

  static removeHook(btn) {
    btn.closest(".hook-input-group").remove();
  }

  // Suggested hooks from API
  static _hookDebounceTimer = null;

  static initHeadlineDebounce() {
    const input = document.getElementById("trendHeadline");
    if (!input) return;
    input.oninput = () => {
      clearTimeout(UI._hookDebounceTimer);
      const val = input.value.trim();
      const section = document.getElementById("suggestedHooksSection");
      const list = document.getElementById("suggestedHooksList");
      if (val.length < 4) {
        section.style.display = "none";
        return;
      }
      section.style.display = "block";
      list.innerHTML = `<div class="suggested-hooks-loading"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="animation:spin 0.8s linear infinite"><path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0"/></svg> Generating hooks...</div>`;
      UI._hookDebounceTimer = setTimeout(
        () => UI.fetchSuggestedHooks(val),
        600,
      );
    };
  }

  static async fetchSuggestedHooks(headline) {
    const section = document.getElementById("suggestedHooksSection");
    const list = document.getElementById("suggestedHooksList");
    section.style.display = "block";
    list.innerHTML = `<div class="suggested-hooks-loading"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="animation:spin 0.8s linear infinite"><path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0"/></svg> Generating hooks...</div>`;
    try {
      const slug = encodeURIComponent(
        headline.toLowerCase().replace(/\s+/g, " ").trim(),
      );
      const res = await fetch(`${API_HOOK_URL}${slug}`);
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      const hooks = Array.isArray(data)
        ? data
        : data.hooks || data.suggestedHooks || [];
      UI._suggestedHooks = hooks;
      UI.renderSuggestedHooks(hooks);
    } catch (e) {
      list.innerHTML = `<div class="suggested-hooks-loading" style="color:var(--danger)">Could not fetch suggestions</div>`;
    }
  }

  static _suggestedHooks = [];

  static renderSuggestedHooks(hooks) {
    const list = document.getElementById("suggestedHooksList");
    if (!hooks || hooks.length === 0) {
      list.innerHTML = `<div class="suggested-hooks-loading">No suggestions found</div>`;
      return;
    }
    list.innerHTML = hooks
      .map(
        (hook, i) => `
      <div class="suggested-hook-item">
        <span class="suggested-hook-text">${Utils.escapeHtml(hook)}</span>
        <button type="button" class="btn-use-hook" onclick="UI.useSuggestedHook(${i})">+ Use</button>
      </div>
    `,
      )
      .join("");
  }

  static useSuggestedHook(index) {
    const hook = UI._suggestedHooks[index];
    if (!hook) return;
    UI.addHook(hook);
    UI._suggestedHooks.splice(index, 1);
    if (UI._suggestedHooks.length === 0) {
      document.getElementById("suggestedHooksSection").style.display = "none";
    } else {
      UI.renderSuggestedHooks(UI._suggestedHooks);
    }
  }

  static useAllSuggestedHooks() {
    UI._suggestedHooks.forEach((hook) => UI.addHook(hook));
    document.getElementById("suggestedHooksSection").style.display = "none";
    UI._suggestedHooks = [];
  }

  static toggleSuggestedHooks() {
    const list = document.getElementById("suggestedHooksList");
    const chevron = document.getElementById("collapseHooksChevron");
    const collapsed = list.style.display === "none";
    list.style.display = collapsed ? "flex" : "none";
    chevron.style.transform = collapsed ? "rotate(0deg)" : "rotate(-90deg)";
  }

  static renderOfferCheckboxes() {
    const container = document.getElementById("offersCheckboxList");
    const offers = Storage.getOffers();
    container.innerHTML = "";

    if (offers.length === 0) {
      container.innerHTML =
        '<p style="color: var(--text-muted); font-size: 0.9rem;">No offers available. Create one first.</p>';
      return;
    }

    offers.forEach((offer) => {
      const label = document.createElement("label");
      label.innerHTML = `
        <input type="checkbox" value="${offer.id}">
        <span style="flex: 1; display: flex; justify-content: space-between; align-items: center; gap: 1rem;">
          <div style="flex: 1;">
            <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 0.25rem;">${Utils.escapeHtml(offer.name)}</div>
            <div style="font-size: 0.85rem; color: var(--accent-green);">$${(parseFloat(String(offer.payout).replace(/[^0-9.]/g, "")) || 0).toFixed(2)}</div>
          </div>
          <span class="category-badge category-${offer.category}">${Utils.capitalizeFirst(offer.category)}</span>
        </span>
      `;
      container.appendChild(label);
    });
  }

  static openOfferModal(offerId = null) {
    const modal = document.getElementById("offerModal");
    const backdrop = document.getElementById("offerModalBackdrop");
    const form = document.getElementById("offerForm");
    const titleEl = document.getElementById("offerModalTitle");

    form.reset();
    document.getElementById("offerId").value = "";

    if (offerId) {
      titleEl.textContent = "Edit Offer";
      const offer = Storage.getOffers().find((o) => o.id === offerId);
      if (offer) {
        document.getElementById("offerName").value = offer.name;
        document.getElementById("offerCategory").value = offer.category;
        document.getElementById("offerPayout").value = offer.payout;
        document.getElementById("offerUrl").value = offer.url || "";
        document.getElementById("offerStatus").value = offer.status;
        document.getElementById("offerId").value = offer.id;
      }
    } else {
      titleEl.textContent = "Add New Offer";
    }

    modal.classList.add("active");
    backdrop.classList.add("active");
  }

  static closeOfferModal() {
    document.getElementById("offerModal").classList.remove("active");
    document.getElementById("offerModalBackdrop").classList.remove("active");
  }

  static openOffersView(trendId) {
    Handler.trackOfferClick(trendId);
    const trend =
      AppManager.apiTrends.find((t) => t.id === trendId) ||
      Storage.getTrends().find((t) => t.id === trendId);
    const modal = document.getElementById("offersViewModal");
    const backdrop = document.getElementById("offersViewBackdrop");
    const list = document.getElementById("offersViewList");

    if (!trend || !trend.linkedOffers || trend.linkedOffers.length === 0) {
      list.innerHTML =
        '<p style="color: var(--text-muted);">No offers linked to this trend.</p>';
    } else {
      const offers = Storage.getOffers();
      const linkedOfferObjects = trend.linkedOffers
        .map((offerIdOrName) => {
          // Try to find by ID first
          let offer = offers.find((o) => o.id === offerIdOrName);
          // If not found, try to find by name (for API data)
          if (!offer) {
            offer = offers.find((o) => o.name === offerIdOrName);
          }
          return offer;
        })
        .filter((o) => o); // Remove undefined offers

      list.innerHTML = linkedOfferObjects
        .map(
          (offer) => `
        <div style="padding: 0.75rem; border: 1px solid var(--border-light); border-radius: 6px; margin-bottom: 0.75rem; display: flex; gap: 1rem; align-items: center; justify-content: space-between;">
          <div>
            <p style="margin: 0 0 0.5rem 0; font-weight: 600; color: var(--text-primary);">${Utils.escapeHtml(offer.name)}</p>
            <p style="margin: 0; font-size: 0.85rem; color: var(--text-secondary);">Payout: <span style="color: var(--accent-green); font-weight: 600;">$${(parseFloat(String(offer.payout).replace(/[^0-9.]/g, "")) || 0).toFixed(2)}</span></p>
          </div>
          <a href="https://app.glitchy.com/" target="_blank" onclick="Handler.trackOfferClick('${offer.id}')" style="padding: 0.5rem 1rem; background: var(--primary-color); color: white; border-radius: 4px; text-decoration: none; font-size: 0.85rem; white-space: nowrap;">View Offer ↗</a>
        </div>
      `,
        )
        .join("");
    }

    modal.classList.add("active");
    backdrop.classList.add("active");
  }

  static closeOffersView() {
    document.getElementById("offersViewModal").classList.remove("active");
    document.getElementById("offersViewBackdrop").classList.remove("active");
  }

  static togglePasswordVisibility() {
    const passwordInput = document.getElementById("authPassword");
    const hidePasswordIcon = document.getElementById("hidePassword");
    const showPasswordIcon = document.getElementById("showPassword");

    if (passwordInput.type === "password") {
      passwordInput.type = "text";
      hidePasswordIcon.classList.remove("hide-password-icon");
      showPasswordIcon.classList.add("hide-password-icon");
    } else {
      passwordInput.type = "password";
      hidePasswordIcon.classList.add("hide-password-icon");
      showPasswordIcon.classList.remove("hide-password-icon");
    }
  }
}

// ========================================
// HANDLERS
// ========================================

class Handler {
  static handleChangePage(direction) {
    const loginPage = document.getElementById("loginPage");
    const dashboardPage = document.getElementById("dashboardPage");

    if (direction === "login") {
      loginPage.classList.remove("inactive-page");
      dashboardPage.classList.add("inactive-page");
      Utils.clearAuthForm();
    } else {
      if (loginPage && dashboardPage) {
        loginPage.classList.add("inactive-page");
        dashboardPage.classList.remove("inactive-page");
      }
    }
  }

  static handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById("authUsername").value.trim();
    const password = document.getElementById("authPassword").value;
    const authBtnIcon = document.getElementById("authBtnIcon");
    const loader = document.getElementById("loader");

    const result = AuthService.login(username, password);

    loader.classList.remove("hide-loader");
    authBtnIcon.classList.add("hide-loader");

    setTimeout(() => {
      if (result.success) {
        Utils.showToast("Sign in successful!", "success");

        Handler.handleChangePage("dashboard");

        authBtnIcon.classList.remove("hide-loader");
        loader.classList.add("hide-loader");
      } else {
        Utils.showToast("Invalid credentials", "error");
        authBtnIcon.classList.remove("hide-loader");
        loader.classList.add("hide-loader");
      }
    }, 500);
  }

  static handleLogout(e) {
    e.preventDefault();
    UI.openConfirmModal(
      "Sign Out",
      "Are you sure you want to sign out?",
      "signout",
      () => {
        AuthService.logout();
        Handler.handleChangePage("login");
        Utils.showToast("Sign out successful!", "success");
      },
    );
  }
  static async refreshTrends(btn) {
    const originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="animation: spin 0.8s linear infinite"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg> Refreshing...`;

    const added = await AppManager.refreshTrendsFromAPI();
    await AppManager.renderManageTrends();

    btn.disabled = false;
    btn.innerHTML = originalHTML;

    if (added === -1) {
      UI.showToast("Failed to reach API", "error");
    } else if (added === 0) {
      UI.showToast("Already up to date", "success");
    } else {
      UI.showToast(
        `${added} new trend${added > 1 ? "s" : ""} added`,
        "success",
      );
    }
  }

  static async saveTrend(e) {
    e.preventDefault();

    const id = document.getElementById("trendId").value;
    const source = document.getElementById("trendSource").value;
    const headline = document.getElementById("trendHeadline").value.trim();
    const category = document.getElementById("trendCategory").value;
    const expiryHours = document.getElementById("trendExpiry").value;
    const status = document.getElementById("trendStatus").value;

    const hooks = Array.from(document.querySelectorAll("#hooksContainer input"))
      .map((input) => input.value.trim())
      .filter((h) => h);

    if (!hooks.length) {
      Utils.showToast("Add at least one hook", "error");
      return;
    }

    // Get linked offers
    const linkedOffers = Array.from(
      document.querySelectorAll("#offersCheckboxList input:checked"),
    ).map((cb) => cb.value);

    const timestamp = new Date().toISOString();

    if (id && source === "api") {
      // Edit API trend
      const trendIndex = AppManager.apiTrends.findIndex((t) => t.id === id);
      if (trendIndex !== -1) {
        AppManager.apiTrends[trendIndex] = {
          ...AppManager.apiTrends[trendIndex],
          headline,
          category,
          expiryHours: parseInt(expiryHours),
          status,
          hooks,
          linkedOffers,
          updatedAt: timestamp,
        };
        Storage.saveApiTrends(AppManager.apiTrends);
        Utils.showToast("Trend updated successfully", "success");
      }
    } else {
      // Edit or create local trend
      const trends = Storage.getTrends();
      if (id) {
        const trendIndex = trends.findIndex((t) => t.id === id);
        if (trendIndex !== -1) {
          trends[trendIndex] = {
            ...trends[trendIndex],
            headline,
            category,
            expiryHours: parseInt(expiryHours),
            status,
            hooks,
            linkedOffers,
            updatedAt: timestamp,
          };
          Utils.showToast("Trend updated successfully", "success");
        }
      } else {
        // Create
        trends.unshift({
          id: Utils.uniqueId(),
          headline,
          category,
          expiryHours: parseInt(expiryHours),
          status,
          hooks,
          linkedOffers,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        Utils.showToast("Trend created successfully", "success");
      }
      Storage.saveTrends(trends);
    }

    UI.closeTrendModal();
    AppManager.renderTrending();
    await AppManager.renderManageTrends();
    AppManager.updateBadges();
  }

  static editTrend(trendId) {
    UI.openTrendModal(trendId);
  }

  static async deleteTrend(trendId) {
    UI.openConfirmModal(
      "Delete Trend",
      "Are you sure you want to delete this trend? This cannot be undone.",
      async () => {
        const isApiTrend = AppManager.apiTrends.some((t) => t.id === trendId);
        if (isApiTrend) {
          AppManager.apiTrends = AppManager.apiTrends.filter(
            (t) => t.id !== trendId,
          );
          Storage.saveApiTrends(AppManager.apiTrends);
        } else {
          const trends = Storage.getTrends().filter((t) => t.id !== trendId);
          Storage.saveTrends(trends);
        }
        Utils.showToast("Trend deleted", "success");
        await AppManager.renderManageTrends();
        AppManager.renderTrending();
        AppManager.updateBadges();
      },
    );
  }

  static saveOffer(e) {
    e.preventDefault();

    const id = document.getElementById("offerId").value;
    const name = document.getElementById("offerName").value.trim();
    const category = document.getElementById("offerCategory").value;
    const payout = document.getElementById("offerPayout").value.trim();
    const url = document.getElementById("offerUrl").value.trim();
    const status = document.getElementById("offerStatus").value;

    const offers = Storage.getOffers();
    const timestamp = new Date().toISOString();

    if (id) {
      // Edit
      const offerIndex = offers.findIndex((o) => o.id === id);
      if (offerIndex !== -1) {
        offers[offerIndex] = {
          ...offers[offerIndex],
          name,
          category,
          payout,
          url,
          status,
          updatedAt: timestamp,
        };
        Utils.showToast("Offer updated successfully", "success");
      }
    } else {
      // Create
      offers.unshift({
        id: Utils.uniqueId(),
        name,
        category,
        payout,
        url,
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      Utils.showToast("Offer created successfully", "success");
    }

    Storage.saveOffers(offers);
    UI.closeOfferModal();
    AppManager.renderManageOffers();
    AppManager.updateBadges();
  }

  static editOffer(offerId) {
    UI.openOfferModal(offerId);
  }

  static deleteOffer(offerId) {
    UI.openConfirmModal(
      "Delete Offer",
      "Are you sure you want to delete this offer? This cannot be undone.",
      "delete",
      () => {
        const offers = Storage.getOffers().filter((o) => o.id !== offerId);
        Storage.saveOffers(offers);
        const trends = Storage.getTrends();
        trends.forEach((trend) => {
          if (trend.linkedOffers) {
            trend.linkedOffers = trend.linkedOffers.filter(
              (id) => id !== offerId,
            );
          }
        });
        Storage.saveTrends(trends);
        Utils.showToast("Offer deleted", "success");
        AppManager.renderManageOffers();
        AppManager.updateBadges();
      },
    );
  }

  static copyHook(hookText) {
    navigator.clipboard.writeText(hookText).then(() => {
      Utils.showToast("Hook copied to clipboard!", "success");

      const analytics = Storage.getAnalytics();
      analytics.hookCopies.total = (analytics.hookCopies.total || 0) + 1;
      Storage.saveAnalytics(analytics);
    });
  }

  static copyAllHooks(trendId) {
    const trend =
      AppManager.apiTrends.find((t) => t.id === trendId) ||
      Storage.getTrends().find((t) => t.id === trendId);
    if (!trend || !trend.hooks?.length) return;
    const text = trend.hooks.join("\n");
    navigator.clipboard.writeText(text).then(() => {
      Utils.showToast(
        `${trend.hooks.length} hook${trend.hooks.length > 1 ? "s" : ""} copied!`,
        "success",
      );
      const analytics = Storage.getAnalytics();
      analytics.hookCopies.total =
        (analytics.hookCopies.total || 0) + trend.hooks.length;
      Storage.saveAnalytics(analytics);
    });
  }

  static trackTrendView(trendId) {
    const analytics = Storage.getAnalytics();
    if (!analytics.trendViews[trendId]) {
      analytics.trendViews[trendId] = 0;
    }
    analytics.trendViews[trendId]++;
    Storage.saveAnalytics(analytics);
  }

  static trackOfferClick(offerId) {
    const analytics = Storage.getAnalytics();
    if (!analytics.offerClicks[offerId]) {
      analytics.offerClicks[offerId] = 0;
    }
    analytics.offerClicks[offerId]++;
    Storage.saveAnalytics(analytics);
  }
}

// ========================================
// APP MANAGER
// ========================================

class AppManager {
  static apiTrends = []; // Store fetched API trends for editing

  static initSampleData() {
    if (Storage.getOffers().length > 0) return;

    const sampleOffers = [
      {
        id: "offer_1",
        name: "TurboTax Free Edition",
        category: "insurance",
        payout: "$24.00",
        url: "https://example.com/turbotax",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_2",
        name: "Credit Karma Tax",
        category: "finance",
        payout: "$18.00",
        url: "https://example.com/creditkarmatax",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_3",
        name: "H&R Block Online",
        category: "finance",
        payout: "$22.00",
        url: "https://example.com/hrblock",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_4",
        name: "TaxAct Free",
        category: "finance",
        payout: "$16.00",
        url: "https://example.com/taxact",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_5",
        name: "Shopify Free Trial",
        category: "ecommerce",
        payout: "$45.00",
        url: "https://example.com/shopify",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_6",
        name: "WooCommerce Hosting",
        category: "ecommerce",
        payout: "$32.00",
        url: "https://example.com/woocommerce",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_7",
        name: "Debt Relief Program",
        category: "finance",
        payout: "$85.00",
        url: "https://example.com/debtrelief",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_8",
        name: "Credit Score Monitor",
        category: "finance",
        payout: "$12.00",
        url: "https://example.com/creditscore",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_9",
        name: "Medicare Advantage Plans",
        category: "insurance",
        payout: "$42.00",
        url: "https://example.com/medicare",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_10",
        name: "AARP Medicare",
        category: "insurance",
        payout: "$38.00",
        url: "https://example.com/aarpmedicare",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_11",
        name: "Noom Weight Loss",
        category: "health",
        payout: "$28.00",
        url: "https://example.com/noom",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "offer_12",
        name: "Weight Watchers",
        category: "health",
        payout: "$22.00",
        url: "https://example.com/weightwatchers",
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    Storage.saveOffers(sampleOffers);
  }

  static updateBadges() {
    const allTrends = [...AppManager.apiTrends, ...Storage.getTrends()];
    const trendCount = allTrends.filter((t) => t.status === "active").length;
    document.getElementById("badge-trending").textContent = trendCount;
    AppManager.updateStats();
  }

  static updateStats() {
    const allTrends = [...AppManager.apiTrends, ...Storage.getTrends()];
    const active = allTrends.filter((t) => t.status === "active");

    // Active Trends
    document.getElementById("stat-trends").textContent = active.length;

    // Matched Offers — unique offer IDs linked to active trends
    const offerIds = new Set(active.flatMap((t) => t.linkedOffers || []));
    document.getElementById("stat-offers").textContent = offerIds.size;

    // Ready Hooks — total hooks across active trends
    const totalHooks = active.reduce(
      (sum, t) => sum + (t.hooks?.length || 0),
      0,
    );
    document.getElementById("stat-hooks").textContent = totalHooks;

    // Avg. Time Left
    if (active.length === 0) {
      document.getElementById("stat-time").textContent = "0h";
    } else {
      const avg =
        active.reduce((sum, t) => sum + (parseInt(t.expiryHours) || 0), 0) /
        active.length;
      document.getElementById("stat-time").textContent = Math.round(avg) + "h";
    }
  }

  static renderTrending() {
    AppManager.updateStats();
    const trends = [...AppManager.apiTrends, ...Storage.getTrends()];
    const container = document.getElementById("trendsGrid");
    const searchTerm =
      document.getElementById("trendSearch")?.value.toLowerCase() || "";
    const categoryFilter =
      document.getElementById("trendCategoryFilter")?.value || "";

    let filtered = trends.filter((t) => {
      const matchesSearch =
        t.headline.toLowerCase().includes(searchTerm) ||
        t.hooks.some((h) => h.toLowerCase().includes(searchTerm));
      const matchesCategory = !categoryFilter || t.category === categoryFilter;
      return matchesSearch && matchesCategory && t.status === "active";
    });

    if (filtered.length === 0) {
      container.innerHTML =
        '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 2rem;">No trending angles found. Check back soon!</p>';
      return;
    }

    container.innerHTML = filtered
      .map((trend) => {
        Handler.trackTrendView(trend.id);
        return `
        <div class="trend-card">
          <div class="trend-header">
            <span class="trend-category category-${trend.category}">${Utils.capitalizeFirst(trend.category)}</span>
            <span class="trend-status active">Active</span>
          </div>
          <h3 class="trend-title">${Utils.escapeHtml(trend.headline)}</h3>
          <div class="hooks-list-header">
            <span class="hooks-list-label">Ready to Use Hooks</span>
            <button type="button" class="btn-copy-all-hooks" onclick="Handler.copyAllHooks('${trend.id}')">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>
              Copy All
            </button>
          </div>
          <div class="hooks-list">
            ${trend.hooks
              .map(
                (hook) => `
              <div class="hook-item">
                <span class="hook-text">"${Utils.escapeHtml(hook)}"</span>
                <button type="button" class="hook-copy" onclick="Handler.copyHook('${Utils.escapeHtml(hook).replace(/'/g, "\\'")}')\" title=\"Copy\"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg></button>
              </div>
            `,
              )
              .join("")}
          </div>
          <div class="trend-footer">
            <span class="trend-expiry">Expires in ${Utils.getTimeLeft(trend.expiryHours)}</span>
            ${
              trend.linkedOffers?.length > 0
                ? `
              <button type="button" class="btn-view-offers" onclick="UI.openOffersView('${trend.id}')">
                View Offers (${trend.linkedOffers.length})
              </button>
            `
                : ""
            }
          </div>
        </div>
      `;
      })
      .join("");
  }

  static async fetchTrendsFromAPI() {
    try {
      // Check if trends already exist in localStorage
      const cachedTrends = Storage.getApiTrends();
      if (cachedTrends.length > 0) {
        AppManager.apiTrends = cachedTrends;
        return cachedTrends;
      }

      const response = await fetch(API_TRENDS_URL);
      if (!response.ok)
        throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();

      const transformed = data.map((trend, index) => ({
        id: `trend_${index}`,
        headline: trend.headline,
        category: trend.category.toLowerCase(),
        expiryHours: trend.expiresIn,
        status: "paused",
        hooks: trend.suggestedHooks || [],
        linkedOffers: trend.linkedOffers || [],
      }));

      Storage.saveApiTrends(transformed);
      AppManager.apiTrends = transformed;
      localStorage.setItem("th_api_last_fetch", Date.now().toString());
      return transformed;
    } catch (error) {
      return [];
    }
  }

  static async refreshTrendsFromAPI() {
    try {
      const response = await fetch(API_TRENDS_URL);
      if (!response.ok)
        throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();

      const existing = Storage.getApiTrends();
      const existingHeadlines = new Set(
        existing.map((t) => t.headline.toLowerCase().trim()),
      );

      const newTrends = data
        .filter((t) => !existingHeadlines.has(t.headline.toLowerCase().trim()))
        .map((trend, i) => ({
          id: `trend_refresh_${Date.now()}_${i}`,
          headline: trend.headline,
          category: trend.category.toLowerCase(),
          expiryHours: trend.expiresIn,
          status: "paused",
          hooks: trend.suggestedHooks || [],
          linkedOffers: trend.linkedOffers || [],
        }));

      if (newTrends.length > 0) {
        const merged = [...existing, ...newTrends];
        Storage.saveApiTrends(merged);
        AppManager.apiTrends = merged;
      } else {
        console.log("No new trends found");
      }

      localStorage.setItem("th_api_last_fetch", Date.now().toString());
      return newTrends.length;
    } catch (error) {
      console.error("Error refreshing trends:", error);
      return -1;
    }
  }

  static async renderManageTrends() {
    try {
      const loadingEl = document.getElementById("trendsLoading");
      const tableEl = document.getElementById("trendsTableContainer");

      // Show loading
      if (loadingEl) loadingEl.style.display = "block";
      if (tableEl) tableEl.style.display = "none";

      const apiTrends = await AppManager.fetchTrendsFromAPI();
      const localTrends = Storage.getTrends();
      const trends = [...apiTrends, ...localTrends].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
      );
      const container = document.getElementById("trendsTable");

      if (!container) {
        console.error("trendsTable container not found");
        return;
      }
      
      const searchTerm =
        document.getElementById("adminTrendSearch")?.value.toLowerCase() || "";
      const categoryFilter =
        document.getElementById("adminCategoryFilter")?.value || "";
      const statusFilter =
        document.getElementById("trendStatusFilter")?.value || "";

      let filtered = trends.filter((t) => {
        const matchesSearch = t.headline.toLowerCase().includes(searchTerm);
        const matchesCategory =
          !categoryFilter || t.category === categoryFilter;
        const matchesStatus = !statusFilter || t.status === statusFilter;
        return matchesSearch && matchesCategory && matchesStatus;
      });

      if (filtered.length === 0) {
        container.innerHTML =
          '<tr><td colspan="7" style="text-align: center; padding: 2rem; color: var(--text-muted);">No trends found</td></tr>';
      } else {
        container.innerHTML = filtered
          .map(
            (trend) => `
          <tr>
            <td><strong>${Utils.escapeHtml(trend.headline)}</strong></td>
          <td><span class="category-badge category-${trend.category}">${Utils.capitalizeFirst(trend.category)}</span></td>
          <td>${trend.hooks.length}</td>
          <td>${trend.linkedOffers?.length || 0}</td>
          <td>${trend.expiryHours} hours</td>
          <td><span class="trend-status ${trend.status}">${Utils.capitalizeFirst(trend.status)}</span></td>
          <td style="display: flex; gap: 0.5rem;">
            <button class="btn-icon-only edit" onclick="Handler.editTrend('${trend.id}')" title="Edit" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
            <button class="btn-icon-only danger" onclick="Handler.deleteTrend('${trend.id}')" title="Delete" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
          </td>
        </tr>
      `,
          )
          .join("");
      }

      // Hide loading and show table
      if (loadingEl) loadingEl.style.display = "none";
      if (tableEl) tableEl.style.display = "table";
      AppManager.updateBadges();
    } catch (error) {
      console.error("Error in renderManageTrends:", error);
      // Hide loading on error
      const loadingEl = document.getElementById("trendsLoading");
      const tableEl = document.getElementById("trendsTableContainer");
      if (loadingEl) loadingEl.style.display = "none";
      if (tableEl) tableEl.style.display = "table";
    }
  }

  static renderManageOffers() {
    const offers = Storage.getOffers();
    const tbody = document.getElementById("offersGrid");
    const searchTerm =
      document.getElementById("offerSearch")?.value.toLowerCase() || "";
    const categoryFilter =
      document.getElementById("offerCategoryFilter")?.value || "";

    let filtered = offers.filter((o) => {
      const matchesSearch =
        o.name.toLowerCase().includes(searchTerm) ||
        o.payout.toLowerCase().includes(searchTerm);
      const matchesCategory = !categoryFilter || o.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });

    if (filtered.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="5" style="text-align: center; padding: 2rem; color: var(--text-muted);">No offers found</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (offer) => `
      <tr>
        <td><strong>${Utils.escapeHtml(offer.name)}</strong></td>
        <td><span class="category-badge category-${offer.category}">${Utils.capitalizeFirst(offer.category)}</span></td>
        <td style="color: var(--accent-green); font-weight: 600;">$${(parseFloat(String(offer.payout).replace(/[^0-9.]/g, "")) || 0).toFixed(2)}</td>
        <td>
          <span class="trend-status ${offer.status}">${Utils.capitalizeFirst(offer.status)}</span>
        </td>
        <td style="display: flex; gap: 0.5rem;">
          <button class="btn-icon-only edit" onclick="Handler.editOffer('${offer.id}')" title="Edit" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
          <button class="btn-icon-only danger" onclick="Handler.deleteOffer('${offer.id}')" title="Delete" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
        </td>
      </tr>
    `,
      )
      .join("");
  }

  static renderAnalytics() {
    const analytics = Storage.getAnalytics();
    const trends = AppManager.apiTrends.filter((t) => t.status === "active");

    // Build topTrends first — these drive both the table AND the cards
    const topTrends = trends
      .map((t) => ({
        ...t,
        views: analytics.trendViews[t.id] || 0,
        clicks: analytics.offerClicks[t.id] || 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);

    // Cards reflect the same data as the table
    const tableViews = topTrends.reduce((sum, t) => sum + t.views, 0);
    const tableClicks = topTrends.reduce((sum, t) => sum + t.clicks, 0);
    const tableCopies = analytics.hookCopies?.total || 0;
    const ctrAll =
      tableViews > 0 ? ((tableClicks / tableViews) * 100).toFixed(1) : "0.0";

    document.getElementById("metric-views").textContent = tableViews;
    document.getElementById("metric-copies").textContent = tableCopies;
    document.getElementById("metric-clicks").textContent = tableClicks;
    const ctrEl = document.getElementById("metric-ctr");
    if (ctrEl) ctrEl.textContent = ctrAll + "%";

    // Top performing trends table
    const tbody = document.getElementById("analyticsTable");

    if (topTrends.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="5" style="text-align: center; padding: 2rem; color: var(--text-muted);">No data yet</td></tr>';
      return;
    }

    tbody.innerHTML = topTrends
      .map((trend) => {
        const ctr =
          trend.views > 0
            ? ((trend.clicks / trend.views) * 100).toFixed(1)
            : "0.0";
        return `
        <tr>
          <td><strong>${Utils.escapeHtml(trend.headline)}</strong></td>
          <td><span class="category-badge category-${trend.category}">${Utils.capitalizeFirst(trend.category)}</span></td>
          <td>${trend.views}</td>
          <td>${trend.clicks}</td>
          <td>${ctr}%</td>
        </tr>
      `;
      })
      .join("");
  }

  static toggleMobileNav() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("mobileNavOverlay");
    const btn = document.getElementById("hamburgerBtn");
    const isOpen = sidebar.classList.toggle("open");
    overlay.classList.toggle("active", isOpen);
    btn.classList.toggle("open", isOpen);
  }

  static async init() {
    // Initialize sample data
    this.initSampleData();
    
    // Load API trends
    await this.fetchTrendsFromAPI();
    this.updateBadges();

    // Daily auto-refresh: if last fetch was over 24h ago, pull new trends
    const lastFetch = parseInt(
      localStorage.getItem("th_api_last_fetch") || "0",
    );
    const oneDayMs = 24 * 60 * 60 * 1000;
    if (Date.now() - lastFetch > oneDayMs) {
      const added = await this.refreshTrendsFromAPI();
      if (added > 0) console.log(`Daily refresh: ${added} new trend(s) added`);
    }

    // Schedule daily check every hour
    setInterval(
      async () => {
        const last = parseInt(localStorage.getItem("th_api_last_fetch") || "0");
        if (Date.now() - last > oneDayMs) {
          await AppManager.refreshTrendsFromAPI();
        }
      },
      60 * 60 * 1000,
    );

    // Setup navigation
    document.querySelectorAll(".menu-item").forEach((item) => {
      item.addEventListener("click", async () => {
        await UI.switchView(item.dataset.view);
        // Close mobile nav if open
        const sidebar = document.getElementById("sidebar");
        if (sidebar.classList.contains("open")) AppManager.toggleMobileNav();
      });
    });

    // Setup search and filters
    document
      .getElementById("trendSearch")
      ?.addEventListener("input", () => AppManager.renderTrending());
    document
      .getElementById("trendCategoryFilter")
      ?.addEventListener("change", () => AppManager.renderTrending());
    document
      .getElementById("adminTrendSearch")
      ?.addEventListener(
        "input",
        async () => await AppManager.renderManageTrends(),
      );
    document
      .getElementById("adminCategoryFilter")
      ?.addEventListener(
        "change",
        async () => await AppManager.renderManageTrends(),
      );
    document
      .getElementById("trendStatusFilter")
      ?.addEventListener(
        "change",
        async () => await AppManager.renderManageTrends(),
      );
    document
      .getElementById("offerSearch")
      ?.addEventListener("input", () => AppManager.renderManageOffers());
    document
      .getElementById("offerCategoryFilter")
      ?.addEventListener("change", () => AppManager.renderManageOffers());

    // Setup modals - close on backdrop click
    document
      .getElementById("trendModalBackdrop")
      ?.addEventListener("click", () => UI.closeTrendModal());
    document
      .getElementById("offerModalBackdrop")
      ?.addEventListener("click", () => UI.closeOfferModal());
    document
      .getElementById("offersViewBackdrop")
      ?.addEventListener("click", () => UI.closeOffersView());
    document
      .getElementById("confirmModalBackdrop")
      ?.addEventListener("click", () => UI.closeConfirmModal());

    // Load first view
    UI.switchView("trending");
  }
}

// ========================================
// INITIALIZATION
// ========================================

// Expose classes globally so inline onclick handlers work with type="module"
window.AppManager = AppManager;
window.Handler = Handler;
window.UI = UI;

// Attach login and sign out handlers
document.addEventListener("DOMContentLoaded", () => {
  if (AuthService.getSession() !== null) {
    Handler.handleChangePage("dashboard");
  } else {
    Handler.handleChangePage("login");
  }
  AppManager.init();
});
