import * as XLSX from "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
import { obtenerErroresVisibles } from "../ui/filterManager.js";
import { mostrarToastCopia } from "../utils/clipboardUtils.js";

/**
 * Carga dinámica de la librería XLSX con CDN de fallback si no está cargada
 */
export async function cargarXLSX() {
    if (window.XLSX) return true;
    const urls = [
        "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
        "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    ];
    for (const url of urls) {
        try {
            await new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = url;
                script.onload = resolve;
                script.onerror = reject;
                document.head.appendChild(script);
            });
            if (window.XLSX) return true;
        } catch (e) {
            console.warn("Falló cargar XLSX desde", url, e);
        }
    }
    return false;
}

function determinarEstadoFilaPaquete(r, servicio) {
    const erroresServicio = r.erroresPorServicio?.[servicio] || [];
    const alertasServicio = r.alertasPorServicio?.[servicio] || [];
    return erroresServicio.length > 0
        ? "con-errores"
        : alertasServicio.length > 0
          ? "con-alertas"
          : "sin-errores";
}

function determinarEstadoFilaEvento(r) {
    const errores = [...(r.errores || [])];
    if (r.servicios?.has("General") && r.erroresPorServicio?.["General"]) {
        errores.push(...r.erroresPorServicio["General"]);
    }
    const tieneAlertas = Object.values(r.alertasPorServicio || {}).some(
        (arr) => arr.length > 0,
    );
    if (errores.length > 0) return "con-errores";
    if (tieneAlertas) return "con-alertas";
    return "sin-errores";
}

/**
 * Exporta el archivo XLSX de resultados de validación general
 */
