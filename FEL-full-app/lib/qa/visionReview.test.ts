// visionReview — the prompts, the request, the parse and the review file, with a fake client (quality pass 8, plan #57).
// No model is called here, and none may be: the only client in this file is a function that returns a string.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VISION_MODEL, VISION_BARS, assertLocalEndpoint, buildPrompt, buildRequest, buildReview, checkFrame, parseAnswer, reviewMarkdown, visionBar,
  type OllamaRequest, type VisionClient,
} from './visionReview';

describe('the bars and the prompt', () => {
  it('the plan\'s three Vision bars, each tied to its item, plus the grounding check', () => {
    expect(VISION_BARS.map((b) => [b.id, b.item])).toEqual([['A', 25], ['B', 27], ['C', 28], ['ground', 26]]);
    expect(visionBar('A').passWhen).toMatch(/one clear light direction/);
    expect(visionBar('B').failWhen).toMatch(/photo backdrop/);
    expect(visionBar('C').failWhen).toMatch(/stretched/);
    expect(() => visionBar('Z')).toThrow(/no bar/);
  });

  it('every prompt states the pass and the fail, allows "unsure", and asks for the exact JSON', () => {
    for (const b of VISION_BARS) {
      const p = buildPrompt(b);
      expect(p).toContain(`PASS when ${b.passWhen}.`);
      expect(p).toContain(`FAIL when ${b.failWhen}.`);
      expect(p).toContain('"unsure"');
      expect(p).toContain('"verdict": "pass" | "fail" | "unsure"');
    }
  });

  it('the prompt never names the frame or which set it is from (nothing to lead the model)', () => {
    for (const b of VISION_BARS) expect(buildPrompt(b)).not.toMatch(/before|after|approved|\.png/i);
  });

  it('the request: the local model by default, one image, no stream, JSON out, the same answer every time', () => {
    const r = buildRequest(visionBar('A'), 'QUJD');
    expect(r).toEqual({ model: 'gemma4:12b', prompt: buildPrompt(visionBar('A')), images: ['QUJD'], stream: false, format: 'json', options: { temperature: 0, seed: 7 } });
    expect(DEFAULT_VISION_MODEL).toBe('gemma4:12b');
    expect(buildRequest(visionBar('A'), 'QUJD', 'other:1b').model).toBe('other:1b');
    expect(() => buildRequest(visionBar('A'), '')).toThrow(/empty image/);
  });
});

describe('local only', () => {
  it('accepts this machine, and returns the generate URL', () => {
    expect(assertLocalEndpoint('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434/api/generate');
    expect(assertLocalEndpoint('http://localhost:11434/')).toBe('http://localhost:11434/api/generate');
    expect(assertLocalEndpoint('http://[::1]:11434')).toBe('http://[::1]:11434/api/generate');
  });

  it('refuses every other host, however it is spelled', () => {
    for (const u of ['http://192.168.1.20:11434', 'https://api.example.com', 'http://localhost.example.com:11434', 'http://127.0.0.1.example.com', 'http://0.0.0.0:11434', 'http://mac-mini.local:11434', 'http://user:pw@localhost:11434', 'file:///tmp/x', 'not a url']) {
      expect(() => assertLocalEndpoint(u), u).toThrow();
    }
  });
});

describe('parseAnswer', () => {
  it('clean JSON', () => {
    expect(parseAnswer('{"describe":"A court at dusk.","verdict":"pass","reason":"Shadows fall to the right."}')).toEqual({ verdict: 'pass', describe: 'A court at dusk.', reason: 'Shadows fall to the right.', parsed: true });
  });

  it('JSON inside a code fence or after a sentence, and a verdict in capitals', () => {
    expect(parseAnswer('Here is my answer:\n```json\n{"describe":"x","verdict":"FAIL","reason":"a tree floats"}\n```')).toMatchObject({ verdict: 'fail', parsed: true });
  });

  it('anything else is "unsure" and NOT parsed (so it is flagged), never a pass', () => {
    for (const t of ['', '   ', 'pass', 'It looks fine to me, pass.', '{"verdict":"great"}', '{"verdict":true}', '[1,2]', '{broken', '{"reason":"no verdict"}']) {
      expect(parseAnswer(t), JSON.stringify(t)).toMatchObject({ verdict: 'unsure', parsed: false });
    }
    expect(parseAnswer(undefined as unknown as string)).toMatchObject({ verdict: 'unsure', parsed: false });
  });

  it('long text is cut, not trusted', () => {
    expect(parseAnswer(JSON.stringify({ verdict: 'fail', reason: 'x'.repeat(5000), describe: 7 }))).toMatchObject({ verdict: 'fail', describe: '', parsed: true });
    expect(parseAnswer(JSON.stringify({ verdict: 'fail', reason: 'x'.repeat(5000) })).reason).toHaveLength(400);
  });
});

describe('checkFrame + the review, with a fake client', () => {
  const seen: OllamaRequest[] = [];
  const answers: Record<string, string> = {
    A: '{"describe":"A court.","verdict":"pass","reason":"One light."}',
    B: '{"describe":"A court.","verdict":"fail","reason":"A photo sky behind the wall."}',
    C: 'I think the floor is fine',
  };
  const fake: VisionClient = async (req) => {
    seen.push(req);
    const bar = VISION_BARS.find((b) => req.prompt.includes(`Rule "${b.title}"`))!;
    if (bar.id === 'ground') throw new Error('connect ECONNREFUSED 127.0.0.1:11434');
    return answers[bar.id];
  };

  it('a pass is not flagged; a fail, an unparsed answer and a failed request all are', async () => {
    const checks = [];
    for (const b of VISION_BARS) checks.push(await checkFrame(fake, 'onevone__desktop__a000.png', 'QUJD', b));
    expect(checks.map((c) => [c.bar, c.verdict, c.flagged])).toEqual([['A', 'pass', false], ['B', 'fail', true], ['C', 'unsure', true], ['ground', 'unsure', true]]);
    expect(checks[3].error).toMatch(/ECONNREFUSED/);
    expect(checks.every((c) => c.human === '')).toBe(true);
    expect(seen).toHaveLength(4);
    expect(seen.every((r) => r.images.length === 1 && r.images[0] === 'QUJD' && r.model === 'gemma4:12b')).toBe(true);

    const review = buildReview(checks, 'gemma4:12b', 'http://127.0.0.1:11434/api/generate', '2026-12-22T00:00:00.000Z');
    expect(review).toMatchObject({ frames: 1, flagged: 3, state: 'needs-human' });
    const md = reviewMarkdown(review);
    expect(md).toContain('## Flagged (3)');
    expect(md).toContain('bar B · model says fail');
    expect(md).toContain('why: A photo sky behind the wall.');
    expect(md.match(/ {2}- human: $/gm)).toHaveLength(3);          // one empty line to fill in per flag
    expect(md).toContain('## Passed by the model (1)');
  });

  it('nothing flagged is "model-clear", which is still not the plan\'s proof', async () => {
    const ok: VisionClient = async () => '{"describe":"x","verdict":"pass","reason":"y"}';
    const c = await checkFrame(ok, 'f.png', 'QUJD', visionBar('A'));
    const review = buildReview([c], 'gemma4:12b', 'http://localhost:11434/api/generate', 'now');
    expect(review).toMatchObject({ flagged: 0, state: 'model-clear' });
    expect(reviewMarkdown(review)).toContain('None.');
  });
});
