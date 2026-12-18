// ========================================
// CONFIGURACIÓN DE REGLAS DE VALIDACIÓN
// ========================================
// Este archivo define las reglas para validar PDFs según:
// - Tipo de servicio (TF, TR, VM, ENF, PSI, TS, TO, SUCCION)
// - Convenio (Capital Salud o FOMAG)
// - Tipo de validación (Evento individual o Paquete mensual)

// ========================================
// 1. REGLAS PARA ARCHIVO 5.PDF
// ========================================
// Archivo 5: Registros clínicos individuales
// Todos los servicios usan las mismas reglas independiente del convenio

const REGLAS_ARCHIVO_5 = {
    TF: {
        debeContener: ["Registro De Terapia Física"],
        igualarConFechas: true,
    },
    TR: {
        debeContener: ["Registro De: Terapia Respiratoria"],
        igualarConFechas: true,
    },
    TRS: {
        debeContener: ["Respiratoria En Casa Con Succión"],
        igualarConFechas: true,
    },
    FON: {
        debeContener: ["Registro De Fonoaudiología"],
        igualarConFechas: true,
    },
    VM: {
        debeContener: [
            "Registro De Historia Clínica",
            "Registro De Evolución Médica",
            "Registro De Evolución",
            "Historia Clínica",
            "Evolución Médica",
            "REGISTROS ASISTENCIALES",
        ],
        igualarConFechas: true,
    },
    VMRJ: {
        debeContener: [
            "Registro De Historia Clínica",
            "Registro De Evolución Médica",
            "Historia Clínica",
            "Evolución Médica",
        ],
        igualarConFechas: true,
    },
    ENF: {
        debeContener: [
            "Registro De Enfermería - Actividades",
            "REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA",
            "REGISTRO DE ATENCION DOMICILIARIA - ENFERMERIA",
            "REGISTROS ASISTENCIALES",
        ],
        igualarConFechas: true,
    },
    VENF: {
        debeContener: [
            "Registro De Enfermería",
            "Registros asistenciales",
            "Registro asistencial",
            "Atención Domiciliaria - Enfermería",
            "Atencion Domiciliaria - Enfermeria",
        ],
        igualarConFechas: true,
    },
    PSI: {
        debeContener: ["Registro De Psicología"],
        igualarConFechas: true,
    },
    TS: {
        debeContener: ["Registro De Trabajo Social"],
        igualarConFechas: true,
    },
    TO: {
        debeContener: ["Registro De Terapia Ocupacional"],
        igualarConFechas: true,
    },
    ENF6: {
        debeContener: ["REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA", "REGISTROS ASISTENCIALES", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    ENF8: {
        debeContener: ["REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA", "REGISTROS ASISTENCIALES", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    ENF12: {
        debeContener: ["ENFERMERIA 12 HORAS", "REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA", "REGISTROS ASISTENCIALES", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    ENF12N: {
        debeContener: ["REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA", "REGISTROS ASISTENCIALES", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    ENF24: {
        debeContener: ["REGISTRO DE ATENCIÓN DOMICILIARIA - ENFERMERÍA", "REGISTROS ASISTENCIALES", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUI6: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUI8: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUI12: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUI12N: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUI24: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUID6: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUID8: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUID12: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUID12N: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CUID24: {
        debeContener: ["CUIDADOR", "TURNO POR AUXILIAR DE ENFERMERÍA", "Registro de Enfermería"],
        igualarConFechas: true,
    },
    CH: {
        debeContener: [
            "Curación de Heridas",
            "Curacion de Heridas",
            "CURACION",
            "CURACIONES",
            "Registro De Enfermería",
            "Registro asistencial",
            "Registros asistenciales",
        ],
        igualarConFechas: true,
    },
    CS: {
        debeContener: ["Registro De Enfermería"],
        igualarConFechas: true,
    },
    NUT: {
        debeContener: ["Registro De Nutrición"],
        igualarConFechas: true,
    },
    APL: {
        debeContener: ["Registro De Enfermería"],
        igualarConFechas: true,
    },
};

// ========================================
// 2. REGLAS PARA ARCHIVO 2.PDF
// ========================================
// Archivo 2: Facturas o documentos de autorización
// Las reglas cambian según el convenio

// --- CAPITAL SALUD ---
// Solo valida que contenga el texto, NO compara número con fechas
const REGLAS_ARCHIVO_2_CAPITAL = {
    TF: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA POR",
        igualarConFechas: false,
    },
    TR: { debeContener: "TERAPIA RESPIRATORIA", igualarConFechas: false },
    SUCCION: { debeContener: "TERAPIA SUCCION", igualarConFechas: false },
    TRS: { debeContener: "Terapia respiratoria Succion", igualarConFechas: false },
    FON: {
        debeContener:
            "ATENCION (VISITA) DOMICILIARIA, POR FONIATRIA Y FONOAUDIOLOGIA",
        igualarConFechas: false,
    },
    VM: { debeContener: "VALORACION MEDICA", igualarConFechas: false },
    VMRJ: { debeContener: "VALORACION MEDICA", igualarConFechas: false },
    ENF: { debeContener: "ENFERMERIA", igualarConFechas: false },
    CH: { debeContener: "CURACION", igualarConFechas: false },
    CS: { debeContener: "CAMBIO DE SONDA", igualarConFechas: false },
    PSI: { debeContener: "PSICOLOGIA", igualarConFechas: false },
    TS: { debeContener: "TRABAJO SOCIAL", igualarConFechas: false },
    TO: { debeContener: "TERAPIA OCUPACIONAL", igualarConFechas: false },
    ENF12: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR ENFERMERIA",
        igualarConFechas: false,
    },
    NUT: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR NUTRICION Y DIETETICA",
        igualarConFechas: false,
    },
};

// --- FOMAG ---
// Valida texto específico Y compara número con fechas del 5.pdf
const REGLAS_ARCHIVO_2_FOMAG = {
    TF: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR FISIOTERAPIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    TR: {
        debeContener:
            "ATENCION (VISITA) DOMICILIARIA, POR TERAPIA RESPIRATORIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    SUCCION: {
        debeContener: "TERAPIA SUCCION",
        igualarConFechas: true,
        extraerNumero: true,
    },
    TRS: {
        debeContener: "Terapia respiratoria Succion",
        igualarConFechas: true,
        extraerNumero: true,
    },
    FON: {
        debeContener:
            "ATENCION (VISITA) DOMICILIARIA, POR FONIATRIA Y FONOAUDIOLOGIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    VM: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR MEDICINA GENERAL",
        igualarConFechas: true,
        extraerNumero: true,
    },
    VMRJ: {
        debeContener: [
            "VISITA MEDICA DOMICILIARIA UNICA DE VALORACION (RIESGO JURIDICO)",
            "VISITA MEDICA DOMICILIARIA UNICA DE VALORACION",
            "RIESGO JURIDICO",
            "AD0164",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    ENF: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR ENFERMERIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    CH: {
        debeContener: "CURACION DE HERIDAS",
        igualarConFechas: true,
        extraerNumero: true,
    },
    CS: {
        debeContener: "CAMBIO DE SONDA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    PSI: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR PSICOLOGIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    TS: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR TRABAJO SOCIAL",
        igualarConFechas: true,
        extraerNumero: true,
    },
    TO: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR TERAPIA OCUPACIONAL",
        igualarConFechas: true,
        extraerNumero: true,
    },
    ENF12: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR ENFERMERIA",
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI6: {
        debeContener: ["SERVICIO DE CUIDADOR POR 6 HORAS", "ATENCION POR CUIDADOR", "CUIDADOR 6 HORAS", "CUIDADOR"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI8: {
        debeContener: ["SERVICIO DE CUIDADOR POR 8 HORAS", "ATENCION POR CUIDADOR", "CUIDADOR 8 HORAS", "CUIDADOR"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI12: {
        debeContener: ["SERVICIO DE CUIDADOR POR 12 HORAS", "ATENCION POR CUIDADOR", "CUIDADOR 12 HORAS", "CUIDADOR"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI12N: {
        debeContener: ["SERVICIO DE CUIDADOR POR 12 HORAS", "ATENCION POR CUIDADOR", "CUIDADOR 12 HORAS NOCTURNAS", "CUIDADOR"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI24: {
        debeContener: ["SERVICIO DE CUIDADOR POR 24 HORAS", "ATENCION POR CUIDADOR", "CUIDADOR 24 HORAS", "CUIDADOR"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    NUT: {
        debeContener: "ATENCION (VISITA) DOMICILIARIA, POR NUTRICION Y DIETETICA",
        igualarConFechas: true,
        extraerNumero: true,
    },
};

// --- NUEVA EPS ---
// Valida código o descripción del servicio en Nueva EPS y compara con evoluciones
const REGLAS_ARCHIVO_2_NUEVA_EPS = {
    TF: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR FISIOTERAPIA",
            "FISIOTERAPIA",
            "TERAPIA FISICA",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    TR: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR TERAPIA RESPIRATORIA",
            "TERAPIA RESPIRATORIA",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    SUCCION: {
        debeContener: ["TERAPIA SUCCION", "SUCCION"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    TRS: {
        debeContener: [
            "Terapia respiratoria Succion",
            "TERAPIA RESPIRATORIA CON SUCCION",
            "SUCCION",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    FON: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR FONIATRIA Y FONOAUDIOLOGIA",
            "FONOAUDIOLOGIA",
            "FONIATRIA",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    VM: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR MEDICINA GENERAL",
            "MEDICINA GENERAL",
            "VALORACION MEDICA",
            "890101",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    VMRJ: {
        debeContener: [
            "VISITA MEDICA DOMICILIARIA UNICA DE VALORACION (RIESGO JURIDICO)",
            "VISITA MEDICA DOMICILIARIA UNICA DE VALORACION",
            "RIESGO JURIDICO",
            "AD0164",
            "VALORACION MEDICA",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    ENF: {
        debeContener: [
            "6 HORAS POR AUXILIAR DE ENFERMERIA",
            "8 HORAS POR AUXILIAR DE ENFERMERIA",
            "12 HORAS DIURNAS POR AUX ENFERMERIA",
            "12 HORAS NOCTURNAS POR AUX ENFERMERIA",
            "24 HORAS POR AUX ENFERMERIA",
            "ATENCION (VISITA) DOMICILIARIA, POR ENFERMERIA",
            "AUXILIAR DE ENFERMERIA",
            "ENFERMERIA",
            "E890146",
            "E890128",
            "E890126",
            "E890127",
            "E890152",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CH: {
        debeContener: [
            "ATENCION INTEGRAL HERIDAS DE ALTA COMPLEJIDAD",
            "ATENCION INTEGRAL HERIDAS DE MEDIANA COMPLEJIDAD",
            "ATENCION INTEGRAL HERIDAS DE BAJA COMPLEJIDAD",
            "CURACION DE HERIDAS",
            "CURACION",
            "E891864",
            "E891865",
            "E891866",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CS: {
        debeContener: ["CAMBIO DE SONDA", "SONDA", "CAMBIO SONDA"],
        igualarConFechas: true,
        extraerNumero: true,
    },
    PSI: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR PSICOLOGIA",
            "PSICOLOGIA",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    TS: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR TRABAJO SOCIAL",
            "TRABAJO SOCIAL",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    TO: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR TERAPIA OCUPACIONAL",
            "TERAPIA OCUPACIONAL",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    ENF12: {
        debeContener: [
            "12 HORAS DIURNAS POR AUX ENFERMERIA",
            "12 HORAS NOCTURNAS POR AUX ENFERMERIA",
            "ATENCION (VISITA) DOMICILIARIA, POR ENFERMERIA",
            "E890126",
            "E890127",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    NUT: {
        debeContener: [
            "ATENCION (VISITA) DOMICILIARIA, POR NUTRICION Y DIETETICA",
            "NUTRICION",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI6: {
        debeContener: [
            "SERVICIO DE CUIDADOR POR 6 HORAS",
            "ATENCION POR CUIDADOR",
            "CUIDADOR 6 HORAS",
            "AD0197",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI8: {
        debeContener: [
            "SERVICIO DE CUIDADOR POR 8 HORAS",
            "ATENCION POR CUIDADOR",
            "CUIDADOR 8 HORAS",
            "AD0198",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI12: {
        debeContener: [
            "SERVICIO DE CUIDADOR POR 12 HORAS",
            "ATENCION POR CUIDADOR",
            "CUIDADOR 12 HORAS",
            "AD0199",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI12N: {
        debeContener: [
            "SERVICIO DE CUIDADOR POR 12 HORAS",
            "ATENCION POR CUIDADOR",
            "CUIDADOR 12 HORAS NOCTURNAS",
            "AD0199",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
    CUI24: {
        debeContener: [
            "SERVICIO DE CUIDADOR POR 24 HORAS",
            "ATENCION POR CUIDADOR",
            "CUIDADOR 24 HORAS",
            "AD0200",
        ],
        igualarConFechas: true,
        extraerNumero: true,
    },
};

// ========================================
// 3. FUNCIONES PARA OBTENER REGLAS SEGÚN MODO
// ========================================

/**
 * Obtiene reglas para validación por EVENTO (individual)
 * Estructura: Cada servicio tiene archivo 2.pdf + 5.pdf
 *
 * @param {string} convenio - "capital-salud", "fomag" o "nueva-eps"
 * @returns {Object} Reglas por servicio con archivos 2.pdf y 5.pdf
 */
export function obtenerReglasEvento(convenio) {
    const reglas2 =
        convenio === "nueva-eps"
            ? REGLAS_ARCHIVO_2_NUEVA_EPS
            : convenio === "fomag"
            ? REGLAS_ARCHIVO_2_FOMAG
            : REGLAS_ARCHIVO_2_CAPITAL;

    return {
        TF: { "2.pdf": reglas2.TF, "5.pdf": REGLAS_ARCHIVO_5.TF },
        TR: { "2.pdf": reglas2.TR, "5.pdf": REGLAS_ARCHIVO_5.TR },
        SUCCION: {
            "2.pdf": reglas2.SUCCION,
            "5.pdf": REGLAS_ARCHIVO_5.TRS,
        },
        TRS: {
            "2.pdf": reglas2.TRS,
            "5.pdf": REGLAS_ARCHIVO_5.TRS,
        },
        FON: { "2.pdf": reglas2.FON, "5.pdf": REGLAS_ARCHIVO_5.FON },
        VM: { "2.pdf": reglas2.VM, "5.pdf": REGLAS_ARCHIVO_5.VM },
        VMRJ: { "2.pdf": reglas2.VMRJ || reglas2.VM, "5.pdf": REGLAS_ARCHIVO_5.VMRJ || REGLAS_ARCHIVO_5.VM },
        ENF: { "2.pdf": reglas2.ENF, "5.pdf": REGLAS_ARCHIVO_5.ENF },
        CH: { "2.pdf": reglas2.CH || reglas2.ENF, "5.pdf": REGLAS_ARCHIVO_5.CH },
        CS: { "2.pdf": reglas2.CS || reglas2.ENF, "5.pdf": REGLAS_ARCHIVO_5.CS },
        PSI: { "2.pdf": reglas2.PSI, "5.pdf": REGLAS_ARCHIVO_5.PSI },
        TS: { "2.pdf": reglas2.TS, "5.pdf": REGLAS_ARCHIVO_5.TS },
        TO: { "2.pdf": reglas2.TO, "5.pdf": REGLAS_ARCHIVO_5.TO },
        ENF12: { "2.pdf": reglas2.ENF12, "5.pdf": REGLAS_ARCHIVO_5.ENF12 },
        NUT: { "2.pdf": reglas2.NUT, "5.pdf": REGLAS_ARCHIVO_5.NUT },
        VENF: { "2.pdf": reglas2.ENF, "5.pdf": REGLAS_ARCHIVO_5.VENF },
    };
}

/**
 * Obtiene reglas para validación por PAQUETE (mensual)
 * Estructura: Cada servicio tiene archivo 2.pdf + 5.pdf
 * Diferencia: El 2.pdf SIEMPRE compara número con fechas (incluso en Capital Salud)
 *
 * @param {string} convenio - "capital-salud", "fomag" o "nueva-eps"
 * @returns {Object} Reglas por servicio con archivos 2.pdf y 5.pdf
 */
export function obtenerReglasPaquete(convenio) {
    const reglas2Base =
        convenio === "nueva-eps"
            ? REGLAS_ARCHIVO_2_NUEVA_EPS
            : convenio === "fomag"
            ? REGLAS_ARCHIVO_2_FOMAG
            : REGLAS_ARCHIVO_2_CAPITAL;

    const comparar = convenio === "fomag" || convenio === "nueva-eps"; // FOMAG y Nueva EPS comparan autorizaciones vs evoluciones

    // Preparar reglas para 2.pdf según convenio
    const reglas2Paquete = {};
    for (const servicio in reglas2Base) {
        reglas2Paquete[servicio] = {
            ...reglas2Base[servicio],
            igualarConFechas: comparar,
        };
    }

    // Preparar reglas para 5.pdf: clonar y ajustar igualarConFechas según convenio
    const reglas5Paquete = {};
    for (const servicio in REGLAS_ARCHIVO_5) {
        const r5 = REGLAS_ARCHIVO_5[servicio];
        reglas5Paquete[servicio] = { ...r5, igualarConFechas: comparar };
    }

    return {
        TF: { "2.pdf": reglas2Paquete.TF, "5.pdf": reglas5Paquete.TF },
        TR: { "2.pdf": reglas2Paquete.TR, "5.pdf": reglas5Paquete.TR },
        SUCCION: {
            "2.pdf": reglas2Paquete.SUCCION,
            "5.pdf": reglas5Paquete.TRS,
        },
        TRS: {
            "2.pdf": reglas2Paquete.TRS,
            "5.pdf": reglas5Paquete.TRS,
        },
        FON: { "2.pdf": reglas2Paquete.FON, "5.pdf": reglas5Paquete.FON },
        VM: { "2.pdf": reglas2Paquete.VM, "5.pdf": reglas5Paquete.VM },
        VMRJ: { "2.pdf": reglas2Paquete.VMRJ || reglas2Paquete.VM, "5.pdf": reglas5Paquete.VMRJ || reglas5Paquete.VM },
        ENF: { "2.pdf": reglas2Paquete.ENF, "5.pdf": reglas5Paquete.ENF },
        CH: { "2.pdf": reglas2Paquete.CH || reglas2Paquete.ENF, "5.pdf": reglas5Paquete.CH },
        CS: { "2.pdf": reglas2Paquete.CS || reglas2Paquete.ENF, "5.pdf": reglas5Paquete.CS },
        PSI: { "2.pdf": reglas2Paquete.PSI, "5.pdf": reglas5Paquete.PSI },
        TS: { "2.pdf": reglas2Paquete.TS, "5.pdf": reglas5Paquete.TS },
        TO: { "2.pdf": reglas2Paquete.TO, "5.pdf": reglas5Paquete.TO },
        ENF6: { "2.pdf": reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.ENF12 },
        ENF8: { "2.pdf": reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.ENF12 },
        ENF12: { "2.pdf": reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.ENF12 },
        ENF12N: { "2.pdf": reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.ENF12 },
        ENF24: { "2.pdf": reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.ENF12 },
        CUI6: { "2.pdf": reglas2Paquete.CUI6 || reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.CUI6 },
        CUI8: { "2.pdf": reglas2Paquete.CUI8 || reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.CUI8 },
        CUI12: { "2.pdf": reglas2Paquete.CUI12 || reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.CUI12 },
        CUI12N: { "2.pdf": reglas2Paquete.CUI12N || reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.CUI12N },
        CUI24: { "2.pdf": reglas2Paquete.CUI24 || reglas2Paquete.ENF12, "5.pdf": reglas5Paquete.CUI24 },
        NUT: { "2.pdf": reglas2Paquete.NUT, "5.pdf": reglas5Paquete.NUT },
        VENF: { "2.pdf": reglas2Paquete.ENF, "5.pdf": reglas5Paquete.VENF },
    };
}

// ========================================
// 4. EXPORTACIONES POR DEFECTO
// ========================================

// Exportar versión por defecto usando Capital Salud
export const REGLAS_EVENTO = obtenerReglasEvento("capital-salud");
export const REGLAS_POR_CARPETA = obtenerReglasPaquete("capital-salud");

// ========================================
// 5. REGEX PARA EXTRACCIÓN DE FECHAS
// ========================================

// Formato: YYYY-MM-DD HH:MM o YYYY-MM-DD H:MM o YYYY-MM-DD HH MM:MM
export const REGEX_FECHA =
    /(?<!\[)\b(\d\s*\d\s*\d\s*\d\s*-\s*\d\s*\d\s*-\s*\d\s*\d)\b\s+(?:\d(?:\s*\d)?(?:(?:\s*:\s*\d\s*\d)|(?:\s+\d\s*\d\s*:\s*\d\s*\d)))\b/g;
