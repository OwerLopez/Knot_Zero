# Método: QuipuBLAST

## 1. Formalización del modelo de Huánuco

La guía del modelo (bases del reto) agrupa las cuerdas de la ficha de referencia **QU1001** así:

| Bloque | A (grupo) | B (grupo) | C (cuerda) | Total |
|---|---|---|---|---|
| Servicios estatales | cuerdas 1–2 = **800** | cuerdas 3–6 = **700** | cuerda 25 = **500** | **2 000** |
| Servicios locales | cuerdas 7–12 = **800** | cuerdas 13–21 = **580** | cuerda 26 = **500** | **1 880** |

La firma **se deriva automáticamente** de la ficha oficial (`src/knotzero/core/motif.py`); no hay
números escritos a mano. Se expresa en **proporciones** (invariante a escala), porque un quipu
comparable puede registrar otra magnitud (decenas, miles):

| Componente | Definición | Intervalo objetivo | Peso |
|---|---|---|---|
| Balance | min(total₁,total₂) / max(total₁,total₂) | [0.94, 1.00] (con C) · [0.92, 1.00] (sin C) | 0.25 |
| Proporción de cabeza | A / (A+B) en cada bloque | [0.533, 0.580] | 0.20 |
| Igualdad de cabezas | A₂ / A₁ | [1.00, 1.00] | 0.15 |
| Proporción de C | C / (A+B) | [0.333, 0.362] | 0.15 |
| Igualdad de C | C₂ / C₁ | [1.00, 1.00] | 0.10 |
| Eco de color | colores de C₁,C₂ = colores de las 2 primeras cuerdas de A₁ (W, W:KB) | sí | 0.10 |
| Subsidiarias | el grupo B₁ tiene subsidiarias (3.1 y 4.1) | sí | 0.05 |

Cada intervalo contiene **la hipótesis (bloques de 2 000/2 000) y lo que realmente registra la
ficha (2 000/1 880)**: no forzamos los datos a coincidir con la hipótesis.

Similitud por componente: 1 dentro del intervalo; fuera, decae como una gaussiana de la distancia
logarítmica (σ = 0.10, es decir ~10 % de desvío → 0.61).

## 2. Búsqueda local (tipo BLAST)

Para cada ficha del corpus se recorren **todas las ventanas de 4 grupos contiguos** (A₁ B₁ A₂ B₂)
y, para cada una, los pares de cuerdas adyacentes (C₁, C₂) en las 16 posiciones siguientes. El
puntaje de la ventana es:

```
puntaje = Σ wᵢ · similitudᵢ          (0..1, comparable con QU1001 = 1.0)
ajustado = puntaje × completitud × resolución
```

* **Completitud** = cuerdas con valor conocido / cuerdas usadas. **Un vacío no es cero**: las sumas
  con faltantes se reportan como *cotas inferiores* (`[suma_conocida, +∞)`) y el candidato se marca.
* **Resolución** = 1 − e^(−total/50): con sumas muy pequeñas (p. ej. 3+3) una proporción casi no
  tiene precisión, así que su evidencia pesa menos.

## 3. ¿Regularidad o coincidencia? (pregunta 3)

Dos modelos nulos por ficha, con presupuestos fijos para una corrida.

1. **Mezcla de cuerdas** (el control pedido en las bases): se baraja el orden de los colgantes
   dentro de la ficha, manteniendo juntos valor, color y subsidiarias de cada cuerda; los tamaños de
   grupo quedan fijos.
2. **Mezcla de grupos** (más exigente): se baraja el orden de los grupos con su contenido intacto.
   Pregunta si importa la *posición* de los bloques y no sólo sus sumas.

p = (1 + b) / (N + 1) (Phipson & Smyth, 2010) · q-valores de Benjamini–Hochberg (1995) sobre
todas las fichas evaluables. Para un puntaje umbral s, el E-value suma las probabilidades
empíricas de que cada ficha supere s bajo su propia distribución nula de cuerdas. El numerador
de la estimación tiene una resolución de una permutación.

