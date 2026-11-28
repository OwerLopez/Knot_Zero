# KnotZero · QuipuBLAST

**Búsqueda estadística de la firma del Quipu de Huánuco (1549) en 600 quipus arqueológicos,
con gemelos digitales 3D.**

**Demo en vivo: https://knotzero-quipu.vercel.app** · Repositorio: https://github.com/OwerLopez/KnotZero

> Hackatón Global del Quipu 2026 · pregunta principal: **Nivel 2** (los cinco quipus que mejor
> representan el género del modelo y su evidencia), con respuesta integrada a los niveles 1 y 3.

KnotZero lleva a los quipus una idea probada en otra ciencia: igual que **BLAST** busca un gen en
un genoma y dice si la coincidencia es real o casual (*E-value*), **QuipuBLAST** busca la estructura
de Huánuco — dos bloques `(A + B) + C` — en cada ficha del corpus y mide, con permutaciones, si lo
encontrado supera al azar.

<!-- RESULTS:START -->
## Resultados (corrida reproducible, semilla fija)

* **408** fichas evaluadas de 587 (179 no evaluables por tener menos de 4 grupos).
* **Control positivo:** QU1001 obtiene puntaje 1.00 y supera a sus mezclas (p = 0.001 cuerdas · 0.002 grupos).
* **Potencia:** un gemelo de Huánuco escondido en fichas reales se recupera en el 90% de los casos aun con 20% de ruido; tasa de falsos positivos en fichas mezcladas: 0% (α = 0.05).
* **No es casualidad:** por azar esperaríamos ~20.4 fichas con p ≤ 0.05; observamos **71**; 22 sobreviven la corrección BH (q ≤ 0.10).
* Estados: Compatible fuerte 4, Compatible 8, Parecido, no significativo 34, No compatible 314, No evaluable 48.

### Los cinco quipus que mejor representan el modelo

| # | Quipu | KH | Procedencia | Bloques (A+B)+C | Puntaje | E-value | p grupos | Estab. top-5 |
|---|---|---|---|---|---|---|---|---|
| 1 | QU0477 | KH0492 | Incahuasi | (944 + 681) + 518 · (788 + 658) + 508 | 0.859 | 0.41 | 0.021 | 94% |
| 2 | QU0226 | KH0232 | — | (46 + 40) + 29 · (43 + 32) + 31 | 0.841 | 0.82 | 0.003 | 96% |
| 3 | QU0161 | KH0165 | Ocucaje | (6330 + 6330) + 103 · (6330 + 5471) + 99 | 0.773 | 1.63 | 0.007 | 57% |
| 4 | QU0487 | KH0502 | Incahuasi | (≥2910 + ≥1847) + ≥1737 · (≥2875 + ≥2953) + ≥1690 | 0.750 | 0.82 | 0.008 | 32% |
| 5 | QU0240 | KH0247 | Leymebamba | (17836 + 14592) + 8441 · (16293 + 12928) + 9446 | 0.728 | 0.41 | 0.007 | 20% |

Huánuco (referencia): (800 + 700) + 500 · (800 + 580) + 500. `≥` = suma con valores ausentes (cota inferior).
<!-- RESULTS:END -->

## Qué responde

| Pregunta | Cómo la responde KnotZero |
|---|---|
| **1 · Patrones compatibles** | Escaneo de todas las fichas: 7 componentes estructurales, numéricos y cromáticos, con estado por ficha (`compatible_fuerte`, `compatible`, `parecido_no_significativo`, `no_compatible`, `no_evaluable`). |
| **2 · Cinco mejores quipus** | Ranking explicable: puntaje desglosado, completitud, E-value, dos modelos nulos y estabilidad del top 5 bajo parámetros perturbados. La web explica por qué el 5.º supera al 6.º. |
| **3 · ¿Regularidad o coincidencia?** | Mezcla de cuerdas (pedida en las bases) y mezcla de grupos (más exigente), 999 permutaciones, q-valores BH, control positivo con QU1001, gemelos sintéticos para medir potencia y tasa de falsos positivos. |

## Arquitectura

```mermaid
flowchart LR
  subgraph F[Fuentes oficiales]
    OQ[Open Quipu<br/>Medium + Large<br/>commit fijado]
    HU[Ficha QU1001 +<br/>presentación Rojas]
  end
  subgraph D[Ingeniería de datos]
    B[bronze<br/>copia fiel + SHA-256]
    S[silver<br/>tipos · ausente ≠ 0]
    G[gold<br/>colgantes · grupos · fichas · colores]
    C{{contratos Pandera}}
    DG[[Dagster<br/>linaje de assets]]
  end
  subgraph M[Motor estadístico]
    MO[firma derivada de QU1001]
    Q[QuipuBLAST<br/>búsqueda local vectorizada]
    N[nulos por permutación adaptativos<br/>p · q BH · E-value]
    T[controles: QU1001 · gemelos<br/>sintéticos · estabilidad]
  end
  subgraph AI[IA]
    Q2V[Quipu2Vec<br/>Transformer en GPU]
    ML[(MLflow)]
    LDB[(LanceDB)]
    RAG[asistente CRAG Gemini<br/>+ guardia numérica]
    MCP[servidor MCP]
    VIS[Quipu Vision<br/>foto → registro]
  end
  API[FastAPI]
  W[Web 3D<br/>React + Three.js]
  OQ --> B
  HU --> B
  B --> S --> G
  G -.valida.- C
  DG -.orquesta.- G
  G --> MO --> Q --> N --> T
  G --> Q2V --> ML
  Q2V --> LDB
  T --> RAG
  T --> MCP
  HU --> VIS
  T --> API --> W
  RAG --> API
  Q2V --> W
  VIS --> W
```

