# RISC-V pipeline

Shows how a five-stage processor runs a program, cycle by cycle.

![Tool](report/figures/tool.png)

## Features

- Assembler for RISC-V integer instructions
- Bypass paths and branch prediction, each can be switched off
- 800 random programs checked against a simple reference model

## Results

| Version | Cycles per instruction |
|---|---|
| Basic | 2.16 |
| With bypass paths | 1.58 |
| With bypass and prediction | 1.25 |

Method and limits: [report](report/report.pdf).

## Run it

Needs Node.js 22 or newer. There are no packages to install.

```
npm start              # http://127.0.0.1:4402
npm test
npm run experiments
```

This is a software model. There is no cache, and it was not built as hardware.

Developed with AI assistance (Claude).
