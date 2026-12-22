import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl && !databaseUrl.startsWith("file:")) {
  console.log("Skipping SQLite template build because DATABASE_URL is not a file: URL.");
  process.exit(0);
}

const rootDir = process.cwd();
const templateDbPath = path.join(rootDir, "prisma", "template.db");
const templateJournalPath = `${templateDbPath}-journal`;

for (const filePath of [templateDbPath, templateJournalPath]) {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
  }
}

const prismaCli = path.join(rootDir, "node_modules", "prisma", "build", "index.js");
const tsxCli = path.join(rootDir, "node_modules", "tsx", "dist", "cli.mjs");
const buildEnv = {
  ...process.env,
  DATABASE_URL: "file:./template.db",
};

console.log("Creating SQLite template database (prisma/template.db)...");
execFileSync(process.execPath, [prismaCli, "db", "push", "--skip-generate", "--accept-data-loss"], {
  cwd: rootDir,
  env: buildEnv,
  stdio: "inherit",
});

console.log("Seeding SQLite template database...");
execFileSync(process.execPath, [tsxCli, "prisma/seed.ts"], {
  cwd: rootDir,
  env: buildEnv,
  stdio: "inherit",
});

console.log(`Template database ready at ${templateDbPath}`);
