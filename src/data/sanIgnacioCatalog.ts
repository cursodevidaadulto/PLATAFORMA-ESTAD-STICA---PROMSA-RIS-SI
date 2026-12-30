export const PROVINCIA_OFICIAL = 'SAN IGNACIO' as const;
export const DEPARTAMENTO_OFICIAL = 'CAJAMARCA' as const;
export const INSTITUCION_NOMBRE = 'Red Integrada de Salud San Ignacio – Cajamarca';
export const PLATAFORMA_TITULO = 'PLATAFORMA ESTADÍSTICA - PROMSA RIS SI';

export const REFERENCIAS_OFICIALES = {
  analitico: 'https://sir.diresacajamarca.gob.pe/estadistica/analitico_promsa/#reporte-analitico-promsa',
  presupuestal: 'https://sir.diresacajamarca.gob.pe/indicadores_promsa/',
  asistente: 'https://promo-ia-asistente-de-promoci-n-de-la-salud-minsa.ai.studio/',
} as const;

export const MESES_ES = [
  { value: 1, label: 'Enero', short: 'Ene' },
  { value: 2, label: 'Febrero', short: 'Feb' },
  { value: 3, label: 'Marzo', short: 'Mar' },
  { value: 4, label: 'Abril', short: 'Abr' },
  { value: 5, label: 'Mayo', short: 'May' },
  { value: 6, label: 'Junio', short: 'Jun' },
  { value: 7, label: 'Julio', short: 'Jul' },
  { value: 8, label: 'Agosto', short: 'Ago' },
  { value: 9, label: 'Setiembre', short: 'Set' },
  { value: 10, label: 'Octubre', short: 'Oct' },
  { value: 11, label: 'Noviembre', short: 'Nov' },
  { value: 12, label: 'Diciembre', short: 'Dic' },
] as const;

export const DISTRITOS_SAN_IGNACIO = [
  'SAN IGNACIO',
  'CHIRINOS',
  'HUARANGO',
  'LA COIPA',
  'NAMBALLE',
  'SAN JOSÉ DE LOURDES',
  'TABACONAS',
] as const;

export const MICROREDES_SAN_IGNACIO = [
  'MICRORED SAN IGNACIO',
  'MICRORED CHIRINOS',
  'MICRORED HUARANGO',
  'MICRORED LA COIPA',
  'MICRORED NAMBALLE',
  'MICRORED SAN JOSÉ DE LOURDES',
  'MICRORED TAMBORAPA PUEBLO - TABACONAS',
] as const;

export interface BaseEstablishmentRef {
  renipressCode: string;
  provincia: 'SAN IGNACIO';
  distrito: string;
  microred: string;
  establecimiento: string;
  categoria: 'I-1' | 'I-2' | 'I-3' | 'I-4' | 'II-1' | 'II-2' | 'S/C';
}

/**
 * Referencia territorial verificada de la provincia de San Ignacio (Cajamarca).
 * Los códigos RENIPRESS marcados como "S/C-..." son identificadores internos temporales
 * que pueden reemplazarse al importar el padrón oficial RENIPRESS/SUSALUD en Excel.
 */
