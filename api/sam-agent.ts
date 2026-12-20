import { createHash } from 'crypto';
import { createClient } from '@supabase/supabase-js';

const STUDIO_ALLOWED_ROLES = new Set([
  'webmaster',
  'chief_editor',
  'editor',
  'reviewer',
  'photography',
  'design',
  'pr',
]);

// Lightweight in-memory per-IP rate limiter ONLY for unauthenticated public traffic (20 requests / 10 mins)
const PUBLIC_RATE_LIMIT_MAX = 20;
const PUBLIC_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const publicRateLimitStore = new Map<string, number[]>();

// Short-lived in-memory cache for verified Studio tokens (avoids 2 Supabase round-trips on every chat turn)
const STUDIO_AUTH_CACHE_TTL_MS = 45 * 1000;
const studioAuthCache = new Map<string, { email: string; role: string; expiresAt: number }>();

// Round-robin key pointer + brief cooldown on rate-limited model::key pairs
let keyRoundRobinIdx = 0;
const pairCooldownUntil = new Map<string, number>();

function checkPublicRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = publicRateLimitStore.get(ip) || [];
  const recent = existing.filter((ts) => now - ts < PUBLIC_RATE_LIMIT_WINDOW_MS);
  if (recent.length >= PUBLIC_RATE_LIMIT_MAX) {
    publicRateLimitStore.set(ip, recent);
    return false;
  }
  recent.push(now);
  publicRateLimitStore.set(ip, recent);
  if (publicRateLimitStore.size > 1000) {
    for (const [key, stamps] of publicRateLimitStore.entries()) {
      if (stamps.every((ts) => now - ts >= PUBLIC_RATE_LIMIT_WINDOW_MS)) {
        publicRateLimitStore.delete(key);
      }
    }
  }
  return true;
}

function getClientIp(req: any): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function trimCap(input: unknown, maxLen: number): string {
  return String(input ?? '').trim().slice(0, maxLen);
}

function getGeminiApiKeys(): string[] {
  const poolRaw = (process.env.GEMINI_API_KEYS || '').trim();
  const singleRaw = (process.env.GEMINI_API_KEY || '').trim();
  const keys = [
    ...poolRaw.split(',').map((k) => k.trim()),
    singleRaw,
  ].filter(Boolean);
  return Array.from(new Set(keys));
}

function getModelFallbackChain(): string[] {
  const primary = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return Array.from(new Set([primary, ...fallbacks]));
}

function getOrderedAttempts(keys: string[], models: string[]): Array<{ model: string; apiKey: string; pairId: string }> {
  const rotatedKeys =
    keys.length > 1
      ? keys.map((_, i) => keys[(keyRoundRobinIdx + i) % keys.length])
      : keys;
  keyRoundRobinIdx = (keyRoundRobinIdx + 1) % Math.max(1, keys.length);

  const now = Date.now();
  const ready: Array<{ model: string; apiKey: string; pairId: string }> = [];
  const cooling: Array<{ model: string; apiKey: string; pairId: string }> = [];

  for (const model of models) {
    for (const apiKey of rotatedKeys) {
      const keyHash = createHash('sha256').update(apiKey).digest('hex').slice(0, 8);
      const pairId = `${model}::${keyHash}`;
      const until = pairCooldownUntil.get(pairId) || 0;
      if (until > now) cooling.push({ model, apiKey, pairId });
      else ready.push({ model, apiKey, pairId });
    }
  }

  // Always fall back to cooling pairs if every pair is currently in cooldown
  return ready.length > 0 ? ready : cooling;
}

