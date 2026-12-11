import type { GuideUser, GuideStep } from './index.js';

/** An approved anchor from the reviewed map. Proposed anchors and other forms are rejected. */
export type ApprovedAnchor =
  | { type: 'testid' | 'id' | 'guide-id'; value: string }
  | { type: 'role'; role: string; name: string };

export interface GuidanceHighlight {
  id: string;
  label: string;
  /** Approved route template, not a navigation destination. */
  route: string;
  /** Null until the host authorizes a concrete record. */
  path: string | null;
}
export interface GuidanceProjection {
  /** Complete approved sequence, or empty if any step could not be projected. */
  highlights: GuidanceHighlight[];
  navigation: { path: string; label: string } | null;
}

/** Context your authenticated server resolves for the requested path. Never accept it from the browser. Dynamic routes require freshly resolved routeParams. */
export interface GuidanceContext {
  route: string;
  routeParams?: Record<string, string | string[]>;
  elementAvailability?: Record<string, boolean>;
}

export interface GuidancePolicy {
  /** Project validated steps and link from a guide answer into host-allowed guidance metadata. */
  project(input: { steps?: GuideStep[] | null; link?: { path: string } | null }): GuidanceProjection | null;
  /** Fresh authorization for one highlight. Returns the approved anchor, or null to deny. */
  authorize(input: { id: string; path: string; user: GuideUser | null; context: GuidanceContext | null }): { id: string; label: string; route: string; path: string; anchor: ApprovedAnchor } | null;
}

/** allowPath must be owned by your host: return true only for internal paths this user may open. */
export function createGuidancePolicy(options: { runtimeMap: any; allowPath: (path: string) => boolean }): GuidancePolicy;
export function approvedAnchor(anchor: unknown): ApprovedAnchor | null;
export function safePath(path: unknown): boolean;
