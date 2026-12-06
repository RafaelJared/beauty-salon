// Crea un usuario del personal (por ejemplo, el primer administrador).
//
//   npm run create-admin
//
// Pide los datos y la contraseña SIN mostrarla e imprime una sentencia SQL
// para pegar en Supabase → SQL Editor. La contraseña nunca se guarda: solo su hash.
import { randomBytes, scryptSync } from "node:crypto";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

function askHidden(question) {
  return new Promise((resolve) => {
    stdout.write(question);
    let value = "";
    const onData = (buf) => {
      for (const ch of buf.toString("utf8")) {
        if (ch === "\r" || ch === "\n") { stdin.setRawMode?.(false); stdin.pause(); stdin.off("data", onData); stdout.write("\n"); return resolve(value); }
        if (ch === "\u0003") process.exit(1);
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1); else value += ch;
      }
    };
    stdin.setRawMode?.(true); stdin.resume(); stdin.on("data", onData);
  });
}

const rl = createInterface({ input: stdin, output: stdout });
const username = (await rl.question("Usuario (minúsculas, ej. rafael.admin): ")).trim().toLowerCase();
const display = (await rl.question("Nombre visible: ")).trim();
const email = (await rl.question("Correo (opcional, Enter para omitir): ")).trim().toLowerCase();
rl.close();
if (!/^[a-z0-9._-]{3,40}$/.test(username)) { console.error("Usuario inválido."); process.exit(1); }
if (!display || display.length > 80) { console.error("Nombre inválido."); process.exit(1); }
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error("Correo inválido."); process.exit(1); }

const pw = await askHidden("Contraseña (mín. 12 caracteres): ");
if (pw.length < 12 || /^\d+$/.test(pw)) { console.error("La contraseña debe tener al menos 12 caracteres y no solo números."); process.exit(1); }
if ((await askHidden("Repite la contraseña: ")) !== pw) { console.error("No coinciden."); process.exit(1); }

const N = 2 ** 15, r = 8, p = 3, salt = randomBytes(16);
const hash = ["scrypt", N, r, p, salt.toString("base64"),
  scryptSync(pw, salt, 64, { N, r, p, maxmem: 128 * 1024 * 1024 }).toString("base64")].join(":");
const q = (s) => `'${s.replace(/'/g, "''")}'`;

console.log("\nPega esto en Supabase → SQL Editor:\n");
console.log(`INSERT INTO staff_users (username, display_name, email, password_hash, role)\nVALUES (${q(username)}, ${q(display)}, ${email ? q(email) : "NULL"}, ${q(hash)}, 'admin');\n`);
console.log("Al entrar por primera vez, la agenda te pedirá activar la verificación en dos pasos");
console.log("y te mostrará 10 códigos de recuperación: guárdalos en un lugar seguro.");
