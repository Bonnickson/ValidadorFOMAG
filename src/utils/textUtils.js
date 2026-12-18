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
        (match, nombreBase, offset) => {
            const nombreBadge = String(nombreBase || "").toUpperCase();
            const fileName = `${nombreBase}.pdf`;
            const svgIcon = `<svg viewBox="0 0 24 24" class="pdf-file-badge-icon" aria-hidden="true"><path d="M5 2h9l5 5v7H5V2z" fill="#ffffff" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 2v5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><line x1="8" y1="8.5" x2="14.5" y2="8.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><line x1="8" y1="11" x2="13" y2="11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><rect x="2.5" y="13.5" width="19" height="8.5" rx="2.2" fill="currentColor"/><text x="12" y="19.8" text-anchor="middle" font-size="6.4" font-weight="800" font-family="system-ui, sans-serif" fill="#ffffff" letter-spacing="0.4">PDF</text></svg>`;

            const antes = texto.slice(Math.max(0, offset - 35), offset).toLowerCase();
            const esFaltante = /(?:falta(?:\s+(?:el|la|archivo|soporte))?|no\s+existe|no\s+se\s+encontr[oó]|sin\s+(?:el\s+)?soporte)\s*$/i.test(antes);

            if (esFaltante) {
                return `<span class="pdf-file-badge pdf-file-badge-missing" title="Soporte faltante: ${fileName}">${svgIcon}${nombreBadge}</span>`;
            }

            return `<button type="button" class="pdf-file-badge pdf-file-badge-clickable" onclick="window.abrirPDFModalPorNombre && window.abrirPDFModalPorNombre(event, '${fileName}', this); return false;" title="Clic para abrir y revisar ${fileName}">${svgIcon}${nombreBadge}</button>`;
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

/**
 * Calcula la distancia de Levenshtein entre dos cadenas cortas.
 */
function distanciaLevenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }
    return dp[m][n];
}

/**
 * Analiza un nombre de archivo no permitido y devuelve un mensaje descriptivo con la posible anomalía.
 */
