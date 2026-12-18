// Utilidades para procesamiento de texto

/**
 * Escapa caracteres especiales de RegExp
 */
export function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Verifica si el texto normalizado contiene el número de documento,
 * tolerando separadores de miles (puntos, comas o espacios) provenientes de PDF o OCR.
 */
export function contieneDocumento(textoNorm, nroDocumento) {
    if (!textoNorm || !nroDocumento) return false;
    const docUpper = String(nroDocumento).trim().toUpperCase();
    if (!docUpper) return false;
    if (textoNorm.includes(docUpper)) return true;

    const docSinEspacios = docUpper.replace(/[\s.,-]+/g, "");
    if (docSinEspacios.length >= 4) {
        const textoSinEspacios = textoNorm.replace(/\s+/g, "");
        if (textoSinEspacios.includes(docSinEspacios)) return true;
    }
    return false;
}

/**
 * Verifica si el texto normalizado contiene un código de paquete (ej. CPF1102),
 * tolerando espacios insertados por OCR (ej. "CPF 1102") y confusiones clásicas
 * de caracteres en texto pequeño (1/I/L, 0/O/Q, 5/S, 8/B, 2/Z).
 */
export function contieneCodigoPaquete(textoNorm, codigoPaquete) {
    if (!textoNorm || !codigoPaquete) return false;
    const codigoUpper = String(codigoPaquete).trim().toUpperCase();
    if (!codigoUpper) return false;

    if (textoNorm.includes(codigoUpper)) return true;

    const codigoSinEspacios = codigoUpper.replace(/\s+/g, "");
    const textoSinEspacios = textoNorm.replace(/\s+/g, "");
    if (codigoSinEspacios.length >= 4 && textoSinEspacios.includes(codigoSinEspacios)) {
        return true;
    }

    // Construir regex tolerante a confusiones OCR manteniendo estricta distinción entre códigos distintos
    const mapaOcrDigito = {
        "0": "[0ODQ]",
        "1": "[1IL|!]",
        "2": "[2Z]",
        "3": "[3SB8]",
        "5": "[5S]",
        "6": "[6G]",
        "8": "[8B]",
    };
    const mapaOcrLetra = {
        "C": "[CG]",
        "F": "(?:F[TI1]?|P|E|R)",
        "O": "[O0]",
        "I": "[I1L]",
        "L": "[L1I]",
        "S": "[S5]",
        "B": "[B8]",
    };

    const patron = [...codigoSinEspacios]
        .map((ch) => {
            if (mapaOcrDigito[ch]) return mapaOcrDigito[ch];
            if (mapaOcrLetra[ch]) return mapaOcrLetra[ch];
            return escapeRegExp(ch);
        })
        .join("\\s*");

    try {
        const regex = new RegExp(patron, "i");
        return regex.test(textoNorm);
    } catch {
        return false;
    }
}

/**
 * Normaliza texto para búsqueda:
 * - Remueve diacríticos / tildes
 * - Reemplaza toda variedad de guiones (en-dash –, em-dash —, minus −, hyphen -) y signos por espacios
 * - Convierte a mayúsculas
 * - Colapsa múltiples espacios
 */
