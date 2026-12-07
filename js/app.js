(function () {
  const DATA = window.TALLER_DATA;
  const FLOORPLAN = window.TALLER_FLOORPLAN;
  const GESTURES = window.TALLER_GESTURES;
  const SCENE3D = window.TALLER_SCENE3D;

  const THEME_STORAGE_KEY = "cnclab-theme";
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const systemDarkQuery = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;

  const state = {
    viewMode: "2d",
    selectedId: null,
    themeMode: "auto",
    isDark: false
  };

  let scene3dController = null;

  const els = {
    canvasFrame: document.getElementById("canvasFrame"),
    canvasStage: document.getElementById("canvasStage"),
    canvasTip: document.getElementById("canvasTip"),
    tipThumb: document.getElementById("tipThumb"),
    tipTitle: document.getElementById("tipTitle"),
    tipSub: document.getElementById("tipSub"),
    scene3dFrame: document.getElementById("scene3dFrame"),
    scene3dMount: document.getElementById("scene3dMount"),
    scene3dStatus: document.getElementById("scene3dStatus"),
    metaThemeColor: document.getElementById("metaThemeColor"),
    navPlanBtn: document.getElementById("navPlanBtn"),
    nav3dBtn: document.getElementById("nav3dBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    resetViewBtn: document.getElementById("resetViewBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    themeBtns: Array.from(document.querySelectorAll("#themeGroup [data-theme]")),
    sheetScrim: document.getElementById("sheetScrim"),
    sheet: document.getElementById("sheet"),
    sheetHandle: document.getElementById("sheetHandle"),
    fichaView: document.getElementById("fichaView"),
    fichaTitle: document.getElementById("fichaTitle"),
    closeFichaBtn: document.getElementById("closeFichaBtn"),
    fichaModelImg: document.getElementById("fichaModelImg"),
    fichaAxes: document.getElementById("fichaAxes"),
    kinematicPane: document.getElementById("kinematicPane"),
    kinematicCaption: document.getElementById("kinematicCaption"),
    fichaDesc: document.getElementById("fichaDesc"),
    fichaSafetyList: document.getElementById("fichaSafetyList")
  };

  function getStoredTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY) || window.localStorage.getItem("taller-cnc-theme");
      return saved === "light" || saved === "dark" || saved === "auto" ? saved : "auto";
    } catch {
      return "auto";
    }
  }

  function saveTheme(mode) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {}
  }

  function applyTheme(mode) {
    state.themeMode = mode;
    const isDark = mode === "dark" || (mode === "auto" && Boolean(systemDarkQuery?.matches));
    state.isDark = isDark;
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    if (els.metaThemeColor) {
      els.metaThemeColor.setAttribute("content", isDark ? "#0f151b" : "#eef2f6");
    }
    for (const btn of els.themeBtns) {
      const active = btn.dataset.theme === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    scene3dController?.setTheme(isDark);
  }

  function syncHighlights() {
    document.querySelectorAll(".m-target").forEach((node) => {
      node.classList.toggle("is-selected", node.dataset.id === state.selectedId);
    });
    scene3dController?.setSelected(state.selectedId);
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    const is3d = mode === "3d";
    els.navPlanBtn.classList.toggle("is-active", !is3d);
    els.nav3dBtn.classList.toggle("is-active", is3d);
    els.navPlanBtn.setAttribute("aria-pressed", String(!is3d));
    els.nav3dBtn.setAttribute("aria-pressed", String(is3d));

    els.canvasFrame.classList.toggle("is-active", !is3d);
    els.canvasTip.hidden = true;

    if (is3d) {
      els.scene3dFrame.hidden = false;
      requestAnimationFrame(() => els.scene3dFrame.classList.add("is-active"));
      if (!scene3dController && SCENE3D) {
        scene3dController = SCENE3D.createScene3D({
          mount: els.scene3dMount,
          statusEl: els.scene3dStatus,
          data: DATA,
          reducedMotion,
          onSelectStation: selectStation
        });
        scene3dController?.setTheme(state.isDark);
        scene3dController?.setSelected(state.selectedId);
      }
      scene3dController?.setActive(true);
    } else {
      scene3dController?.setActive(false);
      els.scene3dFrame.classList.remove("is-active");
      els.scene3dFrame.hidden = true;
      gestures.fitStage(false);
    }
  }

  function closeSheet() {
    state.selectedId = null;
    els.sheet.classList.remove("is-open");
    els.sheetScrim.classList.remove("is-open");
    els.sheet.hidden = true;
    els.sheetScrim.hidden = true;
    syncHighlights();
  }

  function selectStation(id) {
    const item = DATA.STATIONS.find((s) => s.id === id);
    if (!item) return;

    state.selectedId = id;
    syncHighlights();
    els.canvasTip.hidden = true;

    els.fichaTitle.textContent = item.name;
    els.fichaModelImg.src = item.modelImg;
    els.fichaModelImg.alt = `Modelo 3D de ${item.name}`;
    els.fichaAxes.textContent = item.axes;
    els.fichaDesc.textContent = item.description;
    els.fichaSafetyList.innerHTML = FLOORPLAN.getSafetyListHtml(item.safetyList);
    els.kinematicPane.innerHTML = FLOORPLAN.getKinematicPaneHtml(item.kinematic, reducedMotion);
    if (els.kinematicCaption) {
      els.kinematicCaption.textContent = item.kinematic === "computo" ? "Flujo CAD → CNC" : "Ejes · ISO 841";
    }

    els.fichaView.scrollTop = 0;
    els.sheet.hidden = false;
    els.sheetScrim.hidden = false;
    els.sheet.classList.add("is-open");
    els.sheetScrim.classList.add("is-open");
  }

  function bindSheetSwipeClose() {
    let startY = 0;
    let dy = 0;
    let active = false;

    els.sheetHandle.addEventListener(
      "touchstart",
      (e) => {
        if (window.innerWidth >= 900 || e.touches.length !== 1) return;
        active = true;
        startY = e.touches[0].clientY;
        dy = 0;
        els.sheet.style.transition = "none";
      },
      { passive: true }
    );

    els.sheetHandle.addEventListener(
      "touchmove",
      (e) => {
        if (!active) return;
        dy = Math.max(0, e.touches[0].clientY - startY);
        els.sheet.style.transform = `translateY(${dy}px)`;
      },
      { passive: true }
    );

    const finish = () => {
      if (!active) return;
      active = false;
      els.sheet.style.transition = "";
      els.sheet.style.transform = "";
      if (dy > 72) closeSheet();
    };

    els.sheetHandle.addEventListener("touchend", finish, { passive: true });
    els.sheetHandle.addEventListener("touchcancel", finish, { passive: true });
  }

  const gestures = GESTURES.createMapGestures({
    frame: els.canvasFrame,
    stage: els.canvasStage,
    imgWidth: DATA.IMG_W,
    imgHeight: DATA.IMG_H,
    reducedMotion,
    onSelectStation: selectStation
  });

  FLOORPLAN.renderFloorplan(els.canvasStage, DATA, {
    attachTargetEvents(g, item) {
      g.addEventListener("mouseenter", () => {
        if (window.innerWidth < 900 || !els.sheet.hidden) return;
        els.tipThumb.src = item.modelImg;
        els.tipTitle.textContent = item.badge ? item.name : `N° ${item.number} · ${item.name}`;
        els.tipSub.textContent = item.axes;
        els.canvasTip.hidden = false;
      });
      g.addEventListener("mouseleave", () => {
        els.canvasTip.hidden = true;
      });
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectStation(item.id);
        }
      });
    }
  });

  els.navPlanBtn.addEventListener("click", () => setViewMode("2d"));
  els.nav3dBtn.addEventListener("click", () => setViewMode("3d"));

  els.sheetScrim.addEventListener("click", closeSheet);
  els.closeFichaBtn.addEventListener("click", closeSheet);

  els.zoomInBtn.addEventListener("click", () => {
    if (state.viewMode === "3d") scene3dController?.zoomBy(0.32);
    else gestures.zoomIn();
  });
  els.zoomOutBtn.addEventListener("click", () => {
    if (state.viewMode === "3d") scene3dController?.zoomBy(-0.32);
    else gestures.zoomOut();
  });
  els.resetViewBtn.addEventListener("click", () => {
    if (state.viewMode === "3d") scene3dController?.resetView();
    else gestures.reset();
  });

  for (const btn of els.themeBtns) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.theme;
      saveTheme(mode);
      applyTheme(mode);
    });
  }

  systemDarkQuery?.addEventListener("change", () => {
    if (state.themeMode === "auto") applyTheme("auto");
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSheet();
  });

  window.addEventListener("resize", () => {
    gestures.fitStage(false);
    if (state.viewMode === "3d") scene3dController?.resize();
  });

  bindSheetSwipeClose();
  applyTheme(getStoredTheme());
  setViewMode("2d");
})();
