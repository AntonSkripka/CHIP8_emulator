import { DEFAULT_PONG_ROM } from './default_rom.js';
import { compile } from '../compiler/compiler.js';
import { RUN_STEPS_STATUS } from './emulator_core.js';

const FRAME_INTERVAL_MS = 1000 / 60;
const MAX_CATCH_UP_FRAMES = 2;
const CLOCK_EPSILON = 0.000001;
const FAULT_MESSAGES = {
    1: 'Stack overflow; execution has been halted.',
    2: 'Stack underflow; execution has been halted.',
    3: 'Stack overflow; execution has been halted.',
    4: 'Call stack underflow; execution has been halted.',
    5: 'Division by zero; execution has been halted.',
    6: 'Stack Underflow; execution has been halted.',
    7: 'Invalid Stack Frame; execution has been halted.',
    8: 'Invalid instruction; execution has been halted.',
    9: 'Memory bounds violation; execution has been halted.',
    10: 'Write to read-only memory; execution has been halted.'
};

export class Chip8Emulator {
    constructor({
        core,
        display,
        monitor,
        memoryMap,
        scheduler,
        logger = console,
        moduleResolver = null,
        onRuntimeFault = null,
        onProgramExit = null,
        isEmulatorVisible = () => true,
        areDiagnosticsVisible = () => true
    }) {
        this.core = core;
        this.display = display;
        this.monitor = monitor;
        this.memoryMap = memoryMap;
        this.scheduler = scheduler;
        this.logger = logger;
        this.moduleResolver = moduleResolver;
        this.onRuntimeFault = onRuntimeFault;
        this.onProgramExit = onProgramExit;
        this.isEmulatorVisible = isEmulatorVisible;
        this.areDiagnosticsVisible = areDiagnosticsVisible;
        this.tickrate = 20;
        this.executionStopped = false;
        this.lastCompiledProgram = null;
        this.started = false;

        this.loadDefaultPong();
        this.monitor.updateStackUI();
    }

    start() {
        if (this.started) return;
        this.started = true;

        let lastFrameTime = this.scheduler.now();
        let instructionAccumulator = 0;
        let timerAccumulator = 0;

        const frame = (timestamp) => {
            const rawElapsed = Math.max(0, timestamp - lastFrameTime);
            lastFrameTime = timestamp;

            if (!this.isEmulatorVisible()) {
                instructionAccumulator = 0;
                timerAccumulator = 0;
                this.scheduler.requestFrame(frame);
                return;
            }

            const elapsed = Math.min(rawElapsed, FRAME_INTERVAL_MS * MAX_CATCH_UP_FRAMES);
            const maxSteps = Math.max(1, this.tickrate * MAX_CATCH_UP_FRAMES);
            instructionAccumulator += (elapsed * this.tickrate) / FRAME_INTERVAL_MS;
            let stepsDue = Math.floor(instructionAccumulator + CLOCK_EPSILON);
            if (stepsDue > maxSteps) {
                stepsDue = maxSteps;
                instructionAccumulator = 0;
            } else {
                instructionAccumulator -= stepsDue;
            }

            if (this.executionStopped) instructionAccumulator = 0;
            if (!this.executionStopped && stepsDue > 0) {
                const exitPc = this.lastCompiledProgram?.symbols.__exit ?? 0xFFFF;
                const status = this.core.runSteps?.(stepsDue, exitPc) ?? null;

                if (status === RUN_STEPS_STATUS.FAULT) {
                    this.reportRuntimeFault(
                        this.core.getExecutionFault(),
                        this.core.getFaultPC()
                    );
                } else if (status === RUN_STEPS_STATUS.EXIT) {
                    this.reportProgramExit();
                } else if (status === null) {
                    this.runStepsWithFallback(stepsDue, exitPc);
                }
            }

            timerAccumulator += elapsed;
            let timerTicks = Math.floor((timerAccumulator + CLOCK_EPSILON) / FRAME_INTERVAL_MS);
            if (timerTicks > MAX_CATCH_UP_FRAMES) timerTicks = MAX_CATCH_UP_FRAMES;
            timerAccumulator -= timerTicks * FRAME_INTERVAL_MS;
            if (timerTicks > 0) this.core.updateTimers(timerTicks);

            if (this.isEmulatorVisible()) this.display.render();
            if (this.areDiagnosticsVisible()) {
                this.monitor.updateDebug();
                this.monitor.updateStackUI();
                this.memoryMap.draw();
            }
            this.scheduler.requestFrame(frame);
        };

        this.scheduler.requestFrame(frame);
    }

