import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs";
import {
    obtenerIndicesDesordenados,
    obtenerIndicesDuplicados,
} from "../utils/pdfUtils.js";

let currentPdfDoc = null;
let currentPdfPage = 1;
let currentPdfScale = 1.0;
let currentPdfRotation = 0;
let isRenderingDocument = false;
let currentPdfTexto = "";
let mostrandoTexto = false;
let currentPdfTitulo = "";

/**
 * Renderiza todas las páginas del PDF con scroll continuo centrado
 */
export async function renderizarDocumentoPDF() {
    if (!currentPdfDoc) return;
    isRenderingDocument = true;

    const container = document.getElementById("pdfCanvasContainer");
    const pagesContainer = document.getElementById("pdfPagesContainer");
    if (!container || !pagesContainer) return;

    pagesContainer.innerHTML = "";
    const numPages = currentPdfDoc.numPages;

    const paddingW = 40;
    const paddingH = 40;
    const availWidth = Math.max((container.clientWidth || 900) - paddingW, 300);
    const availHeight = Math.max((container.clientHeight || 650) - paddingH, 300);

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        const pageWrapper = document.createElement("div");
        pageWrapper.className = "pdf-page-wrapper";
        pageWrapper.id = `pdfPageWrapper_${pageNum}`;
        pageWrapper.setAttribute("data-page", pageNum);

        const canvas = document.createElement("canvas");
        canvas.className = "pdf-page-canvas";
        canvas.id = `pdfCanvas_${pageNum}`;

        pageWrapper.appendChild(canvas);
        pagesContainer.appendChild(pageWrapper);

        try {
            const page = await currentPdfDoc.getPage(pageNum);
            const ctx = canvas.getContext("2d");

            const totalRotation = (page.rotate + currentPdfRotation) % 360;
            const unscaledViewport = page.getViewport({ scale: 1, rotation: totalRotation });

            let baseScale = Math.min(availWidth / unscaledViewport.width, availHeight / unscaledViewport.height);
            if (baseScale <= 0 || isNaN(baseScale)) baseScale = 1.0;

            const finalScale = baseScale * currentPdfScale;
            const viewport = page.getViewport({ scale: finalScale, rotation: totalRotation });

            const outputScale = window.devicePixelRatio || 1;
            canvas.width = Math.floor(viewport.width * outputScale);
            canvas.height = Math.floor(viewport.height * outputScale);
            canvas.style.width = Math.floor(viewport.width) + "px";
            canvas.style.height = Math.floor(viewport.height) + "px";

            const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;

            await page.render({
                canvasContext: ctx,
                transform: transform,
                viewport: viewport,
            }).promise;

            // Renderizar capa de texto transparente sobre el canvas para permitir selección y copia
            try {
                const textContent = await page.getTextContent();
                const textLayerDiv = document.createElement("div");
                textLayerDiv.className = "textLayer";
                textLayerDiv.style.width = Math.floor(viewport.width) + "px";
                textLayerDiv.style.height = Math.floor(viewport.height) + "px";
                textLayerDiv.style.setProperty("--scale-factor", viewport.scale);
                pageWrapper.appendChild(textLayerDiv);

                const textLayerTask = pdfjsLib.renderTextLayer({
                    textContentSource: textContent,
                    container: textLayerDiv,
                    viewport: viewport,
                });
                await textLayerTask.promise;
                resaltarHallazgosEnCapaTexto(textLayerDiv, currentPdfDocumento, currentPdfTitulo);
            } catch (textErr) {
                console.warn(`No se pudo renderizar la capa de texto en la página ${pageNum}:`, textErr);
            }

            if (page.cleanup) page.cleanup();
        } catch (err) {
            console.warn(`Error renderizando página ${pageNum}:`, err);
        }
    }

    isRenderingDocument = false;
    actualizarBadgePagina(currentPdfPage);
    iniciarScrollObserver();
}

/**
 * Observa el scroll del contenedor para actualizar el indicador de página activa
 */
