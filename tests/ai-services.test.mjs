import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  encryptVault,
  decryptVault,
  requestChat,
  readProviderUsage,
  listModels,
  listImageModels,
  generateImage,
  uploadToImgur,
  formatTranscriptPrompt,
  appendShareUrl,
} from '../assets/ai-services.mjs';

const response = (payload, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => payload,
});

const makeFetch = (payload, status = 200) => {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return response(payload, status);
  };
  return { fetcher, calls };
};

test('saved provider keys encrypt at rest and require the matching vault passphrase', async () => {
  await assert.rejects(encryptVault('{"openai":"key"}', '1234567890', webcrypto), /at least 12 characters/i);
  const secret = JSON.stringify({ openrouter: '«redacted:sk-…»', openai: 'sk-private' });
  const sealed = await encryptVault(secret, 'long-device-vault-passphrase', webcrypto);
  assert.equal(JSON.stringify(sealed).includes('sk-or-private'), false);
  assert.equal(await decryptVault(sealed, 'long-device-vault-passphrase', webcrypto), secret);
  await assert.rejects(
    decryptVault(sealed, 'wrong-passphrase', webcrypto),
    /passphrase is wrong|data was changed/i,
  );
});

test('the encrypted vault rejects unsafe iteration counts before doing expensive derivation', async () => {
  const sealed = await encryptVault('{"openai":"safe"}', 'long-device-vault-passphrase', webcrypto);
  await assert.rejects(decryptVault({ ...sealed, iterations: 2_147_483_647 }, 'long-device-vault-passphrase', webcrypto), /format|iteration/i);
});
test('image links are appended on a new actual line without losing composer text', () => {
  assert.equal(appendShareUrl('keep this', 'https://i.imgur.com/image.png'), 'keep this\nhttps://i.imgur.com/image.png');
  assert.equal(appendShareUrl('', 'https://i.imgur.com/image.png'), 'https://i.imgur.com/image.png');
});

test('channel context uses real line breaks and only the newest 50 transcript lines', () => {
  const history = Array.from({ length: 52 }, (_, index) => [`12:${index}`, `nick${index}`, `line ${index}`]);
  const prompt = formatTranscriptPrompt({ channel: '#room', prompt: 'summarize', history });
  assert.match(prompt, /^Channel: #room\nRecent channel transcript/m);
  assert.match(prompt, /12:2 nick2: line 2\n12:3 nick3: line 3/);
  assert.match(prompt, /12:51 nick51: line 51\n\nRequest: summarize$/);
  assert.doesNotMatch(prompt, /\\\\n/);
  assert.doesNotMatch(prompt, /12:0 nick0:/);
});

test('OpenRouter chat requests send the selected transcript and parse provider text', async () => {
  const { fetcher, calls } = makeFetch({ choices: [{ message: { content: 'A real recap.' } }], usage: { total_tokens: 31 } });
  const result = await requestChat({
    provider: 'openrouter', model: 'provider/model', key: 'test-key',
    messages: [{ role: 'user', content: 'summarize this room' }],
  }, fetcher);
  assert.equal(result.text, 'A real recap.');
  assert.equal(result.usage.total_tokens, 31);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer test-key');
  assert.equal(JSON.parse(calls[0].init.body).messages[0].content, 'summarize this room');
});

test('Anthropic requests use the Messages API contract and parse text blocks', async () => {
  const { fetcher, calls } = makeFetch({ content: [{ type: 'text', text: 'Claude response.' }], usage: { input_tokens: 8, output_tokens: 5 } });
  const result = await requestChat({
    provider: 'anthropic', model: 'claude-model', key: 'anthropic-test-key',
    messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'hello' }],
  }, fetcher);
  assert.equal(result.text, 'Claude response.');
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(calls[0].init.headers['anthropic-version'], '2023-06-01');
  assert.equal(calls[0].init.headers['anthropic-dangerous-direct-browser-access'], 'true');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.system, 'Be brief.');
  assert.equal(body.messages[0].content, 'hello');
});

test('Gemini chat parses generated text and preserves provider usage metadata', async () => {
  const { fetcher } = makeFetch({ candidates: [{ content: { parts: [{ text: 'Gemini response.' }] } }], usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 4 } });
  const result = await requestChat({ provider: 'gemini', model: 'gemini-test', key: 'test-key', messages: [{ role: 'user', content: 'hello' }] }, fetcher);
  assert.equal(result.text, 'Gemini response.');
  assert.equal(result.usage.promptTokenCount, 9);
});

test('local llama.cpp uses an OpenAI-compatible URL and does not require an API key', async () => {
  const { fetcher, calls } = makeFetch({ choices: [{ message: { content: 'Local answer.' } }] });
  const result = await requestChat({
    provider: 'local', baseUrl: 'http://127.0.0.1:8081/v1', model: 'abl', key: '',
    messages: [{ role: 'user', content: 'hello' }],
  }, fetcher);
  assert.equal(result.text, 'Local answer.');
  assert.equal(calls[0].url, 'http://127.0.0.1:8081/v1/chat/completions');
  assert.equal(calls[0].init.headers.Authorization, undefined);
});

