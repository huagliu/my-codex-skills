---
name: youtube-transcript-summary
description: Extract a YouTube transcript with the project's src workflow, then write Overview, Core Points, and Keywords into the final Markdown file in the project outputs folder.
---

# YouTube Transcript Summary

## Purpose

Use this skill when the user provides a YouTube video URL and wants a Markdown note saved in the project output folder.

This skill covers only the transcript-first YouTube summary workflow.

- Use `src/` to extract the transcript.
- Do not use any local heuristic summarizer as the final summary.
- The final `Overview`, `Core Points`, and `Keywords` must be written by the model after reading the extracted transcript.

## Trigger

Use this skill when all of the following are true:

- The user provides a YouTube URL.
- The user wants a summary, core points, keywords, or a Markdown note.
- The user wants the result saved to the project output folder.

Do not use this skill for:

- general frontend or plugin debugging
- non-YouTube sites

## Inputs

Required input:

- one YouTube video URL

Optional input:

- a custom output directory, but only if the user explicitly asks for one

## Output Contract

Write one Markdown file into the caller workspace's `outputs/` directory unless the user explicitly asks for a different output directory.

Treat the caller workspace as the directory from which Codex received the user's request, not the skill's own source directory.

The final Markdown section order must be:

1. `## Overview`
2. `## Core Points`
3. `## Keywords`
4. `## Processing`
5. `## Transcript Text`
6. `## Timestamped Transcript`

The assistant must also report:

- whether execution succeeded
- the output file path

## Workflow

1. Parse and validate the YouTube URL.
2. Capture the caller workspace directory before resolving any skill paths.
3. Set `workspace-output-dir` to `<caller-workspace>/outputs` unless the user explicitly requests a different output directory.
4. Run the transcript extractor by referencing the CLI with an absolute or skill-relative path, while keeping `--out-dir` pointed at `workspace-output-dir`.
   Preferred pattern:
   `node <skill-dir>/src/cli.js "<youtube-url>" --out-dir "<caller-workspace>/outputs"`
5. Prefer the standard CLI command above as-is. The extractor already retries transient YouTube and network fetch failures internally, so do not add an outer manual retry unless the final failure message still indicates a transient transport problem.
6. If the extractor returns a transport-style failure such as `fetch failed`, first treat it as an environment issue rather than a content issue. In Codex, this often means the first run lacked network permission or hit a sandbox-related fetch restriction.
7. If that first run fails with a likely environment or network error, rerun the exact same extractor command with the required escalation or network approval instead of changing the URL, changing output directories, or inventing a summary from partial data.
8. Be aware that the extractor writes a failure Markdown file when a run fails. This is expected behavior from `src/`; the file is a diagnostic artifact, not proof that the whole workflow is unrecoverable.
9. If a later rerun succeeds for the same video, treat the successful Markdown as the authoritative output, tell the user that any earlier failure Markdown was a stale artifact from the failed attempt, and actively clean up that stale failure file during the same run.
10. Only remove a stale failure Markdown after a successful rerun and only when you have confirmed all of the following: it is for the same video ID, it has `Status: failure`, and the successful output for that same video ID is already present. Do not stop at a preference or suggestion here; perform the deletion as part of cleanup unless the delete itself is blocked by permissions or an active file lock.
11. Never write outputs into the skill source directory unless the user explicitly asks for that exact location.
12. Confirm that extraction succeeded and that the generated Markdown contains full `Transcript Text` and `Timestamped Transcript` sections.
13. Read the generated transcript from the output file.
14. Ignore any placeholder text in `Overview`, `Core Points`, and `Keywords`.
15. Use the model to write:
   - one concise `Overview`
   - 3 to 5 strong `Core Points`
   - 5 to 8 meaningful `Keywords`
16. Prepare a JSON object with exactly these keys: `overview`, `keyPoints`, `keywords`.
17. Rewrite the Markdown with the summary writer instead of manually editing the file unless the writer path is conclusively blocked. In Codex on Windows, prefer generating the temporary summary payload with a direct UTF-8 file-write API from the start rather than attempting `apply_patch` or another sandbox-sensitive helper first, then continue with the official summary writer workflow.
18. On Windows, do not send non-ASCII summary JSON through a PowerShell here-string or a plain PowerShell text pipeline unless you have explicitly set UTF-8 end-to-end and verified it. Those paths can silently degrade Chinese and other Unicode text into `?` before `write_summary.js` reads stdin.
19. For non-ASCII summaries on Windows, the recommended path is to write the summary JSON to a temporary UTF-8 file first, then hand that file to the official writer through a UTF-8-safe pipe. Avoid treating `apply_patch` as part of the preferred path for this payload generation. Acceptable UTF-8-safe handoffs include:
   - writing UTF-8 JSON to a temporary file and having Node read that file as UTF-8 before invoking `write_summary.js`
   - or piping only after you have explicitly set UTF-8 console/stdin encoding and verified the written Markdown is not corrupted
