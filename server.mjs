import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { exec, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const START_PORT = 5500;

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
};

const server = http.createServer((req, res) => {
    const rawUrl = (req.url || "/").split("?")[0];
    const safeRelPath = path.normalize(decodeURIComponent(rawUrl)).replace(/^(\.\.[/\\])+/, "");
    let filePath = path.join(__dirname, safeRelPath === "\\" || safeRelPath === "/" ? "index.html" : safeRelPath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
    }

    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.writeHead(err.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
            res.end(err.code === "ENOENT" ? "Archivo no encontrado" : "Error interno del servidor");
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
            "Cache-Control": "no-cache",
        });
        res.end(content);
    });
});

let urlActual = "";
let enProcesoCommit = false;

function mostrarAyudaConsola() {
    console.clear();
    console.log("================================================");
    console.log(`  Validador FOMAG activo en: ${urlActual}`);
    console.log("------------------------------------------------");
    console.log("  [R] Abrir / Recargar pagina en el navegador");
    console.log("  [G] Subir cambios a GitHub (commit + push)");
    console.log("  [Q] Cerrar servidor");
    console.log("================================================\n");
}

function ejecutarSubidaGit() {
    enProcesoCommit = true;
    if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
    }

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    rl.question("\nEscribe el mensaje del commit (Enter vacio para cancelar): ", (msg) => {
        rl.close();
        const mensaje = (msg || "").trim();
        if (!mensaje) {
            reanudarTeclas();
            return;
        }

        console.log("\n> git add .");
        const addRes = spawnSync("git", ["add", "."], { cwd: __dirname, stdio: "inherit" });
        if (addRes.status !== 0) {
            console.log("[ERROR] Fallo git add.\n");
            reanudarTeclas();
            return;
        }

        console.log(`> git commit -m "${mensaje}"`);
        const commitRes = spawnSync("git", ["commit", "-m", mensaje], { cwd: __dirname, stdio: "inherit" });
        if (commitRes.status !== 0) {
            console.log("[AVISO] No se pudo hacer commit (puede que no haya cambios nuevos).\n");
            reanudarTeclas();
            return;
        }

        console.log("> git push origin main");
        const pushRes = spawnSync("git", ["push", "origin", "main"], { cwd: __dirname, stdio: "inherit" });
        if (pushRes.status === 0) {
            console.log("\n[OK] Cambios subidos correctamente a origin main.\n");
        } else {
            console.log("\n[ERROR] Hubo un problema al hacer push.\n");
        }
        reanudarTeclas();
    });
}

function reanudarTeclas() {
    enProcesoCommit = false;
    if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
        process.stdin.resume();
    }
    mostrarAyudaConsola();
}

function configurarAtajosTeclado() {
    if (!process.stdin.isTTY) return;
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");

    process.stdin.on("data", (key) => {
        if (enProcesoCommit) return;

        // Ctrl+C o Q
        if (key === "\u0003" || key.toLowerCase() === "q") {
            console.log("\nCerrando Validador FOMAG...");
            server.close(() => process.exit(0));
            setTimeout(() => process.exit(0), 300);
            return;
        }

        // R: abrir / recargar pagina
        if (key.toLowerCase() === "r") {
            console.log(`Abriendo ${urlActual} en el navegador...`);
            exec(`start "" "${urlActual}"`);
            return;
        }

        // G: commit y push
        if (key.toLowerCase() === "g") {
            ejecutarSubidaGit();
        }
    });
}

function iniciarEnPuerto(port) {
    server.once("error", (err) => {
        if (err.code === "EADDRINUSE") {
            iniciarEnPuerto(port + 1);
        } else {
            console.error("Error al iniciar servidor:", err);
            process.exit(1);
        }
    });

    server.listen(port, "127.0.0.1", () => {
        urlActual = `http://127.0.0.1:${port}`;
        mostrarAyudaConsola();
        exec(`start "" "${urlActual}"`);
        configurarAtajosTeclado();
    });
}

iniciarEnPuerto(START_PORT);
