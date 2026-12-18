import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const args = process.argv.slice(2);
function getArg(flag) {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : null;
}

const apiBase = getArg("--api") || `http://127.0.0.1:${process.env.LOCAL_SERVER_PORT || 8787}`;
const email = getArg("--email") || process.env.GHOST_ADMIN_EMAIL;
const token = getArg("--token") || process.env.GHOST_ADMIN_BOOTSTRAP_TOKEN;
const displayName = getArg("--name") || "Lead Archivist";

if (!email || !token) {
  console.error(
    "Usage: node scripts/bootstrap-admin.mjs --email <admin-email> --token <bootstrap-token> [--name <displayName>]"
  );
  process.exit(1);
}

const rl = readline.createInterface({ input, output });
const password = await rl.question("Enter initial admin password (min 10 characters): ");
rl.close();

if (!password || password.length < 10) {
  console.error("Password must be at least 10 characters.");
  process.exit(1);
}

const res = await fetch(`${apiBase}/api/auth/bootstrap-admin`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email,
    password,
    displayName,
    bootstrapToken: token,
  }),
});

const data = await res.json();
if (!res.ok) {
  console.error("Admin bootstrap failed:", data.error || res.status);
  process.exit(1);
}

console.log(`Admin account ready: ${data.user.email} (role: ${data.user.role})`);
