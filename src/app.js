import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs";
import {
    ALLOWED_TYPES,
    PDF_WORKER_URL,
    REGEX_5_VM_EVENTO,
    REGEX_6_OM_EVENTO,
} from "./config/constants.js";
import {
    validarPDF,
    validarArchivosPermitidosEvento,
    procesarArchivo2PaqEvento,
} from "./validators/eventoValidator.js";
import { validarPorPaquete } from "./validators/paqueteValidator.js";
import {
    actualizarHeadersTabla,
    createPlaceholderRow,
    updateRow,
} from "./ui/tableRenderer.js";
import {
    abrirPDFModal,
    cerrarModal,
    inicializarControlesPDF,
} from "./ui/pdfViewer.js";
import {
    mostrarCondicionesPaquete,
    mostrarModalReglasPaquete,
    mostrarAvisoRevisionFirmas,
    mostrarModalPrevalidacionMatriz,
    mostrarModalAlertaFinalValidacion,
    mostrarModalProgramadoDetallado,
    verArchivosCarpeta as verArchivosCarpetaUI,
    verProgramadoCarpeta as verProgramadoCarpetaUI,
    cerrarTodosLosPopupsYModales,
    inicializarCierrePorEscape,
    solicitarPeriodoPermitidoModal,
    solicitarColumnasAOmitirModal,
    solicitarRegistrosAOmitirModal,
    solicitarFilaMatrizPegadaModal,
} from "./ui/modalManager.js";
import { formatearPeriodoLegible } from "./utils/textUtils.js";
import {
    aplicarFiltros,
    reiniciarFiltros,
    actualizarResumen,
    actualizarProgreso,
    normalizarTipoError,
    copiarTodosErroresVisibles,
} from "./ui/filterManager.js";
import {
    copiarNumero,
    copiarFormatoCompleto,
    copiarHallazgosCompletos,
    copiarTextoSimple,
    copiarErrorMatriz,
    copiarErrorIndividual,
    mostrarToastCopia,
} from "./utils/clipboardUtils.js";
import {
    agruparArchivosInteligente,
    ordenarCarpetasPorPaquete,
    recorrerCarpetaRecursivo,
} from "./services/folderService.js";
import {
    cargarXLSX,
    exportarXLSX,
    exportarResumenErroresXLSX,
    exportarErroresVisiblesXLSX,
    exportarFomagEvento,
} from "./services/excelExportService.js";
import { exportarCertificadoPDF } from "./services/pdfExportService.js";
import {
    leerArchivoMatriz,
    parsearMatriz,
    construirMatrizDesdeFilaPegada,
    listarColumnasConfigurablesMatriz,
    normalizarDocumentoMatriz,
    buscarPacienteEnMatriz,
} from "./services/matrixService.js";

// Configurar worker de PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

// Elementos del DOM
const inputMatriz = document.getElementById("inputMatriz");
const matrixDropzone = document.getElementById("matrixDropzone");
const matrixDropzoneTitle = document.getElementById("matrixDropzoneTitle");
const matrixDropzoneSubtitle = document.getElementById("matrixDropzoneSubtitle");
const matrizInfoBadge = document.getElementById("matrizInfoBadge");
const matrizNombreArchivo = document.getElementById("matrizNombreArchivo");
const matrizStatsTexto = document.getElementById("matrizStatsTexto");
const btnVerPrevalidacion = document.getElementById("btnVerPrevalidacion");
const btnOmitirColumnasMatriz = document.getElementById("btnOmitirColumnasMatriz");
const btnOmitirRegistrosMatriz = document.getElementById("btnOmitirRegistrosMatriz");

const input = document.getElementById("inputFolder");
const btnAbrirFS = document.getElementById("btnAbrirFS");
const btnDescargar = document.getElementById("btnDescargar");
const btnDescargarPDF = document.getElementById("btnDescargarPDF");
const btnDescargarMatriz = document.getElementById("btnDescargarMatriz");
const estado = document.getElementById("estado");
const tabla = document.getElementById("tabla");
const tablaBody = document.querySelector("#tabla tbody");
const tablaHeader = document.getElementById("tablaHeader");
const tipoValidacionSelect = document.getElementById("tipoValidacion");
const tipoPaqueteSelect = document.getElementById("tipoPaquete");
const paqueteOptionsDiv = document.getElementById("paqueteOptions");
const convenioSelect = document.getElementById("convenio");
const resumenDiv = document.getElementById("resumen");
const filtrosDiv = document.getElementById("filtros");
const buscarDocumentoInput = document.getElementById("buscarDocumento");
const mostrarExitosCheckbox = document.getElementById("mostrarExitos");
const filtroPaqueteSelect = document.getElementById("filtroPaquete");
const filtroServicioSelect = document.getElementById("filtroServicio");
const grupoFiltroEstado = document.getElementById("grupoFiltroEstado");
const limpiarFiltrosBtn = document.getElementById("limpiarFiltros");
const btnLimpiarTodo = document.getElementById("btnLimpiar");
const barraProgresoDiv = document.getElementById("barraProgreso");
const progresoTexto = document.getElementById("progresoTexto");
const progresoDetalle = document.getElementById("progresoDetalle");
const progresoPorcentaje = document.getElementById("progresoPorcentaje");
const progresoFill = document.getElementById("progresoFill");
const resumenErroresDiv = document.getElementById("resumenErrores");
const listaErroresDiv = document.getElementById("listaErrores");
const paqueteCondicionesContent = document.getElementById("paqueteCondicionesContent");
const seccionSoportes = document.getElementById("seccionSoportes");

// Agrupación de elementos para gestores de UI
const domElements = {
    input,
    tabla,
    tablaBody,
    tablaHeader,
    resumenDiv,
    filtrosDiv,
    buscarDocumentoInput,
    mostrarExitosCheckbox,
    filtroPaqueteSelect,
    filtroServicioSelect,
    grupoFiltroEstado,
    resumenErroresDiv,
    listaErroresDiv,
    progresoFill,
    progresoPorcentaje,
    progresoTexto,
    progresoDetalle,
};

const periodoSidebarCard = document.getElementById("periodoSidebarCard");
const periodoSidebarTexto = document.getElementById("periodoSidebarTexto");
const btnCambiarPeriodoSidebar = document.getElementById("btnCambiarPeriodoSidebar");

// Estado global de la aplicación
let todosLosResultados = {};
let todasLasCarpetas = [];
let datosMatrizGlobal = null; // Almacena { pacientesPorDoc, pacientesList, diagnosticoGlobal }
let rawRowsMatrizActual = null; // Filas crudas del Excel para permitir re-parseo dinámico
let columnasOmitidasMatriz = new Set(["GERIATRIA"]);
let registrosOmitidosMatriz = new Set(); // Documentos normalizados de pacientes a omitir de la validación
const appState = {
    estadoFiltroActivo: "",
    erroresSeleccionados: new Set(),
    periodoPermitido: { desde: "", hasta: "" },
};

function actualizarBadgePeriodoUI() {
    if (!periodoSidebarCard || !periodoSidebarTexto) return;
    const { desde, hasta } = appState.periodoPermitido || {};
    if (desde || hasta) {
        periodoSidebarTexto.textContent = formatearPeriodoLegible(desde, hasta);
        periodoSidebarCard.classList.remove("oculto");
    } else {
        periodoSidebarTexto.textContent = "Sin restricción";
        periodoSidebarCard.classList.remove("oculto");
    }
}

// Worker ligero para programar callbacks sin throttling cuando la pestaña está oculta
let _bgTimerWorker = null;
let _bgTimerCallbacks = new Map();
let _bgTimerSeq = 1;

function programarEnSegundoPlano(callback, delayMs = 0) {
    if (typeof Worker !== "undefined" && typeof Blob !== "undefined") {
        try {
            if (!_bgTimerWorker) {
                const code = "self.onmessage=function(e){setTimeout(function(){self.postMessage(e.data.id);},e.data.delay||0);};";
                const blobUrl = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
                _bgTimerWorker = new Worker(blobUrl);
                URL.revokeObjectURL(blobUrl);
                _bgTimerWorker.onmessage = (e) => {
                    const cb = _bgTimerCallbacks.get(e.data);
                    if (cb) {
                        _bgTimerCallbacks.delete(e.data);
                        cb();
                    }
                };
            }
            const id = _bgTimerSeq++;
            _bgTimerCallbacks.set(id, callback);
            _bgTimerWorker.postMessage({ id, delay: delayMs });
            return id;
        } catch (_) {
            // Si el entorno bloquea Workers por Blob/CSP, usar MessageChannel abajo
        }
    }
    if (typeof MessageChannel !== "undefined") {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            channel.port2.close();
            callback();
        };
        channel.port2.postMessage(null);
        return -1;
    }
    return setTimeout(callback, delayMs);
}

// Ceder ejecución al hilo principal sin sufrir el throttling de setTimeout en segundo plano
const cederHiloPrincipal = () => new Promise((resolve) => programarEnSegundoPlano(resolve, 0));

// Mantiene el proceso de la pestaña con prioridad activa en Chrome/Edge mientras procesa
function iniciarKeepAliveAudio() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return () => {};
        const ctx = new AudioCtx();
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(ctx.destination);
        source.start(0);
        return () => {
            try { source.stop(); } catch (_) {}
            try { ctx.close(); } catch (_) {}
        };
    } catch (_) {
        return () => {};
    }
}

let _validacionesActivas = 0;
let _nativeRAF = null;
let _nativeCancelRAF = null;

