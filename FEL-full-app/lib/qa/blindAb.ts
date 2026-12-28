// blindAb — THE BLIND BEFORE / AFTER SHEET AND ITS SCORE (quality pass 8, plan #58; docs/QA-GATE-RUNBOOK.md).
//
// Plan #58: "Before and after frames, unlabelled and shuffled, next to the reference stills; the after frame must be picked
// as better for every phase."
//
// A sheet is built from pairs (a before frame and an after frame of the same shot) and, optionally, reference stills:
//   * the pairs come in a shuffled order and each pair's two frames on shuffled sides, from a seed that is recorded;
//   * on the sheet a frame is only "left" or "right": the files are copied to neutral names (pair-03-L.png) and re-encoded,
//     so neither the name nor the PNG's own text chunks say which is which;
//   * the KEY (which side is the after frame) is a separate file. The sheet carries only the key's SHA-256, so the key can
//     be handed to nobody until the picks are in, and cannot be swapped afterwards without the hash showing it;
//   * the sheet is one static HTML file: no script source, style sheet, font or image from anywhere but its own folder
//     (a Content-Security-Policy in the page says so to the browser too);
//   * the score reads the picks and the key. A phase passes only when EVERY one of its pairs picked the after frame:
//     "same" and an unanswered pair are not picks of the after frame.
//
// Pure: no file, no hashing library (the caller passes a sha256 function), no clock.

export interface AbPair {
  /** Stable id of the shot (the frame's file name is a good one). Never shown on the sheet. */
  id: string;
  /** The plan phase (or any group) this pair proves. The score is per phase. */
  phase: string;
  before: string;
  after: string;
  /** Reference stills shown beside this pair (paths). They are references, not candidates: never picked, never shuffled in. */
  references?: string[];
}

export type Side = 'L' | 'R';
export type Pick = Side | 'same';

/** mulberry32: a small seeded generator, the one scripts/probes/_perf-sweep.mts seeds Math.random with. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pure: a Fisher–Yates shuffle of a copy, from the generator. */
export function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface SheetSlot {
  /** 1-based position on the sheet. */
  n: number;
  /** The neutral file names the frames are copied to. */
  left: string;
  right: string;
  references: string[];
}

export interface KeyEntry { n: number; pairId: string; phase: string; after: Side; leftSource: string; rightSource: string; referenceSources: string[] }

export interface AbKey { version: 1; sheetId: string; seed: number; entries: KeyEntry[] }

export interface AbSheet { sheetId: string; slots: SheetSlot[]; key: AbKey; /** source path → neutral name, for the script's copy step */ copies: Array<{ from: string; to: string }> }

const pad = (n: number) => String(n).padStart(2, '0');

/** Pure: the sheet's layout and its key from the pairs and a seed. The same pairs and seed give the same sheet. */
export function buildSheet(pairs: readonly AbPair[], seed: number, sheetId: string): AbSheet {
  if (!pairs.length) throw new Error('blindAb: no pairs');
  if (!Number.isInteger(seed)) throw new Error('blindAb: the seed must be an integer');
  const ids = new Set<string>();
  for (const p of pairs) {
    if (ids.has(p.id)) throw new Error(`blindAb: two pairs share the id "${p.id}"`);
    ids.add(p.id);
    if (!p.before || !p.after || p.before === p.after) throw new Error(`blindAb: pair "${p.id}" needs two different frames`);
  }
  const rnd = mulberry32(seed);
  const order = shuffled(pairs, rnd);
  const slots: SheetSlot[] = [];
  const entries: KeyEntry[] = [];
  const copies: Array<{ from: string; to: string }> = [];
  order.forEach((p, i) => {
    const n = i + 1;
    const afterLeft = rnd() < 0.5;
    const left = `pair-${pad(n)}-L.png`, right = `pair-${pad(n)}-R.png`;
    const leftSource = afterLeft ? p.after : p.before, rightSource = afterLeft ? p.before : p.after;
    const refs = (p.references ?? []).map((from, k) => ({ from, to: `pair-${pad(n)}-ref${k + 1}.png` }));
    copies.push({ from: leftSource, to: left }, { from: rightSource, to: right }, ...refs);
    slots.push({ n, left, right, references: refs.map((r) => r.to) });
    entries.push({ n, pairId: p.id, phase: p.phase, after: afterLeft ? 'L' : 'R', leftSource, rightSource, referenceSources: refs.map((r) => r.from) });
  });
  return { sheetId, slots, key: { version: 1, sheetId, seed, entries }, copies };
}

/** Pure: the key file's text. Its SHA-256 is what the sheet carries. Canonical: the same key always serialises the same. */
export function keyText(key: AbKey): string { return JSON.stringify(key, null, 2) + '\n'; }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Pure: the sheet's HTML. It names no pair, phase or source file: only "Pair n", "Left", "Right", the references, the
 * sheet id and the key's hash. The picks are saved as a JSON file by the page's own script (a download; nothing is sent).
 */