    runStepsWithFallback(maxSteps, exitPc) {
        for (let count = 0; count < maxSteps; count++) {
            const instructionPc = this.core.getPC();
            this.core.step();
            const executionFault = this.core.getExecutionFault();
            if (executionFault !== 0) {
                this.reportRuntimeFault(executionFault, instructionPc);
                return;
            }
            if (exitPc !== 0xFFFF && this.core.getPC() === exitPc) {
                this.reportProgramExit();
                return;
            }
        }
    }

    reportRuntimeFault(executionFault, instructionPc) {
        const message = FAULT_MESSAGES[executionFault] ??
            `Unknown execution fault ${executionFault}; execution has been halted.`;
        const source = this.findSourceLocation(instructionPc);
        const sourceSuffix = source ? ` at ${source.line}:${source.column}` : '';
        this.logger.error(`Runtime Error: ${message} at PC=0x${instructionPc
            .toString(16).toUpperCase().padStart(3, '0')}${sourceSuffix}`);
        this.onRuntimeFault?.({ fault: executionFault, pc: instructionPc, source });
        this.executionStopped = true;
    }

    reportProgramExit() {
        this.executionStopped = true;
        const registers = this.core.getVRegistersView();
        this.onProgramExit?.({ exitCode: registers?.[0] ?? null });
    }

    loadBin(source) {
        this.core.loadBin(source);
    }

    loadRom(rom, options = {}) {
        this.lastCompiledProgram = null;
        this.executionStopped = false;
        this.core.setChip8DevMode(false);
        this.core.setQuirks(options);
        const tickrate = Number(options.tickrate);
        this.tickrate = Number.isFinite(tickrate) && tickrate > 0
            ? Math.max(1, Math.min(Math.floor(tickrate), 10000))
            : 20;
        rom.forEach((byte, index) => this.core.loadDataAt(0x200 + index, byte));
    }

    loadDefaultPong() {
        this.loadRom(DEFAULT_PONG_ROM);
    }

    reset() {
        this.core.init();
        this.executionStopped = false;
        this.lastCompiledProgram = null;
        this.tickrate = 20;
        this.monitor.reset();
        this.display.clear();
    }

    runAsm(source, { profile = 'chip8-dev' } = {}) {
        try {
            const segments = this.core.assemble(source);
            this.core.validateSegments(segments);
            this.reset();
            this.core.setChip8DevMode(profile === 'chip8-dev');
            this.core.loadSegments(segments);
            this.logger.log('Code loaded successfully!');
            return null;
        } catch (error) {
            this.logger.error('Assembler error:', error);
            return error;
        }
    }

    runLanguage(source, { sourceName } = {}) {
        try {
            const program = compile(source, {
                resolveModule: this.moduleResolver,
                sourceName
            });
            this.reset();
            this.core.setQuirks();
            this.core.setChip8DevMode(true);
            program.rom.forEach((byte, index) => {
                this.core.loadDataAt(program.baseAddress + index, byte);
            });
            this.core.setMemoryReadonlyRange(
                program.sections.rodata.start ?? 0,
                program.sections.rodata.size
            );
            this.lastCompiledProgram = program;
            this.logger.log('CHIP Language program compiled and loaded successfully.');
            return null;
        } catch (error) {
            this.logger.error('CHIP Language compilation error:', error);
            return error;
        }
    }

    findSourceLocation(pc) {
        const mapping = this.lastCompiledProgram?.sourceMap.find(({ address, endAddress }) =>
            pc >= address && pc < endAddress);
        return mapping && !mapping.synthetic
            ? {
                line: mapping.line,
                column: mapping.column,
                ...(mapping.fileName ? { fileName: mapping.fileName } : {})
            }
            : null;
    }
}
