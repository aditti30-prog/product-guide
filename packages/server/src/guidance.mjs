// Host-side guidance policy; no model call and no browser-provided permissions.
import { elementAccess, hasAccess } from './core.mjs';
import { findRoute, resolveRoute } from './routes.mjs';

export function safePath(path) {
  if (typeof path !== 'string' || path.length > 500 || !/^\/(?!\/)/.test(path) || /[\\?#\u0000-\u0020]/.test(path)) return false;
  try {
    return !path.split('/').some(segment => {
      const value = decodeURIComponent(segment);
      return value === '.' || value === '..' || /[\\/\u0000-\u001f]/.test(value);
    });
  } catch {
    return false;
  }
}

export function approvedAnchor(anchor) {
  if (!anchor || anchor.proposed || typeof anchor !== 'object') return null;
  const valid = value => typeof value === 'string' && value.trim().length > 0
    && value.length <= 200 && !/[\u0000-\u001f]/.test(value);
  if (['testid', 'id', 'guide-id'].includes(anchor.type) && valid(anchor.value)) {
    return { type: anchor.type, value: anchor.value };
  }
  if (anchor.type === 'role' && valid(anchor.role) && valid(anchor.name)) {
    return { type: 'role', role: anchor.role, name: anchor.name };
  }
  return null;
}

// Project only validated steps. A deferred destination is an approved route
// template, not a URL, record grant, or permission to generate a URL.
export function createGuidancePolicy({ runtimeMap, allowPath }) {
  if (typeof allowPath !== 'function') throw TypeError('Host-owned allowPath required');
  const elements = new Map(runtimeMap.elements.map(element => [element.id, element]));
  const pathAllowed = path => safePath(path) && allowPath(path) === true;

  function project({ steps, link }) {
    const requested = Array.isArray(steps) ? steps : [];
    const highlights = requested.map(step => {
      const element = elements.get(step?.elementId);
      if (!element || element.route !== step.route || !approvedAnchor(element.anchor)) return null;
      const route = runtimeMap.routes.find(entry => entry.path === element.route);
      if (!route) return null;

      // Only unresolved required parameters may defer binding. An invalid or
      // explicitly disallowed concrete path must not be converted to a wildcard.
      const deferred = step.path === null && resolveRoute(route.path, {}) === null;
      const concrete = pathAllowed(step.path) && findRoute(runtimeMap, step.path) === route;
      if (!deferred && !concrete) return null;
      return { id: element.id, label: element.label, route: route.path, path: step.path };
    });
    const destination = pathAllowed(link?.path) ? findRoute(runtimeMap, link.path) : null;
    const navigation = destination ? { path: link.path, label: destination.label } : null;
    const complete = highlights.every(Boolean) ? highlights : [];
    return complete.length || navigation ? { highlights: complete, navigation } : null;
  }

  // Call from an authenticated host endpoint. The requested pathname is a hint,
  // and route parameters must be freshly resolved by the server for that record.
  function authorize({ id, path, user, context }) {
    const element = elements.get(id);
    const route = pathAllowed(path) ? findRoute(runtimeMap, path) : null;
    const correctPage = element && route && context?.route === path && element.route === route.path;
    if (!correctPage || !user || !hasAccess(route, user).ok) return null;

    const params = context.routeParams ?? {};
    if (resolveRoute(route.path, params) !== path) return null;
    const scoped = {
      ...user,
      routeParams: params,
      elementAvailability: context.elementAvailability ?? {},
    };
    if (!elementAccess(element, scoped, runtimeMap).ok) return null;
    const anchor = approvedAnchor(element.anchor);
    return anchor ? { id: element.id, label: element.label, route: route.path, path, anchor } : null;
  }

  return { project, authorize };
}