function sanitizeHistory(
  history: unknown,
  currentMessage: string,
  maxItems = 8,
  maxChars = 1200
): Array<{ role: 'user' | 'model'; text: string }> {
  if (!Array.isArray(history)) return [];
  const normalizedCurrent = currentMessage.trim();

  const cleaned = history
    .slice(-(maxItems + 2))
    .map((item) => {
      const rec = item as { role?: string; text?: string };
      const role: 'user' | 'model' =
        rec?.role === 'model' || rec?.role === 'assistant' ? 'model' : 'user';
      return { role, text: trimCap(rec?.text, maxChars) };
    })
    .filter((item) => item.text.length > 0);

  // Drop trailing duplicate user message when the frontend already included currentMessage in history
  if (
    cleaned.length > 0 &&
    cleaned[cleaned.length - 1].role === 'user' &&
    cleaned[cleaned.length - 1].text === normalizedCurrent
  ) {
    cleaned.pop();
  }

  const trimmed = cleaned.slice(-maxItems);

  // Gemini expects alternating turns starting with 'user'
  while (trimmed.length > 0 && trimmed[0].role === 'model') {
    trimmed.shift();
  }

  const merged: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const item of trimmed) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      prev.text = `${prev.text}\n${item.text}`.slice(0, maxChars);
    } else {
      merged.push({ ...item });
    }
  }

  return merged;
}

function buildConversationContents(
  history: Array<{ role: 'user' | 'model'; text: string }>,
  userParts: GeminiPart[]
): GeminiContent[] {
  const contents: GeminiContent[] = history.map((h) => ({
    role: h.role,
    parts: [{ text: h.text }],
  }));

  const prev = contents[contents.length - 1];
  if (prev && prev.role === 'user') {
    prev.parts.push(...userParts);
  } else {
    contents.push({ role: 'user', parts: userParts });
  }
  return contents;
}

function sanitizeScreenFrame(
  raw: unknown
): { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as { mimeType?: unknown; data?: unknown };
  const mime = String(rec.mimeType || 'image/jpeg').trim().toLowerCase();
  const allowedMime =
    mime === 'image/png' || mime === 'image/webp' || mime === 'image/jpeg'
      ? mime
      : 'image/jpeg';
  const data = String(rec.data || '')
    .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
    .trim();
  if (!data || data.length > 3_500_000) return null;
  return { mimeType: allowedMime, data };
}

async function verifyStudioCaller(req: any): Promise<
  | { ok: true; email: string; role: string }
  | { ok: false; status: number; error: string }
> {
  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  const cached = studioAuthCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return { ok: true, email: cached.email, role: cached.role };
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

  if (!supabaseUrl || !serviceRoleKey) {
    return { ok: false, status: 500, error: 'Missing Supabase server configuration.' };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  const callerEmail = userData?.user?.email?.trim().toLowerCase() || '';
  if (userErr || !callerEmail) {
    return { ok: false, status: 401, error: 'Invalid or expired Studio session.' };
  }

  const { data: roleRow, error: roleErr } = await admin
    .from('editorial_roles')
    .select('role')
    .ilike('email', callerEmail)
    .maybeSingle();

  if (roleErr || !roleRow?.role) {
    return { ok: false, status: 403, error: 'Access denied: not an authorized editorial member.' };
  }

  const normalizedRole = String(roleRow.role).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!STUDIO_ALLOWED_ROLES.has(normalizedRole)) {
    return { ok: false, status: 403, error: `Role "${normalizedRole}" is not authorized for Studio AI.` };
  }

  if (studioAuthCache.size > 200) {
    for (const [k, v] of studioAuthCache.entries()) {
      if (v.expiresAt <= now) studioAuthCache.delete(k);
    }
  }
  studioAuthCache.set(tokenHash, {
    email: callerEmail,
    role: normalizedRole,
    expiresAt: now + STUDIO_AUTH_CACHE_TTL_MS,
  });

  return { ok: true, email: callerEmail, role: normalizedRole };
}

type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

