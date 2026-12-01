import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import createChip8 from '../web/public/wasm/chip8.js';
import { Chip8Core } from '../web/src/core/emulator_core.js';
import { Chip8Display } from '../web/src/core/display.js';
import { Chip8Emulator } from '../web/src/core/chip8_emulator.js';
import { EmulatorMonitor } from '../web/src/ui/emulator_monitor.js';
import { MemoryMapView } from '../web/src/ui/memory_map_view.js';

const FRAME_BUDGET_MS = 1000 / 60;
const MEASURED_FRAMES = Number(process.env.BENCH_FRAMES ?? 90);
const WARMUP_FRAMES = Number(process.env.BENCH_WARMUP_FRAMES ?? 12);
const MAX_TICKRATE = Number(process.env.BENCH_MAX_TICKRATE ?? 4000000);
const FRAME_INTERVAL_MS = 1000 / 60;

class FakeElement {
    constructor() {
        this.children = [];
        this.textContent = '';
        this.className = '';
        this.classList = { add() {}, remove() {} };
    }

    appendChild(child) {
        this.children.push(child);
        return child;
    }

    replaceChildren(...children) {
        this.children = children;
    }

    querySelector() {
        return this.children[0] ?? new FakeElement();
    }
}

class FakeCanvas extends FakeElement {
    constructor(width, height) {
        super();
        this.width = width;
        this.height = height;
        this.context = {
            createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
            putImageData() {},
            save() {},
            restore() {},
            setTransform() {},
            fillRect() {},
            translate() {},
            scale() {},
            strokeRect() {}
        };
    }

    getContext() {
        return this.context;
    }

    getBoundingClientRect() {
        return { left: 0, top: 0, width: this.width, height: this.height };
    }

    addEventListener() {}
}

function installWorkload(core, kind) {
    const instructions = kind === 'display'
        ? [0xA300, 0x6000, 0x6100, 0xD015, 0x7001, 0x1206]
        : [0xA300, 0x6001, 0x6102, 0x8014, 0xF055, 0xF065, 0x2210, 0x1204, 0x7001, 0x00EE];

    core.init();
    core.setChip8DevMode(false);
    core.setQuirks({ loadStoreQuirks: true });
    for (let index = 0; index < instructions.length; index++) {
        core.module._load_opcode_at(0x200 + index * 2, instructions[index]);
    }
    if (kind === 'display') {
        for (let index = 0; index < 5; index++) core.loadDataAt(0x300 + index, 0xff);
    }
    core.module._load_opcode_at(0xFFE, 0x1200);
}

function checksumState(core) {
    const views = [
        core.getVRegistersView(),
        core.getMemoryView(),
        core.getDisplayPixels()
    ];
    let checksum = 0x811C9DC5;
    for (const view of views) {
        for (let index = 0; index < view.length; index++) {
            checksum = Math.imul(checksum ^ view[index], 0x01000193) >>> 0;
        }
    }
    return checksum;
}