export function iniciarScrollObserver() {
    const container = document.getElementById("pdfCanvasContainer");
    if (!container) return;

    if (container._scrollHandler) {
        container.removeEventListener("scroll", container._scrollHandler);
    }

    container._scrollHandler = () => {
        const pages = container.querySelectorAll(".pdf-page-wrapper");
        if (pages.length === 0) return;

        const containerTop = container.scrollTop;
        const containerCenter = containerTop + container.clientHeight / 2;

        let activePage = 1;
        let minDiff = Infinity;

        pages.forEach((page) => {
            const pageNum = parseInt(page.getAttribute("data-page"), 10);
            const pageCenter = page.offsetTop + page.clientHeight / 2;
            const diff = Math.abs(containerCenter - pageCenter);
            if (diff < minDiff) {
                minDiff = diff;
                activePage = pageNum;
            }
        });

        if (activePage !== currentPdfPage) {
            currentPdfPage = activePage;
            actualizarBadgePagina(currentPdfPage);
        }
    };

    container.addEventListener("scroll", container._scrollHandler, { passive: true });
}

/**
 * Actualiza los badges de página, zoom y estado de botones
 */
export function actualizarBadgePagina(pageNum) {
    const pageInfo = document.getElementById("pdfPageInfo");
    if (pageInfo && currentPdfDoc) {
        pageInfo.textContent = `Página ${pageNum} de ${currentPdfDoc.numPages}`;
    }

    const zoomVal = document.getElementById("pdfZoomLevel");
    if (zoomVal) {
        zoomVal.textContent = `${Math.round(currentPdfScale * 100)}%`;
    }

    const btnPrev = document.getElementById("btnPdfPrev");
    const btnNext = document.getElementById("btnPdfNext");
    if (btnPrev) btnPrev.disabled = pageNum <= 1;
    if (btnNext) btnNext.disabled = !currentPdfDoc || pageNum >= currentPdfDoc.numPages;
}

/**
 * Desplaza la vista a una página específica
 */
export function irAPagina(pageNum) {
    if (!currentPdfDoc || pageNum < 1 || pageNum > currentPdfDoc.numPages) return;
    currentPdfPage = pageNum;
    const target = document.getElementById(`pdfPageWrapper_${pageNum}`);
    if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    actualizarBadgePagina(pageNum);
}

function handleEscKey(e) {
    if (e.key === "Escape") {
        cerrarModal();
    }
}

/**
 * Renderiza o remueve el widget flotante de fechas del archivo 5
 */
