const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const AUTH_DIR = path.join(ROOT, "auth");

/**
 * Load JSON cookies and convert to Playwright format.
 * Returns empty array if cookie file doesn't exist.
 */
function loadForPlaywright(filename) {
  const cookiesPath = path.join(AUTH_DIR, filename);
  if (!fs.existsSync(cookiesPath)) return [];
  const raw = JSON.parse(fs.readFileSync(cookiesPath));
  return raw.map((c) => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path,
    httpOnly: c.httpOnly,
    secure: c.secure,
    sameSite:
      c.sameSite === "no_restriction"
        ? "None"
        : c.sameSite === "lax"
          ? "Lax"
          : "Strict",
    expires: c.expirationDate ? Math.floor(c.expirationDate) : undefined,
  }));
}

/**
 * Convert JSON cookies to Netscape format (for yt-dlp).
 * Returns the path to the txt file, or null if JSON doesn't exist.
 */
function ensureNetscape(filename) {
  const jsonPath = path.join(AUTH_DIR, filename);
  const txtPath = jsonPath.replace(/\.json$/, ".txt");
  if (!fs.existsSync(jsonPath)) return null;
  if (fs.existsSync(txtPath)) return txtPath;
  const cookies = JSON.parse(fs.readFileSync(jsonPath));
  const lines = ["# Netscape HTTP Cookie File"];
  for (const c of cookies) {
    const httpOnly = c.httpOnly ? "#HttpOnly_" : "";
    const domain = c.domain.startsWith(".") ? c.domain : "." + c.domain;
    const path_ = c.path || "/";
    const secure = c.secure ? "TRUE" : "FALSE";
    const expiry = c.expirationDate ? Math.floor(c.expirationDate) : "0";
    lines.push(
      `${httpOnly}${domain}\tTRUE\t${path_}\t${secure}\t${expiry}\t${c.name}\t${c.value}`,
    );
  }
  fs.writeFileSync(txtPath, lines.join("\n"));
  return txtPath;
}

module.exports = { loadForPlaywright, ensureNetscape };
