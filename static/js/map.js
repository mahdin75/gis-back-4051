const TourismMap = (() => {
  const CATEGORY_COLORS = {
    Historical: "#b8860b",
    Nature: "#2f7d4a",
    Restaurant: "#c05621",
    Museum: "#6b3fa0",
    Adventure: "#b42318",
  };

  const DEFAULT_CENTER = [28.9784, 41.0082];
  const DEFAULT_ZOOM = 12.4;

  let map;
  let vectorSource;
  let clusterLayer;
  let overlay;
  let dropMode = false;
  let draftFeature = null;
  let spotsById = new Map();

  const popupEl = document.getElementById("popup");
  const popupContent = document.getElementById("popup-content");

  function pinSvg(color) {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="36" height="48" viewBox="0 0 36 48">
        <path d="M18 1.5C9.4 1.5 2.5 8.3 2.5 16.8 2.5 28.4 18 46.5 18 46.5S33.5 28.4 33.5 16.8C33.5 8.3 26.6 1.5 18 1.5z" fill="${color}" stroke="#fffaf2" stroke-width="2"/>
        <circle cx="18" cy="16.5" r="6.2" fill="#fffaf2"/>
      </svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function styleForFeature(feature) {
    const category = feature.get("category") || "Historical";
    const color = CATEGORY_COLORS[category] || "#1f4d45";
    return new ol.style.Style({
      image: new ol.style.Icon({
        src: pinSvg(color),
        anchor: [0.5, 1],
        scale: feature.get("draft") ? 1.15 : 1,
      }),
    });
  }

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

  function snippet(text, length = 90) {
    const clean = String(text || "").trim();
    return clean.length > length ? `${clean.slice(0, length).trim()}…` : clean;
  }

  function ratingLabel(spot) {
    if (spot.average_rating == null) return "No ratings yet";
    return `${spot.average_rating.toFixed(1)} ★ · ${spot.review_count} review${spot.review_count === 1 ? "" : "s"}`;
  }

  function showPopup(spot, coordinate) {
    popupContent.innerHTML = `
      <article class="popup-card">
        <img src="${escapeHtml(imageSrc(spot.image_url))}" alt="${escapeHtml(spot.title)}" />
        <div class="body">
          <span class="badge" data-category="${escapeHtml(spot.category)}">${escapeHtml(spot.category)}</span>
          <h3>${escapeHtml(spot.title)}</h3>
          <div class="rating-line">${escapeHtml(ratingLabel(spot))}</div>
          <p class="snippet">${escapeHtml(snippet(spot.description))}</p>
          <button type="button" class="btn btn-primary btn-block" data-view-details="${spot.id}">View Details</button>
        </div>
      </article>`;
    overlay.setPosition(coordinate);
    popupEl.classList.remove("hidden");
  }

  function hidePopup() {
    overlay.setPosition(undefined);
    popupEl.classList.add("hidden");
  }

  function featureFromSpot(spot) {
    const feature = new ol.Feature({
      geometry: new ol.geom.Point(ol.proj.fromLonLat([spot.longitude, spot.latitude])),
      id: spot.id,
      title: spot.title,
      category: spot.category,
      description: spot.description,
    });
    feature.setId(spot.id);
    return feature;
  }

  function setSpots(spots) {
    spotsById = new Map(spots.map((spot) => [spot.id, spot]));
    vectorSource.clear();
    spots.forEach((spot) => vectorSource.addFeature(featureFromSpot(spot)));
  }

  function applyFilters({ categories, query }) {
    const normalized = (query || "").trim().toLowerCase();
    let visible = 0;
    vectorSource.getFeatures().forEach((feature) => {
      if (feature.get("draft")) {
        feature.setStyle(styleForFeature(feature));
        return;
      }
      const spot = spotsById.get(feature.getId());
      const matchesCategory = categories.has(feature.get("category"));
      const matchesQuery = !normalized || (spot && spot.title.toLowerCase().includes(normalized));
      const show = matchesCategory && matchesQuery;
      feature.setStyle(show ? styleForFeature(feature) : new ol.style.Style({}));
      if (show) visible += 1;
    });
    return visible;
  }

  function enableDropMode() {
    dropMode = true;
    document.getElementById("map").style.cursor = "crosshair";
    document.getElementById("drop-hint").classList.remove("hidden");
  }

  function disableDropMode() {
    dropMode = false;
    document.getElementById("map").style.cursor = "";
    document.getElementById("drop-hint").classList.add("hidden");
    if (draftFeature) {
      vectorSource.removeFeature(draftFeature);
      draftFeature = null;
    }
  }

  function placeDraft(lonLat) {
    if (draftFeature) vectorSource.removeFeature(draftFeature);
    draftFeature = new ol.Feature({
      geometry: new ol.geom.Point(ol.proj.fromLonLat(lonLat)),
      draft: true,
      category: "Historical",
    });
    vectorSource.addFeature(draftFeature);
  }

  function init() {
    vectorSource = new ol.source.Vector();
    clusterLayer = new ol.layer.Vector({
      source: vectorSource,
      style: styleForFeature,
    });

    overlay = new ol.Overlay({
      element: popupEl,
      autoPan: { animation: { duration: 250 } },
    });

    map = new ol.Map({
      target: "map",
      layers: [
        new ol.layer.Tile({ source: new ol.source.OSM() }),
        clusterLayer,
      ],
      overlays: [overlay],
      view: new ol.View({
        center: ol.proj.fromLonLat(DEFAULT_CENTER),
        zoom: DEFAULT_ZOOM,
      }),
    });

    map.on("singleclick", (event) => {
      if (dropMode) {
        const lonLat = ol.proj.toLonLat(event.coordinate);
        placeDraft(lonLat);
        disableDropModeKeepDraft();
        document.dispatchEvent(
          new CustomEvent("map:pin-dropped", {
            detail: { latitude: lonLat[1], longitude: lonLat[0] },
          })
        );
        return;
      }

      const feature = map.forEachFeatureAtPixel(event.pixel, (hit) => hit);
      if (feature && !feature.get("draft")) {
        const spot = spotsById.get(feature.getId());
        if (spot) {
          showPopup(spot, event.coordinate);
          return;
        }
      }
      hidePopup();
    });

    map.on("pointermove", (event) => {
      if (dropMode) return;
      const hit = map.hasFeatureAtPixel(event.pixel);
      map.getTargetElement().style.cursor = hit ? "pointer" : "";
    });

    window.addEventListener("resize", () => map.updateSize());
    setTimeout(() => map.updateSize(), 0);

    document.getElementById("popup-close").addEventListener("click", hidePopup);
    popupContent.addEventListener("click", (event) => {
      const button = event.target.closest("[data-view-details]");
      if (!button) return;
      const spotId = Number(button.getAttribute("data-view-details"));
      document.dispatchEvent(new CustomEvent("map:view-details", { detail: { spotId } }));
    });
  }

  function disableDropModeKeepDraft() {
    dropMode = false;
    document.getElementById("map").style.cursor = "";
    document.getElementById("drop-hint").classList.add("hidden");
  }

  function clearDraft() {
    if (draftFeature) {
      vectorSource.removeFeature(draftFeature);
      draftFeature = null;
    }
  }

  function flyTo(spot) {
    map.getView().animate({
      center: ol.proj.fromLonLat([spot.longitude, spot.latitude]),
      zoom: Math.max(map.getView().getZoom(), 14),
      duration: 450,
    });
  }

  return {
    init,
    setSpots,
    applyFilters,
    enableDropMode,
    disableDropMode,
    clearDraft,
    hidePopup,
    flyTo,
    isDropMode: () => dropMode,
    getSpot: (id) => spotsById.get(id),
  };
})();
