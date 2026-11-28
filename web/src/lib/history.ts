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
  guia: {
    label: 'Guía oficial «Cómo reconstruir un quipu»',
    url: 'https://hackatonquipu.com/recursos/guia-reconstruir-un-quipu.pdf',
  },
} as const
export type SourceKey = keyof typeof SOURCES

export interface Fact { text: string; source: SourceKey; locator: string }

export const TIMELINE: { year: string; title: string; fact: Fact }[] = [
  {
    year: '1532',
    title: 'Invasión europea',
    fact: { text: 'Murra sitúa la invasión europea de los Andes en 1532 y usa a informantes que fueron adultos antes de esa fecha.', source: 'murra', locator: 'pp. 77-78' },
  },
  {
    year: '1542',
    title: 'Fundación de León de Huánuco',
    fact: { text: 'En la cuenca del Pillkumayu (hoy Huallaga) la resistencia detuvo la penetración europea casi diez años; en 1542 se fundó León de Huánuco.', source: 'murra', locator: 'p. 78' },
  },
  {
    year: '1549',
    title: 'Visita general de La Gasca',
    fact: { text: 'La provisión de Lima ordenó la primera visita general: 72 equipos de inspectores. Para responder, acudieron a los señores locales y a sus khipu-kamayuq.', source: 'murra', locator: 'pp. 78-79' },
  },
  {
    year: '1549',
    title: 'El testimonio chupaychu',
    fact: { text: 'Los chupaychu, principal grupo étnico del valle del Huallaga, se describen como 4 waranqa: unas 4 000 unidades domésticas.', source: 'murra', locator: 'p. 79' },
  },
  {
    year: '1983',
    title: 'Murra lee el protocolo cuerda por cuerda',
    fact: { text: 'Murra transcribe el testimonio como 26 cuerdas y advierte que todavía no podemos leer las etnocategorías de los khipu.', source: 'murra', locator: 'pp. 79-82' },
  },
  {
    year: '2026',
    title: 'Modelo de Alejo Rojas',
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
  cord: number
  service: string
  ficha: number
  rojas: number | null
  murra: { n: number | null; value: number | null; note?: string }
  group: 'A1' | 'B1' | 'A2' | 'B2' | 'otros' | 'C1' | 'C2'
}

export const CONCORDANCE: Concordance[] = [
  { cord: 1, service: 'Albañiles en el Cusco', ficha: 400, rojas: 400, murra: { n: 1, value: 400 }, group: 'A1' },
  { cord: 2, service: 'Agricultores en el Cusco', ficha: 400, rojas: 400, murra: { n: 2, value: 400 }, group: 'A1' },
  { cord: 3, service: 'Yanaconas de Huayna Capac (+10 en subsidiaria)', ficha: 150, rojas: 150, murra: { n: 3, value: 150, note: 'Murra numera los 10 de la guarda de armas como cuerda 5' }, group: 'B1' },
  { cord: 4, service: 'Guarda del cuerpo de Topa Inca Yupanqui (+20 en subsidiaria)', ficha: 150, rojas: 150, murra: { n: 4, value: 150, note: 'Murra numera los 20 como cuerda 8' }, group: 'B1' },
  { cord: 5, service: 'Mitmas, guarda de los chachapoyas', ficha: 200, rojas: 200, murra: { n: 6, value: 200 }, group: 'B1' },
  { cord: 6, service: 'Mitmas, guarda de Quito', ficha: 200, rojas: 200, murra: { n: 7, value: 200 }, group: 'B1' },
  { cord: 7, service: 'Mineros de oro', ficha: 120, rojas: 120, murra: { n: null, value: null, note: 'Murra trata la minería aparte (3 de cada 100 unidades domésticas)' }, group: 'A2' },
  { cord: 8, service: 'Mineros de plata', ficha: 60, rojas: 60, murra: { n: null, value: null, note: 'la mitad del contingente de oro' }, group: 'A2' },
  { cord: 9, service: 'Plumas', ficha: 120, rojas: 120, murra: { n: 9, value: 120 }, group: 'A2' },
  { cord: 10, service: 'Miel', ficha: 60, rojas: 60, murra: { n: 10, value: 60 }, group: 'A2' },
  { cord: 11, service: 'Tejedores de cumbi', ficha: 400, rojas: 400, murra: { n: 11, value: 400 }, group: 'A2' },
  { cord: 12, service: 'Tintoreros', ficha: 40, rojas: 40, murra: { n: 12, value: 40 }, group: 'A2' },
  { cord: 13, service: 'Pastores', ficha: 240, rojas: 240, murra: { n: 13, value: 240 }, group: 'B2' },
  { cord: 14, service: 'Guardas de maíz', ficha: 40, rojas: 40, murra: { n: 14, value: 40 }, group: 'B2' },
  { cord: 15, service: 'Ají', ficha: 40, rojas: 40, murra: { n: 15, value: 40 }, group: 'B2' },
  { cord: 16, service: 'Sal', ficha: 40, rojas: 40, murra: { n: 16, value: null, note: '«unas veces 60 y otras 45»' }, group: 'B2' },
  { cord: 17, service: 'Coca', ficha: 60, rojas: 60, murra: { n: 17, value: 60 }, group: 'B2' },
  { cord: 18, service: 'Cazadores de venados', ficha: 40, rojas: 40, murra: { n: 18, value: 40 }, group: 'B2' },
  { cord: 19, service: 'Zapateros (suelas)', ficha: 40, rojas: 40, murra: { n: 19, value: 40 }, group: 'B2' },
  { cord: 20, service: 'Carpinteros', ficha: 40, rojas: 40, murra: { n: 20, value: 40 }, group: 'B2' },
  { cord: 21, service: 'Olleros', ficha: 40, rojas: 40, murra: { n: 21, value: 40 }, group: 'B2' },
  { cord: 22, service: 'Guardas del tambo de Huánuco', ficha: 68, rojas: 68, murra: { n: 22, value: 68 }, group: 'otros' },
  { cord: 23, service: 'Cargadores del tambo', ficha: 40, rojas: 80, murra: { n: 23, value: 80 }, group: 'otros' },
  { cord: 24, service: 'Guarda de las mujeres del Inca', ficha: 40, rojas: 40, murra: { n: 24, value: 40 }, group: 'otros' },
  { cord: 25, service: 'Guerra y hamacas (Quito y otras partes)', ficha: 500, rojas: 500, murra: { n: 25, value: 500 }, group: 'C1' },
  { cord: 26, service: 'Sembrar sin salir de sus tierras', ficha: 500, rojas: 500, murra: { n: 26, value: 500 }, group: 'C2' },
]

export const GLOSSARY: { term: string; plain: string }[] = [
  { term: 'Quipu (khipu)', plain: 'Registro inca hecho con cuerdas y nudos. Guardaba cantidades (y quizá otra información) en base 10.' },
  { term: 'Cuerda colgante', plain: 'Cada cuerda que cuelga de la cuerda principal. En las fichas se numera por su orden registrado.' },
  { term: 'Subsidiaria', plain: 'Cuerda atada a otra colgante, como una nota al margen.' },
  { term: 'Ficha', plain: 'El registro de un quipu en el inventario (QU… en Open Quipu, KH… en el Open Khipu Repository).' },
  { term: 'Valor ausente', plain: 'La cuerda existe pero su valor no se conservó o no se registró. Nunca se cuenta como cero.' },
  { term: 'Puntaje', plain: 'Qué tanto se parecen las proporciones de una ventana del quipu a las de Huánuco (1 = idénticas).' },
  { term: 'Valor p', plain: 'Si se barajan las cuerdas, ¿con qué frecuencia el azar da un parecido igual o mayor? Más pequeño = menos probable que sea casualidad.' },
  { term: 'q (BH)', plain: 'El valor p corregido porque se revisaron cientos de quipus a la vez (Benjamini-Hochberg).' },
  { term: 'E-value', plain: 'Cuántos quipus con un parecido así esperaríamos encontrar por azar en todo el corpus.' },
  { term: 'Barajar', plain: 'Mezclar el orden de las cuerdas de un mismo quipu para ver qué parecido produce el azar.' },
]
