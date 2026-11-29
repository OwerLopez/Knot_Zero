/**
 * Hechos históricos que muestra la interfaz y usa el asistente sin conexión.
 * Cada afirmación lleva su fuente y página. Sólo se incluyen datos comprobados en:
 *  - Rojas, «Quipu Huánuco», presentación oficial del reto (8 diapositivas).
 *  - Murra (1983), «La mit'a al Tawantinsuyu», Chungará 10: 77-94 (paginación de la revista).
 *  - Ficha oficial QU1001 (cords.csv del reto, SHA-256 e0a7a42c…).
 */

export const SOURCES = {
  rojas: {
    label: 'Rojas, «Quipu Huánuco» (presentación oficial del reto)',
    url: 'https://hackatonquipu.com/recursos/huanuco/presentation.pdf',
  },
  murra: {
    label: "Murra (1983), «La mit'a al Tawantinsuyu», Chungará 10: 77-94",
    url: "https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf",
  },
  ficha: {
    label: 'Ficha oficial QU1001 (cords.csv del reto)',
    url: 'https://hackatonquipu.com/recursos/huanuco/cords.csv',
  },
  openQuipu: {
    label: 'Open Quipu, edición fijada 00f56d77 (MIT), basada en Open Khipu Repository 2.1.0',
    url: 'https://github.com/open-quipu/quipus/tree/00f56d77fd021ead55177dd046c34340638c2609',
  },
  ascher: {
    label: 'Ascher y Ascher (1981), Code of the Quipu, University of Michigan Press',
    url: null,
  },
  rojasQA: {
    label: 'Alejo Rojas, respuestas a los equipos en el canal oficial del hackatón (nov. 2026)',
    url: null,
  },
  guia: {
    label: 'Guía oficial «Cómo reconstruir un quipu»',
    url: 'https://hackatonquipu.com/recursos/guia-reconstruir-un-quipu.pdf',
  },
} as const
export type SourceKey = keyof typeof SOURCES

export interface Fact { text: string; source: SourceKey; locator: string }

export const TIMELINE: { year: string; title: string; lead: string; fact: Fact }[] = [
  {
    year: '1532',
    title: 'Invasión europea',
    lead: 'Murra recurre a testigos del periodo anterior.',
    fact: { text: 'Murra sitúa la invasión europea de los Andes en 1532 y usa a informantes que fueron adultos antes de esa fecha.', source: 'murra', locator: 'pp. 77-78' },
  },
  {
    year: '1542',
    title: 'Fundación de León de Huánuco',
    lead: 'La resistencia retrasa la ocupación del valle.',
    fact: { text: 'En la cuenca del Pillkumayu (hoy Huallaga) la resistencia detuvo la penetración europea casi diez años; en 1542 se fundó León de Huánuco.', source: 'murra', locator: 'p. 78' },
  },
  {
    year: '1549',
    title: 'Visita general de La Gasca',
    lead: 'Los inspectores consultan a señores y especialistas del quipu.',
    fact: { text: 'La provisión de Lima ordenó la primera visita general: 72 equipos de inspectores. Para responder, acudieron a los señores locales y a sus khipu-kamayuq.', source: 'murra', locator: 'pp. 78-79' },
  },
  {
    year: '1549',
    title: 'El testimonio chupaychu',
    lead: 'El testimonio describe la organización del valle.',
    fact: { text: 'Los chupaychu, principal grupo étnico del valle del Huallaga, se describen como 4 waranqa: unas 4 000 unidades domésticas.', source: 'murra', locator: 'p. 79' },
  },
  {
    year: '1983',
    title: 'Murra lee el protocolo cuerda por cuerda',
    lead: 'La transcripción distingue servicios y cuerdas.',
    fact: { text: 'Murra transcribe el testimonio como 26 cuerdas y advierte que todavía no podemos leer las etnocategorías de los khipu.', source: 'murra', locator: 'pp. 79-82' },
  },
  {
    year: '2026',
    title: 'Modelo de Alejo Rojas',
    lead: 'El protocolo distingue servicios estatales y locales.',
    fact: { text: 'Rojas propone un protocolo de dos bloques: estatal (800 + 700) + 500 = 2000 y local (800 + 580) + 500 = 1880.', source: 'rojas', locator: 'diapositivas 5 y 7' },
  },
]

