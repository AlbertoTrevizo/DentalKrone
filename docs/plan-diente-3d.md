# Plan: diente 3D real en la propuesta 2 (`index2.html`)

## Objetivo
Sustituir el giro por sprites (`turn-b.webp`), cuya parte trasera se ve deformada, por una
muela 3D real con Three.js que se vea limpia desde cualquier ángulo. Sitio estático: HTML, CSS
y JS, sin framework ni paso de build para servirlo.

## Punto de partida
- `index.html` (propuesta 1) ya está terminada: usa un salto, sin canvas. **No cambiar su
  aspecto ni su comportamiento, ni hacer que cargue Three.js.**
- `script.js` es compartido. Un solo `playhead` en ms gobierna todo y es reversible:
  escaneo 0–620, giro 620–1620, malla a esmalte 1620–1800, guía hasta 2300.
  El módulo 3D debe dibujar a partir de ese estado; no crear otra línea de tiempo.
- Modelo: `models/source/molar-cc0.stl`. CC0, autor PantheraLeo1359531,
  https://commons.wikimedia.org/wiki/File:Zahn_20230620_001.stl
  24,576 triángulos, eje vertical Z, coronas hacia +Z, cerca de 0.98 × 0.98 × 2.17, 4 raíces.
- Three.js 0.187.0 ya está en `vendor/three/` (`build/three.module.js` y `addons/`, con sus
  rutas relativas originales). Los addons importan `three`: usar import map. No usar CDN.
- Referencias visuales: `images/krone-esmalte.jpg` y `images/krone-completo.jpg`.

## Pasos
1. **Forma.** Script reproducible en `tools/` que suelde vértices, deforme la malla y exporte
   `models/molar.glb` (menos de 600 KB). El original es muy alargado: comprimir el alto para
   llegar a la proporción de la referencia (alto/ancho cercano a 1.3), ensanchar la corona,
   marcar un cuello suave, redondear la sección cuadrada y separar un poco las raíces.
   Deformaciones suaves y continuas; recalcular normales. Nada de proyectar la foto.
2. **Escena.** `tooth3d.js` (módulo, solo en `index2.html`): canvas transparente, cámara con
   vista ligeramente superior como la referencia, esmalte blanco brillante con
   `MeshPhysicalMaterial` y entorno tipo estudio. Que no se queme a blanco: deben leerse los
   volúmenes sobre el fondo celeste.
3. **Malla de escaneo.** Cuadrícula cian fija al diente, misma geometría, líneas de grosor
   uniforme y con antialias, sin los triángulos del wireframe. El láser revela la malla con
   un corte horizontal alineado con `.scan-line`; después se disuelve a esmalte.
4. **La K.** Es la marca: conservar los tres trazos de la referencia en la cara frontal, como
   surco en el esmalte y como luz cian en la malla. Debe ser parte de la superficie y girar
   con ella, sin verse por detrás ni estirarse en los costados.
5. **Integración.** El 3D reemplaza a las fotos desde la entrada hasta la guía, para que no
   haya salto de imagen al iniciar o terminar el giro. Una vuelta exacta de 360°, con easing,
   reversible, que termine en la pose inicial. Ajustar los pines de `.concept-b` al modelo.
   Conservar el brillo al elegir Blanqueamiento.
6. **Respaldo.** Si falla WebGL o la carga, se ven las fotos actuales y la página sigue
   funcionando, sin giro. Con `prefers-reduced-motion` no hay giro. La intro no debe quedarse
   esperando al modelo. Conservar el texto alternativo.
7. **Rendimiento.** `devicePixelRatio` máximo 2, dibujar solo cuando cambie algo, atender
   resize y pérdida de contexto.
8. **Limpieza.** Al quedar verificado, quitar el código del sprite en `script.js` y
   `style.css`, `images/turn-a.webp`, `images/turn-b.webp` y `tools/render-turn.py`.

## Criterios de aceptación
- Capturas cada 45°: sin costuras, caras planas, aristas duras ni huecos; la parte de atrás
  es tan creíble como el frente.
- El frente se reconoce como el diente de la referencia, con la K legible.
- Sin salto visible en 620, 1620 y 1800 ms, avanzando y retrocediendo.
- Funciona a 1280×800 y 390×844, sin errores de consola.
- `index.html` se ve y se comporta igual que antes.

## Fuera de alcance
No tocar `dist/`, ni las carpetas de skills, ni hacer commits.