function renderizarWidgetFechas5(infoFechas5) {
    const modal = document.getElementById("pdfModal");
    if (!modal) return;

    let badge = document.getElementById("pdfFloatingFechasBadge");

    if (!infoFechas5) {
        if (badge) badge.remove();
        return;
    }

    const { servicio, fechas } = infoFechas5;
    const listaFechas = fechas || [];
    const totalFechas = listaFechas.length;
    const indicesDesordenados = obtenerIndicesDesordenados(listaFechas);
    const indicesDuplicados = obtenerIndicesDuplicados(listaFechas);

    if (!badge) {
        badge = document.createElement("div");
        badge.id = "pdfFloatingFechasBadge";
        badge.className = "pdf-floating-fechas-card";
        modal.appendChild(badge);
    }

    const formatearFechaSimple = (f) => {
        const m = String(f).match(/(\d{4})-?(\d{2})-?(\d{2})/);
        return m ? `${m[1]}-${m[2]}-${m[3]}` : f;
    };

    const countClass = totalFechas === 0 ? "has-none" : "";
    const listHTML = totalFechas > 0
        ? listaFechas
              .map((f, i) => {
                  const esDesordenada = indicesDesordenados.has(i);
                  const esDuplicada = indicesDuplicados.has(i);
                  let extraCls = "";
                  let title = "";
                  if (esDesordenada && esDuplicada) {
                      extraCls = " fecha-desordenada fecha-duplicada";
                      title = "⚠️ Fecha duplicada y fuera de orden cronológico";
                  } else if (esDesordenada) {
                      extraCls = " fecha-desordenada";
                      title = "⚠️ Fecha fuera de orden cronológico";
                  } else if (esDuplicada) {
                      extraCls = " fecha-duplicada";
                      title = "⚠️ Fecha duplicada";
                  }
                  return `<span class="pdf-floating-fecha-pill${extraCls}" title="${title}">${formatearFechaSimple(f)}</span>`;
              })
              .join("")
        : `<span class="pdf-floating-empty">Sin fechas registradas en 5</span>`;

    const tituloServicio = servicio ? ` (${servicio})` : "";

    badge.innerHTML = `
        <div class="pdf-floating-header" style="cursor: grab;" title="Arrastrar para mover">
            <div class="pdf-floating-title-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px;"><circle cx="9" cy="5" r="1"></circle><circle cx="9" cy="12" r="1"></circle><circle cx="9" cy="19" r="1"></circle><circle cx="15" cy="5" r="1"></circle><circle cx="15" cy="12" r="1"></circle><circle cx="15" cy="19" r="1"></circle></svg>
                <span class="pdf-floating-title">Fechas en 5${tituloServicio}</span>
            </div>
            <span class="pdf-floating-count ${countClass}">${totalFechas} ${totalFechas === 1 ? "fecha" : "fechas"}</span>
        </div>
        <div class="pdf-floating-fechas-list">
            ${listHTML}
        </div>
    `;

    // Hacer arrastrable
    if (!badge._dragInit) {
        badge._dragInit = true;
        const header = badge.querySelector(".pdf-floating-header");
        let isDragging = false;
        let startX, startY, startLeft, startTop;

        const onMouseDown = (e) => {
            if (e.target.closest("button, a, input, select")) return;
            isDragging = true;
            header.style.cursor = "grabbing";
            const rect = badge.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            startLeft = rect.left;
            startTop = rect.top;

            // Fijar posiciones exactas en px
            badge.style.position = "fixed";
            badge.style.left = `${startLeft}px`;
            badge.style.top = `${startTop}px`;
            badge.style.right = "auto";
            badge.style.margin = "0";

            document.addEventListener("mousemove", onMouseMove);
            document.addEventListener("mouseup", onMouseUp);
            e.preventDefault();
        };

        const onMouseMove = (e) => {
            if (!isDragging) return;
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            const maxX = window.innerWidth - badge.offsetWidth - 10;
            const maxY = window.innerHeight - badge.offsetHeight - 10;
            const newLeft = Math.min(Math.max(10, startLeft + deltaX), Math.max(10, maxX));
            const newTop = Math.min(Math.max(10, startTop + deltaY), Math.max(10, maxY));
            badge.style.left = `${newLeft}px`;
            badge.style.top = `${newTop}px`;
        };

        const onMouseUp = () => {
            isDragging = false;
            if (header) header.style.cursor = "grab";
            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener("mouseup", onMouseUp);
        };

        if (header) {
            header.addEventListener("mousedown", onMouseDown);
        }
    }
}

/**
 * Abre el modal y carga el PDF indicado
 */
let currentPdfDocumento = null;
let contadorFechasPDF = 0;
let fechasDetectadasEls = [];
let indiceFechaActualPDF = -1;

function actualizarNavFechasPDF() {
    const titleEl = document.getElementById("pdfModalTitle");
    if (!titleEl) return;
    let nav = document.getElementById("pdfFechaNav");
    if (fechasDetectadasEls.length === 0) {
        if (nav) nav.remove();
        return;
    }
    if (!nav) {
        nav = document.createElement("span");
        nav.id = "pdfFechaNav";
        nav.className = "pdf-fecha-nav";
        titleEl.insertAdjacentElement("afterend", nav);
    }
    const actual = indiceFechaActualPDF >= 0 ? indiceFechaActualPDF + 1 : 0;
    nav.innerHTML = `<button type="button" onclick="navegarFechaPDF(-1)" title="Fecha anterior">◀</button><span>${actual}/${fechasDetectadasEls.length}</span><button type="button" onclick="navegarFechaPDF(1)" title="Siguiente fecha">▶</button>`;
}

