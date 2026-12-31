/** Build and inspect a disposable copy. Never replace a shipped outfit here. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.argv.length > 3)
  throw new Error("Usage: npm run sleeves:preview -- [profile.json]");
const profile = process.argv[2] ? ["--profile", process.argv[2]] : [];
const mac = "/Applications/Blender.app/Contents/MacOS/Blender";
const blender = process.env.BLENDER || (existsSync(mac) ? mac : "blender");
const folder = mkdtempSync(join(tmpdir(), "brainpet-knit-"));
const file = join(folder, "mia.glb");
const sheet = join(folder, "elbows.png");
console.log("Preview directory", folder);
execFileSync(
  blender,
  [
    "-b",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "-P",
    "scripts/3d/fit-sleeves.py",
    "--",
    file,
    ...profile,
  ],
  {
    stdio: "inherit",
  },
);
execFileSync(
  process.execPath,
  ["scripts/check-household-sleeves.mjs", file, "--sheet", sheet],
  { stdio: "inherit" },
);