function createHarness(kind, panelsOpen) {
    const modulePromise = createChip8();
    return modulePromise.then((module) => {
        const core = new Chip8Core(module, () => []);
        core.init();
        const windowRef = { addEventListener() {} };
        const documentRef = { createElement: () => new FakeElement(), body: new FakeElement() };
        const display = new Chip8Display({ canvas: new FakeCanvas(64, 32), core });
        const monitor = new EmulatorMonitor({
            core,
            documentRef,
            debugPanel: new FakeElement(),
            stackContainer: new FakeElement()
        });
        const memoryMap = new MemoryMapView({
            core,
            canvas: new FakeCanvas(512, 512),
            infoElement: new FakeElement(),
            windowRef
        });

        if (!panelsOpen) {
            monitor.updateDebug = () => {};
            monitor.updateStackUI = () => {};
            memoryMap.draw = () => {};
        }

        let nextFrame;
        const emulator = new Chip8Emulator({
            core,
            display,
            monitor,
            memoryMap,
            scheduler: {
                now: () => 0,
                requestFrame: (callback) => { nextFrame = callback; }
            },
            logger: { log() {}, error() {} }
        });
        installWorkload(core, kind);

        const wasm = { ms: 0, calls: 0, steps: 0, timerTicks: 0, timerTicksPerFrame: [], currentFrame: -1 };
        const originalFunctions = new Map();
        for (const name of [
            '_step', '_get_pc', '_get_execution_fault', '_get_spd',
            '_get_call_stack_ptr', '_get_i', '_get_v_regs_ptr', '_get_draw_flag',
            '_get_stack_version', '_get_stack_ptr', '_update_timers',
            '_update_timers_many', '_run_steps'
        ]) {
            if (typeof module[name] !== 'function') continue;
            const original = module[name];
            originalFunctions.set(name, original);
            module[name] = (...args) => {
                const start = performance.now();
                const result = original(...args);
                wasm.ms += performance.now() - start;
                wasm.calls++;
                if (name === '_step') wasm.steps++;
                if (name === '_run_steps') wasm.steps += (result >>> 0) & 0x3FFFFFFF;
                if (name === '_update_timers') {
                    wasm.timerTicks++;
                    if (wasm.currentFrame >= 0) wasm.timerTicksPerFrame[wasm.currentFrame] = 1;
                }
                if (name === '_update_timers_many') {
                    wasm.timerTicks += args[0];
                    if (wasm.currentFrame >= 0) wasm.timerTicksPerFrame[wasm.currentFrame] = args[0];
                }
                return result;
            };
        }

        return {
            core,
            emulator,
            wasm,
            run(tickrate, frameCount, captureState = false) {
                emulator.loadRom(new Uint8Array(), { tickrate });
                emulator.tickrate = tickrate;
                installWorkload(core, kind);
                emulator.start();
                for (let index = 1; index <= WARMUP_FRAMES; index++) {
                    nextFrame(index * FRAME_INTERVAL_MS);
                }
                const warmupSteps = wasm.steps;
                Object.assign(wasm, {
                    ms: 0,
                    calls: 0,
                    steps: 0,
                    timerTicks: 0,
                    timerTicksPerFrame: []
                });
                const frameTimes = [];
                for (let index = 1; index <= frameCount; index++) {
                    wasm.currentFrame = index - 1;
                    const start = performance.now();
                    nextFrame((WARMUP_FRAMES + index) * FRAME_INTERVAL_MS);
                    frameTimes.push(performance.now() - start);
                }
                emulator.executionStopped = true;
                const metrics = { ...wasm, warmupSteps };
                const state = {
                    pc: core.getPC(),
                    fault: core.getExecutionFault(),
                    checksum: checksumState(core)
                };
                if (captureState) {
                    state.registers = [...core.getVRegistersView()];
                    state.memory = [...core.getMemoryView()];
                    state.display = [...core.getDisplayPixels()];
                }
                return { frameTimes, state, wasm: metrics };
            },
            runReference(stepCount) {
                const instrumented = new Map();
                for (const [name, original] of originalFunctions) {
                    instrumented.set(name, module[name]);
                    module[name] = original;
                }
                try {
                    installWorkload(core, kind);
                    for (let index = 0; index < stepCount; index++) module._step();
                    return {
                        pc: core.getPC(),
                        registers: [...core.getVRegistersView()],
                        memory: [...core.getMemoryView()],
                        display: [...core.getDisplayPixels()],
                        fault: core.getExecutionFault()
                    };
                } finally {
                    for (const [name, wrapped] of instrumented) module[name] = wrapped;
                }
            },
            runBatchReference(stepCount) {
                installWorkload(core, kind);
                const status = core.runSteps(stepCount, 0xFFFF);
                if (status !== 0 || core.lastRunSteps !== stepCount) {
                    throw new Error(`Batch reference stopped after ${core.lastRunSteps} of ${stepCount} steps.`);
                }
                return {
                    pc: core.getPC(),
                    registers: [...core.getVRegistersView()],
                    memory: [...core.getMemoryView()],
                    display: [...core.getDisplayPixels()],
                    fault: core.getExecutionFault()
                };
            }
        };
    });
}

function percentile(samples, ratio) {
    const ordered = [...samples].sort((a, b) => a - b);
    return ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * ratio) - 1)];
}

function summarize(frameTimes) {
    return {
        avgFrameTimeMs: frameTimes.reduce((sum, item) => sum + item, 0) / frameTimes.length,
        p95FrameTimeMs: percentile(frameTimes, 0.95),
        p99FrameTimeMs: percentile(frameTimes, 0.99),
        overBudgetFrames: frameTimes.filter((duration) => duration > FRAME_BUDGET_MS).length
    };
}