function activarBypassRAFEnSegundoPlano() {
    _validacionesActivas++;
    if (_validacionesActivas !== 1 || typeof window === "undefined" || !window.requestAnimationFrame) {
        return;
    }
    _nativeRAF = window.requestAnimationFrame.bind(window);
    _nativeCancelRAF = window.cancelAnimationFrame?.bind(window);
    const cancelados = new Set();

    window.requestAnimationFrame = (cb) => {
        if (!document.hidden) {
            return _nativeRAF(cb);
        }
        // En pestaña oculta/minimizada, rAF nativo se congela y bloquea pdf.js page.render;
        // lo resolvemos vía Web Worker para que no se detenga el OCR ni la validación.
        const fakeId = programarEnSegundoPlano(() => {
            if (!cancelados.has(fakeId)) {
                cb(performance.now());
            } else {
                cancelados.delete(fakeId);
            }
        }, 16);
        return fakeId;
    };

    if (_nativeCancelRAF) {
        window.cancelAnimationFrame = (id) => {
            cancelados.add(id);
            _bgTimerCallbacks.delete(id);
            try { _nativeCancelRAF(id); } catch (_) {}
        };
    }
}

function desactivarBypassRAFEnSegundoPlano() {
    _validacionesActivas = Math.max(0, _validacionesActivas - 1);
    if (_validacionesActivas === 0 && _nativeRAF) {
        window.requestAnimationFrame = _nativeRAF;
        if (_nativeCancelRAF) window.cancelAnimationFrame = _nativeCancelRAF;
        _nativeRAF = null;
        _nativeCancelRAF = null;
    }
}

// Evita que el navegador congele o suspenda la pestaña mientras hay una validación en curso
async function ejecutarSinCongelamiento(tarea) {
    activarBypassRAFEnSegundoPlano();
    const detenerAudio = iniciarKeepAliveAudio();
    try {
        if (typeof navigator !== "undefined" && navigator.locks?.request) {
            return await navigator.locks.request("validador-fomag-procesamiento", tarea);
        }
        return await tarea();
    } finally {
        detenerAudio();
        desactivarBypassRAFEnSegundoPlano();
    }
}

/**
 * Selección de carpetas y filas en la tabla
 */
export function seleccionarCarpeta(carpeta, filaEspecifica = null) {
    if (!tablaBody) return;

    tablaBody.querySelectorAll("tr.selected, tr.selected-folder, tr.selected-service").forEach((tr) => {
        tr.classList.remove("selected", "selected-folder", "selected-service");
    });

    if (!carpeta) {
        if (filaEspecifica) {
            filaEspecifica.classList.add("selected");
            if (filaEspecifica.getAttribute("data-servicio")) {
                filaEspecifica.classList.add("selected-service");
            }
        }
        return;
    }

    const selector = `tr[data-carpeta="${CSS.escape ? CSS.escape(carpeta) : carpeta}"]`;
    const filas = tablaBody.querySelectorAll(selector);
    filas.forEach((tr) => {
        tr.classList.add("selected-folder");
    });

    if (filaEspecifica) {
        filaEspecifica.classList.add("selected");
        if (filaEspecifica.getAttribute("data-servicio")) {
            filaEspecifica.classList.add("selected-service");
        }
    } else if (filas.length > 0) {
        filas[0].classList.add("selected");
    }
}

export function seleccionarFila(fila) {
    if (!fila) return;
    const carpeta = fila.getAttribute("data-carpeta");
    seleccionarCarpeta(carpeta, fila);
}

/**
 * Limpia los resultados y resetea la interfaz
 */
function limpiarResultados(limpiarInput = false) {
    if (todosLosResultados) {
        Object.values(todosLosResultados).forEach((r) => {
            if (r && r.fileUrls) {
                Object.values(r.fileUrls).forEach((url) => {
                    if (url && typeof url === "string" && url.startsWith("blob:")) {
                        URL.revokeObjectURL(url);
                    }
                });
            }
        });
    }
    tablaBody.innerHTML = "";
    estado.classList.add("oculto");
    resumenDiv.classList.add("oculto");
    filtrosDiv.classList.add("oculto");
    barraProgresoDiv.classList.add("oculto");
    btnLimpiarTodo.classList.add("oculto");
    btnDescargar.classList.add("oculto");
    if (btnDescargarPDF) btnDescargarPDF.classList.add("oculto");
    btnDescargarMatriz.classList.add("oculto");
    resumenErroresDiv.classList.add("oculto");
    delete resumenErroresDiv.dataset.initialized;

    if (limpiarInput && input) {
        input.value = "";
    }

    // Resetear también la matriz cargada y el periodo si se limpia todo
    if (limpiarInput) {
        datosMatrizGlobal = null;
        rawRowsMatrizActual = null;
        columnasOmitidasMatriz = new Set(["GERIATRIA"]);
        registrosOmitidosMatriz = new Set();
        appState.periodoPermitido = { desde: "", hasta: "" };
        if (inputMatriz) inputMatriz.value = "";
        if (matrizInfoBadge) matrizInfoBadge.classList.add("oculto");
        if (matrixDropzoneTitle) matrixDropzoneTitle.textContent = "Adjuntar Matriz";
        if (matrixDropzoneSubtitle) matrixDropzoneSubtitle.textContent = "Excel o CSV de programación";
        if (matrizNombreArchivo) matrizNombreArchivo.textContent = "";
        if (matrizStatsTexto) matrizStatsTexto.textContent = "0 pacientes cargados";
        if (seccionSoportes) seccionSoportes.classList.add("oculto");
        if (periodoSidebarCard) periodoSidebarCard.classList.add("oculto");
        if (periodoSidebarTexto) periodoSidebarTexto.textContent = "Todos los periodos";
    }

    // Resetear contadores del ribbon superior
    ["statTotal", "statExito", "statAlertas", "statErrores"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = "0";
    });

    reiniciarFiltros(domElements, appState, false);
    todosLosResultados = {};
    todasLasCarpetas = [];
    listaErroresDiv.innerHTML = "";
    progresoFill.style.width = "0%";
}

/**
 * Inicializa el objeto de resultados para una carpeta
 */
function inicializarResultado(tipoValidacion, tipoPaquete, convenio = "capital-salud") {
    return {
        pdfs:
            tipoValidacion === "evento"
                ? {
                      "2.pdf": "—",
                      "3.pdf": "—",
                      "4.pdf": "—",
                      "5.pdf": "—",
                  }
                : {},
        pdfsPorServicio: {},
        fechasPorServicio: {},
        servicios: new Set(),
        errores: [],
        erroresPorServicio: {},
        exitosPorServicio: {},
        alertasPorServicio: {},
        fechas: [],
        fileUrls: {},
        tipoValidacion,
        tipoPaquete,
        convenio,
        buscarEn2Paq: new Set(),
        numerosPorServicio: {},
        numeroFomag: null,
        periodoPermitido: appState.periodoPermitido ? { ...appState.periodoPermitido } : null,
    };
}

/**
 * Detecta el tipo de servicio desde el nombre de carpeta para validación por evento
 */
function detectarTipoCarpeta(carpeta, resultado, convenio = "capital-salud") {
    const carpetaUpper = carpeta.toUpperCase();
    const tipoDetectado = ALLOWED_TYPES.find((t) => carpetaUpper.includes(t));
    resultado.tipo = tipoDetectado || null;

    if (!tipoDetectado && convenio !== "fomag" && convenio !== "nueva-eps") {
        resultado.errores.push(
            `Por Evento: la carpeta debe incluir un tipo válido (${ALLOWED_TYPES.join(", ")})`
        );
    }
}

/**
 * Inicializa las URLs de los archivos PDF
 */
function inicializarURLsArchivos(archivos, resultado) {
    resultado.fileUrls = {
        "2.pdf": null,
        "3.pdf": null,
        "4.pdf": null,
        "5.pdf": null,
    };

    for (const f of archivos) {
        if ((f.type && f.type.includes("pdf")) || f.name.toLowerCase().endsWith(".pdf")) {
            const url = URL.createObjectURL(f);
            resultado.fileUrls[f.name] = url;
            if (resultado.fileUrls.hasOwnProperty(f.name)) {
                resultado.fileUrls[f.name] = url;
            }
        }
    }
}

/**
 * Procesa la validación por evento para una carpeta
 */
