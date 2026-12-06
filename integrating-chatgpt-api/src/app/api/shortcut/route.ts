export const dynamic = "force-dynamic";

/** Downloads a desktop shortcut that opens this luoai site. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const platform = url.searchParams.get("platform") === "mac" ? "mac" : "win";
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const origin = `${proto}://${host}`;

  if (platform === "mac") {
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>URL</key>
\t<string>${origin}/</string>
</dict>
</plist>
`;
    return new Response(body, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": 'attachment; filename="luoai.webloc"',
      },
    });
  }

  const body = `[InternetShortcut]\r\nURL=${origin}/\r\n`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/internet-shortcut; charset=utf-8",
      "Content-Disposition": 'attachment; filename="luoai.url"',
    },
  });
}
