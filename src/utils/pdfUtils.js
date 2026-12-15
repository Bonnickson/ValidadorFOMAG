import { REGEX_FECHA } from "../reglas.js";
import { normalizeForSearch, contieneCodigoPaquete } from "./textUtils.js";

const tesseractWorkerPromises = {};

/**
 * Obtiene o inicializa un worker de Tesseract reutilizable por idioma ("spa" | "eng")
 */
async function obtenerWorkerTesseract(lang = "spa") {
    if (typeof window === "undefined" || !window.Tesseract) {
        return null;
    }
    if (!tesseractWorkerPromises[lang]) {
        tesseractWorkerPromises[lang] = (async () => {
            try {
                const worker = await window.Tesseract.createWorker();
                await worker.loadLanguage(lang);
                await worker.initialize(lang);
                return worker;
            } catch (err) {
                console.warn(`[OCR] Error inicializando worker Tesseract (${lang}):`, err);
                tesseractWorkerPromises[lang] = null;
                return null;
            }
        })();
    }
    return tesseractWorkerPromises[lang];
}

/**
 * Detecta el bounding box del contenido no blanco en un canvas.
 * Devuelve { sx, sy, ex, ey, cropW, cropH, hayContenido } en píxeles del canvas dado.
 */
function detectarCajaContenido(canvas, margen = 12) {
    const { width, height } = canvas;
    if (!width || !height) {
        return { sx: 0, sy: 0, ex: width, ey: height, cropW: width, cropH: height, hayContenido: false };
    }

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, width, height).data;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    // En canvases pequeños (detección rápida a escala 1) muestreamos píxel a píxel para no perder texto fino
    const step = width > 1200 ? 2 : 1;
    for (let y = 0; y < height; y += step) {
        const rowOffset = y * width * 4;
        for (let x = 0; x < width; x += step) {
            const idx = rowOffset + x * 4;
            if (imgData[idx] < 245 || imgData[idx + 1] < 245 || imgData[idx + 2] < 245) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    if (maxX <= minX || maxY <= minY) {
        return { sx: 0, sy: 0, ex: width, ey: height, cropW: width, cropH: height, hayContenido: false };
    }

    const sx = Math.max(0, minX - margen);
    const sy = Math.max(0, minY - margen);
    const ex = Math.min(width, maxX + margen + step);
    const ey = Math.min(height, maxY + margen + step);
    return { sx, sy, ex, ey, cropW: ex - sx, cropH: ey - sy, hayContenido: true };
}

/**
 * Mejora el contraste de un canvas para OCR:
 * - En modo suave (capturas pequeñas/UI): aplica estiramiento lineal de contraste (50..235 -> 0..255)
 *   sin sharpening para preservar la geometría de letras y dígitos pequeños anti-aliased.
 * - En modo estándar (páginas completas/escaneos): elimina fondos claros y marcas de agua.
 */
function mejorarContrasteParaOCR(canvas, { suave = false } = {}) {
    const { width, height } = canvas;
    if (!width || !height) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;

    if (suave) {
        for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const v = lum >= 235 ? 255 : lum <= 50 ? 0 : Math.round(((lum - 50) / 185) * 255);
            data[i] = v;
            data[i + 1] = v;
            data[i + 2] = v;
        }
        ctx.putImageData(img, 0, 0);
        return;
    }

    for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum > 218) {
            data[i] = 255;
            data[i + 1] = 255;
            data[i + 2] = 255;
        } else if (lum < 160) {
            const v = Math.max(0, Math.round(lum * 0.45));
            data[i] = v;
            data[i + 1] = v;
            data[i + 2] = v;
        } else {
            const v = Math.round(lum);
            data[i] = v;
            data[i + 1] = v;
            data[i + 2] = v;
        }
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Binariza un canvas en escala de grises a blanco/negro puro para rescatar
 * códigos o dígitos diminutos en tablas de capturas de pantalla.
 */