async function procesarValidacionEvento(
    carpeta,
    archivos,
    nombres,
    nroDocumento,
    resultados,
    convenio
) {
    validarArchivosPermitidosEvento(archivos, resultados, carpeta, convenio);

    if (convenio === "nueva-eps") {
        resultados[carpeta].alertasPorServicio = resultados[carpeta].alertasPorServicio || {};
        resultados[carpeta].alertasPorServicio["General"] = resultados[carpeta].alertasPorServicio["General"] || [];
        resultados[carpeta].alertasPorServicio["General"].push(
            "ℹ️ Nota de auditoría Nueva EPS (Evento): La parametrización de autorizaciones individuales por evento está en proceso de definición; verificar códigos según contrato."
        );
    }

    if (convenio === "fomag" || convenio === "nueva-eps") {
        const tieneNum = (num) =>
            nombres.some((n) => new RegExp(`^${num}\\s+`, "i").test(n));
        ["2", "4", "5"].forEach((num) => {
            const key = `${num}.pdf`;
            if (nombres.includes(key) || tieneNum(num)) {
                resultados[carpeta].pdfs[key] = "✔";
            } else {
                resultados[carpeta].errores.push(`Falta ${key}`);
            }
        });
        resultados[carpeta].pdfs["3.pdf"] = nombres.includes("3.pdf")
            ? "✔"
            : "—";

        if (convenio === "nueva-eps") {
            const tipoUpper = (resultados[carpeta].tipo || "").toUpperCase();
            const carpetaUpper = (carpeta || "").toUpperCase();
            const esMedicinaGeneral =
                tipoUpper.includes("890101") ||
                tipoUpper.includes("MEDICA GENERAL") ||
                tipoUpper.includes("MEDICINA GENERAL") ||
                tipoUpper === "VM" ||
                carpetaUpper.includes("890101") ||
                nombres.some((n) => /^2\s+vm\.pdf$/i.test(n));

            if (!esMedicinaGeneral) {
                const tiene6Om = nombres.some((n) => REGEX_6_OM_EVENTO.test(n));
                const tiene5Vm = nombres.some((n) => REGEX_5_VM_EVENTO.test(n));
                if (!tiene6Om) {
                    resultados[carpeta].errores.push("Falta 6 om.pdf (o 6 OM/VM con horas)");
                }
                if (!tiene5Vm) {
                    resultados[carpeta].errores.push("Falta 5 vm.pdf (o 5 VM con horas)");
                }
            }
        }
    } else {
        ["2.pdf", "3.pdf", "4.pdf", "5.pdf"].forEach((p) => {
            if (nombres.includes(p)) {
                resultados[carpeta].pdfs[p] = "✔";
            } else {
                resultados[carpeta].errores.push(`Falta ${p}`);
            }
        });
    }

    const archivosPDF = archivos.filter((f) => (f.type && f.type.includes("pdf")) || f.name.toLowerCase().endsWith(".pdf"))
        .sort((a, b) => {
            const numA = parseInt(a.name.match(/^(\d+)/)?.[1] || "99");
            const numB = parseInt(b.name.match(/^(\d+)/)?.[1] || "99");
            return numA - numB;
        });

    let archivo2Paq = null;
    const serviciosCon5 = new Set();

    if (convenio === "fomag" || convenio === "nueva-eps") {
        archivo2Paq = archivos.find(
            (f) => f.name.toLowerCase() === "2 paq.pdf"
        );
        for (const nombre of nombres) {
            const match5 = nombre
                .toLowerCase()
                .match(
                    /^5\s+(vm|enf12|enf|venf|ch|tf|tr|succion|suc|trs|ts|psi|to|fon|nut)\.pdf$/
                );
            if (match5) {
                let serv = match5[1];
                if (serv === "suc") serv = "succion";
                serviciosCon5.add(serv.toUpperCase());
            }
        }

        if (archivo2Paq && serviciosCon5.size > 0) {
            estado.textContent = `Procesando: ${carpeta} / 2 paq.pdf`;
            await procesarArchivo2PaqEvento(
                archivo2Paq,
                carpeta,
                resultados,
                [...serviciosCon5],
                convenio
            );
        }

        const serviciosDetectados = new Set();
        const regexServicioValidacion =
            /^([245])\s+(vm|enf12|enf|venf|ch|tf|tr|succion|suc|trs|ts|psi|to|fon|nut)\.pdf$/i;

        for (const nombre of nombres) {
            const match = nombre.match(regexServicioValidacion);
            if (match) {
                let s = match[2].toLowerCase();
                if (s === "suc") s = "succion";
                serviciosDetectados.add(s.toUpperCase());
            }
        }

        for (const servicio of serviciosDetectados) {
            if (convenio === "nueva-eps" && servicio === "VM") {
                const tipoUpper = (resultados[carpeta].tipo || "").toUpperCase();
                const carpetaUpper = (carpeta || "").toUpperCase();
                const esMedicina =
                    tipoUpper.includes("890101") ||
                    tipoUpper.includes("MEDICA GENERAL") ||
                    tipoUpper.includes("MEDICINA GENERAL") ||
                    tipoUpper === "VM" ||
                    carpetaUpper.includes("890101") ||
                    nombres.some((n) => /^2\s+vm\.pdf$/i.test(n));
                if (!esMedicina) continue;
            }
            const srvLower = servicio.toLowerCase();
            const tiene5 = nombres.some((n) =>
                new RegExp(`^5\\s+${srvLower}\\.pdf$`, "i").test(n)
            );
            const tiene4 = nombres.some((n) =>
                new RegExp(`^4\\s+${srvLower}\\.pdf$`, "i").test(n)
            );
            const tiene2Individual = nombres.some((n) =>
                new RegExp(`^2\\s+${srvLower}\\.pdf$`, "i").test(n)
            );
            const tiene2Paq = nombres.some(
                (n) => n.toLowerCase() === "2 paq.pdf"
            );
            const tiene2 = tiene2Individual || tiene2Paq;

            resultados[carpeta].erroresPorServicio[servicio] =
                resultados[carpeta].erroresPorServicio[servicio] || [];

            if (!tiene5) resultados[carpeta].erroresPorServicio[servicio].push(`Falta 5 ${srvLower}.pdf`);
            if (!tiene4) resultados[carpeta].erroresPorServicio[servicio].push(`Falta 4 ${srvLower}.pdf`);
            if (!tiene2) resultados[carpeta].erroresPorServicio[servicio].push(`Falta 2 ${srvLower}.pdf (o 2 paq.pdf)`);
        }
    }

    for (const file of archivosPDF) {
        if (file.name.toLowerCase() === "2 paq.pdf") continue;

        estado.textContent = `Procesando: ${carpeta} / ${file.name}`;
        const carpetaIndex = todasLasCarpetas.indexOf(carpeta) + 1;
        if (carpetaIndex > 0) {
            actualizarProgreso(
                carpetaIndex,
                todasLasCarpetas.length,
                carpeta,
                file.name,
                domElements
            );
        }
        await validarPDF(file, carpeta, nroDocumento, resultados, convenio, appState.periodoPermitido);
        updateRow(
            tablaBody,
            carpeta,
            resultados[carpeta],
            mostrarExitosCheckbox ? mostrarExitosCheckbox.checked : false
        );
    }

    // Reconciliación definitiva de Cant Autorizaciones vs Cant Evoluciones
    if (convenio === "fomag" || convenio === "nueva-eps") {
        const serviciosDetectados = new Set();
        for (const nombre of nombres) {
            const match = nombre.match(/^([245])\s+(vm|enf12|enf|venf|ch|tf|tr|succion|suc|trs|ts|psi|to|fon|nut)\.pdf$/i);
            if (match) {
                let s = match[2].toLowerCase();
                if (s === "suc") s = "succion";
                serviciosDetectados.add(s.toUpperCase());
            }
        }

        for (const servicio of serviciosDetectados) {
            const cantAuto = resultados[carpeta].numerosPorServicio?.[servicio] ?? resultados[carpeta].numeroAutorizaciones ?? 0;
            const fechasServ = resultados[carpeta].fechasPorServicio?.[servicio] || [];
            const fechasComp = servicio === "PSI" ? fechasServ.slice(0, 1) : fechasServ;
            const cantHC = fechasComp.length;

            if (resultados[carpeta].erroresPorServicio?.[servicio]) {
                resultados[carpeta].erroresPorServicio[servicio] = resultados[carpeta].erroresPorServicio[servicio].filter(
                    (msg) => !msg.startsWith("Cant autorizaciones")
                );
            }
            if (resultados[carpeta].alertasPorServicio?.[servicio]) {
                resultados[carpeta].alertasPorServicio[servicio] = resultados[carpeta].alertasPorServicio[servicio].filter(
                    (msg) => !msg.startsWith("Cant autorizaciones")
                );
            }
            if (resultados[carpeta].exitosPorServicio?.[servicio]) {
                resultados[carpeta].exitosPorServicio[servicio] = resultados[carpeta].exitosPorServicio[servicio].filter(
                    (msg) => !msg.startsWith("Cant autorizaciones")
                );
            }

            if (cantAuto !== cantHC) {
                if (cantAuto < cantHC) {
                    resultados[carpeta].erroresPorServicio[servicio] = resultados[carpeta].erroresPorServicio[servicio] || [];
                    resultados[carpeta].erroresPorServicio[servicio].push(
                        `Cant autorizaciones ${cantAuto} < cant evoluciones ${cantHC}`
                    );
                } else {
                    resultados[carpeta].alertasPorServicio = resultados[carpeta].alertasPorServicio || {};
                    resultados[carpeta].alertasPorServicio[servicio] = resultados[carpeta].alertasPorServicio[servicio] || [];
                    resultados[carpeta].alertasPorServicio[servicio].push(
                        `Cant autorizaciones ${cantAuto} > cant evoluciones ${cantHC}`
                    );
                }
            } else if (cantAuto > 0) {
                resultados[carpeta].exitosPorServicio[servicio] = resultados[carpeta].exitosPorServicio[servicio] || [];
                resultados[carpeta].exitosPorServicio[servicio].push(
                    `Cant autorizaciones ${cantAuto} = cant evoluciones ${cantHC}`
                );
            }
        }
    }
}

/**
 * Orquesta el procesamiento de archivos agrupados
 */
