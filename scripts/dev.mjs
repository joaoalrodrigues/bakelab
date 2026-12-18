import { spawn } from "node:child_process";
import net from "node:net";
import { createRequire } from "node:module";
import dotenv from "dotenv";
import { expand } from "dotenv-expand";

expand(dotenv.config({ quiet: true }));

const require = createRequire(import.meta.url);

function parsePort(raw, fallback) {
  const parsed = raw ? Number.parseInt(String(raw).trim(), 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535
    ? parsed
    : fallback;
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: process.env,
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `Comando "${command} ${args.join(" ")}" finalizou com código ${code ?? "desconhecido"}.`
          )
        );
      }
    });
  });
}

function probeTcp(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const done = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function probeHttp(url, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForCheck(label, checkFn, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkFn()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(
    `Tempo esgotado aguardando ${label} responder após ${Math.round(timeoutMs / 1000)}s.`
  );
}

async function main() {
  const pgHost = process.env.POSTGRES_HOST?.trim() || "127.0.0.1";
  const pgPort = parsePort(process.env.POSTGRES_PORT, 5432);
  const mailSmtpPort = parsePort(process.env.MAILCATCHER_SMTP_PORT, 1025);
  const mailWebPort = parsePort(process.env.MAILCATCHER_WEB_PORT, 1080);

  console.log("Subindo serviços de desenvolvimento (PostgreSQL + MailCatcher)...");
  await runCommand("docker", ["compose", "up", "-d", "--wait"]);

  console.log("Aguardando PostgreSQL e MailCatcher responderem...");
  await Promise.all([
    waitForCheck(`PostgreSQL (${pgHost}:${pgPort})`, () =>
      probeTcp(pgHost, pgPort)
    ),
    waitForCheck(`MailCatcher SMTP (127.0.0.1:${mailSmtpPort})`, () =>
      probeTcp("127.0.0.1", mailSmtpPort)
    ),
    waitForCheck(`MailCatcher Web (http://127.0.0.1:${mailWebPort})`, () =>
      probeHttp(`http://127.0.0.1:${mailWebPort}/`)
    ),
  ]);

  console.log(
    `Serviços prontos! PostgreSQL em ${pgHost}:${pgPort} · MailCatcher em http://localhost:${mailWebPort} (SMTP :${mailSmtpPort}).`
  );

  const nextBin = require.resolve("next/dist/bin/next");
  const nextArgs = ["dev", ...process.argv.slice(2)];
  const nextChild = spawn(process.execPath, [nextBin, ...nextArgs], {
    stdio: "inherit",
    env: process.env,
  });

  const forwardSignal = (signal) => {
    if (!nextChild.killed) {
      nextChild.kill(signal);
    }
  };

  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  nextChild.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(
    "\n[dev] Não foi possível iniciar o ambiente de desenvolvimento:",
    err instanceof Error ? err.message : err
  );
  console.error(
    "[dev] Verifique se o Docker está em execução ou use `npm run dev:next` se estiver usando um banco externo."
  );
  process.exit(1);
});
