import { chromium } from 'playwright';

const URL = process.env.BROWSER_BENCH_URL ?? 'http://127.0.0.1:4179';
const WARMUP_FRAMES = 15;
const MEASURED_FRAMES = 180;
const WORKING_TICKRATE = 20;
const REQUESTED_MAX_TICKRATE = 500000;

function round(value, digits = 2) {
    return Number(value.toFixed(digits));
}

function percentile(samples, ratio) {
    const ordered = [...samples].sort((a, b) => a - b);
    return ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * ratio) - 1)];
}

async function jsHeapMb(cdp) {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const used = metrics.find(({ name }) => name === 'JSHeapUsedSize')?.value;
    return used === undefined ? null : round(used / 1024 / 1024);
}

async function main() {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-action="developer"]').click();
    await page.waitForFunction(() =>
        document.querySelector('#emulator-status')?.textContent.includes('SYSTEM READY.'));
    await page.locator('#emulator-screen [data-action="home"]').click();
    await page.waitForFunction(() => document.querySelector('#emulator-screen')?.hidden);

    const browserInfo = await page.evaluate(() => ({
        userAgent: navigator.userAgent,
        viewport: { width: innerWidth, height: innerHeight }
    }));
    browserInfo.chromium = browser.version();

    await page.evaluate(() => {
        const requestFrame = window.requestAnimationFrame.bind(window);
        const cancelFrame = window.cancelAnimationFrame.bind(window);
        window.__browserBenchRaf = requestFrame;
        window.__browserBenchCancelRaf = cancelFrame;
        window.requestAnimationFrame = () => 0;
        document.querySelector('#terminal-background')?.remove();
    });

    const scenarios = [
        { name: 'A: compute and RAM', kind: 'compute', panelsOpen: false, cpuThrottle: 1 },
        { name: 'B: sprite drawing', kind: 'display', panelsOpen: false, cpuThrottle: 1 },
        { name: 'C: compute/RAM with diagnostics', kind: 'compute', panelsOpen: true, cpuThrottle: 4 }
    ];
    const results = [];

    for (const scenario of scenarios) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: scenario.cpuThrottle });
        await page.evaluate(async ({ kind, panelsOpen }) => {
            const [{ Chip8Core }, { Chip8Display }, { Chip8Emulator },
                { EmulatorMonitor }, { MemoryMapView }] = await Promise.all([
                import('/src/core/emulator_core.js'),
                import('/src/core/display.js'),
                import('/src/core/chip8_emulator.js'),
                import('/src/ui/emulator_monitor.js'),
                import('/src/ui/memory_map_view.js')
            ]);
            const round = (value, digits = 2) => Number(value.toFixed(digits));
            const percentile = (samples, ratio) => {
                const ordered = [...samples].sort((a, b) => a - b);
                return ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * ratio) - 1)];
            };
            if (typeof window.createChip8 !== 'function') {
                throw new Error('The application did not expose its WebAssembly factory.');
            }

            const root = document.createElement('div');
            root.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;background:#000';
            const displayCanvas = document.createElement('canvas');
            displayCanvas.width = 64;
            displayCanvas.height = 32;
            const debugPanel = document.createElement('section');
            const stackContainer = document.createElement('section');
            const memoryCanvas = document.createElement('canvas');
            memoryCanvas.width = 512;
            memoryCanvas.height = 512;
            const memoryInfo = document.createElement('div');
            root.append(displayCanvas);
            if (panelsOpen) root.append(debugPanel, stackContainer, memoryCanvas, memoryInfo);
            document.body.append(root);

            const module = await window.createChip8();
            const core = new Chip8Core(module, () => []);
            core.init();
            const display = new Chip8Display({ canvas: displayCanvas, core });
            const monitor = new EmulatorMonitor({
                core,
                documentRef: document,
                debugPanel,
                stackContainer
            });
            const memoryMap = new MemoryMapView({
                core,
                canvas: memoryCanvas,
                infoElement: memoryInfo,
                windowRef: window
            });
            let active = true;
            let frameHandle = 0;
            const emulator = new Chip8Emulator({
                core,
                display,
                monitor,
                memoryMap,
                scheduler: {
                    now: () => performance.now(),
                    requestFrame: (callback) => {
                        if (active) frameHandle = window.__browserBenchRaf(callback);
                    }
                },
                logger: { log() {}, error() {} },
                areDiagnosticsVisible: () => panelsOpen
            });

            emulator.start();
            window.__browserBench = {
                core,
                emulator,
                async configure(requestedTickrate) {
                    emulator.executionStopped = true;
                    await new Promise((resolve) => window.__browserBenchRaf(resolve));
                    core.init();
                    emulator.loadRom(new Uint8Array(), { tickrate: requestedTickrate });
                    core.init();
                    core.setChip8DevMode(false);
                    core.setQuirks({ loadStoreQuirks: true });
                    const program = kind === 'display'
                        ? [0xA300, 0x6000, 0x6100, 0xD015, 0x7001, 0x1206]
                        : [0xA300, 0x6001, 0x6102, 0x8014, 0xF055, 0xF065, 0x2210, 0x1204, 0x7001, 0x00EE];
                    for (let index = 0; index < program.length; index++) {
                        module._load_opcode_at(0x200 + index * 2, program[index]);
                    }
                    if (kind === 'display') {
                        for (let index = 0; index < 5; index++) core.loadDataAt(0x300 + index, 0xFF);
                    }
                    module._load_opcode_at(0xFFE, 0x1200);
                    return emulator.tickrate;
                },
                async measure(warmup, frameCount) {
                    const durations = [];
                    const longTasks = [];
                    const observesLongTasks = PerformanceObserver.supportedEntryTypes?.includes('longtask');
                    const observer = observesLongTasks
                        ? new PerformanceObserver((list) => longTasks.push(...list.getEntries()))
                        : null;
                    observer?.observe({ type: 'longtask', buffered: true });
                    let previous;
                    let warmFrames = 0;
                    let startedAt = 0;
                    let finishedAt = 0;
                    await new Promise((resolve) => {
                        const frame = (timestamp) => {
                            if (previous !== undefined) {
                                if (warmFrames < warmup) {
                                    warmFrames++;
                                    if (warmFrames === warmup) startedAt = timestamp;
                                } else {
                                    durations.push(timestamp - previous);
                                }
                            }
                            previous = timestamp;
                            if (durations.length < frameCount) {
                                window.__browserBenchRaf(frame);
                            } else {
                                finishedAt = timestamp;
                                resolve();
                            }
                        };
                        window.__browserBenchRaf(frame);
                    });
                    await new Promise((resolve) => setTimeout(resolve, 0));
                    if (observer) longTasks.push(...observer.takeRecords());
                    observer?.disconnect();
                    const total = durations.reduce((sum, duration) => sum + duration, 0);
                    return {
                        avgFrameMs: round(total / durations.length),
                        p95FrameMs: round(percentile(durations, 0.95)),
                        p99FrameMs: round(percentile(durations, 0.99)),
                        fps: round(durations.length * 1000 / total, 1),
                        droppedFrames: durations.filter((duration) => duration > 20).length,
                        longTasks: longTasks.filter((task) =>
                            task.startTime >= startedAt && task.startTime <= finishedAt &&
                            task.duration > 50).length
                    };
                },
                dispose() {
                    emulator.executionStopped = true;
                    active = false;
                    window.__browserBenchCancelRaf(frameHandle);
                    root.remove();
                }
            };
        }, { kind: scenario.kind, panelsOpen: scenario.panelsOpen });

        const runs = [];
        for (const requestedTickrate of [WORKING_TICKRATE, REQUESTED_MAX_TICKRATE]) {
            const actualTickrate = await page.evaluate((rate) =>
                window.__browserBench.configure(rate), requestedTickrate);
            const heapBefore = await jsHeapMb(cdp);
            const frameStats = await page.evaluate(() =>
                window.__browserBench.measure(15, 180));
            const heapAfter = await jsHeapMb(cdp);
            runs.push({
                requestedTickrate,
                actualTickrate,
                ...frameStats,
                jsHeapMb: { before: heapBefore, after: heapAfter }
            });
        }

        const ceilingProbe = runs[1];
        const stableAtCeiling = ceilingProbe.droppedFrames === 0 &&
            ceilingProbe.p99FrameMs <= 20;
        results.push({
            scenario: scenario.name,
            cpuThrottle: `${scenario.cpuThrottle}x`,
            working: runs[0],
            maxStableTickrate: stableAtCeiling ? ceilingProbe.actualTickrate : null,
            apiTickrateCeiling: ceilingProbe.actualTickrate,
            ceilingReached: stableAtCeiling,
            ceilingProbe: runs[1]
        });
        await page.evaluate(() => window.__browserBench.dispose());
    }

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(JSON.stringify({
        chromium: browserInfo.chromium,
        userAgent: browserInfo.userAgent,
        viewport: browserInfo.viewport,
        warmupFrames: WARMUP_FRAMES,
        measuredFrames: MEASURED_FRAMES,
        scenarios: results
    }));
    for (const result of results) {
        const run = result.ceilingProbe;
        console.log(`${result.scenario}: ${run.actualTickrate} tickrate; ${run.fps} FPS; ` +
            `p95/p99 ${run.p95FrameMs}/${run.p99FrameMs} ms; drops ${run.droppedFrames}`);
    }

    await context.close();
    await browser.close();
}

await main();