window.navegarFechaPDF = function (delta) {
    if (fechasDetectadasEls.length === 0) return;
    if (indiceFechaActualPDF < 0) {
        indiceFechaActualPDF = delta > 0 ? 0 : fechasDetectadasEls.length - 1;
    } else {
        indiceFechaActualPDF = (indiceFechaActualPDF + delta + fechasDetectadasEls.length) % fechasDetectadasEls.length;
    }
    const el = fechasDetectadasEls[indiceFechaActualPDF];
    const container = document.getElementById("pdfCanvasContainer");
    if (el && container) {
        const elRect = el.getBoundingClientRect();
        const contRect = container.getBoundingClientRect();
        const targetTop = container.scrollTop + (elRect.top - contRect.top) - (contRect.height / 2) + (elRect.height / 2);
        container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    }
    actualizarNavFechasPDF();
};

/**
 * Resalta de forma sutil (azul) fechas, número de documento y frases clave en la capa de texto del PDF.
 */
function resaltarHallazgosEnCapaTexto(textLayerDiv, nroDocumento, tituloArchivo = "") {
    if (!textLayerDiv) return;
    const matchNum = (tituloArchivo || "").trim().match(/^([23456])(?:\s+([a-z0-9]+))?/i);
    const numSoporte = matchNum ? matchNum[1] : null;
    const servicioArchivo = matchNum && matchNum[2] ? matchNum[2].toUpperCase() : null;
    const resaltarFechas = !["2", "3", "4"].includes(numSoporte);

    const regexFecha = /\b(?:\d{4}[\/-]\d{1,2}[\/-]\d{1,2}|\d{1,2}[\/-]\d{1,2}[\/-]\d{4})\b/;
    const docLimpio = nroDocumento ? String(nroDocumento).replace(/\D/g, "") : "";

    const frasesPorServicio = {
        VM: ["evolución médica", "evolucion medica", "atención domiciliaria", "atencion domiciliaria", "medicina general"],
        VMRJ: ["evolución médica", "evolucion medica", "atención domiciliaria", "atencion domiciliaria", "medicina general"],
        TF: ["terapia f"],
        TR: ["terapia respiratoria"],
        TRS: ["terapia respiratoria", "succión", "succion"],
        SUCCION: ["terapia respiratoria", "succión", "succion"],
        TO: ["terapia ocupacional"],
        FON: ["fonoaudiolog"],
        PSI: ["psicolog"],
        TS: ["trabajo social"],
        NUT: ["nutrición", "nutricion"],
        VENF: ["enfermer"],
        ENF: ["enfermer", "turno por auxiliar"],
        APL: ["aplicación", "aplicacion", "medicamento"],
        CUI: ["cuidador"],
    };

    const obtenerFrasesServicio = (srv) => {
        if (!srv) return [];
        if (frasesPorServicio[srv]) return frasesPorServicio[srv];
        if (srv.startsWith("ENF")) return frasesPorServicio.ENF;
        if (srv.startsWith("CUI")) return frasesPorServicio.CUI;
        return [];
    };

    let frasesActivas = [];
    if (numSoporte === "3") {
        frasesActivas = ["nueva eps", "activo"];
    } else if (numSoporte === "2") {
        frasesActivas = ["nueva eps", ...obtenerFrasesServicio(servicioArchivo)];
    } else if (numSoporte === "4") {
        frasesActivas = ["nueva eps", "registro de", "registros asistenciales", ...obtenerFrasesServicio(servicioArchivo)];
    } else {
        const baseClinica = ["nueva eps", "registro de", "registros asistenciales", "historia cl"];
        const frasesSrv = servicioArchivo
            ? obtenerFrasesServicio(servicioArchivo)
            : Object.values(frasesPorServicio).flat();
        frasesActivas = [...new Set([...baseClinica, ...frasesSrv])];
    }

    const spans = Array.from(textLayerDiv.querySelectorAll("span"));
    const regexFechaGlobal = new RegExp(regexFecha.source, "g");
    const ignorarTexto = (lower) =>
        lower.includes("http") ||
        lower.includes(".asp") ||
        lower.includes("34.238.") ||
        lower.includes("hf_fecha") ||
        lower.includes("impresión hecha por") ||
        lower.includes("impresion hecha por");

    for (let i = 0; i < spans.length; i++) {
        const span = spans[i];
        const texto = (span.textContent || "").trim();
        if (!texto) continue;
        const lower = texto.toLowerCase();

        // Ignorar encabezados/pies de impresión y URLs del navegador
        if (ignorarTexto(lower)) continue;

        let cantFechas = 0;
        if (resaltarFechas) {
            const matchesEnSpan = texto.match(regexFechaGlobal) || [];
            cantFechas = matchesEnSpan.length;

            // Si no hubo match completo, verificar si la fecha quedó partida con el span siguiente
            if (cantFechas === 0 && i + 1 < spans.length) {
                const nextTexto = (spans[i + 1].textContent || "").trim();
                if (nextTexto && !ignorarTexto(nextTexto.toLowerCase())) {
                    const combinado = `${texto}${nextTexto}`;
                    const combinadoEsp = `${texto} ${nextTexto}`;
                    if (regexFecha.test(combinado) && !regexFecha.test(nextTexto)) {
                        cantFechas = 1;
                    } else if (regexFecha.test(combinadoEsp) && !regexFecha.test(nextTexto)) {
                        cantFechas = 1;
                    }
                }
            }
        }

        const esFecha = cantFechas > 0;
        const esDoc = docLimpio.length >= 4 && texto.replace(/[.\s]/g, "").includes(docLimpio);
        const esFrase = frasesActivas.some((f) => lower.includes(f));

        if (esFecha || esDoc || esFrase) {
            const escapeHTML = (str) =>
                str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            const escaparRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const partesRegex = [];
            if (esFecha) {
                partesRegex.push(regexFecha.source);
            }
            if (esDoc) {
                // Permitir puntos o espacios opcionales entre dígitos del documento
                partesRegex.push(docLimpio.split("").join("[.\\s]*"));
            }
            if (esFrase) {
                frasesActivas.forEach((f) => {
                    if (lower.includes(f)) partesRegex.push(escaparRegex(f));
                });
            }

            const regexResaltado = new RegExp(`(${partesRegex.join("|")})`, "gi");
            const rawText = span.textContent || "";
            const fragmentos = rawText.split(regexResaltado);

            if (fragmentos.length > 1) {
                span.innerHTML = fragmentos
                    .map((frag, idx) =>
                        idx % 2 === 1
                            ? `<span class="pdf-highlight-subtle">${escapeHTML(frag)}</span>`
                            : escapeHTML(frag)
                    )
                    .join("");
            } else {
                // Caso de fecha partida entre dos spans: resaltar el span completo
                span.classList.add("pdf-highlight-subtle");
            }

            if (esFecha) {
                const highlights = span.querySelectorAll(".pdf-highlight-subtle");
                for (let k = 0; k < cantFechas; k++) {
                    contadorFechasPDF += 1;
                    const badge = document.createElement("span");
                    badge.className = "pdf-fecha-num";
                    badge.textContent = String(contadorFechasPDF);
                    const targetHost = highlights[k] || highlights[0] || span;
                    targetHost.appendChild(badge);
                    fechasDetectadasEls.push(span);
                }
            }
        }
    }
    actualizarNavFechasPDF();
}

