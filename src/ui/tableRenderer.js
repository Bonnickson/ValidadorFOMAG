import {
    formatearFecha,
    formatearFechaCompacta,
    formatearErrorConIconosPDF,
    estaFechaEnPeriodo,
    formatearPeriodoLegible,
} from "../utils/textUtils.js";
import {
    obtenerIndicesDesordenados,
    obtenerIndicesDuplicados,
} from "../utils/pdfUtils.js";
import {
    SERVICIOS_NOMBRES,
    PAQUETES_INFO,
    ORDEN_SERVICIOS_CLINICOS,
    REGEX_5_VM_EVENTO,
    REGEX_6_OM_EVENTO,
} from "../config/constants.js";
import { normalizarTipoError, clasificarErrorResumen } from "./filterManager.js";

// Helper para renderizar la lista de fechas marcando desordenadas, duplicadas y fuera de periodo
export function renderFechasPills(fechas = [], periodoPermitido = null) {
    if (!fechas || fechas.length === 0) return "";

    const indicesDesordenados = obtenerIndicesDesordenados(fechas);
    const indicesDuplicados = obtenerIndicesDuplicados(fechas);

    return fechas
        .map((f, i) => {
            const fFormateada = formatearFecha(f);
            const esDesordenada = indicesDesordenados.has(i);
            const esDuplicada = indicesDuplicados.has(i);
            const enPeriodo = estaFechaEnPeriodo(
                f,
                periodoPermitido?.desde,
                periodoPermitido?.hasta
            );
            const esUltima = i === fechas.length - 1;

            let extraClass = "";
            let titleAttr = "";

            if (!enPeriodo && periodoPermitido && (periodoPermitido.desde || periodoPermitido.hasta)) {
                extraClass += " fecha-fuera-periodo";
                const periodoTextoCorto = formatearPeriodoLegible(periodoPermitido.desde, periodoPermitido.hasta, true);
                titleAttr = ` title="❌ Fuera del periodo permitido ${periodoTextoCorto} (${fFormateada})"`;
            }

            if (esDesordenada && esDuplicada) {
                extraClass += " fecha-desordenada fecha-duplicada";
                if (!titleAttr) {
                    titleAttr = ` title="⚠️ Fecha duplicada y fuera de orden cronológico (${fFormateada})"`;
                }
            } else if (esDesordenada) {
                extraClass += " fecha-desordenada";
                if (!titleAttr) {
                    titleAttr = ` title="⚠️ Fecha fuera de orden cronológico (${fFormateada})"`;
                }
            } else if (esDuplicada) {
                extraClass += " fecha-duplicada";
                if (!titleAttr) {
                    titleAttr = ` title="⚠️ Fecha duplicada: aparece repetida (${fFormateada})"`;
                }
            }

            const sep = !esUltima ? `<span class="fecha-sep">,</span>` : "";

            return `<span class="fecha-item-wrapper"><span class="fecha-text${extraClass}"${titleAttr}>${fFormateada}</span>${sep}</span>`;
        })
        .join("");
}

// Map para rastrear el color de grupo de cada carpeta
const gruposPorCarpeta = new Map();
let contadorGrupo = 0;