function extractCandidateText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
    .map((p: any) => p.text)
    .join('');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiWithFallback(params: {
  keys: string[];
  models: string[];
  systemInstruction: string;
  contents: GeminiContent[];
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  let lastError = 'Gemini request failed.';
  const attempts = getOrderedAttempts(params.keys, params.models);

  for (const { model, apiKey, pairId } of attempts) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature ?? 0.4,
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
      ...(params.maxOutputTokens ? { maxOutputTokens: params.maxOutputTokens } : {}),
    };

    const body = {
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: params.contents,
      generationConfig,
    };

    const response = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      params.timeoutMs ?? 25_000
    );

    if (response.status === 429 || response.status === 503) {
      pairCooldownUntil.set(pairId, Date.now() + (response.status === 429 ? 30_000 : 15_000));
      const errText = await response.text().catch(() => '');
      lastError = `Gemini rate/capacity (${response.status}): ${errText.slice(0, 180)}`;
      continue;
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 240)}`);
    }

    const data = await response.json();
    const text = extractCandidateText(data);
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return text;
  }

  throw new Error(lastError);
}

async function streamGeminiToSse(params: {
  req: any;
  res: any;
  keys: string[];
  models: string[];
  systemInstruction: string;
  contents: GeminiContent[];
  temperature?: number;
  maxOutputTokens?: number;
  suggestedActions?: Array<{ label: string; path: string }>;
}): Promise<void> {
  let upstream: Response | null = null;
  let upstreamController: AbortController | null = null;
  let lastError = 'Gemini streaming request failed.';
  const attempts = getOrderedAttempts(params.keys, params.models);

  for (const { model, apiKey, pairId } of attempts) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature ?? 0.35,
      ...(params.maxOutputTokens ? { maxOutputTokens: params.maxOutputTokens } : {}),
    };

    const body = {
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: params.contents,
      generationConfig,
    };

    const controller = new AbortController();
    const ttfbTimer = setTimeout(() => controller.abort(), 15_000);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(ttfbTimer);
      lastError = err instanceof Error ? err.message : 'Upstream connection timed out.';
      continue;
    }
    clearTimeout(ttfbTimer);

    if (response.status === 429 || response.status === 503) {
      pairCooldownUntil.set(pairId, Date.now() + (response.status === 429 ? 30_000 : 15_000));
      const errText = await response.text().catch(() => '');
      lastError = `Gemini stream (${response.status}): ${errText.slice(0, 180)}`;
      continue;
    }

    if (!response.ok || !response.body) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Gemini stream error (${response.status}): ${errText.slice(0, 240)}`);
    }

    upstream = response;
    upstreamController = controller;
    break;
  }

  if (!upstream || !upstream.body) {
    throw new Error(lastError);
  }

  params.res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  params.res.setHeader('Cache-Control', 'no-cache, no-transform');
  params.res.setHeader('Connection', 'keep-alive');
  params.res.setHeader('X-Accel-Buffering', 'no');
  params.res.status(200);
  if (typeof params.res.flushHeaders === 'function') {
    params.res.flushHeaders();
  }

  let clientClosed = false;
  const onClose = () => {
    if (!params.res.writableEnded) {
      clientClosed = true;
      upstreamController?.abort();
    }
  };
  params.res.on?.('close', onClose);

  const writeSse = (payload: Record<string, unknown>) => {
    if (clientClosed || params.res.writableEnded || params.res.destroyed) return;
    params.res.write(`data: ${JSON.stringify(payload)}\n\n`);
    if (typeof params.res.flush === 'function') {
      params.res.flush();
    }
  };

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (!clientClosed) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const chunkText = extractCandidateText(parsed);
          if (chunkText) {
            writeSse({ token: chunkText });
          }
        } catch {
          // Skip partial/non-JSON SSE frames
        }
      }
    }

    if (!clientClosed) {
      if (params.suggestedActions && params.suggestedActions.length > 0) {
        writeSse({ done: true, suggestedActions: params.suggestedActions });
      } else {
        writeSse({ done: true });
      }
    }
  } catch (err) {
    if (!clientClosed) {
      console.error('[sam-agent stream]', err);
      writeSse({ error: 'SAM could not finish responding. Please try again.' });
    }
  } finally {
    params.res.off?.('close', onClose);
    if (!params.res.writableEnded && !params.res.destroyed) {
      params.res.end();
    }
  }
}

function parseJsonSafe<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

