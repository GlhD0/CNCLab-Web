window.TALLER_DATA = {
  IMG_W: 762,
  IMG_H: 1283,

  SAFETY_LINES: [
    "M 314 352 L 314 552 L 181 552 L 181 674 L 124 674",
    "M 124 822 L 181 822 L 181 1142",
    "M 240 1142 L 240 593 L 421 593 L 421 962",
    "M 452 962 L 452 593 L 607 593 L 607 962",
    "M 452 352 L 452 552 L 643 552 L 643 962"
  ],

  STATIONS: [
    {
      id: "1",
      number: "1",
      name: "TORNO CNC EMCO COMPACT 5",
      category: "torno",
      axes: "2 ejes (X · Z)",
      kinematic: "torno",
      modelImg: "assets/models/emco-compact-5-1.webp",
      description:
        "Realiza torneado, roscado, ranurado y taladrado con alta precisión mediante programación CNC.",
      safetyList: [
        { icon: "goggles", text: "Lentes de seguridad" },
        { icon: "hair", text: "Cabello recogido" },
        { icon: "shield", text: "Guarda cerrada" }
      ],
      anchor: { cx: 148, cy: 1210 },
      hit: { type: "rect", x: 169, y: 1167, w: 132, h: 87 }
    },
    {
      id: "2",
      number: "2",
      name: "TORNO CNC EMCO COMPACT 5",
      category: "torno",
      axes: "2 ejes (X · Z)",
      kinematic: "torno",
      modelImg: "assets/models/emco-compact-5.webp",
      description:
        "Realiza torneado, roscado, ranurado y taladrado con alta precisión mediante programación CNC.",
      safetyList: [
        { icon: "goggles", text: "Lentes de seguridad" },
        { icon: "clamp", text: "Amarre firme de pieza" }
      ],
      anchor: { cx: 618, cy: 1218 },
      hit: { type: "rect", x: 645, y: 1063, w: 95, h: 190 }
    },
    {
      id: "3",
      number: "3",
      name: "ROUTER 5 EJES",
      category: "router",
      axes: "5 ejes (X·Y·Z + 2 rot.)",
      kinematic: "router5",
      modelImg: "assets/models/router-5-ejes.webp",
      description:
        "Cortes, grabados y tallados 3D en múltiples caras y ángulos sin reajustar la pieza manualmente.",
      safetyList: [
        { icon: "goggles", text: "Protección ocular" },
        { icon: "ear", text: "Protección auditiva" },
        { icon: "sim", text: "Simulación en vacío" }
      ],
      anchor: { cx: 620, cy: 1020 },
      hit: { type: "rect", x: 646, y: 979, w: 94, h: 80 }
    },
    {
      id: "4",
      number: "4",
      name: "ROUTER 4 EJES",
      category: "router",
      axes: "4 ejes (X·Y·Z + eje A)",
      kinematic: "router4",
      modelImg: "assets/models/router-4-ejes.webp",
      description:
        "Cortes, grabados y ranurados en superficies curvas mediante rotación controlada del cuarto eje.",
      safetyList: [
        { icon: "clamp", text: "Centrar cuarto eje" },
        { icon: "nohand", text: "No retirar viruta en marcha" }
      ],
      anchor: { cx: 624, cy: 824 },
      hit: { type: "rect", x: 658, y: 781, w: 82, h: 87 }
    },
    {
      id: "5",
      number: "5",
      name: "TORNO CNC 210",
      category: "torno",
      axes: "2 ejes (X · Z)",
      kinematic: "torno",
      modelImg: "assets/models/cnc-210.webp",
      description:
        "Realiza torneado, roscado, ranurado y taladrado automatizado con control numérico de precisión.",
      safetyList: [
        { icon: "zone", text: "Respetar franja amarilla" },
        { icon: "origin", text: "Confirmar cero pieza" }
      ],
      anchor: { cx: 148, cy: 472 },
      hit: { type: "rect", x: 180, y: 434, w: 123, h: 77 }
    },
    {
      id: "6",
      number: "6",
      name: "TORNO CNC CK6432-500",
      category: "torno",
      axes: "2 ejes (X · Z)",
      kinematic: "torno",
      modelImg: "assets/models/ck6432-500.webp",
      description:
        "Torno CNC horizontal de bancada inclinada para torneado, roscado y ranurado industrial.",
      safetyList: [
        { icon: "door", text: "Puerta protectora cerrada" },
        { icon: "coolant", text: "Verificar refrigerante" }
      ],
      anchor: { cx: 518, cy: 514 },
      hit: { type: "rect", x: -97, y: -61, w: 194, h: 114, transform: "translate(566,456) rotate(29)" }
    },
    {
      id: "7",
      number: "7",
      name: "TORNO TQ MA9057",
      category: "torno",
      axes: "2 ejes (X · Z)",
      kinematic: "torno",
      modelImg: "assets/models/tq-ma9057.webp",
      description:
        "Torno didáctico con consola CNC lateral para prácticas de torneado, roscado y calibración.",
      safetyList: [
        { icon: "console", text: "Operar desde consola lateral" },
        { icon: "clear", text: "Sin objetos en la bancada" }
      ],
      anchor: { cx: 142, cy: 304 },
      hit: { type: "rect", x: 167, y: 259, w: 216, h: 88 }
    },
    {
      id: "8",
      number: "8",
      name: "CENTRO DE MECANIZADO OPTIMILL F80",
      category: "centro",
      axes: "3 ejes + ATC",
      kinematic: "centro",
      modelImg: "assets/models/optimill-f80.webp",
      description:
        "Fresado, taladrado, roscado y escariado automatizado con cambiador automático de herramientas (ATC).",
      safetyList: [
        { icon: "atc", text: "Validar secuencia ATC" },
        { icon: "door", text: "Cabina siempre cerrada" }
      ],
      anchor: { cx: 512, cy: 298 },
      hit: { type: "rect", x: -115, y: -79, w: 218, h: 149, transform: "translate(570,218) rotate(37)" }
    },
    {
      id: "9",
      number: "9",
      name: "TORNO OPTITURN TH360",
      category: "torno",
      axes: "Torneado cilíndrico",
      kinematic: "torno",
      modelImg: "assets/models/optiturn-th360.webp",
      description:
        "Torneado, roscado y taladrado de piezas cilíndricas mediante rotación precisa del husillo.",
      safetyList: [
        { icon: "chuckkey", text: "Retirar llave del plato" },
        { icon: "goggles", text: "Lentes de seguridad" }
      ],
      anchor: { cx: 146, cy: 128 },
      hit: { type: "rect", x: 175, y: 85, w: 208, h: 98 }
    },
    {
      id: "16",
      number: "16",
      badge: "Área de diseño\ny programación",
      name: "ÁREA DE DISEÑO Y PROGRAMACIÓN",
      category: "computo",
      axes: "16 estaciones CAD/CAM",
      kinematic: "computo",
      modelImg: "assets/models/computadoras.webp",
      description: "Estaciones para diseño CAD, trayectorias CAM, planos y programación CNC.",
      safetyList: [
        { icon: "walk", text: "Pasillos despejados" },
        { icon: "sim", text: "Simular antes de mecanizar" }
      ],
      anchor: { cx: 436, cy: 780 },
      hit: [
        { type: "rect", x: 268, y: 593, w: 154, h: 372 },
        { type: "rect", x: 452, y: 593, w: 154, h: 372 }
      ]
    },
    {
      id: "compresora",
      number: "C",
      badge: "Compresora",
      name: "COMPRESORA INDUSTRIAL MEBA",
      category: "infra",
      axes: "Aire comprimido",
      kinematic: "computo",
      modelImg: "assets/models/compresora-meba.webp",
      description:
        "Equipo auxiliar vertical de aire comprimido ubicado junto al tablero de control para abastecer el taller.",
      safetyList: [
        { icon: "drain", text: "Purgar condensado" },
        { icon: "goggles", text: "Protección ocular al soplar" }
      ],
      badgePlain: true,
      anchor: { cx: 598, cy: 128 },
      hit: { type: "rect", x: 614, y: 39, w: 120, h: 64 }
    }
  ]
};