export const KEY_FACTS: Fact[] = [
  { text: 'Un quipu (khipu) es un registro de cuerdas anudadas: una cuerda principal de la que cuelgan cuerdas colgantes; los nudos codifican números en base 10.', source: 'ascher', locator: 'cap. 2' },
  { text: 'Los nudos se agrupan por posiciones decimales: unidades cerca del extremo libre y decenas, centenas y millares hacia la cuerda principal.', source: 'ascher', locator: 'cap. 2' },
  { text: 'Para reconstruir una ficha: las cuerdas de nivel 1 van por recorded_order, las subsidiarias se unen por parent_cord_id y un valor vacío no es cero.', source: 'guia', locator: 'paso 2' },
  { text: 'El intérprete de la visita fue «Diego yndio ladino»; el quechua del Huallaga no era inteligible para quienes hablaban la variante cusqueña.', source: 'murra', locator: 'p. 80' },
  { text: 'Para completar la cifra de 4 000, la administración cusqueña tuvo que quitar varias centurias al grupo vecino de los yacha.', source: 'murra', locator: 'p. 79' },
  { text: 'Las cuerdas 22 a 25 de Murra anudan servicios que se prestaban en el centro administrativo de Huánuco Pampa.', source: 'murra', locator: 'p. 81' },
]

/**
 * Cotejo cuerda por cuerda entre la ficha oficial (QU1001), la presentación de Rojas y la
 * transcripción de Murra. `murra` es el número de cuerda en Murra (null si no lo numera).
 */
export interface Concordance {
  /** número de cuerda en la ficha QU1001; null = servicio sin cuerda en la ficha */
  cord: number | null
  service: string
  /** categoría del modelo (estatal o una de las seis locales) */
  category: string
  ficha: number | null
  rojas: number | null
  /** filas de la ficha que juntas forman un solo servicio del modelo */
  pair?: string
  murra: { n: number | null; value: number | null; note?: string }
  group: 'A1' | 'B1' | 'A2' | 'B2' | 'otros' | 'C1' | 'C2'
}

export const CONCORDANCE: Concordance[] = [
  { cord: 1, service: 'Albañiles en el Cusco', category: 'Estatal', ficha: 400, rojas: 400, murra: { n: 1, value: 400 }, group: 'A1' },
  { cord: 2, service: 'Agricultores en el Cusco', category: 'Estatal', ficha: 400, rojas: 400, murra: { n: 2, value: 400 }, group: 'A1' },
  { cord: 3, service: 'Yanaconas de Huayna Capac (+10 en subsidiaria)', category: 'Estatal', ficha: 150, rojas: 150, murra: { n: 3, value: 150, note: 'Murra numera los 10 de la guarda de armas como cuerda 5' }, group: 'B1' },
  { cord: 4, service: 'Guarda del cuerpo de Topa Inca Yupanqui (+20 en subsidiaria)', category: 'Estatal', ficha: 150, rojas: 150, murra: { n: 4, value: 150, note: 'Murra numera los 20 como cuerda 8' }, group: 'B1' },
  { cord: 5, service: 'Mitmas, guarda de los chachapoyas', category: 'Estatal', ficha: 200, rojas: 200, murra: { n: 6, value: 200 }, group: 'B1' },
  { cord: 6, service: 'Mitmas, guarda de Quito', category: 'Estatal', ficha: 200, rojas: 200, murra: { n: 7, value: 200 }, group: 'B1' },
  { cord: 7, service: 'Mineros de oro', category: '1 · Extractores', ficha: 120, rojas: 120, murra: { n: null, value: null, note: 'Murra trata la minería aparte (3 de cada 100 unidades domésticas)' }, group: 'A2' },
  { cord: 8, service: 'Mineros de plata', category: '1 · Extractores', ficha: 60, rojas: 60, murra: { n: null, value: null, note: 'la mitad del contingente de oro' }, group: 'A2' },
  { cord: 9, service: 'Plumas', category: '1 · Extractores', ficha: 120, rojas: 120, murra: { n: 9, value: 120 }, group: 'A2' },
  { cord: 10, service: 'Miel', category: '1 · Extractores', ficha: 60, rojas: 60, murra: { n: 10, value: 60 }, group: 'A2' },
  { cord: 11, service: 'Tejedores de cumbi', category: '2 · Tejedores', ficha: 400, rojas: 400, murra: { n: 11, value: 400 }, group: 'A2' },
  { cord: 12, service: 'Tintoreros', category: '2 · Tejedores', ficha: 40, rojas: 40, murra: { n: 12, value: 40 }, group: 'A2' },
  { cord: 13, service: 'Pastores', category: '3 · Pastores', ficha: 240, rojas: 240, murra: { n: 13, value: 240 }, group: 'B2' },
  { cord: 14, service: 'Guardas de maíz', category: '4 · Alimentos', ficha: 40, rojas: 40, murra: { n: 14, value: 40 }, group: 'B2' },
  { cord: 15, service: 'Ají', category: '4 · Alimentos', ficha: 40, rojas: 40, murra: { n: 15, value: 40 }, group: 'B2' },
  { cord: 16, service: 'Sal', category: '4 · Alimentos', ficha: 40, rojas: 40, murra: { n: 16, value: null, note: '«unas veces 60 y otras 45»' }, group: 'B2' },
  { cord: 17, service: 'Coca', category: '4 · Alimentos', ficha: 60, rojas: 60, murra: { n: 17, value: 60 }, group: 'B2' },
  { cord: 18, service: 'Cazadores de venados', category: '5 · Cazadores', ficha: 40, rojas: 40, murra: { n: 18, value: 40 }, group: 'B2' },
  { cord: 19, service: 'Zapateros (suelas)', category: '6 · Artesanos', ficha: 40, rojas: 40, murra: { n: 19, value: 40 }, group: 'B2' },
  { cord: 20, service: 'Carpinteros', category: '6 · Artesanos', ficha: 40, rojas: 40, murra: { n: 20, value: 40 }, group: 'B2' },
  { cord: 21, service: 'Olleros', category: '6 · Artesanos', ficha: 40, rojas: 40, murra: { n: 21, value: 40 }, group: 'B2' },
  { cord: 22, service: 'Guardas del tambo de Huánuco', category: 'Local (otros)', ficha: 68, rojas: 68, murra: { n: 22, value: 68 }, group: 'otros' },
  { cord: 23, service: 'Cargadores del tambo (1.ª de 2 cuerdas)', category: 'Local (otros)', ficha: 40, rojas: 80, pair: '23+24', murra: { n: 23, value: 80, note: 'las cuerdas 23 y 24 de la ficha suman los 80 cargadores (A. Rojas)' }, group: 'otros' },
  { cord: 24, service: 'Cargadores del tambo (2.ª de 2 cuerdas)', category: 'Local (otros)', ficha: 40, rojas: 80, pair: '23+24', murra: { n: 23, value: 80 }, group: 'otros' },
  { cord: null, service: 'Guarda de las mujeres del Inca', category: 'Local (otros)', ficha: null, rojas: 40, murra: { n: 24, value: 40, note: 'sin registro en la ficha (A. Rojas)' }, group: 'otros' },
  { cord: 25, service: 'Guerra y hamacas (Quito y otras partes)', category: 'Estatal', ficha: 500, rojas: 500, murra: { n: 25, value: 500 }, group: 'C1' },
  { cord: 26, service: 'Sembrar sin salir de sus tierras', category: 'Local', ficha: 500, rojas: 500, murra: { n: 26, value: 500 }, group: 'C2' },
]

