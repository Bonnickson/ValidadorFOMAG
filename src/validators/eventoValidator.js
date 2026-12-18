import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs";
import { obtenerReglasEvento } from "../reglas.js";
import {
    DEBUG,
    obtenerTextoServicioFomag,
    REGEX_SERVICIO_ARCHIVO,
    REGEX_5_VM_EVENTO,
    REGEX_6_OM_EVENTO,
} from "../config/constants.js";
import {
    normalizeForSearch,
    escapeRegExp,
    extraerNumeroDelTexto,
    extraerCantidadAutorizacion,
    estaFechaEnPeriodo,
    formatearPeriodoLegible,
    contieneDocumento,
    diagnosticarArchivoNoPermitido,
} from "../utils/textUtils.js";
import {
    extraerTextoPDF,
    extraerCantidadTablaNuevaEps,
    extraerTextoOCRDePDF,
    extraerFechas,
    tieneTextoCorrupto,
    validarOrdenFechas,
} from "../utils/pdfUtils.js";

/**
 * Valida que solo existan archivos permitidos en la carpeta de evento
 * @param {File[]} archivos - Array de archivos en la carpeta
 * @param {Object} resultados - Objeto con los resultados de validación
 * @param {string} carpeta - Nombre de la carpeta
 */
export function validarArchivosPermitidosEvento(
    archivos,
    resultados,
    carpeta,
    convenio = "capital-salud"
) {
    // Por defecto, solo 1.pdf..5.pdf
    const permitidosGenericos = new Set([
        "1.pdf",
        "2.pdf",
        "3.pdf",
        "4.pdf",
        "5.pdf",
    ]);
    const archivosNoPermitidos = [];

    // En FOMAG y Nueva EPS por evento, también se aceptan archivos por servicio:
    // Ej: "2 tf.pdf", "4 tr.pdf", "5 enf.pdf", "2 paq.pdf" (insensible a mayúsculas)
    const patronServicio = REGEX_SERVICIO_ARCHIVO;
    const es2Paq = (nombre) => nombre.toLowerCase() === "2 paq.pdf";

    for (const archivo of archivos) {
        const nombreLower = archivo.name.toLowerCase();
        const esGenerico = permitidosGenericos.has(nombreLower);
        const esServicio =
            (convenio === "fomag" || convenio === "nueva-eps") && patronServicio.test(nombreLower);
        const esPaq = (convenio === "fomag" || convenio === "nueva-eps") && es2Paq(archivo.name);
        const esSoporteVmOmEvento =
            (convenio === "fomag" || convenio === "nueva-eps") &&
            (REGEX_5_VM_EVENTO.test(nombreLower) || REGEX_6_OM_EVENTO.test(nombreLower));
        if (!esGenerico && !esServicio && !esPaq && !esSoporteVmOmEvento) {
            archivosNoPermitidos.push(archivo.name);
        }
    }

    if (archivosNoPermitidos.length > 0) {
        // Agregar "General" como servicio
        if (!resultados[carpeta].servicios) {
            resultados[carpeta].servicios = new Set();
        }
        resultados[carpeta].servicios.add("General");

        // Inicializar arrays para el servicio General
        resultados[carpeta].erroresPorServicio["General"] =
            resultados[carpeta].erroresPorServicio["General"] || [];
        resultados[carpeta].exitosPorServicio["General"] =
            resultados[carpeta].exitosPorServicio["General"] || [];
        resultados[carpeta].alertasPorServicio["General"] =
            resultados[carpeta].alertasPorServicio["General"] || [];

        // Agregar los archivos no permitidos como errores del servicio General
        archivosNoPermitidos.forEach((archivo) => {
            resultados[carpeta].erroresPorServicio["General"].push(
                diagnosticarArchivoNoPermitido(archivo)
            );
        });

        // console.log(
        //     `❌ ${carpeta} - Archivos no permitidos encontrados: ${archivosNoPermitidos.join(
        //         ", "
        //     )}`
        // );
    }
}

