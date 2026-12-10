import { existsSync, readFileSync } from 'node:fs';

// Minimal .env parser: KEY=value lines, # comments, optional surrounding quotes.
// Existing process.env values win, so a shell export can override the file.
export function parseEnvFile(text) {
  const values = {};

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const eq = line.indexOf('=');
    if (eq < 1) continue;

    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    values[key] = value;
  }

  return values;
}

export function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return { path: filePath, exists: false, keys: [] };
  }

  const values = parseEnvFile(readFileSync(filePath, 'utf8'));

  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return { path: filePath, exists: true, keys: Object.keys(values) };
}
