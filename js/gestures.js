window.TALLER_GESTURES = (function () {
  function createMapGestures({
    frame,
    stage,
    imgWidth,
    imgHeight,
    reducedMotion,
    onSelectStation
  }) {
    const view = {
      baseW: 320,
      baseH: 540,
      scale: 1,
      bakedScale: 1,
      tx: 0,
      ty: 0
    };
    let settleTimer = null;

    function clampPan() {
      const fw = frame.clientWidth || 360;
      const fh = frame.clientHeight || 640;
      const sw = view.baseW * view.scale;
      const sh = view.baseH * view.scale;
      const maxX = Math.max(80, sw * 0.55);
      const maxY = Math.max(100, sh * 0.55);
      view.tx = Math.min(maxX, Math.max(-maxX, view.tx));
      view.ty = Math.min(maxY, Math.max(-maxY, view.ty));
    }

    function applyTransform(animate = false, bakeNow = false) {
      clearTimeout(settleTimer);
      clampPan();

      if (bakeNow && !animate) {
        view.bakedScale = view.scale;
        stage.classList.remove("is-animating");
        stage.style.width = `${Math.round(view.baseW * view.bakedScale)}px`;
        stage.style.height = `${Math.round(view.baseH * view.bakedScale)}px`;
        stage.style.transform = `translate(calc(-50% + ${view.tx}px), calc(-50% + ${view.ty}px)) scale(1)`;
        return;
      }

      stage.classList.toggle("is-animating", Boolean(animate && !reducedMotion));
      const relScale = view.scale / view.bakedScale;
      stage.style.transform = `translate(calc(-50% + ${view.tx}px), calc(-50% + ${view.ty}px)) scale(${relScale})`;

      if (animate || view.scale !== view.bakedScale) {
        settleTimer = setTimeout(() => {
          applyTransform(false, true);
        }, animate && !reducedMotion ? 270 : 120);
      }
    }

    function fitStage(animate = false) {
      const fw = frame.clientWidth;
      const fh = frame.clientHeight;
      if (!fw || !fh) return;
      const isMobile = window.innerWidth < 900;
      const padX = isMobile ? 28 : 48;
      const padY = isMobile ? 156 : 154;
      const ratio = Math.min((fw - padX) / imgWidth, (fh - padY) / imgHeight);
      view.baseW = Math.round(imgWidth * ratio);
      view.baseH = Math.round(imgHeight * ratio);
      view.tx = 0;
      view.ty = 0;
      view.scale = 1;
      applyTransform(animate, !animate);
    }

    function zoomAt(nextScale, clientX, clientY, animate = true) {
      const clamped = Math.min(4.0, Math.max(0.85, Number(nextScale.toFixed(3))));
      const rect = frame.getBoundingClientRect();
      const cx = clientX - (rect.left + rect.width / 2);
      const cy = clientY - (rect.top + rect.height / 2);
      const factor = clamped / view.scale;

      view.tx = cx - (cx - view.tx) * factor;
      view.ty = cy - (cy - view.ty) * factor;
      view.scale = clamped;

      if (view.scale <= 1.02) {
        view.scale = 1;
        view.tx = 0;
        view.ty = 0;
      }
      applyTransform(animate, false);
    }

    function setZoom(nextScale) {
      const rect = frame.getBoundingClientRect();
      zoomAt(nextScale, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
    }

    const touchState = {
      active: false,
      moved: false,
      wasPinch: false,
      lastTouchTime: 0,
      startX: 0,
      startY: 0,
      startTx: 0,
      startTy: 0,
      pinchDist: 1,
      pinchScale: 1,
      pinchMidX: 0,
      pinchMidY: 0,
      lastTapTime: 0,
      lastTapX: 0,
      lastTapY: 0
    };

    frame.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 0) return;
        e.preventDefault();
        touchState.lastTouchTime = Date.now();
        stage.classList.remove("is-animating");
        touchState.active = true;

        if (e.touches.length === 1) {
          const t = e.touches[0];
          touchState.moved = false;
          touchState.wasPinch = false;
          touchState.startX = t.clientX;
          touchState.startY = t.clientY;
          touchState.startTx = view.tx;
          touchState.startTy = view.ty;
        } else if (e.touches.length >= 2) {
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          touchState.wasPinch = true;
          touchState.moved = true;
          touchState.pinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          touchState.pinchScale = view.scale;
          touchState.pinchMidX = (t1.clientX + t2.clientX) / 2;
          touchState.pinchMidY = (t1.clientY + t2.clientY) / 2;
          touchState.startTx = view.tx;
          touchState.startTy = view.ty;
        }
      },
      { passive: false }
    );

    frame.addEventListener(
      "touchmove",
      (e) => {
        if (!touchState.active) return;
        e.preventDefault();

        if (e.touches.length === 1 && !touchState.wasPinch) {
          const t = e.touches[0];
          const dx = t.clientX - touchState.startX;
          const dy = t.clientY - touchState.startY;
          if (Math.hypot(dx, dy) > 7) touchState.moved = true;
          if (touchState.moved) {
            view.tx = touchState.startTx + dx;
            view.ty = touchState.startTy + dy;
            applyTransform(false, false);
          }
        } else if (e.touches.length >= 2) {
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;

          const nextScale = Math.min(4.0, Math.max(0.85, touchState.pinchScale * (dist / touchState.pinchDist)));
          const rect = frame.getBoundingClientRect();
          const relX = touchState.pinchMidX - (rect.left + rect.width / 2);
          const relY = touchState.pinchMidY - (rect.top + rect.height / 2);
          const ratio = nextScale / touchState.pinchScale;

          view.scale = nextScale;
          view.tx = relX - (relX - touchState.startTx) * ratio + (midX - touchState.pinchMidX);
          view.ty = relY - (relY - touchState.startTy) * ratio + (midY - touchState.pinchMidY);
          applyTransform(false, false);
        }
      },
      { passive: false }
    );

    function handleTouchEnd(e) {
      touchState.lastTouchTime = Date.now();
      if (!touchState.active) return;

      if (e.touches.length === 1) {
        const rem = e.touches[0];
        touchState.wasPinch = false;
        touchState.moved = true;
        touchState.startX = rem.clientX;
        touchState.startY = rem.clientY;
        touchState.startTx = view.tx;
        touchState.startTy = view.ty;
        return;
      }

      touchState.active = false;

      if (e.type === "touchend" && !touchState.moved && !touchState.wasPinch) {
        const pt = e.changedTouches[0];
        if (pt) {
          const hitEl = document.elementFromPoint(pt.clientX, pt.clientY)?.closest?.(".m-target");
          if (hitEl) {
            onSelectStation(hitEl.dataset.id);
            touchState.lastTapTime = 0;
            return;
          }

          const now = Date.now();
          const dt = now - touchState.lastTapTime;
          const dist = Math.hypot(pt.clientX - touchState.lastTapX, pt.clientY - touchState.lastTapY);
          if (dt < 280 && dist < 32) {
            if (view.scale > 1.25) {
              view.scale = 1;
              view.tx = 0;
              view.ty = 0;
              applyTransform(true, false);
            } else {
              zoomAt(2.2, pt.clientX, pt.clientY, true);
            }
            touchState.lastTapTime = 0;
          } else {
            touchState.lastTapTime = now;
            touchState.lastTapX = pt.clientX;
            touchState.lastTapY = pt.clientY;
          }
        }
      } else if (view.scale < 1) {
        view.scale = 1;
        view.tx = 0;
        view.ty = 0;
        applyTransform(true, false);
      } else {
        applyTransform(false, true);
      }
    }

    frame.addEventListener("touchend", handleTouchEnd, { passive: false });
    frame.addEventListener("touchcancel", handleTouchEnd, { passive: false });

    const mouseState = { active: false, moved: false, sx: 0, sy: 0, ox: 0, oy: 0 };

    frame.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      mouseState.active = true;
      mouseState.moved = false;
      mouseState.sx = e.clientX;
      mouseState.sy = e.clientY;
      mouseState.ox = view.tx;
      mouseState.oy = view.ty;
      stage.classList.remove("is-animating");
      frame.classList.add("is-panning");
    });

    window.addEventListener("mousemove", (e) => {
      if (!mouseState.active) return;
      const dx = e.clientX - mouseState.sx;
      const dy = e.clientY - mouseState.sy;
      if (Math.hypot(dx, dy) > 5) mouseState.moved = true;
      if (mouseState.moved) {
        view.tx = mouseState.ox + dx;
        view.ty = mouseState.oy + dy;
        applyTransform(false, false);
      }
    });

    window.addEventListener("mouseup", () => {
      if (!mouseState.active) return;
      mouseState.active = false;
      frame.classList.remove("is-panning");
      setTimeout(() => {
        mouseState.moved = false;
      }, 0);
    });

    frame.addEventListener("click", (e) => {
      if (mouseState.moved || Date.now() - touchState.lastTouchTime < 500) return;
      const targetEl = e.target?.closest?.(".m-target");
      if (targetEl) onSelectStation(targetEl.dataset.id);
    });

    frame.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoomAt(view.scale + (e.deltaY < 0 ? 0.24 : -0.24), e.clientX, e.clientY, false);
      },
      { passive: false }
    );

    return {
      fitStage,
      zoomIn: () => setZoom(view.scale + 0.35),
      zoomOut: () => setZoom(view.scale - 0.35),
      reset: () => fitStage(true)
    };
  }

  return { createMapGestures };
})();
