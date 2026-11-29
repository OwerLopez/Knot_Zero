<div align="center">

# KnotZero

### Búsqueda de la estructura de Huánuco (1549) en el inventario oficial Open Quipu

**QuipuBLAST** lleva a los quipus la lógica con la que la genética encuentra un gen dentro de un
genoma: localiza una estructura y demuestra, con miles de pruebas de azar, si lo encontrado es
real o coincidencia.

[![Demo](https://img.shields.io/badge/demo-knotzero--quipu.vercel.app-f4d03f?style=for-the-badge)](https://knotzero-quipu.vercel.app)
[![CI](https://img.shields.io/github/actions/workflow/status/OwerLopez/KnotZero/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/OwerLopez/KnotZero/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/licencia-MIT-48c9b0?style=for-the-badge)](LICENSE)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![DuckDB](https://img.shields.io/badge/DuckDB-lakehouse-FFF000?logo=duckdb&logoColor=black)
![PyTorch](https://img.shields.io/badge/PyTorch-CUDA-EE4C2C?logo=pytorch&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-CRAG-8E75B2?logo=googlegemini&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)
![Dagster](https://img.shields.io/badge/Dagster-linaje-4F43DD)

**Hackatón Global del Quipu 2026 · Cusco** · Pregunta principal: **Nivel 2** · responde también los niveles 1 y 3

<img src="docs/img/inicio.png" alt="Portada de KnotZero" width="900"/>

</div>

---

## En 30 segundos

* **El reto.** El modelo etnohistórico de Alejo Rojas propone que el testimonio de 1549 de los
  chupachos se registró en dos bloques con la misma arquitectura: `(800 + 700) + 500` y
  `(800 + 580) + 500`. ¿Existen quipus arqueológicos con esa estructura? ¿Cómo saber que no es azar?
* **La solución.** Un motor de búsqueda local que compara **proporciones** (no números exactos),
  nunca trata un vacío como cero y somete cada hallazgo a dos modelos nulos con miles de
  permutaciones, corrección por comparaciones múltiples y E-values.
* **El hallazgo.** **QU0477 (KH0492), del centro administrativo inca de Incahuasi:**
  `(944 + 681) + 518 · (788 + 658) + 508`, con eco de color y subsidiarias como en el modelo, estable
  en el 94 % de las variaciones de parámetros.
* **Validación.** El experimento sintético varía el ruido y la cantidad de valores ausentes. La calibración
  informa la frecuencia observada de alarmas en fichas barajadas frente a la tasa nominal.

<!-- RESULTS:START -->
## Resultados

> Corrida reproducible (semilla fija) · generado automáticamente desde `artifacts/results.json`.

* **371** fichas evaluadas de 587 (216 sin grupos suficientes o ventana elegible).
* **Control positivo:** QU1001 obtiene puntaje 1.00 y supera a sus mezclas (p = 0.0002 cuerdas · 0.002 grupos).
* **Potencia:** un gemelo de Huánuco escondido en 100 fichas reales se recupera en el 98% de los casos con 10% de ruido y 0% de valores borrados.
* **Calibración:** en 355 fichas reales barajadas, la fracción con p ≤ 0.05 es 4.2% (nominal 5 %); con p ≤ 0.01 es 1.1%.
* **Cotejo por nudos:** 83 de 85 posiciones de las ventanas del top 5 tienen valor verificado con los nudos aceptados en Large.
* **Contraste con la mezcla de cuerdas:** por azar esperaríamos ~18.6 fichas con p ≤ 0.05; observamos **72**; 24 sobreviven la corrección BH (q ≤ 0.10).
* **Regla de estado:** compatible = puntaje ≥ 0.60, q de cuerdas ≤ 0.10 **y** p de grupos ≤ 0.05 (el orden mayor también debe ser improbable por azar); fuerte = además puntaje ≥ 0.75 y especificidad ≥ 90 % frente a 300 señuelos.
* Estados: Compatible fuerte 3, Compatible 7, Parecido, no significativo 36, No compatible 325, No evaluable 216.
* **Lectura «sin nudos = 0»** (A. Rojas; extremo intacto = 0, roto o sin dato = desconocido): 7693 de 11963 colgantes sin nudos pasan a 0; evaluables 371 → 398; se mantienen 4 de 5 en el top 5 (QU0477 #1→#1, QU0226 #2→#2, QU0487 #3→#3, QU0161 #4→#4, QU0212 #5→#14).
* **Misma regla, corpus real vs barajado (puntaje ≥ 0.60):** 46 fichas en el corpus real; en 4999 corpus barajados, media 14.22 y máximo 24 (p = 0.0002).
* **Misma regla, corpus real vs barajado (puntaje ≥ 0.75):** 7 fichas en el corpus real; en 4999 corpus barajados, media 1.93 y máximo 7 (p = 0.0004).

### Los cinco quipus que mejor representan el modelo

| # | Quipu | KH | Procedencia | Bloques (A+B)+C | Puntaje | E-value | p grupos | Estab. top-5 | Patrón de color |
|---|---|---|---|---|---|---|---|---|---|
| 1 | QU0477 | KH0492 | Incahuasi | (944 + 681) + 518 · (788 + 658) + 508 | 0.859 | 0.07 | 0.021 | 94% | 52% |
| 2 | QU0226 | KH0232 | — | (46 + 40) + 29 · (43 + 32) + 31 | 0.841 | 0.12 | 0.003 | 96% | 37% |
| 3 | QU0487 | KH0502 | Incahuasi | (≥2910 + ≥1847) + 1737 · (2875 + 2953) + 1690 | 0.750 | 1.93 | 0.008 | 32% | 41% |
| 4 | QU0161 | KH0165 | Ocucaje | (6330 + 6330) + 103 · (6330 + 5471) + 99 | 0.773 | 0.78 | 0.007 | 57% | 44% |
| 5 | QU0212 | KH0218 | probably Central Coast Late Period | (114 + 114) + 2 · (124 + 112) + 2 | 0.735 | 2.33 | 0.019 | 4% | 37% |

Huánuco (referencia): (800 + 700) + 500 · (800 + 580) + 500. `≥` = suma con valores ausentes (cota inferior).
*Patrón de color* = similitud de la estructura cromática con Huánuco comparada hasta un reetiquetado (diagnóstico, no entra en el puntaje): la coincidencia es sobre todo **numérica y estructural**; la cromática es parcial.
<!-- RESULTS:END -->

## Cómo responde las tres preguntas

| Nivel | Pregunta | Respuesta de KnotZero | Evidencia |
|:---:|---|---|---|
| **1** | ¿Qué quipus presentan patrones compatibles? | Escaneo exhaustivo con 7 componentes estructurales, numéricos y cromáticos; estado explícito por ficha, incluidas las no evaluables. | [`artifacts/results.json`](artifacts/results.json), [Uso del corpus](docs/USO_DEL_CORPUS.md) |
| **2** | ¿Cuáles son los cinco mejores y por qué? | Ranking explicable: puntaje desglosado, completitud, E-value, dos nulos y estabilidad del top 5; la web explica por qué el 5.º supera al 6.º. | Vista *Ranking* |
| **3** | ¿Cómo demostrar que no es coincidencia? | Mezcla de cuerdas (pedida en las bases) y de grupos, presupuestos fijos por modelo nulo, BH-FDR, control positivo, gemelos sintéticos y tasa de falsos positivos. | Vista *Validación*, [Método](docs/METODO.md) |

## Producto

<table>
<tr>
<td width="50%"><img src="docs/img/gemelo-3d.png" alt="Gemelo 3D"/><br/><b>Gemelo 3D realista.</b> Fibra torcida, nudos en el sistema decimal posicional, colores Ascher oficiales (ISCC-NBS) y los bloques A₁ B₁ A₂ B₂ + C señalados sobre el quipu.</td>
<td width="50%"><img src="docs/img/diagrama.png" alt="Diagrama de ficha"/><br/><b>Diagrama de ficha.</b> La misma gramática que la ficha oficial: orden registrado, valores, códigos Ascher, subsidiarias, espaciado <code>group_spacing_cm</code>, valores ausentes y llaves de bloques.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/img/validacion.png" alt="Validación"/><br/><b>Validación.</b> La misma regla aplicada al corpus real y a corpus barajados, control positivo con QU1001 y matriz de potencia.</td>
</tr>
<tr>
<td><img src="docs/img/ranking.png" alt="Ranking"/><br/><b>Ranking explicable.</b> Estado, puntaje, completitud, p, q, E-value, nulo de grupos y estabilidad.</td>
<td><img src="docs/img/galaxia.png" alt="Galaxia Quipu2Vec"/><br/><b>Galaxia IA.</b> Embeddings de un Transformer autosupervisado (GPU) proyectados en 3D; vecinos de Huánuco contrastados con el ranking.</td>
</tr>
</table>

Además: **Pregúntale al quipu**, un chat flotante (abajo a la izquierda o `Ctrl + K`) con RAG correctivo
en Gemini, historial de conversación, citas enlazadas y guardia numérica; sin API responde con un
**motor local determinista** que sólo copia cifras de los resultados publicados y hechos citados
(funciona también en el despliegue estático). El explorador usa paneles laterales desplegables
(evidencia, bloques y categorías, gemelo medido, barajar, lectura y PDF) para ver todo sin desplazarse.

### Laboratorio de estructuras: no sólo Huánuco

QuipuBLAST busca una firma fija. El **Laboratorio de estructuras** (Resultados → Laboratorio) busca
**cualquier patrón** de 2 a 8 grupos contiguos: sumas escritas a mano, las categorías locales de Rojas
(360 | 440 | 240 | 180 | 40 | 120) o los grupos copiados de cualquier ficha (*consulta por ejemplo*,
botón «Buscar quipus con esta estructura» en el explorador). Compara en proporciones o en valores
exactos, con tolerancia, completitud mínima y, si se pide, una cuerda posterior con el total.

* Mismas reglas que la lectura oficial: ausente ≠ 0 (cota inferior × completitud), lectura desde la
  izquierda, nulo propio por ficha (cuerdas barajadas, grupos de tamaño fijo), p de permutación y
  q de Benjamini–Hochberg sobre todas las fichas elegibles.
* Dos implementaciones con **paridad exacta**: `web/src/lib/structure.ts` (navegador, en un Web Worker,
  sin servidor) y `src/knotzero/core/structure.py` (pipeline y `POST /api/structure`). Comparten el
  generador mulberry32 y la semilla por ficha; sobre el corpus completo, con 999 mezclas, las 293 fichas
  elegibles del patrón de Huánuco dan puntajes, ventanas y p idénticos.
* Es exploratorio: un p bajo dice que el orden de las cuerdas produce el patrón mejor que el azar, no
  que el quipu siga el modelo. El ranking oficial sigue siendo el de QuipuBLAST.

### Fuentes verificables

La vista **Fuentes y cotejo** muestra la huella SHA-256 de cada archivo oficial (Medium, Large, ficha
QU1001, presentación de Rojas, Murra 1983), una línea de tiempo con página citada y el cotejo de la
ficha QU1001 cuerda por cuerda frente a Rojas y Murra, con la categoría de cada cuerda. Las cuerdas de
los cuatro bloques y del cierre coinciden en las tres fuentes. En el grupo «otros» (cuerdas 22 a 24)
Rojas y Murra dan 68 + 80 + 40: en la ficha, las dos cuerdas GG de 40 suman los 80 cargadores y la guarda
de las mujeres del Inca no tiene cuerda, como confirmó Alejo Rojas a los equipos.

### Respuestas del autor del modelo

Las respuestas de Alejo Rojas a los equipos (canal oficial, nov. 2026) se aplican así:

| Respuesta | Cómo lo aplica KnotZero |
|---|---|
| El color es local; orden, nudos y servicios son estándar. | El color pesa 10 % y se compara hasta un reetiquetado; el orden es la base de la búsqueda y de los nulos. |
| Los grupos mandan sobre el color; se compara por categorías y macrocategorías. | Ventanas sobre grupos registrados (macrocategorías) y categorías = series de color dentro de cada grupo; en QU1001 reproducen las seis categorías locales (360 \| 440 y 240 \| 180 \| 40 \| 120). |
| El orden mayor es más determinante. | Compatible exige q de cuerdas ≤ 0.10 **y** p de grupos ≤ 0.05. |
| Un fragmento sin cierres también cuenta. | Las ventanas sin par C se evalúan con los componentes de bloque. |
| Sin nudos = 0. | Las bases dicen que un vacío no es cero: se publica una lectura de sensibilidad donde una cuerda sin nudos con extremo intacto (edición Large) vale 0. |
| La mayoría del corpus son quipus de ejecución costeños. | Los intervalos incluyen el plan (2000/2000) y la ejecución (2000/1880). |

### Quipu2Vec: qué tan bien aprendió

Evaluado en 58 fichas reservadas que la red nunca vio (15 % de cuerdas ocultas, 5 máscaras):

| Métrica | Quipu2Vec | Línea base trivial |
|---|---|---|
| Error absoluto de log(1 + valor) | **0.90** | 1.38 (mediana) |
| Acierto de color Ascher | **39 %** | 18 % (color más frecuente) |
| Acuerdo con QuipuBLAST (Spearman, 371 fichas) | ρ = 0.19 (p = 0.0002) | — |

La red generaliza a quipus no vistos, pero su acuerdo con el método estadístico es débil: por eso es
una señal secundaria y no entra en el ranking.

## Método

```mermaid
flowchart LR
  R[Ficha QU1001] -->|deriva| F["Firma en proporciones<br/>A/(A+B) · A₂=A₁ · C/(A+B) · C₂=C₁<br/>balance · eco de color · subsidiarias"]
  F --> S["QuipuBLAST<br/>ventanas A₁ B₁ A₂ B₂ + par C<br/>en cada ficha"]
  S --> P["puntaje × completitud × resolución"]
  P --> N["Nulos por permutación<br/>cuerdas y grupos"]
  N --> E["p · q (BH) · E-value"]
  E --> K["Clasificación<br/>compatible fuerte / compatible / ..."]
  K --> V["Controles: QU1001 · gemelos sintéticos ·<br/>falsos positivos · estabilidad"]
```

| Principio | Implementación |
|---|---|
| **No forzar los datos** | Cada intervalo objetivo contiene la hipótesis (2 000/2 000) *y* lo registrado (2 000/1 880). |
| **Invariancia de escala** | Sólo proporciones: un quipu puede contar decenas o miles. |
| **Ausente ≠ 0** | Sumas como cotas inferiores, completitud visible, contratos de datos que detienen el pipeline si un vacío se convierte en cero. |
| **Poca resolución, poca evidencia** | Factor de resolución: `3 + 3` no pesa lo mismo que `944 + 681`. |
| **Significancia honesta** | p de Phipson & Smyth (nunca cero), BH-FDR sobre fichas elegibles, E-values con los nulos específicos de cada ficha. |
| **Robustez** | 200 corridas con pesos y tolerancias perturbados; se reporta la frecuencia en el top 5. |

Detalle completo en **[docs/METODO.md](docs/METODO.md)**.

## Arquitectura

```mermaid
flowchart LR
  subgraph F[Fuentes oficiales]
    OQ[Open Quipu<br/>Medium + Large]
    HU[QU1001 + presentación<br/>de A. Rojas]
  end
  subgraph D[Ingeniería de datos]
    B[bronze<br/>SHA-256]
    S[silver<br/>ausente ≠ 0]
    G[gold<br/>colgantes · grupos · fichas]
    C{{contratos<br/>Pandera}}
    DG[[Dagster]]
  end
  subgraph M[Motor]
    Q[QuipuBLAST]
    N[nulos adaptativos<br/>p · q · E]
    T[controles]
  end
  subgraph AI[IA]
    Q2V[Quipu2Vec<br/>PyTorch CUDA]
    RAG[CRAG Gemini<br/>+ guardia numérica]
    MCP[servidor MCP]
    VIS[Quipu Vision]
  end
  W[Web 3D<br/>React · Three.js]
  API[FastAPI]
  OQ --> B --> S --> G
  HU --> B
  G -.- C
  DG -.- G
  G --> Q --> N --> T --> API --> W
  G --> Q2V --> W
  T --> RAG --> API
  T --> MCP
  HU --> VIS --> W
```

| Capa | Tecnología | Decisión de diseño |
|---|---|---|
| **Ingeniería de datos** | DuckDB · Parquet (zstd) · SQL por capas · Pandera · Dagster | Lakehouse reproducible bronze → silver → gold; manifiesto SHA-256 de cada fuente fijada a un commit; contratos que fallan en vez de producir resultados sobre datos inválidos. |
| **Motor estadístico** | NumPy vectorizado · SciPy | Un mismo kernel puntúa el orden real (B = 1) y lotes de miles de permutaciones; 408 fichas en ~0,1 s. |
| **Machine learning** | PyTorch (CUDA) · UMAP · MLflow · LanceDB | Transformer autosupervisado (modelado enmascarado de valores y colores) como **señal secundaria**; experimentos trazables e índice vectorial consultable. |
| **IA generativa** | Gemini · TF-IDF + embeddings | RAG correctivo con evaluación de relevancia, reescritura de consulta y negativa explícita; las cifras de evidencia se muestran directamente desde el motor. |
| **Agentes** | Model Context Protocol | Herramientas verificables (`scan_ficha`, `permutation_test`, `top_candidates`) para cualquier agente. |
| **Visión** | OpenCV · CIELAB · Needleman–Wunsch | Detección de cuerdas por líneas de barrido y alineamiento de la secuencia de colores con el registro. |
| **Producto** | React 19 · TypeScript · Three.js · FastAPI · Vercel | Render físico (fibra torcida, nudos decimales, oclusión ambiental); las cuerdas se leen **en vivo desde las fuentes oficiales**. |

## Inicio rápido

> Requisitos: Python 3.11+ · Node 20+ · GPU NVIDIA opcional.

```bash
git clone https://github.com/OwerLopez/KnotZero.git && cd KnotZero
python -m venv .venv && .venv/Scripts/activate      # Linux/macOS: source .venv/bin/activate
pip install -e ".[dev,api,ml,ai,vision,orchestration]"
```

| Comando | Qué hace | Tiempo |
|---|---|---|
| `knotzero all` | Descarga fuentes oficiales → lakehouse → QuipuBLAST + nulos + controles → reportes | ~8 min |
| `knotzero embed` | Entrena Quipu2Vec (GPU), registra en MLflow, indexa en LanceDB | ~1 min |
| `knotzero vision` | Lee la foto oficial de la réplica de Huánuco | ~5 s |
| `pytest` | Pruebas del motor, la guardia numérica, la visión y la API | ~5 s |
| `uvicorn knotzero.api.app:app` | API en `:8000` (requiere `GEMINI_API_KEY` en `.env` para el asistente) | — |
| `cd web && npm i && npm run dev` | Web en `:5173` con proxy a la API | — |
| `dagster dev -f orchestration/definitions.py` | Linaje de assets en `:3000` | — |
| `python -m knotzero.mcp_server` | Servidor MCP por stdio | — |

## Mesa de evidencia

- **Explorar fichas.** El alineamiento une roles entre Huánuco y cada candidato. El plano y el gemelo
  medido consultan la edición Large fijada por el manifiesto local. El visor señala los intervalos de
  anclaje, los datos ausentes y las discrepancias. QU1001 conserva su diagrama ilustrativo.
- **Validación interactiva.** «Barajar» ejecuta permutaciones de cuerdas en un Web Worker e informa
  el p de Monte Carlo al completar la muestra elegida. «Hipótesis» recalcula el orden por puntaje
  con la tolerancia, la completitud o una suma exacta seleccionadas por el usuario.
- **Historia, mapa y muro.** El recorrido animado dura 90 segundos. El mapa consulta servicios GIS
  oficiales del Proyecto Qhapaq Ñan, OCHA e INEI/SERFOR. El muro toma sus entradas del inventario y
  dibuja esquemas a partir de las cuerdas de Medium.
- **Lecturas y PDF.** La API genera la lectura por candidato con páginas citadas de Rojas y Murra.
  El PDF incluye el alineamiento, pruebas de azar y el cotejo cuerda por cuerda. La vista imprimible
  funciona también en un despliegue estático.

Para ejecutar la experiencia completa, instala los extras `api,ai`, ejecuta `knotzero all` y
`knotzero ocr`, compila la web con `npm ci` y `npm run build` desde `web/` y sirve ambos con
`uvicorn knotzero.api.app:app`. La lectura requiere `GEMINI_API_KEY` y las páginas OCR de Murra.
En Windows, con Poppler y el paquete de reconocimiento en español instalados, también puedes
producir el OCR localmente con `powershell -NoProfile -File scripts/ocr-murra-windows.ps1`.
El script lee el PDF descargado y conserva su paginación.

Si Frontend y FastAPI están desplegados por separado, configura `VITE_API_URL` durante la
compilación de la web. La configuración estática de Vercel sirve la búsqueda, la simulación,
el mapa, la historia, el muro y la vista imprimible. El visor medido, la lectura y el PDF
descargable se conectan a FastAPI.

Prueba de paridad en `web/` con `npm run test:engine` y Node 22 o superior. Usa los CSV
oficiales y comprueba puntuación, sumas, posiciones y elegibilidad contra la corrida Python
publicada. Consulta [la edición del corpus fijada](https://github.com/open-quipu/quipus/tree/00f56d77fd021ead55177dd046c34340638c2609/large)
y [las capas de Qhapaq Ñan](https://www.arcgis.com/home/item.html?id=1876015332a5453b976b3a847ed453c8).


## Estructura

```
src/knotzero/
├── data/          ingest (bronze) · lakehouse DuckDB (silver/gold en SQL) · contratos Pandera
├── core/          fichas · firma · QuipuBLAST · nulos · estadística · gemelos sintéticos
├── ml/            Quipu2Vec (PyTorch) · MLflow · LanceDB · UMAP
├── ai/            base de conocimiento · asistente CRAG (Gemini) · guardia numérica
├── vision/        lectura de cuerdas y colores desde fotografías
├── api/           FastAPI
├── mcp_server.py  herramientas MCP
├── pipeline.py    análisis de punta a punta
├── report.py      README y Uso del corpus generados desde los resultados
└── cli.py         knotzero ingest | build | analyze | embed | vision | report | all
orchestration/     Dagster
web/               React + TypeScript + Three.js
tests/             pytest
docs/              método · uso del corpus · referencias · guion del pitch
```

## Calidad e ingeniería

* **Reproducibilidad.** Fuentes fijadas a un commit, SHA-256 registrado, semillas deterministas por
  ficha; el bloque de resultados de este README se **genera** desde `artifacts/results.json`.
* **Contratos de datos.** Pandera valida la capa gold; posiciones contiguas, `n_known ≤ n_cords` y
  `value IS NULL ⇔ NOT value_known`.
* **Pruebas (46 en Python + 4 suites del navegador).** Unitarias (firma, invariancia de escala, ausente ≠ 0, p-valores nunca nulos, BH,
  guardia numérica, visión) y **de integridad sobre los datos reales**: reproducen el ejemplo
  oficial KH0002 de la guía (31 cuerdas, cuerdas T #7 y #14, valores 39 → 2 y 1, espaciados 0 / 6,5 /
  0 / 40 cm), la ficha de Huánuco (800/700/800/580/148/500/500 y subsidiarias 10 y 20) y
  recalculan desde el lakehouse cada suma publicada en el ranking; además API (incluido el historial del chat) y servidor MCP.
  Paridad navegador ↔ Python del laboratorio (`tests/test_structure.py` y `npm run test:structure`,
  con casos compartidos en `tests/fixtures/`). CI en GitHub Actions con `ruff` + `pytest` y las
  pruebas del navegador (`test:engine`, `test:assistant`, `test:structure`).
* **Verificación por nudos.** Con la edición Large se recalcula el valor de cada colgante desde
  sus nudos aceptados de los registros OKR y Ascher. En la edición fijada, los 24 802 colgantes
  arqueológicos con valor conocido concuerdan con el registro de nudos.
* **Gobernanza de datos.** El corpus **no se redistribuye** (bases, sección 8): se descarga de la
  fuente oficial; la web lo lee en tiempo de ejecución; el repositorio sólo contiene resultados derivados.
* **Despliegue continuo.** Cada push a `main` publica la web en Vercel.

## Documentación

| Documento | Contenido |
|---|---|
| [Método](docs/METODO.md) | Formalización del modelo, puntaje, nulos, controles y clasificación. |
| [Uso del corpus](docs/USO_DEL_CORPUS.md) | Fichas usadas, filtros, evidencias y fichas no evaluables (generado). |
| [Referencias](docs/REFERENCIAS.md) | Fuentes oficiales y bibliografía con DOI verificados. |
| [Pitch](docs/PITCH.md) | Guion de 3 minutos y respuestas a preguntas probables. |

## Límites

* Una coincidencia es **evidencia de una estructura compatible**, no una traducción del quipu ni una
  prueba de que registraba lo mismo.
* Las fichas sin cuatro grupos o sin una ventana con datos suficientes se reportan como **no evaluables**.
* Pesos y tolerancias son explícitos y públicos; su efecto se cuantifica con la estabilidad del ranking.
* Quipu2Vec y Quipu Vision son señales complementarias; el ranking oficial depende sólo del motor
  estadístico.

## Uso de herramientas de IA

Declaración exigida por las bases (sección 9): el equipo usó un asistente de IA generativa como
apoyo en la escritura de código y documentación. El diseño del método, la interpretación de los
resultados y la revisión de cada módulo son del equipo, que puede explicarlos y modificarlos en
vivo. Ningún resultado numérico del ranking es producido por un modelo de lenguaje: todos salen del
motor determinista y reproducible de este repositorio.

Las lecturas etnohistóricas se generan a partir de la ficha y de páginas de Alejo Rojas y
John V. Murra. El contrato de publicación exige una pregunta de investigación, citas verificables de
ambos autores y texto sin cifras. `scripts/precompute_readings.py` reanuda las lecturas publicadas en
`web/public/data/readings.json` con la corrida publicada como referencia y registra el modelo de cada
lectura. Por defecto usa Gemini y admite `--workers` según la cuota disponible. La alternativa local
`--local-model Qwen/Qwen3-4B-Instruct-2507` requiere PyTorch con CUDA, Transformers, Accelerate y
bitsandbytes. Las dos rutas aplican el mismo contrato de validación. Para las fichas pendientes,
la web solicita la lectura a la función en vivo si hay un proveedor disponible. Las lecturas
requieren revisión experta.

### Lector experimental de nudos

En Inicio, «Lector de nudos con IA experimental» clasifica los dígitos de una cuerda recortada
con ONNX Runtime Web. El modelo y el motor se descargan al iniciar una lectura. La imagen se procesa
en el navegador.

`python scripts/train_knot_reader.py` requiere el lakehouse construido, Pillow, NumPy, PyTorch con
CUDA, `onnx` y `onnxruntime`. El script dibuja cuerdas a partir de los valores conocidos de los
colgantes de Open Quipu Medium y reserva quipus completos para validación y prueba. Elige la época
con mayor exactitud de número completo en validación, compara las salidas de ONNX con PyTorch y
calcula la exactitud final con el modelo exportado. Publica el modelo, los ejemplos y las métricas
en `web/public/knot-reader/`.
El porcentaje principal exige acertar todos los dígitos de un render. El experimento queda fuera
de la evidencia de QuipuBLAST y su evaluación cubre imágenes sintéticas.

## Créditos y licencia

* Datos: [Open Quipu](https://github.com/open-quipu/quipus) (MIT), basado en
  [Open Khipu Repository 2.1.0](https://doi.org/10.5281/zenodo.18025748).
* Modelo etnohistórico y ficha de referencia: Alejo Rojas · Hackatón Global del Quipu 2026.
* Código bajo licencia [MIT](LICENSE).