const renderAlertaItem = (alertaText, carpeta = "", servicio = "", omitido = false) => {
    const errorFormateado = formatearErrorConIconosPDF(alertaText);
    const safeErrorAttr = String(alertaText || "").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const safeCarpeta = String(carpeta || "").replace(/'/g, "\\'");
    const safeServicio = String(servicio || "").replace(/'/g, "\\'");

    const copyBtn = carpeta
        ? `<button type="button" class="btn-copy-error-single" data-error="${safeErrorAttr}" onclick="window.copiarErrorIndividual && window.copiarErrorIndividual(event, '${safeCarpeta}', '${safeServicio}', this.dataset.error)" title="Copiar esta alerta (Responsable - Documento - Paquete - Servicio - Archivo - Alerta)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn-copy-error-icon"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>`
        : "";

    const omitirBtn = carpeta
        ? `<button type="button" class="btn-toggle-error-omitir ${omitido ? 'is-omitido' : ''}" data-error="${safeErrorAttr}" onclick="window.toggleOmitirError && window.toggleOmitirError(event, '${safeCarpeta}', '${safeServicio}', this.dataset.error)" title="${omitido ? 'Restaurar alerta (incluir en copia)' : 'Omitir alerta (tachar y no incluir al copiar)'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn-omitir-error-icon"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg></button>`
        : "";

    const omitidoClass = omitido ? " alerta-item-omitido" : "";

    return `<div class="alerta-item${omitidoClass}"><span class="alerta-icon">${omitido ? '👁️‍🗨️' : '⚠️'}</span> <span class="alerta-text-content"><strong>${errorFormateado}</strong></span><div class="alerta-item-actions error-item-actions">${omitirBtn}${copyBtn}</div></div>`;
};

const renderAlertaItems = (alertas = [], carpeta = "", servicio = "", erroresOmitidos = new Set()) =>
    alertas && alertas.length ? alertas.map(alt => {
        const omitido = Boolean(erroresOmitidos && (erroresOmitidos.has(alt) || erroresOmitidos.has(alt.trim())));
        return renderAlertaItem(alt, carpeta, servicio, omitido);
    }).join("") : "";

const renderErrorItem = (errorText, carpeta = "", servicio = "", omitido = false) => {
    const { tipo } = clasificarErrorResumen(errorText);
    const tipoNorm = normalizarTipoError(tipo);
    const errorFormateado = formatearErrorConIconosPDF(errorText);
    const safeErrorAttr = String(errorText || "").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const safeCarpeta = String(carpeta || "").replace(/'/g, "\\'");
    const safeServicio = String(servicio || "").replace(/'/g, "\\'");

    const copyBtn = carpeta
        ? `<button type="button" class="btn-copy-error-single" data-error="${safeErrorAttr}" onclick="window.copiarErrorIndividual && window.copiarErrorIndividual(event, '${safeCarpeta}', '${safeServicio}', this.dataset.error)" title="Copiar este error (Responsable - Documento - Paquete - Servicio - Archivo - Error)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn-copy-error-icon"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>`
        : "";

    const omitirBtn = carpeta
        ? `<button type="button" class="btn-toggle-error-omitir ${omitido ? 'is-omitido' : ''}" data-error="${safeErrorAttr}" onclick="window.toggleOmitirError && window.toggleOmitirError(event, '${safeCarpeta}', '${safeServicio}', this.dataset.error)" title="${omitido ? 'Restaurar error (incluir en copia)' : 'Omitir error (tachar y no incluir al copiar)'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn-omitir-error-icon"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg></button>`
        : "";

    const omitidoClass = omitido ? " error-item-omitido" : "";

    return `<div class="error-item${omitidoClass}" data-error-type="${tipo}" data-error-type-normalized="${tipoNorm}"><span class="error-icon">${omitido ? '👁️‍🗨️' : ''}</span><span class="error-text-content">${errorFormateado}</span><div class="error-item-actions">${omitirBtn}${copyBtn}</div></div>`;
};

const renderErrorItems = (errors = [], carpeta = "", servicio = "", erroresOmitidos = new Set()) =>
    errors && errors.length ? errors.map(err => {
        const omitido = Boolean(erroresOmitidos && (erroresOmitidos.has(err) || erroresOmitidos.has(err.trim())));
        return renderErrorItem(err, carpeta, servicio, omitido);
    }).join("") : "";

/**
 * Obtiene la clase de grupo para una carpeta
 */
function obtenerGrupoClase(carpeta) {
    if (!gruposPorCarpeta.has(carpeta)) {
        gruposPorCarpeta.set(
            carpeta,
            contadorGrupo % 2 === 0 ? "grupo-par" : "grupo-impar"
        );
        contadorGrupo++;
    }
    return gruposPorCarpeta.get(carpeta);
}

/**
 * Actualiza los encabezados de la tabla según el tipo de validación
 */
export function actualizarHeadersTabla(
    tabla,
    tablaHeader,
    tipoValidacion,
    tipoPaquete,
    convenio = "capital-salud"
) {
    // Resetear mapa de grupos
    gruposPorCarpeta.clear();
    contadorGrupo = 0;

    tabla.classList.remove(
        "modo-evento",
        "modo-evento-fomag",
        "modo-paquete-fijo",
        "modo-paquete-dinamico"
    );

    // Remover colgroup anterior si existe
    let colgroup = tabla.querySelector("colgroup");
    if (colgroup) colgroup.remove();

    if (tipoValidacion === "evento" && (convenio === "fomag" || convenio === "nueva-eps")) {
        // Evento FOMAG / Nueva EPS: vista por servicios (similar a paquete)
        tabla.classList.add("modo-evento-fomag");
        tablaHeader.innerHTML = `
            <tr>
                <th>Carpeta</th>
                <th>Servicio</th>
                <th>Archivos</th>
                <th>Cant Auto</th>
                <th>Cant Evol</th>
                <th>Evoluciones</th>
                <th>Errores</th>
            </tr>
        `;
        const colgroupHTML = `
            <colgroup>
                <col style="width: 120px;">
                <col style="width: 140px;">
                <col style="width: 150px;">
                <col style="width: 70px;">
                <col style="width: 70px;">
                <col style="width: 140px;">
                <col style="width: 280px;">
            </colgroup>
        `;
        tabla.insertAdjacentHTML("afterbegin", colgroupHTML);
    } else if (tipoValidacion === "evento") {
        tabla.classList.add("modo-evento");
        tablaHeader.innerHTML = `
            <tr>
                <th>Tipo</th>
                <th>Carpeta</th>
                <th>2.pdf</th>
                <th>3.pdf</th>
                <th>4.pdf</th>
                <th>5.pdf</th>
                <th>Cantidad</th>
                <th>Evoluciones (Cantidad Y Detalle)</th>
                <th>Errores</th>
            </tr>
        `;
        const colgroupHTML = `
            <colgroup>
                <col style="width: 100px;">
                <col style="width: 120px;">
                <col style="width: 50px;">
                <col style="width: 50px;">
                <col style="width: 50px;">
                <col style="width: 50px;">
                <col style="width: 60px;">
                <col style="width: 140px;">
                <col style="width: 220px;">
            </colgroup>
        `;
        tabla.insertAdjacentHTML("afterbegin", colgroupHTML);
    } else {
        // Ambos tipos de paquete usan el mismo formato dinámico
        tabla.classList.add("modo-paquete-dinamico");
        tablaHeader.innerHTML = `
            <tr>
                <th></th>
                <th>Servicio</th>
                <th>Archivos</th>
                <th>Evoluciones</th>
                <th>Fechas</th>
                <th>Errores / Hallazgos</th>
            </tr>
        `;

        // Remover colgroup anterior si existe
        let colgroup = tabla.querySelector("colgroup");
        if (colgroup) colgroup.remove();

        // Agregar colgroup para modo paquete
        const colgroupHTML = `
            <colgroup>
                <col style="width: 130px;">
                <col style="width: 145px;">
                <col style="width: 90px;">
                <col style="width: 65px;">
                <col style="width: 285px;">
                <col style="width: 240px;">
            </colgroup>
        `;
        tabla.insertAdjacentHTML("afterbegin", colgroupHTML);
    }
}

/**
 * Crea una fila placeholder con spinner
 */
export function createPlaceholderRow(
    tablaBody,
    carpeta,
    tipoValidacion,
    tipoPaquete
) {
    if (document.querySelector(`tr[data-carpeta="${carpeta}"]`)) return;

    const tr = document.createElement("tr");
    tr.setAttribute("data-carpeta", carpeta);
    tr.classList.add("processing");

    if (tipoValidacion === "paquete") {
        // Placeholder con exactamente 6 celdas coincidentes con las columnas
        tr.innerHTML = `
            <td class="carpeta-cell"><span class="carpeta-nombre">${carpeta}</span></td>
            <td class="servicio-nombre"><span class="spinner" aria-hidden></span> Procesando...</td>
            <td>…</td>
            <td class="count-evol-cell">—</td>
            <td class="fechas">—</td>
            <td><span style="color: var(--text-muted); font-size: 11px;">Analizando archivos...</span></td>
        `;
    } else {
        tr.innerHTML = `
            <td class="tipo">—</td>
            <td>${carpeta} <span class="spinner" aria-hidden></span></td>
            <td>…</td><td>…</td><td>…</td><td>…</td>
            <td class="count">0</td>
            <td class="fechas"><div class="fechas-list">—</div></td>
            <td class="errores">—</td>
        `;
    }

    tablaBody.appendChild(tr);
}

/**
 * Actualiza una fila existente de la tabla
 */
export function updateRow(tablaBody, carpeta, r, mostrarExitos = false) {
    // Para paquetes o eventos FOMAG/Nueva EPS, eliminar las filas existentes del grupo y recrearlas
    if (
        r.tipoValidacion === "paquete" ||
        (r.tipoValidacion === "evento" && (r.convenio === "fomag" || r.convenio === "nueva-eps"))
    ) {
        const existingRows = document.querySelectorAll(
            `tr[data-carpeta="${carpeta}"]`
        );
        existingRows.forEach((row) => row.remove());
        return pintarFila(tablaBody, carpeta, r, mostrarExitos);
    }

    // Para eventos normales, actualizar la fila existente
    const existing = document.querySelector(`tr[data-carpeta="${carpeta}"]`);
    if (!existing) return pintarFila(tablaBody, carpeta, r, mostrarExitos);

    const totalFechas = (r.fechas || []).length;
    const scrollClass = totalFechas > 4 ? "fechas-scroll" : "";
    const fechasPills = renderFechasPills(r.fechas || [], r.periodoPermitido);

    const tipoDisplay = r.tipo || "—";

    // Combinar errores generales con errores del servicio "General" si existe
    let todosLosErrores = [...r.errores];
    if (r.servicios?.has("General") && r.erroresPorServicio?.["General"]) {
        todosLosErrores.push(...r.erroresPorServicio["General"]);
    }

    const erroresHTML = renderErrorItems(todosLosErrores, carpeta, "General", r.erroresOmitidos) || "—";
    const isProcessing = existing.classList.contains("processing");

    existing.innerHTML = renderEvento(
        carpeta,
        r,
        tipoDisplay,
        fechasPills,
        erroresHTML,
        isProcessing,
        scrollClass
    );
}

/**
 * Pinta una nueva fila en la tabla
 */
export function pintarFila(tablaBody, carpeta, r, mostrarExitos = false) {
    const totalFechas = (r.fechas || []).length;
    const scrollClass = totalFechas > 4 ? "fechas-scroll" : "";
    const fechasPills = renderFechasPills(r.fechas || [], r.periodoPermitido);

    const tipoDisplay = r.tipo || "—";
    const erroresHTML = renderErrorItems(r.errores, carpeta, "General", r.erroresOmitidos) || "—";

    if (r.tipoValidacion === "paquete") {
        // Para paquete, crear una fila por servicio
        renderPaqueteFilas(
            tablaBody,
            carpeta,
            r,
            tipoDisplay,
            erroresHTML,
            mostrarExitos
        );
    } else if (r.tipoValidacion === "evento" && (r.convenio === "fomag" || r.convenio === "nueva-eps")) {
        // Para eventos FOMAG y Nueva EPS, crear filas por servicio detectado
        renderEventoFomagFilas(tablaBody, carpeta, r, mostrarExitos);
    } else {
        // Para eventos normales (Capital Salud), mostrar vista clásica
        const tr = document.createElement("tr");
        tr.setAttribute("data-carpeta", carpeta);
        tr.setAttribute("data-paquete", r.tipo || "EVENTO");
        tr.classList.remove("processing");

        // Combinar errores generales con errores del servicio "General" si existe
        let todosLosErrores = [...r.errores];
        if (r.servicios?.has("General") && r.erroresPorServicio?.["General"]) {
            todosLosErrores.push(...r.erroresPorServicio["General"]);
        }

        const erroresHTMLCompleto = renderErrorItems(todosLosErrores, carpeta, "General", r.erroresOmitidos) || "—";

        // Determinar estado
        const tieneErrores = todosLosErrores.length > 0;
        const tieneAlertas = Object.values(r.alertasPorServicio || {}).some(
            (arr) => arr.length > 0
        );
        let estado = "sin-errores";
        if (tieneErrores) {
            estado = "con-errores";
        } else if (tieneAlertas) {
            estado = "con-alertas";
        }
        tr.setAttribute("data-estado", estado);

        tr.innerHTML = renderEvento(
            carpeta,
            r,
            tipoDisplay,
            fechasPills,
            erroresHTMLCompleto,
            false,
            scrollClass
        );
        tablaBody.appendChild(tr);
    }
}

// ================= HELPERS DE RENDERIZADO =================

/**
 * Renderiza filas de paquete - una fila por servicio
 */
function renderPaqueteFilas(
    tablaBody,
    carpeta,
    r,
    tipoDisplay,
    erroresHTML,
    mostrarExitos = false
) {
    // Obtener clase de grupo para esta carpeta
    const grupoClase = obtenerGrupoClase(carpeta);

    // Orden personalizado de servicios canónico
    const ordenServicios = ORDEN_SERVICIOS_CLINICOS;

    // Excluir 'General' de la lista de filas para no crear una fila separada de paquete
    const serviciosReales = [...r.servicios].filter(s => s !== "General");

    if (serviciosReales.length === 0 && r.datosMatriz) {
        const esEv = tipoDisplay === "EVENTO" || (!r.datosMatriz.paqueteRaw && r.datosMatriz.esFacturarEvento) || (r.datosMatriz.esFacturarEvento && !r.datosMatriz.paquete);
        const fuente = esEv ? (r.datosMatriz.serviciosEvento || {}) : (r.datosMatriz.servicios || {});
        Object.entries(fuente).forEach(([cod, cant]) => {
            if ((cant || 0) > 0 && !(cod === "SUCCION" && fuente.TRS > 0)) {
                serviciosReales.push(cod);
            }
        });
    }

    const serviciosArray = serviciosReales.sort((a, b) => {
        const indexA = ordenServicios.indexOf(a);
        const indexB = ordenServicios.indexOf(b);

        if (indexA !== -1 && indexB !== -1) {
            return indexA - indexB;
        }
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.localeCompare(b);
    });

    // Si por alguna razón no hay otros servicios, dejar al menos uno
    if (serviciosArray.length === 0) {
        serviciosArray.push("VM");
    }

    const erroresGenerales = [
        ...(r.errores || []),
        ...(r.erroresPorServicio?.["General"] || [])
    ];
    const alertasGenerales = r.alertasPorServicio?.["General"] || [];
    const exitosGenerales = r.exitosPorServicio?.["General"] || [];

    // 1. Fila de Encabezado del Documento / Lote (Fila 1)
    const totalArchivos = (r.listaArchivos || []).length;
    let badge2PaqHTML = "";
    const tiene2Paq = (r.listaArchivos || []).some(a => a.toLowerCase() === "2 paq.pdf");
    if (tiene2Paq) {
        const nombreArchivo = (r.listaArchivos || []).find(a => a.toLowerCase() === "2 paq.pdf") || "2 PAQ.pdf";
        const urlKey = Object.keys(r.fileUrls || {}).find(k => k.toLowerCase() === "2 paq.pdf");
        const url = urlKey ? r.fileUrls[urlKey] : null;
        const etiquetaLimpia = "2 PAQ";
        if (url) {
            badge2PaqHTML = `<a href="#" onclick="abrirPDFModal('${url}', '${nombreArchivo}', this); return false;" class="archivo-link ok" title="Abrir ${nombreArchivo}">${etiquetaLimpia}</a>`;
        } else {
            badge2PaqHTML = `<span class="archivo-link ok">${etiquetaLimpia}</span>`;
        }
    }

    // Badge para 3.pdf (ADRES) si existe o si es Nueva EPS
    let badge3AdresHTML = "";
    const tiene3 = (r.listaArchivos || []).some(a => a.toLowerCase() === "3.pdf");
    const esNuevaEps = r.convenio === "nueva-eps" || (document.getElementById("convenio")?.value === "nueva-eps");
    if (tiene3 || esNuevaEps) {
        const nombreArchivo3 = (r.listaArchivos || []).find(a => a.toLowerCase() === "3.pdf") || "3.pdf";
        const urlKey3 = Object.keys(r.fileUrls || {}).find(k => k.toLowerCase() === "3.pdf");
        const url3 = urlKey3 ? r.fileUrls[urlKey3] : null;
        const status3 = !tiene3 ? "—" : (r.pdfs?.["3.pdf"] || "✔");
        const cls3 = !tiene3 || status3 === "—" ? "missing" : status3 === "✔" ? "ok" : "fail";
        const label3 = `3 ${status3}`;
        if (url3) {
            badge3AdresHTML = `<a href="#" onclick="abrirPDFModal('${url3}', '${nombreArchivo3}', this); return false;" class="archivo-link ${cls3}" title="Abrir ${nombreArchivo3} (ADRES)">${label3}</a>`;
        } else {
            badge3AdresHTML = `<span class="archivo-link ${cls3}" title="Soporte 3 ADRES">${label3}</span>`;
        }
    }

    // Badges complementarios de evento (5 VM y 6 OM con sus siglas):
    // En FOMAG se muestran si existen; en Nueva EPS se muestran siempre (marcando si faltan).
    const esSoloVmEvento = serviciosArray.length === 1 && serviciosArray[0] === "VM";
    const badgesEventoCompHTML = r.tipoPaquete === "EVENTO"
        ? renderBadgesEventoComplementarios(r, esNuevaEps, esSoloVmEvento)
        : "";

    const badgesPaqueteHTML = [badge2PaqHTML, badge3AdresHTML, badgesEventoCompHTML].filter(Boolean).join(" ") || "—";

    // 1. Fila de Encabezado del Lote con celda de Documento que abarca todas las filas (rowspan)
    const totalFilasLote = serviciosArray.length + 1;
    const trHeader = document.createElement("tr");
    trHeader.setAttribute("data-carpeta", carpeta);
    trHeader.setAttribute("data-documento", r.nroDocumento || carpeta);
    trHeader.setAttribute("data-paquete", r.tipoPaquete || "");
    const responsableNombre = (r.auditor || r.datosMatriz?.nombre || "Sin nombre").trim();
    trHeader.setAttribute("data-responsable", responsableNombre);
    trHeader.classList.add("paquete-row", "paquete-doc-header-row", grupoClase, "grupo-inicio");
    
    // Estado general del lote
    const estadoGeneral = (r.errores && r.errores.length > 0) || (erroresGenerales.length > 0)
        ? "con-errores"
        : (alertasGenerales.length > 0 ? "con-alertas" : "sin-errores");
    trHeader.setAttribute("data-estado", estadoGeneral);

    const erroresGeneralesHeaderHTML = [
        ...exitosGenerales.map(e => `<div class="exito-item validacion-exitosa" style="display: ${mostrarExitos ? "" : "none"}">✓ ${formatearErrorConIconosPDF(e)}</div>`),
        renderAlertaItems(alertasGenerales, carpeta, "General", r.erroresOmitidos),
        renderErrorItems(erroresGenerales, carpeta, "General", r.erroresOmitidos)
    ].filter(Boolean).join("") || "";

    const paqueteCodigo = r.tipoPaquete || (document.getElementById("tipoPaquete") ? document.getElementById("tipoPaquete").value : "");
    const estaParametrizado = Boolean(paqueteCodigo && PAQUETES_INFO[paqueteCodigo]);
    const paqueteInfo = estaParametrizado
        ? PAQUETES_INFO[paqueteCodigo]
        : { nombre: `${paqueteCodigo || 'Sin Paquete'} - No parametrizado`, descripcion: paqueteCodigo || "Sin paquete" };
    const paqueteClase = `pkg-${(paqueteCodigo || 'unknown').toLowerCase()}`;

    const esMatrizVirtual = Boolean(r.esDesdeMatriz || (r.datosMatriz && totalArchivos === 0));
    const iconoBadgeSVG = esMatrizVirtual
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:11px;color:#107c41;flex-shrink:0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M8 13h8"></path><path d="M8 17h8"></path><path d="M10 9h4"></path></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:11px;color:#d97706;flex-shrink:0;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`;

    if (esMatrizVirtual) {
        trHeader.setAttribute("data-es-matriz", "true");
    }

    const auditorBadgeHTML = `<div class="auditor-tag" style="font-size:9.5px; font-weight:700; color:var(--text-muted); background:var(--bg-subtle); border:1px solid var(--border-subtle); padding:1px 5px; border-radius:3px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="Auditor / Responsable: ${responsableNombre}">👤 ${responsableNombre}</div>`;

    const nombreLimpio = (r.esDesdeMatriz && r.nroDocumento)
        ? String(r.nroDocumento).trim()
        : (r.carpetaNombre || carpeta)
            .replace(/\s*\([^)]*CPF\w*[^)]*\)/gi, "")
            .replace(/\s*\((?:CPF\w*|EVENTO|E\d+|EC\d+|AD\d+|SIN_PAQUETE)\)/gi, "")
            .trim();

    const esFilaEventoEnTabla = paqueteCodigo === "EVENTO" || (r.datosMatriz && !r.datosMatriz.paqueteRaw && r.datosMatriz.esFacturarEvento) || (r.datosMatriz?.esFacturarEvento && !r.datosMatriz?.paquete);
    let descTexto = estaParametrizado ? (paqueteInfo.descripcion || paqueteInfo.nombre) : "No parametrizado";
    let descStyle = estaParametrizado ? "" : "color: #ef4444; font-weight: 700;";
    let sinPaqueteNiEventosTabla = false;

    if (esFilaEventoEnTabla) {
        const evs = r.datosMatriz?.serviciosEvento || {};
        const nombresEvCompleto = {
            VM: "Valoración medicina general",
            VMRJ: "Visita médica riesgo jurídico",
            VENF: "Visita enfermería",
            ENF: "Enfermería",
            ENF6: "Turno enfermería 6 horas",
            ENF8: "Turno enfermería 8 horas",
            ENF12: "Turno enfermería 12 horas",
            ENF12N: "Turno enfermería 12 horas nocturno",
            ENF24: "Turno enfermería 24 horas",
            CUID6: "Turno cuidador 6 horas",
            CUID8: "Turno cuidador 8 horas",
            CUID12: "Turno cuidador 12 horas",
            CUID12N: "Turno cuidador 12 horas nocturno",
            CUID24: "Turno cuidador 24 horas",
            CUI6: "Turno cuidador 6 horas",
            CUI8: "Turno cuidador 8 horas",
            CUI12: "Turno cuidador 12 horas",
            CUI12N: "Turno cuidador 12 horas nocturno",
            CUI24: "Turno cuidador 24 horas",
            TS: "Trabajo social",
            TF: "Terapia física",
            TR: "Terapia respiratoria",
            TRS: "Terapia respiratoria y succión",
            SUCCION: "Succión",
            TO: "Terapia ocupacional",
            FON: "Fonoaudiología",
            PSI: "Psicología",
            NUT: "Nutrición",
            APL: "Aplicación de medicamentos",
        };
        let listaNombres = Object.entries(evs)
            .filter(([_, cant]) => cant > 0)
            .map(([cod]) => nombresEvCompleto[cod] || cod);

        // Si la matriz no tiene eventos registrados (o no está en matriz), mostrar los servicios detectados en la carpeta
        if (listaNombres.length === 0 && serviciosArray.length > 0) {
            listaNombres = serviciosArray.map((cod) => nombresEvCompleto[cod] || cod);
        }

        if (listaNombres.length > 0) {
            descTexto = listaNombres.join("<br>");
            descStyle = "white-space: normal; line-height: 1.25; color: var(--text-secondary);";
        } else if (r.datosMatriz && !r.datosMatriz.paqueteRaw) {
            sinPaqueteNiEventosTabla = true;
            descTexto = "Sin paquete ni eventos";
            descStyle = "white-space: normal; line-height: 1.25; color: #ef4444; font-weight: 700;";
        } else {
            descTexto = "Validación por Evento";
            descStyle = "white-space: normal; line-height: 1.25; color: var(--text-secondary);";
        }
    }

    const paqueteTagDisplay = sinPaqueteNiEventosTabla ? "SIN ASIGNAR" : paqueteCodigo;
    const paqueteClaseDisplay = sinPaqueteNiEventosTabla ? "pkg-sin-datos" : paqueteClase;
    const btnReglasPaqueteHTML = sinPaqueteNiEventosTabla
        ? ""
        : `<button type="button" class="btn-package-rules" onclick="mostrarModalReglasPaquete('${paqueteCodigo}')" title="Ver reglas y detalles de ${paqueteInfo.nombre}">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:11px;height:11px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                        </button>`;

    trHeader.innerHTML = `
        <td rowspan="${totalFilasLote}" class="carpeta-cell doc-header-grouped">
            <div class="doc-badge-stack">
                ${auditorBadgeHTML}
                <div class="doc-package-container">
                    <div class="doc-package-tag ${paqueteClaseDisplay}" title="${sinPaqueteNiEventosTabla ? 'Sin paquete ni eventos asignados en la matriz' : `${paqueteInfo.nombre} (${esMatrizVirtual ? 'Origen: Matriz Excel' : 'Origen: Carpeta de soportes'})`}">
                        ${iconoBadgeSVG}
                        <span class="package-name" title="${sinPaqueteNiEventosTabla ? 'Sin paquete ni eventos' : paqueteInfo.nombre}">${paqueteTagDisplay}</span>
                        ${btnReglasPaqueteHTML}
                    </div>
                    <div class="doc-package-desc" style="${descStyle}" title="${sinPaqueteNiEventosTabla ? 'Sin paquete ni eventos asignados en la matriz' : paqueteInfo.nombre}">${descTexto}</div>
                </div>
                <div class="doc-title-line">
                    <button class="copy-inline-btn" onclick="copiarNumero(event,'${nombreLimpio}')" title="Copiar sólo documento/carpeta">📋</button>
                    <button class="copy-inline-btn copy-full-btn" onclick="copiarFormatoCompleto(event,'${paqueteCodigo}','${nombreLimpio}')" title="Copiar '${paqueteCodigo} - ${nombreLimpio} - '">🏷️</button>
                    <button class="copy-inline-btn copy-hallazgos-btn" onclick="copiarHallazgosCompletos(event,'${carpeta}')" title="Copiar hallazgos: Responsable - Documento - Paquete - Servicio - Archivo - Error">📝</button>
                    <span class="carpeta-nombre">${nombreLimpio}</span>
                </div>
                <div class="doc-badge-actions">
                    <button type="button" class="carpeta-files-badge btn-files-trigger" onclick="event.stopPropagation(); verArchivosCarpeta('${carpeta.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}', this)" title="Ver soportes cargados (${totalArchivos})">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:11px;height:11px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                        <span>${totalArchivos} soportes</span>
                    </button>
                    <button type="button" class="carpeta-files-badge btn-programado-trigger" onclick="event.stopPropagation(); verProgramadoCarpeta('${carpeta.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}', this)" title="Ver programación de este paciente según la matriz Excel">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:11px;color:#107c41;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M8 13h8"></path><path d="M8 17h8"></path><path d="M10 9h4"></path></svg>
                        <span>Programado</span>
                    </button>
                </div>
            </div>
        </td>
        <td class="servicio-nombre">${esFilaEventoEnTabla ? "📁 General" : "📦 Paquete"}</td>
        <td class="archivos-cell center-cell">${badgesPaqueteHTML}</td>
        <td class="count-evol-cell">—</td>
        <td class="fechas">—</td>
        <td class="errores-cell">${erroresGeneralesHeaderHTML || (estadoGeneral === "sin-errores" ? '<div class="badge-exito" title="Todo correcto">✔</div>' : "—")}</td>
    `;
    tablaBody.appendChild(trHeader);

    // 2. Filas de los Servicios Clínicos (Fila 2 en adelante)
    serviciosArray.forEach((s, index) => {
        const tr = document.createElement("tr");
        tr.setAttribute("data-carpeta", carpeta);
        tr.setAttribute("data-documento", r.nroDocumento || carpeta);
        tr.setAttribute("data-paquete", r.tipoPaquete || "");
        tr.setAttribute("data-responsable", responsableNombre);
        tr.setAttribute("data-servicio", s);
        if (esMatrizVirtual) {
            tr.setAttribute("data-es-matriz", "true");
        }
        tr.classList.add("paquete-row", "paquete-service-row", grupoClase);

        if (index === serviciosArray.length - 1) {
            tr.classList.add("grupo-fin");
        }

        const fechas5 = r.fechasPorServicio[s] || [];
        const cantUnicas = [...new Set(fechas5)].length;
        const servsMat = esFilaEventoEnTabla
            ? (r.datosMatriz?.serviciosEvento || {})
            : (r.datosMatriz?.servicios || {});
        const keyMatUpper = s === "SUCCION" ? "TRS" : s.toUpperCase();
        const keyMatLower = keyMatUpper.toLowerCase();
        const progMat = servsMat[keyMatUpper] ?? servsMat[keyMatLower] ?? servsMat[s] ?? null;
        const progDiffHTML = (progMat !== null && progMat !== undefined && Number(progMat) !== fechas5.length)
            ? `<span class="evol-prog-diff" title="Programado en matriz: ${progMat}" style="font-size: 10px; color: #b45309; background: #fef3c7; border: 1px solid #fcd34d; border-radius: 4px; padding: 1px 5px; font-weight: 600; margin-left: 6px; white-space: nowrap;">${progMat} programado</span>`
            : "";
        const cant5 = (fechas5.length !== cantUnicas
            ? `<span title="${fechas5.length} evoluciones (${cantUnicas} fechas únicas)">${fechas5.length}</span>`
            : `${fechas5.length}`) + progDiffHTML;
        const servicioLower = s === "SUCCION" ? "succion" : s.toLowerCase();

        // Determinar estado para filtrado
        const erroresServicio = r.erroresPorServicio?.[s] || [];
        const alertasServicio = r.alertasPorServicio?.[s] || [];

        const tieneErrores = erroresServicio.length > 0;
        const tieneAlertas = alertasServicio.length > 0;

        let estado = "sin-errores";
        if (tieneErrores) {
            estado = "con-errores";
        } else if (tieneAlertas) {
            estado = "con-alertas";
        }
        tr.setAttribute("data-estado", estado);

        // Mostrar archivos según servicio (si ya hay 2 PAQ y no existe 2 [srv].pdf individual, no mostrar '2 —')
        const tiene2Servicio = Boolean(r.pdfsPorServicio[s]?.["2"]) || (esFilaEventoEnTabla && !tiene2Paq);
        const archivosEsperados = tiene2Servicio ? ["2", "4", "5"] : ["4", "5"];
        const archivosHTML = archivosEsperados
            .map((num) => {
                const nombreArchivo = `${num} ${servicioLower}.pdf`;
                const urlKey = Object.keys(r.fileUrls).find(
                    (k) => k.toLowerCase() === nombreArchivo.toLowerCase()
                );
                const url = urlKey ? r.fileUrls[urlKey] : null;
                const status = r.pdfsPorServicio[s]?.[num] || "—";
                const cls =
                    status === "✔"
                        ? "ok"
                        : status === "—"
                            ? "missing"
                            : "fail";
                const label = `${num} ${status}`;
                if (url) {
                    return `<a href="#" onclick="abrirPDFModal('${url}', '${nombreArchivo}', this); return false;" class="archivo-link ${cls}">${label}</a>`;
                }
                return `<span class="archivo-link ${cls}">${label}</span>`;
            })
            .join(" ");

        // Formatear fechas marcando duplicadas y fuera de orden cronológico
        const fechasPills = renderFechasPills(fechas5, r.periodoPermitido);
        let fechasHTML = "—";
        if (fechas5.length > 0) {
            if (fechas5.length > 3) {
                fechasHTML = `
                    <div class="fechas-slider-wrapper">
                        <button type="button" class="btn-scroll-fecha" onclick="this.nextElementSibling.scrollBy({left: -82, behavior: 'smooth'})" title="Fecha anterior">‹</button>
                        <div class="fechas-list">${fechasPills}</div>
                        <button type="button" class="btn-scroll-fecha" onclick="this.previousElementSibling.scrollBy({left: 82, behavior: 'smooth'})" title="Siguiente fecha">›</button>
                    </div>
                `;
            } else {
                fechasHTML = `<div class="fechas-list">${fechasPills}</div>`;
            }
        }

        const nombreCompleto = SERVICIOS_NOMBRES[s] || s;
        const siglaServicioBadge = s ? `<span class="servicio-sigla-tag">${s}</span>` : "";

        const exitosServicio = r.exitosPorServicio?.[s] || [];
        const alertasServicioRender = r.alertasPorServicio?.[s] || [];

        const ordenArchivo = { 2: 1, 4: 2, 5: 3 };
        const exitosOrdenados = [...exitosServicio].sort((a, b) => {
            const aNum =
                (a.match(/^(\d)\.pdf/) || [])[1] ||
                (a.match(/^(\d)\.pdf:/) || [])[1] ||
                "9";
            const bNum =
                (b.match(/^(\d)\.pdf/) || [])[1] ||
                (b.match(/^(\d)\.pdf:/) || [])[1] ||
                "9";
            return (ordenArchivo[aNum] || 9) - (ordenArchivo[bNum] || 9);
        });
        const exitosHTML = exitosOrdenados
            .map(
                (e) =>
                    `<div class="exito-item validacion-exitosa" style="display: ${mostrarExitos ? "" : "none"
                    }">✓ ${formatearErrorConIconosPDF(e)}</div>`
            )
            .join("");
        const alertasHTML = renderAlertaItems(alertasServicioRender, carpeta, s, r.erroresOmitidos);
        const erroresHTML = renderErrorItems(erroresServicio, carpeta, s, r.erroresOmitidos);

        const soloExitos = exitosHTML && !alertasHTML && !erroresHTML;
        const badgeExito = soloExitos
            ? `<div class="badge-exito" title="Todo correcto">✔</div>`
            : "";

        const erroresServicioHTML =
            exitosHTML || alertasHTML || erroresHTML || badgeExito
                ? badgeExito + exitosHTML + alertasHTML + erroresHTML
                : "—";

        if (soloExitos) {
            tr.classList.add("solo-exitos");
        }

        // Sin celda vacía porque la primera columna está cubierta por el rowspan
        tr.innerHTML = `
            <td class="servicio-nombre"><span class="servicio-nombre-wrapper"><span class="servicio-nombre-texto">${nombreCompleto}</span>${siglaServicioBadge}</span></td>
            <td class="archivos-cell center-cell">${archivosHTML || "—"}</td>
            <td class="count-evol-cell">${cant5}</td>
            <td class="fechas">${fechasHTML}</td>
            <td class="errores-cell">${erroresServicioHTML}</td>
        `;

        tablaBody.appendChild(tr);
    });
}

/**
 * Renderiza filas de evento FOMAG - una fila por servicio detectado
 */
/**
 * Renderiza los badges de 5 VM y 6 OM con sus siglas para eventos.
 * En FOMAG se muestran si existen; en Nueva EPS se muestran siempre (marcando si faltan).
 */
function renderBadgesEventoComplementarios(r, esNuevaEps, esSoloVmEvento) {
    if (esSoloVmEvento) return "";
    const items = [
        {
            regex: REGEX_5_VM_EVENTO,
            siglaFaltante: "5 VM",
            tituloFaltante: "Falta 5 vm.pdf (o 5 VM con horas)",
        },
        {
            regex: REGEX_6_OM_EVENTO,
            siglaFaltante: "6 OM",
            tituloFaltante: "Falta 6 om.pdf (o 6 OM/VM con horas)",
        },
    ];

    return items
        .map((item) => {
            const archivo = (r.listaArchivos || []).find((a) => item.regex.test(a));
            if (archivo) {
                const sigla = archivo.replace(/\.pdf$/i, "").toUpperCase();
                const urlKey = Object.keys(r.fileUrls || {}).find((k) => k.toLowerCase() === archivo.toLowerCase());
                const url = urlKey ? r.fileUrls[urlKey] : null;
                if (url) {
                    return `<a href="#" onclick="abrirPDFModal('${url}', '${archivo}', this); return false;" class="archivo-link ok" title="Abrir ${archivo}">${sigla} ✔</a>`;
                }
                return `<span class="archivo-link ok" title="${archivo}">${sigla} ✔</span>`;
            }
            if (esNuevaEps) {
                return `<span class="archivo-link missing" title="${item.tituloFaltante}">${item.siglaFaltante} ✗</span>`;
            }
            return "";
        })
        .filter(Boolean)
        .join(" ");
}

function renderEventoFomagFilas(tablaBody, carpeta, r, mostrarExitos = false) {
    const grupoClase = obtenerGrupoClase(carpeta);

    // Detectar servicios desde los nombres de archivos
    const serviciosDetectados = new Set();
    const archivosPorServicio = {};

    for (const archivo of r.listaArchivos || []) {
        const match = archivo
            .toLowerCase()
            .match(
                /^([2-5])\s+(vm|enf12|enf|venf|ch|cs|tf|tr|succion|suc|trs|ts|psi|to|fon|nut)\.pdf$/
            );
        if (match) {
            let serv = match[2];
            if (serv === "suc") serv = "succion";
            const servicioUpper = serv.toUpperCase();
            serviciosDetectados.add(servicioUpper);
            archivosPorServicio[servicioUpper] =
                archivosPorServicio[servicioUpper] || [];
            archivosPorServicio[servicioUpper].push(archivo);
        }
    }

    // Si no hay servicios detectados, mostrar fila con errores generales
    if (serviciosDetectados.size === 0) {
        const tr = document.createElement("tr");
        tr.setAttribute("data-carpeta", carpeta);
        tr.setAttribute("data-paquete", r.tipoPaquete || "EVENTO");
        tr.classList.add(
            "paquete-row",
            grupoClase,
            "grupo-inicio",
            "grupo-fin"
        );

        const erroresHTML = renderErrorItems(r.errores, carpeta, "General", r.erroresOmitidos) || "—";
        const tieneErrores = r.errores.length > 0;
        tr.setAttribute(
            "data-estado",
            tieneErrores ? "con-errores" : "sin-errores"
        );

        tr.innerHTML = `
            <td class="carpeta-cell"><span class="carpeta-nombre">${carpeta}
                <button class="copy-inline-btn" onclick="copiarNumero(event,'${carpeta}')" title="Copiar número">📋</button>
            </span></td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td>${erroresHTML}</td>
        `;
        tablaBody.appendChild(tr);
        return;
    }

    // Orden de servicios canónico
    const ordenServicios = ORDEN_SERVICIOS_CLINICOS;
    const serviciosArray = [...serviciosDetectados].sort((a, b) => {
        const indexA = ordenServicios.indexOf(a);
        const indexB = ordenServicios.indexOf(b);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.localeCompare(b);
    });

    serviciosArray.forEach((servicio, index) => {
        const tr = document.createElement("tr");
        tr.setAttribute("data-carpeta", carpeta);
        tr.setAttribute("data-paquete", r.tipoPaquete || "EVENTO");
        tr.setAttribute("data-servicio", servicio);
        tr.classList.add("paquete-row", grupoClase);

        if (index === 0) tr.classList.add("grupo-inicio");
        if (index === serviciosArray.length - 1) tr.classList.add("grupo-fin");

        const nombreCompleto = SERVICIOS_NOMBRES[servicio] || servicio;
        const siglaServicioBadge = servicio ? `<span class="servicio-sigla-tag">${servicio}</span>` : "";
        const archivosServicio = archivosPorServicio[servicio] || [];
        const servicioLower =
            servicio === "SUCCION" ? "succion" : servicio.toLowerCase();

        let archivosParaMostrar = [...archivosServicio];

        let archivosHTML = archivosParaMostrar
            .map((archivo) => {
                const urlKey = Object.keys(r.fileUrls).find(
                    (k) => k.toLowerCase() === archivo.toLowerCase()
                );
                const url = urlKey ? r.fileUrls[urlKey] : null;
                if (url) {
                    return `<a href="#" onclick="abrirPDFModal('${url}', '${archivo}', this); return false;" class="archivo-link ok" title="Abrir ${archivo}">${archivo}</a>`;
                }
                return `<span class="archivo-link">${archivo}</span>`;
            })
            .join(" ");

        if (index === 0) {
            const esNuevaEpsEv = r.convenio === "nueva-eps";
            const esSoloVmEv = serviciosArray.length === 1 && serviciosArray[0] === "VM";
            const compBadges = renderBadgesEventoComplementarios(r, esNuevaEpsEv, esSoloVmEv);
            if (compBadges) {
                archivosHTML = archivosHTML ? `${archivosHTML}<div style="margin-top:4px;">${compBadges}</div>` : compBadges;
            }
        }

        // Cantidad de autorizaciones del servicio
        const cantAuto = r.numerosPorServicio?.[servicio] || r.numeroAutorizaciones || 0;

        // Extraer fechas de los archivos 5 de este servicio
        const fechasServicio = r.fechasPorServicio?.[servicio] || [];
        const cantUnicas = [...new Set(fechasServicio)].length;
        const cantEvol = fechasServicio.length !== cantUnicas
            ? `<span title="${fechasServicio.length} evoluciones (${cantUnicas} fechas únicas)">${fechasServicio.length}</span>`
            : `${fechasServicio.length}`;
        const fechasPills = renderFechasPills(fechasServicio, r.periodoPermitido);
        const scrollClass = fechasServicio.length > 4 ? "fechas-scroll" : "";
        const fechasHTML =
            fechasServicio.length > 0
                ? `<div class="fechas-list ${scrollClass}">${fechasPills}</div>`
                : "—";

        // Errores del servicio (ya están separados por servicio en erroresPorServicio)
        const erroresServicio = r.erroresPorServicio?.[servicio] || [];
        // Alertas del servicio
        const alertasServicio = r.alertasPorServicio?.[servicio] || [];
        const erroresHTML = renderErrorItems(erroresServicio, carpeta, servicio, r.erroresOmitidos);
        const alertasHTML = renderAlertaItems(alertasServicio, carpeta, servicio, r.erroresOmitidos);

        const exitosServicio = r.exitosPorServicio?.[servicio] || [];
        // Siempre generar HTML de éxitos pero ocultos por defecto si mostrarExitos es false
        const exitosHTML =
            exitosServicio.length > 0
                ? exitosServicio
                    .map(
                        (e) =>
                            `<div class="exito-item validacion-exitosa" style="display: ${mostrarExitos ? "" : "none"
                            }">✓ ${e}</div>`
                    )
                    .join("")
                : "";

        const tieneErrores = erroresServicio.length > 0;
        tr.setAttribute(
            "data-estado",
            tieneErrores ? "con-errores" : "sin-errores"
        );

        const soloExitos =
            exitosServicio.length > 0 &&
            erroresServicio.length === 0 &&
            alertasServicio.length === 0;
        // El badge se oculta cuando mostrarExitos es true (porque se ven los éxitos detallados)
        const badgeExito =
            soloExitos && !mostrarExitos
                ? `<div class="badge-exito" title="Todo correcto">✔</div>`
                : "";
        // Siempre incluir exitosHTML (aunque esté oculto) para que el filtro pueda mostrarlo
        const contenidoHTML =
            badgeExito + exitosHTML + alertasHTML + erroresHTML;
        const erroresServicioHTML = contenidoHTML || "—";

        // Colorear cantidad de autorizaciones según comparación (solo errores y alertas)
        let cantAutoClass = "";
        if (cantAuto > 0 && cantEvol > 0) {
            if (cantAuto < cantEvol) cantAutoClass = "cant-error";
            else if (cantAuto > cantEvol) cantAutoClass = "cant-alerta";
            // No colorear verde cuando coinciden
        }

        tr.innerHTML = `
            <td class="carpeta-cell"><span class="carpeta-nombre">${carpeta}
                <button class="copy-inline-btn" onclick="copiarNumero(event,'${carpeta}')" title="Copiar número">📋</button>
                <button class="copy-inline-btn copy-full-btn" onclick="copiarFormatoCompleto(event,'${r.tipoPaquete || 'FOMAG'}','${carpeta}')" title="Copiar formato">🏷️</button>
                <button class="copy-inline-btn copy-hallazgos-btn" onclick="copiarHallazgosCompletos(event,'${carpeta}')" title="Copiar hallazgos: Paquete - Documento - Servicio - Archivo - Error">📝</button>
            </span></td>
            <td class="servicio-nombre"><span class="servicio-nombre-wrapper"><span class="servicio-nombre-texto">${nombreCompleto}</span>${siglaServicioBadge}</span></td>
            <td class="archivos-cell center-cell">${archivosHTML || "—"}</td>
            <td class="cant-auto-cell ${cantAutoClass}">${cantAuto || "—"}</td>
            <td class="count-evol-cell">${cantEvol || "—"}</td>
            <td class="fechas">${fechasHTML}</td>
            <td class="errores-cell">${erroresServicioHTML}</td>
        `;

        tablaBody.appendChild(tr);
    });

    // Si hay errores generales que no son de ningún servicio específico, mostrarlos
    const erroresGeneralesNoServicio = r.errores.filter((e) => {
        const eLower = e.toLowerCase();
        return !serviciosArray.some((s) => {
            const sLower = s === "SUCCION" ? "succion" : s.toLowerCase();
            return eLower.includes(sLower) || eLower.includes(`${sLower}.pdf`);
        });
    });

    if (erroresGeneralesNoServicio.length > 0) {
        const tr = document.createElement("tr");
        tr.setAttribute("data-carpeta", carpeta);
        tr.setAttribute("data-servicio", "General");
        tr.classList.add("paquete-row", grupoClase);
        tr.setAttribute("data-estado", "con-errores");

        const erroresHTML = renderErrorItems(erroresGeneralesNoServicio, carpeta, "General", r.erroresOmitidos);

        tr.innerHTML = `
            <td>—</td>
            <td class="carpeta-cell"><span class="carpeta-nombre">${carpeta}</span></td>
            <td class="servicio-nombre">⚠️ General</td>
            <td>—</td>
            <td>—</td>
            <td>—</td>
            <td>${erroresHTML}</td>
        `;

        tablaBody.appendChild(tr);
    }
}

function renderEvento(
    carpeta,
    r,
    tipoDisplay,
    fechasPills,
    erroresHTML,
    isProcessing,
    scrollClass = ""
) {
    const pdfCells = ["2.pdf", "3.pdf", "4.pdf", "5.pdf"]
        .map((p) => {
            const url = r.fileUrls[p];
            const symbol = r.pdfs[p];
            const cls =
                symbol === "✔" ? "ok" : symbol === "—" ? "missing" : "fail";
            if (url) {
                return `<td class="${cls}"><a href="#" onclick="abrirPDFModal('${url}', '${p}', this); return false;" class="pdf-link" data-file="${p}" title="Abrir ${p}">${symbol}</a></td>`;
            }
            return `<td class="${cls}">${symbol}</td>`;
        })
        .join("");

    const fechasTotales = (r.fechas || []).length;
    const fechasUnicas = [...new Set(r.fechas || [])].length;
    const countDisplay = fechasTotales !== fechasUnicas
        ? `<span title="${fechasTotales} evoluciones (${fechasUnicas} fechas únicas)">${fechasTotales}</span>`
        : `${fechasTotales}`;

    return `
        <td class="tipo">${tipoDisplay}</td>
        <td class="carpeta-cell"><span class="carpeta-nombre">${carpeta} ${isProcessing ? '<span class="spinner"></span>' : ""
        }
                <button class="copy-inline-btn" onclick="copiarNumero(event,'${carpeta}')" title="Copiar número" aria-label="Copiar número">📋</button>
            </span>
            <div class="carpeta-contenido">${(r.listaArchivos || [])
            .map((a) => `<span class='archivo-mini'>${a}</span>`)
            .join(" ")}</div>
        </td>
        ${pdfCells}
        <td class="count">${countDisplay}</td>
        <td class="fechas"><div class="fechas-list ${scrollClass}">${fechasPills || "—"
        }</div></td>
        <td class="errores">${erroresHTML}</td>
    `;
}