function binarizarCanvasParaOCR(canvas, umbral = 205) {
    const { width, height } = canvas;
    if (!width || !height) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;

    for (let i = 0; i < data.length; i += 4) {
        const v = data[i] < umbral ? 0 : 255;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
    }

    ctx.putImageData(img, 0, 0);
}

/**
 * Ejecuta Tesseract sobre un canvas con un modo de segmentación de página (PSM) específico.
 */
async function ejecutarReconocimientoCanvas(worker, canvas, psm = "3", sinDiccionario = false) {
    if (worker) {
        try {
            await worker.setParameters({
                tessedit_pageseg_mode: String(psm),
                preserve_interword_spaces: "1",
                load_system_dawg: sinDiccionario ? "0" : "1",
                load_freq_dawg: sinDiccionario ? "0" : "1",
            });
        } catch {
            // Si la versión no soporta algún parámetro, continuar con defaults
        }
        const ret = await worker.recognize(canvas);
        return ret?.data?.text || "";
    }
    const result = await window.Tesseract.recognize(canvas, "spa");
    return result?.data?.text || "";
}

/**
 * Verifica si un texto ya cumple con el término esperado y/o fecha requerida.
 */
function cumpleCriterioOCR(texto, terminoEsperado = "", requerirFecha = false) {
    if (!terminoEsperado && !requerirFecha) return false;
    const esperadoNorm = terminoEsperado ? normalizeForSearch(terminoEsperado) : "";
    const ocrNorm = normalizeForSearch(texto || "");
    const tieneEsperado = !esperadoNorm || contieneCodigoPaquete(ocrNorm, esperadoNorm);
    const tieneFecha = !requerirFecha || extraerFechas(texto || "").length > 0;
    return tieneEsperado && tieneFecha;
}

/**
 * Ejecuta OCR sobre una página de PDF.js renderizándola a un canvas.
 * Detecta primero la región útil de la página para:
 * - Recortar márgenes blancos grandes (ej. capturas de pantalla pequeñas incrustadas en una hoja A4/Carta).
 * - Re-renderizar solo esa región a alta resolución (hasta ~3000px de ancho) sin desperdiciar memoria.
 * - Aplicar preprocesamiento suave y una segunda pasada con PSM 11 (texto disperso) cuando el contenido es pequeño.
 */
