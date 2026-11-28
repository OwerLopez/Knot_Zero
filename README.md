# KnotZero · QuipuBLAST

**Búsqueda estadística de la firma del Quipu de Huánuco (1549) en 600 quipus arqueológicos,
con gemelos digitales 3D.**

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
  subgraph Fuentes oficiales
    OQ[Open Quipu<br/>Medium + Large<br/>commit fijado]
    HU[Ficha QU1001<br/>Huánuco]
  end
  subgraph Lakehouse DuckDB
    B[bronze<br/>copia fiel + SHA-256]
    S[silver<br/>tipos · ausente ≠ 0]
    G[gold<br/>colgantes · grupos · fichas · colores]
    C{{contratos Pandera}}
  end
  subgraph Motor
    M[firma derivada<br/>de QU1001]
    Q[QuipuBLAST<br/>búsqueda local vectorizada]
    N[nulos por permutación<br/>p · q BH · E-value]
    T[controles<br/>gemelos sintéticos · estabilidad]
  end
  W[Web 3D<br/>React + Three.js]
  OQ --> B
  HU --> B
  B --> S --> G
  G -.valida.- C
  G --> M --> Q --> N --> T --> W
```

```
src/knotzero/
  data/       ingest (bronze) · lakehouse DuckDB (silver/gold en SQL) · contratos de datos
  core/       fichas · firma · QuipuBLAST · nulos · estadística · gemelos sintéticos
  pipeline.py análisis completo → artifacts/results.json y JSON de la web
  cli.py      knotzero ingest | build | analyze | all
web/          React + TypeScript + Three.js (gemelo 3D, ranking, validación, método)
tests/        pytest (firma, invariancia de escala, ausente ≠ 0, nulos, BH)
docs/         método, uso del corpus, referencias
```

## Reproducir

Requisitos: Python 3.11+ y Node 20+.

```bash
python -m venv .venv
.venv/Scripts/activate        # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -e ".[dev]"
knotzero all                  # descarga fuentes oficiales, construye el lakehouse y analiza
pytest
```

```bash
cd web
npm install
npm run dev                   # http://localhost:5173
```

`knotzero all` descarga los datos oficiales a `data/` (no se versionan: bases, sección 8),
registra su SHA-256 en `data/raw/manifest.json` y genera `artifacts/results.json` y los JSON de
`web/public/data/` (sólo resultados derivados y las cuerdas de los candidatos mostrados).
La corrida completa toma ~6 minutos en un portátil (semilla fija: resultados reproducibles).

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