async function procesarLoteArchivos(archivosLista) {
    return ejecutarSinCongelamiento(async () => {
    try {
        reiniciarFiltros(domElements, appState, false);
        tablaBody.innerHTML = "";
        estado.classList.remove("oculto");
        barraProgresoDiv.classList.remove("oculto");
        btnLimpiarTodo.classList.remove("oculto");
        resumenDiv.classList.add("oculto");
        if (resumenErroresDiv) {
            resumenErroresDiv.classList.add("oculto");
            delete resumenErroresDiv.dataset.initialized;
        }
        filtrosDiv.classList.add("oculto");

        const resultados = {};
        todosLosResultados = resultados;
        const tipoValidacion = tipoValidacionSelect.value;
        const tipoPaqueteFallback = tipoPaqueteSelect.value;
        const convenio = convenioSelect.value;

        actualizarHeadersTabla(
            tabla,
            tablaHeader,
            tipoValidacion,
            tipoPaqueteFallback,
            convenio
        );

        // Validar que la matriz esté cargada obligatoriamente para validación por paquete
        if (tipoValidacion === "paquete" && !datosMatrizGlobal) {
            estado.classList.remove("oculto");
            estado.textContent = "❌ Error: Debe adjuntar primero la matriz Excel/CSV (Paso 1) antes de validar los soportes.";
            alert("Por favor adjunta la matriz de programación (.xlsx, .xls, .csv) en el Paso 1 antes de cargar los soportes.");
            return;
        }

        const carpetasAgrupadas = agruparArchivosInteligente(
            archivosLista,
            tipoPaqueteFallback,
            tipoValidacion
        );
        const carpetasKeys = ordenarCarpetasPorPaquete(carpetasAgrupadas);
        const totalCarpetas = carpetasKeys.length;

        if (totalCarpetas === 0) {
            estado.classList.remove("oculto");
            estado.textContent =
                "❌ Error: No se encontraron carpetas. Asegúrate de seleccionar una carpeta (no archivos individuales).";
            return;
        }

        // Registrar qué documentos de la matriz fueron encontrados en las carpetas
        const documentosProcesadosSet = new Set();

        todasLasCarpetas = carpetasKeys;
        let carpetasProcesadas = 0;

        for (const carpetaKey of carpetasKeys) {
            const infoCarpeta = carpetasAgrupadas[carpetaKey];
            const carpeta = infoCarpeta.carpetaNombre;
            let paqueteParaCarpeta = infoCarpeta.tipoPaquete;

            // Búsqueda en la matriz tal cual viene escrita la carpeta
            const claveBusquedaMatriz = normalizarDocumentoMatriz(carpeta);
            // Extracción del número de documento (solo dígitos numéricos, ignorando prefijos como TI, CC, RC, etc.)
            const nroDocumento = (carpeta.match(/\d+/)?.[0] || carpeta).trim();

            // Cruce con la matriz si existe (buscando coincidencia por documento y paquete)
            let datosMatrizPaciente = null;
            if (datosMatrizGlobal) {
                datosMatrizPaciente = buscarPacienteEnMatriz(
                    datosMatrizGlobal,
                    claveBusquedaMatriz || nroDocumento,
                    paqueteParaCarpeta
                );

                // Si no hizo match y la matriz tiene exactamente 1 paciente cargado (modo fila individual)
                if (!datosMatrizPaciente && datosMatrizGlobal.pacientesList?.length === 1) {
                    const unicoPaciente = datosMatrizGlobal.pacientesList[0];
                    const unicoDocSoloNum = String(unicoPaciente.documento || "").replace(/\D/g, "");
                    const nroDocSoloNum = String(nroDocumento || "").replace(/\D/g, "");
                    if (unicoDocSoloNum && nroDocSoloNum && unicoDocSoloNum === nroDocSoloNum) {
                        datosMatrizPaciente = unicoPaciente;
                    }
                }
                if (datosMatrizPaciente) {
                    const paqAsoc = infoCarpeta.tipoPaquete === "EVENTO"
                        ? "EVENTO"
                        : (datosMatrizPaciente.paquete || paqueteParaCarpeta || "SIN_PAQUETE");
                    documentosProcesadosSet.add(`${claveBusquedaMatriz}_${paqAsoc}`);
                    documentosProcesadosSet.add(`${nroDocumento}_${paqAsoc}`);

                    // Si la carpeta no tenía paquete explícito en disco o venía en auto/fallback, tomar el de la matriz
                    // PERO si fue detectada como EVENTO explícitamente en su ruta física, NO sobreescribir con paquete
                    if (infoCarpeta.tipoPaquete === "EVENTO") {
                        paqueteParaCarpeta = "EVENTO";
                    } else if (!infoCarpeta.tipoPaquete || infoCarpeta.tipoPaquete === "auto" || infoCarpeta.tipoPaquete === "CPF1108" || infoCarpeta.tipoPaquete === "E890190") {
                        if (datosMatrizPaciente.paquete) {
                            paqueteParaCarpeta = datosMatrizPaciente.paquete;
                        } else if (datosMatrizPaciente.esFacturarEvento) {
                            paqueteParaCarpeta = "EVENTO";
                        } else {
                            paqueteParaCarpeta = "SIN_PAQUETE";
                        }
                    }
                }
            }

            resultados[carpetaKey] = inicializarResultado(
                tipoValidacion,
                paqueteParaCarpeta,
                convenio
            );
            resultados[carpetaKey].tipoPaquete = paqueteParaCarpeta;
            resultados[carpetaKey].nroDocumento = nroDocumento;
            resultados[carpetaKey].datosMatriz = datosMatrizPaciente;
            resultados[carpetaKey].columnasOmitidasMatriz = Array.from(columnasOmitidasMatriz);
            resultados[carpetaKey].auditor = infoCarpeta.auditor || "";
            resultados[carpetaKey].rutaRelativa = infoCarpeta.rutaRelativa || "";

            if (tipoValidacion === "evento") {
                detectarTipoCarpeta(carpeta, resultados[carpetaKey], convenio);
            } else {
                resultados[carpetaKey].tipo = paqueteParaCarpeta;
            }

            // Si el paciente de la carpeta NO está en la matriz cargada: ERROR
            if (datosMatrizGlobal && !datosMatrizPaciente && tipoValidacion === "paquete") {
                resultados[carpetaKey].servicios.add("General");
                resultados[carpetaKey].erroresPorServicio["General"] =
                    resultados[carpetaKey].erroresPorServicio["General"] || [];
                const docMsg = nroDocumento || carpeta;
                let msgNoMatriz = `El paciente ${docMsg} no está en la matriz cargada.`;
                if (paqueteParaCarpeta === "EVENTO") {
                    msgNoMatriz = `El paciente ${docMsg} por EVENTO no está en la matriz cargada.`;
                } else if (paqueteParaCarpeta && paqueteParaCarpeta !== "SIN_PAQUETE") {
                    msgNoMatriz = `El paciente ${docMsg} con paquete ${paqueteParaCarpeta} no está en la matriz cargada.`;
                }
                resultados[carpetaKey].erroresPorServicio["General"].push(msgNoMatriz);
            }

            if (infoCarpeta.errorPaquete) {
                resultados[carpetaKey].servicios.add("General");
                resultados[carpetaKey].erroresPorServicio["General"] =
                    resultados[carpetaKey].erroresPorServicio["General"] || [];
                resultados[carpetaKey].erroresPorServicio["General"].push(
                    infoCarpeta.errorPaquete
                );
            }

            createPlaceholderRow(
                tablaBody,
                carpetaKey,
                tipoValidacion,
                paqueteParaCarpeta
            );

            const archivos = infoCarpeta.archivos;
            const nombres = archivos.map((a) => a.name);

            resultados[carpetaKey].primerArchivoRelPath =
                archivos[0]?.webkitRelativePath || carpeta;
            resultados[carpetaKey].listaArchivos = nombres;
            inicializarURLsArchivos(archivos, resultados[carpetaKey]);

            if (tipoValidacion === "paquete") {
                await validarPorPaquete(
                    carpetaKey,
                    archivos,
                    paqueteParaCarpeta,
                    nroDocumento,
                    resultados,
                    estado,
                    (carp, res) =>
                        updateRow(
                            tablaBody,
                            carp,
                            res,
                            Boolean(mostrarExitosCheckbox?.checked)
                        ),
                    convenio,
                    (nombreArchivo, detalleAccion = "") => {
                        actualizarProgreso(
                            carpetasProcesadas + 1,
                            totalCarpetas,
                            carpeta,
                            nombreArchivo,
                            domElements,
                            detalleAccion
                        );
                    },
                    appState.periodoPermitido
                );
            } else {
                await procesarValidacionEvento(
                    carpetaKey,
                    archivos,
                    nombres,
                    nroDocumento,
                    resultados,
                    convenio
                );
                updateRow(
                    tablaBody,
                    carpetaKey,
                    resultados[carpetaKey],
                    Boolean(mostrarExitosCheckbox?.checked)
                );
            }

            const row = document.querySelector(`tr[data-carpeta="${carpetaKey}"]`);
            if (row) row.classList.remove("processing");

            carpetasProcesadas++;
            actualizarProgreso(carpetasProcesadas, totalCarpetas, carpeta, "", domElements);
            actualizarResumen(resultados, domElements, appState, true, exportarResumenErroresXLSX);

            await cederHiloPrincipal();
        }

        // VALIDACIÓN BIDIRECCIONAL: Pacientes de la matriz que no tienen carpeta de soportes
        if (datosMatrizGlobal && tipoValidacion === "paquete") {
            const listaPacientes = datosMatrizGlobal.pacientesList || [];
            const virtualesRegistradas = new Set();

            for (const pac of listaPacientes) {
                const doc = pac.documento;
                if (!doc) continue;

                // Omitir validación bidireccional si el usuario marcó este paciente/registro para omitir
                const docNorm = String(doc).trim().toUpperCase();
                const docSoloNum = docNorm.replace(/\D/g, "");
                if (registrosOmitidosMatriz.has(docNorm) || (docSoloNum && registrosOmitidosMatriz.has(docSoloNum))) {
                    continue;
                }

                // Determinar qué validaciones independientes le corresponden según la matriz:
                // 1) Paquete (si tiene código de paquete distinto de EVENTO)
                // 2) Evento (solo si tiene dato en alguna de las columnas Eve. correspondientes)
                const tiposEsperados = [];
                if (pac.paquete && pac.paquete !== "EVENTO") {
                    tiposEsperados.push(pac.paquete);
                }
                if (pac.tieneDatosEvento) {
                    tiposEsperados.push("EVENTO");
                }
                if (tiposEsperados.length === 0 && !pac.esFacturarEvento) {
                    tiposEsperados.push("SIN_PAQUETE");
                }

                for (const paqueteAsignado of tiposEsperados) {
                    const claveDocPaq = `${doc}_${paqueteAsignado}`;

                    if (!documentosProcesadosSet.has(claveDocPaq)) {
                        let carpetaVirtual = `${doc}`;
                        if (paqueteAsignado && paqueteAsignado !== "SIN_PAQUETE") {
                            carpetaVirtual = `${doc} (${paqueteAsignado})`;
                        }
                        if (virtualesRegistradas.has(carpetaVirtual) || resultados[carpetaVirtual]) {
                            carpetaVirtual = `${carpetaVirtual} [Fila ${pac.filaExcel}]`;
                        }
                        virtualesRegistradas.add(carpetaVirtual);

                        resultados[carpetaVirtual] = inicializarResultado(
                            "paquete",
                            paqueteAsignado,
                            convenio
                        );
                        resultados[carpetaVirtual].nroDocumento = doc;
                        resultados[carpetaVirtual].tipo = paqueteAsignado;
                        resultados[carpetaVirtual].tipoPaquete = paqueteAsignado;
                        resultados[carpetaVirtual].datosMatriz = pac;
                        resultados[carpetaVirtual].columnasOmitidasMatriz = Array.from(columnasOmitidasMatriz);
                        resultados[carpetaVirtual].esDesdeMatriz = true;
                        resultados[carpetaVirtual].servicios.add("General");

                        const mensajeError = paqueteAsignado === "SIN_PAQUETE"
                            ? `Sin carpeta de soportes (sin paquete en matriz)`
                            : `Sin carpeta de soportes (${paqueteAsignado})`;

                        resultados[carpetaVirtual].erroresPorServicio["General"] = [mensajeError];

                        createPlaceholderRow(tablaBody, carpetaVirtual, "paquete", paqueteAsignado);
                        updateRow(tablaBody, carpetaVirtual, resultados[carpetaVirtual], Boolean(mostrarExitosCheckbox?.checked));
                    }
                }
            }
        }

        todosLosResultados = resultados;
        actualizarResumen(resultados, domElements, appState, false, exportarResumenErroresXLSX);
        btnDescargar.classList.remove("oculto");
        if (btnDescargarPDF) btnDescargarPDF.classList.remove("oculto");

        if (tipoValidacion === "evento" && convenio === "fomag") {
            btnDescargarMatriz.classList.remove("oculto");
        } else {
            btnDescargarMatriz.classList.add("oculto");
        }

        estado.classList.add("oculto");
        barraProgresoDiv.classList.add("oculto");

        // Mostrar mensaje emergente indicando si hay errores/novedades
        const totalItems = Object.keys(resultados).length;
        let totalConErrores = 0;
        let totalConAlertas = 0;
        const desglosePorTipo = {};
        Object.values(resultados).forEach((r) => {
            const errs = [
                ...(r.errores || []),
                ...Object.values(r.erroresPorServicio || {}).flat()
            ];
            const alerts = [
                ...(r.alertas || []),
                ...Object.values(r.alertasPorServicio || {}).flat()
            ];
            const tieneError = errs.length > 0;
            const tieneAlerta = !tieneError && alerts.length > 0;
            if (tieneError) {
                totalConErrores++;
            } else if (tieneAlerta) {
                totalConAlertas++;
            }

            const claveTipo = String(r.tipoPaquete || r.tipo || "SIN_PAQUETE").trim().toUpperCase() || "SIN_PAQUETE";
            if (!desglosePorTipo[claveTipo]) {
                desglosePorTipo[claveTipo] = { total: 0, conformes: 0, novedades: 0 };
            }
            desglosePorTipo[claveTipo].total++;
            if (tieneError) {
                desglosePorTipo[claveTipo].novedades++;
            } else {
                desglosePorTipo[claveTipo].conformes++;
            }
        });

        mostrarModalAlertaFinalValidacion(totalItems, totalConErrores, totalConAlertas, "auditoria", desglosePorTipo);

        // Activar filtro automático: Con novedades -> Alertas (si existe) -> Todos
        if (grupoFiltroEstado) {
            let estadoAuto = "";
            if (totalConErrores > 0) {
                estadoAuto = "con-novedades";
            } else if (totalConAlertas > 0 && grupoFiltroEstado.querySelector('[data-estado="con-alertas"]')) {
                estadoAuto = "con-alertas";
            }
            const btnAuto = grupoFiltroEstado.querySelector(`[data-estado="${estadoAuto}"]`)
                || grupoFiltroEstado.querySelector('[data-estado=""]');
            if (btnAuto) {
                grupoFiltroEstado.querySelectorAll(".btn-segmented").forEach((b) => b.classList.remove("active"));
                btnAuto.classList.add("active");
                appState.estadoFiltroActivo = estadoAuto;
                aplicarFiltros(domElements, appState);
            }
        }
    } catch (error) {
        console.error("❌ Error en procesamiento de lote:", error);
        estado.classList.remove("oculto");
        estado.textContent = `❌ Error: ${error.message}`;
    }
    });
}