export async function extraerTextoOCRPagina(page, onProgreso = null, opciones = {}) {
    if (typeof window === "undefined" || !window.Tesseract) {
        return "";
    }
    const { terminoEsperado = "", requerirFecha = false } = opciones || {};
    let canvas = null;
    try {
        if (onProgreso) onProgreso("analizando página...");
        const baseViewport = page.getViewport({ scale: 1 });

        // Paso 1: Render ligero para localizar exactamente el área con contenido
        const detectScale = baseViewport.width > 1200 ? 0.5 : 1.0;
        const detectViewport = page.getViewport({ scale: detectScale });
        const detectCanvas = document.createElement("canvas");
        detectCanvas.width = Math.max(1, Math.ceil(detectViewport.width));
        detectCanvas.height = Math.max(1, Math.ceil(detectViewport.height));
        const dctx = detectCanvas.getContext("2d", { willReadFrequently: true });
        dctx.fillStyle = "#ffffff";
        dctx.fillRect(0, 0, detectCanvas.width, detectCanvas.height);

        await page.render({
            canvasContext: dctx,
            viewport: detectViewport,
        }).promise;

        const caja = detectarCajaContenido(detectCanvas, Math.round(12 * detectScale));
        detectCanvas.width = 0;
        detectCanvas.height = 0;

        // Coordenadas de la región útil en unidades base (scale = 1)
        const boxX = caja.hayContenido ? caja.sx / detectScale : 0;
        const boxY = caja.hayContenido ? caja.sy / detectScale : 0;
        const boxW = caja.hayContenido ? caja.cropW / detectScale : baseViewport.width;
        const boxH = caja.hayContenido ? caja.cropH / detectScale : baseViewport.height;

        const areaRatio = (boxW * boxH) / Math.max(1, baseViewport.width * baseViewport.height);
        const heightRatio = boxH / Math.max(1, baseViewport.height);
        const esContenidoPequeno =
            caja.hayContenido &&
            (areaRatio < 0.58 || heightRatio < 0.48 || boxW < 460 || boxH < 360);

        // Paso 2: Escala adaptativa — para capturas/recortes pequeños escalamos el área útil a ~3400px de ancho
        let ocrScale = esContenidoPequeno
            ? Math.min(8.0, Math.max(4.5, 3400 / Math.max(boxW, 1)))
            : (baseViewport.width < 1100 ? 3.0 : 2.5);

        // Límites de seguridad para no exceder memoria del canvas
        const maxDim = 4200;
        const maxPixels = 16000000;
        if (boxW * ocrScale > maxDim) ocrScale = maxDim / boxW;
        if (boxH * ocrScale > maxDim) ocrScale = maxDim / boxH;
        if (boxW * ocrScale * boxH * ocrScale > maxPixels) {
            ocrScale = Math.sqrt(maxPixels / Math.max(1, boxW * boxH));
        }

        if (onProgreso) onProgreso("renderizando página...");
        const viewport = page.getViewport({ scale: ocrScale });
        canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(boxW * ocrScale));
        canvas.height = Math.max(1, Math.ceil(boxH * ocrScale));
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        // Fondo blanco explícito para evitar que áreas transparentes del PDF afecten el OCR
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const renderParams = {
            canvasContext: ctx,
            viewport,
        };
        if (boxX > 0 || boxY > 0) {
            renderParams.transform = [1, 0, 0, 1, -boxX * ocrScale, -boxY * ocrScale];
        }

        await page.render(renderParams).promise;

        if (onProgreso) onProgreso("mejorando imagen...");
        mejorarContrasteParaOCR(canvas, { suave: esContenidoPequeno });

        if (onProgreso) onProgreso("reconociendo texto (OCR)...");
        const workerSpa = await obtenerWorkerTesseract("spa");
        let ocrText = await ejecutarReconocimientoCanvas(workerSpa, canvas, "3");

        // Paso 3: Si no cumplió el criterio (o es captura pequeña), intentar con modelo alfanumérico ("eng" sin DAWG)
        // que evita que el diccionario español deforme códigos (CPF1102/1103/1104) o números de documento pequeños
        let yaCumplio = cumpleCriterioOCR(ocrText, terminoEsperado, requerirFecha);
        const textoMuyCorto = ocrText.replace(/\s+/g, "").length < 60;
        const necesitaRescate = !yaCumplio && (esContenidoPequeno || textoMuyCorto || Boolean(terminoEsperado));

        if (necesitaRescate) {
            if (esContenidoPequeno || /\d/.test(terminoEsperado || "")) {
                if (onProgreso) onProgreso("reconociendo códigos/dígitos (OCR)...");
                const workerEng = await obtenerWorkerTesseract("eng");
                if (workerEng) {
                    const ocrEng = await ejecutarReconocimientoCanvas(workerEng, canvas, "3", true);
                    if (ocrEng && ocrEng.trim().length > 0) {
                        ocrText = (ocrText + "\n" + ocrEng).trim();
                    }
                    yaCumplio = cumpleCriterioOCR(ocrText, terminoEsperado, requerirFecha);
                }
            }
        }

        // Paso 4: Pasadas adicionales (PSM 11, zoom tabla inferior y binarizado) solo si aún falta el dato
        if (!yaCumplio && necesitaRescate && workerSpa) {
            if (onProgreso) onProgreso("refinando reconocimiento (OCR)...");
            const ocrTextSparse = await ejecutarReconocimientoCanvas(workerSpa, canvas, "11");
            if (ocrTextSparse && ocrTextSparse.trim().length > 0) {
                ocrText = (ocrText + "\n" + ocrTextSparse).trim();
            }

            if (!cumpleCriterioOCR(ocrText, terminoEsperado, requerirFecha) && esContenidoPequeno && boxW > 0 && boxH > 0) {
                if (onProgreso) onProgreso("aplicando zoom a tabla (OCR)...");
                const subY = boxY + boxH * 0.42;
                const subH = boxH * 0.58;
                let zoomScale = Math.min(10.0, Math.max(ocrScale, 4200 / Math.max(boxW, 1)));
                if (boxW * zoomScale > maxDim) zoomScale = maxDim / boxW;
                if (subH * zoomScale > maxDim) zoomScale = maxDim / subH;
                if (boxW * zoomScale * subH * zoomScale > maxPixels) {
                    zoomScale = Math.sqrt(maxPixels / Math.max(1, boxW * subH));
                }

                const zoomCanvas = document.createElement("canvas");
                zoomCanvas.width = Math.max(1, Math.ceil(boxW * zoomScale));
                zoomCanvas.height = Math.max(1, Math.ceil(subH * zoomScale));
                const zctx = zoomCanvas.getContext("2d", { willReadFrequently: true });
                zctx.fillStyle = "#ffffff";
                zctx.fillRect(0, 0, zoomCanvas.width, zoomCanvas.height);

                await page.render({
                    canvasContext: zctx,
                    viewport: page.getViewport({ scale: zoomScale }),
                    transform: [1, 0, 0, 1, -boxX * zoomScale, -subY * zoomScale],
                }).promise;

                mejorarContrasteParaOCR(zoomCanvas, { suave: true });
                const workerTabla = (await obtenerWorkerTesseract("eng")) || workerSpa;
                const ocrTextZoom = await ejecutarReconocimientoCanvas(workerTabla, zoomCanvas, "6", true);
                zoomCanvas.width = 0;
                zoomCanvas.height = 0;

                if (ocrTextZoom && ocrTextZoom.trim().length > 0) {
                    ocrText = (ocrText + "\n" + ocrTextZoom).trim();
                }
            }

            const cumplioTrasZoom = cumpleCriterioOCR(ocrText, terminoEsperado, requerirFecha);
            const necesitaBinarizado =
                !cumplioTrasZoom && (Boolean(terminoEsperado) || (esContenidoPequeno && ocrText.replace(/\s+/g, "").length < 120));

            if (necesitaBinarizado) {
                if (onProgreso) onProgreso("rescatando texto pequeño (OCR)...");
                binarizarCanvasParaOCR(canvas, 205);
                const ocrTextBin = await ejecutarReconocimientoCanvas(workerSpa, canvas, "6");
                if (ocrTextBin && ocrTextBin.trim().length > 0) {
                    ocrText = (ocrText + "\n" + ocrTextBin).trim();
                }
            }

            try {
                await workerSpa.setParameters({
                    tessedit_pageseg_mode: "3",
                    load_system_dawg: "1",
                    load_freq_dawg: "1",
                });
            } catch {
                // ignorar
            }
        }

        canvas.width = 0;
        canvas.height = 0;
        canvas = null;

        return ocrText;
    } catch (e) {
        if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
        }
        console.warn("[OCR] Error en página:", e);
        return "";
    }
}

