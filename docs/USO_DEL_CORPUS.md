# Uso del corpus

## Qué quipus usamos

* **Corpus:** Open Quipu *Medium*, 600 entradas QU de inventario y 587 fichas KH de 582 identificadores QU con colgantes. Se registran 37526 colgantes de nivel 1 (24802 con valor conocido).
* **Referencia:** ficha QU1001 (reproducción moderna de Huánuco) — sólo para derivar la firma y como control positivo; **no** compite en el ranking.
* **Enriquecimiento:** edición *Large* → diccionario oficial de colores Ascher (ISCC-NBS → sRGB) para el gemelo 3D.

## Cómo filtramos

1. Unidad de análisis = ficha (quipu + registro KH); el orden se toma de `recorded_order` (desempate por id).
2. Sólo colgantes de nivel 1 forman la secuencia; las subsidiarias se cuentan por cuerda.
3. Grupos = corridas contiguas de `okr_group_id`.
4. Escaneadas: fichas con ≥ 4 grupos (408). Evaluables con una ventana que cumple la completitud mínima: 371. No evaluables: 216 (se listan abajo con su motivo).
5. Valores con `value_status` ≠ `available` se tratan como **desconocidos**, nunca como cero (regla de las bases). Como sensibilidad se publica la lectura de A. Rojas «sin nudos = 0»: una colgante `no_knots` vale 0 sólo si la edición Large registra su extremo intacto (`TERMINATION` K, U, D o TT).
6. Sin muestreo: se evalúa el corpus completo; las permutaciones usan semillas fijas por ficha.

## Qué evidencias obtuvimos

| # | Quipu | KH | Procedencia | Bloques (A+B)+C | Puntaje | E-value | p grupos | Estab. top-5 | Patrón de color |
|---|---|---|---|---|---|---|---|---|---|
| 1 | QU0477 | KH0492 | Incahuasi | (944 + 681) + 518 · (788 + 658) + 508 | 0.859 | 0.07 | 0.021 | 94% | 52% |
| 2 | QU0226 | KH0232 | — | (46 + 40) + 29 · (43 + 32) + 31 | 0.841 | 0.12 | 0.003 | 96% | 37% |
| 3 | QU0487 | KH0502 | Incahuasi | (≥2910 + ≥1847) + 1737 · (2875 + 2953) + 1690 | 0.750 | 1.93 | 0.008 | 32% | 41% |
| 4 | QU0161 | KH0165 | Ocucaje | (6330 + 6330) + 103 · (6330 + 5471) + 99 | 0.773 | 0.78 | 0.007 | 57% | 44% |
| 5 | QU0212 | KH0218 | probably Central Coast Late Period | (114 + 114) + 2 · (124 + 112) + 2 | 0.735 | 2.33 | 0.019 | 4% | 37% |
| 6 | QU0240 | KH0247 | Leymebamba | (17836 + 14592) + 8441 · (16293 + 12928) + 9446 | 0.728 | 2.58 | 0.007 | 20% | 26% |
| 7 | QU0501 | KH0516 | Incahuasi | (228 + 199) + 26 · (199 + 189) + 28 | 0.721 | 2.81 | 0.017 | 8% | 23% |
| 8 | QU0312 | KH0325 | Santa | (≥96 + 81) + 4 · (99 + 97) + 4 | 0.684 | 4.69 | 0.012 | 0% | 20% |
| 9 | QU0078 | KH0081 | Monte de Cacatilla, Valle de Nazca | (2212 + ≥1852) + 98 · (2250 + 1740) + 33 | 0.671 | 5.68 | 0.028 | 0% | 30% |
| 10 | QU0451 | KH0466 | Ica | (264 + 235) + 35 · (262 + 330) + 34 | 0.619 | 11.39 | 0.006 | 0% | 38% |

Distribución de estados: Compatible fuerte: 3, Compatible: 7, Parecido, no significativo: 36, No compatible: 325, No evaluable: 216.

## Fichas no evaluables