export function exportarXLSX(resultados) {
    const modalProgreso = document.getElementById("modalProgresoBajada");
    const progresoFill = document.getElementById("progresoFillBajada");
    const progresoPorcentaje = document.getElementById(
        "progresoPorcentajeBajada",
    );
    const progresoTexto = document.getElementById("progresoTextoBajada");

    if (modalProgreso) modalProgreso.classList.remove("oculto");

    setTimeout(() => {
        try {
            const filas = [];
            filas.push([
                "Carpeta",
                "Tipo",
                "Servicio",
                "Estado",
                "Autorizaciones",
                "Evoluciones",
                "Archivos",
                "Errores",
                "Alertas",
                "Exitos",
            ]);

            if (progresoTexto) progresoTexto.textContent = "Recopilando datos...";
            if (progresoFill) progresoFill.style.width = "10%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "10%";

            const carpetas = Object.keys(resultados);
            const totalProcesos = carpetas.length;
            let procesoActual = 0;

            carpetas.forEach((carpeta) => {
                const r = resultados[carpeta];
                if (r.tipoValidacion === "paquete") {
                    const servicios = [...(r.servicios || [])];
                    servicios.forEach((s) => {
                        if (s === "General") return;
                        const estado = determinarEstadoFilaPaquete(r, s);
                        const numAuto = r.numerosPorServicio?.[s] ?? "";
                        const evo = (r.fechasPorServicio?.[s] || []).length;
                        const archivos = Object.entries(
                            r.pdfsPorServicio?.[s] || {},
                        )
                            .map(([k, v]) => `${k}:${v}`)
                            .join(" ");
                        const errores = (r.erroresPorServicio?.[s] || []).join(
                            " | ",
                        );
                        const alertas = (r.alertasPorServicio?.[s] || []).join(
                            " | ",
                        );
                        const exitos = (r.exitosPorServicio?.[s] || []).join(
                            " | ",
                        );
                        filas.push([
                            carpeta,
                            r.tipoPaquete || r.tipo || "Paquete",
                            s,
                            estado,
                            numAuto,
                            evo,
                            archivos,
                            errores,
                            alertas,
                            exitos,
                        ]);
                    });
                } else {
                    const estado = determinarEstadoFilaEvento(r);
                    const errores = [...(r.errores || [])];
                    if (
                        r.servicios?.has("General") &&
                        r.erroresPorServicio?.["General"]
                    ) {
                        errores.push(...r.erroresPorServicio["General"]);
                    }
                    filas.push([
                        carpeta,
                        r.tipo || "Evento",
                        "—",
                        estado,
                        r.numeroFomag ?? "",
                        r.fechas?.length ?? 0,
                        Object.entries(r.pdfs || {})
                            .map(([k, v]) => `${k}:${v}`)
                            .join(" "),
                        errores.join(" | "),
                        Object.values(r.alertasPorServicio || {})
                            .flat()
                            .join(" | "),
                        "",
                    ]);
                }

                procesoActual++;
                const porcentaje = Math.round(
                    10 + (procesoActual / totalProcesos) * 40,
                );
                if (progresoFill) progresoFill.style.width = porcentaje + "%";
                if (progresoPorcentaje) progresoPorcentaje.textContent = porcentaje + "%";
                if (progresoTexto) progresoTexto.textContent = `Procesando carpeta ${procesoActual}/${totalProcesos}...`;
            });

            if (progresoTexto) progresoTexto.textContent = "Formateando hoja de cálculo...";
            if (progresoFill) progresoFill.style.width = "60%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "60%";

            const ws = XLSX.utils.aoa_to_sheet(filas);
            const colWidths = [20, 25, 20, 16, 16, 16, 24, 34, 34, 20];
            ws["!cols"] = colWidths.map((w) => ({ wch: w }));
            ws["!freeze"] = { xSplit: 0, ySplit: 1, topLeftCell: "A2" };

            const headerStyle = {
                fill: { patternType: "solid", fgColor: { rgb: "0F172A" } },
                font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
                alignment: {
                    horizontal: "center",
                    vertical: "center",
                    wrapText: true,
                },
                border: {
                    top: { style: "thin", color: { rgb: "1F2937" } },
                    bottom: { style: "thin", color: { rgb: "1F2937" } },
                    left: { style: "thin", color: { rgb: "1F2937" } },
                    right: { style: "thin", color: { rgb: "1F2937" } },
                },
            };

            const baseDataStyle = {
                fill: { patternType: "solid", fgColor: { rgb: "FFFFFF" } },
                font: { color: { rgb: "0F172A" }, sz: 11 },
                alignment: {
                    horizontal: "left",
                    vertical: "top",
                    wrapText: true,
                },
                border: {
                    top: { style: "thin", color: { rgb: "E5E7EB" } },
                    bottom: { style: "thin", color: { rgb: "E5E7EB" } },
                    left: { style: "thin", color: { rgb: "E5E7EB" } },
                    right: { style: "thin", color: { rgb: "E5E7EB" } },
                },
            };

            const estadoFill = {
                "sin-errores": { patternType: "solid", fgColor: { rgb: "E6F4EA" } },
                "con-alertas": { patternType: "solid", fgColor: { rgb: "FFF7D6" } },
                "con-errores": { patternType: "solid", fgColor: { rgb: "FDE2E1" } },
            };

            for (let r = 0; r < filas.length; r++) {
                for (let c = 0; c < filas[r].length; c++) {
                    const cellRef = XLSX.utils.encode_cell({ r, c });
                    if (!ws[cellRef]) ws[cellRef] = { t: "s", v: "" };

                    if (r === 0) {
                        ws[cellRef].s = headerStyle;
                    } else {
                        const style = { ...baseDataStyle };
                        const estado = filas[r][3];
                        if (estadoFill[estado]) {
                            style.fill = estadoFill[estado];
                        }
                        if (c === 4 || c === 5) {
                            style.alignment = {
                                horizontal: "center",
                                vertical: "center",
                            };
                        }
                        ws[cellRef].s = style;
                    }
                }
            }

            if (progresoTexto) progresoTexto.textContent = "Generando archivo...";
            if (progresoFill) progresoFill.style.width = "85%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "85%";

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Validación");

            if (progresoTexto) progresoTexto.textContent = "¡Descargando!";
            if (progresoFill) progresoFill.style.width = "95%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "95%";

            const timestamp = new Date()
                .toISOString()
                .slice(0, 19)
                .replace(/[:T]/g, "-");
            XLSX.writeFile(wb, `validacion-${timestamp}.xlsx`);

            setTimeout(() => {
                if (progresoTexto) progresoTexto.textContent = "¡Archivo descargado!";
                if (progresoFill) progresoFill.style.width = "100%";
                if (progresoPorcentaje) progresoPorcentaje.textContent = "100%";

                setTimeout(() => {
                    if (modalProgreso) modalProgreso.classList.add("oculto");
                }, 800);
            }, 300);
        } catch (error) {
            console.error("Error al exportar XLSX:", error);
            if (progresoTexto) {
                progresoTexto.textContent = `❌ Error al generar el archivo: ${error?.message || error}`;
            }
            if (progresoPorcentaje) progresoPorcentaje.textContent = "0%";
            if (progresoFill) progresoFill.style.width = "0%";
            setTimeout(() => {
                if (modalProgreso) modalProgreso.classList.add("oculto");
            }, 2400);
        }
    }, 100);
}