/**
 * Determina si una cadena de texto contiene caracteres no mapeados o corruptos (típicos de fuentes Type 3 sin ToUnicode)
 */
export function tieneTextoCorrupto(texto) {
    if (!texto || texto.length < 10) return false;
    // Si contiene patrones de nombres de glifos Type 3 emitidos sin mapa ToUnicode (/0 /1 /2 /3 /i255)
    if (/\/[0-9]+\s+\/[0-9]+/i.test(texto) || /\/i255/i.test(texto)) {
        return true;
    }
    let ctrlCount = 0;
    const len = texto.length;
    for (let i = 0; i < len; i++) {
        const code = texto.charCodeAt(i);
        // Caracteres de control ASCII comunes en glifos Type 3 sin mapear (\x00-\x08, \x0E-\x1F)
        if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
            ctrlCount++;
            if (ctrlCount >= 6) return true;
        }
    }
    return false;
}

/**
 * Ejecuta OCR sobre las páginas de un documento PDF.
 * Para optimizar velocidad, procesa las primeras páginas (máximo maxPages)
 * o se detiene si el texto acumulado ya satisface un criterio de búsqueda.
 */
export async function extraerTextoOCRDePDF(
    pdf,
    maxPages = 3,
    terminoEsperado = "",
    requerirFecha = false,
    detenerAlEncontrar = true,
    onProgreso = null
) {
    let textoOCR = "";
    const total = Math.min(pdf.numPages, maxPages);
    const esperadoNorm = terminoEsperado ? normalizeForSearch(terminoEsperado) : "";
    const buscandoDesc = [
        terminoEsperado ? `"${terminoEsperado}"` : "",
        requerirFecha ? "fechas" : "",
    ].filter(Boolean).join(" y ");

    for (let i = 1; i <= total; i++) {
        const prefijo = buscandoDesc
            ? `OCR pág. ${i}/${total} (buscando ${buscandoDesc})`
            : `OCR pág. ${i}/${total}`;
        if (onProgreso) onProgreso(prefijo);
        const page = await pdf.getPage(i);
        try {
            const textoPagina = await extraerTextoOCRPagina(
                page,
                onProgreso ? (subPaso) => onProgreso(`${prefijo}: ${subPaso}`) : null,
                { terminoEsperado, requerirFecha }
            );
            textoOCR += textoPagina + " ";

            if (detenerAlEncontrar) {
                // Si se busca un término y además se requieren fechas, no detenerse hasta tener ambos
                const ocrNorm = normalizeForSearch(textoOCR);
                const esperadoSinEspacios = esperadoNorm.replace(/\s+/g, "");
                const tieneEsperado =
                    !esperadoNorm ||
                    ocrNorm.includes(esperadoNorm) ||
                    (esperadoSinEspacios.length >= 4 && ocrNorm.replace(/\s+/g, "").includes(esperadoSinEspacios));
                const tieneFecha = !requerirFecha || extraerFechas(textoOCR).length > 0;

                if (tieneEsperado && tieneFecha) {
                    break;
                }
            }
        } finally {
            if (page && page.cleanup) {
                page.cleanup();
            }
        }
    }
    return textoOCR;
}