| Ficha | KH | Colgantes | Grupos | Motivo |
|---|---|---|---|---|
| QU0002#1 | KH0003 | 7 | 3 | menos de 4 grupos de colgantes |
| QU0003#1 | KH0004 | 7 | 2 | menos de 4 grupos de colgantes |
| QU0011#1 | KH0012 | 15 | 2 | menos de 4 grupos de colgantes |
| QU0014#1 | KH0015 | 42 | 1 | menos de 4 grupos de colgantes |
| QU0015#1 | KH0016 | 12 | 3 | menos de 4 grupos de colgantes |
| QU0016#1 | KH0017 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0017#1 | KH0018 | 20 | 2 | menos de 4 grupos de colgantes |
| QU0018#1 | KH0019 | 9 | 1 | menos de 4 grupos de colgantes |
| QU0019#1 | KH0020 | 9 | 2 | menos de 4 grupos de colgantes |
| QU0020#1 | KH0021 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0023#1 | KH0024 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0024#1 | KH0025 | 3 | 1 | menos de 4 grupos de colgantes |
| QU0025#1 | KH0026 | 2 | 2 | menos de 4 grupos de colgantes |
| QU0034#1 | KH0035 | 12 | 1 | menos de 4 grupos de colgantes |
| QU0038#1 | KH0039 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0039#1 | KH0040 | 21 | 3 | menos de 4 grupos de colgantes |
| QU0040#1 | KH0041 | 9 | 3 | menos de 4 grupos de colgantes |
| QU0043#1 | KH0044 | 4 | 1 | menos de 4 grupos de colgantes |
| QU0050#1 | KH0051 | 27 | 3 | menos de 4 grupos de colgantes |
| QU0052#1 | KH0053 | 11 | 3 | menos de 4 grupos de colgantes |
| QU0053#1 | KH0054 | 27 | 3 | menos de 4 grupos de colgantes |
| QU0059#1 | KH0060 | 61 | 3 | menos de 4 grupos de colgantes |
| QU0063#1 | KH0064 | 20 | 2 | menos de 4 grupos de colgantes |
| QU0065#1 | KH0066 | 3 | 1 | menos de 4 grupos de colgantes |
| QU0066#1 | KH0067 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0069#1 | KH0070 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0071#1 | KH0072 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0073#1 | KH0074 | 9 | 3 | menos de 4 grupos de colgantes |
| QU0073#2 | KH0075 | 24 | 3 | menos de 4 grupos de colgantes |
| QU0074#1 | KH0076 | 7 | 2 | menos de 4 grupos de colgantes |
| QU0075#1 | KH0077 | 5 | 2 | menos de 4 grupos de colgantes |
| QU0075#2 | KH0078 | 5 | 2 | menos de 4 grupos de colgantes |
| QU0086#1 | KH0089 | 15 | 2 | menos de 4 grupos de colgantes |
| QU0090#1 | KH0093 | 16 | 3 | menos de 4 grupos de colgantes |
| QU0092#1 | KH0095 | 6 | 3 | menos de 4 grupos de colgantes |
| QU0093#1 | KH0096 | 3 | 1 | menos de 4 grupos de colgantes |
| QU0096#1 | KH0099 | 45 | 1 | menos de 4 grupos de colgantes |
| QU0097#1 | KH0100 | 89 | 2 | menos de 4 grupos de colgantes |
| QU0104#1 | KH0107 | 6 | 1 | menos de 4 grupos de colgantes |
| QU0111#1 | KH0114 | 9 | 2 | menos de 4 grupos de colgantes |
| QU0112#1 | KH0115 | 16 | 2 | menos de 4 grupos de colgantes |
| QU0113#1 | KH0116 | 18 | 3 | menos de 4 grupos de colgantes |
| QU0116#1 | KH0119 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0121#1 | KH0124 | 20 | 2 | menos de 4 grupos de colgantes |
| QU0122#1 | KH0125 | 7 | 3 | menos de 4 grupos de colgantes |
| QU0127#1 | KH0130 | 13 | 2 | menos de 4 grupos de colgantes |
| QU0129#1 | KH0132 | 15 | 3 | menos de 4 grupos de colgantes |
| QU0130#1 | KH0133 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0139#1 | KH0142 | 6 | 2 | menos de 4 grupos de colgantes |
| QU0141#1 | KH0144 | 14 | 2 | menos de 4 grupos de colgantes |
| QU0142#1 | KH0145 | 16 | 2 | menos de 4 grupos de colgantes |
| QU0144#1 | KH0148 | 11 | 2 | menos de 4 grupos de colgantes |
| QU0147#1 | KH0151 | 22 | 3 | menos de 4 grupos de colgantes |
| QU0149#1 | KH0153 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0151#1 | KH0155 | 13 | 3 | menos de 4 grupos de colgantes |
| QU0154#1 | KH0158 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0165#1 | KH0169 | 21 | 3 | menos de 4 grupos de colgantes |
| QU0166#1 | KH0170 | 3 | 2 | menos de 4 grupos de colgantes |
| QU0167#1 | KH0171 | 6 | 2 | menos de 4 grupos de colgantes |
| QU0170#1 | KH0174 | 18 | 2 | menos de 4 grupos de colgantes |
| QU0173#1 | KH0177 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0174#2 | KH0179 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0179#1 | KH0184 | 9 | 1 | menos de 4 grupos de colgantes |
| QU0185#1 | KH0190 | 13 | 3 | menos de 4 grupos de colgantes |
| QU0192#1 | KH0197 | 27 | 3 | menos de 4 grupos de colgantes |
| QU0194#1 | KH0199 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0194#2 | KH0200 | 1 | 1 | menos de 4 grupos de colgantes |
| QU0195#1 | KH0201 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0199#1 | KH0205 | 3 | 1 | menos de 4 grupos de colgantes |
| QU0200#1 | KH0206 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0202#1 | KH0208 | 101 | 1 | menos de 4 grupos de colgantes |
| QU0203#1 | KH0209 | 7 | 2 | menos de 4 grupos de colgantes |
| QU0204#1 | KH0210 | 10 | 1 | menos de 4 grupos de colgantes |
| QU0205#1 | KH0211 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0206#1 | KH0212 | 2 | 2 | menos de 4 grupos de colgantes |
| QU0207#1 | KH0213 | 1 | 1 | menos de 4 grupos de colgantes |
| QU0208#1 | KH0214 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0209#1 | KH0215 | 9 | 1 | menos de 4 grupos de colgantes |
| QU0210#1 | KH0216 | 19 | 2 | menos de 4 grupos de colgantes |
| QU0213#1 | KH0219 | 10 | 3 | menos de 4 grupos de colgantes |
| QU0217#1 | KH0223 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0220#1 | KH0226 | 17 | 1 | menos de 4 grupos de colgantes |
| QU0221#1 | KH0227 | 14 | 3 | menos de 4 grupos de colgantes |
| QU0225#1 | KH0231 | 50 | 3 | menos de 4 grupos de colgantes |
| QU0227#1 | KH0233 | 18 | 1 | menos de 4 grupos de colgantes |
| QU0229#2 | KH0236 | 2 | 1 | menos de 4 grupos de colgantes |
| QU0237#1 | KH0244 | 6 | 2 | menos de 4 grupos de colgantes |
| QU0252#1 | KH0259 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0253#1 | KH0260 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0259#1 | KH0266 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0272#1 | KH0283 | 49 | 3 | menos de 4 grupos de colgantes |
| QU0273#1 | KH0284 | 36 | 1 | menos de 4 grupos de colgantes |
| QU0274#1 | KH0285 | 61 | 1 | menos de 4 grupos de colgantes |
| QU0275#1 | KH0286 | 72 | 2 | menos de 4 grupos de colgantes |
| QU0289#1 | KH0302 | 6 | 1 | menos de 4 grupos de colgantes |
| QU0302#1 | KH0315 | 11 | 1 | menos de 4 grupos de colgantes |
| QU0311#1 | KH0324 | 54 | 1 | menos de 4 grupos de colgantes |
| QU0314#1 | KH0327 | 90 | 3 | menos de 4 grupos de colgantes |
| QU0315#1 | KH0328 | 60 | 1 | menos de 4 grupos de colgantes |
| QU0319#1 | KH0332 | 4 | 3 | menos de 4 grupos de colgantes |
| QU0321#1 | KH0334 | 5 | 2 | menos de 4 grupos de colgantes |
| QU0322#1 | KH0335 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0323#1 | KH0336 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0324#1 | KH0337 | 3 | 1 | menos de 4 grupos de colgantes |
| QU0326#1 | KH0340 | 16 | 1 | menos de 4 grupos de colgantes |
| QU0327#1 | KH0341 | 4 | 3 | menos de 4 grupos de colgantes |
| QU0328#1 | KH0342 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0330#1 | KH0344 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0331#1 | KH0345 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0337#1 | KH0353 | 22 | 2 | menos de 4 grupos de colgantes |
| QU0349#1 | KH0365 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0352#1 | KH0368 | 14 | 2 | menos de 4 grupos de colgantes |
| QU0357#1 | KH0373 | 9 | 1 | menos de 4 grupos de colgantes |
| QU0358#1 | KH0374 | 12 | 1 | menos de 4 grupos de colgantes |
| QU0359#1 | KH0375 | 5 | 2 | menos de 4 grupos de colgantes |
| QU0360#1 | KH0376 | 2 | 2 | menos de 4 grupos de colgantes |
| QU0361#1 | KH0377 | 21 | 3 | menos de 4 grupos de colgantes |
| QU0365#1 | KH0381 | 24 | 3 | menos de 4 grupos de colgantes |
| QU0366#1 | KH0382 | 21 | 1 | menos de 4 grupos de colgantes |
| QU0367#1 | KH0383 | 22 | 2 | menos de 4 grupos de colgantes |
| QU0368#1 | KH0384 | 96 | 1 | menos de 4 grupos de colgantes |
| QU0372#1 | KH0388 | 7 | 3 | menos de 4 grupos de colgantes |
| QU0374#1 | KH0390 | 17 | 2 | menos de 4 grupos de colgantes |
| QU0375#1 | KH0391 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0378#1 | KH0394 | 20 | 2 | menos de 4 grupos de colgantes |
| QU0380#1 | KH0396 | 5 | 2 | menos de 4 grupos de colgantes |
| QU0381#1 | KH0397 | 10 | 1 | menos de 4 grupos de colgantes |
| QU0383#1 | KH0399 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0384#1 | KH0400 | 18 | 2 | menos de 4 grupos de colgantes |
| QU0385#1 | KH0401 | 15 | 2 | menos de 4 grupos de colgantes |
| QU0387#1 | KH0403 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0397#1 | KH0413 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0398#1 | KH0414 | 6 | 2 | menos de 4 grupos de colgantes |
| QU0400#1 | KH0415 | 31 | 1 | menos de 4 grupos de colgantes |
| QU0401#1 | KH0416 | 14 | 1 | menos de 4 grupos de colgantes |
| QU0402#1 | KH0417 | 18 | 1 | menos de 4 grupos de colgantes |
| QU0403#1 | KH0418 | 12 | 1 | menos de 4 grupos de colgantes |
| QU0404#1 | KH0419 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0414#1 | KH0429 | 23 | 3 | menos de 4 grupos de colgantes |
| QU0429#1 | KH0444 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0438#1 | KH0453 | 137 | 3 | menos de 4 grupos de colgantes |
| QU0439#1 | KH0454 | 32 | 2 | menos de 4 grupos de colgantes |
| QU0443#1 | KH0458 | 9 | 2 | menos de 4 grupos de colgantes |
| QU0444#1 | KH0459 | 10 | 2 | menos de 4 grupos de colgantes |
| QU0447#1 | KH0462 | 23 | 2 | menos de 4 grupos de colgantes |
| QU0466#1 | KH0481 | 7 | 2 | menos de 4 grupos de colgantes |
| QU0478#1 | KH0493 | 10 | 3 | menos de 4 grupos de colgantes |
| QU0480#1 | KH0495 | 13 | 1 | menos de 4 grupos de colgantes |
| QU0481#1 | KH0496 | 24 | 2 | menos de 4 grupos de colgantes |
| QU0482#1 | KH0497 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0500#1 | KH0515 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0503#1 | KH0518 | 12 | 1 | menos de 4 grupos de colgantes |
| QU0508#1 | KH0523 | 14 | 1 | menos de 4 grupos de colgantes |
| QU0509#1 | KH0524 | 6 | 1 | menos de 4 grupos de colgantes |
| QU0511#1 | KH0526 | 29 | 2 | menos de 4 grupos de colgantes |
| QU0513#1 | KH0528 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0516#1 | KH0531 | 4 | 1 | menos de 4 grupos de colgantes |
| QU0517#1 | KH0532 | 5 | 1 | menos de 4 grupos de colgantes |
| QU0519#1 | KH0534 | 30 | 2 | menos de 4 grupos de colgantes |
| QU0523#1 | KH0538 | 8 | 2 | menos de 4 grupos de colgantes |
| QU0525#1 | KH0540 | 12 | 1 | menos de 4 grupos de colgantes |
| QU0526#1 | KH0541 | 9 | 1 | menos de 4 grupos de colgantes |
| QU0527#1 | KH0542 | 27 | 3 | menos de 4 grupos de colgantes |
| QU0528#1 | KH0543 | 28 | 3 | menos de 4 grupos de colgantes |
| QU0530#1 | KH0545 | 12 | 2 | menos de 4 grupos de colgantes |
| QU0532#1 | KH0547 | 9 | 3 | menos de 4 grupos de colgantes |
| QU0533#1 | KH0548 | 4 | 1 | menos de 4 grupos de colgantes |
| QU0538#1 | KH0553 | 8 | 1 | menos de 4 grupos de colgantes |
| QU0539#1 | KH0554 | 18 | 2 | menos de 4 grupos de colgantes |
| QU0541#1 | KH0556 | 4 | 2 | menos de 4 grupos de colgantes |
| QU0545#1 | KH0560 | 10 | 1 | menos de 4 grupos de colgantes |
| QU0550#1 | KH0565 | 24 | 3 | menos de 4 grupos de colgantes |
| QU0557#1 | KH0572 | 11 | 3 | menos de 4 grupos de colgantes |
| QU0563#1 | KH0578 | 9 | 3 | menos de 4 grupos de colgantes |
| QU0564#1 | KH0579 | 7 | 1 | menos de 4 grupos de colgantes |
| QU0573#1 | KH0588 | 32 | 2 | menos de 4 grupos de colgantes |
| QU0578#1 | KH0593 | 57 | 2 | menos de 4 grupos de colgantes |
| QU0581#1 | KH0596 | 21 | 2 | menos de 4 grupos de colgantes |
| QU0583#1 | KH0598 | 45 | 2 | menos de 4 grupos de colgantes |
| QU0009#1 | KH0010 | 28 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0042#1 | KH0043 | 16 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0060#1 | KH0061 | 313 | 17 | ninguna ventana con completitud ≥ 50% |
| QU0081#1 | KH0084 | 252 | 25 | ninguna ventana con completitud ≥ 50% |
| QU0083#1 | KH0086 | 25 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0091#1 | KH0094 | 8 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0095#1 | KH0098 | 42 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0123#1 | KH0126 | 42 | 11 | ninguna ventana con completitud ≥ 50% |
| QU0125#1 | KH0128 | 339 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0214#1 | KH0220 | 30 | 14 | ninguna ventana con completitud ≥ 50% |
| QU0248#1 | KH0255 | 13 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0264#1 | KH0272 | 33 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0268#1 | KH0276 | 76 | 7 | ninguna ventana con completitud ≥ 50% |
| QU0282#1 | KH0295 | 48 | 12 | ninguna ventana con completitud ≥ 50% |
| QU0294#1 | KH0307 | 26 | 7 | ninguna ventana con completitud ≥ 50% |
| QU0295#1 | KH0308 | 26 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0301#1 | KH0314 | 12 | 6 | ninguna ventana con completitud ≥ 50% |
| QU0305#1 | KH0318 | 6 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0306#1 | KH0319 | 44 | 6 | ninguna ventana con completitud ≥ 50% |
| QU0335#1 | KH0351 | 29 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0348#1 | KH0364 | 43 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0363#1 | KH0379 | 102 | 7 | ninguna ventana con completitud ≥ 50% |
| QU0382#1 | KH0398 | 24 | 15 | ninguna ventana con completitud ≥ 50% |
| QU0408#1 | KH0423 | 4 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0433#1 | KH0448 | 70 | 7 | ninguna ventana con completitud ≥ 50% |
| QU0460#1 | KH0475 | 50 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0496#1 | KH0511 | 114 | 32 | ninguna ventana con completitud ≥ 50% |
| QU0536#1 | KH0551 | 22 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0542#1 | KH0557 | 55 | 12 | ninguna ventana con completitud ≥ 50% |
| QU0543#1 | KH0558 | 17 | 4 | ninguna ventana con completitud ≥ 50% |
| QU0556#1 | KH0571 | 53 | 8 | ninguna ventana con completitud ≥ 50% |
| QU0574#1 | KH0589 | 33 | 12 | ninguna ventana con completitud ≥ 50% |
| QU0577#1 | KH0592 | 60 | 6 | ninguna ventana con completitud ≥ 50% |
| QU0579#1 | KH0594 | 18 | 5 | ninguna ventana con completitud ≥ 50% |
| QU0580#1 | KH0595 | 89 | 23 | ninguna ventana con completitud ≥ 50% |
| QU0582#1 | KH0597 | 160 | 11 | ninguna ventana con completitud ≥ 50% |
| QU0584#1 | KH0599 | 120 | 24 | ninguna ventana con completitud ≥ 50% |
