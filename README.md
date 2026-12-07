<div align="center">

# CNCLab

**Plano interactivo taller CNC** — 2D y 3D

![Licencia](https://img.shields.io/badge/licencia-MIT-427391)
![Stack](https://img.shields.io/badge/stack-HTML%20%C2%B7%20CSS%20%C2%B7%20JS-E34F26)

</div>

![Plano 2D](docs/screenshot-2d.jpg)

![Vista 3D](docs/screenshot-3d.jpg)


## Estructura

```text
index.html          Punto de entrada
styles.css          Sistema visual (variables CSS)
js/
  data.js           Estaciones y datos del taller
  floorplan.js      Plano 2D (SVG) y paneles de ejes
  gestures.js       Gestos: pan / zoom / pinch
  scene3d.js        Escena 3D (Three.js)
  app.js            Orquestación, tema y selección
assets/
  models/           Modelos de las máquinas
  axes/             Diagramas de ejes vectorizados (ISO 841)
docs/               Capturas para este README
```

## Vista en local

En cualquier servidor estático. Por ejemplo:

```bash
python3 -m http.server 8080
# → http://localhost:8080
```

## Créditos

- Distribución, modelos y contenido del taller: elaboración propia
- Diagramas de ejes (vectorizados): [scan2cad.com](https://scan2cad.com) (torno) · [partmfg.com](https://www.partmfg.com) (router 4 ejes) · [proleanmfg.com](https://proleanmfg.com) (router 5 ejes) · [digit-chain.com](https://digit-chain.com) (centro F80)
- Tipografías: DM Sans y Plus Jakarta Sans (Google Fonts, OFL)
- [Three.js](https://threejs.org/) (MIT)

## Licencia

[MIT](LICENSE) © 2026 GlhD0
