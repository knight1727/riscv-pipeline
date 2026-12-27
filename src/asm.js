// Assembler for the RV32I base instructions that the processor supports.
const ABI = 'zero ra sp gp tp t0 t1 t2 s0 s1 a0 a1 a2 a3 a4 a5 a6 a7 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 t3 t4 t5 t6'.split(' ');
export const NAMES = ABI;
const R = { add: [0, 0], sub: [0, 32], sll: [1, 0], slt: [2, 0], sltu: [3, 0], xor: [4, 0], srl: [5, 0], sra: [5, 32], or: [6, 0], and: [7, 0] }, I = { addi: 0, slti: 2, sltiu: 3, xori: 4, ori: 6, andi: 7 }, SH = { slli: [1, 0], srli: [5, 0], srai: [5, 32] }, B = { beq: 0, bne: 1, blt: 4, bge: 5, bltu: 6, bgeu: 7 };
const fail = (line, text) => { throw new Error(`Line ${line}: ${text}`); };
export function assemble(source) {
  const lines = [], labels = new Map(); let pc = 0;
  source.split('\n').forEach((raw, i) => { let t = raw.replace(/#.*/, '').trim(); const m = t.match(/^([A-Za-z_]\w*):\s*(.*)$/); if (m) { if (labels.has(m[1])) fail(i + 1, `label ${m[1]} is used twice`); labels.set(m[1], pc); t = m[2]; } if (!t) return; const [op, ...rest] = t.split(/[\s,]+/), size = op === 'li' && !small(num(rest[1])) ? 2 : 1; lines.push({ op, a: rest.filter(Boolean), line: i + 1, pc, text: t }); pc += 4 * size; });
  if (!lines.length) throw new Error('Line 1: the program is empty'); if (pc > 4096) throw new Error('Line 1: the program is too long');
  const code = [], reg = (s, l) => { const k = /^x\d+$/.test(s ?? '') ? +s.slice(1) : s === 'fp' ? 8 : ABI.indexOf(s); if (k < 0 || k > 31) fail(l, `unknown register ${s ?? '(missing)'}`); return k; };
  const imm = (s, l, lo = -2048, hi = 2047) => { const v = num(s); if (!Number.isInteger(v)) fail(l, `${s ?? '(missing)'} is not a number`); if (v < lo || v > hi) fail(l, `${s} is outside ${lo} to ${hi}`); return v; }, to = (s, p, l, lim) => { const v = labels.has(s) ? labels.get(s) - p : num(s); if (!Number.isInteger(v)) fail(l, `unknown label ${s ?? '(missing)'}`); if (Math.abs(v) >= lim) fail(l, 'the jump is too far'); return v; };
  const mem = (s, l) => { const m = /^(-?\w+)?\((\w+)\)$/.exec(s ?? ''); if (!m) fail(l, 'write the address as offset(register)'); return [imm(m[1] ?? '0', l), reg(m[2], l)]; };
  const ri = (f3, rd, rs, v, op = 0x13) => ((v & 0xfff) << 20) | (rs << 15) | (f3 << 12) | (rd << 7) | op;
  const bra = (f3, a, b, v) => ((v >> 12 & 1) << 31) | ((v >> 5 & 63) << 25) | (b << 20) | (a << 15) | (f3 << 12) | ((v >> 1 & 15) << 8) | ((v >> 11 & 1) << 7) | 0x63, jal = (rd, v) => ((v >> 20 & 1) << 31) | ((v >> 1 & 1023) << 21) | ((v >> 11 & 1) << 20) | ((v >> 12 & 255) << 12) | (rd << 7) | 0x6f;
  for (const { op, a, line: l, pc: p, text } of lines) {
    const put = (w, t = text) => code.push({ word: w >>> 0, line: l, text: t });
    if (op in R) { const [f3, f7] = R[op]; put((f7 << 25) | (reg(a[2], l) << 20) | (reg(a[1], l) << 15) | (f3 << 12) | (reg(a[0], l) << 7) | 0x33); }
    else if (op in I) put(ri(I[op], reg(a[0], l), reg(a[1], l), imm(a[2], l)));
    else if (op in SH) put(ri(SH[op][0], reg(a[0], l), reg(a[1], l), (SH[op][1] << 5) | imm(a[2], l, 0, 31)));
    else if (op in B) put(bra(B[op], reg(a[0], l), reg(a[1], l), to(a[2], p, l, 4096)));
    else if (op === 'lw') { const [v, b] = mem(a[1], l); put(ri(2, reg(a[0], l), b, v, 0x03)); }
    else if (op === 'sw') { const [v, b] = mem(a[1], l); put(((v >> 5 & 127) << 25) | (reg(a[0], l) << 20) | (b << 15) | (2 << 12) | ((v & 31) << 7) | 0x23); }
    else if (op === 'lui') put((imm(a[1], l, 0, 0xfffff) << 12) | (reg(a[0], l) << 7) | 0x37);
    else if (op === 'jal') put(jal(a.length > 1 ? reg(a[0], l) : 1, to(a.at(-1), p, l, 1048576)));
    else if (op === 'j') put(jal(0, to(a[0], p, l, 1048576)));
    else if (op === 'jalr') { const [v, b] = mem(a[1], l); put(ri(0, reg(a[0], l), b, v, 0x67)); }
    else if (op === 'ret') put(ri(0, 0, 1, 0, 0x67)); else if (op === 'nop') put(0x13); else if (op === 'mv') put(ri(0, reg(a[0], l), reg(a[1], l), 0)); else if (op === 'halt') put(0x73);
    else if (op === 'li') { const v = imm(a[1], l, -2147483648, 4294967295) | 0, d = reg(a[0], l); if (small(num(a[1]))) put(ri(0, d, 0, v)); else { put((((v + 2048) >>> 12) << 12) | (d << 7) | 0x37); put(ri(0, d, d, v)); } }
    else fail(l, `unknown instruction ${op}`);
  }
  return code;
}
const num = (s) => (/^-?(0x[0-9a-f]+|\d+)$/i.test(s ?? '') ? (s[0] === '-' ? -Number(s.slice(1)) : Number(s)) : NaN), small = (v) => !(v < -2048 || v > 2047);