/**
 * Exporta un resumen de errores agrupados por tipo y sus carpetas
 */
export function exportarResumenErroresXLSX(
    erroresPorTipo,
    detallePorTipo,
    carpetasPorTipo
) {
    const modalProgreso = document.getElementById("modalProgresoBajada");
    const progresoFill = document.getElementById("progresoFillBajada");
    const progresoPorcentaje = document.getElementById(
        "progresoPorcentajeBajada"
    );
    const progresoTexto = document.getElementById("progresoTextoBajada");

    if (modalProgreso) modalProgreso.classList.remove("oculto");
    if (progresoTexto) progresoTexto.textContent = "Generando resumen de errores...";
    if (progresoFill) progresoFill.style.width = "20%";
    if (progresoPorcentaje) progresoPorcentaje.textContent = "20%";

    setTimeout(() => {
        try {
            const data = [];
            data.push([
                "Tipo de Error",
                "Detalle",
                "Cantidad",
                "Carpetas (Documentos)",
            ]);

            const tipos = Object.keys(erroresPorTipo).sort(
                (a, b) => erroresPorTipo[b] - erroresPorTipo[a]
            );

            tipos.forEach((tipo) => {
                const detalle = detallePorTipo[tipo] || "";
                const cantidad = erroresPorTipo[tipo];
                const carpetas = Array.from(carpetasPorTipo[tipo] || []).join(
                    ", "
                );
                data.push([tipo, detalle, cantidad, carpetas]);
            });

            const ws = XLSX.utils.aoa_to_sheet(data);
            ws["!cols"] = [
                { wch: 40 },
                { wch: 50 },
                { wch: 10 },
                { wch: 80 },
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Resumen de Errores");

            const timestamp = new Date().toISOString().slice(0, 10);
            XLSX.writeFile(wb, `Resumen_Errores_${timestamp}.xlsx`);

            if (progresoFill) progresoFill.style.width = "100%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "100%";
            if (progresoTexto) progresoTexto.textContent = "¡Resumen descargado!";

            setTimeout(() => {
                if (modalProgreso) modalProgreso.classList.add("oculto");
            }, 1000);
        } catch (error) {
            console.error("Error al exportar resumen de errores:", error);
            alert("Error al generar el Excel de errores: " + error.message);
            if (modalProgreso) modalProgreso.classList.add("oculto");
        }
    }, 100);
}

/**
 * Exporta la matriz oficial de eventos FOMAG
 */
export function exportarFomagEvento(resultados) {
    const modalProgreso = document.getElementById("modalProgresoBajada");
    const progresoFill = document.getElementById("progresoFillBajada");
    const progresoPorcentaje = document.getElementById(
        "progresoPorcentajeBajada"
    );
    const progresoTexto = document.getElementById("progresoTextoBajada");

    if (modalProgreso) modalProgreso.classList.remove("oculto");

    setTimeout(() => {
        try {
            const columnas = [
                { header: "Número De Documento Del Paciente", key: "carpeta" },
                { header: "Eve. Médica General 2 ", service: "VM" },
                { header: "Eve. Enfermería Profesional 3 ", service: "ENF" },
                { header: "Eve. Nutrición", service: "NUT" },
                { header: "Eve. Fonoaudiología 5 ", service: "FON" },
                { header: "Eve. Terapia Física 6 ", service: "TF" },
                { header: "Eve. Terapia Respiratoria 7 ", service: "TR" },
                {
                    header: "Eve. Terapia Respiratoria Succión 8 ",
                    service: "TRS",
                },
                { header: "Eve. Terapia Ocupacional 9 ", service: "TO" },
                { header: "Eve. Trabajo Social 10 ", service: "TS" },
                { header: "Eve. Psicología 11 ", service: "PSI" },
                {
                    header: "Eve. Turno Enfermería 6 Horas 12 ",
                    service: "ENF6",
                },
                {
                    header: "Eve. Turno Enfermería 8 Horas 13 ",
                    service: "ENF8",
                },
                {
                    header: "Eve. Turno Enfermería 12 Horas 14 ",
                    service: "ENF12",
                },
                {
                    header: "Eve. Aplicación Medicamento 1 Dosis 15 ",
                    service: "MED1",
                },
                {
                    header: "Eve. Aplicación Medicamento 2 Dosis 16 ",
                    service: "MED2",
                },
                {
                    header: "Eve. Aplicación Medicamento 3 Dosis 17 ",
                    service: "MED3",
                },
                {
                    header: "Eve. Aplicación Medicamento 4 Dosis 18 ",
                    service: "MED4",
                },
                { header: "Eve. Medicina Especial 19 ", service: "ESP" },
            ];

            const filas = [];
            filas.push(columnas.map((c) => c.header));

            if (progresoTexto) progresoTexto.textContent = "Recopilando datos Fomag...";
            if (progresoFill) progresoFill.style.width = "10%";

            const carpetas = Object.keys(resultados);
            carpetas.forEach((carpeta) => {
                const r = resultados[carpeta];
                const row = [];
                columnas.forEach((col, index) => {
                    if (index === 0) {
                        row.push(carpeta);
                    } else {
                        const servicio = col.service;
                        const fechas = r.fechasPorServicio?.[servicio] || [];
                        const count = [...new Set(fechas)].length;
                        row.push(count > 0 ? count : "");
                    }
                });
                filas.push(row);
            });

            if (progresoTexto) progresoTexto.textContent = "Generando Excel...";
            if (progresoFill) progresoFill.style.width = "60%";

            const ws = XLSX.utils.aoa_to_sheet(filas);

            const headerStyle = {
                fill: { patternType: "solid", fgColor: { rgb: "E7E7E7" } },
                font: { bold: true, color: { rgb: "000000" }, sz: 12 },
                alignment: {
                    horizontal: "center",
                    vertical: "bottom",
                    textRotation: 90,
                    wrapText: true,
                },
                border: {
                    top: { style: "thin", color: { rgb: "000000" } },
                    bottom: { style: "thin", color: { rgb: "000000" } },
                    left: { style: "thin", color: { rgb: "000000" } },
                    right: { style: "thin", color: { rgb: "000000" } },
                },
            };

            const colAStyle = {
                fill: { patternType: "solid", fgColor: { rgb: "E7E7E7" } },
                font: { bold: true, color: { rgb: "000000" }, sz: 11 },
                alignment: { horizontal: "left", vertical: "center" },
                border: {
                    top: { style: "thin", color: { rgb: "000000" } },
                    bottom: { style: "thin", color: { rgb: "000000" } },
                    left: { style: "thin", color: { rgb: "000000" } },
                    right: { style: "thin", color: { rgb: "000000" } },
                },
            };

            const dataStyle = {
                alignment: { horizontal: "center", vertical: "center" },
                border: {
                    top: { style: "thin", color: { rgb: "CCCCCC" } },
                    bottom: { style: "thin", color: { rgb: "CCCCCC" } },
                    left: { style: "thin", color: { rgb: "CCCCCC" } },
                    right: { style: "thin", color: { rgb: "CCCCCC" } },
                },
            };

            const dataStyleFilled = {
                fill: { patternType: "solid", fgColor: { rgb: "00FF00" } },
                alignment: { horizontal: "center", vertical: "center" },
                border: {
                    top: { style: "thin", color: { rgb: "CCCCCC" } },
                    bottom: { style: "thin", color: { rgb: "CCCCCC" } },
                    left: { style: "thin", color: { rgb: "CCCCCC" } },
                    right: { style: "thin", color: { rgb: "CCCCCC" } },
                },
            };

            const range = XLSX.utils.decode_range(ws["!ref"]);
            for (let R = range.s.r; R <= range.e.r; ++R) {
                for (let C = range.s.c; C <= range.e.c; ++C) {
                    const cellRef = XLSX.utils.encode_cell({ c: C, r: R });
                    if (!ws[cellRef]) ws[cellRef] = { t: "s", v: "" };

                    if (R === 0) {
                        ws[cellRef].s = headerStyle;
                    } else if (C === 0) {
                        ws[cellRef].s = colAStyle;
                    } else {
                        if (ws[cellRef].v !== "") {
                            ws[cellRef].s = dataStyleFilled;
                        } else {
                            ws[cellRef].s = dataStyle;
                        }
                    }
                }
            }

            ws["!cols"] = [
                { wch: 30 },
                ...Array(18).fill({ wch: 5 }),
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Reporte Eventos");

            const timestamp = new Date()
                .toISOString()
                .slice(0, 19)
                .replace(/[:T]/g, "-");
            XLSX.writeFile(wb, `Reporte_Fomag_Eventos_${timestamp}.xlsx`);

            if (progresoTexto) progresoTexto.textContent = "¡Descargado!";
            if (progresoFill) progresoFill.style.width = "100%";
            if (progresoPorcentaje) progresoPorcentaje.textContent = "100%";

            setTimeout(() => {
                if (modalProgreso) modalProgreso.classList.add("oculto");
            }, 1500);
        } catch (error) {
            console.error("Error Fomag Export:", error);
            if (progresoTexto) progresoTexto.textContent = `❌ Error: ${error?.message || error}`;
            setTimeout(() => {
                if (modalProgreso) modalProgreso.classList.add("oculto");
            }, 2500);
        }
    }, 100);
}

/**
 * Calcula anchos de columna automáticos acotados para que las hojas de Excel sean legibles.
 */
function ajustarAnchosColumnas(rows, maxAncho = 65, minAncho = 10) {
    if (!rows || rows.length === 0) return [];
    const numCols = Math.max(...rows.map((r) => r.length));
    const cols = [];
    for (let c = 0; c < numCols; c++) {
        let maxLen = minAncho;
        for (const row of rows) {
            const val = row[c] != null ? String(row[c]) : "";
            if (val.length + 2 > maxLen) {
                maxLen = val.length + 2;
            }
        }
        cols.push({ wch: Math.min(maxLen, maxAncho) });
    }
    return cols;
}

/**
 * Exporta a Excel los errores y alertas visibles (excluyendo los omitidos con el ojito),
 * organizado en 4 hojas: Resumen General, Por Responsable, Por Paquete y Servicio, y Detalle de Errores.
 */
export function exportarErroresVisiblesXLSX(resultadosGlobales) {
    const items = obtenerErroresVisibles(resultadosGlobales);

    if (items.length === 0) {
        mostrarToastCopia("No hay errores visibles para descargar");
        return;
    }

    const totalHallazgos = items.length;
    const totalErrores = items.filter((i) => i.tipo === "Error").length;
    const totalAlertas = items.filter((i) => i.tipo === "Alerta").length;
    const expedientesUnicos = new Set(items.map((i) => i.carpeta));
    const responsablesUnicos = new Set(items.map((i) => i.responsable));
    const paquetesUnicos = new Set(items.map((i) => i.paquete));

    const ahora = new Date();
    const fechaLegible = ahora.toLocaleString("es-CO");

    // 1. Hoja: Resumen General
    const porCategoria = new Map();
    items.forEach((i) => {
        const entry = porCategoria.get(i.categoria) || {
            categoria: i.categoria,
            errores: 0,
            alertas: 0,
            total: 0,
            expedientes: new Set(),
        };
        if (i.tipo === "Error") entry.errores++;
        else entry.alertas++;
        entry.total++;
        entry.expedientes.add(i.carpeta);
        porCategoria.set(i.categoria, entry);
    });

    const categoriasOrdenadas = [...porCategoria.values()].sort((a, b) => b.total - a.total);

    const resumenRows = [
        ["REPORTE DE ERRORES VISIBLES - VALIDADOR FOMAG"],
        ["Generado el", fechaLegible],
        ["Nota", "Incluye únicamente los expedientes y hallazgos visibles (excluye los omitidos con el ojito)."],
        [],
        ["INDICADORES GENERALES", "Valor"],
        ["Expedientes con novedades visibles", expedientesUnicos.size],
        ["Total hallazgos visibles", totalHallazgos],
        ["Total Errores", totalErrores],
        ["Total Alertas", totalAlertas],
        ["Responsables involucrados", responsablesUnicos.size],
        ["Paquetes distintos", paquetesUnicos.size],
        [],
        ["RESUMEN POR TIPO DE HALLAZGO", "Cantidad", "Porcentaje"],
        ["Error", totalErrores, `${((totalErrores / totalHallazgos) * 100).toFixed(1)}%`],
        ["Alerta", totalAlertas, `${((totalAlertas / totalHallazgos) * 100).toFixed(1)}%`],
        [],
        ["RESUMEN POR CATEGORÍA DE HALLAZGO", "Errores", "Alertas", "Total Hallazgos", "Expedientes Afectados", "% del Total"],
        ...categoriasOrdenadas.map((c) => [
            c.categoria,
            c.errores,
            c.alertas,
            c.total,
            c.expedientes.size,
            `${((c.total / totalHallazgos) * 100).toFixed(1)}%`,
        ]),
    ];

    // 2. Hoja: Por Responsable
    const porResponsable = new Map();
    items.forEach((i) => {
        const entry = porResponsable.get(i.responsable) || {
            responsable: i.responsable,
            expedientes: new Set(),
            errores: 0,
            alertas: 0,
            total: 0,
            servicios: new Set(),
        };
        entry.expedientes.add(i.carpeta);
        if (i.tipo === "Error") entry.errores++;
        else entry.alertas++;
        entry.total++;
        entry.servicios.add(i.servicio);
        porResponsable.set(i.responsable, entry);
    });

    const respOrdenados = [...porResponsable.values()].sort((a, b) => b.total - a.total);
    const respRows = [
        ["Responsable", "Expedientes con Novedades", "Errores", "Alertas", "Total Hallazgos", "% del Total", "Servicios Afectados"],
        ...respOrdenados.map((r) => [
            r.responsable,
            r.expedientes.size,
            r.errores,
            r.alertas,
            r.total,
            `${((r.total / totalHallazgos) * 100).toFixed(1)}%`,
            [...r.servicios].join(", "),
        ]),
        [
            "TOTAL GENERAL",
            expedientesUnicos.size,
            totalErrores,
            totalAlertas,
            totalHallazgos,
            "100.0%",
            "",
        ],
    ];

    // 3. Hoja: Por Paquete y Servicio
    const porPaqueteServicio = new Map();
    items.forEach((i) => {
        const key = `${i.paquete}|||${i.servicio}`;
        const entry = porPaqueteServicio.get(key) || {
            paquete: i.paquete,
            servicio: i.servicio,
            expedientes: new Set(),
            errores: 0,
            alertas: 0,
            total: 0,
        };
        entry.expedientes.add(i.carpeta);
        if (i.tipo === "Error") entry.errores++;
        else entry.alertas++;
        entry.total++;
        porPaqueteServicio.set(key, entry);
    });

    const paqServOrdenados = [...porPaqueteServicio.values()].sort(
        (a, b) => a.paquete.localeCompare(b.paquete) || b.total - a.total
    );
    const paqServRows = [
        ["Paquete", "Servicio", "Expedientes Afectados", "Errores", "Alertas", "Total Hallazgos"],
        ...paqServOrdenados.map((p) => [
            p.paquete,
            p.servicio,
            p.expedientes.size,
            p.errores,
            p.alertas,
            p.total,
        ]),
    ];

    // 4. Hoja: Detalle de Errores
    const itemsOrdenados = [...items].sort(
        (a, b) =>
            a.responsable.localeCompare(b.responsable) ||
            a.documento.localeCompare(b.documento) ||
            a.servicio.localeCompare(b.servicio)
    );
    const detalleRows = [
        ["#", "Responsable", "Documento / Paciente", "Carpeta", "Paquete", "Servicio", "Archivo", "Tipo", "Categoría", "Detalle del Hallazgo"],
        ...itemsOrdenados.map((i, idx) => [
            idx + 1,
            i.responsable,
            i.documento,
            i.carpeta,
            i.paquete,
            i.servicio,
            i.archivo,
            i.tipo,
            i.categoria,
            i.detalle,
        ]),
    ];

    const wb = XLSX.utils.book_new();

    const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
    wsResumen["!cols"] = ajustarAnchosColumnas(resumenRows, 50, 14);
    wsResumen["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];
    XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen General");

    const wsResp = XLSX.utils.aoa_to_sheet(respRows);
    wsResp["!cols"] = ajustarAnchosColumnas(respRows, 50, 14);
    wsResp["!autofilter"] = { ref: `A1:G${respRows.length - 1}` };
    XLSX.utils.book_append_sheet(wb, wsResp, "Por Responsable");

    const wsPaqServ = XLSX.utils.aoa_to_sheet(paqServRows);
    wsPaqServ["!cols"] = ajustarAnchosColumnas(paqServRows, 45, 14);
    wsPaqServ["!autofilter"] = { ref: `A1:F${paqServRows.length}` };
    XLSX.utils.book_append_sheet(wb, wsPaqServ, "Por Paquete y Servicio");

    const wsDetalle = XLSX.utils.aoa_to_sheet(detalleRows);
    wsDetalle["!cols"] = ajustarAnchosColumnas(detalleRows, 75, 8);
    wsDetalle["!autofilter"] = { ref: `A1:J${detalleRows.length}` };
    XLSX.utils.book_append_sheet(wb, wsDetalle, "Detalle de Errores");

    const fechaArchivo = ahora.toISOString().slice(0, 16).replace(/[:T]/g, "-");
    XLSX.writeFile(wb, `Errores_Visibles_${fechaArchivo}.xlsx`);
    mostrarToastCopia(`Excel descargado (${totalHallazgos} hallazgos visibles)`);
}