// ================= CONFIGURACIÓN DE EVENT LISTENERS =================

// Input file selector de Matriz
if (inputMatriz) {
    inputMatriz.addEventListener("click", () => {
        inputMatriz.value = "";
    });

    inputMatriz.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            // Al cargar una nueva matriz se limpia todo para arrancar de 0
            limpiarResultados(false);
            if (input) input.value = "";

            estado.classList.remove("oculto");
            estado.textContent = "📊 Leyendo y analizando matriz...";

            const rawRows = await leerArchivoMatriz(file);
            rawRowsMatrizActual = rawRows;
            columnasOmitidasMatriz = new Set(["GERIATRIA"]);

            const resultadoMatriz = parsearMatriz(rawRows, columnasOmitidasMatriz);
            resultadoMatriz.nombreArchivo = file.name;
            datosMatrizGlobal = resultadoMatriz;

            // Actualizar Badge en la UI
            if (matrizInfoBadge) {
                matrizInfoBadge.classList.remove("oculto");
                matrizNombreArchivo.textContent = file.name;
                const totalP = resultadoMatriz.diagnosticoGlobal.totalPacientes;
                const errP = resultadoMatriz.diagnosticoGlobal.pacientesConErrores;
                const warnP = resultadoMatriz.diagnosticoGlobal.pacientesConAlertas || 0;
                const okP = Math.max(0, totalP - errP - warnP);
                matrizStatsTexto.textContent = warnP > 0
                    ? `${totalP} pacientes (${okP} conformes, ${warnP} con alertas, ${errP} con novedades)`
                    : `${totalP} pacientes (${okP} conformes, ${errP} con novedades)`;
            }
            if (matrixDropzoneTitle) {
                matrixDropzoneTitle.textContent = "Matriz Cargada ✓";
            }
            if (matrixDropzoneSubtitle) {
                matrixDropzoneSubtitle.textContent = file.name;
            }

            // Mostrar sección de carga de soportes
            if (seccionSoportes) {
                seccionSoportes.classList.remove("oculto");
            }

            estado.classList.add("oculto");

            // Mostrar modal de prevalidación inmediatamente para diagnóstico
            mostrarModalPrevalidacionMatriz(datosMatrizGlobal, registrosOmitidosMatriz, (doc, omitir) => {
                const docNorm = String(doc || "").trim().toUpperCase();
                if (omitir) {
                    registrosOmitidosMatriz.add(docNorm);
                } else {
                    registrosOmitidosMatriz.delete(docNorm);
                }
                actualizarBadgeMatrizStats();
            });
        } catch (err) {
            console.error("Error al leer matriz:", err);
            estado.classList.remove("oculto");
            estado.textContent = `❌ Error leyendo matriz: ${err.message}`;
            alert(`Error al procesar la matriz: ${err.message}`);
        }
    });
}

// Botón para pegar una fila individual de matriz
const btnPegarFilaMatriz = document.getElementById("btnPegarFilaMatriz");
const btnLimpiarMatrizSidebar = document.getElementById("btnLimpiarMatrizSidebar");
if (btnLimpiarMatrizSidebar) {
    btnLimpiarMatrizSidebar.addEventListener("click", () => {
        limpiarResultados(true);
    });
}
if (btnPegarFilaMatriz) {
    btnPegarFilaMatriz.addEventListener("click", async () => {
        const textoPegado = await solicitarFilaMatrizPegadaModal();
        if (!textoPegado) return;

        try {
            limpiarResultados(false);
            estado.classList.remove("oculto");
            estado.textContent = "📊 Procesando y ordenando fila de matriz individual...";

            const rawRows = construirMatrizDesdeFilaPegada(textoPegado);
            rawRowsMatrizActual = rawRows;
            columnasOmitidasMatriz = new Set(["GERIATRIA"]);

            const resultadoMatriz = parsearMatriz(rawRows, columnasOmitidasMatriz);
            resultadoMatriz.nombreArchivo = "Filas_Matriz_Pegadas.xlsx";
            datosMatrizGlobal = resultadoMatriz;

            const totalP = resultadoMatriz.diagnosticoGlobal.totalPacientes;
            const errP = resultadoMatriz.diagnosticoGlobal.pacientesConErrores;
            const warnP = resultadoMatriz.diagnosticoGlobal.pacientesConAlertas || 0;
            const pac = resultadoMatriz.pacientesList?.[0];
            const docPac = pac ? pac.documento : "Paciente";
            const nomPac = pac ? pac.nombre : "";

            // Actualizar Badge en la UI
            if (matrizInfoBadge) {
                matrizInfoBadge.classList.remove("oculto");
                matrizNombreArchivo.textContent = totalP === 1 ? `Fila pegada (${docPac})` : `Filas pegadas (${totalP})`;
                matrizStatsTexto.textContent = totalP === 1
                    ? (warnP > 0
                        ? `1 paciente (${nomPac || docPac} - con alertas)`
                        : (errP > 0 ? `1 paciente (${nomPac || docPac} - con novedades)` : `1 paciente (${nomPac || docPac} - conforme)`))
                    : `${totalP} pacientes · ${errP} novedades · ${warnP} alertas`;
            }
            if (matrixDropzoneTitle) {
                matrixDropzoneTitle.textContent = totalP === 1 ? "Fila Cargada ✓" : `${totalP} Filas Cargadas ✓`;
            }
            if (matrixDropzoneSubtitle) {
                matrixDropzoneSubtitle.textContent = totalP === 1
                    ? `${docPac} ${nomPac ? '- ' + nomPac : ''}`
                    : `${totalP} paciente(s) listos para auditar`;
            }

            // Mostrar sección de carga de soportes
            if (seccionSoportes) {
                seccionSoportes.classList.remove("oculto");
            }

            estado.classList.add("oculto");

            // Mostrar modal de prevalidación con la fila organizada
            mostrarModalPrevalidacionMatriz(datosMatrizGlobal, registrosOmitidosMatriz, (doc, omitir) => {
                const docNorm = String(doc || "").trim().toUpperCase();
                if (omitir) {
                    registrosOmitidosMatriz.add(docNorm);
                } else {
                    registrosOmitidosMatriz.delete(docNorm);
                }
                actualizarBadgeMatrizStats();
            });
        } catch (err) {
            console.error("Error al procesar fila de matriz pegada:", err);
            estado.classList.remove("oculto");
            estado.textContent = `❌ Error: ${err.message}`;
            alert(`Error al procesar la fila de la matriz: ${err.message}`);
        }
    });
}

