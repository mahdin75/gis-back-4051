const TourismApp = (() => {
  const els = {
    search: document.getElementById("search-input"),
    filters: document.getElementById("category-filters"),
    visibleCount: document.getElementById("visible-count"),
    totalCount: document.getElementById("total-count"),
    addBtn: document.getElementById("add-location-btn"),
    cancelDrop: document.getElementById("cancel-drop"),
    spotForm: document.getElementById("spot-form"),
    spotError: document.getElementById("spot-error"),
    spotLat: document.getElementById("spot-lat"),
    spotLng: document.getElementById("spot-lng"),
    detailDrawer: document.getElementById("detail-drawer"),
    detailContent: document.getElementById("detail-content"),
    detailClose: document.getElementById("detail-close"),
    toast: document.getElementById("toast"),
    filterToggle: document.getElementById("filter-toggle"),
    filterPanel: document.getElementById("filter-panel"),
  };

  let spots = [];
  let toastTimer = null;
  let selectedRating = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function imageSrc(url) {
    return url || "/static/img/placeholder.svg";
  }

  function formatDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function stars(rating) {
    if (!rating) return "No rating";
    return "★".repeat(rating) + "☆".repeat(5 - rating);
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2600);
  }

  function openModal(id) {
    closeModals();
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModals() {
    document.querySelectorAll(".modal").forEach((modal) => modal.classList.add("hidden"));
  }

  function selectedCategories() {
    return new Set(
      [...els.filters.querySelectorAll("input[type=checkbox]:checked")].map((input) => input.value)
    );
  }

  function refreshFilters() {
    const visible = TourismMap.applyFilters({
      categories: selectedCategories(),
      query: els.search.value,
    });
    els.visibleCount.textContent = String(visible);
    els.totalCount.textContent = String(spots.length);
  }

  async function loadSpots() {
    const response = await fetch("/api/spots", { credentials: "same-origin" });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || "Could not load places.");
    spots = data.spots;
    TourismMap.setSpots(spots);
    refreshFilters();
  }

  function requireAuth(message) {
    if (TourismAuth.isAuthenticated()) return true;
    toast(message);
    openModal("login-modal");
    return false;
  }

  function startAddLocation() {
    if (!requireAuth("Log in to add a place.")) return;
    TourismMap.hidePopup();
    closeDetail();
    TourismMap.enableDropMode();
    toast("Click the map to place your pin.");
  }

  function openSpotForm(latitude, longitude) {
    els.spotForm.reset();
    els.spotError.classList.add("hidden");
    els.spotLat.value = Number(latitude).toFixed(6);
    els.spotLng.value = Number(longitude).toFixed(6);
    openModal("spot-modal");
  }

  function closeDetail() {
    els.detailDrawer.classList.add("hidden");
    els.detailContent.innerHTML = "";
  }

  function renderDetail(spot) {
    selectedRating = null;
    const reviews = spot.reviews || [];
    const reviewHtml = reviews.length
      ? reviews
          .map(
            (review) => `
          <article class="review-card">
            <header>
              <strong>${escapeHtml(review.username)}</strong>
              <span class="meta">${escapeHtml(formatDate(review.created_at))}</span>
            </header>
            <div class="stars">${escapeHtml(stars(review.rating))}</div>
            <p>${escapeHtml(review.comment)}</p>
          </article>`
          )
          .join("")
      : `<p class="muted">No reviews yet. Be the first to share a note.</p>`;

    const formHtml = TourismAuth.isAuthenticated()
      ? `
        <form id="review-form" class="review-form">
          <label>Your review
            <textarea name="comment" rows="3" required minlength="3" placeholder="What should other travelers know?"></textarea>
          </label>
          <div>
            <div class="meta">Optional rating</div>
            <div class="star-picker" id="star-picker">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}">${n}</button>`).join("")}
            </div>
          </div>
          <p class="form-error hidden" id="review-error"></p>
          <button type="submit" class="btn btn-primary">Post review</button>
        </form>`
      : `<p class="muted">Log in to leave a comment or rating.</p>`;

    els.detailContent.innerHTML = `
      <img class="detail-hero" src="${escapeHtml(imageSrc(spot.image_url))}" alt="${escapeHtml(spot.title)}" />
      <div class="detail-body">
        <span class="badge" data-category="${escapeHtml(spot.category)}">${escapeHtml(spot.category)}</span>
        <h2>${escapeHtml(spot.title)}</h2>
        <p class="meta">Added by ${escapeHtml(spot.author || "unknown")} · ${escapeHtml(formatDate(spot.created_at))}</p>
        <p class="rating-line">${
          spot.average_rating == null
            ? "No ratings yet"
            : `${spot.average_rating.toFixed(1)} ★ average from ${spot.review_count} review${spot.review_count === 1 ? "" : "s"}`
        }</p>
        <p>${escapeHtml(spot.description)}</p>
        <h3>Reviews</h3>
        <div class="reviews">${reviewHtml}</div>
        ${formHtml}
      </div>`;

    els.detailDrawer.classList.remove("hidden");
    bindReviewForm(spot.id);
  }

  function bindReviewForm(spotId) {
    const picker = document.getElementById("star-picker");
    const form = document.getElementById("review-form");
    if (picker) {
      picker.addEventListener("click", (event) => {
        const button = event.target.closest("[data-star]");
        if (!button) return;
        selectedRating = Number(button.getAttribute("data-star"));
        picker.querySelectorAll("button").forEach((btn) => {
          btn.classList.toggle("active", Number(btn.getAttribute("data-star")) <= selectedRating);
        });
      });
    }
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const errorEl = document.getElementById("review-error");
      errorEl.classList.add("hidden");
      const comment = form.comment.value.trim();
      try {
        const response = await fetch(`/api/spots/${spotId}/reviews`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment, rating: selectedRating }),
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || "Could not save review.");
        await loadSpots();
        renderDetail(data.spot);
        toast("Review posted.");
      } catch (error) {
        errorEl.textContent = error.message;
        errorEl.classList.remove("hidden");
      }
    });
  }

  async function openDetails(spotId) {
    const response = await fetch(`/api/spots/${spotId}`, { credentials: "same-origin" });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      toast(data.error || "Could not load details.");
      return;
    }
    TourismMap.hidePopup();
    TourismMap.flyTo(data.spot);
    renderDetail(data.spot);
  }

  async function submitSpot(event) {
    event.preventDefault();
    els.spotError.classList.add("hidden");
    const formData = new FormData(els.spotForm);
    try {
      const response = await fetch("/api/spots", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Could not save place.");
      closeModals();
      TourismMap.clearDraft();
      await loadSpots();
      toast("Place added to the map.");
      openDetails(data.spot.id);
    } catch (error) {
      els.spotError.textContent = error.message;
      els.spotError.classList.remove("hidden");
    }
  }

  function bindUi() {
    document.querySelectorAll("[data-open-modal]").forEach((button) => {
      button.addEventListener("click", () => openModal(button.getAttribute("data-open-modal")));
    });
    document.querySelectorAll("[data-close-modal]").forEach((button) => {
      button.addEventListener("click", () => {
        closeModals();
        TourismMap.clearDraft();
        TourismMap.disableDropMode();
      });
    });
    document.querySelectorAll(".modal").forEach((modal) => {
      modal.addEventListener("click", (event) => {
        if (event.target === modal) {
          closeModals();
          TourismMap.clearDraft();
          TourismMap.disableDropMode();
        }
      });
    });

    els.filterToggle.addEventListener("click", () => {
      const collapsed = els.filterPanel.classList.toggle("collapsed");
      els.filterToggle.setAttribute("aria-expanded", String(!collapsed));
    });
    els.filters.addEventListener("change", refreshFilters);
    els.search.addEventListener("input", refreshFilters);
    els.addBtn.addEventListener("click", startAddLocation);
    els.cancelDrop.addEventListener("click", () => {
      TourismMap.disableDropMode();
      TourismMap.clearDraft();
    });
    els.spotForm.addEventListener("submit", submitSpot);
    els.detailClose.addEventListener("click", closeDetail);

    document.addEventListener("map:pin-dropped", (event) => {
      openSpotForm(event.detail.latitude, event.detail.longitude);
    });
    document.addEventListener("map:view-details", (event) => {
      openDetails(event.detail.spotId);
    });
    document.addEventListener("auth:changed", () => {
      if (!els.detailDrawer.classList.contains("hidden")) {
        const heading = els.detailContent.querySelector("h2");
        if (heading) {
          const current = spots.find((spot) => spot.title === heading.textContent);
          if (current) openDetails(current.id);
        }
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeModals();
        closeDetail();
        TourismMap.disableDropMode();
        TourismMap.hidePopup();
      }
    });
  }

  async function init() {
    TourismMap.init();
    TourismAuth.bindForms();
    bindUi();
    try {
      await TourismAuth.refresh();
      await loadSpots();
    } catch (error) {
      toast(error.message);
    }
  }

  return {
    init,
    toast,
    openModal,
    closeModals,
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  TourismApp.init();
});