export function diagnosticarArchivoNoPermitido(nombreArchivo) {
    const baseMsg = `Archivo no permitido: ${nombreArchivo}`;
    if (!nombreArchivo) return baseMsg;

    const limpio = String(nombreArchivo).trim();
    if (!/\.pdf$/i.test(limpio)) {
        return `${baseMsg} (solo se permiten archivos .pdf)`;
    }

    const sinExt = limpio
        .replace(/\.pdf$/i, "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

    const codigosValidos = [
        "paq", "vmrj", "vm", "enf12n", "enf12", "enf24", "enf6", "enf8", "enf",
        "cui12n", "cui12", "cui24", "cui6", "cui8", "venf", "ch", "cs",
        "tf", "tr", "succion", "suc", "trs", "ts", "psi", "to", "fon", "nut", "apl", "om",
    ];
    const setCodigosValidos = new Set(codigosValidos);

    // 0. Detectar sufijos de copia/duplicado/versión al final: (1), - copia, _v2, final, ok, etc.
    const sinSufijoCopia = sinExt
        .replace(/\s*\(\d+\)\s*$/i, "")
        .replace(/[\s_-]*(?:copia|copy|final|ok|corregido|nuevo|v\d+)\s*$/i, "")
        .trim();
    if (sinSufijoCopia && sinSufijoCopia !== sinExt) {
        const matchCopia = sinSufijoCopia.match(/^([2-6])(?:\s+([a-z0-9]+))?$/i);
        if (matchCopia) {
            const cNum = matchCopia[1];
            const cSrv = (matchCopia[2] || "").toLowerCase();
            if ((cNum === "3" && !cSrv) || (cSrv && setCodigosValidos.has(cSrv))) {
                const sugerido = cSrv ? `${cNum} ${cSrv.toUpperCase()}` : cNum;
                return `${baseMsg} (parece tener un sufijo de copia o duplicado; debe llamarse exactamente "${sugerido}")`;
            }
        }
    }

    // 1. Detectar orden invertido: "vm 5", "tf 4", "paq 2", "cui12 5"
    const matchInvertido = sinExt.match(/^([a-z0-9]+)\s+([2-6])$/i);
    if (matchInvertido) {
        const srvInv = matchInvertido[1].toLowerCase();
        const numInv = matchInvertido[2];
        if (setCodigosValidos.has(srvInv)) {
            return `${baseMsg} (el número de soporte debe ir primero: "${numInv} ${srvInv.toUpperCase()}")`;
        }
    }

    const matchPrefijo = sinExt.match(/^(\d+)\s*[-_.\s]*(.*)$/i);
    if (!matchPrefijo) {
        if (/^(?:adres|fosyga|ruaf|bdua)/i.test(sinExt)) {
            return `${baseMsg} (el soporte ADRES debe nombrarse únicamente "3")`;
        }
        const sinExtCompacto = sinExt.replace(/[\s_-]+/g, "").toLowerCase();
        if (setCodigosValidos.has(sinExtCompacto)) {
            return `${baseMsg} (falta el número de soporte al inicio, ej: "2 ${sinExtCompacto.toUpperCase()}", "4 ${sinExtCompacto.toUpperCase()}" o "5 ${sinExtCompacto.toUpperCase()}")`;
        }
        return `${baseMsg} (falta el número de soporte al inicio: 2, 3, 4, 5 o 6)`;
    }

    const num = matchPrefijo[1];
    const restoRaw = (matchPrefijo[2] || "").trim();
    const restoLower = restoRaw.toLowerCase();
    const restoCompacto = restoLower.replace(/[\s_-]+/g, "");

    if (num === "1") {
        return `${baseMsg} (no se usa prefijo "1"; los soportes válidos inician en 2, 3, 4, 5 o 6)`;
    }
    if (!["2", "3", "4", "5", "6"].includes(num)) {
        return `${baseMsg} (prefijo "${num}" inválido; solo se permiten 2, 3, 4, 5 o 6)`;
    }

    // Prefijo sin servicio
    if (!restoCompacto) {
        if (num === "6") {
            return `${baseMsg} (el soporte 6 requiere código, ej: "6 OM")`;
        }
        return `${baseMsg} (falta indicar el código del servicio después del "${num}", ej: "${num} PAQ", "${num} VM", "${num} TF")`;
    }

    // 2. Archivo 3 (ADRES) con texto adicional
    if (num === "3") {
        return `${baseMsg} (el soporte ADRES debe llamarse únicamente "3")`;
    }

    // 3. Paquete mal escrito: pq, pqt, paqe, paquete, cpf1108, e890190, 1108
    if (/^(?:pq|pqt|paqe|paquet|paquete|paq\w*)$/.test(restoCompacto) && restoCompacto !== "paq") {
        return `${baseMsg} (para paquete debe llamarse "${num} PAQ")`;
    }
    if (num === "2" && /^(?:cpf\d+|e89\d+|110\d+|1225|cronico)$/.test(restoCompacto)) {
        return `${baseMsg} (no debe llevar el código del paquete; para autorización de paquete debe llamarse "2 PAQ")`;
    }

    // 4. Cuidador escrito como CUID... o con "H" / "HS" / "HRS" al final (ej: cuid12, cui12h, cuid12nh, cui12hrs)
    const matchCuid = restoCompacto.match(/^cuid?(6|8|12|24)(n?)(?:h|hs|hrs|hora|horas)?$/);
    if (matchCuid) {
        const [, horas, noc] = matchCuid;
        const sugerido = `${num} CUI${horas}${noc.toUpperCase()}`;
        const teniaD = restoCompacto.startsWith("cuid");
        const teniaH = /(?:h|hs|hrs|hora|horas)$/.test(restoCompacto);
        if (teniaD && teniaH) {
            return `${baseMsg} (el código es "CUI" sin "D" y sin "H" al final; debe ser "${sugerido}")`;
        }
        if (teniaD) {
            return `${baseMsg} (el código de cuidador es "CUI" sin "D"; debe ser "${sugerido}")`;
        }
        if (teniaH) {
            return `${baseMsg} (sobra la "H" de horas al final; debe ser "${sugerido}")`;
        }
        return `${baseMsg} (formato correcto: "${sugerido}")`;
    }
    if (/^cui(?:d(?:ador)?)?$/.test(restoCompacto)) {
        return `${baseMsg} (debe indicar las horas del turno: "${num} CUI6", "${num} CUI8", "${num} CUI12", "${num} CUI12N" o "${num} CUI24")`;
    }

    // 5. Enfermería con "H" / "HS" / "HRS" o variaciones (ej: enf12h, enf 12, enf12nh, aux12h)
    const matchEnf = restoCompacto.match(/^(?:enf|enfermeria|aux|auxiliar)(6|8|12|24)(n?)(?:h|hs|hrs|hora|horas)?$/);
    if (matchEnf) {
        const [, horas, noc] = matchEnf;
        const sugerido = `${num} ENF${horas}${noc.toUpperCase()}`;
        if (/(?:h|hs|hrs|hora|horas)$/.test(restoCompacto)) {
            return `${baseMsg} (sobra la "H" de horas al final; debe ser "${sugerido}")`;
        }
        return `${baseMsg} (formato correcto: "${sugerido}")`;
    }
    if (/^(?:enfermer|auxiliar|aux)/.test(restoCompacto)) {
        return `${baseMsg} (use el código corto: "${num} ENF" o "${num} ENF12" según el turno)`;
    }

    // 6. Aplicación de medicamentos mal escrita (ej: apli, aplic, aplicacion, dosis, med)
    if (/^(?:apli|aplic|aplicacion|apl\d+|dosis|medicamento)$/.test(restoCompacto)) {
        return `${baseMsg} (para aplicación de medicamentos debe ser "${num} APL")`;
    }

    // 7. Reglas por palabras clave / nombres largos de servicios
    const reglasPalabras = [
        { re: /(?:psic|psico)/, code: "PSI" },
        { re: /(?:fono|lenguaje)/, code: "FON" },
        { re: /(?:nutri|dieta)/, code: "NUT" },
        { re: /(?:fisio|terapia\s*f|tfis)/, code: "TF" },
        { re: /(?:suc|aspirac)/, code: "TRS" },
        { re: /(?:resp|terapia\s*r|tresp)/, code: "TR" },
        { re: /(?:ocup|terapia\s*o|tocup)/, code: "TO" },
        { re: /(?:trab|social|tsocial)/, code: "TS" },
        { re: /(?:valoracion|visita\s*med|medic|vmed)/, code: "VM" },
        { re: /(?:venf|jefe|visita\s*enf)/, code: "VENF" },
        { re: /(?:orden|om)/, code: "OM" },
    ];
    for (const { re, code } of reglasPalabras) {
        if (re.test(restoLower) || re.test(restoCompacto)) {
            return `${baseMsg} (código no válido; posible nombre correcto: "${num} ${code}")`;
        }
    }

    // 8. Código válido pero sin espacio, con guiones, espacios múltiples o caracteres extra
    if (setCodigosValidos.has(restoCompacto)) {
        return `${baseMsg} (debe separarse con un solo espacio: "${num} ${restoCompacto.toUpperCase()}")`;
    }

    // 9. Búsqueda inteligente por similitud (Levenshtein <= 2) contra códigos válidos
    let mejorCodigo = null;
    let mejorDist = 3;
    for (const cod of codigosValidos) {
        if (Math.abs(cod.length - restoCompacto.length) > 2) continue;
        const d = distanciaLevenshtein(restoCompacto, cod);
        if (d < mejorDist) {
            mejorDist = d;
            mejorCodigo = cod;
        }
    }
    if (mejorCodigo) {
        return `${baseMsg} (posible error de escritura; ¿quisiste decir "${num} ${mejorCodigo.toUpperCase()}"?)`;
    }

    return baseMsg;
}