function actualizarBadgeMatrizStats() {
    if (!matrizInfoBadge || !datosMatrizGlobal) return;
    const totalP = datosMatrizGlobal.diagnosticoGlobal.totalPacientes;
    const errP = datosMatrizGlobal.diagnosticoGlobal.pacientesConErrores;
    const warnP = datosMatrizGlobal.diagnosticoGlobal.pacientesConAlertas || 0;
    const okP = Math.max(0, totalP - errP - warnP);
    const omitidosTexto = registrosOmitidosMatriz.size > 0 ? ` • ${registrosOmitidosMatriz.size} filas omitidas` : "";
    matrizStatsTexto.textContent = warnP > 0
        ? `${totalP} pacientes (${okP} conformes, ${warnP} con alertas, ${errP} con novedades)${omitidosTexto}`
        : `${totalP} pacientes (${okP} conformes, ${errP} con novedades)${omitidosTexto}`;
}

// Botón para reabrir diagnóstico de la matriz
if (btnVerPrevalidacion) {
    btnVerPrevalidacion.addEventListener("click", () => {
        if (datosMatrizGlobal) {
            mostrarModalPrevalidacionMatriz(datosMatrizGlobal, registrosOmitidosMatriz, (doc, omitir) => {
                const docNorm = String(doc || "").trim().toUpperCase();
                if (omitir) {
                    registrosOmitidosMatriz.add(docNorm);
                } else {
                    registrosOmitidosMatriz.delete(docNorm);
                }
                actualizarBadgeMatrizStats();
            });
        }
    });
}

// Botón para configurar qué pacientes/filas omitir de la matriz
if (btnOmitirRegistrosMatriz) {
    btnOmitirRegistrosMatriz.addEventListener("click", async () => {
        if (!datosMatrizGlobal || !datosMatrizGlobal.pacientesList) {
            alert("Primero debes cargar una matriz Excel o CSV.");
            return;
        }

        const seleccion = await solicitarRegistrosAOmitirModal(datosMatrizGlobal.pacientesList, registrosOmitidosMatriz);
        if (seleccion === null) return; // Cancelado

        registrosOmitidosMatriz = seleccion;
        actualizarBadgeMatrizStats();

        // Si ya había una auditoría cargada, limpiar para re-auditar con las filas omitidas actualizadas
        if (Object.keys(todosLosResultados).length > 0) {
            limpiarResultados(false);
        }

        mostrarModalPrevalidacionMatriz(datosMatrizGlobal, registrosOmitidosMatriz, (doc, omitir) => {
            const docNorm = String(doc || "").trim().toUpperCase();
            if (omitir) {
                registrosOmitidosMatriz.add(docNorm);
            } else {
                registrosOmitidosMatriz.delete(docNorm);
            }
            actualizarBadgeMatrizStats();
        });
    });
}

// Botón para configurar columnas a omitir de la matriz
if (btnOmitirColumnasMatriz) {
    btnOmitirColumnasMatriz.addEventListener("click", async () => {
        if (!rawRowsMatrizActual) {
            alert("Primero debes cargar una matriz Excel o CSV.");
            return;
        }

        const colsDisponibles = listarColumnasConfigurablesMatriz(rawRowsMatrizActual);
        const seleccion = await solicitarColumnasAOmitirModal(colsDisponibles, columnasOmitidasMatriz);

        if (seleccion === null) return; // Cancelado

        columnasOmitidasMatriz = seleccion;

        // Re-parsear matriz con las columnas omitidas actualizadas
        const nombreArch = datosMatrizGlobal?.nombreArchivo || "matriz.xlsx";
        const nuevoResultado = parsearMatriz(rawRowsMatrizActual, columnasOmitidasMatriz);
        nuevoResultado.nombreArchivo = nombreArch;
        datosMatrizGlobal = nuevoResultado;

        // Actualizar Badge en la UI
        if (matrizInfoBadge) {
            const totalP = nuevoResultado.diagnosticoGlobal.totalPacientes;
            const errP = nuevoResultado.diagnosticoGlobal.pacientesConErrores;
            const warnP = nuevoResultado.diagnosticoGlobal.pacientesConAlertas || 0;
            const okP = Math.max(0, totalP - errP - warnP);
            const omitidasTexto = columnasOmitidasMatriz.size > 0 ? ` • ${columnasOmitidasMatriz.size} cols omitidas` : "";
            matrizStatsTexto.textContent = warnP > 0
                ? `${totalP} pacientes (${okP} conformes, ${warnP} con alertas, ${errP} con novedades)${omitidasTexto}`
                : `${totalP} pacientes (${okP} conformes, ${errP} con novedades)${omitidasTexto}`;
        }

        // Si ya había una auditoría cargada, limpiar para re-auditar con la matriz actualizada
        if (Object.keys(todosLosResultados).length > 0) {
            limpiarResultados(false);
        }

        mostrarModalPrevalidacionMatriz(datosMatrizGlobal, registrosOmitidosMatriz, (doc, omitir) => {
            const docNorm = String(doc || "").trim().toUpperCase();
            if (omitir) {
                registrosOmitidosMatriz.add(docNorm);
            } else {
                registrosOmitidosMatriz.delete(docNorm);
            }
            actualizarBadgeMatrizStats();
        });
    });
}

// Input file selector de soportes
input.addEventListener("change", async () => {
    if (!input.files || input.files.length === 0) return;

    // Solicitar el/los periodos permitidos antes de iniciar la validación
    const seleccionPeriodo = await solicitarPeriodoPermitidoModal({
        desdeInicial: appState.periodoPermitido?.desde || "",
        hastaInicial: appState.periodoPermitido?.hasta || "",
    });

    if (seleccionPeriodo === null) {
        input.value = "";
        return; // Cancelado por el usuario
    }

    appState.periodoPermitido = seleccionPeriodo;
    actualizarBadgePeriodoUI();

    estado.classList.remove("oculto");
    estado.textContent = "📂 Cargando y organizando soportes seleccionados...";
    barraProgresoDiv.classList.remove("oculto");
    progresoFill.style.width = "5%";
    await cederHiloPrincipal();
    await procesarLoteArchivos(input.files);
});

// Selector de File System Access API
if (btnAbrirFS) {
    btnAbrirFS.addEventListener("click", async () => {
        if (!window.showDirectoryPicker) {
            alert(
                "Esta opción requiere Chrome/Edge con permisos de sitio. Abra en Chrome o use el selector de carpeta."
            );
            return;
        }
        try {
            const dirHandle = await window.showDirectoryPicker();

            // Solicitar el/los periodos permitidos antes de escanear y validar
            const seleccionPeriodo = await solicitarPeriodoPermitidoModal({
                desdeInicial: appState.periodoPermitido?.desde || "",
                hastaInicial: appState.periodoPermitido?.hasta || "",
            });

            if (seleccionPeriodo === null) {
                return; // Cancelado por el usuario
            }

            appState.periodoPermitido = seleccionPeriodo;
            actualizarBadgePeriodoUI();

            estado.classList.remove("oculto");
            estado.textContent = "🔍 Escaneando carpetas...";

            const files = await recorrerCarpetaRecursivo(dirHandle);
            if (files.length === 0) {
                estado.textContent = "❌ No se encontraron archivos en la carpeta seleccionada.";
                return;
            }
            await procesarLoteArchivos(files);
        } catch (error) {
            if (error.name !== "AbortError") {
                console.error("Error al abrir carpeta:", error);
                estado.classList.remove("oculto");
                estado.textContent = `❌ Error: ${error.message}`;
            }
        }
    });
}

// Botón para editar el periodo permitido desde el sidebar
if (btnCambiarPeriodoSidebar) {
    btnCambiarPeriodoSidebar.addEventListener("click", async () => {
        const seleccion = await solicitarPeriodoPermitidoModal({
            desdeInicial: appState.periodoPermitido?.desde || "",
            hastaInicial: appState.periodoPermitido?.hasta || "",
        });

        if (seleccion !== null) {
            appState.periodoPermitido = seleccion;
            actualizarBadgePeriodoUI();

            // Actualizar resultados cargados en la tabla si ya hay carpetas procesadas
            if (todosLosResultados && Object.keys(todosLosResultados).length > 0) {
                Object.keys(todosLosResultados).forEach((k) => {
                    todosLosResultados[k].periodoPermitido = { ...seleccion };
                    updateRow(
                        tablaBody,
                        k,
                        todosLosResultados[k],
                        Boolean(mostrarExitosCheckbox?.checked)
                    );
                });
                actualizarResumen(todosLosResultados, domElements, appState, true, exportarResumenErroresXLSX);
                aplicarFiltros(domElements, appState);
            }
        }
    });
}

// Botones de descarga Excel
btnDescargar.addEventListener("click", async () => {
    if (!todosLosResultados || Object.keys(todosLosResultados).length === 0) {
        alert("No hay resultados para descargar");
        return;
    }
    const ok = await cargarXLSX();
    if (!ok) {
        alert("No se pudo cargar la librería XLSX. Verifica tu conexión a internet.");
        return;
    }
    exportarXLSX(todosLosResultados);
});

