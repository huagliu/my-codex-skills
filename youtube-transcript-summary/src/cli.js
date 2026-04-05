#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { runWorkflow } from "./index.js";

function parseArgs(argv) {
  const args = [...argv];
  const positionals = [];
  let outputDir = path.join(process.cwd(), "outputs");

  while (args.length) {
    const current = args.shift();
    if (current === "--out-dir") {
      const next = args.shift();
      if (!next) {
        throw new Error("Missing value for --out-dir.");
      }
      outputDir = path.resolve(next);
      continue;
    }
    positionals.push(current);
  }

  const url = positionals[0];
  if (!url) {
    throw new Error("Usage: summarize-youtube <youtube-url> [--out-dir <path>]");
  }

  return { url, outputDir };
}

async function main() {
  try {
    const { url, outputDir } = parseArgs(process.argv.slice(2));
    const result = await runWorkflow(url, { outputDir });

    if (result.status === "success") {
      console.log(`SUCCESS | ${result.title} | ${result.outputPath}`);
      process.exitCode = 0;
      return;
    }

    console.log(`FAILURE | ${result.videoId} | ${result.outputPath} | ${result.error}`);
    process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

main();
