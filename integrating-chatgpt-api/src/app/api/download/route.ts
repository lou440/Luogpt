import { existsSync, statSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

const FILES = [
  { file: "luoai-setup-win-x64.exe", label: "Windows 安裝檔（x64）" },
  { file: "luoai-mac-arm64.zip", label: "macOS 版（Apple Silicon）" },
  { file: "luoai-mac-x64.zip", label: "macOS 版（Intel）" },
];

/** Lists the desktop builds that are available for download. */
export async function GET() {
  const dir = path.join(process.cwd(), "dist");
  const files = FILES.filter((f) => existsSync(path.join(dir, f.file))).map((f) => ({
    ...f,
    size: statSync(path.join(dir, f.file)).size,
  }));
  return Response.json({ files });
}