if (btnDescargarPDF) {
    btnDescargarPDF.addEventListener("click", async () => {
        if (!todosLosResultados || Object.keys(todosLosResultados).length === 0) {
            alert("No hay resultados para generar el Certificado en PDF");
            return;
        }
        const matrizNombre = datosMatrizGlobal?.nombreArchivo || inputMatriz?.files?.[0]?.name || "Sin matriz adjunta";
        await exportarCertificadoPDF({
            resultados: todosLosResultados,
            convenio: convenioSelect?.value || "FOMAG",
            tipoValidacion: tipoValidacionSelect?.value || "paquete",
            nombreMatriz: matrizNombre,
            auditor: "Auditoría Cuentas Médicas"
        });
    });
}

btnDescargarMatriz.addEventListener("click", async () => {
    const ok = await cargarXLSX();
    if (!ok) {
        alert("No se pudo cargar la librería XLSX. Verifica tu conexión a internet.");
        return;
    }
    exportarFomagEvento(todosLosResultados);
});

btnLimpiarTodo.addEventListener("click", () => {
    limpiarResultados(true);
});

// Eventos de configuración de parámetros
function manejarCambioConfiguracion() {
    limpiarResultados(false);
    if (tipoValidacionSelect.value === "paquete" && convenioSelect.value === "capital-salud") {
        tipoValidacionSelect.value = "evento";
        paqueteOptionsDiv.classList.add("oculto");
        estado.classList.remove("oculto");
        estado.textContent = "Capital Salud no valida por paquete. Cambiando a Evento.";
        setTimeout(() => estado.classList.add("oculto"), 2500);
    } else {
        if (tipoValidacionSelect.value === "paquete") {
            paqueteOptionsDiv.classList.remove("oculto");
        } else {
            paqueteOptionsDiv.classList.add("oculto");
        }
    }
    actualizarHeadersTabla(
        tabla,
        tablaHeader,
        tipoValidacionSelect.value,
        tipoPaqueteSelect.value,
        convenioSelect.value
    );
    mostrarCondicionesPaquete(tipoPaqueteSelect, paqueteCondicionesContent);
}

tipoValidacionSelect.addEventListener("change", manejarCambioConfiguracion);
tipoPaqueteSelect.addEventListener("change", () => {
    limpiarResultados(false);
    actualizarHeadersTabla(
        tabla,
        tablaHeader,
        tipoValidacionSelect.value,
        tipoPaqueteSelect.value,
        convenioSelect.value
    );
    mostrarCondicionesPaquete(tipoPaqueteSelect, paqueteCondicionesContent);
});
convenioSelect.addEventListener("change", () => {
    localStorage.setItem("fomag_convenio", convenioSelect.value);
    const habiaMatriz = Boolean(datosMatrizGlobal || rawRowsMatrizActual);
    limpiarResultados(true);
    manejarCambioConfiguracion();
    if (habiaMatriz) {
        mostrarToastCopia("Convenio cambiado. Carga nuevamente la matriz para este convenio.");
    }
});

// Event listeners de filtros y búsqueda
if (buscarDocumentoInput) buscarDocumentoInput.addEventListener("input", () => aplicarFiltros(domElements, appState));
if (mostrarExitosCheckbox) mostrarExitosCheckbox.addEventListener("change", () => aplicarFiltros(domElements, appState));
if (filtroPaqueteSelect) filtroPaqueteSelect.addEventListener("change", () => aplicarFiltros(domElements, appState));
if (filtroServicioSelect) filtroServicioSelect.addEventListener("change", () => aplicarFiltros(domElements, appState));

const ordenarTablaSelect = document.getElementById("ordenarTabla");
if (ordenarTablaSelect) {
    ordenarTablaSelect.addEventListener("change", () => aplicarFiltros(domElements, appState));
}

const btnCopiarTodos = document.getElementById("btnCopiarTodosErrores");
if (btnCopiarTodos) {
    btnCopiarTodos.addEventListener("click", () => copiarTodosErroresVisibles(todosLosResultados));
}

const btnToggleOmitirTodos = document.getElementById("btnToggleOmitirTodosErrores");
if (btnToggleOmitirTodos) {
    btnToggleOmitirTodos.addEventListener("click", () => {
        const resultadosLista = Object.values(todosLosResultados || {});
        if (resultadosLista.length === 0) return;

        const recolectarItems = (r) => {
            const items = [
                ...(r.errores || []),
                ...(r.alertas || []),
            ];
            Object.values(r.erroresPorServicio || {}).forEach((arr) => {
                if (Array.isArray(arr)) items.push(...arr);
            });
            Object.values(r.alertasPorServicio || {}).forEach((arr) => {
                if (Array.isArray(arr)) items.push(...arr);
            });
            return items.map((t) => String(t || "").trim()).filter(Boolean);
        };

        const hayAlgunoSinOmitir = resultadosLista.some((r) => {
            const omitidos = r.erroresOmitidos || new Set();
            return recolectarItems(r).some((t) => !omitidos.has(t));
        });

        resultadosLista.forEach((r) => {
            if (!r.erroresOmitidos) r.erroresOmitidos = new Set();
            if (hayAlgunoSinOmitir) {
                recolectarItems(r).forEach((t) => r.erroresOmitidos.add(t));
            } else {
                r.erroresOmitidos.clear();
            }
        });

        // Actualizar visualmente todos los ítems en la tabla
        if (tablaBody) {
            tablaBody.querySelectorAll(".error-item, .alerta-item").forEach((itemContainer) => {
                const esAlerta = itemContainer.classList.contains("alerta-item");
                const omitidoClass = esAlerta ? "alerta-item-omitido" : "error-item-omitido";
                const iconEl = itemContainer.querySelector(esAlerta ? ".alerta-icon" : ".error-icon");
                const btn = itemContainer.querySelector(".btn-toggle-error-omitir");

                if (hayAlgunoSinOmitir) {
                    itemContainer.classList.add(omitidoClass);
                    if (iconEl) iconEl.textContent = "👁️‍🗨️";
                    if (btn) {
                        btn.classList.add("is-omitido");
                        btn.title = `Restaurar ${esAlerta ? "alerta" : "error"} (incluir en copia)`;
                    }
                } else {
                    itemContainer.classList.remove(omitidoClass);
                    if (iconEl) iconEl.textContent = esAlerta ? "⚠️" : "";
                    if (btn) {
                        btn.classList.remove("is-omitido");
                        btn.title = `Omitir ${esAlerta ? "alerta" : "error"} (tachar y no incluir al copiar)`;
                    }
                }
            });
        }

        btnToggleOmitirTodos.classList.toggle("is-all-hidden", hayAlgunoSinOmitir);
        const spanBtn = btnToggleOmitirTodos.querySelector("span");
        if (spanBtn) spanBtn.textContent = hayAlgunoSinOmitir ? "Mostrar todos" : "Ocultar todos";
        btnToggleOmitirTodos.title = hayAlgunoSinOmitir
            ? "Restaurar todos los errores y alertas para incluirlos al copiar"
            : "Ocultar todos los errores y alertas del copiar (luego puedes activar solo los que quieras con el ojo individual)";

        actualizarResumen(todosLosResultados, domElements, appState, false, exportarResumenErroresXLSX);
        mostrarToastCopia(
            hayAlgunoSinOmitir
                ? "Todos los errores ocultados del copiar (activa el ojo en los que desees incluir)"
                : "Todos los errores restaurados para copiar"
        );
    });
}

const btnDescargarErroresExcel = document.getElementById("btnDescargarErroresExcel");
if (btnDescargarErroresExcel) {
    btnDescargarErroresExcel.addEventListener("click", () => exportarErroresVisiblesXLSX(todosLosResultados));
}

if (grupoFiltroEstado) {
    grupoFiltroEstado.addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-segmented");
        if (!btn) return;
        const nuevoEstado = btn.getAttribute("data-estado") || "";
        grupoFiltroEstado.querySelectorAll(".btn-segmented").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        appState.estadoFiltroActivo = nuevoEstado;
        aplicarFiltros(domElements, appState);

        if (nuevoEstado === "con-novedades") {
            mostrarAvisoRevisionFirmas();
        }
    });
}

limpiarFiltrosBtn.addEventListener("click", () => {
    reiniciarFiltros(domElements, appState, true);
});

