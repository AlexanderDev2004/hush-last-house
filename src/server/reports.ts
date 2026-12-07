import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

const DEFAULT_REPO = "AlexanderDev2004/hush-last-house";
const MAX_BODY_BYTES = 30 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 4;
const COOLDOWN_MS = 20_000;
const ALLOWED_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
  ".mp4", ".mov", ".webm",
]);

const lastReportByAddress = new Map<string, number>();

export class ReportError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ReportError";
    this.status = status;
  }
}

export interface ReportAttachment {
  name: string;
  buffer: Buffer;
}

export interface PreparedReport {
  title: string;
  body: string;
  attachments: ReportAttachment[];
}

export interface ReportResult {
  url: string;
  warning?: string;
}

function asText(value: unknown, field: string): string {
  if (typeof value !== "string") throw new ReportError(`${field} is required.`);
  return value.trim();
}

function readDataUrl(value: unknown, name: string): Buffer {
  if (typeof value !== "string") throw new ReportError(`${name} has no file data.`);
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(value);
  if (!match) throw new ReportError(`${name} is not a valid upload.`);
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) throw new ReportError(`${name} is empty.`);
  if (buffer.length > MAX_FILE_BYTES) {
    throw new ReportError(`${name} is larger than 10 MB.`);
  }
  return buffer;
}

function cleanFileName(value: unknown, index: number): string {
  const original = typeof value === "string" ? basename(value) : `attachment-${index + 1}`;
  const safe = original.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "") || `attachment-${index + 1}`;
  const extension = extname(safe).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new ReportError(`${safe} is not a supported image or video file.`);
  }
  return `${index + 1}-${safe}`.slice(-100);
}

export function prepareReport(input: unknown): PreparedReport {
  if (!input || typeof input !== "object") throw new ReportError("The report payload is invalid.");
  const raw = input as Record<string, unknown>;
  const kind = raw.kind === "feature" ? "feature" : raw.kind === "bug" ? "bug" : null;
  if (!kind) throw new ReportError("Choose Bug or Feature request.");

  const title = asText(raw.title, "A subject").replace(/\s+/g, " ");
  if (!title) throw new ReportError("A subject is required.");
  if (title.length > 120) throw new ReportError("Keep the subject under 120 characters.");

  const description = asText(raw.description, "Details");
  if (!description) throw new ReportError("Describe what happened.");
  if (description.length > 8000) throw new ReportError("Keep the details under 8,000 characters.");

  const rawAttachments = Array.isArray(raw.attachments) ? raw.attachments : [];
  if (rawAttachments.length > MAX_FILES) throw new ReportError("Attach at most 4 files.");
  let totalBytes = 0;
  const attachments = rawAttachments.map((item, index) => {
    if (!item || typeof item !== "object") throw new ReportError("An attachment is invalid.");
    const attachment = item as Record<string, unknown>;
    const name = cleanFileName(attachment.name, index);
    const buffer = readDataUrl(attachment.data, name);
    totalBytes += buffer.length;
    if (totalBytes > MAX_TOTAL_FILE_BYTES) throw new ReportError("Attachments must total 20 MB or less.");
    return { name, buffer };
  });

  const label = kind === "bug" ? "Bug" : "Feature request";
  const body = [
    `**Type:** ${label}`,
    "",
    description,
    "",
    "---",
    "Submitted from HUSH.",
  ].join("\n");

  return {
    title: `[${kind === "bug" ? "Bug" : "Feature"}] ${title}`,
    body,
    attachments,
  };
}

function runGh(args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.GH_CLI_PATH || "gh", args, {
      env: process.env,
      shell: false,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(() => reject(new ReportError("GitHub did not answer in time. Try again.", 504)));
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on("error", (error) => {
      finish(() => reject(new ReportError(
        error.message.includes("ENOENT")
          ? "GitHub CLI is not installed on the server."
          : "Could not run the GitHub CLI.",
        503,
      )));
    });
    child.on("close", (code) => {
      finish(() => resolve({ code: code ?? 1, stdout, stderr }));
    });
  });
}

export async function createReportIssue(prepared: PreparedReport): Promise<ReportResult> {
  const directory = await mkdtemp(join(tmpdir(), "hush-report-"));
  try {
    const bodyPath = join(directory, "report.md");
    await writeFile(bodyPath, prepared.body, "utf8");
    const attachmentPaths: string[] = [];
    for (const attachment of prepared.attachments) {
      const path = join(directory, attachment.name);
      await writeFile(path, attachment.buffer);
      attachmentPaths.push(path);
    }

    const args = [
      "issue", "create",
      "--repo", process.env.REPORT_REPO || DEFAULT_REPO,
      "--title", prepared.title,
      "--body-file", bodyPath,
    ];
    for (const path of attachmentPaths) args.push("--attach", path);

    const result = await runGh(args, 90_000);
    const url = result.stdout.match(/https:\/\/github\.com\/[^\s]+\/issues\/\d+/)?.[0];
    if (!url) {
      const detail = result.stderr.trim();
      if (/not logged in|authentication|gh auth login|HTTP 401|HTTP 403/i.test(detail)) {
        throw new ReportError("Report submission is not configured on this server. Set GH_TOKEN.", 503);
      }
      throw new ReportError(detail || "GitHub did not return an issue URL.", 502);
    }
    return result.code === 0
      ? { url }
      : { url, warning: "The issue was created, but one or more attachments failed to upload." };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(new ReportError("That report is too large.", 413));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new ReportError("The report payload is not valid JSON.", 400));
      }
    });
    req.on("error", reject);
  });
}

export async function handleReportRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return;
    }
    const address = req.socket.remoteAddress ?? "unknown";
    const last = lastReportByAddress.get(address);
    if (last && Date.now() - last < COOLDOWN_MS) {
      sendJson(res, 429, { ok: false, error: "Please wait a moment before sending another report." });
      return;
    }
    const input = await readJson(req, MAX_BODY_BYTES);
    const prepared = prepareReport(input);
    lastReportByAddress.set(address, Date.now());
    const result = await createReportIssue(prepared);
    sendJson(res, 201, { ok: true, ...result });
  } catch (error) {
    const known = error instanceof ReportError;
    sendJson(res, known ? error.status : 500, {
      ok: false,
      error: known ? error.message : "Could not create the GitHub issue.",
    });
  }
}
