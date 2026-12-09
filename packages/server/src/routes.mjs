// Product maps use URL patterns, including Next.js dynamic segments.
function parameter(segment) {
  const optional = /^\[\[\.\.\.([\w-]+)\]\]$/.exec(segment);
  if (optional) return { name: optional[1], kind: 'optional' };
  const catchAll = /^\[\.\.\.([\w-]+)\]$/.exec(segment);
  if (catchAll) return { name: catchAll[1], kind: 'catchAll' };
  const single = /^(?:\[([\w-]+)\]|:([\w-]+))$/.exec(segment);
  return single ? { name: single[1] ?? single[2], kind: 'single' } : null;
}

const segmentsOf = (path) => path.replace(/\/$/, '').split('/');
const escape = (segment) => segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(pattern) {
  let rank = '';
  const parts = segmentsOf(pattern).map((segment, index) => {
    const slash = index === 0 ? '' : '/';
    switch (parameter(segment)?.kind) {
      case 'optional': rank += '0'; return `(?:${slash}[^/]+(?:/[^/]+)*)?`;
      case 'catchAll': rank += '1'; return `${slash}[^/]+(?:/[^/]+)*`;
      case 'single': rank += '2'; return `${slash}[^/]+`;
      default: rank += '3'; return slash + escape(segment);
    }
  });
  return { regex: new RegExp(`^${parts.join('')}/?$`), rank: rank + '4' };
}

export function routeMatches(pattern, path) {
  return pattern === path || (!!path && compile(pattern).regex.test(path));
}

export function findRoute(map, path) {
  const routes = map.routes ?? [];
  const exact = routes.find((route) => route.path === path);
  if (exact || !path) return exact ?? null;

  // A literal wins over a single parameter, then catch-alls, at the first differing segment.
  let best = null;
  let bestRank = '';
  for (const route of routes) {
    const { regex, rank } = compile(route.path);
    if (rank > bestRank && regex.test(path)) {
      best = route;
      bestRank = rank;
    }
  }
  return best;
}

function encodeSegment(value) {
  if (typeof value !== 'string' || !value || value === '.' || value === '..' || /[/\\]/.test(value)) return null;
  try {
    return encodeURIComponent(value);
  } catch {
    return null;
  }
}

export function resolveRoute(pattern, params = {}) {
  const result = [];
  for (const segment of pattern.split('/')) {
    const param = parameter(segment);
    if (!param) {
      result.push(segment);
      continue;
    }

    const value = Object.hasOwn(params, param.name) ? params[param.name] : undefined;
    if (param.kind === 'optional' && value === undefined) continue;
    const values = param.kind === 'single' ? [value] : value;
    if (!Array.isArray(values)) return null;
    if (values.length === 0 && param.kind !== 'optional') return null;
    const encoded = values.map(encodeSegment);
    if (encoded.includes(null)) return null;
    result.push(...encoded);
  }
  return result.join('/') || '/';
}