export async function abrirPDFModal(url, titulo, anchorEl, seleccionarFilaCallback, infoFechas5 = null) {
    const modal = document.getElementById("pdfModal");
    const tituloElement = document.getElementById("pdfModalTitle");
    if (tituloElement) tituloElement.textContent = titulo;
    if (modal) modal.style.display = "flex";

    currentPdfDocumento = anchorEl?.closest("tr")?.getAttribute("data-documento") || null;
    currentPdfTitulo = titulo || "";

    if (anchorEl && typeof seleccionarFilaCallback === "function") {
        const fila = anchorEl.closest("tr");
        seleccionarFilaCallback(fila);
    }

    // Gestionar widget flotante de fechas del 5 al abrir un archivo 4
    renderizarWidgetFechas5(infoFechas5);

    currentPdfPage = 1;
    currentPdfScale = 1.0;
    currentPdfRotation = 0;
    contadorFechasPDF = 0;
    fechasDetectadasEls = [];
    indiceFechaActualPDF = -1;
    actualizarNavFechasPDF();

    const pageInfo = document.getElementById("pdfPageInfo");
    if (pageInfo) pageInfo.textContent = "Cargando...";

    const container = document.getElementById("pdfCanvasContainer");
    if (container) container.scrollTop = 0;

    try {
        if (currentPdfDoc) {
            try { currentPdfDoc.destroy(); } catch (_) {}
            currentPdfDoc = null;
        }

        const loadingTask = pdfjsLib.getDocument({ url: url });
        currentPdfDoc = await loadingTask.promise;
        await renderizarDocumentoPDF();
        extraerYMostrarTexto(currentPdfDoc);
    } catch (error) {
        console.error("Error abriendo PDF en modal:", error);
        if (pageInfo) pageInfo.textContent = "Error al abrir";
    }
}

