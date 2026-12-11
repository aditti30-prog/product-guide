export interface GuideUser {
  id?: string;
  role: string | null;
  plan: string | null;
  /** Entitlement keys this user's plan includes, matching requiresEntitlement in the map. */
  entitlements: string[];
  /** Raw URL parameter values verified by the app server, used to build dynamic links. */
  routeParams?: Record<string, string | string[]>;
  /** Server-verified availability for conditional elements, scoped to the authorized record. Missing means unknown. */
  elementAvailability?: Record<string, boolean>;
}

export interface ModelOptions {
  provider?: 'anthropic' | 'openai';
  baseURL?: string;
  apiKey?: string;
  name?: string;
  timeoutMs?: number;
  /** Default: native JSON schema for Anthropic; forced tool for OpenAI-compatible endpoints. Choose only a format the endpoint supports. */
  replyFormat?: 'json_schema' | 'tool' | 'text';
  /** Legacy compatibility switch. False selects plain JSON text. */
  structuredOutput?: boolean;
  /** Anthropic output budget (1200 for native schema, 600 for legacy formats); for OpenAI-compatible endpoints sent only when explicit. */
  maxOutputTokens?: number;
  /** Set only on Anthropic models supporting output_config.effort. */
  anthropicEffort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /** Custom caller; returns the model's raw text. */
  call?: (input: { system: string; user: string }) => Promise<string>;
}

export interface GuideOptions {
  /** runtime-map.json from build.mjs */
  runtimeMap: any;
  /** denylist.json from build.mjs (server only; never send to the browser) */
  denylist: any;
  /** Role, plan and entitlements from your own session. Return null if not signed in. */
  getUserContext: (request: Request) => Promise<GuideUser | null> | GuideUser | null;
  /** Resolve context from the authenticated host. The requested route is an untrusted hint. Never echo request values. */
  getPageContext?: (input: { request: Request; user: GuideUser; route: string }) => Promise<GuidePageContext | null> | GuidePageContext | null;
  model: ModelOptions;
  texts?: Partial<Record<'unknown' | 'outOfScope' | 'notShowing' | 'salesOffer' | 'adminOffer' | 'supportOffer' | 'external', string>>;
  handoff?: { webhookUrl?: string; maskQuestion?: (question: string, context: { user: GuideUser; route: string | null }) => string | Promise<string> };
  /** Receives events without screen values: question, answered, blocked, model_error, handoff. */
  onEvent?: (event: Record<string, unknown>) => void;
  /** Adds trace, raw model output and fact ids to responses. Never enable in production. */
  debug?: boolean;
}

export interface GuidePageContext {
  route?: string | null;
  /** Raw route parameters resolved from the authenticated host record. */
  routeParams?: Record<string, string | string[]>;
  anchorsPresent?: string[];
  screenContext?: Record<string, string | number>;
  elementAvailability?: Record<string, boolean>;
}

export interface GuideInput {
  question: string;
  /** Current path, e.g. /invoices/42/edit */
  route?: string;
  /** Element ids whose anchors are present and visible on the page */
  anchorsPresent?: string[];
  /** Trusted direct answer() calls only; HTTP handler gets these values from getPageContext. */
  screenContext?: Record<string, string | number>;
  /** Up to three earlier questions from this customer */
  history?: string[];
}

export interface GuideStep {
  elementId: string;
  label: string;
  route: string;
  /** Concrete authorized route parameters; null if the destination cannot be resolved. */
  path: string | null;
  anchor: unknown;
}

export interface GuideResponse {
  status: 'answered' | 'unavailable' | 'unknown' | 'out_of_scope';
  text: string;
  steps: GuideStep[] | null;
  link: { path: string; label?: string } | null;
  handoff: { reason: string; routeTo: 'sales' | 'admin' | 'support' } | null;
  debug?: { trace: string[]; raw: string | null; modelError: string | null; factIds: string[] };
}

export interface Guide {
  answer(input: GuideInput, user: GuideUser): Promise<GuideResponse>;
  handler(request: Request): Promise<Response>;
  handoffHandler(request: Request): Promise<Response>;
}

export function createGuide(options: GuideOptions): Guide;
export const SYSTEM_PROMPT: string;
export const DEFAULT_TEXTS: Record<string, string>;