export const ESTABLECIMIENTOS_BASE_SAN_IGNACIO: BaseEstablishmentRef[] = [
  { renipressCode: 'SI-MR01-01', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'C.S. SAN IGNACIO', categoria: 'I-4' },
  { renipressCode: 'SI-MR01-02', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. LA JALQUILLA', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-03', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. PERINGOS', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-04', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. NUEVA ESPERANZA', categoria: 'I-2' },
  { renipressCode: 'SI-MR01-05', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. BAJO IHUAMACA', categoria: 'I-3' },
  { renipressCode: 'SI-MR01-06', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. SAN MARTÍN', categoria: 'I-2' },
  { renipressCode: 'SI-MR01-07', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. SAN ANTONIO', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-08', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. CHAMANAL', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-09', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. CHINCHIQUILLA', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-10', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. MIRAFLORES', categoria: 'I-1' },
  { renipressCode: 'SI-MR01-11', provincia: 'SAN IGNACIO', distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO', establecimiento: 'P.S. NUEVE DE OCTUBRE', categoria: 'I-1' },

  { renipressCode: 'SI-MR02-01', provincia: 'SAN IGNACIO', distrito: 'CHIRINOS', microred: 'MICRORED CHIRINOS', establecimiento: 'C.S. CHIRINOS', categoria: 'I-3' },
  { renipressCode: 'SI-MR02-02', provincia: 'SAN IGNACIO', distrito: 'CHIRINOS', microred: 'MICRORED CHIRINOS', establecimiento: 'P.S. LAMBAYEQUE', categoria: 'I-1' },
  { renipressCode: 'SI-MR02-03', provincia: 'SAN IGNACIO', distrito: 'CHIRINOS', microred: 'MICRORED CHIRINOS', establecimiento: 'P.S. LAS PIRIAS', categoria: 'I-1' },

  { renipressCode: 'SI-MR03-01', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'C.S. HUARANGO', categoria: 'I-3' },
  { renipressCode: 'SI-MR03-02', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'P.S. PUERTO CIRUELO', categoria: 'I-2' },
  { renipressCode: 'SI-MR03-03', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'P.S. EL PORVENIR', categoria: 'I-1' },
  { renipressCode: 'SI-MR03-04', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'P.S. HUARANDOZA', categoria: 'I-1' },
  { renipressCode: 'SI-MR03-05', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'P.S. HUADUILLO', categoria: 'I-1' },
  { renipressCode: 'SI-MR03-06', provincia: 'SAN IGNACIO', distrito: 'HUARANGO', microred: 'MICRORED HUARANGO', establecimiento: 'P.S. LA LIMA', categoria: 'I-1' },

  { renipressCode: 'SI-MR04-01', provincia: 'SAN IGNACIO', distrito: 'LA COIPA', microred: 'MICRORED LA COIPA', establecimiento: 'C.S. LA COIPA', categoria: 'I-3' },
  { renipressCode: 'SI-MR04-02', provincia: 'SAN IGNACIO', distrito: 'LA COIPA', microred: 'MICRORED LA COIPA', establecimiento: 'P.S. VISTA FLORIDA', categoria: 'I-1' },
  { renipressCode: 'SI-MR04-03', provincia: 'SAN IGNACIO', distrito: 'LA COIPA', microred: 'MICRORED LA COIPA', establecimiento: 'P.S. BUENOS AIRES', categoria: 'I-1' },

  { renipressCode: 'SI-MR05-01', provincia: 'SAN IGNACIO', distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE', establecimiento: 'C.S. NAMBALLE', categoria: 'I-3' },
  { renipressCode: 'SI-MR05-02', provincia: 'SAN IGNACIO', distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE', establecimiento: 'P.S. LA BALSA', categoria: 'I-2' },
  { renipressCode: 'SI-MR05-03', provincia: 'SAN IGNACIO', distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE', establecimiento: 'P.S. CESARA', categoria: 'I-1' },
  { renipressCode: 'SI-MR05-04', provincia: 'SAN IGNACIO', distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE', establecimiento: 'P.S. CHIMARA', categoria: 'I-1' },
  { renipressCode: 'SI-MR05-05', provincia: 'SAN IGNACIO', distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE', establecimiento: 'P.S. PAMPA VERDE', categoria: 'I-1' },

  { renipressCode: 'SI-MR06-01', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'C.S. SAN JOSÉ DE LOURDES', categoria: 'I-3' },
  { renipressCode: 'SI-MR06-02', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. PACAY', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-03', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. APANGOYA', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-04', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. HUARANGUILLO', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-05', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. NARANJOS', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-06', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. DORADO DEL ORIENTE', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-07', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. SUPAYAKU', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-08', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. YARARAHUE', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-09', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. PUERTO CHIRINOS', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-10', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. DIAMANTE', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-11', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. CALABOZO', categoria: 'I-1' },
  { renipressCode: 'SI-MR06-12', provincia: 'SAN IGNACIO', distrito: 'SAN JOSÉ DE LOURDES', microred: 'MICRORED SAN JOSÉ DE LOURDES', establecimiento: 'P.S. SIETE DE AGOSTO', categoria: 'I-1' },

  { renipressCode: 'SI-MR07-01', provincia: 'SAN IGNACIO', distrito: 'TABACONAS', microred: 'MICRORED TAMBORAPA PUEBLO - TABACONAS', establecimiento: 'C.S. TABACONAS', categoria: 'I-3' },
  { renipressCode: 'SI-MR07-02', provincia: 'SAN IGNACIO', distrito: 'TABACONAS', microred: 'MICRORED TAMBORAPA PUEBLO - TABACONAS', establecimiento: 'P.S. CHURUYACU', categoria: 'I-1' },
  { renipressCode: 'SI-MR07-03', provincia: 'SAN IGNACIO', distrito: 'TABACONAS', microred: 'MICRORED TAMBORAPA PUEBLO - TABACONAS', establecimiento: 'P.S. GUAYABAL', categoria: 'I-1' },
  { renipressCode: 'SI-MR07-04', provincia: 'SAN IGNACIO', distrito: 'TABACONAS', microred: 'MICRORED TAMBORAPA PUEBLO - TABACONAS', establecimiento: 'P.S. PANCHÍA', categoria: 'I-1' },
];

export interface BudgetProgramCatalogItem {
  codigo: string;
  nombre: string;
  enfoque: string;
  productosReferencia: string[];
}

/**
 * Catálogo oficial de Programas Presupuestales MINSA/PROMSA identificados en
 * el Sistema de Información Regional (SIR) de DIRESA Cajamarca.
 */
export const PROGRAMAS_PRESUPUESTALES_SIR: BudgetProgramCatalogItem[] = [
  {
    codigo: 'PPoR 1001',
    nombre: 'Desarrollo Infantil Temprano (DIT / PP 0001)',
    enfoque: 'Alimentación saludable, prevención de anemia, lactancia materna exclusiva y cuidado infantil en menores de 36 meses.',
    productosReferencia: [
      'Familias saludables con conocimientos para el cuidado infantil, lactancia materna exclusiva y adecuada alimentación',
      'Sesiones demostrativas de preparación de alimentos para población materno infantil',
      'Visitas familiares integrales (VFI) de prevención de anemia y DCI',
    ],
  },
  {
    codigo: 'PP 0002',
    nombre: 'Salud Materno Neonatal',
    enfoque: 'Consejerías integrales a gestantes, recién nacidos, identificación de signos de alarma y planificación familiar.',
    productosReferencia: [
      'Niñas y niños menores de 12 meses que reciben consejerías por VFI',
      'Sesiones demostrativas para gestantes en preparación de alimentos',
      'Consejería en lactancia materna exclusiva e higiene del recién nacido',
    ],
  },
  {
    codigo: 'PP 0016',
    nombre: 'TBC - VIH/SIDA',
    enfoque: 'Prevención comunitaria de tuberculosis e ITS/VIH-SIDA articulada con instituciones educativas y comunidad.',
    productosReferencia: [
      'Actividades educativas preventivas articuladas con docentes y comunidad',
      'Capacitación a agentes comunitarios de salud en prevención TBC/VIH',
    ],
  },
  {
    codigo: 'PP 0017',
    nombre: 'Enfermedades Metaxénicas y Zoonóticas',
    enfoque: 'Vigilancia comunitaria, limpieza de espacios públicos, control vectorial (dengue) y prevención de zoonosis.',
    productosReferencia: [
      'Asistencia técnica y capacitación a agentes comunitarios y gobiernos locales',
      'Acciones de movilización social y prevención de dengue',
      'Actividades educativas sanitarias en prevención de zoonosis',
    ],
  },
  {
    codigo: 'PP 0018',
    nombre: 'Enfermedades No Transmisibles (ENT)',
    enfoque: 'Salud ocular, salud bucal, control de metales pesados y promoción de estilos de vida y entornos saludables.',
    productosReferencia: [
      'Entornos saludables (municipios, comunidades, centros laborales y universidades)',
      'Sesiones educativas en alimentación saludable y actividad física',
      'Promoción de salud ocular, bucal y prevención de metales pesados',
    ],
  },
  {
    codigo: 'PP 0024',
    nombre: 'Prevención y Control del Cáncer',
    enfoque: 'Sensibilización a municipios, docentes y familias sobre factores de riesgo oncológico y tamizaje temprano.',
    productosReferencia: [
      'Campañas educativas coordinadas con municipalidades e instituciones educativas',
      'Sensibilización a familias para prevención de factores de riesgo oncológico',
    ],
  },
  {
    codigo: 'PP 0131',
    nombre: 'Control y Prevención en Salud Mental',
    enfoque: 'Convivencia saludable, pautas de crianza, prevención de violencia familiar y bienestar emocional adolescente.',
    productosReferencia: [
      'Madres, padres y cuidadores fortalecidos en estrategias de crianza',
      'Consejerías en convivencia saludable para parejas y familias',
      'Capacitación a líderes adolescentes y agentes comunitarios en salud mental',
    ],
  },
];

export const CATEGORIAS_REPORTE_PROMSA = [
  'Curso de Vida y Entornos Saludables',
  'Visita Familiar Integral (VFI)',
  'Sesiones Educativas y Demostrativas',
  'Salud Mental y Convivencia Saludable',
  'Enfermedades No Transmisibles (Bucal/Ocular)',
  'Prevención Metaxénicas y Zoonóticas',
  'Articulación con Gobiernos Locales y Actores Sociales',
] as const;

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

export function getMonthLabel(mes: number): string {
  return MESES_ES.find((m) => m.value === mes)?.label || String(mes);
}

export function getMonthShort(mes: number): string {
  return MESES_ES.find((m) => m.value === mes)?.short || String(mes);
}
