window.TALLER_FLOORPLAN = (function () {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Badge: wrap a ≤2 lines (respeta saltos explícitos opcionales)
  function wrapBadgeText(label) {
    const out = [];
    for (const part of String(label).split("\n")) {
      let cur = "";
      for (const w of part.split(" ")) {
        const next = cur ? cur + " " + w : w;
        if (next.length > 14 && cur) { out.push(cur); cur = w; } else cur = next;
      }
      if (cur) out.push(cur);
    }
    if (out.length > 2) return [out[0], out.slice(1).join(" ")];
    return out;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function drawVectorWall(parent, x, y, w, h, clipId, defs) {
    const L = "var(--cad-line)";
    const cp = svgEl("clipPath", { id: clipId });
    cp.appendChild(svgEl("rect", { x, y, width: w, height: h }));
    defs.appendChild(cp);

    parent.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "var(--cad-wall-bg)" }));

    const step = 8;
    const parts = [];
    for (let d = -h; d < w + h; d += step) {
      parts.push(`M ${x + d} ${y} L ${x + d - h} ${y + h}`);
    }
    const hatchGroup = svgEl("g", { "clip-path": `url(#${clipId})` });
    hatchGroup.appendChild(
      svgEl("path", {
        d: parts.join(" "),
        fill: "none",
        stroke: "var(--cad-wall-hatch)",
        "stroke-width": 1.25
      })
    );
    parent.appendChild(hatchGroup);
    parent.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "none", stroke: L, "stroke-width": 1.5 }));
  }

  function drawVectorWindow(parent, x, y, w, h) {
    const L = "var(--cad-line)";
    parent.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "var(--cad-win-bg)", stroke: L, "stroke-width": 1.4 }));
    parent.appendChild(svgEl("line", { x1: x + 4.5, y1: y, x2: x + 4.5, y2: y + h, stroke: "var(--cad-win-line)", "stroke-width": 1.1 }));
    parent.appendChild(svgEl("line", { x1: x + w - 4.5, y1: y, x2: x + w - 4.5, y2: y + h, stroke: "var(--cad-win-line)", "stroke-width": 1.1 }));
    const mullions = [];
    for (let my = y + 60; my < y + h; my += 60) {
      mullions.push(`M ${x} ${my} H ${x + w}`);
    }
    if (mullions.length) {
      parent.appendChild(svgEl("path", { d: mullions.join(" "), fill: "none", stroke: L, "stroke-width": 1 }));
    }
  }

  function drawChairCAD(parent, x, y, facing) {
    const L = "var(--cad-line)";
    const g = svgEl("g", { transform: `translate(${x},${y}) scale(${facing},1)` });
    g.appendChild(svgEl("path", { d: "M -11 -15 C -2 -15 2 -8 2 0 C 2 8 -2 15 -11 15", fill: "var(--cad-chair)", stroke: L, "stroke-width": 1.1 }));
    g.appendChild(svgEl("path", { d: "M -8 -12 C -2 -12 0 -6 0 0 C 0 6 -2 12 -8 12", fill: "none", stroke: L, "stroke-width": 0.9 }));
    parent.appendChild(g);
  }

  function drawDeskUnitCAD(parent, x, y, w, h) {
    const L = "var(--cad-line)";
    const g = svgEl("g");
    g.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "var(--cad-desk)", stroke: L, "stroke-width": 1.2 }));
    const cx = x + w / 2;
    const cy = y + h / 2;

    g.appendChild(svgEl("rect", { x: cx - 18, y: cy - 14, width: 4, height: 28, fill: "var(--cad-monitor)", stroke: L, "stroke-width": 0.6 }));
    g.appendChild(svgEl("rect", { x: x + 5, y: cy - 15, width: 10, height: 23, rx: 1, fill: "var(--cad-monitor)", stroke: L, "stroke-width": 0.8 }));
    g.appendChild(svgEl("line", { x1: x + 8, y1: cy - 12, x2: x + 8, y2: cy + 5, stroke: "#d4dfe9", "stroke-width": 0.7, "stroke-dasharray": "1.5 1.5" }));
    g.appendChild(svgEl("line", { x1: x + 12, y1: cy - 12, x2: x + 12, y2: cy + 5, stroke: "#d4dfe9", "stroke-width": 0.7, "stroke-dasharray": "1.5 1.5" }));
    g.appendChild(svgEl("ellipse", { cx: x + 10, cy: cy + 14, rx: 3, ry: 4.2, fill: "var(--cad-chair)", stroke: L, "stroke-width": 0.9 }));

    g.appendChild(svgEl("rect", { x: cx + 14, y: cy - 14, width: 4, height: 28, fill: "var(--cad-monitor)", stroke: L, "stroke-width": 0.6 }));
    g.appendChild(svgEl("rect", { x: x + w - 15, y: cy - 15, width: 10, height: 23, rx: 1, fill: "var(--cad-monitor)", stroke: L, "stroke-width": 0.8 }));
    g.appendChild(svgEl("line", { x1: x + w - 12, y1: cy - 12, x2: x + w - 12, y2: cy + 5, stroke: "#d4dfe9", "stroke-width": 0.7, "stroke-dasharray": "1.5 1.5" }));
    g.appendChild(svgEl("line", { x1: x + w - 8, y1: cy - 12, x2: x + w - 8, y2: cy + 5, stroke: "#d4dfe9", "stroke-width": 0.7, "stroke-dasharray": "1.5 1.5" }));
    g.appendChild(svgEl("ellipse", { cx: x + w - 10, cy: cy + 14, rx: 3, ry: 4.2, fill: "var(--cad-chair)", stroke: L, "stroke-width": 0.9 }));

    parent.appendChild(g);
  }

  function drawPupitreCAD(parent, cx, cy) {
    const L = "var(--cad-line)";
    const g = svgEl("g", { transform: `translate(${cx},${cy})` });
    g.appendChild(svgEl("rect", { x: -12, y: -14, width: 28, height: 31, rx: 6, fill: "var(--cad-pupitre-seat)", stroke: L, "stroke-width": 1.1 }));
    g.appendChild(svgEl("path", { d: "M -11 -13 Q 2 -20 15 -13 L 15 -18 Q 2 -24 -11 -18 Z", fill: "var(--cad-chair)", stroke: L, "stroke-width": 1 }));
    g.appendChild(svgEl("path", { d: "M -19 -13 L -13 -13 L -13 2 L -6 4 Q -4 5 -4 8 L -4 17 Q -4 20 -7 20 L -18 20 Q -21 20 -21 16 L -21 -10 Q -21 -13 -19 -13 Z", fill: "var(--cad-pupitre-wood)", stroke: L, "stroke-width": 1.1 }));
    parent.appendChild(g);
  }

  function drawMachineVector(svg, id) {
    const S = "var(--cad-line)";
    const g = svgEl("g", { stroke: S, "stroke-linecap": "round", "stroke-linejoin": "round" });

    if (id === "9") {
      g.appendChild(svgEl("rect", { x: 179, y: 89, width: 190, height: 73, fill: "var(--cad-th-dark)", stroke: S, "stroke-width": 1.4 }));
      g.appendChild(svgEl("rect", { x: 179, y: 102, width: 34, height: 59, fill: "var(--cad-th-white)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 185, y: 153, width: 22, height: 8, fill: "var(--cad-opti-magenta)", stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("rect", { x: 213, y: 107, width: 152, height: 30, fill: "var(--cad-th-white)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("line", { x1: 213, y1: 117, x2: 365, y2: 117, stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("line", { x1: 213, y1: 127, x2: 365, y2: 127, stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("rect", { x: 224, y: 112, width: 16, height: 20, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 266, y: 103, width: 22, height: 42, fill: "var(--cad-th-white)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 273, y: 145, width: 8, height: 34, fill: "var(--cad-th-white)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("circle", { cx: 277, cy: 162, r: 4, fill: "var(--cad-opti-magenta)", stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("rect", { x: 325, y: 112, width: 28, height: 20, fill: "var(--cad-th-white)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("line", { x1: 353, y1: 122, x2: 379, y2: 122, stroke: S, "stroke-width": 1.4 }));
    } else if (id === "7") {
      g.appendChild(svgEl("rect", { x: 171, y: 272, width: 122, height: 61, fill: "var(--cad-tq-gray)", stroke: S, "stroke-width": 1.4 }));
      g.appendChild(svgEl("rect", { x: 171, y: 272, width: 28, height: 61, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 199, y: 284, width: 86, height: 36, fill: "var(--cad-floor)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 203, y: 291, width: 14, height: 22, fill: "var(--cad-cnc210-panel)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 225, y: 280, width: 14, height: 44, fill: "var(--cad-tq-gray)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("line", { x1: 217, y1: 302, x2: 282, y2: 302, stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 293, y: 263, width: 86, height: 80, fill: "var(--cad-tq-desk)", stroke: S, "stroke-width": 1.4 }));
      g.appendChild(svgEl("rect", { x: 318, y: 283, width: 32, height: 4, fill: "var(--cad-monitor)", stroke: S, "stroke-width": 0.6 }));
      g.appendChild(svgEl("path", { d: "M 326 283 L 334 275 L 342 283", fill: "none", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 302, y: 325, width: 42, height: 12, rx: 1, fill: "var(--cad-monitor)", stroke: S, "stroke-width": 0.9 }));
      g.appendChild(svgEl("ellipse", { cx: 358, cy: 331, rx: 4, ry: 5.5, fill: "var(--cad-chair)", stroke: S, "stroke-width": 1 }));
    } else if (id === "5") {
      g.appendChild(
        svgEl("path", {
          d: "M 184 438 L 288 438 Q 299 438 299 449 L 299 496 Q 299 507 288 507 L 195 507 Q 184 507 184 496 Z",
          fill: "var(--cad-cnc210)",
          stroke: S,
          "stroke-width": 1.5
        })
      );
      g.appendChild(svgEl("circle", { cx: 196, cy: 451, r: 5, fill: "var(--cad-floor)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("circle", { cx: 196, cy: 451, r: 2.5, fill: "#d44d4d", stroke: "none" }));
      g.appendChild(svgEl("rect", { x: 245, y: 472, width: 42, height: 35, fill: "var(--cad-cnc210-panel)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 254, y: 482, width: 24, height: 15, fill: "var(--cad-router)", stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("line", { x1: 248, y1: 477, x2: 284, y2: 477, stroke: S, "stroke-width": 1.1 }));
    } else if (id === "8") {
      const m8 = svgEl("g", { transform: "translate(570,218) rotate(37)" });
      m8.appendChild(svgEl("rect", { x: -110, y: -36, width: 44, height: 102, fill: "var(--cad-opti-white)", stroke: S, "stroke-width": 1.4 }));
      for (let i = 0; i < 6; i++) {
        m8.appendChild(svgEl("circle", { cx: -102 + i * 7, cy: 56, r: 2.5, fill: "var(--cad-opti-magenta)", stroke: S, "stroke-width": 0.8 }));
      }
      m8.appendChild(svgEl("rect", { x: -66, y: -44, width: 120, height: 92, fill: "var(--cad-opti-white)", stroke: S, "stroke-width": 1.4 }));
      m8.appendChild(svgEl("rect", { x: -46, y: -22, width: 80, height: 50, fill: "var(--cad-sink-bowl)", stroke: S, "stroke-width": 1.1 }));
      m8.appendChild(svgEl("line", { x1: -46, y1: -8, x2: 34, y2: -8, stroke: S, "stroke-width": 0.9 }));
      m8.appendChild(svgEl("line", { x1: -46, y1: 6, x2: 34, y2: 6, stroke: S, "stroke-width": 0.9 }));
      m8.appendChild(svgEl("line", { x1: -46, y1: 20, x2: 34, y2: 20, stroke: S, "stroke-width": 0.9 }));
      m8.appendChild(svgEl("rect", { x: -14, y: -74, width: 48, height: 30, fill: "var(--cad-opti-cab)", stroke: S, "stroke-width": 1.3 }));
      m8.appendChild(svgEl("circle", { cx: 0, cy: -34, r: 12, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.2 }));
      m8.appendChild(svgEl("rect", { x: 54, y: -36, width: 44, height: 102, fill: "var(--cad-opti-white)", stroke: S, "stroke-width": 1.4 }));
      m8.appendChild(svgEl("rect", { x: -66, y: 48, width: 120, height: 12, fill: "var(--cad-opti-magenta)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(m8);
    } else if (id === "6") {
      const m6 = svgEl("g", { transform: "translate(566,456) rotate(29)" });
      m6.appendChild(svgEl("rect", { x: -92, y: -42, width: 184, height: 74, fill: "var(--cad-ck-body)", stroke: S, "stroke-width": 1.5 }));
      m6.appendChild(svgEl("rect", { x: -24, y: -56, width: 82, height: 14, fill: "var(--cad-ck-blue)", stroke: S, "stroke-width": 1.2 }));
      m6.appendChild(svgEl("rect", { x: -92, y: 2, width: 52, height: 30, fill: "var(--cad-ck-blue)", stroke: S, "stroke-width": 1.2 }));
      m6.appendChild(svgEl("rect", { x: -34, y: 4, width: 48, height: 28, fill: "var(--cad-ck-orange)", stroke: S, "stroke-width": 1.1 }));
      m6.appendChild(svgEl("line", { x1: -30, y1: 18, x2: 10, y2: 18, stroke: "#ffffff", "stroke-width": 1.4 }));
      m6.appendChild(svgEl("rect", { x: -2, y: 32, width: 30, height: 16, fill: "var(--cad-ck-blue)", stroke: S, "stroke-width": 1.2 }));
      m6.appendChild(svgEl("line", { x1: -92, y1: -10, x2: 92, y2: -10, stroke: "var(--cad-ck-orange)", "stroke-width": 2 }));
      g.appendChild(m6);
    } else if (id === "4") {
      g.appendChild(svgEl("rect", { x: 662, y: 785, width: 74, height: 79, fill: "var(--cad-router)", stroke: S, "stroke-width": 1.4 }));
      for (let i = 0; i < 8; i++) {
        g.appendChild(svgEl("line", { x1: 682, y1: 791 + i * 9, x2: 732, y2: 791 + i * 9, stroke: S, "stroke-width": 0.9 }));
      }
      g.appendChild(svgEl("rect", { x: 693, y: 785, width: 15, height: 79, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.3 }));
      g.appendChild(svgEl("rect", { x: 689, y: 814, width: 22, height: 20, fill: "var(--md-primary)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 664, y: 800, width: 16, height: 48, fill: "var(--cad-sink-bowl)", stroke: S, "stroke-width": 1.1 }));
    } else if (id === "3") {
      g.appendChild(svgEl("rect", { x: 648, y: 985, width: 88, height: 72, fill: "var(--cad-router)", stroke: S, "stroke-width": 1.4 }));
      g.appendChild(svgEl("rect", { x: 656, y: 997, width: 62, height: 48, fill: "var(--cad-sink-bowl)", stroke: S, "stroke-width": 1.1 }));
      for (const ry of [1009, 1021, 1033]) {
        g.appendChild(svgEl("line", { x1: 660, y1: ry, x2: 714, y2: ry, stroke: S, "stroke-width": 0.8, opacity: 0.55 }));
      }
      g.appendChild(svgEl("rect", { x: 664, y: 997, width: 7, height: 16, fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("rect", { x: 664, y: 1029, width: 7, height: 16, fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("rect", { x: 692, y: 1012, width: 40, height: 18, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 716, y: 991, width: 16, height: 60, fill: "var(--cad-router-gantry)", stroke: S, "stroke-width": 1.3 }));
      g.appendChild(svgEl("circle", { cx: 692, cy: 1021, r: 8, fill: "var(--md-primary-container)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("circle", { cx: 692, cy: 1021, r: 3.6, fill: "var(--md-primary)", stroke: S, "stroke-width": 1 }));
    } else if (id === "2") {
      g.appendChild(svgEl("rect", { x: 649, y: 1065, width: 87, height: 184, fill: "var(--cad-tq-desk)", stroke: S, "stroke-width": 1.4 }));
      g.appendChild(svgEl("rect", { x: 666, y: 1072, width: 58, height: 78, fill: "var(--cad-emco)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 676, y: 1084, width: 12, height: 52, fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 696, y: 1074, width: 26, height: 24, fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("rect", { x: 696, y: 1172, width: 5, height: 28, fill: "var(--cad-monitor)", stroke: S, "stroke-width": 0.6 }));
      g.appendChild(svgEl("rect", { x: 654, y: 1188, width: 12, height: 42, rx: 1, fill: "var(--cad-monitor)", stroke: S, "stroke-width": 0.9 }));
      g.appendChild(svgEl("ellipse", { cx: 660, cy: 1239, rx: 4, ry: 5, fill: "var(--cad-chair)", stroke: S, "stroke-width": 1 }));
    } else if (id === "1") {
      g.appendChild(svgEl("rect", { x: 173, y: 1171, width: 124, height: 79, fill: "var(--cad-tq-desk)", stroke: S, "stroke-width": 1.4 }));
      // Máquina a la IZQUIERDA; cajón (con cajones) y monitor a la DERECHA — como en la foto de referencia del EMCO
      g.appendChild(svgEl("rect", { x: 179, y: 1177, width: 70, height: 67, fill: "var(--cad-emco)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("rect", { x: 184, y: 1188, width: 42, height: 14, fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("line", { x1: 179, y1: 1214, x2: 249, y2: 1214, stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("path", { d: "M 292 1190 L 260 1190 L 263 1244 L 289 1244 Z", fill: "var(--cad-emco-dark)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("line", { x1: 270, y1: 1208, x2: 284, y2: 1208, stroke: "#d4dfe9", "stroke-width": 1.4 }));
      g.appendChild(svgEl("line", { x1: 270, y1: 1216, x2: 284, y2: 1216, stroke: "#d4dfe9", "stroke-width": 1.4 }));
      g.appendChild(svgEl("line", { x1: 270, y1: 1224, x2: 284, y2: 1224, stroke: "#d4dfe9", "stroke-width": 1.4 }));
    } else if (id === "16") {
      for (const bx of [272, 456]) {
        for (let row = 0; row < 4; row++) {
          const y = 597 + row * 91;
          drawDeskUnitCAD(g, bx + 22, y, 102, 91);
          drawChairCAD(g, bx + 11, y + 45, -1);
          drawChairCAD(g, bx + 135, y + 45, 1);
        }
      }
    } else if (id === "compresora") {
      g.appendChild(svgEl("circle", { cx: 646, cy: 71, r: 28, fill: "var(--cad-comp-tank)", stroke: S, "stroke-width": 1.4 }));
      const lbl = svgEl("text", {
        x: 646,
        y: 71,
        fill: "#ffffff",
        "font-size": 7.6,
        "font-weight": 700,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        transform: "rotate(46 646 71)",
        stroke: "none"
      });
      lbl.textContent = "COMPRESORA";
      g.appendChild(lbl);
      g.appendChild(svgEl("rect", { x: 678, y: 45, width: 52, height: 50, rx: 4, fill: "var(--cad-comp-pump)", stroke: S, "stroke-width": 1.3 }));
      g.appendChild(svgEl("rect", { x: 686, y: 55, width: 22, height: 30, fill: "var(--cad-comp-tank)", stroke: S, "stroke-width": 1.1 }));
      g.appendChild(svgEl("circle", { cx: 717, cy: 70, r: 10, fill: "var(--cad-floor)", stroke: S, "stroke-width": 1.2 }));
      g.appendChild(svgEl("line", { x1: 686, y1: 63, x2: 708, y2: 63, stroke: S, "stroke-width": 1 }));
      g.appendChild(svgEl("line", { x1: 686, y1: 77, x2: 708, y2: 77, stroke: S, "stroke-width": 1 }));
    }

    svg.appendChild(g);
  }

  function renderFloorplan(container, data, handlers) {
    const L = "var(--cad-line)";
    const svg = svgEl("svg", {
      viewBox: `0 0 ${data.IMG_W} ${data.IMG_H}`,
      "shape-rendering": "geometricPrecision"
    });

    const defs = svgEl("defs");
    svg.appendChild(defs);

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: data.IMG_W, height: data.IMG_H, fill: "var(--cad-floor)" }));

    // Pure vector floor grid (zero raster pattern)
    const gridPaths = [];
    for (let gx = 140; gx < 737; gx += 28) gridPaths.push(`M ${gx} 24 V 1258`);
    for (let gy = 52; gy < 1258; gy += 28) gridPaths.push(`M 112 ${gy} H 737`);
    svg.appendChild(svgEl("path", { d: gridPaths.join(" "), fill: "none", stroke: "var(--cad-grid)", "stroke-width": 1 }));

    // Pure vector hatched walls & piers
    drawVectorWall(svg, 98, 10, 653, 14, "wallTopClip", defs);
    drawVectorWall(svg, 98, 1258, 653, 14, "wallBotClip", defs);
    drawVectorWall(svg, 98, 24, 14, 600, "wallLeftTopClip", defs);
    drawVectorWall(svg, 98, 843, 14, 415, "wallLeftBotClip", defs);
    drawVectorWall(svg, 98, 624, 49, 33, "pierLeftClip", defs);
    drawVectorWall(svg, 702, 624, 49, 33, "pierRightClip", defs);

    // Pure vector glass windows
    drawVectorWindow(svg, 737, 24, 14, 600);
    drawVectorWindow(svg, 737, 657, 14, 601);

    // Left sill / ledge
    svg.appendChild(svgEl("rect", { x: 112, y: 843, width: 35, height: 415, fill: "var(--cad-ledge)", stroke: L, "stroke-width": 1.3 }));
    svg.appendChild(svgEl("rect", { x: 119, y: 853, width: 21, height: 395, fill: "none", stroke: L, "stroke-width": 0.9 }));

    // Puertas abiertas (hojas contra el muro + bisagras)
    svg.appendChild(svgEl("rect", { x: 12, y: 656, width: 96, height: 7, rx: 1, fill: "var(--cad-pupitre-wood)", stroke: L, "stroke-width": 1.4 }));
    svg.appendChild(svgEl("rect", { x: 12, y: 837, width: 96, height: 7, rx: 1, fill: "var(--cad-pupitre-wood)", stroke: L, "stroke-width": 1.4 }));
    svg.appendChild(svgEl("circle", { cx: 104, cy: 659.5, r: 2.8, fill: L }));
    svg.appendChild(svgEl("circle", { cx: 104, cy: 840.5, r: 2.8, fill: L }));
    // Arcos de barrido — LÍNEAS PUNTEADAS (pedido del cliente): recorrido de la hoja
    svg.appendChild(svgEl("path", { d: "M 12 659.5 A 92 92 0 0 0 104 751.5", fill: "none", stroke: L, "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 1 }));
    svg.appendChild(svgEl("path", { d: "M 12 840.5 A 92 92 0 0 1 104 748.5", fill: "none", stroke: L, "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 1 }));

    // Visible Tablero de control next to compressor
    const panelGroup = svgEl("g");
    panelGroup.appendChild(svgEl("rect", { x: 516, y: 24, width: 94, height: 34, rx: 5, fill: "var(--cad-panel-bg)", stroke: L, "stroke-width": 1.5 }));
    panelGroup.appendChild(svgEl("rect", { x: 521, y: 29, width: 12, height: 24, rx: 2, fill: "var(--cad-safety)", stroke: L, "stroke-width": 1 }));
    panelGroup.appendChild(svgEl("path", { d: "M 528.5 34 L 524.5 41 H 527.5 L 525.5 48 L 530.5 40 H 527.5 Z", fill: L }));
    const tabLbl = svgEl("text", { x: 571, y: 36.5, fill: "var(--cad-panel-ink)", "font-size": 11.5, "font-weight": 800, "text-anchor": "middle", "dominant-baseline": "central" });
    tabLbl.textContent = "TABLERO";
    const tabSub = svgEl("text", { x: 571, y: 49, fill: "var(--cad-panel-ink)", "font-size": 8.4, "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" });
    tabSub.textContent = "DE CONTROL";
    panelGroup.appendChild(tabLbl);
    panelGroup.appendChild(tabSub);
    svg.appendChild(panelGroup);


    for (const d of data.SAFETY_LINES) {
      svg.appendChild(svgEl("path", { d, fill: "none", stroke: L, "stroke-width": 6, "stroke-linecap": "square", "stroke-linejoin": "miter" }));
      svg.appendChild(svgEl("path", { d, fill: "none", stroke: "var(--cad-safety)", "stroke-width": 3.8, "stroke-linecap": "square", "stroke-linejoin": "miter" }));
    }

    for (const startX of [268, 472]) {
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          drawPupitreCAD(svg, startX + col * 58, 996 + row * 56);
        }
      }
    }

    svg.appendChild(svgEl("rect", { x: 686, y: 657, width: 51, height: 122, fill: "var(--cad-sink)", stroke: L, "stroke-width": 1.3 }));
    svg.appendChild(svgEl("rect", { x: 691, y: 688, width: 41, height: 80, rx: 6, fill: "var(--cad-sink-bowl)", stroke: L, "stroke-width": 1.2 }));
    svg.appendChild(svgEl("circle", { cx: 706, cy: 728, r: 4.5, fill: "var(--cad-floor)", stroke: L, "stroke-width": 1.1 }));
    for (let i = 0; i < 6; i++) {
      svg.appendChild(svgEl("line", { x1: 696, y1: 696 + i * 5, x2: 727, y2: 696 + i * 5, stroke: L, "stroke-width": 0.9 }));
    }

    for (const by of [868, 922]) {
      svg.appendChild(svgEl("rect", { x: 655, y: by, width: 82, height: 54, fill: "var(--cad-desk)", stroke: L, "stroke-width": 1.2 }));
      svg.appendChild(svgEl("rect", { x: 702, y: by + 13, width: 4, height: 28, fill: "var(--cad-monitor)" }));
      svg.appendChild(svgEl("rect", { x: 663, y: by + 15, width: 10, height: 22, rx: 1, fill: "var(--cad-monitor)" }));
      svg.appendChild(svgEl("ellipse", { cx: 668, cy: by + 42, rx: 3, ry: 4, fill: "var(--cad-chair)", stroke: L, "stroke-width": 0.9 }));
    }

    for (const item of data.STATIONS) {
      drawMachineVector(svg, item.id);

      const g = svgEl("g", {
        class: "m-target",
        "data-id": item.id,
        tabindex: "0",
        role: "button",
        "aria-label": item.badge ? item.name : `Máquina ${item.number}: ${item.name}`
      });

      const hits = Array.isArray(item.hit) ? item.hit : [item.hit];
      for (const h of hits) {
        const ringAttrs = {
          class: "m-ring",
          x: h.x,
          y: h.y,
          width: h.w,
          height: h.h,
          rx: 10,
          fill: "none",
          stroke: "transparent"
        };
        const hitAttrs = {
          class: "m-hit",
          x: h.x - 4,
          y: h.y - 4,
          width: h.w + 8,
          height: h.h + 8,
          rx: 12,
          fill: "transparent",
          stroke: "transparent"
        };
        if (h.transform) {
          ringAttrs.transform = h.transform;
          hitAttrs.transform = h.transform;
        }
        g.appendChild(svgEl("rect", ringAttrs));
        g.appendChild(svgEl("rect", hitAttrs));
      }

      const badgeText = item.badge ? item.badge : item.number;
      const lines = wrapBadgeText(badgeText);
      const maxLen = Math.max(...lines.map((l) => l.length));
      const fontSize = item.id === "16" ? 13.5 : lines.length > 1 ? 11 : badgeText.length > 2 ? 10.5 : 20;
      if (!item.badgePlain) {
        const bw = Math.ceil(Math.max(40, maxLen * (fontSize * 0.6)) + 20);
        const bh = 38;
        const badge = svgEl("g", { class: "m-badge" });
        badge.appendChild(svgEl("rect", { x: item.anchor.cx - bw / 2, y: item.anchor.cy - bh / 2, width: bw, height: bh, rx: 10 }));
        const num = svgEl("text", { x: item.anchor.cx, y: item.anchor.cy, style: `font-size:${fontSize}px` });
        lines.forEach((line, i) => {
          const tspan = svgEl("tspan", { x: item.anchor.cx, dy: i === 0 ? -((lines.length - 1) * 7.5) : 15 });
          tspan.textContent = line;
          num.appendChild(tspan);
        });
        badge.appendChild(num);
        g.appendChild(badge);
      }

      handlers.attachTargetEvents(g, item);
      svg.appendChild(g);
    }

    container.innerHTML = "";
    container.appendChild(svg);
  }

  function getKinematicPaneHtml(kind, reducedMotion) {
    // Cinemática ISO 841 — imágenes de referencia obtenidas de internet, vectorizadas
    // con vtracer y servidas como assets estáticos (assets/axes/*.svg).
    // Cada máquina usa la referencia que corresponde a su tipo y configuración real.
    const anim = (xml) => (reducedMotion ? "" : xml);
    const refFrame = (caption, right, srcName, img, alt, axes, note) => `<figure class="kinematic-figure">
        <div class="kinematic-head"><span>${caption}</span><span>${right}</span></div>
        <img src="${img}" alt="${alt}" loading="lazy"/>
        <figcaption>
          <span class="kinematic-axes">${axes}</span>
          <span class="kinematic-note">${note}</span>
          <span class="kinematic-src">Ref.: ${srcName}</span>
        </figcaption>
      </figure>`;

    if (kind === "torno") {
      return refFrame(
        "TORNO CNC — 2 EJES",
        "ISO 841",
        "scan2cad.com",
        "assets/axes/torno.svg",
        "Diagrama de ejes ISO 841 de un torno CNC: el eje Z corre a lo largo del husillo (avance longitudinal) y el eje X es perpendicular a él (carro transversal), con el plato y el carro portaherramientas",
        "Ejes: X · Z",
        "Z axial ∥ husillo (avance longitudinal) · X radial (carro transversal)"
      );
    }
    if (kind === "router4") {
      return refFrame(
        "ROUTER CNC — 4 EJES",
        "ISO 841",
        "partmfg.com",
        "assets/axes/router4.svg",
        "Diagrama de 4 ejes en mecanizado sobre mesa rotativa: X e Y en la mesa, Z vertical (husillo) y A giratorio como cuarto eje, con rotación alrededor de X",
        "Ejes: X · Y · Z · A (4.º)",
        "A = cuarto eje, rotación alrededor de X (índice o continuo) · X pórtico · Y cama · Z husillo"
      );
    }
    if (kind === "router5") {
      return refFrame(
        "ROUTER CNC — 5 EJES (CUNA BASCULANTE)",
        "ISO 841",
        "proleanmfg.com",
        "assets/axes/router5.svg",
        "Diagrama de 5 ejes en configuración de mesa de doble rotación (trunnion): X, Y y Z lineales, A basculante de la cuna (rotación sobre X) y C giratorio del plato (rotación sobre Z)",
        "Ejes: X · Y · Z · A (4.º) · C (5.º)",
        "A = cuna basculante (sobre X) · C = plato giratorio (sobre Z) · doble rotación de mesa"
      );
    }
    if (kind === "centro") {
      return refFrame(
        "CENTRO DE MECANIZADO VERTICAL — 3 EJES",
        "ISO 841",
        "digit-chain.com",
        "assets/axes/centro.svg",
        "Diagrama ISO 841 de un centro vertical: regla de la mano derecha con +X (pulgar), +Y e +Z (vertical, husillo) sobre una máquina vertical con mesa",
        "Ejes: X · Y · Z",
        "X mesa longitudinal · Y mesa transversal · Z husillo (vertical) · regla de la mano derecha"
      );
    }
    // Flujo CAD → CAM → SIM → CNC (área de diseño / cómputo / compresora)
    const frame = (caption, right, body, legend1, legend2) => `<svg viewBox="0 0 360 232" aria-hidden="true">
        <text x="14" y="17" fill="var(--md-ink-muted)" font-size="8.5" font-weight="800" letter-spacing="1.6">${caption}</text>
        <text x="346" y="17" text-anchor="end" fill="var(--md-ink-muted)" font-size="8.5" font-weight="800" letter-spacing="1.6">${right}</text>
        ${body}
        <line x1="14" y1="202" x2="346" y2="202" stroke="var(--md-ink)" stroke-width="1.1" opacity="0.3"/>
        <text x="180" y="215.5" text-anchor="middle" fill="var(--md-ink)" font-size="11.5" font-weight="800" letter-spacing="0.3">${legend1}</text>
        <text x="180" y="228" text-anchor="middle" fill="var(--md-ink-muted)" font-size="8" font-weight="600">${legend2}</text>
      </svg>`;
    const chip = (x, label, sub, hot) => `
      <rect x="${x}" y="82" width="72" height="56" rx="9" fill="${hot ? "var(--md-primary-container)" : "var(--md-surface)"}" stroke="${hot ? "var(--md-primary)" : "var(--md-ink)"}" stroke-width="${hot ? 1.5 : 1.6}"/>
      <text x="${x + 36}" y="117" text-anchor="middle" fill="${hot ? "var(--md-on-primary-container)" : "var(--md-ink)"}" font-size="13" font-weight="800">${label}</text>
      <text x="${x + 36}" y="156" text-anchor="middle" fill="var(--md-ink-muted)" font-size="8.5" font-weight="600">${sub}</text>`;
    const conn = (x1, x2) => `
      <line x1="${x1}" y1="110" x2="${x2}" y2="110" stroke="var(--md-primary)" stroke-width="2" stroke-dasharray="4 3">
        ${anim('<animate attributeName="stroke-dashoffset" from="0" to="-14" dur="0.9s" repeatCount="indefinite"/>')}
      </line>
      <polygon points="${x2},110 ${x2 - 7},106.3 ${x2 - 7},113.7" fill="var(--md-primary)"/>`;
    const body = `
      ${chip(8, "CAD", "pieza", false)}
      ${conn(82, 98)}
      ${chip(100, "CAM", "trayectorias", false)}
      ${conn(174, 190)}
      ${chip(192, "SIM", "en vacío", false)}
      ${conn(266, 282)}
      ${chip(284, "CNC", "máquina", true)}`;
    return frame("FLUJO DE PROGRAMACIÓN", "CAD → CNC", body, "Diseña → Programa → Simula → Mecaniza", "La máquina no se toca hasta validar el programa en vacío");
  }

  const SAFETY_ICONS = {
    goggles: '<path d="M2.5 11.5C2.5 9.6 4 8 6 8h12c2 0 3.5 1.6 3.5 3.5v2.2a3.2 3.2 0 0 1-3.2 3.2h-2.1a2 2 0 0 1-1.8-1.1l-.8-1.5a1.8 1.8 0 0 0-3.2 0l-.8 1.5a2 2 0 0 1-1.8 1.1H5.7a3.2 3.2 0 0 1-3.2-3.2v-2.2Z"/><circle cx="7.5" cy="12" r="1.4"/><circle cx="16.5" cy="12" r="1.4"/>',
    hair: '<circle cx="11" cy="8.5" r="3.2"/><path d="M5.5 19.5a5.5 5.5 0 0 1 11 0"/><path d="M14 7c2.5 0 4.5 1.5 4.5 4.2 0 1.4-.6 2.5-1.5 3.2"/><circle cx="15" cy="6.8" r="1.2"/>',
    shield: '<path d="M12 3 5 6v5.2c0 4.5 3 8.6 7 9.8 4-1.2 7-5.3 7-9.8V6l-7-3Z"/><path d="m9.2 12.2 2 2 3.8-4"/>',
    clamp: '<path d="M6 5h12M12 5v4M7 9h10v4H7zM9.5 13v6.5M14.5 13v6.5M5.5 19.5h13"/>',
    ear: '<path d="M5.5 12a6.5 6.5 0 0 1 13 0"/><rect x="3.5" y="12" width="3.5" height="6.2" rx="1.6"/><rect x="17" y="12" width="3.5" height="6.2" rx="1.6"/>',
    sim: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M9.5 19.5h5M12 16.5v3M10 8.5l5 2.5-5 2.5z"/>',
    nohand: '<circle cx="12" cy="12" r="9"/><path d="M8.5 13.5V9.5a1 1 0 0 1 2 0v2.5M10.5 12V8.2a1 1 0 0 1 2 0V12M12.5 12V9a1 1 0 0 1 2 0v3.5M14.5 12.5V10.5a1 1 0 0 1 2 0v3c0 2.5-1.8 4-4.2 4-1.8 0-3.3-1-3.8-2.6"/><path d="m5.6 5.6 12.8 12.8"/>',
    zone: '<path d="M12 3.5 3.5 19h17L12 3.5Z"/><path d="M12 9.5v4.5M12 16.6h.01"/>',
    origin: '<circle cx="12" cy="12" r="6.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="1.5"/>',
    door: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9 12h2M15.5 3.5v17"/><circle cx="12.5" cy="12" r="1.2"/>',
    coolant: '<path d="M12 3.5s5.5 6.2 5.5 10.2a5.5 5.5 0 1 1-11 0c0-4 5.5-10.2 5.5-10.2Z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
    console: '<rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M7 20h10M12 16v4M7.5 9h4M7.5 12h2.5"/><circle cx="15.5" cy="10.5" r="1.8"/>',
    clear: '<path d="M4 17h16M7 13h10M5.5 6.5l13 13"/>',
    atc: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 4.5v3M12 16.5v3M4.5 12h3M16.5 12h3"/>',
    chuckkey: '<path d="M5 7h14M12 7v11M9 18h6"/><circle cx="12" cy="18" r="1.4"/>',
    walk: '<circle cx="12" cy="5" r="2"/><path d="m9 20 2-6 3 2 1 4M8 12l3-3 3 2 3-1"/>',
    drain: '<rect x="7" y="4" width="10" height="12" rx="3"/><path d="M12 16v3.5M9.5 19.5h5M12 8.5v3"/>'
  };

  function getSafetyListHtml(safetyList = []) {
    return safetyList
      .map((row) => {
        const body = SAFETY_ICONS[row.icon] || SAFETY_ICONS.shield;
        return `<li class="safety-row">
          <span class="safety-icon-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24">${body}</svg>
          </span>
          <span class="safety-text">${row.text}</span>
        </li>`;
      })
      .join("");
  }

  return { renderFloorplan, getKinematicPaneHtml, getSafetyListHtml };
})();