## 4. Controles

* **Control positivo**: QU1001 debe obtener puntaje 1.0 y ser significativa frente a sus mezclas.
* **Gemelos sintéticos (análisis de potencia)**: se inserta una copia de Huánuco re-escalada, con
  ruido multiplicativo (0–20 %) y valores borrados (0–25 %), dentro de fichas reales; se mide qué
  fracción recupera el método con p ≤ 0.05. Inferencia basada en simulación (Cranmer et al., 2020).
* **Tasa de falsos positivos**: fichas reales mezcladas (sin estructura) no deberían salir
  significativas más que el α nominal.
* **Estabilidad del ranking**: 200 corridas con pesos (Dirichlet) y σ perturbados; se reporta la
  frecuencia con que cada ficha queda en el top 5.

## 5. Clasificación

| Estado | Regla |
|---|---|
| `compatible_fuerte` | puntaje ≥ 0.75 · q (mezcla de cuerdas) ≤ 0.10 · p (mezcla de grupos) ≤ 0.05 · supera al menos 90 % de los motivos señuelo |
| `compatible` | puntaje ≥ 0.60 · q (cuerdas) ≤ 0.10 · p (grupos) ≤ 0.05 |
| `parecido_no_significativo` | puntaje ≥ 0.60 pero no supera el nulo |
| `no_compatible` | puntaje < 0.60 |
| `no_evaluable` | < 4 grupos de colgantes o completitud < 0.5 |

**Una coincidencia es evidencia de una estructura compatible, no una traducción del quipu ni una
prueba de que registraba lo mismo** (bases del reto).

## 6. Contexto etnohistórico

* **La fuente.** En 1549 los chupaychos (chupachos) de Huánuco declararon ante la visita colonial
  los servicios que prestaban al Inca. La presentación de Alejo Rojas ordena ese testimonio en un
  protocolo de cuerdas: albañiles y agricultores (400 + 400), yanaconas (150 + 150), mitmas a
  Chachapoyas y Quito (200 + 200), mineros, recolectores, tejedores, pastores, productores,
  cazadores y artesanos, más soldados y hamaqueros (500) y agricultores locales (500).
* **El modelo.** Dos tramos con la misma arquitectura `(A + B) + C`: estatal `(800 + 700) + 500 =
  2 000` y local `(800 + 580) + 500 = 1 880`. Las cuerdas 22–24 se conservan en la ficha pero
  quedan **fuera de la suma**, y las subsidiarias 3.1 y 4.1 (10 y 20) **no entran en los subtotales**.
  KnotZero respeta ambas reglas.
* **El 4 000 no es la división estatal/local.** Es una referencia administrativa: cuatro *waranqas*
  (agrupaciones nominales de mil unidades domésticas), dos a cada lado del Huallaga (Murra, 1983).
  Por eso no buscamos totales de 4 000 ni bloques de exactamente 2 000: buscamos la **arquitectura**.
* **Lo que no afirmamos.** Que QU0477 (Incahuasi) comparta la estructura de Huánuco no implica que
  registre servicios laborales ni población chupaycho; Incahuasi fue un centro administrativo inca
  del valle de Cañete, lo que hace verosímil —no demostrado— un registro de tipo administrativo.

## 7. Lista de verificación de la guía del modelo