| Capa | Tecnología | Qué aporta |
|---|---|---|
| Ingeniería de datos | DuckDB, Parquet (zstd), SQL por capas, Pandera, Dagster | Lakehouse bronze/silver/gold reproducible, contratos que impiden leer un vacío como cero, linaje visible, manifiesto SHA-256 de cada fuente. |
| Motor | NumPy vectorizado, SciPy | Búsqueda local tipo BLAST sobre 408 fichas en 0.1 s; nulos por permutación (999 → 19 999 adaptativas), BH-FDR, E-values. |
| Validación | Simulación | Control positivo, gemelos sintéticos de Huánuco (potencia), falsos positivos, estabilidad del ranking. |
| ML | PyTorch (CUDA), UMAP, MLflow, LanceDB | Quipu2Vec: Transformer autosupervisado (modelado enmascarado de valores y colores); galaxia 3D; vecinos de Huánuco como señal secundaria. |
| IA generativa | Gemini (google-genai), TF-IDF + embeddings | Asistente con RAG correctivo, citas obligatorias y **guardia numérica**: ninguna cifra sin respaldo llega al usuario. |
| Agentes | Model Context Protocol | Servidor MCP: cualquier agente puede consultar fichas, correr QuipuBLAST y pedir tests de azar. |
| Visión | OpenCV, CIELAB, Needleman–Wunsch | Lectura de cuerdas y colores desde la foto de la réplica (29 detectadas vs 28 registradas). |
| Producto | FastAPI, React, TypeScript, Three.js | Gemelo 3D con nudos decimales y colores Ascher oficiales; ranking, validación, galaxia, visión y asistente. |

```
src/knotzero/
  data/        ingest (bronze) · lakehouse DuckDB (silver/gold en SQL) · contratos de datos
  core/        fichas · firma · QuipuBLAST · nulos · estadística · gemelos sintéticos
  ml/          Quipu2Vec (PyTorch) + MLflow + LanceDB + UMAP
  ai/          base de conocimiento · asistente CRAG (Gemini) · guardia numérica
  vision/      lectura de cuerdas y colores desde fotografías
  api/         FastAPI (ranking, escaneo y permutación en vivo, asistente)
  mcp_server.py  herramientas MCP sobre el motor
  pipeline.py  análisis completo → artifacts/results.json y JSON de la web
  cli.py       knotzero ingest | build | analyze | embed | vision | report | all
orchestration/ Dagster (grafo de assets con linaje)
web/           React + TypeScript + Three.js
tests/         pytest (motor, guardia numérica, API)
docs/          método, uso del corpus, referencias
```

## Reproducir

Requisitos: Python 3.11+, Node 20+. GPU NVIDIA opcional (Quipu2Vec cae a CPU sin ella).

```bash
python -m venv .venv
.venv/Scripts/activate        # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -e ".[dev,api,ml,ai,vision,orchestration]"
knotzero all                  # fuentes oficiales → lakehouse → QuipuBLAST + nulos + controles
knotzero embed                # Quipu2Vec (GPU) → MLflow, LanceDB, galaxia 3D
knotzero vision               # lectura de la foto oficial de la réplica
pytest
```

```bash
cp .env.example .env          # agrega GEMINI_API_KEY para el asistente
uvicorn knotzero.api.app:app --port 8000
cd web && npm install && npm run dev      # http://localhost:5173 (proxy /api → :8000)
```

Opcionales: `dagster dev -f orchestration/definitions.py` (linaje en http://localhost:3000) ·
`python -m knotzero.mcp_server` (servidor MCP por stdio) · `mlflow ui --backend-store-uri sqlite:///data/mlflow.db`.

Los datos oficiales se descargan a `data/` y **no se versionan** (bases, sección 8). La web
lee las cuerdas en tiempo de ejecución desde las fuentes oficiales; el repositorio sólo contiene
resultados derivados. Semillas fijas: resultados reproducibles.

## Documentación

* [Método](docs/METODO.md) — formalización del modelo, puntaje, nulos y controles.
* [Uso del corpus](docs/USO_DEL_CORPUS.md) — qué fichas se usaron, filtros y evidencias.
* [Referencias](docs/REFERENCIAS.md) — fuentes oficiales y bibliografía con DOI verificados.

## Límites

* Una coincidencia es **evidencia de una estructura compatible**, no una traducción del quipu ni una
  prueba de que registraba lo mismo.
* Los grupos se toman de `okr_group_id` del corpus; 179 fichas tienen menos de 4 grupos de
  colgantes y se reportan como no evaluables, no como negativas.
* Los valores ausentes nunca se cuentan como cero: las sumas afectadas son cotas inferiores y
  reducen la completitud del candidato.
* Los pesos y tolerancias son una elección explícita y pública; por eso se reporta la estabilidad
  del ranking bajo perturbaciones.

## Uso de herramientas de IA

Declaración exigida por las bases (sección 9): el equipo usó un asistente de IA generativa como
apoyo en la escritura de código y documentación. El diseño del método, la interpretación de
resultados y la revisión de cada módulo son del equipo, que puede explicarlos y modificarlos en
vivo. Ningún resultado numérico es producido por un modelo de lenguaje: todos salen del motor
determinista y reproducible de este repositorio.

## Licencia

Código bajo licencia [MIT](LICENSE). Los datos pertenecen a sus fuentes (Open Quipu, MIT; Open
Khipu Repository 2.1.0) y se descargan desde ellas; no se redistribuyen en este repositorio.