const PUBLIC_FACTS = `You are SAM, the portal assistant for संRACHNA (Sanrachna), the Official Annual Magazine of Government Engineering College (GEC), Godda.
Edition I Theme: "The Zero (शून्य)" — 2026 ("सृजन से निर्माण तक").

Portal Pages (NEVER wrap paths in backticks; use clean Markdown links like [Submit Portal](/submit) only when helpful):
- Home, About, Editorial Board, Waitlist: /
- Official Submission Portal: /submit
- Track Status with Reference ID (SAN-2026-XXXX): /track
- E-Certificate Verification & PDF/PNG Download: /verify
- Digital Edition I Reader & Archive: /editions
- Categories, Word Ranges & Rules: /guidelines

Categories: Literary & Essays (800–1500 words), Poetry & Shayari (English/Hindi/Hinglish), Technical & Innovation Articles, Artwork / Calligraphy / Illustrations, Photography & Visual Stories.
Uploads: Images (.jpg, .png, .webp, <10 MB; auto-compressed client-side), Docs (.pdf, .docx, .txt, <50 MB).

Response Style:
- Mirror the user's language naturally (English, Hindi Devanagari, or Hinglish).
- Be crisp and direct: for simple greetings like "hi" or "hello", reply warmly in 1–2 short sentences without dumping the whole link directory.
- Do not use markdown backticks around page paths.
- Never invent private user data or claim access to private submissions.`;