export function sheetHtml(slots: readonly SheetSlot[], sheetId: string, keySha256: string): string {
  if (!/^[0-9a-f]{64}$/.test(keySha256)) throw new Error('blindAb: the key hash must be a SHA-256 in hex');
  const rows = slots.map((s) => `
<section class="pair" data-n="${s.n}">
  <h2>Pair ${s.n}</h2>
  <div class="frames">
    <figure><img src="${esc(s.left)}" alt="Pair ${s.n}, left frame"><figcaption>Left</figcaption></figure>
    <figure><img src="${esc(s.right)}" alt="Pair ${s.n}, right frame"><figcaption>Right</figcaption></figure>
  </div>${s.references.length ? `
  <div class="refs"><p>Reference</p>${s.references.map((r, k) => `<img src="${esc(r)}" alt="Pair ${s.n}, reference ${k + 1}">`).join('')}</div>` : ''}
  <fieldset><legend>Which frame is better?</legend>
    <label><input type="radio" name="p${s.n}" value="L"> Left</label>
    <label><input type="radio" name="p${s.n}" value="R"> Right</label>
    <label><input type="radio" name="p${s.n}" value="same"> No difference</label>
  </fieldset>
</section>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>Blind comparison ${esc(sheetId)}</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;margin:24px;background:#111;color:#eee}
h1{font-size:22px}h2{font-size:18px;margin:32px 0 8px}
.frames{display:flex;gap:12px;flex-wrap:wrap}figure{margin:0;flex:1 1 320px}
img{max-width:100%;height:auto;display:block;border:1px solid #444}
.refs{margin-top:8px}.refs img{max-width:240px;display:inline-block;margin-right:8px}.refs p{margin:0 0 4px;color:#aaa}
fieldset{border:0;padding:8px 0}label{margin-right:16px}
button{font:inherit;padding:10px 16px;margin-top:24px}
#left{color:#aaa}
</style>
</head>
<body>
<h1>Blind comparison</h1>
<p>For each pair, pick the frame that looks better. The frames are in a shuffled order and on shuffled sides. Pick "No difference" if you cannot tell.</p>
<p>Sheet <code id="sheet">${esc(sheetId)}</code> · key hash <code id="keyhash">${keySha256}</code></p>
${rows}
<p id="left"></p>
<button id="save" type="button">Save my picks</button>
<p>If no file is saved, copy the text that appears here into a file named picks.json:</p>
<textarea id="out" readonly rows="6" style="width:100%"></textarea>
<script>
(function () {
  var total = ${slots.length};
  function picks() {
    var out = {};
    for (var n = 1; n <= total; n++) {
      var c = document.querySelector('input[name="p' + n + '"]:checked');
      if (c) out[n] = c.value;
    }
    return out;
  }
  function count() {
    var done = Object.keys(picks()).length;
    document.getElementById('left').textContent = done + ' of ' + total + ' answered';
  }
  document.addEventListener('change', count); count();
  document.getElementById('save').addEventListener('click', function () {
    var body = JSON.stringify({ version: 1, sheetId: document.getElementById('sheet').textContent, keySha256: document.getElementById('keyhash').textContent, picks: picks() }, null, 2);
    document.getElementById('out').value = body;
    var a = document.createElement('a');
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(body);
    a.download = 'picks-' + document.getElementById('sheet').textContent + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  });
})();
</script>
</body>
</html>
`;
}

export interface AbPicks { version: 1; sheetId: string; keySha256: string; picks: Record<string, string> }

export interface PairScore { n: number; pairId: string; phase: string; pick: Pick | null; pickedAfter: boolean }
export interface PhaseScore { phase: string; pairs: number; pickedAfter: number; pass: boolean }
export interface AbScore {
  /** 'pass' only when every phase passed. 'invalid' when the picks do not belong to this key. */
  verdict: 'pass' | 'fail' | 'invalid';
  why: string;
  pairs: PairScore[];
  phases: PhaseScore[];
}

/**
 * Pure: the picks against the key. `keySha256` is the hash of the key file as it is on disk now: it must equal the hash the
 * sheet carried (and the picks file copied), or the key is not the one the sheet was made with.
 */
export function scorePicks(key: AbKey, keySha256: string, picks: AbPicks): AbScore {
  const invalid = (why: string): AbScore => ({ verdict: 'invalid', why, pairs: [], phases: [] });
  if (!picks || picks.version !== 1 || typeof picks.picks !== 'object' || picks.picks === null) return invalid('the picks file is not a version 1 picks file');
  if (picks.sheetId !== key.sheetId) return invalid(`the picks are for sheet "${picks.sheetId}", the key is for "${key.sheetId}"`);
  if (picks.keySha256 !== keySha256) return invalid('the key file is not the one this sheet was made with (its hash differs from the hash on the sheet)');
  const pairs: PairScore[] = key.entries.map((e) => {
    const raw = picks.picks[String(e.n)];
    const pick: Pick | null = raw === 'L' || raw === 'R' || raw === 'same' ? raw : null;
    return { n: e.n, pairId: e.pairId, phase: e.phase, pick, pickedAfter: pick === e.after };
  });
  const names = [...new Set(pairs.map((p) => p.phase))].sort();
  const phases: PhaseScore[] = names.map((phase) => {
    const own = pairs.filter((p) => p.phase === phase);
    const got = own.filter((p) => p.pickedAfter).length;
    return { phase, pairs: own.length, pickedAfter: got, pass: own.length > 0 && got === own.length };
  });
  const failed = phases.filter((p) => !p.pass);
  return {
    verdict: failed.length ? 'fail' : 'pass',
    why: failed.length ? `the after frame was not picked for every pair of: ${failed.map((p) => `${p.phase} (${p.pickedAfter}/${p.pairs})`).join(', ')}` : `the after frame was picked for all ${pairs.length} pairs`,
    pairs, phases,
  };
}
