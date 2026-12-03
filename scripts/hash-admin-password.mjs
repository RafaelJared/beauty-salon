// Genera los valores para las variables de entorno del panel de administración.
//
//   node scripts/hash-admin-password.mjs
//
// Pide la contraseña sin mostrarla en pantalla (no queda en el historial)
// e imprime ADMIN_PASSWORD_HASH y un ADMIN_SESSION_SECRET aleatorio.
// Copia ambos en Vercel → Project → Settings → Environment Variables.

import { randomBytes, scryptSync } from "node:crypto";
import { stdin, stdout } from "node:process";

// Parámetros scrypt recomendados por OWASP (N=2^15, r=8, p=3)
const N = 2 ** 15, r = 8, p = 3, KEYLEN = 64;

function askHidden(question) {
  return new Promise((resolve) => {
    stdout.write(question);
    let value = "";
    const onData = (buf) => {
      for (const ch of buf.toString("utf8")) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode?.(false); stdin.pause(); stdin.off("data", onData);
          stdout.write("\n"); return resolve(value);
        }
        if (ch === "\u0003") process.exit(1);                 // Ctrl+C
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.setRawMode?.(true); stdin.resume(); stdin.on("data", onData);
  });
}

const pw = await askHidden("Nueva contraseña de administrador (mín. 12 caracteres): ");
if (pw.length < 12) { console.error("La contraseña debe tener al menos 12 caracteres."); process.exit(1); }
const again = await askHidden("Repite la contraseña: ");
if (pw !== again) { console.error("Las contraseñas no coinciden."); process.exit(1); }

const salt = randomBytes(16);
const hash = scryptSync(pw, salt, KEYLEN, { N, r, p, maxmem: 128 * 1024 * 1024 });

console.log("\nADMIN_PASSWORD_HASH=" + ["scrypt", N, r, p, salt.toString("base64"), hash.toString("base64")].join(":"));
console.log("ADMIN_SESSION_SECRET=" + randomBytes(48).toString("base64url"));
console.log("\nNo compartas estos valores ni los subas al repositorio.");