function inferSuggestedActions(userMessage: string): Array<{ label: string; path: string }> {
  const q = userMessage.toLowerCase();
  const actions: Array<{ label: string; path: string }> = [];
  if (/(submit|upload|entry|file|word|category|photo|poem|article)/i.test(q)) {
    actions.push({ label: 'Open Submit Portal', path: '/submit' });
  }
  if (/(track|status|reference|san-2026)/i.test(q)) {
    actions.push({ label: 'Track Submission', path: '/track' });
  }
  if (/(certificate|verify|download|badge)/i.test(q)) {
    actions.push({ label: 'Verify Certificate', path: '/verify' });
  }
  if (/(edition|magazine|read|pdf|flipbook)/i.test(q)) {
    actions.push({ label: 'Read Editions', path: '/editions' });
  }
  if (/(guideline|rule|format|deadline)/i.test(q)) {
    actions.push({ label: 'View Guidelines', path: '/guidelines' });
  }
  return actions.slice(0, 2);
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    return res.status(503).json({
      code: 'SAM_UNCONFIGURED',
      error: 'SAM is temporarily offline for maintenance.',
    });
  }

  const models = getModelFallbackChain();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const mode = String(body.mode || '').trim();
  const wantsStream = Boolean(body.stream);
  const forVoice = Boolean(body.forVoice);
  const screenFrame = sanitizeScreenFrame(body.screenFrame);

  try {
    if (mode === 'public_chat') {
      const ip = getClientIp(req);
      if (!checkPublicRateLimit(ip)) {
        return res.status(429).json({
          error: 'Too many requests to SAM right now. Please wait a few minutes and try again.',
        });
      }

      const message = trimCap(body.message, 3000);
      if (!message) {
        return res.status(400).json({ error: 'Message is required.' });
      }

      const history = sanitizeHistory(body.history, message, 6, 1000);
      const portalStatus =
        body.portalStatus && typeof body.portalStatus === 'object' ? body.portalStatus : {};
      const statusContext = `Page: ${trimCap(body.currentPath || '/', 80)} | Submissions: ${
        portalStatus.submissionsClosed ? 'Closed' : 'Open'
      } | Deadline: ${trimCap(portalStatus.deadline || 'See Guidelines', 100)}`;

      const userParts: GeminiPart[] = [
        { text: `[${statusContext}]\n${message}` },
      ];
      if (screenFrame) {
        userParts.push({ inlineData: screenFrame });
      }

      const contents = buildConversationContents(history, userParts);

      if (wantsStream) {
        const streamSystem = `${PUBLIC_FACTS}
${
  forVoice
    ? 'VOICE MODE: Reply in 2 to 3 natural spoken sentences, strictly free of markdown symbols or links.'
    : 'Keep replies concise, structured, and fast to scan.'
}
${screenFrame ? 'Inspect the attached live screen or photo and give exact visual guidance.' : ''}`;

        await streamGeminiToSse({
          req,
          res,
          keys,
          models,
          systemInstruction: streamSystem,
          contents,
          temperature: 0.35,
          maxOutputTokens: forVoice ? 220 : 650,
          suggestedActions: inferSuggestedActions(message),
        });
        return;
      }

      const raw = await callGeminiWithFallback({
        keys,
        models,
        systemInstruction: `${PUBLIC_FACTS}
Always return valid JSON matching this schema:
{
  "reply": "string (concise formatted answer, no backticks around paths)",
  "suggestedActions": [{"label": "string", "path": "string (valid paths: /submit, /track, /verify, /editions, /guidelines)"}],
  "escalateToDesk": boolean
}`,
        contents,
        jsonMode: true,
        temperature: 0.35,
        maxOutputTokens: 650,
        timeoutMs: 15_000,
      });

      const parsed = parseJsonSafe<{
        reply?: string;
        suggestedActions?: Array<{ label: string; path: string }>;
        escalateToDesk?: boolean;
      }>(raw);

      return res.status(200).json({
        reply: parsed.reply || raw,
        suggestedActions: Array.isArray(parsed.suggestedActions)
          ? parsed.suggestedActions.slice(0, 3)
          : [],
        escalateToDesk: Boolean(parsed.escalateToDesk),
      });
    }

    if (mode === 'studio_chat' || mode === 'live_turn') {
      const hasAuthHeader = Boolean(String(req.headers?.authorization || '').trim());
      let studioAuth: { email: string; role: string } | null = null;

      if (mode === 'studio_chat' || hasAuthHeader) {
        const auth = await verifyStudioCaller(req);
        if (!auth.ok) {
          return res.status(auth.status).json({ error: auth.error });
        }
        studioAuth = { email: auth.email, role: auth.role };
      } else {
        const ip = getClientIp(req);
        if (!checkPublicRateLimit(ip)) {
          return res.status(429).json({
            error: 'Too many live requests right now. Please wait a few minutes and try again.',
          });
        }
      }

      const message = trimCap(body.message, 4000);
      if (!message) {
        return res.status(400).json({ error: 'Message is required.' });
      }

      const history = sanitizeHistory(body.history, message, forVoice ? 6 : 8, 1200);
      const activeTab = trimCap(body.activeTab || '/', 80);
      const sanitizedContext =
        studioAuth && body.submissionContext && typeof body.submissionContext === 'object'
          ? {
              reference_id: trimCap((body.submissionContext as any).reference_id, 40),
              category: trimCap((body.submissionContext as any).category, 80),
              status: trimCap((body.submissionContext as any).status, 40),
              blind_mode: Boolean((body.submissionContext as any).blind_mode),
              excerpt: trimCap((body.submissionContext as any).excerpt, 3000),
            }
          : null;

      const systemPrompt = studioAuth
        ? `You are SAM, the AI Editorial Agent & Studio Assistant for संRACHNA (GEC Godda).
Role: ${studioAuth.role} | Route/Tab: ${activeTab}
${sanitizedContext ? `Active Submission (PII-scrubbed): ${JSON.stringify(sanitizedContext)}` : ''}
Help resolve Studio workflow issues, draft polite editorial feedback, check Hindi/English/Hinglish grammar, or inspect shared screens.
Respect RBAC (only webmaster manages team auth, system controls, audit log, recycle bin, backup, and Secret Page).
Mirror English, Hindi (Devanagari), and Hinglish naturally. Never wrap paths in backticks.
${
  forVoice
    ? 'VOICE MODE: Reply in 2 to 3 natural spoken sentences, strictly free of markdown symbols or backticks.'
    : 'Keep replies concise, clear, and actionable.'
}
${screenFrame ? 'Inspect the attached live screen or photo carefully and give exact visual guidance.' : ''}`
        : `${PUBLIC_FACTS}
Route: ${activeTab}
${
  forVoice
    ? 'VOICE MODE: Reply in 2 to 3 natural spoken sentences, strictly free of markdown symbols or backticks.'
    : 'Keep replies concise and clear.'
}
${screenFrame ? 'Inspect the attached live screen or photo carefully and give exact visual guidance.' : ''}`;

      const userParts: GeminiPart[] = [{ text: message }];
      if (screenFrame) {
        userParts.push({ inlineData: screenFrame });
      }

      const contents = buildConversationContents(history, userParts);

      if (wantsStream) {
        await streamGeminiToSse({
          req,
          res,
          keys,
          models,
          systemInstruction: systemPrompt,
          contents,
          temperature: 0.35,
          maxOutputTokens: forVoice ? 220 : 800,
          suggestedActions: studioAuth ? [] : inferSuggestedActions(message),
        });
        return;
      }

      const raw = await callGeminiWithFallback({
        keys,
        models,
        systemInstruction: `${systemPrompt}
Return valid JSON:
{
  "reply": "string",
  "suggestedActions": [{"label": "string", "path": "string"}]
}`,
        contents,
        jsonMode: true,
        temperature: 0.35,
        maxOutputTokens: 750,
        timeoutMs: 18_000,
      });

      const parsed = parseJsonSafe<{
        reply?: string;
        suggestedActions?: Array<{ label: string; path: string }>;
      }>(raw);

      return res.status(200).json({
        reply: parsed.reply || raw,
        suggestedActions: Array.isArray(parsed.suggestedActions)
          ? parsed.suggestedActions.slice(0, 3)
          : [],
      });
    }

    if (mode === 'workbench_tool') {
      const auth = await verifyStudioCaller(req);
      if (!auth.ok) {
        return res.status(auth.status).json({ error: auth.error });
      }

      const action = trimCap(body.action, 40);
      const text = trimCap(body.text, 25000);
      const category = trimCap(body.category || 'Editorial Submission', 80);
      const referenceId = trimCap(body.referenceId || 'UNKNOWN', 40);

      if (!text && action !== 'custom_command' && action !== 'editorial_kit') {
        return res.status(400).json({ error: 'Submission text is required for this tool.' });
      }

      if (action === 'forensic_scan') {
        const systemInstruction = `You are SAM Forensic Editorial Analyzer for संRACHNA (GEC Godda annual magazine).
Analyze the submitted text for AI-generated writing patterns and originality/tone-shift risks.
Return ONLY valid JSON:
{
  "aiLikelihoodScore": number (0-100),
  "aiVerdict": "Low" | "Moderate" | "High",
  "plagiarismRiskScore": number (0-100),
  "plagiarismVerdict": "Low" | "Moderate" | "High",
  "signals": ["string (concise linguistic/structural cue)"],
  "flaggedPassages": [
    {
      "excerpt": "string (short exact quote from text)",
      "issueType": "ai_pattern" | "originality_risk" | "cliche",
      "reason": "string",
      "suggestion": "string"
    }
  ],
  "honestNote": "string (brief editorial note clarifying text-only pattern detection should be paired with editorial judgment and internal duplicate check)"
}`;
        const raw = await callGeminiWithFallback({
          keys,
          models,
          systemInstruction,
          contents: [
            {
              role: 'user',
              parts: [{ text: `Reference: ${referenceId}\nCategory: ${category}\n\nText:\n${text}` }],
            },
          ],
          jsonMode: true,
          temperature: 0.2,
          timeoutMs: 30_000,
        });
        return res.status(200).json(parseJsonSafe(raw));
      }

      if (action === 'humanise') {
        const style = trimCap(body.style || 'natural_magazine', 40);
        const systemInstruction = `You are SAM Literary Editor for संRACHNA.
Rewrite the text into authentic, natural magazine-ready human prose while preserving the author's original meaning, cultural voice, and language (English, Hindi Devanagari, or Hinglish).
Requested style: ${style}
- natural_magazine: Warm, engaging, authentic print magazine prose.
- literary_poetic: Evocative, rhythmic literary expression while staying faithful to the original.
- crisp_editorial: Tight, clear, publication-ready editorial prose.
- keep_hinglish_soul: Preserve natural Hinglish/Hindi idioms and emotional warmth without over-anglicizing.
Return ONLY valid JSON:
{
  "humanisedText": "string",
  "changesSummary": ["string"],
  "preservedLanguage": "string"
}`;
        const raw = await callGeminiWithFallback({
          keys,
          models,
          systemInstruction,
          contents: [{ role: 'user', parts: [{ text: `Category: ${category}\n\nOriginal Text:\n${text}` }] }],
          jsonMode: true,
          temperature: 0.5,
          timeoutMs: 40_000,
        });
        return res.status(200).json(parseJsonSafe(raw));
      }

      if (action === 'proofread') {
        const systemInstruction = `You are SAM Copyeditor for संRACHNA.
Perform light copy-editing (grammar, punctuation, flow, Hindi/English spelling) WITHOUT altering the author's voice or rewriting sentences unnecessarily.
Return ONLY valid JSON:
{
  "polishedText": "string",
  "fixes": ["string (short summary of fix)"]
}`;
        const raw = await callGeminiWithFallback({
          keys,
          models,
          systemInstruction,
          contents: [{ role: 'user', parts: [{ text }] }],
          jsonMode: true,
          temperature: 0.2,
          timeoutMs: 35_000,
        });
        return res.status(200).json(parseJsonSafe(raw));
      }

      if (action === 'editorial_kit') {
        const systemInstruction = `You are SAM Senior Commissioning Editor for संRACHNA (Edition I: "The Zero (शून्य)", GEC Godda).
Given the submission text (or category/image context if text is brief), generate a complete editorial kit.
Return ONLY valid JSON:
{
  "themeFitScore": number (1-10),
  "themeFitRationale": "string (1 line on fit with The Zero)",
  "headlineSuggestions": ["string", "string", "string"],
  "deckSuggestion": "string (1-line subhead/deck)",
  "summary": "string (2-sentence editorial summary)",
  "draftNoteAccept": "string (warm, specific acceptance note for the contributor)",
  "draftNoteRevision": "string (constructive, respectful revision note highlighting exact improvements)"
}`;
        const raw = await callGeminiWithFallback({
          keys,
          models,
          systemInstruction,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Reference: ${referenceId}\nCategory: ${category}\n\nSubmission Content/Caption:\n${
                    text || '(Visual/Artwork/Photography submission with no long body text)'
                  }`,
                },
              ],
            },
          ],
          jsonMode: true,
          temperature: 0.45,
          timeoutMs: 28_000,
        });
        return res.status(200).json(parseJsonSafe(raw));
      }

      if (action === 'custom_command') {
        const prompt = trimCap(body.prompt, 2000);
        if (!prompt) {
          return res.status(400).json({ error: 'Prompt is required.' });
        }
        const systemInstruction = `You are SAM Editorial Agent inside the संRACHNA Pro Review Workbench.
Answer the reviewer's request about the active submission. Never ask for or invent personal info about the contributor.
If the user asks to rewrite, shorten, translate, or edit the text, put the resulting text in "rewrittenText" so they can insert it in 1 click; otherwise set "rewrittenText" to null.
Return ONLY valid JSON:
{
  "reply": "string",
  "rewrittenText": "string | null"
}`;
        const raw = await callGeminiWithFallback({
          keys,
          models,
          systemInstruction,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Reference: ${referenceId}\nCategory: ${category}\n\nActive Draft:\n${
                    text || '(Visual/Image submission — no body text)'
                  }\n\nReviewer Request: ${prompt}`,
                },
              ],
            },
          ],
          jsonMode: true,
          temperature: 0.4,
          timeoutMs: 35_000,
        });
        return res.status(200).json(parseJsonSafe(raw));
      }

      return res.status(400).json({ error: `Unsupported workbench_tool action: ${action}` });
    }

    return res.status(400).json({ error: `Unsupported mode: ${mode}` });
  } catch (err) {
    console.error('[sam-agent]', err);
    if (res.headersSent) {
      if (!res.writableEnded && !res.destroyed) {
        res.end();
      }
      return;
    }
    return res.status(500).json({
      code: 'SAM_ERROR',
      error: 'SAM could not respond right now. Please try again in a moment.',
    });
  }
}