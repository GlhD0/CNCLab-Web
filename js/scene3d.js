/* CNCLab · Escena 3D. Principios:
   1) Sin z-fighting: ninguna cara coplanar (holguras >= 0.02 o piezas encastradas de verdad),
      cámara ortográfica con rango de profundidad ajustado (5..80), cristales depthWrite:false.
   2) Movimiento de máquinas = ejes reales: platos giran sobre el eje del cabezal,
      carros deslizan por la bancada, mesa rotativa en Y, husillo en Z vertical.
   3) La gente ocupa y recorre solo zonas transitables (pasillos verificados contra hit-boxes).
   4) Luz coherente: luminarias montadas EN pared, LEDs y torres de máquina — nada flotante.
   5) Cámara fluida: los handlers solo escriben `camGoal`; el bucle interpola con easing exponencial. */
window.TALLER_SCENE3D = (function () {
  const S = 0.02;
  const CX = 381;
  const CY = 641.5;

  const toX = (x) => (x - CX) * S;
  const toZ = (y) => (y - CY) * S;

  function makeTileTexture(dark) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = dark ? "#18232d" : "#efede6";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = dark ? "rgba(126,178,209,0.14)" : "rgba(66,115,145,0.10)";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 128);
    ctx.moveTo(0, 64);
    ctx.lineTo(128, 64);
    ctx.stroke();
    return c;
  }

  function wrapLines(ctx, label, maxW) {
    const out = [];
    for (const part of String(label).split("\n")) {
      let cur = "";
      for (const w of part.split(" ")) {
        const next = cur ? cur + " " + w : w;
        if (ctx.measureText(next).width > maxW && cur) { out.push(cur); cur = w; } else cur = next;
      }
      if (cur) out.push(cur);
    }
    if (out.length > 2) return [out[0], out.slice(1).join(" ")];
    return out;
  }

  function makeBadgeSprite(label, primaryHex, surfaceHex, inkHex, grow = 1, borderHex = null) {
    const long = String(label).length > 4;
    const c = document.createElement("canvas");
    c.width = long ? 256 : 128;
    c.height = 112;
    const ctx = c.getContext("2d");
    ctx.fillStyle = surfaceHex;
    ctx.strokeStyle = borderHex || primaryHex;
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.roundRect(8, 10, c.width - 16, 92, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = inkHex;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = long ? 40 : 54;
    let lines = [String(label)];
    for (;;) {
      ctx.font = `800 ${size}px sans-serif`;
      lines = wrapLines(ctx, label, c.width - 34);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (lines.length <= 2 && widest <= c.width - 34) break;
      size -= 3;
      if (size <= 11) break;
    }
    ctx.font = `800 ${size}px sans-serif`;
    const lh = size * 1.12;
    const startY = 57 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => ctx.fillText(l, c.width / 2, startY + i * lh));
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set((long ? 1.64 : 0.86) * grow, 0.72 * grow, 1);
    sp.renderOrder = 20;
    return sp;
  }

  // Globo de diálogo (💬): burbuja con tres puntos animados; aparece sobre quien está hablando
  function makeBubbleSprite() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 92;
    const ctx = c.getContext("2d");
    ctx.lineJoin = "round";
    // Cola primero para que el cuerpo tape la unión
    ctx.fillStyle = "#fafcfe";
    ctx.strokeStyle = "#427391";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(38, 50);
    ctx.lineTo(28, 76);
    ctx.lineTo(62, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(8, 6, 112, 52, 17);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#427391";
    for (const dx of [40, 64, 88]) {
      ctx.beginPath();
      ctx.arc(dx, 32, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sp.scale.set(0.54, 0.39, 1);
    sp.position.set(0, 2.06, 0);
    sp.renderOrder = 25;
    sp.visible = false;
    return sp;
  }

  // Interpola ángulos por el camino corto
  function lerpAngle(a, b, k) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }

  function createScene3D({ mount, statusEl, data, reducedMotion, onSelectStation }) {
    if (typeof THREE === "undefined") {
      statusEl.textContent = "Vista 3D requiere conexión para cargar el motor WebGL.";
      statusEl.hidden = false;
      return null;
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      statusEl.textContent = "Este navegador no admite WebGL para la vista 3D.";
      statusEl.hidden = false;
      return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Rango de profundidad ajustado a la órbita (r=38): elimina el z-fighting.
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 5, 80);

    const hemi = new THREE.HemisphereLight(0xf6fbff, 0x5c6f80, 0.88);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 0.95);
    keyLight.position.set(16, 24, 6);   // la luz entra por las ventanas (este): sombras hacia el oeste
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 60;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbbe0f5, 0.38);
    fillLight.position.set(-12, 12, -12);   // rebote frío desde el lado en sombra
    scene.add(fillLight);

    // ---------- Materiales (misma paleta que el modelo aprobado) ----------
    const M = {
      floor: new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }),
      wallUpper: new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.9 }),
      wallDado: new THREE.MeshStandardMaterial({ color: 0x76322c, roughness: 0.85 }),
      wallCap: new THREE.MeshStandardMaterial({ color: 0x9aaec0, roughness: 0.7 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x8f5634, roughness: 0.75 }),
      woodLight: new THREE.MeshStandardMaterial({ color: 0xc29b70, roughness: 0.75 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xaad6ee, transparent: true, opacity: 0.36, roughness: 0.15, depthWrite: false }),
      glassDark: new THREE.MeshStandardMaterial({ color: 0x131c26, transparent: true, opacity: 0.78, roughness: 0.08, metalness: 0.55, depthWrite: false }),
      safety: new THREE.MeshStandardMaterial({ color: 0xe0b53e, roughness: 0.5 }),
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x26313b, roughness: 0.45, metalness: 0.35 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x8c9aa6, roughness: 0.35, metalness: 0.55 }),
      steelFlat: new THREE.MeshStandardMaterial({ color: 0x8c9aa6, roughness: 0.35, metalness: 0.55, flatShading: true }),
      lightGray: new THREE.MeshStandardMaterial({ color: 0xd7dfe6, roughness: 0.55, metalness: 0.12 }),
      whiteMach: new THREE.MeshStandardMaterial({ color: 0xf1f4f7, roughness: 0.45, metalness: 0.1 }),
      emcoYellow: new THREE.MeshStandardMaterial({ color: 0xe5b822, roughness: 0.4, metalness: 0.15 }),
      ckOrange: new THREE.MeshStandardMaterial({ color: 0xd34b2a, roughness: 0.45, metalness: 0.15 }),
      ckNavy: new THREE.MeshStandardMaterial({ color: 0x1e2c45, roughness: 0.5, metalness: 0.2 }),
      optiMagenta: new THREE.MeshStandardMaterial({ color: 0xb02863, roughness: 0.4 }),
      mebaBlue: new THREE.MeshStandardMaterial({ color: 0x1e6eb8, roughness: 0.38, metalness: 0.25 }),
      pupitreBlue: new THREE.MeshStandardMaterial({ color: 0x2f6cb8, roughness: 0.65 }),
      deskSlate: new THREE.MeshStandardMaterial({ color: 0xcfd9e3, roughness: 0.7 }),
      screen: new THREE.MeshStandardMaterial({ color: 0x172028, roughness: 0.3, emissive: 0x1b374d, emissiveIntensity: 0.45 }),
      redBtn: new THREE.MeshStandardMaterial({ color: 0xd93636, roughness: 0.35 }),
      sinkSteel: new THREE.MeshStandardMaterial({ color: 0xbcc7d1, roughness: 0.28, metalness: 0.75 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xd9a984, roughness: 0.75 }),
      hairDark: new THREE.MeshStandardMaterial({ color: 0x241d19, roughness: 0.85 }),
      hairBrown: new THREE.MeshStandardMaterial({ color: 0x473123, roughness: 0.85 }),
      jeanShirt: new THREE.MeshStandardMaterial({ color: 0x3b6796, roughness: 0.78 }),
      jeanPants: new THREE.MeshStandardMaterial({ color: 0x233b59, roughness: 0.82 }),
      bootLeather: new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.65 }),
      steelToe: new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.28, metalness: 0.75 }),
      gogglesLens: new THREE.MeshStandardMaterial({ color: 0x9bd7f5, transparent: true, opacity: 0.68, roughness: 0.15, depthWrite: false }),
      earMuff: new THREE.MeshStandardMaterial({ color: 0xe56a24, roughness: 0.4 }),
      lampGreen: new THREE.MeshStandardMaterial({ color: 0x1d7a4d, emissive: 0x35e08a, emissiveIntensity: 1.5, roughness: 0.4 }),
      lampAmber: new THREE.MeshStandardMaterial({ color: 0x8a5a10, emissive: 0xffb020, emissiveIntensity: 1.4, roughness: 0.4 }),
      lampOff: new THREE.MeshStandardMaterial({ color: 0x4a2a28, roughness: 0.6 }),
      darkPanel: new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.32, metalness: 0.35 }),
      cubbyRed: new THREE.MeshStandardMaterial({ color: 0x571b10, roughness: 0.62 }),
      greyMid: new THREE.MeshStandardMaterial({ color: 0x8f959c, roughness: 0.6, metalness: 0.15 }),
      brushedSteel: new THREE.MeshStandardMaterial({ color: 0xd6dade, roughness: 0.42, metalness: 0.22 }),
      labNavy: new THREE.MeshStandardMaterial({ color: 0x20344e, roughness: 0.68 }),
      labNavyDark: new THREE.MeshStandardMaterial({ color: 0x16233a, roughness: 0.62 }),
      labNavyLight: new THREE.MeshStandardMaterial({ color: 0x2d4763, roughness: 0.66 })
    };

    // Acentos iluminados con fase propia: cada máquina "trabaja" en su ciclo
    function makeGlow() {
      return new THREE.MeshStandardMaterial({ color: 0xe8f3f9, emissive: 0xd9f0ff, emissiveIntensity: 0.5, roughness: 0.4 });
    }

    // ---------- Letreros y paneles (canvas → plano) ----------
    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function makeTextTexture(w, h, draw) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      tex.anisotropy = 4;
      return tex;
    }

    function textPlane(parent, tex, w, h, x, y, z, ry = 0) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      m.position.set(x, y, z);
      if (ry) m.rotation.y = ry;
      parent.add(m);
      return m;
    }

    function makeVerticalBrand(text, fillStyle, strokeStyle) {
      return makeTextTexture(128, 640, (ctx) => {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const size = Math.min(84, (640 / text.length) * 0.78);
        ctx.font = `800 ${size}px sans-serif`;
        const lh = 640 / text.length;
        for (let i = 0; i < text.length; i++) {
          if (strokeStyle) {
            ctx.lineWidth = 5;
            ctx.strokeStyle = strokeStyle;
            ctx.strokeText(text[i], 64, lh * (i + 0.56));
          }
          ctx.fillStyle = fillStyle;
          ctx.fillText(text[i], 64, lh * (i + 0.56));
        }
      });
    }

    // Mini pantalla del colgante manual (2 líneas + barra de husillo; sin texto denso)
    function makePendantScreenTexture() {
      return makeTextTexture(128, 72, (ctx) => {
        ctx.fillStyle = "#0a1722";
        ctx.fillRect(0, 0, 128, 72);
        ctx.fillStyle = "#58a6ff";
        ctx.font = "700 13px monospace";
        ctx.fillText("X 1250.0", 8, 22);
        ctx.fillText("Z -340.1", 8, 42);
        ctx.fillStyle = "#f0b429";
        ctx.fillRect(8, 52, 70, 6);
        ctx.fillStyle = "#1d5a34";
        ctx.fillRect(8, 60, 88, 0);
      });
    }

    // Panel de mando CNC (pantalla + teclado de membrana + tira de seta/pilotos)
    function makeCncPanelTexture(mode) {
      return makeTextTexture(512, 300, (ctx) => {
        ctx.fillStyle = "#1d232b";
        ctx.fillRect(0, 0, 512, 300);
        const accent = mode === "210" ? "#35e0a0" : "#58a6ff";
        const title = mode === "210" ? "CNC 210" : mode === "ck" ? "GSK CNC" : "F80-CNC";
        // Pantalla
        ctx.fillStyle = "#0a1722";
        ctx.fillRect(16, 16, 232, 168);
        ctx.strokeStyle = "#2f4a5f";
        ctx.lineWidth = 3;
        ctx.strokeRect(16, 16, 232, 168);
        ctx.fillStyle = accent;
        ctx.font = "800 14px monospace";
        ctx.fillText(title, 28, 38);
        ctx.fillStyle = "#575757";
        ctx.fillRect(16, 46, 232, 2);
        ctx.fillStyle = "#bfe3ff";
        ctx.font = "700 14px monospace";
        const rows = mode === "ck"
          ? ["X   1250.000", "Z   -340.125", "S   1200", "F   150", "AUTO  O0001"]
          : ["X   1250.000", "Z   -340.125", "S   1200  F150", "M03   G01", "READY      OP01"];
        rows.forEach((r, i) => ctx.fillText(r, 28, 66 + i * 23));
        // Teclado de membrana
        const kx = 268, ky = 16, kw = 26, kh = 18, gap = 5;
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 7; c++) {
            const idx = r * 7 + c;
            ctx.fillStyle = idx === 17 ? "#f0b429" : idx === 11 || idx === 25 ? "#8fb8dc" : "#d8dde2";
            roundRectPath(ctx, kx + c * (kw + gap), ky + r * (kh + gap), kw, kh, 4);
            ctx.fill();
          }
        }
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = "#eef1f4";
          roundRectPath(ctx, kx + c * 29.4, ky + 5 * (kh + gap) + 4, 25, 14, 3);
          ctx.fill();
        }
        // Tira inferior oscura: seta + pilotos + mando
        ctx.fillStyle = "#141a21";
        ctx.fillRect(0, 192, 512, 108);
        // Seta de seguridad con collarín amarillo
        ctx.fillStyle = "#e0b53e";
        ctx.beginPath(); ctx.arc(48, 242, 23, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d93636";
        ctx.beginPath(); ctx.arc(48, 242, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#8f1f1f";
        ctx.beginPath(); ctx.arc(48, 242, 6.5, 0, Math.PI * 2); ctx.fill();
        // Pulsadores grises
        for (const bx of [112, 152]) {
          ctx.fillStyle = "#c7ced6"; ctx.beginPath(); ctx.arc(bx, 242, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#6d7681"; ctx.beginPath(); ctx.arc(bx, 242, 4.4, 0, Math.PI * 2); ctx.fill();
        }
        // Pilotos verde y ámbar
        ctx.fillStyle = "#35e08a"; ctx.beginPath(); ctx.arc(212, 242, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f0b429"; ctx.beginPath(); ctx.arc(248, 242, 8, 0, Math.PI * 2); ctx.fill();
        // Mando giratorio (selector)
        ctx.fillStyle = "#c7ced6"; ctx.beginPath(); ctx.arc(446, 240, 20, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#5a6673"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(446, 240); ctx.lineTo(458, 226); ctx.stroke();
        ctx.fillStyle = "#8fa4b8";
        ctx.font = "700 11px sans-serif";
        ctx.fillText("E-STOP", 16, 288);
      });
    }

    function makeQrTexture() {
      return makeTextTexture(96, 96, (ctx) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 96, 96);
        ctx.fillStyle = "#14161a";
        const N = 21, cell = 4, off = (96 - N * cell) / 2;
        for (let r = 0; r < N; r++) {
          for (let c = 0; c < N; c++) {
            const v = Math.sin(r * 127.1 + c * 311.7) * 43758.5453;
            if (v - Math.floor(v) > 0.55) ctx.fillRect(off + c * cell, off + r * cell, cell, cell);
          }
        }
        const finder = (fx, fy) => {
          ctx.fillStyle = "#14161a"; ctx.fillRect(off + fx * cell, off + fy * cell, 7 * cell, 7 * cell);
          ctx.fillStyle = "#ffffff"; ctx.fillRect(off + (fx + 1) * cell, off + (fy + 1) * cell, 5 * cell, 5 * cell);
          ctx.fillStyle = "#14161a"; ctx.fillRect(off + (fx + 2) * cell, off + (fy + 2) * cell, 3 * cell, 3 * cell);
        };
        finder(0, 0); finder(14, 0); finder(0, 14);
      });
    }

    function makeWarningTexture(label) {
      return makeTextTexture(168, 100, (ctx) => {
        ctx.fillStyle = "#f0c51d"; ctx.fillRect(0, 0, 168, 100);
        ctx.strokeStyle = "#14161a"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 162, 94);
        ctx.fillStyle = "#14161a";
        ctx.beginPath(); ctx.moveTo(36, 18); ctx.lineTo(12, 62); ctx.lineTo(60, 62); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#f0c51d";
        ctx.fillRect(32.6, 38, 6.6, 12);
        ctx.fillRect(32.6, 52.5, 6.6, 6);
        ctx.fillStyle = "#14161a";
        ctx.font = "800 15px sans-serif";
        ctx.fillText(label, 66, 34);
        ctx.font = "700 11px sans-serif";
        ctx.fillText("ADVERTENCIA", 66, 54);
      });
    }

    // Franja roja con guiones blancos diagonales (pilar derecho CK6432-500)
    function makeStripeTexture() {
      return makeTextTexture(48, 320, (ctx) => {
        ctx.fillStyle = "#d34b2a";
        ctx.fillRect(0, 0, 48, 320);
        ctx.strokeStyle = "#f5f0e6";
        ctx.lineWidth = 9;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(5, 42 + i * 54);
          ctx.lineTo(43, 15 + i * 54);
          ctx.stroke();
        }
      });
    }

    function makePlateTexture() {
      return makeTextTexture(512, 132, (ctx) => {
        ctx.fillStyle = "#eef1f4"; ctx.fillRect(0, 0, 512, 132);
        ctx.fillStyle = "#1b6ec2"; ctx.fillRect(148, 0, 364, 132);
        ctx.fillStyle = "#123c5e"; ctx.beginPath(); ctx.arc(74, 66, 42, 0, 7); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.font = "800 22px sans-serif"; ctx.textAlign = "center"; ctx.fillText("YECNC", 74, 73);
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffffff"; ctx.font = "800 33px sans-serif";
        ctx.fillText("TAYAN YUZHUO", 168, 44);
        ctx.font = "700 21px sans-serif";
        ctx.fillText("MACHINERY CO., LTD", 168, 74);
        ctx.fillStyle = "#cfe4f7"; ctx.font = "700 17px sans-serif";
        ctx.fillText("YUZHUO CNC · CK6432-500", 168, 108);
      });
    }

    function makeOptiWordmark() {
      return makeTextTexture(330, 190, (ctx) => {
        ctx.fillStyle = "#141c24";
        ctx.font = "900 72px sans-serif";
        ctx.fillText("OPTI", 6, 54);
        const w = ctx.measureText("OPTI").width;
        ctx.font = "italic 800 72px sans-serif";
        ctx.fillText("mill", 6 + w + 6, 54);
        ctx.fillStyle = "#b02863";
        ctx.fillRect(6 + w + 6, 82, ctx.measureText("mill").width, 9);
        ctx.fillStyle = "#141c24";
        ctx.font = "800 46px sans-serif";
        ctx.fillText("F 80", 6, 130);
      });
    }

    function makeModelText(text, size) {
      return makeTextTexture(512, 96, (ctx) => {
        ctx.fillStyle = "#ffffff";
        ctx.font = `800 ${size || 60}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, 256, 52);
      });
    }

    function box(parent, w, h, d, mat, x, y, z, ry = 0) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (ry) m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function cyl(parent, rt, rb, h, seg, mat, x, y, z, rx = 0, rz = 0) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      if (rz) m.rotation.z = rz;
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    const world = new THREE.Group();
    scene.add(world);

    const machineAnims = [];   // closures (t) => void, avanzadas por el bucle

    // ---------- Losa y líneas de seguridad ----------
    const floorW = 653 * S;
    const floorD = 1262 * S;
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(floorW, 0.16, floorD), M.floor);
    floorMesh.position.set(toX(424.5), -0.08, toZ(641));
    floorMesh.receiveShadow = true;
    world.add(floorMesh);

    for (const pathStr of data.SAFETY_LINES) {
      const nums = pathStr.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
      for (let i = 0; i + 3 < nums.length; i += 2) {
        const x1 = nums[i], y1 = nums[i + 1], x2 = nums[i + 2], y2 = nums[i + 3];
        const dx = (x2 - x1) * S, dz = (y2 - y1) * S;
        const len = Math.hypot(dx, dz) + 0.07;
        const w = Math.abs(dx) >= Math.abs(dz) ? len : 0.08;
        const d = Math.abs(dx) >= Math.abs(dz) ? 0.08 : len;
        box(world, w, 0.018, d, M.safety, toX((x1 + x2) / 2), 0.012, toZ((y1 + y2) / 2));
      }
    }

    // ---------- Arquitectura (muros con zócalo) ----------
    function addWall(x1, y1, x2, y2, h = 2.75) {
      const w = Math.max(0.2, (x2 - x1) * S);
      const d = Math.max(0.2, (y2 - y1) * S);
      const cx = toX((x1 + x2) / 2), cz = toZ((y1 + y2) / 2);
      box(world, w, 0.9, d, M.wallDado, cx, 0.45, cz);
      box(world, w, h - 0.98, d, M.wallUpper, cx, 0.9 + (h - 0.98) / 2, cz);
      box(world, w + 0.02, 0.08, d + 0.02, M.wallCap, cx, h - 0.04, cz);
    }

    addWall(98, 10, 751, 24);
    addWall(98, 1258, 751, 1272);
    addWall(98, 24, 112, 624);
    addWall(98, 843, 112, 1258);
    addWall(98, 624, 147, 657);
    addWall(702, 624, 751, 657);
    box(world, 35 * S, 0.92, 415 * S, M.lightGray, toX(129.5), 0.46, toZ(1050.5));

    function addWindowWall(y1, y2) {
      const d = (y2 - y1) * S;
      const cx = toX(744), cz = toZ((y1 + y2) / 2);
      box(world, 0.28, 0.95, d, M.wallDado, cx, 0.475, cz);
      const glassWall = box(world, 0.08, 1.55, d, M.glass, cx, 1.75, cz);
      glassWall.castShadow = false;   // el cristal deja pasar la luz: proyectan los marcos y montantes
      box(world, 0.28, 0.25, d, M.wallCap, cx, 2.625, cz);
      for (let my = y1; my <= y2; my += 100) {
        box(world, 0.26, 1.6, 0.08, M.wood, cx, 1.75, toZ(my));
      }
      box(world, 0.24, 0.08, d, M.wood, cx, 1.38, cz);
    }
    addWindowWall(24, 624);
    addWindowWall(657, 1258);

    // Puertas dobles del oeste: abatidas hacia AFUERA, perpendiculares a la fachada (pivote en la jamba)
    const leafLen = 2.17;
    function buildDoor(hingeZ, dir, openAngle) {
      const pivot = new THREE.Group();
      pivot.position.set(toX(110), 0, hingeZ);
      pivot.rotation.y = openAngle;
      box(pivot, 0.08, 2.25, leafLen, M.wood, 0, 1.125, (dir * leafLen) / 2);
      cyl(pivot, 0.025, 0.025, 0.3, 10, M.steel, 0.07, 1.02, dir * (leafLen - 0.16));
      cyl(pivot, 0.03, 0.03, 0.16, 10, M.steel, 0.05, 1.125, dir * (leafLen - 0.16), Math.PI / 2);
      world.add(pivot);
    }
    buildDoor(toZ(624), +1, -Math.PI / 2);   // hoja norte, abatida hacia el EXTERIOR (como el plano 2D)
    buildDoor(toZ(843), -1, Math.PI / 2);     // hoja sur, abatida hacia el EXTERIOR (como el plano 2D)

    // ---------- Pizarra larga SOLO en muro sur (detrás de EMCO 1) ----------
    box(world, 9.6, 1.18, 0.07, M.wood, toX(455), 1.92, 12.29);
    box(world, 9.4, 1.04, 0.06, M.whiteMach, toX(455), 1.92, 12.24);
    box(world, 9.4, 0.05, 0.12, M.woodLight, toX(455), 1.36, 12.19);   // bandeja
    cyl(world, 0.018, 0.018, 0.16, 8, M.redBtn, toX(390), 1.40, 12.17, 0, Math.PI / 2);
    cyl(world, 0.018, 0.018, 0.16, 8, M.mebaBlue, toX(520), 1.40, 12.17, 0, Math.PI / 2);

    // ---------- Tablero de control (muro norte, junto a compresora) ----------
    const tabX = toX(563), tabZ = toZ(30);
    box(world, 0.95, 1.25, 0.3, M.lightGray, tabX - 0.35, 1.5, tabZ);
    box(world, 0.25, 0.22, 0.1, M.safety, tabX - 0.35, 1.42, tabZ + 0.17);
    box(world, 0.72, 1.05, 0.16, M.darkSteel, tabX + 0.55, 1.55, -12.28);
    cyl(world, 0.028, 0.028, 0.03, 10, M.lampGreen, tabX - 0.53, 1.79, tabZ + 0.16, Math.PI / 2);
    cyl(world, 0.028, 0.028, 0.03, 10, M.lampAmber, tabX - 0.35, 1.79, tabZ + 0.16, Math.PI / 2);
    cyl(world, 0.028, 0.028, 0.03, 10, M.lampOff, tabX - 0.17, 1.79, tabZ + 0.16, Math.PI / 2);

    // Nombre del tablero eléctrico: misma tipografía que el área de diseño, borde amarillo (no interactivo)
    const tabBadge = makeBadgeSprite("Tablero de control", "#427391", "#fafcfe", "#141c24", 1.34, "#e0b53e");   // mismo tamaño que el área de diseño, borde amarillo
    tabBadge.position.set(tabX + 0.1, 2.52, tabZ + 0.15);
    world.add(tabBadge);


    // ---------- Lavadero ----------
    const sinkX = toX(711.5), sinkZ = toZ(718);
    box(world, 1.0, 0.85, 2.4, M.whiteMach, sinkX, 0.425, sinkZ);
    box(world, 0.78, 0.12, 1.45, M.sinkSteel, sinkX - 0.04, 0.915, sinkZ + 0.2);
    cyl(world, 0.03, 0.03, 0.34, 10, M.steel, sinkX + 0.3, 1.06, sinkZ - 0.25);

    // ---------- Escritorios este (y: 868..976) ----------
    for (const by of [895, 949]) {
      const dx = toX(696), dz = toZ(by);
      box(world, 1.6, 0.07, 1.0, M.woodLight, dx, 0.755, dz);
      box(world, 1.5, 0.72, 0.9, M.darkSteel, dx, 0.36, dz);
      box(world, 0.08, 0.44, 0.54, M.screen, dx + 0.2, 1.0, dz);
      box(world, 0.42, 0.48, 0.42, M.darkSteel, dx - 0.9, 0.24, dz);
    }

    // ---------- 18 pupitres azules mirando al sur (EMCO 1 / pizarra) ----------
    for (const startX of [268, 472]) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const px = toX(startX + c * 58), pz = toZ(996 + r * 56);
          box(world, 0.48, 0.66, 0.48, M.darkSteel, px, 0.33, pz);          // pedestal hasta el suelo
          box(world, 0.5, 0.07, 0.48, M.pupitreBlue, px, 0.695, pz);        // tablero sobre el pedestal
          box(world, 0.5, 0.42, 0.08, M.pupitreBlue, px, 0.76, pz - 0.22);  // respaldo unido al tablero
          box(world, 0.3, 0.05, 0.54, M.woodLight, px - 0.28, 0.72, pz + 0.04);
        }
      }
    }

    const interactiveMeshes = [];
    const stationRings = new Map();

    function registerStation(item, group, ringW, ringD, ringX, ringZ, ringRy = 0) {
      group.traverse((obj) => {
        if (obj.isMesh || obj.isSprite) {
          obj.userData.stationId = item.id;
          interactiveMeshes.push(obj);
        }
      });

      const badge = makeBadgeSprite(item.badge || item.number, "#427391", "#fafcfe", "#141c24", item.id === "16" ? 1.34 : 1);   // área de diseño: mismo tamaño que el tablero, un paso más grande
      if (item.id === "16") {
        // El bbox del área abarca casi todo el salón: el distintivo se queda como ancla de zona, flotando alto
        badge.position.set(toX(item.anchor.cx), 2.6, toZ(item.anchor.cy));
      } else {
        // Centro y techo reales del objeto construido → el distintivo flota ENCIMA, nunca al costado
        const bb = new THREE.Box3().setFromObject(group);
        badge.position.set((bb.min.x + bb.max.x) / 2, bb.max.y + 0.5, (bb.min.z + bb.max.z) / 2);
      }
      badge.userData.stationId = item.id;
      world.add(badge);
      interactiveMeshes.push(badge);

      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(ringW, ringD),
        new THREE.MeshBasicMaterial({ color: 0x427391, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = ringRy;
      ring.position.set(ringX, 0.032, ringZ);
      ring.renderOrder = 2;
      ring.visible = false;
      world.add(ring);

      stationRings.set(item.id, ring);
      world.add(group);
    }

    // Plato de torneado con eje real ('x' o 'z'); la cara y los dientes se ven girar
    function latheChuck(parent, x, y, z, axis) {
      const spin = new THREE.Group();
      spin.position.set(x, y, z);
      if (axis === "z") {
        cyl(spin, 0.13, 0.13, 0.18, 14, M.steel, 0, 0, 0, Math.PI / 2, 0);
        box(spin, 0.2, 0.2, 0.03, M.darkSteel, 0, 0, -0.085);
        box(spin, 0.2, 0.045, 0.05, M.darkSteel, 0, 0.075, -0.1);
        box(spin, 0.045, 0.2, 0.05, M.darkSteel, 0.075, 0, -0.1);
      } else {
        cyl(spin, 0.13, 0.13, 0.18, 14, M.steel, 0, 0, 0, 0, Math.PI / 2);
        box(spin, 0.03, 0.2, 0.2, M.darkSteel, -0.085, 0, 0);
        box(spin, 0.05, 0.045, 0.2, M.darkSteel, -0.1, 0.075, 0);
        box(spin, 0.05, 0.2, 0.045, M.darkSteel, -0.1, 0, 0.075);
      }
      parent.add(spin);
      return spin;
    }

    // ---------- Estaciones ----------
    for (const item of data.STATIONS) {
      const g = new THREE.Group();

      if (item.id === "1") {
        // EMCO Compact 5 (torno, eje largo = X). Plato gira; carro desliza por la bancada.
        // Frente hacia el lado contrario (antes daba a la pared; ahora mira a las carpetas):
        // se construye en un grupo pivote y se voltea 180° alrededor del centro de la máquina.
        const x = toX(235), z = toZ(1210);
        const flip = new THREE.Group();
        flip.position.set(2 * x, 0, 2 * z);   // reflexión respecto al centro (x, z)
        flip.rotation.y = Math.PI;
        g.add(flip);
        const g1 = flip;
        const lx = x + 0.45, lz = z;   // bancada desplazada al OESTE: la máquina ocupa el lado izquierdo
        box(g1, 2.3, 0.74, 1.48, M.wood, x, 0.37, z);
        box(g1, 1.52, 0.03, 0.94, M.emcoYellow, lx + 0.05, 0.752, lz);      // bandeja colectora en el tablero
        box(g1, 1.52, 0.05, 0.03, M.emcoYellow, lx + 0.05, 0.775, lz - 0.465); // borde de la bandeja
        box(g1, 1.52, 0.05, 0.03, M.emcoYellow, lx + 0.05, 0.775, lz + 0.465);
        box(g1, 1.38, 0.09, 0.88, M.emcoYellow, lx, 0.795, lz);            // bancada sobre el tablero
        box(g1, 0.42, 0.42, 0.5, M.emcoYellow, lx - 0.45, 1.05, lz);       // cabezal apoyado en la bancada
        const spin = latheChuck(g1, lx - 0.19, 1.05, lz, "x");
        box(g1, 0.78, 0.12, 0.16, M.emcoYellow, lx + 0.12, 0.9, lz);       // corredera
        box(g1, 0.22, 0.26, 0.28, M.emcoYellow, lx + 0.42, 1.03, lz);      // contrapunto sobre la bancada
        box(g1, 1.32, 0.56, 0.12, M.darkSteel, lx, 1.24, lz - 0.34);       // salpicadero
        box(g1, 0.28, 0.24, 0.14, M.screen, lx - 0.06, 1.28, lz - 0.315);  // pantalla en salpicadero (orgullosa)
        cyl(g1, 0.062, 0.062, 0.025, 12, M.safety, lx - 0.3, 1.32, lz - 0.315, Math.PI / 2); // collarín amarillo
        cyl(g1, 0.04, 0.04, 0.14, 10, M.redBtn, lx - 0.3, 1.32, lz - 0.3, Math.PI / 2);
        const carriage = new THREE.Group();
        box(carriage, 0.26, 0.2, 0.3, M.darkSteel, 0, 0, 0);
        box(carriage, 0.15, 0.09, 0.12, M.steel, 0, 0.145, 0.04);
        carriage.position.set(lx + 0.05, 0.93, lz);
        g1.add(carriage);
        machineAnims.push((t) => {
          spin.rotation.x = t * 2.6;
          carriage.position.x = lx + 0.05 + Math.sin(t * 0.5) * 0.17;
        });
        // Cajón (mueble con cajón) + monitor CRT ENCIMA, al lado ESTE de la máquina — como en la foto de referencia del EMCO
        const vx = x - 0.815;   // va al lado derecho (este), fuera de la bancada
        box(g1, 0.64, 0.75, 0.72, M.wood, vx, 1.13, z);          // apoya en el tablero (top 0.75 > 0.74)
        box(g1, 0.52, 0.44, 0.52, M.darkSteel, vx, 1.735, z);    // CRT sobre el mueble
        box(g1, 0.42, 0.3, 0.04, M.screen, vx, 1.74, z + 0.29);  // cara del CRT (orgullosa)
        registerStation(item, g, 2.7, 1.75, x, z);
      } else if (item.id === "2") {
        // EMCO Compact 5 orientado en Z (eje largo = Z). Plato gira en Z; carro desliza en Z.
        const x = toX(692), z = toZ(1157);
        const lz = toZ(1110);
        box(g, 1.72, 0.74, 3.6, M.wood, x, 0.37, z);
        box(g, 1.32, 0.03, 1.6, M.emcoYellow, x + 0.06, 0.752, lz);        // bandeja colectora
        box(g, 0.03, 0.05, 1.6, M.emcoYellow, x - 0.615, 0.775, lz);
        box(g, 0.03, 0.05, 1.6, M.emcoYellow, x + 0.735, 0.775, lz);
        box(g, 1.2, 0.09, 1.48, M.emcoYellow, x + 0.06, 0.795, lz);
        box(g, 0.42, 0.42, 0.48, M.emcoYellow, x + 0.06, 1.05, lz - 0.45);  // cabezal sobre la bancada
        const spin = latheChuck(g, x + 0.06, 1.05, lz - 0.19, "z");
        box(g, 0.14, 0.56, 1.4, M.darkSteel, x + 0.56, 1.12, lz);           // panel trasero apoyado en bancada
        const carriage = new THREE.Group();
        box(carriage, 0.3, 0.2, 0.26, M.darkSteel, 0, 0, 0);
        box(carriage, 0.12, 0.09, 0.15, M.steel, 0, 0.145, 0);
        carriage.position.set(x + 0.06, 0.93, lz + 0.12);
        g.add(carriage);
        machineAnims.push((t) => {
          spin.rotation.z = t * 2.3;
          carriage.position.z = lz + 0.12 + Math.sin(t * 0.5 + 1) * 0.15;
        });
        box(g, 0.05, 0.3, 0.5, M.screen, x + 0.665, 1.15, lz - 0.2);        // consola CNC sobre el panel
        cyl(g, 0.055, 0.055, 0.02, 10, M.safety, x + 0.645, 1.02, lz + 0.08, 0, Math.PI / 2); // collarín amarillo
        cyl(g, 0.035, 0.035, 0.09, 10, M.redBtn, x + 0.65, 1.02, lz + 0.08, 0, Math.PI / 2);  // seta de emergencia
        registerStation(item, g, 1.9, 3.8, x, z);
      } else if (item.id === "3") {
        // Router 5 ejes (referencia: CNCLab sobremesa — base con perilla, bancada X, mesa traslada,
        // trunnion A + plato C, columna Z alta y husillo vertical sobre el plato; foto real del lab).
        // Orientada mirando al oeste (área de diseño), sobre escritorio como en el laboratorio.
        const x = toX(693), z = toZ(1020);
        box(g, 2.0, 0.74, 1.15, M.wood, x, 0.37, z);                        // escritorio de apoyo
        const inner = new THREE.Group();
        inner.position.set(x, 0, z);
        inner.rotation.y = -Math.PI / 2;                                     // frente al OESTE (diseño)
        g.add(inner);
        // Base/control con perilla y patas de goma
        box(inner, 1.0, 0.2, 0.55, M.lightGray, 0, 0.84, 0);
        for (const fx of [-0.42, 0.42]) {
          for (const fz of [-0.2, 0.2]) {
            cyl(inner, 0.035, 0.035, 0.05, 8, M.darkSteel, fx, 0.7575, fz);
          }
        }
        box(inner, 0.16, 0.1, 0.22, M.darkSteel, 0.78, 0.81, 0.28);           // consola de mando sobre el escritorio
        cyl(inner, 0.016, 0.016, 0.014, 8, M.redBtn, 0.78, 0.845, 0.395, Math.PI / 2);  // emergencia en la consola
        cyl(inner, 0.055, 0.055, 0.05, 12, M.darkSteel, 0, 0.85, 0.28, Math.PI / 2);    // perilla frontal de la base
        box(inner, 0.09, 0.035, 0.02, M.darkSteel, 0.3, 0.83, 0.28);          // interruptor
        // Bancada X (extrusión de aluminio) con ranuras T
        box(inner, 1.45, 0.14, 0.3, M.steelFlat, 0, 1.01, 0.04);
        box(inner, 1.41, 0.014, 0.045, M.darkSteel, 0, 1.082, -0.045);
        box(inner, 1.41, 0.014, 0.045, M.darkSteel, 0, 1.082, 0.125);
        // Mesa traslada en X (flecha X de la cinemática)
        const xSled = new THREE.Group();
        xSled.position.set(0, 1.105, 0.04);
        box(xSled, 0.66, 0.05, 0.37, M.steel, 0, 0, 0);
        box(xSled, 0.66, 0.055, 0.02, M.glass, 0, 0.05, 0.185);               // guarda de acrílico frontal
        // Trunnion A: torres soporte + eje transversal + cuna basculante + plato C
        box(xSled, 0.08, 0.21, 0.24, M.whiteMach, -0.26, 0.13, 0);           // torre A izq. (baja)
        box(xSled, 0.08, 0.31, 0.24, M.whiteMach, 0.26, 0.18, 0);            // torre A der. (alta)
        box(xSled, 0.1, 0.11, 0.1, M.darkSteel, 0.36, 0.19, 0);              // motor del eje A
        cyl(xSled, 0.032, 0.032, 0.6, 10, M.steel, 0, 0.155, 0, 0, Math.PI / 2);   // eje A (horizontal, a lo largo de X)
        const tilt = new THREE.Group();
        tilt.position.set(0, 0.155, 0);
        box(tilt, 0.35, 0.055, 0.115, M.steelFlat, 0, 0, 0);                  // cuna A
        box(tilt, 0.055, 0.15, 0.11, M.steelFlat, -0.155, 0.075, 0);          // mejilla izq.
        box(tilt, 0.055, 0.15, 0.11, M.steelFlat, 0.155, 0.075, 0);           // mejilla der.
        cyl(tilt, 0.042, 0.05, 0.055, 12, M.steel, 0, 0.09, 0);               // cubo del plato
        const spinC = new THREE.Group();                                      // plato C: gira en vertical (Y local post-tilt)
        spinC.position.set(0, 0.135, 0);
        cyl(spinC, 0.085, 0.088, 0.032, 18, M.lightGray, 0, 0, 0);
        cyl(spinC, 0.028, 0.028, 0.036, 12, M.darkSteel, 0, 0.02, 0);
        for (const [bx, bz] of [[-0.055, -0.05], [0.06, -0.048], [0.005, 0.062]]) {
          cyl(spinC, 0.008, 0.008, 0.012, 6, M.darkSteel, bx, 0.019, bz);
        }
        tilt.add(spinC);
        xSled.add(tilt);
        inner.add(xSled);
        // Cadena porta-cables descendiendo por el lateral
        for (let i = 0; i < 4; i++) {
          box(inner, 0.07, 0.055, 0.09, M.darkSteel, 0.62 + i * 0.045, 1.02 - i * 0.075, 0.15);
        }
        // Columna Z trasera + brazo sobre el plato + husillo vertical
        box(inner, 0.32, 0.74, 0.19, M.whiteMach, 0, 1.33, -0.235);           // columna (0.96..1.70)
        box(inner, 0.34, 0.05, 0.2, M.lightGray, 0, 0.965, -0.235);           // zócalo de la columna
        box(inner, 0.24, 0.15, 0.38, M.whiteMach, 0, 1.6, -0.11);             // brazo Z (hasta sobre el plato)
        const zHead = new THREE.Group();
        zHead.position.set(0, 0, 0.045);
        const mTorno = cyl(zHead, 0.058, 0.058, 0.13, 14, M.darkSteel, 0, 1.74, 0);    // motor negro (sobre el brazo)
        cyl(zHead, 0.045, 0.049, 0.2, 12, M.steelFlat, 0, 1.55, 0);                    // cuerpo del husillo
        cyl(zHead, 0.016, 0.026, 0.055, 8, M.darkSteel, 0, 1.4575, 0);                  // nariz (sobre el plato C)
        inner.add(zHead);
        const torusGeo = new THREE.TorusGeometry(0.07, 0.013, 6, 12, Math.PI);
        const hoseL = new THREE.Mesh(torusGeo, M.whiteMach);
        hoseL.position.set(-0.075, 1.63, -0.045);
        hoseL.rotation.x = Math.PI / 2;
        hoseL.rotation.z = Math.PI / 2;
        hoseL.castShadow = true;
        inner.add(hoseL);
        const hoseR = new THREE.Mesh(torusGeo, M.whiteMach);
        hoseR.position.set(0.075, 1.63, -0.045);
        hoseR.rotation.x = Math.PI / 2;
        hoseR.rotation.z = Math.PI / 2;
        hoseR.castShadow = true;
        inner.add(hoseR);
        machineAnims.push((t) => {
          tilt.rotation.x = Math.sin(t * 0.42) * 0.3;                         // eje A: basculante
          spinC.rotation.y = t * 0.9;                                         // eje C: giro del plato
          xSled.position.x = Math.sin(t * 0.5) * 0.085;                       // eje X: recorrido de la mesa
          zHead.position.y = Math.sin(t * 1.1 + 0.5) * 0.032;                 // eje Z: avance vertical
          mTorno.rotation.y = t * 6;
        });
        registerStation(item, g, 2.1, 1.3, x, z, -Math.PI / 2);
      } else if (item.id === "4") {
        // Router 4 ejes (referencia CNCEST real del laboratorio, foto: gantry de sobremesa sobre escritorio,
        // mesa de aluminio con ranuras T, eje A rotativo entre cabezal y contrapunto, husillo Z vertical).
        // Mirando al oeste (área de diseño). Pórtico recorre X, husillo avanza en Z, plato A gira la pieza.
        const x = toX(699), z = toZ(824);
        box(g, 1.75, 0.74, 1.15, M.wood, x, 0.37, z);                        // escritorio de apoyo
        const inner = new THREE.Group();
        inner.position.set(x, 0, z);
        inner.rotation.y = -Math.PI / 2;                                     // frente al OESTE (diseño)
        g.add(inner);
        // Base/gabinete de la CNCEST (con dos botones frontales)
        box(inner, 1.28, 0.34, 0.98, M.lightGray, 0, 0.91, 0);
        cyl(inner, 0.028, 0.028, 0.02, 10, M.darkSteel, -0.18, 0.86, 0.495, Math.PI / 2);
        cyl(inner, 0.028, 0.028, 0.02, 10, M.redBtn, 0.18, 0.86, 0.495, Math.PI / 2);
        box(inner, 0.5, 0.035, 0.02, M.steelFlat, 0, 1.045, 0.495);           // línea de tapa
        // Mesa de aluminio con ranuras T
        box(inner, 1.2, 0.1, 0.88, M.steelFlat, 0, 1.13, 0);
        for (const off of [-0.28, -0.09, 0.09, 0.28]) {
          box(inner, 1.16, 0.012, 0.035, M.darkSteel, 0, 1.183, off);
        }
        // Eje A entre centros (cabezal con plato + contrapunto)
        box(inner, 0.17, 0.2, 0.18, M.darkSteel, -0.35, 1.285, 0);            // cabezal
        box(inner, 0.09, 0.11, 0.09, M.darkSteel, -0.35, 1.3, -0.15);         // motor del eje A (atrás)
        box(inner, 0.13, 0.17, 0.15, M.lightGray, 0.37, 1.27, 0);             // contrapunto
        cyl(inner, 0.001, 0.032, 0.07, 10, M.steel, 0.285, 1.29, 0, 0, Math.PI / 2);  // punto de contrapunto
        const spin = new THREE.Group();                                      // gira sobre el eje X (de la pieza)
        spin.position.set(-0.245, 1.29, 0);
        cyl(spin, 0.07, 0.07, 0.05, 14, M.steel, 0, 0, 0, 0, Math.PI / 2);    // plato portapiezas
        cyl(spin, 0.046, 0.046, 0.42, 14, M.steelFlat, 0.145, 0, 0, 0, Math.PI / 2);  // pieza en centros
        inner.add(spin);
        box(inner, 0.9, 0.025, 0.06, M.darkSteel, 0.03, 1.195, -0.21);        // riel del eje A
        box(inner, 0.9, 0.025, 0.06, M.darkSteel, 0.03, 1.195, 0.21);
        // Pórtico móvil en X (columnas + viga + servo lateral)
        const gantry = new THREE.Group();
        gantry.position.set(0, 0, 0);
        box(gantry, 0.15, 0.48, 0.52, M.lightGray, -0.5, 1.43, 0);            // columna N
        box(gantry, 0.15, 0.48, 0.52, M.lightGray, 0.5, 1.43, 0);             // columna S
        box(gantry, 1.28, 0.18, 0.3, M.lightGray, 0, 1.76, 0);                // viga del pórtico
        box(gantry, 0.13, 0.12, 0.19, M.darkSteel, 0.67, 1.76, 0);            // servo X (extremo)
        // Carro Y a lo largo de la viga + husillo Z vertical
        const yCarriage = new THREE.Group();
        yCarriage.position.set(0, 1.76, 0.18);
        box(yCarriage, 0.21, 0.16, 0.07, M.lightGray, 0, -0.06, 0);           // carro sobre la cara de la viga
        const zHead = new THREE.Group();
        zHead.position.set(0, 0, 0);
        cyl(zHead, 0.053, 0.053, 0.035, 14, M.safety, 0, -0.16, 0);           // collarín latón del motor
        const spindle = cyl(zHead, 0.047, 0.05, 0.17, 14, M.steelFlat, 0, -0.275, 0);  // cuerpo del husillo
        cyl(zHead, 0.012, 0.028, 0.055, 8, M.darkSteel, 0, -0.385, 0);        // nariz / fresa (sobre la pieza)
        yCarriage.add(zHead);
        gantry.add(yCarriage);
        inner.add(gantry);
        // Cadena porta-cables cayendo por el lateral derecho
        for (let i = 0; i < 5; i++) {
          box(inner, 0.085, 0.06, 0.1, M.darkSteel, 0.64, 1.62 - i * 0.16, 0.24 - i * 0.02);
        }
        machineAnims.push((t) => {
          gantry.position.x = Math.sin(t * 0.4) * 0.09;                      // eje X: recorrido del pórtico
          yCarriage.position.x = Math.sin(t * 0.62 + 1.1) * 0.14;            // eje Y: carro a lo largo de la viga
          zHead.position.y = Math.sin(t * 1.15 + 0.6) * 0.028;               // eje Z: avance vertical
          spindle.rotation.y = t * 6;
          spin.rotation.x = t * 1.2;                                          // eje A: giro de la pieza
        });
        registerStation(item, g, 1.95, 1.3, x, z, -Math.PI / 2);
      } else if (item.id === "5") {
        // Torno CNC 210 (según cnc-210.webp): bancada de dos alturas, cabezal y pantalla EMBEBIDOS a la izquierda,
        // compuerta corredera acristalada CENTRADA con bisel y tirador, panel de techo en el alero, zócalo doble.
        const x = toX(241.5), z = toZ(472);
        const blueChip = new THREE.MeshStandardMaterial({ color: 0x2b36ae, roughness: 0.45, metalness: 0.2 });
        box(g, 2.34, 0.22, 1.52, M.darkPanel, x, 0.11, z);                     // plinto negro
        box(g, 2.06, 0.92, 1.32, M.darkPanel, x, 0.68, z);                     // base negra (según cnc-210.webp)
        box(g, 0.72, 0.56, 0.05, M.lightGray, x - 0.56, 0.62, z + 0.685);      // puerta base izq.
        box(g, 0.56, 0.56, 0.05, M.lightGray, x + 0.36, 0.62, z + 0.685);      // puerta base der.
        for (const dy of [0.48, 0.63, 0.78]) {
          box(g, 0.6, 0.016, 0.012, M.darkSteel, x - 0.56, dy, z + 0.713);     // separadores de cajones
        }
        cyl(g, 0.018, 0.018, 0.14, 8, M.sinkSteel, x - 0.24, 0.62, z + 0.715); // tirador izq.
        cyl(g, 0.018, 0.018, 0.14, 8, M.sinkSteel, x + 0.06, 0.62, z + 0.715); // tirador der.
        for (const fz of [-0.04, 0.13]) {
          box(g, 0.28, 0.09, 0.02, M.darkSteel, x - 0.62, 0.36 + fz, z + 0.685);      // bisagras izq.
          box(g, 0.28, 0.09, 0.02, M.darkSteel, x + 0.48, 0.36 + fz, z + 0.685);      // bisagras der.
        }
        for (const ez of [-0.45, 0.45]) {
          box(g, 0.05, 0.6, 0.3, M.darkSteel, x + 1.045, 0.66, z + ez);        // pestillos del costado
        }
        // cuerpo principal (techo 2.0; todo superior queda dentro de la altura de la nave)
        box(g, 2.34, 0.82, 1.52, M.lightGray, x, 1.55, z);                     // cuerpo superior
        box(g, 2.34, 0.14, 1.62, M.lightGray, x, 2.0, z);                      // techo
        box(g, 2.2, 0.3, 0.62, M.greyMid, x - 0.04, 1.97, z + 0.36, 0.045);    // panel de techo (leve giro, reflejo del alero)
        // panel de mando EMBEBIDO a la izquierda (consola)
        box(g, 0.5, 0.7, 0.1, M.lightGray, x - 0.83, 1.53, z + 0.72);
        textPlane(g, makeCncPanelTexture("210"), 0.44, 0.62, x - 0.83, 1.54, z + 0.782);
        // placa láser + adhesivos pequeños bajo el mando
        textPlane(g, makeQrTexture(), 0.085, 0.085, x - 0.6, 1.27, z + 0.782);
        textPlane(g, makeWarningTexture("CNC"), 0.13, 0.078, x - 0.84, 1.27, z + 0.782);
        // compuerta corredera acristalada CENTRADA con bisel claro
        box(g, 1.06, 0.88, 0.05, M.greyMid, x + 0.28, 1.5, z + 0.745);         // bisel
        box(g, 0.96, 0.78, 0.045, M.glassDark, x + 0.28, 1.5, z + 0.755);      // cristal esfumado
        const glow5 = makeGlow();
        box(g, 0.78, 0.6, 0.02, glow5, x + 0.28, 1.5, z + 0.755);              // reflejo del interior
        box(g, 0.34, 0.03, 0.03, M.steelFlat, x + 0.28, 1.12, z + 0.775);      // tirador de la compuerta
        // interior visible: plato, torreta y contrapunto en silueta clara
        latheChuck(g, x - 0.04, 1.4, z + 0.6, "x");
        box(g, 0.2, 0.16, 0.06, M.steelFlat, x + 0.42, 1.3, z + 0.62);         // torreta
        // CHASIS: logo vertical CNC + tira de avisos en el costado derecho
        textPlane(g, makeVerticalBrand("CNC210", "#3a4048", null), 0.1, 0.62, x + 1.18, 1.55, z - 0.25, Math.PI / 2);
        textPlane(g, makeWarningTexture("ATENCIÓN"), 0.085, 0.052, x + 1.18, 1.22, z + 0.28, Math.PI / 2);
        machineAnims.push((t) => {
          glow5.emissiveIntensity = 0.42 + 0.16 * (0.5 + 0.5 * Math.sin(t * 2.6));
        });
        registerStation(item, g, 2.5, 2.1, x, z);

      } else if (item.id === "6") {
        // CK6432-500 (según webp/foto): base naval, hueco abierto enmarcado en naranja,
        // consola roja a la izquierda, puertas blancas, placa YECNC y logo "CK6432-500".
        const x = toX(566), z = toZ(456), ry = (-29 * Math.PI) / 180;
        const inner = new THREE.Group();
        inner.position.set(x, 0, z);
        inner.rotation.y = ry;
        // Base naval con dos pies y lecho inferior (zócalo)
        box(inner, 2.72, 0.56, 1.22, M.ckNavy, 0, 0.28, 0);
        box(inner, 0.54, 0.34, 0.06, M.darkSteel, -0.76, 0.17, 0.615);          // hueco/zócalo izq.
        box(inner, 0.54, 0.34, 0.06, M.darkSteel, 0.76, 0.17, 0.615);           // hueco/zócalo der.
        // Cuerpo superior: columnas laterales + dintel + techo
        box(inner, 0.88, 1.38, 1.28, M.whiteMach, -0.98, 1.31, 0);             // columna/cabezal izq. (tras consola)
        box(inner, 0.66, 1.38, 1.28, M.whiteMach, 1.09, 1.31, 0);              // columna/puerta der.
        box(inner, 2.72, 0.19, 1.28, M.whiteMach, 0, 2.09, 0);                 // techo
        box(inner, 0.98, 0.14, 1.26, M.whiteMach, -0.99, 2.25, -0.02);         // capó izq.
        box(inner, 1.18, 0.14, 1.26, M.whiteMach, 0.92, 2.25, -0.02);          // capó der.
        // Texturas del modelo
        const brandTex = makeModelText("CK6432-500", 64);
        const yecncTex = makeTextTexture(300, 190, (ctx) => {
          ctx.fillStyle = "#571b10"; ctx.fillRect(0, 0, 300, 190);
          ctx.fillStyle = "#f1f4f7";
          ctx.font = "900 60px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("YECNC", 150, 86);
          ctx.font = "700 22px sans-serif"; ctx.fillText("TAYAN YUZHUO", 150, 132);
        });
        const plateTex = makePlateTexture();
        const stripeTex = makeStripeTexture();
        const bandTex = makeTextTexture(640, 96, (ctx) => {
          ctx.fillStyle = "#d34b2a"; ctx.fillRect(0, 0, 640, 96);
          ctx.fillStyle = "#fff4e8";
          ctx.font = "800 56px sans-serif"; ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText("CK6432-500", 628, 52);
        });
        // Marco naranja del hueco + zócalo/contraste
        box(inner, 0.15, 1.12, 0.14, M.ckOrange, -0.485, 1.34, 0.66);          // jamba naranja izq.
        box(inner, 0.15, 1.12, 0.14, M.ckOrange, 0.735, 1.34, 0.66);           // jamba naranja der.
        box(inner, 1.38, 0.2, 0.14, M.ckOrange, 0.125, 1.99, 0.66);            // dintel naranja
        box(inner, 1.38, 0.17, 0.14, M.ckOrange, 0.125, 0.685, 0.66);          // zócalo del hueco
        textPlane(inner, bandTex, 1.3, 0.16, 0.12, 0.71, 0.745);               // "CK6432-500"
        // Hueco oscuro + techo/suelo interiores
        box(inner, 1.38, 1.28, 0.16, M.darkSteel, 0.125, 1.34, 0.52);         // fondo del hueco
        box(inner, 1.38, 0.06, 1.08, M.darkSteel, 0.125, 0.775, 0.1);          // bancada/suelo interior
        box(inner, 1.38, 0.05, 1.08, M.darkSteel, 0.125, 1.915, 0.1);          // techo interior
        // Interior visible: plato, torreta, herramienta, lubricación (2 mangueras azules)
        const glow6 = makeGlow();
        const chuck6 = latheChuck(inner, -0.38, 1.32, 0.42, "x");
        chuck6.rotation.z = Math.PI;
        box(inner, 0.28, 0.22, 0.16, M.steelFlat, 0.42, 1.17, 0.42);           // torreta portaherramientas
        cyl(inner, 0.024, 0.024, 0.16, 8, M.steel, 0.35, 1.1, 0.5, 0, Math.PI / 2);   // herramienta
        const coolantMat = new THREE.MeshStandardMaterial({ color: 0x1f6feb, roughness: 0.32 });
        cyl(inner, 0.018, 0.018, 0.34, 8, coolantMat, -0.18, 1.56, 0.47, 0.85, 0.18); // manguera azul izq.
        cyl(inner, 0.018, 0.018, 0.34, 8, coolantMat, 0.12, 1.56, 0.47, 0.85, -0.18); // manguera azul der.
        box(inner, 0.62, 0.026, 0.03, glow6, 0.125, 1.75, 0.43);               // luz de trabajo interior
        // PUERTA DERECHA: placa blanca, borde naranja, tirador oscuro, hazard diagonal
        box(inner, 0.6, 1.02, 0.05, M.whiteMach, 1.1, 1.34, 0.69);             // puerta derecha (orgullosa)
        textPlane(inner, stripeTex, 0.12, 0.78, 0.75, 1.3, 0.735);             // banda diagonal en el canto
        box(inner, 0.035, 0.34, 0.05, M.darkSteel, 1.37, 1.3, 0.725);          // tirador vertical
        // Costado derecho: 2 ventiladores negros con centro plata + cerradura
        for (const fy of [1.56, 1.22]) {
          cyl(inner, 0.105, 0.105, 0.035, 14, M.darkSteel, 1.415, fy, -0.18, 0, Math.PI / 2);
          cyl(inner, 0.035, 0.035, 0.045, 10, M.sinkSteel, 1.43, fy, -0.18, 0, Math.PI / 2);
        }
        box(inner, 0.025, 0.09, 0.09, M.darkSteel, 1.42, 0.95, 0.32);          // cerradura/pestillo
        // CONSOLA ROJA A LA IZQUIERDA (parecida al foto/webp): pantalla + teclado + seta
        box(inner, 0.76, 1.18, 0.07, M.ckOrange, -0.9, 1.3, 0.71);             // carcasa roja
        box(inner, 0.63, 0.72, 0.05, M.darkPanel, -0.9, 1.62, 0.76);           // panel oscuro
        textPlane(inner, makeCncPanelTexture("ck"), 0.56, 0.42, -0.9, 1.66, 0.798);
        box(inner, 0.53, 0.3, 0.02, M.cubbyRed, -0.9, 1.12, 0.745);            // cubículo inferior
        box(inner, 0.46, 0.11, 0.03, M.whiteMach, -0.9, 0.88, 0.75);           // faldón blanco
        textPlane(inner, yecncTex, 0.19, 0.12, -0.9, 1.12, 0.768);             // placa YECNC
        // Placa del fabricante en la base naval
        textPlane(inner, plateTex, 0.72, 0.19, 0.0, 0.34, 0.622);              // TAYAN YUZHUO
        machineAnims.push((t) => {
          glow6.emissiveIntensity = 0.45 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2.2 + 1.7));
          chuck6.rotation.x = t * 2.1;                                        // el plato gira en el hueco
        });
        g.add(inner);
        registerStation(item, g, 3.9, 2.4, x, z, ry);

      } else if (item.id === "7") {
        // TQ MA9057 (didáctico): consola lateral encendida; carro visible no existe → sin movimiento falso.
        const x = toX(275), z = toZ(302);
        const screen7 = makeGlow();
        box(g, 2.38, 0.76, 1.18, M.steel, toX(232), 0.38, z);
        box(g, 0.56, 0.8, 1.2, M.mebaBlue, toX(185), 1.17, z);                // cabezal sobre la bancada
        box(g, 1.78, 0.76, 1.18, M.lightGray, toX(246), 1.14, z);             // cuerpo apoyado
        // Consola de operación (según foto: monitor externo + teclado + colgante jog)
        box(g, 0.34, 0.78, 0.5, M.darkSteel, toX(201) - 0.1, 0.39, toZ(302));  // pie de la consola
        box(g, 0.08, 0.5, 0.09, M.darkSteel, toX(201) - 0.13, 1.03, toZ(302)); // poste
        box(g, 0.07, 0.48, 0.8, M.darkSteel, toX(201) - 0.24, 1.36, toZ(302)); // carcasa del monitor
        box(g, 0.022, 0.36, 0.68, screen7, toX(201) - 0.28, 1.36, toZ(302));   // pantalla mirando al oeste
        box(g, 0.32, 0.035, 0.62, M.darkSteel, toX(201) - 0.34, 1.07, toZ(302));// repisa para teclado
        box(g, 0.16, 0.04, 0.44, M.steelFlat, toX(201) - 0.36, 1.11, toZ(302));// teclado
        box(g, 0.08, 0.1, 0.14, M.darkSteel, toX(201) - 0.37, 1.14, toZ(302) + 0.38);  // colgante jog
        cyl(g, 0.022, 0.022, 0.035, 10, M.redBtn, toX(201) - 0.37, 1.195, toZ(302) + 0.4);
        cyl(g, 0.017, 0.017, 0.035, 10, M.lampGreen, toX(201) - 0.37, 1.195, toZ(302) + 0.33);
        machineAnims.push((t) => {
          screen7.emissiveIntensity = 0.35 + 0.2 * (0.5 + 0.5 * Math.sin(t * 3.1 + 0.8));
        });
        registerStation(item, g, 4.3, 1.75, x, z);
      } else if (item.id === "8") {
        // OPTIMILL F80 (según ópticas/foto): zócalo negro, cuerpo blanco, ventana izq.,
        // puerta doble negra con tiradores verticales + franja inox, OPTImill F80 + franja magenta,
        // pendant de cable rizado ABAJO, junto al tablero de control; ATC en el techo.
        const x = toX(570), z = toZ(218), ry = (-37 * Math.PI) / 180;
        const inner = new THREE.Group();
        inner.position.set(x, 0, z);
        inner.rotation.y = ry;
        // Zócalo negro + cuerpo blanco (top 2.52)
        box(inner, 3.62, 0.5, 1.9, M.darkSteel, 0, 0.25, 0);
        box(inner, 4.0, 2.02, 1.85, M.whiteMach, -0.06, 1.51, 0);
        // ---- Columna izquierda: ventana, logo y franja magenta
        box(inner, 0.95, 1.56, 0.05, M.whiteMach, -1.55, 1.47, 0.94);        // frente (mismo color, orgulloso)
        box(inner, 0.72, 0.7, 0.05, M.greyMid, -1.56, 1.72, 0.985);           // marco de la ventana
        box(inner, 0.6, 0.58, 0.04, M.glassDark, -1.56, 1.72, 0.995);         // ventana
        textPlane(inner, makeOptiWordmark(), 0.8, 0.47, -1.56, 1.08, 1.005);  // OPTImill F 80
        textPlane(inner, makeQrTexture(), 0.07, 0.07, -1.86, 1.36, 1.005);    // QR
        box(inner, 0.085, 1.34, 0.02, M.optiMagenta, -1.04, 1.42, 0.978);     // franja magenta
        // ---- Puerta doble negra central con ventanal y tiradores
        const glow8 = makeGlow();
        box(inner, 1.5, 1.34, 0.055, M.darkPanel, 0.18, 1.46, 0.945);         // marco de la puerta doble
        box(inner, 0.62, 1.18, 0.05, M.glassDark, -0.16, 1.46, 0.965);        // hoja izq. (cristal)
        box(inner, 0.62, 1.18, 0.05, M.glassDark, 0.54, 1.46, 0.965);         // hoja der. (cristal)
        box(inner, 1.16, 0.98, 0.03, glow8, 0.19, 1.46, 0.93);                // interior iluminado tras el cristal
        box(inner, 0.05, 1.34, 0.045, M.darkSteel, 0.18, 1.46, 0.975);        // montante central
        cyl(inner, 0.016, 0.016, 0.46, 8, M.brushedSteel, -0.02, 1.44, 1.0);  // tirador izq. vertical
        cyl(inner, 0.016, 0.016, 0.46, 8, M.brushedSteel, 0.38, 1.44, 1.0);   // tirador der. vertical
        box(inner, 1.5, 0.32, 0.06, M.brushedSteel, 0.18, 0.79, 0.955);       // franja inox del faldón
        // Husillo visible a través del cristal
        const millHead = new THREE.Group();
        millHead.position.set(0.18, 0, 0);
        box(millHead, 0.3, 0.3, 0.18, M.lightGray, 0, 1.6, 0.7);              // cabezal
        const nose = cyl(millHead, 0.075, 0.05, 0.22, 12, M.steelFlat, 0, 1.37, 0.7);
        cyl(millHead, 0.026, 0.026, 0.08, 8, M.steel, 0, 1.25, 0.7);          // herramienta
        inner.add(millHead);
        // ---- Control integrado a la derecha (pantalla + teclado + seta)
        box(inner, 0.68, 0.62, 0.09, M.darkPanel, 1.3, 1.68, 0.94);           // carcasa del mando
        textPlane(inner, makeCncPanelTexture("f80"), 0.6, 0.35, 1.3, 1.68, 0.997);
        // ---- Mando manual (colgante con cable rizado) ABAJO, junto al tablero de control
        const cordGeo = new THREE.TorusGeometry(0.038, 0.012, 8, 14);
        for (let i = 0; i < 6; i++) {
          const ring = new THREE.Mesh(cordGeo, M.darkSteel);
          ring.rotation.x = Math.PI / 2;                                      // espiras horizontales, como cordón telefónico
          ring.position.set(1.32, 1.3 - i * 0.055, 0.99);
          inner.add(ring);
        }
        box(inner, 0.16, 0.22, 0.09, M.darkSteel, 1.32, 0.9, 0.99);            // cuerpo del colgante
        textPlane(inner, makePendantScreenTexture(), 0.12, 0.068, 1.32, 0.94, 1.047);  // mini pantalla
        cyl(inner, 0.028, 0.028, 0.018, 10, M.safety, 1.26, 0.84, 1.047, Math.PI / 2);  // collarín
        cyl(inner, 0.018, 0.018, 0.045, 10, M.redBtn, 1.26, 0.84, 1.057, Math.PI / 2);  // seta del colgante
        cyl(inner, 0.02, 0.02, 0.02, 10, M.sinkSteel, 1.42, 0.84, 1.047, Math.PI / 2);  // rueda pulso manual
        // Pistola sopladora colgada
        cyl(inner, 0.012, 0.012, 0.5, 6, M.darkSteel, 1.72, 1.42, 0.62, 0.35, 0.35);
        box(inner, 0.03, 0.1, 0.03, M.darkSteel, 1.52, 1.17, 0.68);
        // ---- ATC en el techo
        box(inner, 1.05, 0.3, 0.74, M.whiteMach, 0.25, 2.66, -0.05);
        box(inner, 0.4, 0.14, 0.4, M.darkSteel, 0.25, 2.88, -0.05);
        machineAnims.push((t) => {
          millHead.position.y = Math.sin(t * 0.9) * 0.055;                    // avance Z real
          nose.rotation.y = t * 5;
          glow8.emissiveIntensity = 0.45 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2.4 + 4.2));
        });
        g.add(inner);
        registerStation(item, g, 4.35, 3.05, x, z, ry);

      } else if (item.id === "9") {
        // OPTITURN TH360 (torno abierto): plato gira en X; carro portaherramientas desliza en X.
        const x = toX(274), z = toZ(125);
        box(g, 3.7, 0.82, 1.35, M.darkSteel, x, 0.41, z);
        for (let i = 0; i < 3; i++) {                                      // cajones del gabinete (referencia)
          box(g, 0.78, 0.018, 0.02, M.steelFlat, x - 1.1, 0.3 + i * 0.17, z + 0.685);
          cyl(g, 0.012, 0.012, 0.15, 6, M.sinkSteel, x - 1.1, 0.36 + i * 0.17, z + 0.69, 0, Math.PI / 2);
        }
        box(g, 0.82, 0.65, 1.37, M.whiteMach, x - 1.35, 0.42, z);          // bancada izquierda
        box(g, 3.72, 0.1, 1.38, M.optiMagenta, x, 0.87, z);                 // cubierta (orgullosa)
        box(g, 0.82, 0.68, 0.95, M.whiteMach, x - 1.32, 1.255, z);          // cabezal sobre su bancada
        const spin = latheChuck(g, x - 0.82, 1.24, z, "x");
        const carriage = new THREE.Group();
        box(carriage, 0.34, 0.14, 0.46, M.darkSteel, 0, 0, 0);              // carro sobre la bancada
        box(carriage, 0.18, 0.22, 0.22, M.optiMagenta, 0, 0.17, 0);         // portaherramientas
        carriage.position.set(x + 0.4, 0.985, z);
        g.add(carriage);
        machineAnims.push((t) => {
          spin.rotation.x = t * 2.3;
          carriage.position.x = x + 0.4 + Math.sin(t * 0.48 + 0.5) * 0.24;
        });
        box(g, 0.42, 0.4, 0.44, M.whiteMach, x + 1.28, 1.115, z);           // contrapunto sobre la bancada
        // Protector de viruta: 2 postes + cristal templado en plano vertical
        for (const px of [x - 0.72, x + 0.52]) {
          box(g, 0.05, 0.5, 0.05, M.steel, px, 1.16, z + 0.5);
        }
        box(g, 1.3, 0.45, 0.04, M.glass, x - 0.1, 1.45, z + 0.5);
        // Brazo DRO (display digital) en alto sobre el protector, como en la foto
        cyl(g, 0.024, 0.024, 1.16, 8, M.steel, x + 0.42, 1.45, z - 0.3);      // poste del brazo DRO (desde la bancada)
        box(g, 0.05, 0.05, 0.72, M.steel, x + 0.42, 2.04, z + 0.05);
        box(g, 0.32, 0.18, 0.1, M.whiteMach, x + 0.42, 1.97, z + 0.4);
        box(g, 0.22, 0.035, 0.012, M.lampGreen, x + 0.42, 1.98, z + 0.455);   // línea de lectura del DRO
        // Manguera de refrigerante articulada hacia la zona de corte
        cyl(g, 0.017, 0.017, 0.14, 6, M.mebaBlue, x + 0.28, 1.32, z + 0.28, 0.75);
        cyl(g, 0.017, 0.017, 0.12, 6, M.mebaBlue, x + 0.24, 1.24, z + 0.36, 1.15);
        cyl(g, 0.02, 0.014, 0.06, 6, M.mebaBlue, x + 0.21, 1.17, z + 0.41, 1.15);
        registerStation(item, g, 4.15, 1.95, x, z);
      } else if (item.id === "16") {
        // Cómputo: CAD/CAM encendido (pantallas laten), divisores apoyados en el mostrador.
        for (const bx of [272, 456]) {
          for (let row = 0; row < 4; row++) {
            const cy = 642.5 + row * 91;
            const dx = toX(bx + 73), dz = toZ(cy);
            box(g, 2.0, 0.72, 1.76, M.deskSlate, dx, 0.36, dz);
            for (const sgn of [-1, 1]) {
              box(g, 0.06, 0.4, 0.56, M.screen, dx + sgn * 0.28, 0.94, dz);
              box(g, 0.22, 0.04, 0.54, M.darkSteel, dx + sgn * 0.68, 0.745, dz);
              box(g, 0.4, 0.44, 0.42, M.darkSteel, dx + sgn * 1.22, 0.22, dz);
            }
          }
        }
        registerStation(item, g, 6.8, 7.45, toX(437), toZ(779));
      } else if (item.id === "compresora") {
        // MEBA vertical: pie en el suelo, ventilador del motor girando (X), joya de marcha verde.
        const tx = toX(646), tz = toZ(71);
        for (const sx of [-1, 1]) {                                         // patas anguladas (referencia)
          for (const sz of [-1, 1]) {
            const foot = box(g, 0.34, 0.34, 0.07, M.mebaBlue, tx + sx * 0.37, 0.16, tz + sz * 0.37, 0);
            foot.rotation.z = sx * 0.42;                                     // apertura hacia afuera
          }
        }
        cyl(g, 0.54, 0.56, 1.95, 20, M.mebaBlue, tx, 0.99, tz);              // tanque vertical al suelo
        cyl(g, 0.55, 0.5, 0.18, 20, M.mebaBlue, tx, 2.02, tz);
        box(g, 1.1, 0.12, 0.78, M.mebaBlue, tx + 0.3, 2.14, tz);             // placa
        cyl(g, 0.26, 0.26, 0.48, 14, M.mebaBlue, tx - 0.1, 2.44, tz, 0, Math.PI / 2);   // motor
        cyl(g, 0.09, 0.09, 0.03, 12, M.darkSteel, tx - 0.345, 2.44, tz, 0, Math.PI / 2); // tapa del ventilador del motor
        cyl(g, 0.2, 0.2, 0.44, 12, M.darkSteel, tx + 0.6, 2.44, tz);                     // bomba
        const fan = new THREE.Group();
        fan.position.set(tx + 0.88, 2.44, tz);
        for (let i = 0; i < 4; i++) {
          const blade = box(fan, 0.02, 0.34, 0.09, M.steel, 0, 0, 0);
          blade.rotation.x = (i * Math.PI) / 4;
        }
        cyl(fan, 0.06, 0.06, 0.06, 10, M.darkSteel, 0, 0, 0, 0, Math.PI / 2);
        g.add(fan);
        cyl(g, 0.035, 0.045, 0.07, 10, M.lampGreen, tx - 0.1, 2.72, tz);     // joya de marcha
        const hoseArc = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 6, 14, Math.PI), M.darkSteel);
        hoseArc.position.set(tx + 0.42, 1.62, tz + 0.3);                      // manguera colgando del placa
        hoseArc.rotation.y = Math.PI / 4;
        hoseArc.rotation.z = Math.PI;
        hoseArc.castShadow = true;
        g.add(hoseArc);
        machineAnims.push((t) => {
          fan.rotation.x = t * 7.5;
        });
        registerStation(item, g, 2.4, 1.3, toX(674), toZ(71));
      }
    }

    // ---------- Personas con EPP (sin casco) ----------
    function createWorker(hairMat, apron = false, muffs = true) {
      const root = new THREE.Group();

      function makeLeg(sideX) {
        const hip = new THREE.Group();
        hip.position.set(sideX, 0.84, 0);
        box(hip, 0.16, 0.72, 0.17, M.jeanPants, 0, -0.36, 0);
        box(hip, 0.17, 0.1, 0.24, M.bootLeather, 0, -0.78, 0.03);
        box(hip, 0.175, 0.075, 0.09, M.steelToe, 0, -0.79, 0.14);
        return hip;
      }

      function makeArm(sideX) {
        const sh = new THREE.Group();
        sh.position.set(sideX, 1.4, 0);
        box(sh, 0.13, 0.52, 0.14, M.jeanShirt, 0, -0.24, 0);
        box(sh, 0.1, 0.11, 0.11, M.skin, 0, -0.53, 0);
        return sh;
      }

      const legL = makeLeg(-0.11);
      const legR = makeLeg(0.11);
      const armL = makeArm(-0.27);
      const armR = makeArm(0.27);
      root.add(legL, legR, armL, armR);

      box(root, 0.42, 0.62, 0.24, M.jeanShirt, 0, 1.15, 0);
      box(root, 0.43, 0.06, 0.25, M.darkSteel, 0, 0.85, 0);
      if (apron) {
        // Mandil de LABORATORIO de mecánica (azul marino): media bata abierta al frente,
        // con cuello mao/solapa, botones, dos bolsillos planos y pluma; largo a la rodilla.
        box(root, 0.215, 0.66, 0.026, M.labNavy, -0.1125, 1.09, 0.138);   // panel izq. de la bata (0.76→1.42)
        box(root, 0.215, 0.66, 0.026, M.labNavy, 0.1125, 1.09, 0.138);    // panel der. de la bata
        box(root, 0.44, 0.3, 0.026, M.labNavy, 0, 0.62, 0.138);           // faldón bajo (hasta la rodilla, 0.47→0.77)
        box(root, 0.02, 0.66, 0.028, M.labNavyDark, 0, 1.09, 0.14);       // línea central de abertura
        // Botones del frente (3, lado izquierdo)
        for (const by of [1.32, 1.14, 0.96]) {
          cyl(root, 0.012, 0.012, 0.012, 8, M.labNavyLight, -0.035, by, 0.154, Math.PI / 2);
        }
        // Cuello mao en pico (solapas) en la base del cuello de la camisa
        box(root, 0.1, 0.055, 0.03, M.labNavyDark, -0.075, 1.435, 0.14, 0.18);
        box(root, 0.1, 0.055, 0.03, M.labNavyDark, 0.075, 1.435, 0.14, -0.18);
        // Bolsillos planos de bata (NO de herramientas), pluma en el bolsillo der.
        box(root, 0.13, 0.13, 0.02, M.labNavyDark, -0.125, 1.0, 0.152);   // bolsillo izq.
        box(root, 0.13, 0.13, 0.02, M.labNavyDark, 0.125, 1.0, 0.152);    // bolsillo der.
        cyl(root, 0.008, 0.008, 0.09, 8, M.labNavyLight, 0.12, 1.085, 0.158);  // pluma asoma en bolsillo
        // Emblema del laboratorio (pequeño disco blanco en el pecho)
        cyl(root, 0.02, 0.02, 0.01, 12, M.labNavyLight, -0.13, 1.3, 0.152, Math.PI / 2);
        // Refuerzo de hombro (vistas), mismo material del laboratorio
        box(root, 0.07, 0.14, 0.02, M.labNavy, -0.145, 1.4, 0.128);
        box(root, 0.07, 0.14, 0.02, M.labNavy, 0.145, 1.4, 0.128);
      }

      const head = new THREE.Group();
      head.position.set(0, 1.62, 0);
      box(head, 0.25, 0.26, 0.25, M.skin, 0, 0, 0);
      // Cabello: volúmenes distintos y sobresalientes (evita caras coplanares → parpadeo)
      box(head, 0.262, 0.1, 0.262, hairMat, 0, 0.115, -0.013);                // casquete (flota 0.005 sobre la piel)
      box(head, 0.272, 0.15, 0.08, hairMat, 0, 0.031, -0.115);                // nuca/lúnula trasera (0.021 más ancha que la piel)
      box(head, 0.18, 0.035, 0.1, hairMat, 0, 0.155, 0.075);                  // flequillo frontal (orgulloso, no coplanar)
      // Lentes: la lente NO toca la cara; la correa rodea la cabeza por fuera
      box(head, 0.24, 0.065, 0.045, M.gogglesLens, 0, 0.02, 0.155);
      box(head, 0.265, 0.025, 0.27, M.darkSteel, 0, 0.055, 0);
      // Tapaoidos + cinta (solo operadores de máquina; caminante y docente van sin ellos)
      if (muffs) {
        box(head, 0.3, 0.03, 0.05, M.darkSteel, 0, 0.175, 0);
        box(head, 0.05, 0.11, 0.09, M.earMuff, -0.15, 0.01, 0);
        box(head, 0.05, 0.11, 0.09, M.earMuff, 0.15, 0.01, 0);
      }
      root.add(head);

      return { root, legL, legR, armL, armR, head };
    }

    // Puesto CAD (área de diseño): persona sentada diseñando una pieza en su puesto
    function createCadWorker(hairMat) {
      const root = new THREE.Group();
      // Silla de oficina
      box(root, 0.36, 0.045, 0.36, M.pupitreBlue, 0, 0.435, -0.07);           // asiento
      box(root, 0.34, 0.44, 0.05, M.pupitreBlue, 0, 0.71, -0.26);             // respaldo
      cyl(root, 0.026, 0.026, 0.4, 8, M.darkSteel, 0, 0.215, -0.07);          // columna
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        box(root, 0.3, 0.025, 0.045, M.darkSteel, -0.07 + Math.sin(a) * 0.14, 0.018, -0.07 + Math.cos(a) * 0.14, a);
      }
      // Cuerpo sentado
      box(root, 0.4, 0.54, 0.23, M.jeanShirt, 0, 0.79, 0);                    // torso
      box(root, 0.12, 0.05, 0.24, M.jeanShirt, 0, 1.045, 0);                  // hombros
      box(root, 0.14, 0.12, 0.34, M.jeanPants, -0.115, 0.51, 0.115);          // muslo izq.
      box(root, 0.14, 0.12, 0.34, M.jeanPants, 0.115, 0.51, 0.115);           // muslo der.
      box(root, 0.125, 0.4, 0.135, M.jeanPants, -0.115, 0.24, 0.3);           // canilla izq.
      box(root, 0.125, 0.4, 0.135, M.jeanPants, 0.115, 0.24, 0.3);            // canilla der.
      box(root, 0.14, 0.07, 0.21, M.bootLeather, -0.115, 0.035, 0.345);       // zapato izq.
      box(root, 0.14, 0.07, 0.21, M.bootLeather, 0.115, 0.035, 0.345);        // zapato der.
      // Brazos hacia el teclado (pivote en el hombro)
      function makeArm(sideX) {
        const sh = new THREE.Group();
        sh.position.set(sideX, 0.99, 0.01);
        sh.rotation.x = 0.3;
        box(sh, 0.115, 0.125, 0.36, M.jeanShirt, 0, -0.07, 0.17);             // brazo hacia adelante
        box(sh, 0.095, 0.08, 0.1, M.skin, 0, -0.1, 0.37);                     // mano
        return sh;
      }
      const armL = makeArm(-0.245);
      const armR = makeArm(0.245);
      root.add(armL, armR);
      const head = new THREE.Group();
      head.position.set(0, 1.2, 0.03);
      box(head, 0.25, 0.26, 0.25, M.skin, 0, 0, 0);
      box(head, 0.262, 0.09, 0.262, hairMat, 0, 0.12, -0.013);                // casquete
      box(head, 0.272, 0.14, 0.08, hairMat, 0, 0.037, -0.115);                // nuca
      box(head, 0.18, 0.035, 0.1, hairMat, 0, 0.15, 0.075);                   // flequillo
      box(head, 0.24, 0.06, 0.04, M.gogglesLens, 0, 0.02, 0.145);             // lentes de seguridad
      box(head, 0.26, 0.022, 0.26, M.darkSteel, 0, 0.055, 0);
      root.add(head);
      return { root, armL, armR, head };
    }

    // Recorrido del caminante: lazo por pasillos libres (verificado numéricamente contra máquinas,
    // pupitres, cómputo y Optimill rotada). Las paradas se hacen SIEMPRE al COSTADO del compañero
    // (perpendicular a su facing, ~0.72 m), nunca detrás ni lejos.
    const TOUR = [
      { x: 209, y: 1126, pause: 3.2, look: [245, 1126] },   // EMCO 1 · costado oeste de W1
      { x: 330, y: 1136, pause: 0, look: null },            // corredor sur
      { x: 447, y: 1136, pause: 0, look: null },
      { x: 618, y: 1128, pause: 2.6, look: [692, 1160] },   // EMCO 2 · de frente al torno
      { x: 612, y: 962, pause: 0, look: null },             // subida por carril este (este de pupitres)
      { x: 596, y: 760, pause: 0, look: null },             // carril este entre cómputo y W5
      { x: 582, y: 592, pause: 0, look: null },             // al norte de cómputo
      { x: 672, y: 600, pause: 0, look: null },             // carril este de CK6432 (borde)
      { x: 672, y: 432, pause: 0, look: null },
      { x: 640, y: 332, pause: 0, look: null },
      { x: 515, y: 309, pause: 3.2, look: [494, 280] },     // W3 · costado sur (Optimill)
      { x: 448, y: 238, pause: 0, look: null },             // vuelta por la zona libre noroeste
      { x: 392, y: 192, pause: 0, look: null },
      { x: 335, y: 195, pause: 3.0, look: [274, 125] },     // TH360 · observación lateral
      { x: 392, y: 252, pause: 0, look: null },
      { x: 424, y: 332, pause: 0, look: null },
      { x: 440, y: 462, pause: 0, look: null },
      { x: 440, y: 560, pause: 0, look: null },
      { x: 251, y: 534, pause: 3.0, look: [215, 534] },     // W2 · costado este (Torno 210)
      { x: 222, y: 618, pause: 0, look: null },             // carril oeste (al oeste de cómputo)
      { x: 222, y: 792, pause: 0, look: null },
      { x: 254, y: 781, pause: 3.0, look: [288, 819] },     // W6 · junto al puesto de diseño (mira a la diseñadora)
      { x: 228, y: 866, pause: 0, look: null },
      { x: 218, y: 975, pause: 0, look: null }              // cierre del lazo (vuelve al waypoint 0)
    ];

    const workers = [
      { w: createWorker(M.hairDark), pose: "lathe", x: 245, y: 1126, rot: 0, phase: 0.2 },
      { w: createWorker(M.hairBrown), pose: "lathe", x: 215, y: 534, rot: Math.PI, phase: 1.4 },
      { w: createWorker(M.hairDark), pose: "observe", x: 494, y: 280, rot: 2.2, phase: 2.3 },
      { w: createWorker(M.hairBrown), pose: "mill", x: 528, y: 526, rot: 2.6, phase: 3.1 },
      { w: createWorker(M.hairDark), pose: "help", x: 626, y: 824, rot: Math.PI / 2, phase: 4.0 },
      { w: createCadWorker(M.hairBrown), pose: "cad", x: 288, y: 819, rot: Math.PI / 2, phase: 5.1 },  // sentada diseñando una pieza
      // Docente en la pizarra sur, señalando
      { w: createWorker(M.hairDark, true, false), pose: "teach", x: 455, y: 1170, rot: Math.PI, phase: 0.9 },   // mandil marino completo, mira a la clase, sin tapones
      // Caminante: inspección continua con paradas junto a compañeros
      { w: createWorker(M.hairBrown, false, false), mode: "walk", x: TOUR[0].x, y: TOUR[0].y, phase: 0, wp: 0, xCur: TOUR[0].x, yCur: TOUR[0].y, pauseT: TOUR[0].pause, faceCur: Math.PI / 2, legPhase: 0, speed: 60 }
    ];

    for (const p of workers) {
      p.w.root.position.set(toX(p.x), 0, toZ(p.y));
      if (p.mode === "walk") p.w.root.rotation.y = p.faceCur;
      else p.w.root.rotation.y = p.rot;
      p.bubble = makeBubbleSprite();
      if (p.pose === "cad") p.bubble.position.y = 1.48;
      p.w.root.add(p.bubble);
      world.add(p.w.root);
    }

    function poseStationary(p, t) {
      const s = t * 1.9 + p.phase;
      const w = p.w;
      switch (p.pose) {
        case "lathe":   // torno: mano derecha al volante, corredera con la izquierda
          w.armR.rotation.x = -0.62 + Math.sin(s * 1.35) * 0.17;
          w.armR.rotation.z = -0.18 + Math.cos(s * 1.35) * 0.1;
          w.armL.rotation.x = -0.42 + Math.cos(s * 1.1) * 0.08;
          w.head.rotation.y = Math.sin(s * 0.55) * 0.15;
          w.head.rotation.x = 0.07;
          break;
        case "cad":     // sentado diseñando: antebrazos sobre el teclado, mirada a la pantalla
          w.armR.rotation.x = 0.3 + Math.max(0, Math.sin(s * 4.2)) * 0.05;
          w.armL.rotation.x = 0.3 + Math.max(0, Math.sin(s * 4.2 + Math.PI)) * 0.05;
          w.head.rotation.y = Math.sin(s * 0.35) * 0.09;
          w.head.rotation.x = 0.22;
          break;
        case "typing":  // CAD/CAM: antebrazos alternan rápido sobre el teclado
          w.armR.rotation.x = -0.52 + Math.max(0, Math.sin(s * 4.4)) * 0.11;
          w.armL.rotation.x = -0.52 + Math.max(0, Math.sin(s * 4.4 + Math.PI)) * 0.11;
          w.head.rotation.y = Math.sin(s * 0.4) * 0.1;
          w.head.rotation.x = 0.19;
          break;
        case "observe": // portapapeles: ambos brazos sosteniendo, cabeza que alterna
          w.armR.rotation.x = -0.5;
          w.armL.rotation.x = -0.52;
          w.head.rotation.y = Math.sin(s * 0.5) * 0.35;
          w.head.rotation.x = 0.12 + Math.max(0, Math.sin(s * 0.23)) * 0.12;
          break;
        case "mill":    // fresadora: tirón periódico de la palanca de avance
          {
            const pull = Math.pow(Math.max(0, Math.sin(s * 0.75)), 6);
            w.armR.rotation.x = -0.45 - pull * 0.55;
            w.armL.rotation.x = -0.34 + Math.sin(s * 1.3) * 0.06;
            w.head.rotation.y = Math.sin(s * 0.4) * 0.13;
            w.head.rotation.x = 0.05 + pull * 0.12;
          }
          break;
        case "help":    // asiste: brazo extendido que barre despacio explicando
          w.armR.rotation.x = -1.05;
          w.armR.rotation.z = -0.28 + Math.sin(s * 0.85) * 0.3;
          w.armL.rotation.x = -0.3;
          w.head.rotation.y = -0.18 + Math.sin(s * 0.85) * 0.22;
          w.head.rotation.x = 0.04;
          break;
        case "teach":   // docente (mirando a la clase): gesto amplio de explicación
          w.armR.rotation.x = -1.45 + Math.sin(s * 1.15) * 0.22;
          w.armR.rotation.z = -0.12 + Math.cos(s * 0.72) * 0.14;
          w.armL.rotation.x = 0.28;
          w.armL.rotation.z = 0.55;                                     // mano en la cadera
          w.head.rotation.y = Math.sin(s * 0.5) * 0.58;
          w.head.rotation.x = Math.sin(s * 1.15) * 0.05;
          break;
        default:
          w.armR.rotation.x = -0.5 + Math.sin(s) * 0.1;
          w.armL.rotation.x = -0.35 + Math.cos(s * 0.8) * 0.07;
      }
    }

    function tickWalker(p, dt, t) {
      const w = p.w;
      const wp = TOUR[p.wp];
      if (p.pauseT > 0) {
        // Pausa junto al compañero: encara al objetivo y señala
        p.pauseT -= dt;
        const look = wp.look || [wp.x, wp.y];
        const face = Math.atan2(look[0] - wp.x, look[1] - wp.y);
        p.faceCur = lerpAngle(p.faceCur, face, 1 - Math.exp(-dt * 5));
        w.root.rotation.y = p.faceCur;
        w.armR.rotation.x = -1.25 + Math.sin(t * 1.6) * 0.1;
        w.armR.rotation.z = -0.2;
        w.armL.rotation.x = -0.3;
        w.armL.rotation.z = 0;
        w.legL.rotation.x *= 0.85;
        w.legR.rotation.x *= 0.85;
        w.head.rotation.y = Math.sin(t * 1.3) * 0.18;
        w.head.rotation.x = 0.02;
        if (p.pauseT <= 0) p.wp = (p.wp + 1) % TOUR.length;
        return;
      }
      const dx = wp.x - p.xCur, dy = wp.y - p.yCur;
      const dist = Math.hypot(dx, dy);
      if (dist < 3) {
        p.xCur = wp.x;
        p.yCur = wp.y;
        w.root.position.set(toX(p.xCur), 0, toZ(p.yCur));
        if (wp.pause > 0) p.pauseT = wp.pause;
        else p.wp = (p.wp + 1) % TOUR.length;
        return;
      }
      const step = Math.min(dist, p.speed * dt);
      p.xCur += (dx / dist) * step;
      p.yCur += (dy / dist) * step;
      p.faceCur = lerpAngle(p.faceCur, Math.atan2(dx, dy), 1 - Math.exp(-dt * 6));
      p.legPhase += step * 0.16;
      const stride = Math.sin(p.legPhase) * 0.5;
      w.root.position.set(toX(p.xCur), 0, toZ(p.yCur));
      w.root.rotation.y = p.faceCur;
      w.legL.rotation.x = stride;
      w.legR.rotation.x = -stride;
      w.armL.rotation.x = -stride * 0.6;
      w.armL.rotation.z = 0;
      w.armR.rotation.x = stride * 0.6;
      w.armR.rotation.z = 0;
      w.head.rotation.y = Math.sin(t * 0.8) * 0.1;
      w.head.rotation.x = 0;
    }

    // ---------- Cámara fluida: handlers solo escriben camGoal; el bucle interpola ----------
    const camState = {
      theta: 5.54,
      phi: 0.55,
      zoom: 1,
      target: new THREE.Vector3(0, 0.6, 0.2),
      baseSpan: 29
    };
    const camGoal = { theta: camState.theta, phi: camState.phi, zoom: 1, target: camState.target.clone() };

    function applyCamera() {
      const w = mount.clientWidth || 390;
      const h = mount.clientHeight || 640;
      const aspect = w / h;
      const halfH = (camState.baseSpan / camState.zoom) * 0.5;
      const halfW = halfH * aspect;
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();

      const r = 38;
      camera.position.set(
        camState.target.x + r * Math.sin(camState.phi) * Math.sin(camState.theta),
        camState.target.y + r * Math.cos(camState.phi),
        camState.target.z + r * Math.sin(camState.phi) * Math.cos(camState.theta)
      );
      camera.lookAt(camState.target);
    }

    function clampGoal() {
      camGoal.phi = Math.min(1.36, Math.max(0.32, camGoal.phi));
      camGoal.zoom = Math.min(4.0, Math.max(0.4, camGoal.zoom));
      camGoal.target.x = Math.max(-7, Math.min(7, camGoal.target.x));
      camGoal.target.z = Math.max(-13, Math.min(13, camGoal.target.z));
    }

    function snapGoal() {
      camState.theta = camGoal.theta;
      camState.phi = camGoal.phi;
      camState.zoom = camGoal.zoom;
      camState.target.copy(camGoal.target);
    }

    function render() {
      renderer.render(scene, camera);
    }

    function requestRender() {
      if (reducedMotion) {
        snapGoal();
        applyCamera();
        render();
      }
      // Sin reducedMotion, el bucle continuo pinta cada frame.
    }

    let rafId = null;
    let isViewActive = false;
    let clockTime = 0;
    let lastFrameMs = 0;

    function loop(now) {
      if (!isViewActive) return;
      const dt = lastFrameMs ? Math.min(0.05, (now - lastFrameMs) / 1000) : 0.016;
      lastFrameMs = now;
      if (!reducedMotion) {
        clockTime += dt;
        for (const anim of machineAnims) anim(clockTime);
        M.screen.emissiveIntensity = 0.45 + 0.07 * Math.sin(clockTime * 1.7);
        for (const p of workers) {
          if (p.mode === "walk") tickWalker(p, dt, clockTime);
          else poseStationary(p, clockTime);
        }
        for (const p of workers) {
          p.bubble.visible = p.mode === "walk"
            ? p.pauseT > 0
            : ((clockTime + p.phase * 2.13) % 5.8) < 1.9;
        }
        const k = 1 - Math.exp(-dt * 12);
        camState.theta = lerpAngle(camState.theta, camGoal.theta, k);
        camState.phi += (camGoal.phi - camState.phi) * k;
        camState.zoom += (camGoal.zoom - camState.zoom) * k;
        camState.target.lerp(camGoal.target, k);
        applyCamera();
      }
      render();
      rafId = requestAnimationFrame(loop);
    }

    function setActive(active) {
      isViewActive = active;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastFrameMs = 0;
      if (active) {
        resize();
        if (reducedMotion) {
          snapGoal();
          applyCamera();
          render();
        } else {
          rafId = requestAnimationFrame(loop);
        }
      }
    }

    function resize() {
      const w = mount.clientWidth || 390;
      const h = mount.clientHeight || 640;
      renderer.setSize(w, h, false);
      // El edificio cabe completo en cualquier formato: el límite es la dimensión con menos holgura
      const aspect = w / h;
      camState.baseSpan = Math.max(29, Math.min(27.4 / aspect, 64));
      applyCamera();
      render();
    }

    function panByScreenDelta(dx, dy) {
      const scale = (camState.baseSpan / camState.zoom) / (mount.clientHeight || 640);
      const s = Math.sin(camGoal.theta), c = Math.cos(camGoal.theta);
      const forward = new THREE.Vector3(-s, 0, -c);
      const right = new THREE.Vector3(c, 0, -s);
      camGoal.target.addScaledVector(right, -dx * scale);
      camGoal.target.addScaledVector(forward, dy * scale);
      clampGoal();
      requestRender();
    }

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function pickAt(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length) {
        const sid = hits[0].object.userData.stationId;
        if (sid) onSelectStation(sid);
      }
    }

    // Táctil: 1 dedo órbita, 2 dedos pinch+pan, tap solo si no hubo arrastre
    const ts = { active: false, moved: false, wasPinch: false, lastTouchTime: 0, sx: 0, sy: 0, th: 0, ph: 0, dist: 1, z: 1, mx: 0, my: 0 };
    const domEl = renderer.domElement;

    domEl.addEventListener("touchstart", (e) => {
      if (!e.touches.length) return;
      e.preventDefault();
      ts.lastTouchTime = Date.now();
      ts.active = true;
      if (e.touches.length === 1) {
        ts.moved = false;
        ts.wasPinch = false;
        ts.sx = e.touches[0].clientX;
        ts.sy = e.touches[0].clientY;
        ts.th = camGoal.theta;
        ts.ph = camGoal.phi;
      } else {
        ts.wasPinch = true;
        ts.moved = true;
        const t1 = e.touches[0], t2 = e.touches[1];
        ts.dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
        ts.z = camGoal.zoom;
        ts.mx = (t1.clientX + t2.clientX) / 2;
        ts.my = (t1.clientY + t2.clientY) / 2;
      }
    }, { passive: false });

    domEl.addEventListener("touchmove", (e) => {
      if (!ts.active) return;
      e.preventDefault();
      if (e.touches.length === 1 && !ts.wasPinch) {
        const dx = e.touches[0].clientX - ts.sx;
        const dy = e.touches[0].clientY - ts.sy;
        if (Math.hypot(dx, dy) > 4) ts.moved = true;
        if (ts.moved) {
          camGoal.theta = ts.th - dx * 0.0085;
          camGoal.phi = ts.ph - dy * 0.007;
          clampGoal();
          requestRender();
        }
      } else if (e.touches.length >= 2) {
        const t1 = e.touches[0], t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
        const mx = (t1.clientX + t2.clientX) / 2;
        const my = (t1.clientY + t2.clientY) / 2;
        camGoal.zoom = ts.z * (dist / ts.dist);
        panByScreenDelta(mx - ts.mx, my - ts.my);
        ts.mx = mx;
        ts.my = my;
        clampGoal();
        requestRender();
      }
    }, { passive: false });

    function onTouchEnd(e) {
      ts.lastTouchTime = Date.now();
      if (!ts.active) return;
      if (e.touches.length === 1) {
        ts.wasPinch = false;
        ts.moved = true;
        ts.sx = e.touches[0].clientX;
        ts.sy = e.touches[0].clientY;
        ts.th = camGoal.theta;
        ts.ph = camGoal.phi;
        return;
      }
      ts.active = false;
      if (e.type === "touchend" && !ts.moved && !ts.wasPinch && e.changedTouches[0]) {
        pickAt(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
      }
    }
    domEl.addEventListener("touchend", onTouchEnd, { passive: false });
    domEl.addEventListener("touchcancel", onTouchEnd, { passive: false });

    // Ratón: órbita / pan con botón derecho o shift / wheel / click sin arrastre
    const ms = { down: false, right: false, moved: false, suppressClickUntil: 0, sx: 0, sy: 0, lx: 0, ly: 0 };
    domEl.addEventListener("contextmenu", (e) => e.preventDefault());
    domEl.addEventListener("mousedown", (e) => {
      ms.down = true;
      ms.right = e.button === 2 || e.shiftKey;
      ms.moved = false;
      ms.sx = ms.lx = e.clientX;
      ms.sy = ms.ly = e.clientY;
    });
    window.addEventListener("mousemove", (e) => {
      if (!ms.down) return;
      const dx = e.clientX - ms.lx;
      const dy = e.clientY - ms.ly;
      if (Math.hypot(e.clientX - ms.sx, e.clientY - ms.sy) > 4) {
        ms.moved = true;
        ms.suppressClickUntil = Date.now() + 250;
      }
      if (ms.moved) {
        if (ms.right) panByScreenDelta(dx, dy);
        else {
          camGoal.theta -= dx * 0.007;
          camGoal.phi -= dy * 0.006;
          clampGoal();
          requestRender();
        }
        ms.lx = e.clientX;
        ms.ly = e.clientY;
      }
    });
    window.addEventListener("mouseup", () => {
      if (!ms.down) return;
      ms.down = false;
      if (ms.moved) ms.suppressClickUntil = Date.now() + 250;
    });
    domEl.addEventListener("click", (e) => {
      if (ms.moved || Date.now() < ms.suppressClickUntil || Date.now() - ts.lastTouchTime < 500) return;
      pickAt(e.clientX, e.clientY);
    });
    domEl.addEventListener("wheel", (e) => {
      e.preventDefault();
      camGoal.zoom += e.deltaY < 0 ? 0.18 : -0.18;
      clampGoal();
      requestRender();
    }, { passive: false });

    function setTheme(isDark) {
      scene.background = new THREE.Color(isDark ? 0x0f151b : 0xeef2f6);
      if (M.floor.map) M.floor.map.dispose();
      const tex = new THREE.CanvasTexture(makeTileTexture(isDark));
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(10, 20);
      M.floor.map = tex;
      M.floor.needsUpdate = true;
      M.wallUpper.color.setHex(isDark ? 0x243342 : 0xefe9dc);
      M.wallDado.color.setHex(isDark ? 0x3b282b : 0x76322c);
      M.wallCap.color.setHex(isDark ? 0x5c7994 : 0x9aaec0);
      hemi.intensity = isDark ? 0.65 : 0.85;
      keyLight.intensity = isDark ? 0.85 : 0.95;
      render();
    }

    function setSelected(id) {
      for (const [sid, ring] of stationRings.entries()) {
        ring.visible = sid === id;
      }
      render();
    }

    function zoomBy(delta) {
      camGoal.zoom += delta;
      clampGoal();
      requestRender();
    }

    function resetView() {
      camGoal.theta = 5.54;
      camGoal.phi = 0.55;
      camGoal.zoom = 1;
      camGoal.target.set(0, 0.6, 0.2);
      requestRender();
    }

    resize();

    return { setActive, resize, setTheme, setSelected, zoomBy, resetView };
  }

  return { createScene3D };
})();
