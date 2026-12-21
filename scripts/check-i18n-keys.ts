import fs from "node:fs";
import path from "node:path";

const MESSAGES_DIR = path.resolve(process.cwd(), "messages");
const BASE_LOCALE = "pt";

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = ""
): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, nestedVal] of flattenKeys(
        value as Record<string, unknown>,
        fullKey
      )) {
        result.set(nestedKey, nestedVal);
      }
    } else if (typeof value === "string") {
      result.set(fullKey, value);
    } else {
      result.set(fullKey, String(value));
    }
  }
  return result;
}

function main() {
  const files = fs
    .readdirSync(MESSAGES_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  if (files.length === 0) {
    console.error("No message JSON files found in messages/.");
    process.exit(1);
  }

  const catalogs = new Map<string, Map<string, string>>();
  for (const file of files) {
    const locale = file.replace(/\.json$/, "");
    const content = fs.readFileSync(path.join(MESSAGES_DIR, file), "utf8");
    const parsed = JSON.parse(content) as Record<string, unknown>;
    catalogs.set(locale, flattenKeys(parsed));
  }

  const base = catalogs.get(BASE_LOCALE);
  if (!base) {
    console.error(`Base locale file messages/${BASE_LOCALE}.json not found.`);
    process.exit(1);
  }

  const allKeys = new Set<string>();
  for (const map of catalogs.values()) {
    for (const k of map.keys()) allKeys.add(k);
  }

  let hasErrors = false;
  for (const [locale, map] of catalogs.entries()) {
    const missing: string[] = [];
    const empty: string[] = [];

    for (const key of allKeys) {
      if (!map.has(key)) {
        missing.push(key);
      } else if (map.get(key)?.trim() === "") {
        empty.push(key);
      }
    }

    if (missing.length > 0) {
      hasErrors = true;
      console.error(
        `[i18n] messages/${locale}.json is missing ${missing.length} key(s):`
      );
      for (const k of missing.sort()) console.error(`  - ${k}`);
    }
    if (empty.length > 0) {
      hasErrors = true;
      console.error(
        `[i18n] messages/${locale}.json has ${empty.length} empty value(s):`
      );
      for (const k of empty.sort()) console.error(`  - ${k}`);
    }
  }

  if (hasErrors) {
    process.exit(1);
  }

  console.log(
    `[i18n] OK: ${catalogs.size} locale(s) (${Array.from(catalogs.keys()).join(
      ", "
    )}) validated with ${allKeys.size} matching keys.`
  );
}

main();