/**
 * Cierra el modal de PDF y libera memoria
 */
export function cerrarModal() {
    const modal = document.getElementById("pdfModal");
    if (modal) modal.style.display = "none";
    ocultarTextoExtraido();

    // Remover badge flotante de fechas al cerrar
    const badge = document.getElementById("pdfFloatingFechasBadge");
    if (badge) badge.remove();

    if (currentPdfDoc) {
        try {
            currentPdfDoc.destroy();
        } catch (_) {}
        currentPdfDoc = null;
    }

    const pagesContainer = document.getElementById("pdfPagesContainer");
    if (pagesContainer) {
        pagesContainer.innerHTML = "";
    }
}

/**
 * Inicializa los event listeners de zoom, rotación y paginación
 */
export function inicializarControlesPDF() {
    const btnPrev = document.getElementById("btnPdfPrev");
    const btnNext = document.getElementById("btnPdfNext");
    const btnZoomIn = document.getElementById("btnPdfZoomIn");
    const btnZoomOut = document.getElementById("btnPdfZoomOut");
    const btnFit = document.getElementById("btnPdfFit");
    const btnRotate = document.getElementById("btnPdfRotate");

    if (btnPrev && !btnPrev._bound) {
        btnPrev._bound = true;
        btnPrev.addEventListener("click", () => {
            if (currentPdfPage > 1) {
                irAPagina(currentPdfPage - 1);
            }
        });
    }

    if (btnNext && !btnNext._bound) {
        btnNext._bound = true;
        btnNext.addEventListener("click", () => {
            if (currentPdfDoc && currentPdfPage < currentPdfDoc.numPages) {
                irAPagina(currentPdfPage + 1);
            }
        });
    }

    if (btnZoomIn && !btnZoomIn._bound) {
        btnZoomIn._bound = true;
        btnZoomIn.addEventListener("click", () => {
            currentPdfScale = Math.min(currentPdfScale + 0.25, 3.0);
            renderizarDocumentoPDF();
        });
    }

    if (btnZoomOut && !btnZoomOut._bound) {
        btnZoomOut._bound = true;
        btnZoomOut.addEventListener("click", () => {
            currentPdfScale = Math.max(currentPdfScale - 0.25, 0.5);
            renderizarDocumentoPDF();
        });
    }

    if (btnFit && !btnFit._bound) {
        btnFit._bound = true;
        btnFit.addEventListener("click", () => {
            currentPdfScale = 1.0;
            currentPdfRotation = 0;
            renderizarDocumentoPDF();
        });
    }

    if (btnRotate && !btnRotate._bound) {
        btnRotate._bound = true;
        btnRotate.addEventListener("click", () => {
            currentPdfRotation = (currentPdfRotation + 90) % 360;
            renderizarDocumentoPDF();
        });
    }

    const btnToggleTexto = document.getElementById("btnPdfToggleTexto");
    if (btnToggleTexto && !btnToggleTexto._bound) {
        btnToggleTexto._bound = true;
        btnToggleTexto.addEventListener("click", () => {
            mostrandoTexto = !mostrandoTexto;
            const txtContainer = document.getElementById("pdfTextoContainer");
            const pagesContainer = document.getElementById("pdfPagesContainer");
            const searchInput = document.getElementById("pdfTextoBuscarInput");
            if (txtContainer && pagesContainer) {
                if (mostrandoTexto) {
                    txtContainer.classList.remove("oculto");
                    pagesContainer.classList.add("oculto");
                    btnToggleTexto.classList.add("active");
                    if (searchInput) {
                        setTimeout(() => searchInput.focus(), 80);
                    }
                } else {
                    txtContainer.classList.add("oculto");
                    pagesContainer.classList.remove("oculto");
                    btnToggleTexto.classList.remove("active");
                }
            }
        });
    }

    // Buscador interactivo en texto extraído
    const searchInput = document.getElementById("pdfTextoBuscarInput");
    const searchCount = document.getElementById("pdfTextoBuscarCoincidencias");
    const btnClearSearch = document.getElementById("pdfTextoBuscarLimpiar");
    const btnPrevSearch = document.getElementById("btnPdfTextoPrev");
    const btnNextSearch = document.getElementById("btnPdfTextoNext");

    if (searchInput && !searchInput._bound) {
        searchInput._bound = true;
        const ejecutarBusqueda = () => {
            const query = (searchInput.value || "").trim();
            if (btnClearSearch) {
                if (query.length > 0) btnClearSearch.classList.remove("oculto");
                else btnClearSearch.classList.add("oculto");
            }
            resaltarTextoExtraido(query);
        };

        searchInput.addEventListener("input", ejecutarBusqueda);
        searchInput.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                searchInput.value = "";
                ejecutarBusqueda();
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (e.shiftKey) {
                    navegarCoincidenciaTexto(-1);
                } else {
                    navegarCoincidenciaTexto(1);
                }
            }
        });
    }

    if (btnPrevSearch && !btnPrevSearch._bound) {
        btnPrevSearch._bound = true;
        btnPrevSearch.addEventListener("click", () => {
            navegarCoincidenciaTexto(-1);
        });
    }

    if (btnNextSearch && !btnNextSearch._bound) {
        btnNextSearch._bound = true;
        btnNextSearch.addEventListener("click", () => {
            navegarCoincidenciaTexto(1);
        });
    }

    if (btnClearSearch && !btnClearSearch._bound) {
        btnClearSearch._bound = true;
        btnClearSearch.addEventListener("click", () => {
            if (searchInput) {
                searchInput.value = "";
                searchInput.focus();
                if (btnClearSearch) btnClearSearch.classList.add("oculto");
                resaltarTextoExtraido("");
            }
        });
    }

    const btnCopiarTexto = document.getElementById("btnCopiarTextoExtraido");
    if (btnCopiarTexto && !btnCopiarTexto._bound) {
        btnCopiarTexto._bound = true;
        btnCopiarTexto.addEventListener("click", () => {
            if (currentPdfTexto) {
                navigator.clipboard.writeText(currentPdfTexto).then(() => {
                    const original = btnCopiarTexto.textContent;
                    btnCopiarTexto.textContent = "✔ Copiado!";
                    setTimeout(() => { btnCopiarTexto.textContent = original; }, 2000);
                });
            }
        });
    }

    // Cerrar modal al hacer clic fuera del contenido
    const modal = document.getElementById("pdfModal");
    if (modal && !modal._boundClose) {
        modal._boundClose = true;
        modal.addEventListener("click", (event) => {
            if (event.target === modal) {
                cerrarModal();
            }
        });
    }
}

