const list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const PROGRAMS = [
  ['Add an array', `li s0, 0        # address
li s1, 32       # length
li a0, 0        # sum
loop:
lw t0, 0(s0)
add a0, a0, t0
addi s0, s0, 4
addi s1, s1, -1
bne s1, zero, loop
halt`, list(32, (i) => i * 3 + 1)],
  ['Sort an array', `li s0, 31       # last position
outer:
li s1, 0
li t2, 0        # address
inner:
lw t0, 0(t2)
lw t1, 4(t2)
bge t1, t0, keep
sw t1, 0(t2)
sw t0, 4(t2)
keep:
addi t2, t2, 4
addi s1, s1, 1
blt s1, s0, inner
addi s0, s0, -1
bne s0, zero, outer
halt`, list(32, (i) => (i * 37 + 11) % 101)],
  ['Count prime numbers', `li s0, 200      # limit
li s1, 2
li a0, 0        # count
next:
slli t0, s1, 2
lw t1, 0(t0)
bne t1, zero, skip
addi a0, a0, 1
add t2, s1, s1
mark:
bge t2, s0, skip
slli t3, t2, 2
sw s1, 0(t3)
add t2, t2, s1
j mark
skip:
addi s1, s1, 1
blt s1, s0, next
halt`, []],
  ['Fibonacci with a stack', `li sp, 4096
li a0, 12
jal fib
halt
fib:
li t0, 2
blt a0, t0, done
addi sp, sp, -12
sw ra, 0(sp)
sw a0, 4(sp)
addi a0, a0, -1
jal fib
sw a0, 8(sp)
lw a0, 4(sp)
addi a0, a0, -2
jal fib
lw t1, 8(sp)
add a0, a0, t1
lw ra, 0(sp)
addi sp, sp, 12
done:
ret`, []],
  ['Multiply without a multiplier', `li s0, 12345
li s1, 6789
li a0, 0
bit:
andi t0, s1, 1
beq t0, zero, zerobit
add a0, a0, s0
zerobit:
slli s0, s0, 1
srli s1, s1, 1
bne s1, zero, bit
halt`, []]];
