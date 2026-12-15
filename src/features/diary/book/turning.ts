/** Bends a sheet of paper. The leaf is a chain of narrow strips, each hinged on the last. */
export interface Faces { front: HTMLElement | null; back: HTMLElement | null }
export interface Leaf { el: HTMLElement; set: (t: number) => void; remove: () => void }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function copyOf(source: HTMLElement | null, w: number, shift: number) {
  const holder = document.createElement('div');
  holder.className = 'copy';
  holder.style.cssText = `width:${w}px;height:100%;left:${-shift}px`;
  if (source) {
    const c = source.cloneNode(true) as HTMLElement;
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    holder.append(c);
  }
  return holder;
}

/** w, h: size of one page. x: where the hinge is. */
export function makeLeaf(host: HTMLElement, { front, back }: Faces, w: number, h: number, x: number): Leaf {
  const n = w < 430 ? 7 : 9, sw = w / n;
  const el = document.createElement('div');
  el.className = 'leaf';
  el.setAttribute('aria-hidden', 'true');
  el.inert = true;
  el.style.cssText = `left:${x}px;width:${w}px;height:${h}px`;
  const casts = [0, 1].map((i) => {
    const c = document.createElement('div');
    c.className = 'cast';
    c.style.cssText = `left:${i ? x : x - w}px;width:${w}px;height:${h}px;background:linear-gradient(${i ? 90 : 270}deg, rgb(30 18 6 / .62), rgb(30 18 6 / .12) 55%, transparent)`;
    host.append(c);
    return c;
  });
  const strips: { el: HTMLElement; f: HTMLElement[]; b: HTMLElement[] }[] = [];
  let parent: HTMLElement = el;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div');
    s.className = 'strip3';
    s.style.width = `${sw}px`;
    if (i) s.style.left = `${sw}px`;
    const make = (kind: 'f' | 'b') => {
      const face = document.createElement('div');
      face.className = `face ${kind}`;
      face.append(copyOf(kind === 'f' ? front : back, w, kind === 'f' ? i * sw : (n - 1 - i) * sw));
      // Two crossed gradients meet the next strip at the same shade, so the curl has no bands.
      const lit = ['right', 'left'].map((to) => {
        const g = document.createElement('div');
        g.className = 'lit';
        g.style.background = `linear-gradient(to ${to}, rgb(38 24 10), rgb(38 24 10 / 0))`;
        face.append(g);
        return g;
      });
      s.append(face);
      return lit;
    };
    strips.push({ el: s, f: make('f'), b: make('b') });
    parent.append(s);
    parent = s;
  }
  host.append(el);
  const set = (t: number) => {
    const swing = Math.sin(Math.PI * t), bend = Math.sin(2 * Math.PI * t) * 62 + swing * 20;
    const at = (u: number) => clamp(180 * t + bend * (u - 0.42), 0, 180);
    const shade = (u: number, depth: number) => String(Math.sin((at(u) * Math.PI) / 180) * depth);
    let before = 0;
    strips.forEach((s, i) => {
      const angle = at((i + 0.5) / n), from = i / n, to = (i + 1) / n;
      s.el.style.transform = `rotateY(${-(angle - before)}deg)`;
      before = angle;
      s.f[0].style.opacity = shade(from, 0.3); s.f[1].style.opacity = shade(to, 0.3);
      s.b[0].style.opacity = shade(to, 0.2); s.b[1].style.opacity = shade(from, 0.2);
    });
    casts[0].style.opacity = String(t > 0.5 ? swing * 0.75 : 0);
    casts[1].style.opacity = String(t < 0.62 ? swing * 0.8 : swing * 0.3);
  };
  return { el, set, remove: () => { el.remove(); casts.forEach((c) => c.remove()); } };
}

/** Runs f from 0 to 1, or jumps to the end when told to. */
export function glide(ms: number, f: (p: number) => void, done: () => void) {
  let raf = 0, start = 0, over = false;
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); f(1); done(); };
  const tick = (now: number) => { start ||= now; const p = (now - start) / ms; if (p >= 1) return end(); f(p); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  return { finish: end, cancel: () => { over = true; cancelAnimationFrame(raf); } };
}
export const easeTurn = (p: number) => (1 - Math.cos(Math.PI * p ** 0.92)) / 2;
export const easeOut = (p: number) => 1 - (1 - p) ** 3;

let ctx: AudioContext | null = null;
/** A soft page sound, made on the spot. Only ever plays when the person has turned it on. */
export function pageSound(ms = 520) {
  ctx ??= new AudioContext();
  const len = (ctx.sampleRate * ms) / 1000, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) { const p = i / len; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * p) ** 2 * (0.55 + 0.45 * Math.sin(p * 34)); }
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), vol = ctx.createGain();
  src.buffer = buf; band.type = 'bandpass'; band.Q.value = 0.7;
  band.frequency.setValueAtTime(1700, ctx.currentTime); band.frequency.linearRampToValueAtTime(3600, ctx.currentTime + ms / 1500); band.frequency.linearRampToValueAtTime(1200, ctx.currentTime + ms / 1000);
  vol.gain.value = 0.16;
  src.connect(band).connect(vol).connect(ctx.destination);
  src.start();
}