test('remote custom endpoints must use HTTPS; only loopback may use HTTP', async () => {
  const { fetcher } = makeFetch({ choices: [{ message: { content: 'ok' } }] });
  await assert.rejects(requestChat({
    provider: 'custom', baseUrl: 'http://example.com/v1', model: 'm', key: 'k',
    messages: [{ role: 'user', content: 'hello' }],
  }, fetcher), /HTTPS|loopback/i);
});

test('OpenRouter reports a per-key cap accurately without calling it account balance', async () => {
  const { fetcher, calls } = makeFetch({ data: { limit_remaining: 12.34, limit_reset: 'monthly', usage: 7.66, usage_monthly: 7.66 } });
  const result = await readProviderUsage({ provider: 'openrouter', key: 'test-key' }, fetcher);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/key');
  assert.equal(result.kind, 'per-key-cap');
  assert.equal(result.remainingUsd, 12.34);
  assert.equal(result.reset, 'monthly');
  assert.match(result.note, /not.*account balance/i);
});

test('providers without safe balance APIs report unavailable rather than inventing a number', async () => {
  const result = await readProviderUsage({ provider: 'openai', key: 'test-key' }, async () => { throw new Error('must not call'); });
  assert.equal(result.available, false);
  assert.match(result.message, /billing|usage/i);
});

test('provider model discovery returns model IDs from the real OpenRouter catalog response', async () => {
  const { fetcher, calls } = makeFetch({ data: [{ id: 'a/model', name: 'Model A' }, { id: 'b/model', name: 'Model B' }] });
  const models = await listModels({ provider: 'openrouter', key: 'test-key' }, fetcher);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/models');
  assert.deepEqual(models.map(m => m.id), ['a/model', 'b/model']);
});

test('image discovery filters the live OpenRouter catalog to image-capable choices', async () => {
  const { fetcher, calls } = makeFetch({ data: [
    { id: 'model/image', name: 'Image model', architecture: { output_modalities: ['image'] } },
    { id: 'model/text', name: 'Text model', architecture: { output_modalities: ['text'] } },
  ] });
  const models = await listImageModels({ provider: 'openrouter', key: 'test-key' }, fetcher);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/images/models');
  assert.deepEqual(models.map(model => model.id), ['model/image']);
});

test('OpenRouter image generation returns inline image bytes and actual cost metadata', async () => {
  const { fetcher, calls } = makeFetch({ data: [{ b64_json: 'aW1hZ2U=', media_type: 'image/png' }], usage: { cost: 0.04 } });
  const result = await generateImage({
    provider: 'openrouter', key: 'test-key', model: 'image/model', prompt: 'a red nebula', aspectRatio: '16:9',
  }, fetcher);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/images');
  assert.equal(JSON.parse(calls[0].init.body).model, 'image/model');
  assert.equal(result.dataUrl, 'data:image/png;base64,aW1hZ2U=');
  assert.equal(result.costUsd, 0.04);
});

test('OpenAI image ratio is translated to a supported portrait or landscape size', async () => {
  const { fetcher, calls } = makeFetch({ data: [{ b64_json: 'aW1hZ2U=' }] });
  await generateImage({ provider: 'openai', key: 'test-key', model: 'gpt-image-1', prompt: 'nebula', aspectRatio: '16:9' }, fetcher);
  assert.equal(JSON.parse(calls[0].init.body).size, '1536x1024');
});
test('Imgur upload uses the registered Client-ID flow and returns a share URL', async () => {
  let uploaded;
  const fetcher = async (url, init) => {
    uploaded = { url: String(url), init, image: init.body.get('image'), type: init.body.get('type') };
    return response({ success: true, data: { link: 'https://i.imgur.com/demo.png' } });
  };
  const result = await uploadToImgur({ clientId: 'public-client-id', dataUrl: 'data:image/png;base64,aW1hZ2U=' }, fetcher);
  assert.equal(uploaded.url, 'https://api.imgur.com/3/image');
  assert.equal(uploaded.init.headers.Authorization, 'Client-ID public-client-id');
  assert.equal(uploaded.image, 'aW1hZ2U=');
  assert.equal(uploaded.type, 'base64');
  assert.equal(result.url, 'https://i.imgur.com/demo.png');
});

test('Imgur can save an expiring provider image URL by reference', async () => {
  let uploaded;
  const fetcher = async (url, init) => {
    uploaded = { image: init.body.get('image'), type: init.body.get('type') };
    return response({ success: true, data: { link: 'https://i.imgur.com/from-url.png' } });
  };
  const result = await uploadToImgur({ clientId: 'public-client-id', imageUrl: 'https://images.example/generated.png' }, fetcher);
  assert.equal(uploaded.image, 'https://images.example/generated.png');
  assert.equal(uploaded.type, 'url');
  assert.equal(result.url, 'https://i.imgur.com/from-url.png');
});
