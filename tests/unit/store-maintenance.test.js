import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadListing } from '../../scripts/listing.mjs';

test('edge drift reads shortDescription from the public add-ons API', async () => {
  const { config, locales } = loadListing();
  const locale = locales['pt-PT'];
  const summary = locale.summary;
  const description = locale.description.join('\n');
  const edgeId = config.stores.edge.id;

  const edgeFixture = {
    name: 'Livros Mais Baratos PT',
    crxId: edgeId,
    locale: 'pt-PT',
    shortDescription: summary,
    description
  };
  assert.equal(Object.hasOwn(edgeFixture, 'shortDescrição'), false);

  const chromeHtml = `<html><head><meta name="description" content="${summary}"></head><body><div jsname="ij8cu"><p>ignored</p><p>${description}</p></div></body></html>`;
  const firefoxBody = {
    summary: { 'pt-PT': summary },
    description: { 'pt-PT': description }
  };

  const originalFetch = globalThis.fetch;
  const originalArgv = process.argv.slice();
  const originalExitCode = process.exitCode;
  const requested = [];

  globalThis.fetch = async url => {
    const href = String(url);
    requested.push(href);
    if (href.includes('/addons/getproductdetailsbycrxid/')) {
      assert.match(href, new RegExp(edgeId));
      return new Response(JSON.stringify(edgeFixture), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (href.includes('chromewebstore.google.com')) {
      return new Response(chromeHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    if (href.includes('addons.mozilla.org')) {
      return new Response(JSON.stringify(firefoxBody), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    throw new Error('Unexpected URL ' + href);
  };

  process.argv = ['node', 'scripts/store-maintenance.mjs', 'drift'];
  process.exitCode = 0;

  try {
    await import(`../../scripts/store-maintenance.mjs?t=${Date.now()}`);
    const report = JSON.parse(readFileSync('work/store-maintenance/report.json', 'utf8'));
    const edge = report.results.find(result => result.store === 'edge');
    assert.equal(report.mode, 'drift');
    assert.equal(edge?.status, 'clean', edge?.detail);
    assert.equal(process.exitCode || 0, 0);
    assert(requested.some(href => href.includes('getproductdetailsbycrxid')));
  } finally {
    globalThis.fetch = originalFetch;
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
  }
});