/**
 * Valida un PDF en modo evento
 * @param {File} file - Archivo PDF a validar
 * @param {string} carpeta - Nombre de la carpeta
 * @param {string} nroDocumento - Número de documento a verificar
 * @param {Object} resultados - Objeto con los resultados de validación
 * @param {string} convenio - Convenio seleccionado ('capital-salud' o 'fomag')
 */
export async function validarPDF(
    file,
    carpeta,
    nroDocumento,
    resultados,
    convenio = "capital-salud",
    periodoPermitido = null
) {
    // console.log(`\n🔍 Validando evento`);
    // console.log(`   Carpeta: ${carpeta}`);
    // console.log(`   Archivo: ${file.name}`);
    // console.log(`   Ruta: ${file.webkitRelativePath || file.name}`);
    // console.log(`   Convenio: ${convenio}`);

    let pdf = null;
    try {
        pdf = await pdfjsLib.getDocument({
            data: await file.arrayBuffer(),
        }).promise;

        let texto = await extraerTextoPDF(pdf);
        let textoPlano = texto.toUpperCase().replace(/\s+/g, " ").trim();
        let textoPlanoNorm = normalizeForSearch(texto);

        // Extraer fechas digitales iniciales
        let fechas = extraerFechas(texto);

        // Helper para reintentar con OCR si aún no se ha ejecutado o si se requiere escanear más páginas / buscar un nuevo término
        let paginasOcrProcesadas = 0;
        const terminosOcrBuscados = new Set();
        const asegurarOCR = async (terminoBuscado = "", maxPags = 2, requerirFecha = false, detenerAlEncontrar = true) => {
            const claveTerm = `${terminoBuscado || ""}|${requerirFecha ? 1 : 0}`;
            const esTerminoNuevo = Boolean(terminoBuscado) && !terminosOcrBuscados.has(claveTerm);
            if (paginasOcrProcesadas < maxPags || esTerminoNuevo) {
                terminosOcrBuscados.add(claveTerm);
                const textoOCR = await extraerTextoOCRDePDF(pdf, maxPags, terminoBuscado, requerirFecha, detenerAlEncontrar);
                paginasOcrProcesadas = Math.max(paginasOcrProcesadas, maxPags);
                if (textoOCR && textoOCR.trim().length > 0) {
                    texto = (texto + " " + textoOCR).trim();
                    textoPlanoNorm = normalizeForSearch(texto);
                    fechas = extraerFechas(texto);
                }
            }
        };

        const esArchivo2 = /^2(?:\s|\.|$)/i.test(file.name);
        const esArchivo3 = /^3(?:\s|\.|$)/i.test(file.name);

        resultados[carpeta].fechas.push(...fechas);

        // Detectar si el archivo es por servicio (FOMAG) ej: "2 tf.pdf"
        const nombreLower = file.name.toLowerCase();
        const matchServicio = nombreLower.match(REGEX_SERVICIO_ARCHIVO);
        let servicioUpper = null;
        let numeroArchivo = null;
        if (matchServicio) {
            numeroArchivo = matchServicio[1];
            let serv = matchServicio[2];
            if (serv === "suc") serv = "succion";
            servicioUpper = serv.toUpperCase();

            // Inicializar arrays por servicio si no existen
            resultados[carpeta].erroresPorServicio[servicioUpper] =
                resultados[carpeta].erroresPorServicio[servicioUpper] || [];
            resultados[carpeta].exitosPorServicio[servicioUpper] =
                resultados[carpeta].exitosPorServicio[servicioUpper] || [];
            resultados[carpeta].fechasPorServicio[servicioUpper] =
                resultados[carpeta].fechasPorServicio[servicioUpper] || [];

            // Para FOMAG y Nueva EPS evento: guardar fechas por servicio (del archivo 5 que tiene las evoluciones)
            if ((convenio === "fomag" || convenio === "nueva-eps") && numeroArchivo === "5") {
                const fechasServicio = servicioUpper === "PSI" ? fechas.slice(0, 1) : fechas;
                resultados[carpeta].fechasPorServicio[servicioUpper].push(
                    ...fechasServicio
                );

                if (fechasServicio.length > 0) {
                    const { duplicadas, desordenadas, fechasDesordenadas } =
                        validarOrdenFechas(fechasServicio);

                    if (duplicadas.length > 0) {
                        resultados[carpeta].alertasPorServicio =
                            resultados[carpeta].alertasPorServicio || {};
                        resultados[carpeta].alertasPorServicio[servicioUpper] =
                            resultados[carpeta].alertasPorServicio[servicioUpper] || [];
                        resultados[carpeta].alertasPorServicio[servicioUpper].push(
                            `${file.name}: Fechas duplicadas: ${duplicadas.join(", ")}`
                        );
                    }

                    if (desordenadas) {
                        resultados[carpeta].alertasPorServicio =
                            resultados[carpeta].alertasPorServicio || {};
                        resultados[carpeta].alertasPorServicio[servicioUpper] =
                            resultados[carpeta].alertasPorServicio[servicioUpper] || [];
                        const detalleDesorden = fechasDesordenadas?.length > 0
                            ? ` (${fechasDesordenadas.join(", ")})`
                            : "";
                        resultados[carpeta].alertasPorServicio[servicioUpper].push(
                            `${file.name}: Fechas no están en orden cronológico${detalleDesorden}`
                        );
                    }
                }
            }

            // Validar periodo permitido para archivo 5 de servicio
            if (periodoPermitido && (periodoPermitido.desde || periodoPermitido.hasta) && numeroArchivo === "5") {
                const fechasAValidar = servicioUpper === "PSI" ? fechas.slice(0, 1) : fechas;
                const fechasFuera = fechasAValidar.filter(
                    (f) => !estaFechaEnPeriodo(f, periodoPermitido.desde, periodoPermitido.hasta)
                );
                if (fechasFuera.length > 0) {
                    const periodoTextoCorto = formatearPeriodoLegible(periodoPermitido.desde, periodoPermitido.hasta, true);
                    const unicasFuera = [...new Set(fechasFuera)];
                    resultados[carpeta].erroresPorServicio[servicioUpper] =
                        resultados[carpeta].erroresPorServicio[servicioUpper] || [];
                    resultados[carpeta].erroresPorServicio[servicioUpper].push(
                        `${file.name}: Fuera del periodo permitido ${periodoTextoCorto} (${unicasFuera.join(", ")})`
                    );
                    if (resultados[carpeta].pdfs?.[file.name] !== undefined) {
                        resultados[carpeta].pdfs[file.name] = "❌";
                    }
                }
            }
        } else if (file.name === "5.pdf" && periodoPermitido && (periodoPermitido.desde || periodoPermitido.hasta)) {
            // Validar archivo 5.pdf genérico
            const fechasFuera = fechas.filter(
                (f) => !estaFechaEnPeriodo(f, periodoPermitido.desde, periodoPermitido.hasta)
            );
            if (fechasFuera.length > 0) {
                const periodoTextoCorto = formatearPeriodoLegible(periodoPermitido.desde, periodoPermitido.hasta, true);
                const unicasFuera = [...new Set(fechasFuera)];
                resultados[carpeta].errores.push(
                    `5.pdf: Fuera del periodo permitido ${periodoTextoCorto} (${unicasFuera.join(", ")})`
                );
                if (resultados[carpeta].pdfs?.[file.name] !== undefined) {
                    resultados[carpeta].pdfs[file.name] = "❌";
                }
            }
        }

        // Validar número de documento
        // - FOMAG: en archivos 2 y 5 (genéricos o por servicio)
        // - Nueva EPS: en archivos 2, 3 y 5
        // - Otros convenios (Capital Salud): en 2, 3 y 5 genéricos
        const debeValidarNumero = (() => {
            if (servicioUpper) {
                return (
                    (convenio === "fomag" || convenio === "nueva-eps") &&
                    (numeroArchivo === "2" || numeroArchivo === "5")
                );
            }
            if (convenio === "fomag") {
                return file.name === "2.pdf" || file.name === "5.pdf";
            }
            if (convenio === "nueva-eps") {
                return file.name === "2.pdf" || file.name === "3.pdf" || file.name === "5.pdf";
            }
            return (
                file.name === "2.pdf" ||
                file.name === "3.pdf" ||
                file.name === "5.pdf"
            );
        })();

        if (debeValidarNumero) {
            if (!contieneDocumento(textoPlanoNorm, nroDocumento)) {
                await asegurarOCR(nroDocumento, Math.min(pdf.numPages, 4));
            }

            if (!contieneDocumento(textoPlanoNorm, nroDocumento)) {
                // Error: va a erroresPorServicio si es FOMAG o Nueva EPS con servicio, sino a errores generales
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].erroresPorServicio[servicioUpper].push(
                        `${file.name}: no contiene número ${nroDocumento}`
                    );
                } else {
                    resultados[carpeta].errores.push(
                        `${file.name}: no contiene número ${nroDocumento}`
                    );
                }
                if (resultados[carpeta].pdfs?.[file.name] !== undefined) {
                    resultados[carpeta].pdfs[file.name] = "❌";
                }
            } else {
                // Éxito: va a exitosPorServicio si es FOMAG o Nueva EPS con servicio
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].exitosPorServicio[servicioUpper].push(
                        `${file.name}: contiene número ${nroDocumento}`
                    );
                } else {
                    resultados[carpeta].exitosPorServicio["General"] =
                        resultados[carpeta].exitosPorServicio["General"] || [];
                    resultados[carpeta].exitosPorServicio["General"].push(
                        `${file.name}: contiene número ${nroDocumento}`
                    );
                }
            }
        }

        // Aplicar reglas por tipo de carpeta
        const tipo = resultados[carpeta].tipo;
        const REGLAS_EVENTO = obtenerReglasEvento(convenio);

        // Seleccionar regla: si es archivo por servicio, usar ese servicio; si no, usar tipo de carpeta
        let regla = null;
        if (servicioUpper && REGLAS_EVENTO[servicioUpper]) {
            regla = REGLAS_EVENTO[servicioUpper][`${numeroArchivo}.pdf`];
        } else if (tipo && REGLAS_EVENTO[tipo]) {
            regla = REGLAS_EVENTO[tipo][file.name];
        }

        let textoEncontrado = null;

        if (regla) {
            // Convertir debeContener a array si no lo es (compatibilidad)
            const textosABuscar = Array.isArray(regla.debeContener)
                ? regla.debeContener
                : [regla.debeContener];

            let vecesTexto = 0;

            // Buscar cualquiera de los textos
            for (const buscar of textosABuscar) {
                const buscarNorm = normalizeForSearch(buscar);
                const safe = escapeRegExp(buscarNorm);
                const veces = (
                    textoPlanoNorm.match(new RegExp(safe, "g")) || []
                ).length;

                if (veces > 0) {
                    textoEncontrado = buscar;
                    vecesTexto = veces;
                    break;
                }
            }

            // Si no se encontró el texto, intentar con OCR (sin disparar OCR para fechas)
            if (!textoEncontrado) {
                await asegurarOCR(textosABuscar.length === 1 ? textosABuscar[0] : "", Math.min(pdf.numPages, 4));
                for (const buscar of textosABuscar) {
                    const buscarNorm = normalizeForSearch(buscar);
                    const safe = escapeRegExp(buscarNorm);
                    const veces = (
                        textoPlanoNorm.match(new RegExp(safe, "g")) || []
                    ).length;

                    if (veces > 0) {
                        textoEncontrado = buscar;
                        vecesTexto = veces;
                        break;
                    }
                }
            }

            if (!textoEncontrado) {
                const mensajeFalta =
                    textosABuscar.length === 1
                        ? `${file.name}: No se encontró "${textosABuscar[0]}"`
                        : `${file.name}: No se encontró (${textosABuscar
                              .map((t) => `"${t}"`)
                              .join(" o ")})`;

                // Error: va a erroresPorServicio si es FOMAG o Nueva EPS con servicio
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].erroresPorServicio[servicioUpper].push(
                        mensajeFalta
                    );
                } else {
                    resultados[carpeta].errores.push(mensajeFalta);
                }
                if (resultados[carpeta].pdfs?.[file.name] !== undefined) {
                    resultados[carpeta].pdfs[file.name] = "❌";
                }
            } else {
                // Éxito: texto encontrado
                const msg = `${file.name}: contiene "${textoEncontrado}"`;
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].exitosPorServicio[servicioUpper].push(
                        msg
                    );
                } else {
                    resultados[carpeta].exitosPorServicio["General"] =
                        resultados[carpeta].exitosPorServicio["General"] || [];
                    resultados[carpeta].exitosPorServicio["General"].push(msg);
                }
            }
        }

        // Si es archivo 3.pdf en Nueva EPS por evento: validar también "Nueva EPS" y estado "ACTIVO"
        if (file.name === "3.pdf" && convenio === "nueva-eps") {
            let tieneNuevaEps = textoPlanoNorm.includes("NUEVA EPS") || textoPlanoNorm.includes("NUEVAEPS");
            if (!tieneNuevaEps) {
                await asegurarOCR("NUEVA EPS", Math.min(pdf.numPages, 4));
                tieneNuevaEps = textoPlanoNorm.includes("NUEVA EPS") || textoPlanoNorm.includes("NUEVAEPS");
            }
            if (!tieneNuevaEps) {
                resultados[carpeta].errores.push('3.pdf: No se encontró "Nueva EPS"');
                if (resultados[carpeta].pdfs?.["3.pdf"] !== undefined) {
                    resultados[carpeta].pdfs["3.pdf"] = "❌";
                }
            } else {
                resultados[carpeta].exitosPorServicio["General"] = resultados[carpeta].exitosPorServicio["General"] || [];
                resultados[carpeta].exitosPorServicio["General"].push('3.pdf: contiene "Nueva EPS"');
            }

            let tieneInactivo = textoPlanoNorm.includes("INACTIVO") || textoPlanoNorm.includes("INACTIVA");
            let tieneActivo = textoPlanoNorm.includes("ACTIVO") || textoPlanoNorm.includes("ACTIVA");
            if (!tieneInactivo && !tieneActivo) {
                await asegurarOCR("ACTIVO", Math.min(pdf.numPages, 4));
                tieneInactivo = textoPlanoNorm.includes("INACTIVO") || textoPlanoNorm.includes("INACTIVA");
                tieneActivo = textoPlanoNorm.includes("ACTIVO") || textoPlanoNorm.includes("ACTIVA");
            }

            if (tieneInactivo) {
                const alertaInactivo = '3.pdf: afiliado se encuentra en estado "INACTIVO"';
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].alertasPorServicio[servicioUpper] =
                        resultados[carpeta].alertasPorServicio[servicioUpper] || [];
                    resultados[carpeta].alertasPorServicio[servicioUpper].push(alertaInactivo);
                } else {
                    resultados[carpeta].alertasPorServicio["General"] =
                        resultados[carpeta].alertasPorServicio["General"] || [];
                    resultados[carpeta].alertasPorServicio["General"].push(alertaInactivo);
                }
            } else if (tieneActivo) {
                resultados[carpeta].exitosPorServicio["General"] = resultados[carpeta].exitosPorServicio["General"] || [];
                resultados[carpeta].exitosPorServicio["General"].push('3.pdf: estado de afiliado "Activo"');
            }
        }

        // Validar páginas para archivo 4.pdf (Firmas) o archivos por servicio número 4
        const esArchivo4 =
            file.name === "4.pdf" ||
            (servicioUpper && numeroArchivo === "4");

        if (esArchivo4) {
            if (pdf.numPages > 1) {
                const msg = `${file.name}: Tiene ${pdf.numPages} páginas (se espera 1)`;
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].alertasPorServicio[
                        servicioUpper
                    ].push(msg);
                } else {
                    resultados[carpeta].alertasPorServicio["General"] =
                        resultados[carpeta].alertasPorServicio[
                        "General"
                        ] || [];
                    resultados[carpeta].alertasPorServicio["General"].push(
                        msg
                    );
                }
            } else {
                const msg = `${file.name}: 1 página (correcto)`;
                if (servicioUpper && (convenio === "fomag" || convenio === "nueva-eps")) {
                    resultados[carpeta].exitosPorServicio[
                        servicioUpper
                    ].push(msg);
                } else {
                    resultados[carpeta].exitosPorServicio["General"] =
                        resultados[carpeta].exitosPorServicio[
                        "General"
                        ] || [];
                    resultados[carpeta].exitosPorServicio["General"].push(
                        msg
                    );
                }
            }
        }

        // Servicio efectivo (por nombre de archivo "2 vm.pdf" o por tipo de carpeta)
        const servicioEfectivo = servicioUpper || tipo;

        // Extraer cantidad de autorizaciones (tabla posicional Nueva EPS o formato texto)
        const esArchivoAutorizacion =
            numeroArchivo === "2" ||
            file.name.toLowerCase().startsWith("2") ||
            regla?.extraerNumero;

        if (esArchivoAutorizacion) {
            // 1. Extraer directamente de la 2da fila, 2da columna de la tabla del PDF
            let numeroExtraido = await extraerCantidadTablaNuevaEps(pdf);

            // 2. Si no se obtuvo posicionalmente, usar extracción textual de contingencia
            if (numeroExtraido === null) {
                numeroExtraido = extraerCantidadAutorizacion(
                    texto,
                    textoEncontrado || regla?.debeContener,
                    servicioEfectivo,
                    convenio
                );
            }

            if (numeroExtraido !== null) {
                resultados[carpeta].numeroFomag = numeroExtraido;
                resultados[carpeta].numeroAutorizaciones = numeroExtraido;

                if (servicioEfectivo) {
                    resultados[carpeta].numerosPorServicio =
                        resultados[carpeta].numerosPorServicio || {};
                    resultados[carpeta].numerosPorServicio[servicioEfectivo] =
                        numeroExtraido;
                }
            }
        }

        // COMPARACIÓN AUTORIZACIONES VS EVOLUCIONES
        // Solo para archivo 5.pdf (donde están las evoluciones)
        const esArchivo5 = numeroArchivo === "5" || file.name === "5.pdf";
        if (
            regla?.igualarConFechas &&
            servicioEfectivo &&
            (convenio === "fomag" || convenio === "nueva-eps") &&
            esArchivo5
        ) {
            // Obtener cantidad de autorizaciones (del 2.pdf o 4.pdf ya procesado)
            const cantAuto =
                resultados[carpeta].numerosPorServicio?.[servicioEfectivo] ??
                resultados[carpeta].numeroAutorizaciones ??
                0;
            // Obtener cantidad de evoluciones (fechas del 5.pdf actual)
            const fechasComparar = servicioEfectivo === "PSI" ? fechas.slice(0, 1) : fechas;
            const cantHC = fechasComparar.length;

            const servicioKey = servicioUpper || servicioEfectivo || "General";
            resultados[carpeta].erroresPorServicio[servicioKey] =
                resultados[carpeta].erroresPorServicio[servicioKey] || [];
            resultados[carpeta].exitosPorServicio[servicioKey] =
                resultados[carpeta].exitosPorServicio[servicioKey] || [];

            if (cantAuto !== cantHC) {
                if (cantAuto < cantHC) {
                    const esVmRequisitoNuevaEps =
                        convenio === "nueva-eps" && servicioKey === "VM" && cantAuto === 0;
                    if (!esVmRequisitoNuevaEps) {
                        // ERROR: autorizaciones < evoluciones
                        resultados[carpeta].erroresPorServicio[servicioKey].push(
                            `Autorizaciones (${cantAuto}) menor que evoluciones (${cantHC})`
                        );
                    }
                } else {
                    // ALERTA: autorizaciones > evoluciones
                    resultados[carpeta].alertasPorServicio =
                        resultados[carpeta].alertasPorServicio || {};
                    resultados[carpeta].alertasPorServicio[servicioKey] =
                        resultados[carpeta].alertasPorServicio[servicioKey] || [];
                    resultados[carpeta].alertasPorServicio[servicioKey].push(
                        `Autorizaciones (${cantAuto}) mayor que evoluciones (${cantHC})`
                    );
                }
            } else if (cantAuto > 0) {
                // ÉXITO: coinciden
                resultados[carpeta].exitosPorServicio[servicioKey].push(
                    `Cant autorizaciones ${cantAuto} = cant evoluciones ${cantHC}`
                );
            }
        }
    } catch (err) {
        console.error(`[Error procesando PDF evento] ${file?.name} en ${carpeta}:`, err);
        resultados[carpeta].errores.push(`${file.name}: error leyendo PDF (${err?.message || err})`);
        if (resultados[carpeta].pdfs?.[file.name] !== undefined) {
            resultados[carpeta].pdfs[file.name] = "❌";
        }
    } finally {
        if (pdf && pdf.destroy) {
            try {
                await pdf.destroy();
            } catch (_) {}
        }
    }
}