/**
 * Respuestas de Alejo Rojas (autor del modelo) a preguntas de los equipos en el canal oficial
 * del hackatón, resumidas sin añadir contenido, y cómo las aplica KnotZero.
 */
export const ROJAS_ANSWERS: { topic: string; answer: string; applied: string }[] = [
  { topic: 'Reglas comunes', answer: 'El color no es estándar: es propio de cada localidad. El orden, la notación de nudos y los servicios sí son estándar.',
    applied: 'El color pesa sólo 10 % del puntaje y se compara sin asignar significado a cada color (estructura cromática hasta un reetiquetado). El orden registrado es la base de la búsqueda y de las pruebas de azar.' },
  { topic: 'Qué es un grupo', answer: 'Los grupos son de cuerdas colgantes y mandan sobre el color. La comparación es por categorías y por macrocategorías.',
    applied: 'Las ventanas A₁ B₁ A₂ B₂ respetan los grupos registrados (macrocategorías). Dentro de cada grupo, las series de color forman las categorías: en Huánuco reproducen las seis categorías locales. Se muestran en «Bloques y categorías».' },
  { topic: 'Las seis categorías locales', answer: '1 oro, plata, plumas y miel; 2 tejedores y teñidores; 3 pastores; 4 alimentos; 5 cazadores; 6 artesanos.',
    applied: 'El cotejo de la ficha QU1001 etiqueta cada cuerda con su categoría; A₂ = 1 + 2 = 360 + 440 y B₂ = 3 + 4 + 5 + 6 = 240 + 180 + 40 + 120.' },
  { topic: 'Los cierres 500 = 500', answer: 'Resultan de la división de un quipu de planificación estatal; en casos estructurales son los valores altos.',
    applied: 'El par C se busca tras los cuatro grupos y se puntúa por su proporción respecto del bloque y por su igualdad (C₂ = C₁).' },
  { topic: 'Fragmentos', answer: 'Una ficha sin cierres también cuenta; lo más importante es el orden de las cuerdas.',
    applied: 'Si no hay par C, la ventana se evalúa igual con los componentes de bloque (81 fichas del ranking lo hacen); su puntaje máximo es menor porque faltan los componentes del cierre. Los valores ausentes reducen la completitud y nunca se rellenan.' },
  { topic: 'Plan o ejecución', answer: 'Se espera que la gran mayoría sean quipus de ejecución. Bloques iguales o desiguales no determinan la función: la determina el orden.',
    applied: 'Los intervalos de comparación incluyen el plan (2 000 / 2 000) y la ejecución registrada (2 000 / 1 880). Las pruebas de azar miden si el orden es casual.' },
  { topic: 'El modelo nulo', answer: 'El orden mayor (de los grupos) es más determinante.',
    applied: 'Para declarar una ficha compatible se exige que tanto el orden de las cuerdas (q ≤ 0,10) como el orden de los grupos (p ≤ 0,05) sean improbables por azar.' },
  { topic: 'Dirección de lectura', answer: 'Siempre desde la izquierda; en casos dudosos revisar el anclaje (verso o recto).',
    applied: 'Se usa el orden registrado (recorded_order); el gemelo medido muestra el tipo de anclaje de la edición Large.' },
  { topic: 'Cuerdas sin nudos', answer: 'Sin nudos = 0.',
    applied: 'Las bases piden no contar un campo vacío como cero. Se publica una segunda lectura: una cuerda sin nudos con el extremo intacto vale 0; si está rota o cortada, sigue siendo desconocida. Se compara con el ranking oficial.' },
  { topic: 'Número de cuerdas y procedencia', answer: 'No determinan la función; el nivel administrativo y los lugares importantes pueden ayudar.',
    applied: 'No se filtra por tamaño ni procedencia; la procedencia se muestra como contexto en el mapa.' },
  { topic: 'Sierra y costa', answer: 'El emparejamiento 400 + 400 es típico de un plan inca de la sierra. El corpus es sobre todo de quipus de ejecución de la costa, salvo Leymebamba y Arica.',
    applied: 'Los candidatos se interpretan como posibles registros de ejecución, con desvíos esperables respecto del plan.' },
  { topic: 'Local (otros)', answer: 'Es 68 + 80 + 40, y no hay registro de las vírgenes.',
    applied: 'El cotejo muestra que las dos cuerdas GG de 40 suman los 80 cargadores y que la guarda de las mujeres del Inca no tiene cuerda en la ficha.' },
]