export function normalizeForSearch(s) {
    if (!s) return "";
    return String(s)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D\-_:.,;–—]/g, " ")
        .toUpperCase()
        // Corregir codificaciones alteradas / mojibake comunes en PDFs clínicos
        .replace(/EVOLUCI[UÚÙÛ]N/g, "EVOLUCION")
        .replace(/M[EÈÉÊ]DICA/g, "MEDICA")
        .replace(/HISTORIA\s+CL[IÌÍÎ]NICA/g, "HISTORIA CLINICA")
        .replace(/PSICOLOG[IÌÍÎ]A/g, "PSICOLOGIA")
        .replace(/ENFERMER[IÌÍÎ]A/g, "ENFERMERIA")
        .replace(/NUTRICI[UÚÙÛ]N/g, "NUTRICION")
        .replace(/FONOAUDIOLOG[IÌÍÎ]A/g, "FONOAUDIOLOGIA")
        .replace(/F[IÌÍÎ]SICA/g, "FISICA")
        .replace(/ATENCI[UÚÙÛ]N/g, "ATENCION")
        .replace(/CURACI[UÚÙÛ]N/g, "CURACION")
        // Corregir cortes de palabra frecuentes en fuentes de PDF (ej. Nueva EPS "GENERA L" -> "GENERAL")
        .replace(/\bGENERA\s+L\b/g, "GENERAL")
        .replace(/\bDOMICILIARI\s+A\b/g, "DOMICILIARIA")
        .replace(/\bATENCI\s*ON\b/g, "ATENCION")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Formatea una fecha del formato YYYY-MM-DD
 */
