// decode, a simple one-step machine (the reference) and a five-stage pipeline: IF ID EX MEM WB.
export function decode(w) {
  const op = w & 127, rd = w >> 7 & 31, f3 = w >> 12 & 7, rs1 = w >> 15 & 31, rs2 = w >> 20 & 31, sub = w >>> 30 & 1, i = w >> 20, b = (w >> 31 << 12) | ((w >> 7 & 1) << 11) | ((w >> 25 & 63) << 5) | ((w >> 8 & 15) << 1), j = (w >> 31 << 20) | ((w >> 12 & 255) << 12) | ((w >> 20 & 1) << 11) | ((w >> 21 & 1023) << 1);
  switch (op) { case 0x33: return { k: 'op', rd, rs1, rs2, f3, sub }; case 0x13: return { k: 'imm', rd, rs1, rs2: 0, f3, sub: f3 === 5 ? sub : 0, imm: f3 === 1 || f3 === 5 ? rs2 : i }; case 0x03: return { k: 'load', rd, rs1, rs2: 0, imm: i }; case 0x23: return { k: 'store', rd: 0, rs1, rs2, imm: (w >> 25 << 5) | rd }; case 0x63: return { k: 'branch', rd: 0, rs1, rs2, f3, imm: b }; case 0x37: return { k: 'lui', rd, rs1: 0, rs2: 0, imm: w & 0xfffff000 }; case 0x6f: return { k: 'jal', rd, rs1: 0, rs2: 0, imm: j }; case 0x67: return { k: 'jalr', rd, rs1, rs2: 0, imm: i }; case 0x73: return { k: 'halt', rd: 0, rs1: 0, rs2: 0 }; default: return { k: 'bad', rd: 0, rs1: 0, rs2: 0 }; }
}
const alu = (f3, sub, a, b) => { switch (f3) { case 0: return (sub ? a - b : a + b) | 0; case 1: return a << (b & 31); case 2: return +(a < b); case 3: return +(a >>> 0 < b >>> 0); case 4: return a ^ b; case 5: return sub ? a >> (b & 31) : (a >>> (b & 31)) | 0; case 6: return a | b; default: return a & b; } };
const taken = (f3, a, b) => [a === b, a !== b, false, false, a < b, a >= b, a >>> 0 < b >>> 0, a >>> 0 >= b >>> 0][f3];
const WORDS = 1024, at = (a) => { if (a & 3 || a < 0 || a >= WORDS * 4) throw new Error(`Memory address ${a} is not allowed`); return a >> 2; };
const load = (code, data) => { const mem = new Int32Array(WORDS); data?.forEach((v, i) => { mem[i] = v; }); return { mem, reg: new Int32Array(32), prog: code.map((c) => decode(c.word)) }; };
export function reference(code, data, limit = 1e6) {
  const { mem, reg, prog } = load(code, data); let pc = 0, count = 0;
  for (; count < limit; count++) { const d = prog[pc >> 2]; if (!d || d.k === 'bad') throw new Error(`No instruction at address ${pc}`); if (d.k === 'halt') return { reg, mem, count: count + 1 }; const a = reg[d.rs1], b = reg[d.rs2]; let next = pc + 4, v; if (d.k === 'op') v = alu(d.f3, d.sub, a, b); else if (d.k === 'imm') v = alu(d.f3, d.sub, a, d.imm); else if (d.k === 'load') v = mem[at((a + d.imm) | 0)]; else if (d.k === 'store') mem[at((a + d.imm) | 0)] = b; else if (d.k === 'lui') v = d.imm; else if (d.k === 'branch') { if (taken(d.f3, a, b)) next = pc + d.imm; } else { v = next; next = d.k === 'jal' ? pc + d.imm : (a + d.imm) & ~1; } if (d.rd && v !== undefined) reg[d.rd] = v; pc = next; }
  throw new Error('The program does not stop');
}
// options: forward (bypass paths), predict: 'none' (always continue) or 'two' (2-bit counters with target table)
export class Pipeline {
  constructor(code, { forward = true, predict = 'two', data, trace = 0 } = {}) { Object.assign(this, load(code, data), { code, forward, predict, pc: 0, cycle: 0, count: 0, stalls: 0, flushed: 0, branches: 0, missed: 0, done: false, keep: trace, rows: [], bht: new Uint8Array(64).fill(1), btb: new Map(), IF: null, ID: null, EX: null, ME: null }); }
  guess(pc) { if (this.predict !== 'two') return pc + 4; const t = this.btb.get(pc); return t !== undefined && this.bht[pc >> 2 & 63] > 1 ? t : pc + 4; }
  note(x, s) { if (x?.row) x.row.cells.push([this.cycle, s]); }
  step() {
    if (this.done) return false; if (this.cycle >= 3e6) throw new Error('The program does not stop'); this.cycle++;
    // The oldest instruction finishes first.
    const w = this.ME; this.ME = this.EX; this.EX = null; if (w) { this.note(w, 'WB'); if (w.d.rd) this.reg[w.d.rd] = w.v; this.count++; if (w.d.k === 'halt') { this.done = true; return false; } }
    const m = this.ME; if (m) { this.note(m, 'MEM'); if (m.d.k === 'load') m.v = this.mem[at(m.addr)]; else if (m.d.k === 'store') this.mem[at(m.addr)] = m.b; }
    // ID to EX: wait if an operand is not ready.
    let redirect = -1; const x = this.ID;
    if (x) {
      const { d } = x, needs = (o) => o && o.d.rd && (o.d.rd === d.rs1 || o.d.rd === d.rs2); let wait = false;
      if (this.forward) { if (needs(m) && m.d.k === 'load') wait = true; } else if (needs(m) || needs(w)) wait = true;
      if (wait) { this.stalls++; this.note(x, 'ID'); if (this.IF) this.note(this.IF, 'IF'); }
      else {
        const get = (r) => (r && m && m.d.rd === r ? m.v : this.reg[r]), a = get(d.rs1), b = get(d.rs2); let next = x.pc + 4; this.EX = x; this.ID = null; this.note(x, 'EX');
        if (d.k === 'op') x.v = alu(d.f3, d.sub, a, b); else if (d.k === 'imm') x.v = alu(d.f3, d.sub, a, d.imm); else if (d.k === 'lui') x.v = d.imm; else if (d.k === 'load' || d.k === 'store') { x.addr = (a + d.imm) | 0; x.b = b; } else if (d.k === 'jal' || d.k === 'jalr') { x.v = next; next = d.k === 'jal' ? x.pc + d.imm : (a + d.imm) & ~1; } else if (d.k === 'branch' && taken(d.f3, a, b)) next = x.pc + d.imm; else if (d.k === 'bad') throw new Error(`No instruction at address ${x.pc}`);
        if (['branch', 'jal', 'jalr'].includes(d.k)) { this.branches++; const i = x.pc >> 2 & 63; if (next !== x.pc + 4) { this.btb.set(x.pc, next); this.bht[i] = Math.min(3, this.bht[i] + 1); } else this.bht[i] = Math.max(0, this.bht[i] - 1); }
        if (next !== x.guess && d.k !== 'halt') { redirect = next; this.missed++; }
      }
    }
    // Wrong guess: the two younger instructions are removed, and the right one is fetched in the next cycle.
    if (redirect >= 0) { this.flushed += 2; if (this.IF) this.note(this.IF, 'ID×'); this.IF = null; this.fetch(this.pc); if (this.IF?.row) this.IF.row.cells.at(-1)[1] = 'IF×'; this.IF = null; this.pc = redirect; return true; }
    if (!this.ID) { this.ID = this.IF; this.IF = null; if (this.ID) this.note(this.ID, 'ID'); this.fetch(this.pc); }
    return true;
  }
  fetch(pc) { const d = this.prog[pc >> 2]; if (!d) { this.pc = pc; return; } const x = { pc, d, guess: this.guess(pc), v: undefined, row: null }; if (this.rows.length < this.keep) { x.row = { text: this.code[pc >> 2].text, cells: [] }; this.rows.push(x.row); } this.IF = x; this.note(x, 'IF'); this.pc = x.guess; }
  run() { while (this.step()); return this; }
}
