# Guion del pitch (3 min + 2 min de preguntas)

> Las bases indican 5 + 3 en una sección y 3 + 2 en el cronograma: este guion entra en 3 minutos
> y tiene un bloque opcional de 2 minutos.

## 0:00 – 0:30 · El problema
"En 1549 los chupachos declararon cuánta gente daban al Inca. El modelo de Alejo Rojas propone
que ese registro se ordenó en dos bloques: (800 + 700) + 500 y (800 + 580) + 500.
La pregunta es: **¿hay quipus arqueológicos con esa misma estructura, y cómo sabemos que no es
casualidad?**"

## 0:30 – 1:00 · La idea
"La genética resolvió este problema hace 35 años: BLAST busca un gen en un genoma y dice si la
coincidencia es real con un E-value. **Hicimos QuipuBLAST**: la consulta es la firma de Huánuco,
la base de datos son las 587 fichas del corpus."
→ Mostrar el gemelo 3D de QU1001 con los bloques A₁ B₁ A₂ B₂ y C iluminados.

## 1:00 – 1:45 · El resultado (demo en vivo)
1. Abrir **QU0477 (Incahuasi, KH0492)**: (944 + 681) + 518 · (788 + 658) + 508 — la misma
   arquitectura que Huánuco, en un centro administrativo inca, con colores que hacen eco.
2. Pestaña **Validación**: el orden real frente a las mezclas.
3. **Ranking**: por qué el 5.º supera al 6.º (mezcla de grupos y estabilidad).

## 1:45 – 2:30 · ¿Por qué creerlo?
* Control positivo: Huánuco escondido en fichas reales se recupera en el 90 % del escenario con 20 % de ruido y sin valores ausentes.
* Calibración en fichas mezcladas: muestra la fracción observada en Validación y compárala con el nivel nominal.
* Un vacío nunca es un cero: sumas como cotas inferiores y completitud visible.
* 179 fichas no evaluables se reportan, no se esconden.

## 2:30 – 3:00 · Lo que dejamos
"Un lakehouse reproducible, un motor abierto, un servidor MCP para que cualquier agente consulte
quipus, un asistente que no puede inventar cifras y un lector de fotos de quipus. Todo MIT.
**Una coincidencia es evidencia de estructura compatible, no una traducción.**"

## Bloque opcional (2 min)
* Galaxia Quipu2Vec: Transformer entrenado en GPU; los vecinos de Huánuco que coinciden con el ranking.
* Quipu Vision: 29 cuerdas detectadas vs 28 registradas en la foto de la réplica.
* Pregúntale al quipu: respuesta con citas y guardia numérica.

## Preguntas probables
| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué esos pesos? | Son explícitos y públicos; la estabilidad bajo 200 perturbaciones muestra qué candidatos no dependen de ellos. |
| ¿No encuentra patrones en todo? | Por eso hay dos nulos, BH-FDR y E-values: una regla ingenua da 141 "coincidencias" en 60 quipus; tras los controles quedan pocas. |
| ¿Y los valores ausentes? | Nunca se suman como cero: cotas inferiores, completitud y estado "no evaluable". |
| ¿Qué hizo la IA? | La IA explica y lee fotos; ningún número del ranking sale de un modelo de lenguaje. |