async function extraerYMostrarTexto(pdf) {
    currentPdfTexto = "";
    const pre = document.getElementById("pdfTextoExtraidoPre");
    const searchInput = document.getElementById("pdfTextoBuscarInput");
    const searchCount = document.getElementById("pdfTextoBuscarCoincidencias");
    const btnClear = document.getElementById("pdfTextoBuscarLimpiar");
    if (searchInput) searchInput.value = "";
    if (searchCount) searchCount.textContent = "";
    if (btnClear) btnClear.classList.add("oculto");

    if (!pre) return;
    pre.textContent = "Extrayendo texto del documento...";
    try {
        let textoTotal = "";
        for (let p = 1; p <= pdf.numPages; p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            const textoPag = content.items.map((it) => it.str).join(" ").trim();
            textoTotal += `=== PAGINA ${p} ===\n${textoPag}\n\n`;
            if (page.cleanup) page.cleanup();
        }
        currentPdfTexto = textoTotal.trim();
        pre.textContent = currentPdfTexto || "(No se detectó texto seleccionable o vectorial en este PDF)";
    } catch (err) {
        pre.textContent = "Error extrayendo texto: " + err.message;
    }
}

let coincidenciaActualIdx = -1;
let totalCoincidencias = 0;

function navegarCoincidenciaTexto(direccion = 1) {
    const pre = document.getElementById("pdfTextoExtraidoPre");
    const countEl = document.getElementById("pdfTextoBuscarCoincidencias");
    if (!pre) return;

    const marcas = pre.querySelectorAll(".pdf-text-highlight");
    if (!marcas || marcas.length === 0) return;

    totalCoincidencias = marcas.length;

    // Remover clase de coincidencia activa anterior
    if (coincidenciaActualIdx >= 0 && coincidenciaActualIdx < marcas.length) {
        marcas[coincidenciaActualIdx].classList.remove("active-highlight");
    }

    if (coincidenciaActualIdx === -1) {
        coincidenciaActualIdx = direccion > 0 ? 0 : marcas.length - 1;
    } else {
        coincidenciaActualIdx += direccion;
        if (coincidenciaActualIdx >= marcas.length) coincidenciaActualIdx = 0;
        if (coincidenciaActualIdx < 0) coincidenciaActualIdx = marcas.length - 1;
    }

    const marcaActual = marcas[coincidenciaActualIdx];
    if (marcaActual) {
        marcaActual.classList.add("active-highlight");
        marcaActual.scrollIntoView({ block: "center", behavior: "smooth" });
        if (countEl) {
            countEl.textContent = `${coincidenciaActualIdx + 1}/${totalCoincidencias}`;
        }
    }
}