/**
 * Extrae el texto digital de un PDF página por página.
 * NO ejecuta OCR general automático para no ralentizar el procesamiento masivo.
 */
export async function extraerTextoPDF(pdf, onProgreso = null) {
    let texto = "";

    for (let i = 1; i <= pdf.numPages; i++) {
        if (onProgreso) {
            onProgreso(`Leyendo texto digital pág. ${i}/${pdf.numPages}...`);
        }
        const page = await pdf.getPage(i);
        try {
            const content = await page.getTextContent();
            const textoPag = content.items.map((t) => t.str).join(" ").trim();
            texto += textoPag + " ";
        } finally {
            if (page && page.cleanup) {
                page.cleanup();
            }
        }
    }

    return texto;
}

/**
 * Extrae todas las fechas de un texto usando REGEX_FECHA
 */
export function extraerFechas(texto) {
    const fechas = [];
    let match;
    REGEX_FECHA.lastIndex = 0;

    while ((match = REGEX_FECHA.exec(texto)) !== null) {
        fechas.push(match[1].replace(/\s+/g, "").trim());
    }

    return fechas;
}

/**
 * Detecta los índices de las fechas que rompen el orden cronológico no decreciente (LNDS).
 * @param {string[]} fechas 
 * @returns {Set<number>} Conjunto de índices desordenados
 */