| La guía pide | Cómo lo cumple KnotZero |
|---|---|
| Conservar el orden de los colgantes dentro de cada ficha | Orden por `recorded_order` (desempate por id) dentro de cada ficha KH; nunca se mezclan fichas. |
| Revisar saltos o repeticiones antes de formar bloques | `gold.ficha.order_repeats` y `order_gaps`; se reportan por candidato y en el resumen del corpus. |
| El ordinal y la distancia al punto de unión son medidas distintas | Se usa sólo el ordinal; la distancia física no entra en el puntaje. |
| Sumar por bloque y comparar proporciones con el total | Componentes de balance, A/(A+B), C/(A+B) en escala logarítmica. |
| Si falta un valor, el bloque está incompleto: un vacío no es cero | Sumas como cotas inferiores (`≥`), completitud por ventana, contrato de datos que lo impone. |
| Buscar repeticiones y contrastes de color; "series de tres" | Eco de color en el puntaje + diagnóstico de estructura cromática: patrón canonizado, contraste entre grupos y series de tres. |
| No suponer que un color equivale a un servicio | Los patrones se comparan **hasta un reetiquetado** (canonización por primera aparición). |
| `group_spacing_cm`: leerlo una vez por grupo; vacío ≠ 0 | Se lee por grupo, se muestra en el diagrama de ficha ("s/d" si falta); no entra en el puntaje porque en Huánuco es ilustrativo. |
| Definir qué cuenta como parecido **antes** de recorrer el corpus | La firma se deriva sólo de QU1001 y sus intervalos se fijan antes del escaneo. |
| Mostrar los cinco mejores con cuerdas, valores, color y faltantes | Ranking + gemelo 3D + diagrama de ficha + panel de evidencia. |
| Mezclar cuerdas manteniendo juntas sus características y aplicar la misma regla | Nulo de mezcla de cuerdas (valor, color y subsidiarias viajan juntos) y conteo de coincidencias en el corpus real vs. barajado. |
| Reportar los casos que no se pudieron evaluar | Fichas no evaluables listadas con su motivo en [Uso del corpus](USO_DEL_CORPUS.md). |
| Una coincidencia no es una traducción | Advertencia en la web, el README y el asistente. |


## Ajustes por las respuestas del autor del modelo (28-nov-2026)

* **Orden mayor.** Alejo Rojas indicó que el orden de los grupos es más determinante. El nulo de grupos
  tiene poca resolución (4-8 grupos por ficha) y ningún q de grupos sobrevive BH; por eso se exige su p sin
  corregir (≤ 0.05) en conjunción con el q de cuerdas. La regla conjunta es más estricta que cada una.
* **Categorías.** Dentro de cada grupo, una categoría es una serie de colgantes contiguos del mismo color
  («el grupo manda sobre el color»). En QU1001 reproduce las seis categorías locales. Es diagnóstico.
* **Sin nudos = 0.** Las bases piden no contar un vacío como cero. La lectura alternativa convierte en 0
  sólo las colgantes `no_knots` con extremo intacto según `okr_cord.TERMINATION` (K, U, D, TT); las rotas
  (B), cortadas (C), deshilachadas (R) o sin dato siguen desconocidas. Corre con el mismo motor, umbrales
  y presupuesto de mezclas, y se publica en `results.json → zero_reading`.

## 8. Laboratorio de estructuras (búsqueda general)

Para no limitar el análisis a una sola firma, el laboratorio busca un patrón definido por el usuario:
`k` grupos contiguos (2 ≤ k ≤ 8) con sumas objetivo `t₁ … t_k`.

* **Similitud por grupo:** `s_d = exp(−ln²(o_d / e_d) / 2σ²)`, con `o_d / e_d` = participación observada
  sobre la esperada (modo proporciones, invariante a escala) o suma observada sobre la esperada
  (modo valores exactos). Una suma no positiva da 0.
* **Cuerda total (opcional):** la mejor similitud entre la suma de la ventana y una de las `h` cuerdas
  conocidas que siguen a la ventana; entra como un término más del promedio.
* **Puntaje:** promedio de similitudes × completitud de la ventana; bajo la completitud mínima la
  ventana no es elegible. Se toma la mejor ventana de izquierda a derecha, sin invertir.
* **Nulo:** N mezclas de las cuerdas de la ficha con los tamaños de grupo fijos (igual que el nulo de
  cuerdas oficial); `p = (1 + #≥) / (1 + N)`; `q` de Benjamini–Hochberg sobre todas las fichas elegibles.
* **Paridad:** el motor del navegador y el de Python comparten generador (mulberry32) y semilla por
  ficha (FNV-1a), por lo que producen los mismos p; lo verifican `tests/test_structure.py` y
  `web/scripts/verify-structure.mjs` con casos compartidos.