function resaltarTextoExtraido(query) {
    const pre = document.getElementById("pdfTextoExtraidoPre");
    const countEl = document.getElementById("pdfTextoBuscarCoincidencias");
    const navBtns = document.getElementById("pdfTextoNavBtns");
    coincidenciaActualIdx = -1;
    totalCoincidencias = 0;

    if (!pre) return;

    if (!query) {
        pre.textContent = currentPdfTexto || "";
        if (countEl) countEl.textContent = "";
        if (navBtns) navBtns.classList.add("oculto");
        return;
    }

    if (!currentPdfTexto) {
        if (countEl) countEl.textContent = "0";
        if (navBtns) navBtns.classList.add("oculto");
        return;
    }

    // Escapar caracteres para RegExp y para HTML
    const escapeHTML = (str) =>
        str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const escapedRegex = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escapedRegex})`, "gi");

    let matchesCount = 0;
    const partes = currentPdfTexto.split(regex);
    const htmlPartes = partes.map((parte) => {
        if (parte.toLowerCase() === query.toLowerCase()) {
            matchesCount++;
            return `<mark class="pdf-text-highlight">${escapeHTML(parte)}</mark>`;
        }
        return escapeHTML(parte);
    });

    pre.innerHTML = htmlPartes.join("");
    totalCoincidencias = matchesCount;

    if (matchesCount > 0) {
        if (navBtns) navBtns.classList.remove("oculto");
        navegarCoincidenciaTexto(1);
    } else {
        if (countEl) countEl.textContent = "0";
        if (navBtns) navBtns.classList.add("oculto");
    }
}

function ocultarTextoExtraido() {
    mostrandoTexto = false;
    coincidenciaActualIdx = -1;
    totalCoincidencias = 0;
    const txtContainer = document.getElementById("pdfTextoContainer");
    const pagesContainer = document.getElementById("pdfPagesContainer");
    const btnToggle = document.getElementById("btnPdfToggleTexto");
    const searchInput = document.getElementById("pdfTextoBuscarInput");
    const searchCount = document.getElementById("pdfTextoBuscarCoincidencias");
    const btnClear = document.getElementById("pdfTextoBuscarLimpiar");
    const navBtns = document.getElementById("pdfTextoNavBtns");

    if (searchInput) searchInput.value = "";
    if (searchCount) searchCount.textContent = "";
    if (btnClear) btnClear.classList.add("oculto");
    if (navBtns) navBtns.classList.add("oculto");

    if (txtContainer) txtContainer.classList.add("oculto");
    if (pagesContainer) pagesContainer.classList.remove("oculto");
    if (btnToggle) btnToggle.classList.remove("active");
}