export function obtenerIndicesDesordenados(fechas) {
    if (!fechas || fechas.length <= 1) return new Set();

    const n = fechas.length;
    let yaOrdenada = true;
    for (let i = 1; i < n; i++) {
        if (fechas[i] < fechas[i - 1]) {
            yaOrdenada = false;
            break;
        }
    }
    if (yaOrdenada) return new Set();

    const timestamps = fechas.map((f) => {
        const t = new Date(f).getTime();
        return isNaN(t) ? f : t;
    });

    const dp = new Array(n).fill(1);
    const parent = new Array(n).fill(-1);

    for (let i = 0; i < n; i++) {
        for (let j = 0; j < i; j++) {
            if (fechas[j] <= fechas[i]) {
                if (dp[j] + 1 > dp[i]) {
                    dp[i] = dp[j] + 1;
                    parent[i] = j;
                } else if (dp[j] + 1 === dp[i]) {
                    const saltoActual =
                        typeof timestamps[i] === "number" &&
                        typeof timestamps[parent[i]] === "number"
                            ? Math.abs(timestamps[i] - timestamps[parent[i]])
                            : 0;
                    const saltoNuevo =
                        typeof timestamps[i] === "number" &&
                        typeof timestamps[j] === "number"
                            ? Math.abs(timestamps[i] - timestamps[j])
                            : 0;
                    if (saltoNuevo < saltoActual) {
                        parent[i] = j;
                    }
                }
            }
        }
    }

    let maxLen = 0;
    let bestEnd = -1;
    for (let i = 0; i < n; i++) {
        if (dp[i] > maxLen) {
            maxLen = dp[i];
            bestEnd = i;
        }
    }

    const indicesEnOrden = new Set();
    let curr = bestEnd;
    while (curr !== -1) {
        indicesEnOrden.add(curr);
        curr = parent[curr];
    }

    const indicesDesordenados = new Set();
    for (let i = 0; i < n; i++) {
        if (!indicesEnOrden.has(i)) {
            indicesDesordenados.add(i);
        }
    }

    return indicesDesordenados;
}

/**
 * Detecta los índices de las fechas que se encuentran duplicadas en la lista.
 * @param {string[]} fechas 
 * @returns {Set<number>} Conjunto de índices que tienen fecha duplicada
 */
export function obtenerIndicesDuplicados(fechas) {
    if (!fechas || fechas.length <= 1) return new Set();

    const conteo = {};
    for (const f of fechas) {
        conteo[f] = (conteo[f] || 0) + 1;
    }

    const indicesDuplicados = new Set();
    fechas.forEach((f, idx) => {
        if (conteo[f] > 1) {
            indicesDuplicados.add(idx);
        }
    });

    return indicesDuplicados;
}

/**
 * Valida que las fechas no estén duplicadas y estén en orden cronológico
 * @returns {Object} { duplicadas: string[], desordenadas: boolean, fechasOrdenadas: string[], fechasDesordenadas: string[], indicesDesordenados: number[], indicesDuplicados: number[] }
 */
export function validarOrdenFechas(fechas) {
    const duplicadas = [];
    const fechasVistas = new Set();

    // Detectar duplicadas
    for (const fecha of fechas) {
        if (fechasVistas.has(fecha)) {
            if (!duplicadas.includes(fecha)) {
                duplicadas.push(fecha);
            }
        }
        fechasVistas.add(fecha);
    }

    // Verificar orden cronológico
    const fechasOrdenadas = [...fechas].sort();
    const desordenadas =
        JSON.stringify(fechas) !== JSON.stringify(fechasOrdenadas);

    const indicesDesordenadosSet = obtenerIndicesDesordenados(fechas);
    const indicesDuplicadosSet = obtenerIndicesDuplicados(fechas);
    const fechasDesordenadas = [
        ...new Set([...indicesDesordenadosSet].map((idx) => fechas[idx])),
    ];

    return {
        duplicadas,
        desordenadas,
        fechasOrdenadas,
        fechasDesordenadas,
        indicesDesordenados: Array.from(indicesDesordenadosSet),
        indicesDuplicados: Array.from(indicesDuplicadosSet),
    };
}

