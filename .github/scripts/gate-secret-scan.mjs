#!/usr/bin/env node
import { spawn } from "node:child_process";

const MAX_BYTES = 16_000_000;

function scanBatches(diff) {
  const sections = [];
  let section = [];
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("diff --git ") && section.length > 0) {
      sections.push(section);
      section = [];
    }
    section.push(line);
  }
  sections.push(section);

  const batches = [""];
  for (const lines of sections) {
    const additions = lines
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1))
      .join("\n");
    if (!additions) continue;
    const current = batches[batches.length - 1];
    const combined = current ? `${current}\n${additions}` : additions;
    if (current && Buffer.byteLength(combined) > MAX_BYTES) batches.push(additions);
    else batches[batches.length - 1] = combined;
  }
  return batches;
}

function scan(additions) {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [
      "bin/gstack-redact",
      "--repo-visibility", "public",
      "--json",
      "--max-bytes", String(MAX_BYTES),
    ], { shell: false, windowsHide: true, stdio: ["pipe", "pipe", "inherit"] });
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    // An individually oversized file makes the scanner exit before consuming
    // stdin. EPIPE is that refusal in flight; the report carries the verdict.
    child.stdin.on("error", (error) => {
      if (error.code !== "EPIPE") reject(error);
    });
    child.stdin.end(additions);
    child.once("error", reject);
    child.once("close", (code) => {
      try {
        resolve({ report: JSON.parse(stdout), code });
      } catch {
        resolve({ report: null, code });
      }
    });
  });
}

let diff = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { diff += chunk; });
process.stdin.once("end", async () => {
  let high = 0;
  let medium = 0;
  let failed = false;
  for (const batch of scanBatches(diff)) {
    const { report, code } = await scan(batch);
    if (!report) {
      console.log(`credential scan: 1 high, 0 advisory (scanner emitted no report, exit ${code} — fail-closed)`);
      process.exitCode = 1;
      return;
    }
    high += Number(report.counts?.HIGH ?? 0);
    medium += Number(report.counts?.MEDIUM ?? 0);
    failed ||= Boolean(report.oversize) || ![0, 2, 3].includes(code);
  }
  console.log(`credential scan: ${high} high, ${medium} advisory`);
  process.exitCode = high > 0 || failed ? 1 : 0;
});