// Selección de tipos de error en el resumen
listaErroresDiv.addEventListener("click", (e) => {
    const item = e.target.closest(".error-card-pill, .error-tipo-item");
    if (!item) return;
    const tipo = item.getAttribute("data-tipo");
    if (!tipo) return;
    const tipoNorm = item.getAttribute("data-tipo-normalized") || normalizarTipoError(tipo);

    if (item.classList.toggle("selected")) {
        appState.erroresSeleccionados.add(tipoNorm);
    } else {
        appState.erroresSeleccionados.delete(tipoNorm);
    }

    const btnCopiar = document.getElementById("btnCopiarIncidenciasSeleccionadas");
    if (btnCopiar) {
        const count = appState.erroresSeleccionados.size;
        if (count > 0) {
            btnCopiar.classList.remove("oculto");
            btnCopiar.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copiar listado (${count})`;
        } else {
            btnCopiar.classList.add("oculto");
        }
    }

    aplicarFiltros(domElements, appState);
});

// Selección de filas al hacer clic en la tabla
tablaBody.addEventListener("click", (event) => {
    const fila = event.target.closest("tr");
    if (fila && fila.parentElement === tablaBody) {
        seleccionarFila(fila);
    }
});

/**
 * Inicializa el redimensionador interactivo por arrastre del panel de incidencias
 */
function initResumenResizer() {
    const container = document.getElementById("resumenErrores");
    if (!container) return;

    let isDragging = false;
    let startY = 0;
    let startHeight = 0;
    let rafId = 0;

    const applyHeight = (newHeight) => {
        container.style.setProperty("height", `${newHeight}px`, "important");
        container.style.setProperty("max-height", `${newHeight}px`, "important");
    };

    const onMouseMove = (moveEvt) => {
        if (!isDragging) return;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            const deltaY = moveEvt.clientY - startY;
            const newHeight = Math.min(800, Math.max(80, startHeight + deltaY));
            applyHeight(newHeight);
        });
    };

    const onMouseUp = () => {
        isDragging = false;
        cancelAnimationFrame(rafId);
        const resizer = container.querySelector(":scope > #resumenResizer");
        if (resizer) resizer.classList.remove("dragging");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
    };

    container.addEventListener("mousedown", (e) => {
        const resizer = e.target.closest("#resumenResizer");
        if (!resizer) return;
        e.preventDefault();
        isDragging = true;
        startY = e.clientY;
        startHeight = container.getBoundingClientRect().height;
        resizer.classList.add("dragging");
        document.body.style.cursor = "row-resize";
        document.body.style.userSelect = "none";
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
    });
}

// Inicialización de la aplicación al cargar el DOM
document.addEventListener("DOMContentLoaded", () => {
    const convenioGuardado = localStorage.getItem("fomag_convenio");
    if (
        convenioSelect &&
        convenioGuardado &&
        Array.from(convenioSelect.options).some((opt) => opt.value === convenioGuardado)
    ) {
        convenioSelect.value = convenioGuardado;
    }

    if (tipoValidacionSelect.value === "paquete" && convenioSelect?.value === "capital-salud") {
        tipoValidacionSelect.value = "evento";
    }

    const tipoValidacionInicial = tipoValidacionSelect.value;
    if (tipoValidacionInicial === "paquete") {
        paqueteOptionsDiv.classList.remove("oculto");
    } else {
        paqueteOptionsDiv.classList.add("oculto");
    }
    actualizarHeadersTabla(
        tabla,
        tablaHeader,
        tipoValidacionInicial,
        tipoPaqueteSelect.value,
        convenioSelect?.value || "fomag"
    );
    mostrarCondicionesPaquete(tipoPaqueteSelect, paqueteCondicionesContent);
    inicializarControlesPDF();
    initResumenResizer();
    inicializarCierrePorEscape();
});

// ================= EXPOSICIÓN GLOBAL PARA COMPATIBILIDAD CON UI =================
function resolverFechas5Para4(titulo, anchorEl) {
    if (!titulo || !/^4(\.pdf|\s)/i.test(titulo.trim())) {
        return null;
    }

    const row = anchorEl ? anchorEl.closest("tr[data-carpeta]") : null;
    const carpeta = row ? row.getAttribute("data-carpeta") : null;
    if (!carpeta || !todosLosResultados || !todosLosResultados[carpeta]) {
        return null;
    }

    const r = todosLosResultados[carpeta];
    const servRow = row.getAttribute("data-servicio");

    // Extraer servicio del título si coincide con "4 <servicio>.pdf"
    let servicio = null;
    const matchServ = titulo.trim().match(/^4\s+([a-zA-Z0-9]+)\.pdf$/i);
    if (matchServ) {
        servicio = matchServ[1].toUpperCase();
        if (servicio === "SUC") servicio = "SUCCION";
    } else if (servRow) {
        servicio = servRow.toUpperCase();
    }

    let fechas = [];
    if (servicio && r.fechasPorServicio && r.fechasPorServicio[servicio]) {
        fechas = r.fechasPorServicio[servicio];
    } else if (r.fechas && r.fechas.length > 0) {
        fechas = r.fechas;
    } else if (r.fechasPorServicio) {
        // Si hay una sola lista de fechas en fechasPorServicio, usarla
        const keys = Object.keys(r.fechasPorServicio);
        if (keys.length === 1) {
            fechas = r.fechasPorServicio[keys[0]];
            servicio = servicio || keys[0];
        }
    }

    return {
        servicio: servicio || "",
        fechas: fechas || []
    };
}

window.abrirPDFModal = (url, titulo, anchorEl) => {
    const infoFechas5 = resolverFechas5Para4(titulo, anchorEl);
    abrirPDFModal(url, titulo, anchorEl, seleccionarFila, infoFechas5);
};

window.abrirPDFModalPorNombre = (event, nombreArchivo, element) => {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    const row = element ? element.closest("tr[data-carpeta]") : null;
    const carpeta = row ? row.getAttribute("data-carpeta") : null;
    const r = (carpeta && todosLosResultados) ? todosLosResultados[carpeta] : null;
    if (r && r.fileUrls) {
        const norm = (nombreArchivo || "").toLowerCase().trim();
        for (const [nombre, url] of Object.entries(r.fileUrls)) {
            if (nombre.toLowerCase() === norm) {
                const infoFechas5 = resolverFechas5Para4(nombre, element);
                abrirPDFModal(url, nombre, element, seleccionarFila, infoFechas5);
                return;
            }
        }
        for (const [nombre, url] of Object.entries(r.fileUrls)) {
            if (nombre.toLowerCase().includes(norm) || norm.includes(nombre.toLowerCase())) {
                const infoFechas5 = resolverFechas5Para4(nombre, element);
                abrirPDFModal(url, nombre, element, seleccionarFila, infoFechas5);
                return;
            }
        }
        // Fallback: si se busca "4.pdf" o "5.pdf" genérico desde una fila de servicio, resolver con el servicio de la fila
        const matchNum = norm.match(/^([1-5])\.pdf$/);
        const servRow = row ? (row.getAttribute("data-servicio") || "").toLowerCase().trim() : "";
        if (matchNum && servRow && servRow !== "general") {
            const num = matchNum[1];
            const posibles = servRow === "succion" ? [`${num} succion.pdf`, `${num} suc.pdf`] : [`${num} ${servRow}.pdf`];
            for (const [nombre, url] of Object.entries(r.fileUrls)) {
                if (posibles.includes(nombre.toLowerCase())) {
                    const infoFechas5 = resolverFechas5Para4(nombre, element);
                    abrirPDFModal(url, nombre, element, seleccionarFila, infoFechas5);
                    return;
                }
            }
        }
    }
};
window.cerrarModal = cerrarModal;
window.cerrarTodosLosPopupsYModales = cerrarTodosLosPopupsYModales;
window.seleccionarCarpeta = seleccionarCarpeta;
window.seleccionarFila = seleccionarFila;
window.verArchivosCarpeta = (carpeta, triggerEl) =>
    verArchivosCarpetaUI(carpeta, triggerEl, todosLosResultados, seleccionarCarpeta, abrirPDFModal);
window.verProgramadoCarpeta = (carpeta, triggerEl) =>
    verProgramadoCarpetaUI(carpeta, triggerEl, todosLosResultados, datosMatrizGlobal, seleccionarCarpeta);
window.abrirModalProgramadoDetallado = (carpeta) =>
    mostrarModalProgramadoDetallado(carpeta, todosLosResultados, datosMatrizGlobal);
window.copiarNumero = (event, carpeta) => copiarNumero(event, carpeta, seleccionarCarpeta);
window.copiarFormatoCompleto = (event, paquete, carpeta) =>
    copiarFormatoCompleto(event, paquete, carpeta, seleccionarCarpeta);
window.copiarHallazgosCompletos = (event, carpeta) =>
    copiarHallazgosCompletos(event, carpeta, todosLosResultados, seleccionarCarpeta);
window.copiarTextoSimple = (event, texto) => copiarTextoSimple(event, texto);
window.copiarErrorMatriz = (event, paquete, documento, erroresTexto) =>
    copiarErrorMatriz(event, paquete, documento, erroresTexto);
window.copiarErrorIndividual = (event, carpeta, servicio, errorTexto) =>
    copiarErrorIndividual(event, carpeta, servicio, errorTexto, todosLosResultados);
window.toggleOmitirError = (event, carpeta, servicio, errorTexto) => {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    const r = todosLosResultados && todosLosResultados[carpeta]
        ? todosLosResultados[carpeta]
        : (todosLosResultados
            ? Object.values(todosLosResultados).find(item => item.carpetaNombre === carpeta || item.nroDocumento === carpeta)
            : null);

    if (!r) return;
    if (!r.erroresOmitidos) {
        r.erroresOmitidos = new Set();
    }

    const errorTrim = String(errorTexto || "").trim();
    const estabaOmitido = r.erroresOmitidos.has(errorTrim) || r.erroresOmitidos.has(errorTexto);

    if (estabaOmitido) {
        r.erroresOmitidos.delete(errorTrim);
        r.erroresOmitidos.delete(errorTexto);
    } else {
        r.erroresOmitidos.add(errorTrim);
    }

    // Actualizar visualmente la fila del error o alerta
    const btn = event?.currentTarget || event?.target?.closest(".btn-toggle-error-omitir");
    const itemContainer = btn?.closest(".error-item, .alerta-item");
    const esAlerta = itemContainer?.classList.contains("alerta-item");
    if (itemContainer) {
        const omitidoClass = esAlerta ? "alerta-item-omitido" : "error-item-omitido";
        const iconClass = esAlerta ? ".alerta-icon" : ".error-icon";
        const defaultIcon = esAlerta ? "⚠️" : "";

        if (!estabaOmitido) {
            itemContainer.classList.add(omitidoClass);
            btn.classList.add("is-omitido");
            btn.title = `Restaurar ${esAlerta ? 'alerta' : 'error'} (incluir en copia)`;
            const icon = itemContainer.querySelector(iconClass);
            if (icon) icon.textContent = "👁️‍🗨️";
        } else {
            itemContainer.classList.remove(omitidoClass);
            btn.classList.remove("is-omitido");
            btn.title = `Omitir ${esAlerta ? 'alerta' : 'error'} (tachar y no incluir al copiar)`;
            const icon = itemContainer.querySelector(iconClass);
            if (icon) icon.textContent = defaultIcon;
        }
    }

    // Actualizar contadores y tarjetas de resumen
    actualizarResumen(todosLosResultados, domElements, appState, false, exportarResumenErroresXLSX);
    const tipoItem = esAlerta ? "Alerta" : "Error";
    mostrarToastCopia(estabaOmitido ? `${tipoItem} restaurada (se incluirá al copiar)` : `${tipoItem} omitida (no se copiará)`);
};
window.mostrarAvisoRevisionFirmas = mostrarAvisoRevisionFirmas;
window.mostrarModalReglasPaquete = mostrarModalReglasPaquete;