/**
 * Lee un archivo y lo convierte en ArrayBuffer
 */
export async function leerArchivoComoBuffer(file) {
    return await file.arrayBuffer();
}

/**
 * Extrae la cantidad autorizada directamente desde la tabla de Nueva EPS (2da fila, 2da columna)
 * detectando la columna "Cantidad" y la celda numérica situada debajo.
 *
 * @param {Object} pdf - Objeto PDF de PDF.js
 * @returns {Promise<number|null>}
 */
export async function extraerCantidadTablaNuevaEps(pdf) {
    if (!pdf) return null;
    try {
        const totalPags = Math.min(pdf.numPages, 2);
        for (let p = 1; p <= totalPags; p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            const items = content.items
                .map((it) => ({
                    str: (it.str || "").trim(),
                    x: it.transform[4],
                    y: it.transform[5],
                    w: it.width,
                    h: it.height,
                }))
                .filter((it) => it.str.length > 0);

            // 1. Localizar cabecera "Cantidad" (para asegurar que buscamos dentro de la tabla y no en datos del afiliado)
            const cabeceraCantidad = items.find((it) =>
                /^(?:cantidad|cant\.?)$/i.test(it.str)
            );

            if (cabeceraCantidad) {
                const yCabecera = cabeceraCantidad.y;
                const xMinCol = cabeceraCantidad.x - 45;
                const xMaxCol = cabeceraCantidad.x + (cabeceraCantidad.w || 30) + 45;

                // A) Buscar celdas numéricas en la misma columna y debajo de la cabecera
                const candidatos = items.filter(
                    (it) =>
                        it.y < yCabecera &&
                        it.y >= yCabecera - 95 &&
                        it.x >= xMinCol &&
                        it.x <= xMaxCol &&
                        /^\d{1,3}$/.test(it.str)
                );

                if (candidatos.length > 0) {
                    candidatos.sort((a, b) => b.y - a.y);
                    const val = parseInt(candidatos[0].str, 10);
                    if (val > 0) return val;
                }

                // B) Buscar fila con código CUPS (ej. 890101 o E890146) debajo de la cabecera y tomar el número a su derecha
                const itemCupsDebajo = items.find(
                    (it) =>
                        it.y < yCabecera &&
                        it.y >= yCabecera - 95 &&
                        /^[A-Z]{0,2}\d{5,7}$/i.test(it.str)
                );
                if (itemCupsDebajo) {
                    const candidatosCups = items.filter(
                        (it) =>
                            Math.abs(it.y - itemCupsDebajo.y) <= 15 &&
                            it.x > itemCupsDebajo.x &&
                            it.x <= itemCupsDebajo.x + 220 &&
                            /^\d{1,3}$/.test(it.str)
                    );
                    if (candidatosCups.length > 0) {
                        candidatosCups.sort((a, b) => a.x - b.x);
                        const val = parseInt(candidatosCups[0].str, 10);
                        if (val > 0) return val;
                    }
                }

                // C) Fallback por fila horizontal: buscar la fila debajo de cabeceras
                const itemsDebajo = items.filter(
                    (it) => it.y < yCabecera && it.y >= yCabecera - 95
                );
                itemsDebajo.sort((a, b) => a.x - b.x);
                for (const item of itemsDebajo) {
                    if (/^\d{1,3}$/.test(item.str)) {
                        const val = parseInt(item.str, 10);
                        if (val > 0) return val;
                    }
                }
            }
        }
    } catch (err) {
        console.warn("[extraerCantidadTablaNuevaEps] Error:", err);
    }
    return null;
}
