import { createClient } from '@supabase/supabase-js';

const CREATIVE_ALLOWED_ROLES = new Set([
  'webmaster',
  'chief_editor',
  'editor',
  'design',
  'photography',
  'pr',
]);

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

function trimCap(input: unknown, maxLen: number): string {
  return String(input ?? '').trim().slice(0, maxLen);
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

async function verifyCreativeCaller(req: any): Promise<
  | { ok: true; email: string; role: string }
  | { ok: false; status: number; error: string }
> {
  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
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
  if (!CREATIVE_ALLOWED_ROLES.has(normalizedRole)) {
    return {
      ok: false,
      status: 403,
      error: `Role "${normalizedRole}" does not have Creative Studio access.`,
    };
  }

  return { ok: true, email: callerEmail, role: normalizedRole };
}

async function callGeminiJsonWithFallback(params: {
  keys: string[];
  models: string[];
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
}): Promise<string> {
  let lastError = 'Gemini creative request failed.';

  for (const model of params.models) {
    for (const apiKey of params.keys) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
          generationConfig: {
            temperature: params.temperature ?? 0.45,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (response.status === 429 || response.status === 503) {
        lastError = `Gemini rate/capacity (${response.status})`;
        continue;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 220)}`);
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error('Gemini returned an empty response.');
      return text;
    }
  }

  throw new Error(lastError);
}

async function tryGenerateBackdropImage(
  keys: string[],
  imagePrompt: string
): Promise<string | null> {
  const configuredImageModels = (process.env.GEMINI_IMAGE_MODEL || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  if (configuredImageModels.length === 0) return null;
  for (const model of configuredImageModels) {
    for (const apiKey of keys) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: imagePrompt }] }],
            generationConfig: {
              responseModalities: ['IMAGE'],
            },
          }),
        });
        clearTimeout(timer);

        if (!response.ok) continue;

        const data = (await response.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
            };
          }>;
        };
        const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (part?.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          return `data:${mime};base64,${part.inlineData.data}`;
        }
      } catch {
        // Gracefully fall back to procedural canvas/SVG backdrop
      }
    }
  }
  return null;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    return res.status(503).json({
      error:
        'SAM Creative Studio is not configured yet. Please ask the Webmaster to add GEMINI_API_KEY (or GEMINI_API_KEYS) in Vercel Environment Variables.',
    });
  }

  const auth = await verifyCreativeCaller(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const models = getModelFallbackChain();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = trimCap(body.action, 40);

  try {
    if (action === 'magazine_backdrop') {
      const title = trimCap(body.title, 300);
      const category = trimCap(body.category || 'Literary', 100);
      const text = trimCap(body.text, 6000);
      const tryImageGen = body.tryImageGen !== false;

      const systemInstruction = `You are SAM Art Director for संRACHNA (GEC Godda's annual print magazine, Edition I: "The Zero (शून्य)").
Analyze the submission's theme and return a soft, warm, editorial-safe Art Direction JSON for a print page background.
STRICT RULES:
- All colors in "palette" MUST be soft, pale, warm parchment-compatible editorial tones (high lightness for baseIvory and pale pastel washes; never neon, harsh black, or high-contrast borders).
- "imagePrompt" MUST explicitly demand: completely TEXT-FREE, NO LETTERS, NO WORDS, NO FACES, NO BORDERS, pale warm ivory paper wash, subtle artistic watercolor/ink background texture suitable for black/maroon serif text printed on top.
Return ONLY valid JSON:
{
  "moodLabel": "string (2-4 words, e.g. 'Cosmic Philosophy')",
  "palette": {
    "baseIvory": "#FBF7EE",
    "washPrimary": "#hex (soft warm pastel)",
    "washSecondary": "#hex (soft muted gold/rose/sage/slate tint)",
    "accentLine": "#hex (muted antique gold or warm maroon)",
    "borderTint": "#hex (soft muted border tint)"
  },
  "motifType": "zero_rings" | "botanical_ink" | "celestial_dust" | "architectural_lines" | "watercolor_horizon" | "geometric_heritage",
  "imagePrompt": "string"
}`;

      const raw = await callGeminiJsonWithFallback({
        keys,
        models,
        systemInstruction,
        userPrompt: `Category: ${category}\nTitle: ${title || 'Untitled'}\nExcerpt:\n${
          text || '(Visual/Artwork submission)'
        }`,
        temperature: 0.45,
      });

      const artDirection = parseJsonSafe<{
        moodLabel: string;
        palette: {
          baseIvory: string;
          washPrimary: string;
          washSecondary: string;
          accentLine: string;
          borderTint: string;
        };
        motifType: string;
        imagePrompt: string;
      }>(raw);

      const backgroundDataUrl = tryImageGen
        ? await tryGenerateBackdropImage(keys, artDirection.imagePrompt)
        : null;

      return res.status(200).json({
        artDirection,
        backgroundDataUrl,
      });
    }

    if (action === 'social_kit') {
      const language = trimCap(body.language || 'hinglish', 20);
      const sourceType = trimCap(body.sourceType || 'submission', 30);
      const title = trimCap(body.title, 300);
      const category = trimCap(body.category || 'Magazine Feature', 100);
      const text = trimCap(body.text, 6000);
      const contributorName = trimCap(body.contributorName, 120);
      const branch = trimCap(body.branch, 100);
      const semester = trimCap(body.semester, 60);

      const systemInstruction = `You are SAM Social Media Strategist for संRACHNA (Official Annual Magazine of GEC Godda, Edition I: "The Zero (शून्य)").
Generate a complete Instagram & LinkedIn Social Media Kit in the requested language: "${language}".
- If "hindi": write captions & reel script in clean Hindi Devanagari.
- If "hinglish": write natural, relatable Hinglish (Romanized Hindi + English).
- If "english": write crisp, warm editorial English.
Keep "pullQuote" in the submission's original script (Hindi Devanagari if the submission is in Hindi).
Return ONLY valid JSON:
{
  "hookHeadline": "string (punchy 4-8 word headline for graphic)",
  "pullQuote": "string (best 1-2 line excerpt)",
  "instaCaption": "string (engaging ready-to-paste Instagram caption)",
  "hashtags": ["#Sanrachna", "#GECGodda", "... 15 to 18 total hashtags"],
  "reelScript": {
    "hook0to3s": "string",
    "visuals3to15s": "string",
    "cta15to20s": "string"
  },
  "linkedinPost": "string (polished institutional LinkedIn post)"
}`;

      const userPrompt =
        sourceType === 'announcement'
          ? `Announcement Topic: ${title}\nDetails:\n${text}`
          : `Category: ${category}\nTitle: ${title}\nContributor: ${contributorName || 'Sanrachna Contributor'} ${
              branch ? `(${branch}${semester ? `, ${semester}` : ''})` : ''
            }\nSubmission Excerpt:\n${text || '(Featured Visual / Photography Piece)'}`;

      const raw = await callGeminiJsonWithFallback({
        keys,
        models,
        systemInstruction,
        userPrompt,
        temperature: 0.5,
      });

      return res.status(200).json(parseJsonSafe(raw));
    }

    return res.status(400).json({ error: `Unsupported creative action: ${action}` });
  } catch (err) {
    console.error('[sam-creative]', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'SAM Creative Studio failed.',
    });
  }
}
