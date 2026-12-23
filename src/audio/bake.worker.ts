/** 合成工人：在自己的线程里按顺序烘音色，做好一件交回一件（数组直接移交，不拷贝） */
import { run } from './dsp';
import { bakeJob } from './recipes';
let q: string[] = [], sr = 48000, busy = false;
const send = postMessage as (m: unknown, t: Transferable[]) => void, tick = new MessageChannel(); // 每件之间回一次消息循环，好收到“这件先做”；定时器有 4ms 的下限，太慢
const step = () => { const n = q.shift(); if (!n) { busy = false; return; } const t = performance.now(); try { const b = run(bakeJob(n, sr)); send({ ...b, ms: performance.now() - t }, [b.env.buffer, ...b.ch.map((c) => c.buffer)]); } catch (e) { send({ bad: n, why: String(e) }, []); } tick.port2.postMessage(0); };
tick.port1.onmessage = step;
onmessage = (e: MessageEvent<{ list?: string[]; sr?: number; up?: string }>) => { const d = e.data; if (d.list) { q = d.list; sr = d.sr ?? sr; } if (d.up && q.includes(d.up)) q = [d.up, ...q.filter((x) => x !== d.up)]; if (!busy && q.length) { busy = true; step(); } };
