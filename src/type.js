// The film's type: the title card, the spoken lines in the picture, the
// end card. Drawn on a 2D canvas over the diorama, on the same pixel grid as
// the diorama itself, so the words sit in the picture rather than on top of
// it.
//
// Nothing is downloaded: the face is a serif the browser already has.

const SERIF = 'Georgia, "Times New Roman", Times, serif';
const INK = '#e6dcc6';
const INK_DIM = '#a99c84';

// —— where the words sit ————————————————————————————————————————————————————
// The words live in the lower band of the picture: low, to the left, on the
// same grid as the diorama. The band is bottom-anchored so a line never rides
// the frame edge, and the type is laid out to fit inside it: the largest size
// that fits the band, down to a floor. The band is deep enough to hold the
// name of the speaker above the words as well.
const MAX_WIDTH = 0.76;   // of the canvas width
const BAND = 0.35;        // of the canvas height
const CEIL = 0.115;       // of the canvas height
const FLOOR = 0.075;      // of the canvas height: the smallest any word is
const BOTTOM = 0.93;      // of the canvas height: the last baseline
const LEFT = 0.07;        // of the canvas width
const LEADING = 1.18;
const NAME_SIZE = 0.033;   // of the canvas height: the speaker's name
const NAME_GAP = 0.016;   // of the canvas height: between the name and the words

// The floor, in one place, for the check that holds the type to it.
export const TYPE = { MAX_WIDTH, BAND, CEIL, FLOOR, BOTTOM, LEFT, LEADING, NAME_SIZE, NAME_GAP };

// The space a speaker's name takes above the words.
export function nameHeight(H) {
  return H * (NAME_SIZE + NAME_GAP);
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The layout of one line of words: how big the type ends up, how many rows it
 * wraps to, and where the block sits.
 *
 * The size is found by laying the words out and shrinking until the block
 * fits the band, never below the floor. A line that cannot fit even at the
 * floor keeps the floor and its block is allowed to reach the top of the band
 * — the words are never dropped and never run off the bottom of the frame.
 *
 * A size can also be given: the film's type holds one size across a run of
 * spoken shots, so a long quote takes its neighbours down to the floor with it
 * and the words do not jump between one shot and the next.
 */
export function layoutFor(ctx, body, W, H, room = 0, size = 0) {
  const maxWidth = W * MAX_WIDTH;
  const band = H * BAND - room;
  const floor = Math.round(H * FLOOR);
  const ceil = Math.round(H * CEIL);

  ctx.font = `italic 500 ${ceil}px ${SERIF}`;
  let lines = wrap(ctx, body, maxWidth);
  let s = size;
  if (!s) {
    s = ceil;
    // two passes are enough: the row count only falls as the type grows
    for (let i = 0; i < 3; i++) {
      if (lines.length * s * LEADING <= band || s <= floor) break;
      s = Math.max(floor, Math.floor(band / (lines.length * LEADING)));
      ctx.font = `italic 500 ${s}px ${SERIF}`;
      const again = wrap(ctx, body, maxWidth);
      if (again.length === lines.length) { lines = again; break; }
      lines = again;
    }
  } else {
    ctx.font = `italic 500 ${s}px ${SERIF}`;
    lines = wrap(ctx, body, maxWidth);
  }
  const height = lines.length * s * LEADING;
  const bottom = H * BOTTOM;
  const top = bottom - (lines.length - 1) * s * LEADING;
  const inkTop = top - s * 0.78;   // where the capital letters begin
  ctx.font = `italic 500 ${s}px ${SERIF}`;
  let width = 0;
  for (const l of lines) width = Math.max(width, ctx.measureText(l).width);
  return { size: s, lines, height, top, inkTop, bottom, x: W * LEFT, width };
}

/** Would this line of words fit the band at this size? */
export function fitsAt(ctx, body, W, H, room, size) {
  const maxWidth = W * MAX_WIDTH;
  const band = H * BAND - room;
  ctx.font = `italic 500 ${size}px ${SERIF}`;
  const rows = wrap(ctx, body, maxWidth).length;
  return rows * size * LEADING <= band;
}

function tracked(ctx, text, x, y, spacing) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return cx - spacing - x;
}

/**
 * The card. `mode` is 'head' or 'tail'.
 */
