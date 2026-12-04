// The KTX2 decoder comes from this site, never a CDN (lane/art-pipeline; owner 2026-12-04: "KTX2 texture compression: Yes, add it", a
// self-hosted transcoder, no third-party CDN at runtime). As meshyProps.draco.test does for the Draco decoder.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KhronosTextureContainer2 } from '@babylonjs/core';
import { KTX2_DECODER_BASE, KTX2_DECODER_VERSION, KTX2_URLS, useSelfHostedKtx2 } from './ktx2Decoder';

const PUBLIC = join(__dirname, '../../../public');

describe('Babylon\'s KTX2 decoder is pointed at public/loaders/ktx2', () => {
  it('useSelfHostedKtx2 sets every URL Babylon may fetch, each under /loaders/ktx2/, and no URL leaves this site', () => {
    useSelfHostedKtx2();
    const cfg = KhronosTextureContainer2.URLConfig as Record<string, string | null>;
    // every key Babylon's URLConfig has is set (a null one falls back to the CDN inside the decoder)
    for (const k of Object.keys(cfg)) expect(cfg[k], k).toBe((KTX2_URLS as Record<string, string>)[k]);
    for (const [k, u] of Object.entries(KTX2_URLS)) {
      expect(u.startsWith(KTX2_DECODER_BASE), k).toBe(true);
      expect(u).not.toMatch(/^https?:|^\/\//);
      expect(existsSync(join(PUBLIC, u)), `${u} is served from public/`).toBe(true);
    }
  });
  it('the files are the installed Babylon\'s version', async () => {
    const core = (await import('@babylonjs/core/package.json')).default as { version: string };
    expect(KTX2_DECODER_VERSION).toBe(core.version);
  });
});