20. Do not assume `UPDATED | ...` means the text encoding survived. After writer completion, re-open the Markdown and verify that the `Overview`, `Core Points`, and `Keywords` sections still contain the intended non-ASCII characters.
21. If the writer succeeded but the re-opened Markdown shows `?` or mojibake, treat that as an encoding failure and retry with a safer transport method instead of keeping the corrupted output.
22. If the writer path is blocked by a transient file lock or Windows write timing issue, retry the writer before falling back. If the writer remains unavailable after a reasonable retry, only then use a manual edit path that preserves the same section structure.
23. If you create a temporary summary JSON file for a UTF-8-safe handoff, delete it after the Markdown has been verified. In Codex on Windows, this temp JSON should generally be treated as the normal path rather than a fallback.
24. Report success or failure and provide the output path.
25. On Windows in Codex, prefer a direct PowerShell-to-Node UTF-8 pipe over `node -e` wrappers that spawn `write_summary.js` via `child_process.execFileSync(...)`. In this environment, the nested Node spawn can fail with `EPERM` even when `node <skill-dir>/src/write_summary.js ...` itself is allowed.
26. If you must retry summary writeback, keep the JSON transport and the writer invocation simple: one PowerShell process, explicit UTF-8 console settings, `Get-Content -Raw -Encoding utf8`, and a direct pipe into `node <skill-dir>/src/write_summary.js <markdown-path>`.

## Recommended Rewrite Command

When the transcript Markdown already exists and you only need to rewrite `Overview`, `Core Points`, and `Keywords`, prefer this Windows-safe default pattern. Prepare the summary JSON as a UTF-8 temp file first, then run:

```powershell
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding utf8 "<summary-json-path>" |
  node "<skill-dir>/src/write_summary.js" "<markdown-path>"
```

Recommended usage notes:

- `<summary-json-path>` should be a UTF-8 JSON file containing exactly `overview`, `keyPoints`, and `keywords`.
- Prefer this command after writing the JSON with an explicit UTF-8 API such as `[System.IO.File]::WriteAllText(..., [System.Text.UTF8Encoding]::new($false))`.
- Re-open the Markdown after the command finishes and verify the Chinese text is intact.
- If this succeeds, remove the temporary JSON file.

## Summary Rules

When writing the final summary:

- Base it on the actual `Transcript Text`, not on heuristics.
- Prefer semantic compression over copying transcript sentences.
- Remove filler, sponsor-style chatter, and repetitive call-to-action language unless it is central to the video.
- Keep `Overview` to one short paragraph.
- Keep `Core Points` focused on the main claims, steps, features, or conclusions.
- Keep `Keywords` specific and useful; avoid generic words like `video`, `thing`, `good`, `people`.

## Failure Handling

If transcript extraction fails:

1. Check the final failure message written by the extractor.
2. Treat invalid URLs and confirmed missing captions as terminal failures.
3. Treat transport-style failures such as `fetch failed` as likely environment, permission, or network issues and report them accurately.
4. If the failure looks environmental and the platform supports an escalated rerun, retry with the required permission before treating the run as finally failed.
5. Keep the failure Markdown produced by `src/` when the run remains failed.
6. Do not invent a summary.
7. Tell the user the run failed and provide the failure file path.

If transcript extraction first fails and then succeeds on rerun:

1. Keep the successful Markdown as the canonical output.
2. Remove the stale failure Markdown for the same video ID once you have confirmed the successful file exists and contains the transcript sections. If cleanup is blocked, report that explicitly instead of leaving the stale failure file unmentioned.
3. Mention briefly that the earlier failure file was created by the failed attempt and was cleaned up after recovery.

If extraction succeeds but the transcript is poor quality:

1. Still write the Markdown file.
2. Base the summary on the usable content.
3. Mention the quality limitation in the final response if it materially affects confidence.

If rewriting the Markdown fails:

1. Confirm that the writer script was used instead of a manual edit path.
2. On Windows, explicitly check whether a non-UTF-8 PowerShell pipeline or here-string corrupted the JSON before it reached `write_summary.js`.
3. Also check for Windows file-lock timing issues if the writer could not overwrite the Markdown even though the path was correct.
4. Also check whether the failed attempt used a nested `node -e` plus `child_process.execFileSync(...)` wrapper; if so, retry with the recommended direct pipe command before assuming the writer itself is blocked.
5. Retry with a UTF-8-safe transport path and verify the written Markdown contents after the retry. Prefer a direct UTF-8 file write for the temporary JSON as the standard preparation step instead of attempting `apply_patch` first or treating helper-tool issues as writer failures.
6. Only fall back to manual editing if the writer path is still blocked after retries.
7. Report the write failure clearly and include the output file path.

## Notes

Relevant project files:

- `src/cli.js`
- `src/index.js`
- `src/youtube.js`
- `src/write_summary.js`
- `src/markdown_clean.js`
- `src/utils_clean.js`