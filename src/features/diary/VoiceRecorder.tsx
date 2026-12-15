import { Mic, Pause, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toastError } from '@/app/ui';
import { Button, Field, Input, Sheet } from '@/components/ui';
import type { Media, OwnerType } from '@/db/types';
import { fmtDateTime, fmtDuration } from '@/lib/dates';
import { addMedia } from '@/lib/media';

function explain(e: unknown) {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError') return 'DearDay is not allowed to use the microphone. Allow it in your browser’s site settings, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found. Plug one in and try again.';
  if (name === 'NotReadableError') return 'Another app is using the microphone. Close it and try again.';
  return 'Recording could not start on this device.';
}

/** Owner can be a function, so a page is only created once there is something to keep. */
export function VoiceRecorder({ owner, onClose, onSaved }: { owner: { type: OwnerType; id: string; date?: string } | (() => Promise<{ type: OwnerType; id: string; date?: string }>); onClose: () => void; onSaved?: (m: Media) => void }) {
  const [state, setState] = useState<'idle' | 'recording' | 'paused' | 'done'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const meter = useRef<HTMLDivElement>(null);
  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (state !== 'recording') return;
    const t = setInterval(() => setSeconds((s) => s + 0.25), 250);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => () => rec.current?.stream.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      const audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 64;
      audio.createMediaStreamSource(stream).connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        if (r.state === 'inactive') return;
        analyser.getByteFrequencyData(bins);
        [...(meter.current?.children ?? [])].forEach((el, i) => { (el as HTMLElement).style.transform = `scaleY(${r.state === 'paused' ? 0.08 : Math.max(0.08, bins[i + 1] / 255)})`; });
        requestAnimationFrame(draw);
      };
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void audio.close();
        const blob = new Blob(chunks, { type: (r.mimeType || 'audio/webm').split(';')[0] });
        setResult({ blob, url: URL.createObjectURL(blob) });
        setState('done');
      };
      rec.current = r;
      r.start(1000);
      setSeconds(0);
      setState('recording');
      draw();
    } catch (e) {
      setError(explain(e));
    }
  };
  const toggle = () => {
    const r = rec.current!;
    if (r.state === 'recording') { r.pause(); setState('paused'); } else { r.resume(); setState('recording'); }
  };
  const keep = async () => {
    setSaving(true);
    try {
      const target = typeof owner === 'function' ? await owner() : owner;
      const m = await addMedia(result!.blob, target, { name: name.trim() || `Voice note, ${fmtDateTime(new Date().toISOString())}`, duration: seconds });
      onSaved?.(m);
      onClose();
    } catch (e) {
      toastError(e);
      setSaving(false);
    }
  };

  return (
    <Sheet title="Voice note" onClose={onClose} width={420}>
      {!supported ? <p>This browser cannot record sound. Try the latest Chrome, Edge, Safari or Firefox.</p> : (
        <div className="grid justify-items-center gap-5 py-3 text-center">
          <p className="tnum font-heading text-5xl" aria-live="off">{fmtDuration(seconds)}</p>
          {state !== 'done' && (
            <div ref={meter} aria-hidden className="flex h-14 items-center gap-1">
              {Array.from({ length: 24 }, (_, i) => <span key={i} className="h-14 w-1.5 rounded-full bg-accent" style={{ transform: 'scaleY(.08)' }} />)}
            </div>
          )}
          {state === 'idle' && <Button onClick={() => void start()}><Mic size={19} />Start recording</Button>}
          {(state === 'recording' || state === 'paused') && (
            <div className="flex gap-2">
              <Button variant="line" onClick={toggle}>{state === 'paused' ? <><Play size={18} />Carry on</> : <><Pause size={18} />Pause</>}</Button>
              <Button onClick={() => rec.current?.stop()}><Square size={16} />Stop</Button>
            </div>
          )}
          {state === 'done' && result && (
            <div className="grid w-full gap-4 text-left">
              <audio controls src={result.url} className="w-full" />
              <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="What is this about?" />}</Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => { setResult(null); setSeconds(0); setState('idle'); }}>Record again</Button>
                <Button busy={saving} onClick={() => void keep()}>Keep it</Button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        </div>
      )}
    </Sheet>
  );
}
