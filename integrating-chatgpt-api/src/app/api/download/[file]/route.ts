import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILES: Record<string, { label: string; type: string }> = {
  "luoai-setup-win-x64.exe": { label: "Windows 安裝檔（x64）", type: "application/vnd.microsoft.portable-executable" },
  "luoai-mac-arm64.zip": { label: "macOS 版（Apple Silicon）", type: "application/zip" },
  "luoai-mac-x64.zip": { label: "macOS 版（Intel）", type: "application/zip" },
};

const dir = path.join(process.cwd(), "dist");

/** Serves the desktop builds from the project's dist/ folder. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const meta = FILES[file];
  const full = path.join(dir, file);
  if (!meta || !existsSync(full)) return Response.json({ error: "Not found" }, { status: 404 });

  const size = statSync(full).size;
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": meta.type,
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