/**
 * Procesa archivo "2 paq.pdf" de FOMAG en modo evento
 * Busca autorizaciones para cada servicio detectado en archivos 5
 */
export async function procesarArchivo2PaqEvento(
    file,
    carpeta,
    resultados,
    serviciosDetectados,
    convenio = null
) {
    let pdf = null;
    try {
        pdf = await pdfjsLib.getDocument({
            data: await file.arrayBuffer(),
        }).promise;

        const texto = await extraerTextoPDF(pdf);
        const textoPlanoNorm = normalizeForSearch(texto);

        const convenioActual = convenio || resultados[carpeta]?.convenio || "nueva-eps";
        const reglasConvenio = obtenerReglasEvento(convenioActual);

        for (const servicio of serviciosDetectados) {
            // Verificar si ya tiene número de autorizaciones (de un 2 individual)
            if (resultados[carpeta].numerosPorServicio?.[servicio]) {
                continue; // Ya tiene datos del archivo individual
            }

            const textosABuscar = [
                ...(reglasConvenio?.[servicio]?.["2.pdf"]?.debeContener || []),
                obtenerTextoServicioFomag(servicio),
            ].filter(Boolean);
            if (textosABuscar.length === 0) continue;

            const encontrado = textosABuscar.some((t) =>
                textoPlanoNorm.includes(normalizeForSearch(t))
            );

            if (encontrado) {
                // 1. Extraer directamente de la tabla posicional de Nueva EPS si aplica
                let numero = null;
                if (convenioActual === "nueva-eps" || textoPlanoNorm.includes("NUEVA EPS") || textoPlanoNorm.includes("890101")) {
                    numero = await extraerCantidadTablaNuevaEps(pdf);
                }

                // 2. Si no se obtuvo posicionalmente, usar extracción textual
                if (numero === null) {
                    numero = extraerCantidadAutorizacion(texto, textosABuscar, servicio, convenioActual);
                }

                if (numero !== null) {
                    resultados[carpeta].numerosPorServicio =
                        resultados[carpeta].numerosPorServicio || {};
                    resultados[carpeta].numerosPorServicio[servicio] = numero;
                    if (!resultados[carpeta].numeroAutorizaciones) {
                        resultados[carpeta].numeroAutorizaciones = numero;
                    }
                }
            }
        }
    } catch {
        resultados[carpeta].errores.push(`2 paq.pdf: error leyendo PDF`);
    } finally {
        if (pdf && pdf.destroy) {
            try {
                await pdf.destroy();
            } catch (_) {}
        }
    }
}
