import { safeFetchPublicText } from "./url-safety";

interface RobotsRule {
  allow: boolean;
  pattern: string;
}

interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

function parseRobotsTxt(content: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasUserAgent = false;

  for (const rawLine of content.split(/\r?\n/)) {
    const commentIdx = rawLine.indexOf("#");
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === "user-agent") {
      if (!current || !lastWasUserAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasUserAgent = true;
      continue;
    }

    lastWasUserAgent = false;
    if (!current) continue;

    if (directive === "disallow" && value) {
      current.rules.push({ allow: false, pattern: value });
    } else if (directive === "allow" && value) {
      current.rules.push({ allow: true, pattern: value });
    }
  }

  return groups;
}

function matchRobotsPattern(pathAndQuery: string, pattern: string): boolean {
  const hasEndAnchor = pattern.endsWith("$");
  const core = hasEndAnchor ? pattern.slice(0, -1) : pattern;
  const escaped = core
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}${hasEndAnchor ? "$" : ""}`);
  return regex.test(pathAndQuery);
}

/**
 * Evaluates a robots.txt body for a given URL path (`pathname + search`).
 * Prefers rules targeting `FornoLabImporter` over wildcard `*` rules,
 * using longest-match precedence (Allow wins ties).
 */
export function isPathAllowedByRobotsTxt(
  robotsTxt: string,
  pathAndQuery: string,
  userAgentToken = "fornolabimporter"
): boolean {
  const groups = parseRobotsTxt(robotsTxt);
  const uaLower = userAgentToken.toLowerCase();

  let matchedRules: RobotsRule[] = [];
  const specificGroups = groups.filter((g) =>
    g.agents.some((agent) => agent !== "*" && uaLower.includes(agent))
  );

  if (specificGroups.length > 0) {
    matchedRules = specificGroups.flatMap((g) => g.rules);
  } else {
    const wildcardGroups = groups.filter((g) => g.agents.includes("*"));
    matchedRules = wildcardGroups.flatMap((g) => g.rules);
  }

  if (matchedRules.length === 0) return true;

  let bestLength = -1;
  let bestAllow = true;

  for (const rule of matchedRules) {
    if (!matchRobotsPattern(pathAndQuery, rule.pattern)) continue;
    const len = rule.pattern.replace(/\$$/, "").length;
    if (len > bestLength || (len === bestLength && rule.allow)) {
      bestLength = len;
      bestAllow = rule.allow;
    }
  }

  return bestAllow;
}

/**
 * Checks `/robots.txt` for the target origin using SSRF-safe fetching.
 * If `/robots.txt` is unreachable (404/network error), defaults to allowed
 * per standard crawler convention; if a valid robots.txt explicitly blocks
 * the path, returns `false`.
 */
export async function checkRobotsTxtAllowsUrl(targetUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const robotsUrl = `${parsed.origin}/robots.txt`;
    const res = await safeFetchPublicText(robotsUrl, {
      timeoutMs: 3_000,
      maxBytes: 256 * 1024,
      maxRedirects: 2,
      accept: "text/plain,*/*;q=0.5",
    });

    if (!res.ok) {
      // No robots.txt (404/unavailable): treat as allowed
      return true;
    }

    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return isPathAllowedByRobotsTxt(res.body, pathAndQuery);
  } catch {
    return true;
  }
}
