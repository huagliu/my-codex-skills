#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { replaceSummarySections } from "./markdown_clean.js";

const RETRYABLE_WRITE_ERRORS = new Set(["EACCES", "EBUSY", "EPERM"]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseArgs(argv) {
  const args = [...argv];
  const markdownPath = args.shift();
  if (!markdownPath) {
    throw new Error("Usage: write_summary <markdown-path>");
  }
  return {
    markdownPath: path.resolve(markdownPath)
  };
}

async function writeFileWithRetry(targetPath, content, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await fs.writeFile(targetPath, content, "utf8");
      return;
    } catch (error) {
      if (attempt >= retries || !RETRYABLE_WRITE_ERRORS.has(error?.code)) {
        throw error;
      }
      await sleep(250 * (attempt + 1));
    }
  }
}

async function main() {
  const { markdownPath } = parseArgs(process.argv.slice(2));
  const payloadText = (await readStdin()).trim();
  if (!payloadText) {
    throw new Error("Expected summary JSON on stdin.");
  }

  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch (error) {
    throw new Error(`Invalid summary JSON: ${error instanceof Error ? error.message : String(error)}`);
  }

  const current = await fs.readFile(markdownPath, "utf8");
  const updated = replaceSummarySections(current, payload);
  await writeFileWithRetry(markdownPath, updated);
  console.log(`UPDATED | ${markdownPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