async function benchmarkCandidate(kind, panelsOpen, tickrate, verify = false) {
    const harness = await createHarness(kind, panelsOpen);
    const result = harness.run(tickrate, MEASURED_FRAMES, verify);
    let deterministic = null;
    if (verify) {
        const referenceSteps = Math.min(result.wasm.steps + result.wasm.warmupSteps, 10000);
        const batch = harness.runBatchReference(referenceSteps);
        const reference = harness.runReference(referenceSteps);
        deterministic = JSON.stringify(batch) === JSON.stringify(reference);
    }
    const stable = result.wasm.timerTicks === MEASURED_FRAMES &&
        result.wasm.timerTicksPerFrame.length === MEASURED_FRAMES &&
        result.wasm.timerTicksPerFrame.every((ticks) => ticks === 1) &&
        result.state.fault === 0 &&
        Number.isInteger(result.state.checksum) &&
        (deterministic !== false) &&
        summarize(result.frameTimes).overBudgetFrames === 0;
    return {
        ...summarize(result.frameTimes),
        frameTimes: result.frameTimes,
        measuredWasmMs: result.wasm.ms,
        measuredJsUiMs: Math.max(0, result.frameTimes.reduce((sum, item) => sum + item, 0) - result.wasm.ms),
        wasmCalls: result.wasm.calls,
        instructionCount: result.wasm.steps,
        effectiveIps: result.wasm.steps / (MEASURED_FRAMES * FRAME_INTERVAL_MS / 1000),
        timerTicks: result.wasm.timerTicks,
        timerFrameErrors: result.wasm.timerTicksPerFrame.filter((ticks) => ticks !== 1).length,
        deterministic,
        stateChecksum: result.state.checksum,
        stable
    };
}

async function verifyMaximumStableRate(kind, panelsOpen, startingRate) {
    const runs = [await benchmarkCandidate(kind, panelsOpen, startingRate, true)];
    runs.push(await benchmarkCandidate(kind, panelsOpen, startingRate));
    runs.push(await benchmarkCandidate(kind, panelsOpen, startingRate));

    const frameTimes = runs.flatMap((run) => run.frameTimes);
    const frameMetrics = summarize(frameTimes);
    const checksumsMatch = runs.every((run) => run.stateChecksum === runs[0].stateChecksum);
    const stable = runs.every((run) => run.stable) && checksumsMatch &&
        frameMetrics.overBudgetFrames === 0;
    const average = (key) => runs.reduce((total, run) => total + run[key], 0) / runs.length;
    const reportedRun = { ...runs[0] };
    delete reportedRun.frameTimes;
    const wasmMs = average('measuredWasmMs');
    const jsUiMs = average('measuredJsUiMs');
    return {
        tickrate: startingRate,
        ...reportedRun,
        ...frameMetrics,
        measuredWasmMs: wasmMs,
        measuredJsUiMs: jsUiMs,
        wasmPercent: 100 * wasmMs / (wasmMs + jsUiMs),
        jsUiPercent: 100 * jsUiMs / (wasmMs + jsUiMs),
        stable,
        validationRuns: runs.length,
        frameSamples: frameTimes.length
    };
}

async function findMaximumStableRate(kind, panelsOpen) {
    let low = 0;
    let high = 1;
    let best = null;
    while (high <= MAX_TICKRATE) {
        const candidate = await verifyMaximumStableRate(kind, panelsOpen, high);
        if (!candidate.stable) break;
        low = high;
        best = candidate;
        high *= 2;
    }
    if (low < MAX_TICKRATE && high > MAX_TICKRATE) {
        const maximumCandidate = await verifyMaximumStableRate(kind, panelsOpen, MAX_TICKRATE);
        if (maximumCandidate.stable) {
            return { ...maximumCandidate, searchLimitHit: true };
        }
        high = MAX_TICKRATE;
    }

    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        const candidate = await verifyMaximumStableRate(kind, panelsOpen, middle);
        if (candidate.stable) {
            low = middle;
            best = candidate;
        } else {
            high = middle;
        }
    }
    return { ...best, searchLimitHit: false };
}

const scenarios = [
    { name: 'A: compute, memory and call stack', kind: 'compute', panelsOpen: false },
    { name: 'B: frequent sprite drawing', kind: 'display', panelsOpen: false },
    { name: 'C: compute with diagnostic panels', kind: 'compute', panelsOpen: true }
];

const results = [];
for (const scenario of scenarios) {
    results.push({
        scenario: scenario.name,
        ...await findMaximumStableRate(scenario.kind, scenario.panelsOpen)
    });
}

const report = {
    runtime: `Node ${process.version} / WebAssembly`,
    framesPerCandidate: MEASURED_FRAMES,
    warmupFrames: WARMUP_FRAMES,
    frameBudgetMs: FRAME_BUDGET_MS,
    maxSearchTickrate: MAX_TICKRATE,
    scenarios: results
};
const json = JSON.stringify(report, null, 2);
if (process.env.BENCH_OUTPUT) writeFileSync(process.env.BENCH_OUTPUT, `${json}\n`);
console.log(json);
