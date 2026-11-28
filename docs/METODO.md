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

Dos modelos nulos por ficha, con 999 permutaciones cada uno:

1. **Mezcla de cuerdas** (el control pedido en las bases): se baraja el orden de los colgantes
   dentro de la ficha, manteniendo juntos valor, color y subsidiarias de cada cuerda; los tamaños de
   grupo quedan fijos.
2. **Mezcla de grupos** (más exigente): se baraja el orden de los grupos con su contenido intacto.
   Pregunta si importa la *posición* de los bloques y no sólo sus sumas.

p = (1 + b) / (N + 1) (Phipson & Smyth, 2010) · q-valores de Benjamini–Hochberg (1995) sobre
todas las fichas evaluadas · **E-value = p × m**: número esperado de fichas igual de buenas sólo por
azar en todo el corpus.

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
| `compatible_fuerte` | puntaje ≥ 0.75 · q (mezcla de cuerdas) ≤ 0.10 · p (mezcla de grupos) ≤ 0.05 |
| `compatible` | puntaje ≥ 0.60 · q ≤ 0.10 |
| `parecido_no_significativo` | puntaje ≥ 0.60 pero no supera el nulo |
| `no_compatible` | puntaje < 0.60 |
| `no_evaluable` | < 4 grupos de colgantes o completitud < 0.5 |

**Una coincidencia es evidencia de una estructura compatible, no una traducción del quipu ni una
prueba de que registraba lo mismo** (bases del reto).