export function formatearFecha(fecha) {
    const m = fecha.match(/(\d{4})-?(\d{2})-?(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return fecha;
}

/**
 * Formatea una fecha al formato compacto MM/DD
 */
export function formatearFechaCompacta(fecha) {
    const m = fecha.match(/(\d{4})-?(\d{2})-?(\d{2})/);
    if (m) return `${m[2]}/${m[3]}`;
    return fecha;
}

/**
 * Extrae el número que aparece inmediatamente después de un texto
 * Ejemplo: "atención domiciliaria por enfermería 8" => 8
 */
export function extraerNumeroDelTexto(texto, buscar) {
    const textoNorm = normalizeForSearch(texto);
    const buscarNorm = normalizeForSearch(buscar);

    // Buscar el texto y capturar el número que le sigue
    const regex = new RegExp(escapeRegExp(buscarNorm) + "\\s*(\\d+)", "i");
    const match = textoNorm.match(regex);

    return match ? parseInt(match[1]) : null;
}

/**
 * Extrae la cantidad autorizada desde un documento de soporte (archivo 2.pdf / 2 servicio.pdf)
 * Soporta formato FOMAG y formato tabla Nueva EPS (Código | Cantidad | Descripción Servicio).
 *
 * @param {string} texto - Texto completo extraído del PDF
 * @param {string|string[]} [textoEncontrado] - Texto o lista de textos del servicio a contrastar
 * @param {string} [servicio] - Sigla del servicio (VM, TF, ENF, etc.)
 * @param {string} [convenio] - Convenio ("nueva-eps", "fomag", etc.)
 * @returns {number|null} Cantidad autorizada detectada o null
 */
export function extraerCantidadAutorizacion(texto, textoEncontrado = "", servicio = "", convenio = "") {
    if (!texto) return null;
    const textoNorm = normalizeForSearch(texto);
    const textosBuscar = Array.isArray(textoEncontrado)
        ? textoEncontrado
        : (textoEncontrado ? [textoEncontrado] : []);

    // 1. Si tenemos textos buscados del servicio (ej: "ATENCION (VISITA) DOMICILIARIA, POR MEDICINA GENERAL" o "MEDICINA GENERAL"):
    for (const target of textosBuscar) {
        if (!target) continue;
        const targetNorm = normalizeForSearch(target);

        // A) Número ANTES de la descripción (formato tabla Nueva EPS: "890101 1 ATENCION..." o "1 ATENCION...")
        // Permite código CUPS (ej. 890101 o E890146) y prefijo opcional "ATENCION (VISITA) DOMICILIARIA POR"
        const regexAntes = new RegExp(
            `(?:\\b[A-Z]{0,2}\\d{5,7}\\s+)?\\b(\\d{1,3})\\s+(?:ATENCION(?:\\s+\\(?VISITA\\)?)?\\s+DOMICILIARIA\\s+(?:POR\\s+)?)?${escapeRegExp(targetNorm)}`,
            "i"
        );
        const matchAntes = textoNorm.match(regexAntes);
        if (matchAntes) {
            const val = parseInt(matchAntes[1], 10);
            if (val > 0) return val;
        }

        // B) Número DESPUÉS de la descripción (formato FOMAG: "ATENCION... 1")
        const regexDespues = new RegExp(`${escapeRegExp(targetNorm)}\\s+(\\d{1,3})\\b`, "i");
        const matchDespues = textoNorm.match(regexDespues);
        if (matchDespues) {
            const val = parseInt(matchDespues[1], 10);
            if (val > 0) return val;
        }
    }

    // 2. Búsqueda contextual alrededor de la columna o palabra "CANTIDAD" o "CANT" (autorizaciones Nueva EPS)
    let idxCantidad = textoNorm.indexOf("CANTIDAD");
    let longitudCabecera = 8;
    if (idxCantidad === -1) {
        const matchCant = textoNorm.match(/\bCANT\b/);
        if (matchCant) {
            idxCantidad = matchCant.index;
            longitudCabecera = 4;
        }
    }
    if (idxCantidad !== -1) {
        const ventana = textoNorm.substring(idxCantidad, idxCantidad + 350);

        // Caso fila con código CUPS (ej: 890101 o E890146) seguido de cantidad en la tabla:
        const matchCups = ventana.match(/\b[A-Z]{0,2}\d{5,7}\s+(\d{1,3})\b/i);
        if (matchCups) {
            const val = parseInt(matchCups[1], 10);
            if (val > 0) return val;
        }

        // Caso directo: "CANTIDAD: 1", "CANTIDAD 1", "CANT: 1", "CANT 1"
        const matchDirecto = ventana.match(/(?:CANTIDAD|CANT)\s*[:.\-]?\s*(\d{1,3})\b/i);
        if (matchDirecto) {
            const val = parseInt(matchDirecto[1], 10);
            if (val > 0) return val;
        }

        // Caso donde la cantidad aparece inmediatamente antes de una palabra de servicio clínico:
        const matchServicioSalud = ventana.match(/\b(\d{1,3})\s+(?:ATENCION|VISITA|VALORACION|MEDICINA|FISIOTERAPIA|TERAPIA|ENFERMERIA|CURACION|PSICOLOGIA|TRABAJO|FONOAUDIOLOGIA|NUTRICION|AUXILIAR)\b/i);
        if (matchServicioSalud) {
            const val = parseInt(matchServicioSalud[1], 10);
            if (val > 0) return val;
        }

        // Caso lectura de columnas: tokens numéricos tras CANTIDAD/CANT antes de secciones posteriores
        const tokens = ventana.replace(/\b(?:CANTIDAD|CANT)\b/gi, "").trim().split(/\s+/);
        for (const token of tokens) {
            if (/^\d{1,3}$/.test(token)) {
                const val = parseInt(token, 10);
                if (val > 0) return val;
            }
            if (/^(?:AFILIADO|FIRMA|TOTAL|DIRECCION|TELEFONO|FECHA|COPAGO|MODERADOR)$/i.test(token)) {
                break;
            }
        }
    }

    // 3. Fallback: extraerNumeroDelTexto estándar si se proveyeron textos
    if (textosBuscar.length > 0) {
        for (const target of textosBuscar) {
            const num = extraerNumeroDelTexto(texto, target);
            if (num !== null && num > 0) return num;
        }
    }

    return null;
}

/**
 * Reemplaza menciones de archivos PDF (ej: 5 enf.pdf, 2 vm.pdf, 4.pdf)
 * por una versión visual estilizada con icono en vez de la extensión .pdf
 */
export function formatearErrorConIconosPDF(texto) {
    if (!texto) return "";
    return texto.replace(
        /\b([1-9](?:\s+[a-zA-Z0-9]+)?)\.pdf\b/gi,
        (match, nombreBase) => {
            const nombreBadge = String(nombreBase || "").toUpperCase();
            const fileName = `${nombreBase}.pdf`;
            return `<button type="button" class="pdf-file-badge pdf-file-badge-clickable" onclick="window.abrirPDFModalPorNombre && window.abrirPDFModalPorNombre(event, '${fileName}', this); return false;" title="Clic para abrir y revisar ${fileName}"><svg viewBox="0 0 24 24" class="pdf-file-badge-icon" aria-hidden="true"><path d="M5 2h9l5 5v7H5V2z" fill="#ffffff" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 2v5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><line x1="8" y1="8.5" x2="14.5" y2="8.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><line x1="8" y1="11" x2="13" y2="11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><rect x="2.5" y="13.5" width="19" height="8.5" rx="2.2" fill="currentColor"/><text x="12" y="19.8" text-anchor="middle" font-size="6.4" font-weight="800" font-family="system-ui, sans-serif" fill="#ffffff" letter-spacing="0.4">PDF</text></svg>${nombreBadge}</button>`;
        }
    );
}

const NOMBRES_MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

/**
 * Extrae el año y mes (YYYY-MM) de una fecha
 */
export function extraerAnioMes(fechaStr) {
    if (!fechaStr) return null;
    const m = String(fechaStr).match(/(\d{4})-?(\d{2})/);
    return m ? `${m[1]}-${m[2]}` : null;
}

/**
 * Valida si una fecha se encuentra dentro del rango de periodos (YYYY-MM)
 */
export function estaFechaEnPeriodo(fechaStr, periodoDesde, periodoHasta) {
    if (!periodoDesde && !periodoHasta) return true;
    const anioMes = extraerAnioMes(fechaStr);
    if (!anioMes) return true;
    if (periodoDesde && anioMes < periodoDesde) return false;
    if (periodoHasta && anioMes > periodoHasta) return false;
    return true;
}

const NOMBRES_MESES_CORTOS = [
    "Ene", "Feb", "Mar", "Abr", "May", "Jun",
    "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
];

/**
 * Formatea un rango de periodos YYYY-MM en un texto legible en español
 * Ejemplo: ("2026-06", "2026-06") => "Junio 2026"
 * Ejemplo: ("2026-05", "2026-07") => "Mayo 2026 a Julio 2026"
 */
export function formatearPeriodoLegible(desde, hasta, corto = false) {
    const listaMeses = corto ? NOMBRES_MESES_CORTOS : NOMBRES_MESES;
    const fmt = (ym) => {
        if (!ym) return "";
        const parts = ym.split("-");
        const idx = parseInt(parts[1], 10) - 1;
        return `${listaMeses[idx] || parts[1]} ${parts[0]}`;
    };
    if (!desde && !hasta) return "Todos los periodos";
    if (desde && hasta && desde === hasta) return fmt(desde);
    if (desde && hasta) return `${fmt(desde)} a ${fmt(hasta)}`;
    if (desde) return `Desde ${fmt(desde)}`;
    return `Hasta ${fmt(hasta)}`;
}

/**
 * Intenta inferir el periodo (YYYY-MM) a partir de un texto o nombre de archivo
 */
export function sugerirPeriodoDeTexto(texto) {
    if (!texto) return null;
    const t = texto.toLowerCase();
    const meses = [
        ["enero", "01"], ["febrero", "02"], ["marzo", "03"], ["abril", "04"],
        ["mayo", "05"], ["junio", "06"], ["julio", "07"], ["agosto", "08"],
        ["septiembre", "09"], ["octubre", "10"], ["noviembre", "11"], ["diciembre", "12"]
    ];
    const anioMatch = t.match(/202\d|203\d/);
    const anio = anioMatch ? anioMatch[0] : new Date().getFullYear().toString();
    for (const [nombre, num] of meses) {
        if (t.includes(nombre)) {
            return `${anio}-${num}`;
        }
    }
    return null;
}
