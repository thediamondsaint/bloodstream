const CHAT_ENDPOINTS = {
  openrouter: 'https://openrouter.ai/api/v1',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};

const VAULT_ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function checkedUrl(provider, customBase = '') {
  const root = CHAT_ENDPOINTS[provider] || customBase;
  if (!root) throw new Error('Choose an API base URL first.');
  let parsed;
  try { parsed = new URL(root); }
  catch { throw new Error('The API base URL is invalid.'); }
  const localHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) {
    throw new Error('Remote API endpoints must use HTTPS; HTTP is allowed only for loopback.');
  }
  if (parsed.username || parsed.password) throw new Error('Do not put credentials in the API URL.');
  return parsed.toString().replace(/\/+$/, '');
}

function endpoint(provider, path, customBase = '') {
  const root = checkedUrl(provider, customBase);
  return `${root}/${String(path).replace(/^\/+/, '')}`;
}

function needsKey(provider, baseUrl) {
  if (provider === 'local') return false;
  if (provider === 'custom') {
    const url = new URL(checkedUrl(provider, baseUrl));
    return !['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname);
  }
  return true;
}

function authHeaders(provider, key, extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (provider === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
    // Anthropic requires this explicit opt-in for a user-entered BYOK call from a browser.
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (key) headers['x-api-key'] = key;
  } else if (provider === 'gemini') {
    if (key) headers['x-goog-api-key'] = key;
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function requireKey(provider, key, baseUrl) {
  if (needsKey(provider, baseUrl) && !String(key || '').trim()) {
    throw new Error('Enter an API key for this provider.');
  }
}

function statusMessage(status) {
  if (status === 400) return 'The provider rejected this model or request format.';
  if (status === 401) return 'The provider rejected this API key.';
  if (status === 402) return 'The provider reports a balance, credit, or spending-limit problem.';
  if (status === 403) return 'The key or model lacks permission, or a spending policy blocked the request.';
  if (status === 404) return 'The model or endpoint was not found. Check the selected model and API URL.';
  if (status === 429) return 'The provider rate-limited this request. Wait, then try again.';
  if (status >= 500) return 'The provider is temporarily unavailable. Try again shortly.';
  return `The provider returned HTTP ${status}.`;
}

async function readJson(fetcher, url, init, provider) {
  let response;
  try { response = await fetcher(url, init); }
  catch {
    throw new Error(`Could not reach ${provider}. Check the network, endpoint, and browser CORS support.`);
  }
  let payload = {};
  try { payload = await response.json(); } catch { /* keep the status-only error */ }
  if (!response.ok) {
    const error = new Error(statusMessage(response.status));
    error.status = response.status;
    throw error;
  }
  return payload;
}

function openAiText(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) return content.map(part => part?.text || '').join('').trim();
  return '';
}

export async function encryptVault(plainText, passphrase, cryptoImpl = globalThis.crypto) {
  if (String(passphrase).length < 12) throw new Error('Use a vault passphrase with at least 12 characters.');
  if (!cryptoImpl?.subtle) throw new Error('This browser does not provide secure Web Crypto. Use HTTPS or localhost.');
  const salt = cryptoImpl.getRandomValues(new Uint8Array(16));
  const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
  const material = await cryptoImpl.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await cryptoImpl.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: VAULT_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const data = await cryptoImpl.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(String(plainText)));
  return { version: 1, cipher: 'AES-GCM', kdf: 'PBKDF2-SHA-256', iterations: VAULT_ITERATIONS, salt: base64(salt), iv: base64(iv), data: base64(new Uint8Array(data)) };
}

export async function decryptVault(envelope, passphrase, cryptoImpl = globalThis.crypto) {
  if (!cryptoImpl?.subtle) throw new Error('This browser does not provide secure Web Crypto. Use HTTPS or localhost.');
  if (!envelope || envelope.version !== 1 || envelope.cipher !== 'AES-GCM' || envelope.kdf !== 'PBKDF2-SHA-256' || envelope.iterations !== VAULT_ITERATIONS) {
    throw new Error('This saved key vault format or iteration count is not supported.');
  }
  try {
    const material = await cryptoImpl.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const key = await cryptoImpl.subtle.deriveKey(
      { name: 'PBKDF2', salt: fromBase64(envelope.salt), iterations: envelope.iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const plain = await cryptoImpl.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
    return decoder.decode(plain);
  } catch {
    throw new Error('The vault passphrase is wrong or the saved data was changed.');
  }
}

export async function listModels({ provider, key = '', baseUrl = '' }, fetcher = globalThis.fetch) {
  requireKey(provider, key, baseUrl);
  const path = provider === 'gemini' ? 'models?pageSize=100' : 'models';
  const payload = await readJson(fetcher, endpoint(provider, path, baseUrl), { method: 'GET', headers: authHeaders(provider, key), cache: 'no-store' }, provider);
  const rows = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.models) ? payload.models : [];
  return rows
    .map(row => {
      const id = String(row.id || row.name || '').replace(/^models\//, '');
      return id ? { id, name: String(row.name || id) } : null;
    })
    .filter(Boolean);
}

export async function checkProvider({ provider, key = '', baseUrl = '' }, fetcher = globalThis.fetch) {
  requireKey(provider, key, baseUrl);
  if (provider === 'openrouter') {
    const payload = await readJson(fetcher, endpoint(provider, 'key', baseUrl), { method: 'GET', headers: authHeaders(provider, key), cache: 'no-store' }, provider);
    const data = payload.data || {};
    return { provider, label: data.label || 'Key accepted', usage: data.usage ?? null, remainingUsd: data.limit_remaining ?? null, reset: data.limit_reset ?? null };
  }
  const models = await listModels({ provider, key, baseUrl }, fetcher);
  return { provider, modelCount: models.length };
}

export async function readProviderUsage({ provider, key = '', baseUrl = '' }, fetcher = globalThis.fetch) {
  if (provider === 'local') return { available: true, kind: 'local', message: 'Local inference has no provider balance; it uses your machine.' };
  if (provider !== 'openrouter') {
    const providers = {
      openai: 'OpenAI balance/usage lookup needs organization-level access; this app does not ask for an admin key.',
      anthropic: 'Anthropic cost analytics needs organization Admin API credentials; this app does not ask for an admin key.',
      gemini: 'Google does not expose a simple remaining-credit figure through this inference key.',
      custom: 'This compatible endpoint does not expose a standard balance endpoint.',
    };
    return { available: false, message: providers[provider] || 'This provider does not expose balance information here.' };
  }
  requireKey(provider, key, baseUrl);
  const payload = await readJson(fetcher, endpoint(provider, 'key', baseUrl), { method: 'GET', headers: authHeaders(provider, key), cache: 'no-store' }, provider);
  const data = payload.data || {};
  return {
    available: true,
    kind: data.limit_remaining == null ? 'unlimited-per-key' : 'per-key-cap',
    remainingUsd: data.limit_remaining ?? null,
    limitUsd: data.limit ?? null,
    reset: data.limit_reset ?? null,
    usageUsd: data.usage ?? null,
    usageMonthlyUsd: data.usage_monthly ?? null,
    note: 'This is the per-key spending cap, not your account balance.',
  };
}

export function formatTranscriptPrompt({ channel, prompt, history = [] }) {
  const lines = history.slice(-50)
    .map(([time, nick, text]) => `${time} ${nick}: ${String(text).slice(0, 500)}`)
    .join('\n');
  return `Channel: ${channel}\nRecent channel transcript (up to 50 lines):\n${lines || '(no messages available)'}\n\nRequest: ${prompt}`;
}

export function appendShareUrl(currentText, url) {
  const existing = String(currentText || '').trim();
  const shareUrl = String(url || '').trim();
  return `${existing}${existing ? '\n' : ''}${shareUrl}`;
}

export async function requestChat({ provider, model, key = '', baseUrl = '', messages = [], signal }, fetcher = globalThis.fetch) {
  requireKey(provider, key, baseUrl);
  if (!String(model || '').trim()) throw new Error('Choose or enter a model first.');
  const source = Array.isArray(messages) ? messages : [];
  let url;
  let body;
  const headers = authHeaders(provider, key);
  if (provider === 'anthropic') {
    url = endpoint(provider, 'messages', baseUrl);
    const system = source.filter(item => item.role === 'system').map(item => item.content).join('\n');
    body = { model, max_tokens: 700, messages: source.filter(item => item.role !== 'system').map(item => ({ role: item.role === 'assistant' ? 'assistant' : 'user', content: String(item.content) })) };
    if (system) body.system = system;
  } else if (provider === 'gemini') {
    url = endpoint(provider, `models/${encodeURIComponent(model)}:generateContent`, baseUrl);
    const system = source.filter(item => item.role === 'system').map(item => item.content).join('\n');
    body = {
      contents: source.filter(item => item.role !== 'system').map(item => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(item.content) }] })),
      generationConfig: { maxOutputTokens: 700 },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
  } else {
    url = endpoint(provider, 'chat/completions', baseUrl);
    body = { model, messages: source, ...(provider === 'openai' ? { max_completion_tokens: 700 } : { max_tokens: 700 }) };
  }
  const payload = await readJson(fetcher, url, { method: 'POST', headers, body: JSON.stringify(body), signal, cache: 'no-store' }, provider);
  const text = provider === 'anthropic'
    ? (payload.content || []).filter(part => part.type === 'text').map(part => part.text || '').join('').trim()
    : provider === 'gemini'
      ? (payload.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('').trim()
      : openAiText(payload);
  if (!text) throw new Error('The provider returned no text for this response.');
  return { text, usage: payload.usage || payload.usageMetadata || null, model: payload.model || model };
}

export async function listImageModels({ provider, key = '' }, fetcher = globalThis.fetch) {
  if (provider === 'openrouter') {
    requireKey(provider, key, '');
    const payload = await readJson(fetcher, endpoint(provider, 'images/models'), { method: 'GET', headers: authHeaders(provider, key), cache: 'no-store' }, provider);
    const rows = Array.isArray(payload.data) ? payload.data : [];
    return rows
      .filter(row => {
        const output = row.architecture?.output_modalities || row.output_modalities || [];
        return output.some(item => (typeof item === 'string' ? item : item?.type) === 'image');
      })
      .map(row => ({ id: String(row.id || ''), name: String(row.name || row.id || '') }))
      .filter(row => row.id);
  }
  if (provider === 'openai') {
    const models = await listModels({ provider, key }, fetcher);
    return models.filter(row => /gpt-image/i.test(row.id));
  }
  throw new Error('Image model discovery is available through OpenRouter or OpenAI.');
}

export async function generateImage({ provider, model, key = '', prompt, aspectRatio = '1:1', size = '1024x1024', quality = 'medium' }, fetcher = globalThis.fetch) {
  if (!['openrouter', 'openai'].includes(provider)) throw new Error('Image generation is available through OpenRouter or OpenAI.');
  requireKey(provider, key, '');
  if (!String(prompt || '').trim()) throw new Error('Write an image prompt first.');
  if (!String(model || '').trim()) throw new Error('Choose an image model first.');
  const url = provider === 'openrouter'
    ? endpoint(provider, 'images')
    : endpoint(provider, 'images/generations');
  const openAiSize = {
    '1:1': '1024x1024', '3:2': '1536x1024', '16:9': '1536x1024',
    '2:3': '1024x1536', '9:16': '1024x1536',
  }[aspectRatio] || size;
  const body = provider === 'openrouter'
    ? { model, prompt: String(prompt).trim(), aspect_ratio: aspectRatio }
    : { model, prompt: String(prompt).trim(), size: openAiSize, quality, n: 1 };
  const payload = await readJson(fetcher, url, { method: 'POST', headers: authHeaders(provider, key), body: JSON.stringify(body), cache: 'no-store' }, provider);
  const item = payload.data?.[0] || {};
  const mediaType = item.media_type || (payload.output_format === 'jpeg' ? 'image/jpeg' : payload.output_format === 'webp' ? 'image/webp' : 'image/png');
  const dataUrl = item.b64_json
    ? (String(item.b64_json).startsWith('data:') ? item.b64_json : `data:${mediaType};base64,${item.b64_json}`)
    : '';
  const imageUrl = item.url || '';
  if (!dataUrl && !imageUrl) throw new Error('The image provider returned no usable image.');
  return { dataUrl, imageUrl, mediaType, costUsd: payload.usage?.cost ?? null, usage: payload.usage || null, expiresAt: payload.expires_at || null, model: payload.model || model };
}

export async function uploadToImgur({ clientId, dataUrl = '', imageUrl = '' }, fetcher = globalThis.fetch) {
  if (!String(clientId || '').trim()) throw new Error('Add an Imgur Client ID in AI settings before uploading.');
  const form = new FormData();
  if (dataUrl) {
    const match = String(dataUrl).match(/^data:([^;,]+)?;base64,(.+)$/s);
    if (!match) throw new Error('The generated image data is not a supported base64 image.');
    form.set('image', match[2]);
    form.set('type', 'base64');
  } else if (imageUrl) {
    form.set('image', imageUrl);
    form.set('type', 'url');
  } else {
    throw new Error('Generate an image before uploading it.');
  }
  const payload = await readJson(fetcher, 'https://api.imgur.com/3/image', {
    method: 'POST',
    headers: { Authorization: `Client-ID ${String(clientId).trim()}` },
    body: form,
  }, 'Imgur');
  if (payload.success === false || !payload.data?.link) throw new Error('Imgur did not return a shareable image URL.');
  return { url: payload.data.link, deleteHash: payload.data.deletehash || '' };
}
