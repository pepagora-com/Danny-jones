/** Puts the pictures of a finished design into the file library of the Shopify shop. */
import { config } from '../config.js';

const VERSION = '2026-10';
const { store, clientId, clientSecret } = config.shopify;
export const shopifyOn = () => !!store;
export const shopifyFiles = () => !!(store && clientId && clientSecret);

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const call = async (url, options) => {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Shopify answered ${res.status} at ${new URL(url).pathname}`);
  return res;
};

let key = { value: '', until: 0 };
/** Shopify gives out a key for 24 hours in exchange for the id and secret of the app. */
async function accessKey() {
  if (key.until > Date.now()) return key.value;
  const res = await call(`https://${store}/admin/oauth/access_token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error('Shopify gave no access key');
  key = { value: data.access_token, until: Date.now() + Math.max(60, (data.expires_in || 3600) - 300) * 1000 };
  return key.value;
}

async function admin(query, variables) {
  const res = await call(`https://${store}/admin/api/${VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shopify-access-token': await accessKey() },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = await res.json();
  const problem = errors?.[0] || Object.values(data || {}).flatMap((x) => x?.userErrors || [])[0];
  if (problem) throw new Error(`Shopify: ${problem.message}`);
  return data;
}

/**
 * Upload pictures [{ name, alt, data }] and return [{ id, url }] in the same order.
 * Shopify prepares a file in the background, so this waits until every one has its address.
 */
export async function saveFiles(pictures) {
  const { stagedUploadsCreate: staged } = await admin(
    `mutation ($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { message } }
    }`,
    { input: pictures.map((p) => ({ filename: p.name, mimeType: 'image/webp', resource: 'IMAGE', httpMethod: 'POST', fileSize: String(p.data.length) })) },
  );
  await Promise.all(
    staged.stagedTargets.map((target, i) => {
      const form = new FormData();
      for (const x of target.parameters) form.append(x.name, x.value);
      form.append('file', new Blob([pictures[i].data], { type: 'image/webp' }), pictures[i].name);
      return call(target.url, { method: 'POST', body: form });
    }),
  );
  const { fileCreate } = await admin(
    `mutation ($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id } userErrors { message } } }`,
    { files: staged.stagedTargets.map((t, i) => ({ originalSource: t.resourceUrl, contentType: 'IMAGE', alt: pictures[i].alt })) },
  );
  const ids = fileCreate.files.map((f) => f.id);
  for (let tries = 0; tries < 20; tries++) {
    await wait(tries ? 1000 : 300);
    const { nodes } = await admin(`query ($ids: [ID!]!) { nodes(ids: $ids) { ... on MediaImage { id fileStatus image { url } } } }`, { ids });
    if (nodes.some((n) => n?.fileStatus === 'FAILED')) throw new Error('Shopify could not read a picture');
    if (nodes.every((n) => n?.image?.url)) return nodes.map((n) => ({ id: n.id, url: n.image.url }));
  }
  throw new Error('Shopify took too long to prepare the pictures');
}