export const GLOSSARY: { term: string; lead: string; plain: string }[] = [
  { term: 'Quipu (khipu)', lead: 'Registro de cuerdas y nudos.', plain: 'Registro inca hecho con cuerdas y nudos. Guardaba cantidades (y quizá otra información) en base 10.' },
  { term: 'Cuerda colgante', lead: 'Cuerda suspendida de la principal.', plain: 'Cada cuerda que cuelga de la cuerda principal. En las fichas se numera por su orden registrado.' },
  { term: 'Subsidiaria', lead: 'Cuerda unida a una colgante.', plain: 'Cuerda atada a otra colgante, como una nota al margen.' },
  { term: 'Ficha', lead: 'Entrada en el inventario.', plain: 'El registro de un quipu en el inventario (QU… en Open Quipu, KH… en el Open Khipu Repository).' },
  { term: 'Valor ausente', lead: 'Valor desconocido de una cuerda.', plain: 'La cuerda existe pero su valor no se conservó o no se registró. Nunca se cuenta como cero.' },
  { term: 'Puntaje', lead: 'Similitud con Huánuco.', plain: 'Qué tanto se parecen las proporciones de una ventana del quipu a las de Huánuco (1 = idénticas).' },
  { term: 'Valor p', lead: 'Frecuencia de igualar el parecido al barajar.', plain: 'Si se barajan las cuerdas, ¿con qué frecuencia el azar da un parecido igual o mayor? Más pequeño = menos probable que sea casualidad.' },
  { term: 'q (BH)', lead: 'Corrección por comparar muchas fichas.', plain: 'El valor p corregido porque se revisaron cientos de quipus a la vez (Benjamini-Hochberg).' },
  { term: 'E-value', lead: 'Coincidencias esperadas por azar.', plain: 'Cuántos quipus con un parecido así esperaríamos encontrar por azar en todo el corpus.' },
  { term: 'Barajar', lead: 'Cambiar el orden para probar el azar.', plain: 'Mezclar el orden de las cuerdas de un mismo quipu para ver qué parecido produce el azar.' },
]