export function drawCard(ctx, W, H, card, mode, k) {
  const fade = Math.min(1, k / 0.35);
  ctx.save();

  // The card is there from the first frame: the film opens on its black and
  // the title fades up on it, so there is no half-drawn frame at the head.
  ctx.fillStyle = '#171410';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = fade;

  const title = card.title;
  const sub = card.sub;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // the title, letterspaced and centred
  ctx.font = `600 ${Math.round(H * 0.115)}px ${SERIF}`;
  const titleW = ctx.measureText(title).width + title.length * 10;
  ctx.fillStyle = INK;
  ctx.shadowColor = 'rgba(0,0,0,.65)';
  ctx.shadowBlur = 26;
  tracked(ctx, title, (W - titleW) / 2, H * 0.5, 10);

  // a rule under it
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(230,220,198,.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 90, H * 0.5 + 34);
  ctx.lineTo(W * 0.5 + 90, H * 0.5 + 34);
  ctx.stroke();

  ctx.font = `italic 500 ${Math.round(H * 0.042)}px ${SERIF}`;
  ctx.fillStyle = INK_DIM;
  const subW = ctx.measureText(sub).width;
  ctx.fillText(sub, (W - subW) / 2, H * 0.5 + 74);

  if (mode === 'tail') {
    ctx.font = `500 ${Math.round(H * 0.024)}px ${SERIF}`;
    const credit = card.credits;
    const cw = ctx.measureText(credit).width;
    ctx.fillStyle = '#7f745f';
    ctx.fillText(credit, (W - cw) / 2, H * 0.82);
  }
  ctx.restore();
}

/**
 * A spoken line, in the picture, low and to the left, in italic.
 * `alpha` is how loud the words are on screen: they come in with the voice
 * and clear when the voice is done, so the picture and the sound agree.
 */
const layouts = new Map();

export function drawLine(ctx, W, H, text, alpha, quoted = false, speaker = '', size = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.shadowColor = 'rgba(0,0,0,.78)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 3;

  const body = quoted ? `“${text}”` : text;
  const key = `${size}|${speaker}${body}`;
  // the same twenty-eight lines are laid out again and again: lay each one
  // out once and keep it
  let layout = layouts.get(key);
  if (!layout) {
    layout = layoutFor(ctx, body, W, H, speaker ? nameHeight(H) : 0, size);
    layouts.set(key, layout);
  }
  ctx.font = `italic 500 ${layout.size}px ${SERIF}`;

  // the speaker's name, in small caps above the words: with the sound off the
  // film still says who is talking
  if (speaker) {
    const size = Math.round(H * NAME_SIZE);
    ctx.font = `italic 500 ${size}px ${SERIF}`;
    ctx.fillStyle = INK_DIM;
    tracked(ctx, speaker.toUpperCase(), layout.x, layout.top - H * NAME_GAP, size * 0.08);
    ctx.fillStyle = INK;
    ctx.font = `italic 500 ${layout.size}px ${SERIF}`;
  }

  let y = layout.top;
  for (const l of layout.lines) {
    ctx.fillText(l, layout.x, y);
    y += layout.size * LEADING;
  }
  ctx.restore();
}

/**
 * A small mark, in the film's own face, that says the film can be stopped or
 * started. It belongs to the page, not to the film: the painted mp4 never
 * stops and has nothing to click.
 */
export function drawCue(ctx, W, H, text, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha * 0.7;
  ctx.font = `italic 500 ${Math.round(H * 0.024)}px ${SERIF}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK_DIM;
  ctx.shadowColor = 'rgba(0,0,0,.78)';
  ctx.shadowBlur = 12;
  ctx.fillText(text, W * 0.93, H * 0.955);
  ctx.restore();
}

/**
 * A small mark, in the film's own face, that says the film is stopped. It
 * belongs to the page, not to the film: the painted mp4 never stops.
 */
export function drawPaused(ctx, W, H) {
  const h = Math.round(H * 0.032);
  const x = W * 0.94 - h;
  const y = H * 0.09;
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = INK_DIM;
  ctx.shadowColor = 'rgba(0,0,0,.78)';
  ctx.shadowBlur = 14;
  ctx.fillRect(x, y, Math.max(3, Math.round(h * 0.3)), h);
  ctx.fillRect(x + h * 0.55, y, Math.max(3, Math.round(h * 0.3)), h);
  ctx.font = `italic 500 ${h}px ${SERIF}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('paused', x - h * 0.5, y + h);
  ctx.restore();
}

/** The credit line under the end card. */export function drawCredits(ctx, W, H, text, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `italic 500 ${Math.round(H * 0.022)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8d8271';
  ctx.shadowColor = 'rgba(0,0,0,.7)';
  ctx.shadowBlur = 12;
  const w = ctx.measureText(text).width;
  ctx.fillText(text, (W - w) / 2, H * 0.88);
  ctx.restore();
}
