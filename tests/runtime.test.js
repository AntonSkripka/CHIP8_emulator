import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import createChip8 from '../web/public/wasm/chip8.js';
import { asmToBin } from '../web/src/assembler/asm.js';
import { compile } from '../web/src/compiler/index.js';

const machine = await createChip8();
machine._vfs_init();
const bundledModules = new Map(
    ['graphics', 'input', 'timer', 'string'].map((name) => [
        `${name}.chip`,
        readFileSync(new URL(`../web/src/compiler/stdlib/${name}.chip`, import.meta.url), 'utf8')
    ])
);

function resolveBundledModule(filename) {
    return bundledModules.get(filename) ?? null;
}

const encode = (text) => new TextEncoder().encode(text);

function writeMachineMemory(address, bytes) {
    bytes.forEach((byte, index) => machine._load_data_at(address + index, byte));
}

function writeVfsFile(filename, bytes) {
    const nameBytes = encode(filename);
    const namePointer = machine._malloc(nameBytes.length + 1);
    const dataPointer = machine._malloc(bytes.length);
    try {
        machine.HEAPU8.set(nameBytes, namePointer);
        machine.HEAPU8[namePointer + nameBytes.length] = 0;
        machine.HEAPU8.set(bytes, dataPointer);
        return machine._vfs_write(namePointer, dataPointer, bytes.length);
    } finally {
        machine._free(namePointer);
        machine._free(dataPointer);
    }
}

function readVfsFile(filename) {
    const nameBytes = encode(filename);
    const namePointer = machine._malloc(nameBytes.length + 1);
    let dataPointer = 0;
    try {
        machine.HEAPU8.set(nameBytes, namePointer);
        machine.HEAPU8[namePointer + nameBytes.length] = 0;
        const size = machine._vfs_get_file_size(namePointer);
        if (size === 0) return null;
        dataPointer = machine._malloc(size);
        if (machine._vfs_read(namePointer, dataPointer, size) !== 0) return null;
        return machine.HEAPU8.slice(dataPointer, dataPointer + size);
    } finally {
        machine._free(namePointer);
        if (dataPointer !== 0) machine._free(dataPointer);
    }
}

function getVfsFileSize(filename) {
    const nameBytes = encode(filename);
    const namePointer = machine._malloc(nameBytes.length + 1);
    try {
        machine.HEAPU8.set(nameBytes, namePointer);
        machine.HEAPU8[namePointer + nameBytes.length] = 0;
        return machine._vfs_get_file_size(namePointer);
    } finally {
        machine._free(namePointer);
    }
}

function executeVfsSyscall(operation, {
    requestAddress = 0x300,
    filename = 'syscall-test.bin',
    filenameBytes = encode(filename),
    filenameAddress = 0x320,
    bufferAddress = 0x340,
    bufferLength = 0,
    bufferBytes = new Uint8Array(),
    readonlyRange = null
} = {}) {
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._set_chip8_dev_mode(true);
    machine._set_memory_readonly_range(
        readonlyRange?.start ?? 0,
        readonlyRange?.size ?? 0
    );

    const segments = asmToBin(`
        LD I, ${requestAddress}
        SYS ${operation}
        JP 0x206
    `);
    for (const segment of segments) {
        let address = segment.start;
        for (const { val, size } of segment.bytes) {
            if (size === 1) {
                machine._load_data_at(address, val);
                address++;
            } else {
                machine._load_data_at(address, val >> 8);
                machine._load_data_at(address + 1, val & 0xFF);
                address += 2;
            }
        }
    }

    if (requestAddress >= 0x200 && requestAddress + 11 <= 0x1000) {
        writeMachineMemory(requestAddress, Uint8Array.from([
            filenameAddress >> 8,
            filenameAddress & 0xFF,
            filenameBytes.length,
            bufferAddress >> 8,
            bufferAddress & 0xFF,
            bufferLength >> 8,
            bufferLength & 0xFF,
            0, 0, 0, 0
        ]));
        writeMachineMemory(filenameAddress, filenameBytes);
        writeMachineMemory(bufferAddress, bufferBytes);
    }

    machine._step();
    machine._step();
    const memory = new Uint8Array(
        machine.HEAPU8.buffer,
        machine._get_mem_ptr(),
        0x1000
    ).slice();
    return {
        fault: machine._get_execution_fault(),
        status: new Uint8Array(machine.HEAPU8.buffer, machine._get_v_regs_ptr(), 16)[0],
        resultSize: (
            (memory[requestAddress + 7] * 0x1000000) +
            (memory[requestAddress + 8] << 16) +
            (memory[requestAddress + 9] << 8) +
            memory[requestAddress + 10]
        ) >>> 0,
        memory
    };
}

function execute(source, maximumSteps = 100000, prepareMemory = null) {
    const program = compile(source, { resolveModule: resolveBundledModule });
    return executeProgram(program, maximumSteps, prepareMemory);
}

function executeProgram(program, maximumSteps, prepareMemory = null) {
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._set_chip8_dev_mode(true);
    program.rom.forEach((byte, index) => {
        machine._load_data_at(program.baseAddress + index, byte);
    });
    const readonly = program.sections?.rodata;
    machine._set_memory_readonly_range(readonly?.start ?? 0, readonly?.size ?? 0);
    prepareMemory?.(program, (address, value) => machine._load_data_at(address, value));

    let steps = 0;
    let faultPc = machine._get_pc();
    while ((!program.symbols || machine._get_pc() !== program.symbols.__exit) &&
        machine._get_execution_fault() === 0 && steps < maximumSteps) {
        faultPc = machine._get_pc();
        machine._step();
        steps++;
    }

    return {
        program,
        steps,
        pc: machine._get_pc(),
        fault: machine._get_execution_fault(),
        faultPc,
        exitCode: new Uint8Array(
            machine.HEAPU8.buffer,
            machine._get_v_regs_ptr(),
            16
        )[0],
        dataStackPointer: machine._get_spd(),
        callStackPointer: machine._get_call_stack_ptr(),
        display: new Uint32Array(
            machine.HEAPU8.buffer,
            machine._get_display_ptr(),
            64 * 32
        ).slice(),
        memory: new Uint8Array(
            machine.HEAPU8.buffer,
            machine._get_mem_ptr(),
            0x1000
        ).slice()
    };
}

function executeProgramBatched(program, maximumSteps) {
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._set_chip8_dev_mode(true);
    program.rom.forEach((byte, index) => {
        machine._load_data_at(program.baseAddress + index, byte);
    });
    const readonly = program.sections?.rodata;
    machine._set_memory_readonly_range(readonly?.start ?? 0, readonly?.size ?? 0);
    const result = machine._run_steps(maximumSteps, program.symbols.__exit) >>> 0;
    return {
        status: result >>> 30,
        steps: result & 0x3FFFFFFF,
        pc: machine._get_pc(),
        fault: machine._get_execution_fault(),
        faultPc: machine._get_fault_pc(),
        exitCode: new Uint8Array(machine.HEAPU8.buffer, machine._get_v_regs_ptr(), 16)[0]
    };
}

test('executes function calls, arguments, locals, loops, and returns', () => {
    const result = execute(`
        fn u8 add(u8Value: u8, amount: u8) {
            u8 sum = u8Value + amount;
            return sum;
        }

        fn u8 main() {
            u8 count = 0;
            while (count < 4) {
                count = add(count, 1);
            }
            if (count == 4) {
                return add(count, 38);
            } else {
                return 0;
            }
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.pc, result.program.symbols.__exit);
    assert.equal(result.exitCode, 42);
    assert.equal(result.dataStackPointer, 0);
    assert.equal(result.callStackPointer, 0);
});

test('links nested modules resolved from the virtual disk and executes their functions', () => {
    writeVfsFile('linked_math.chip', encode(`
        import linkedutil.increment;
        pub fn u8 add_one(value: u8) {
            return linkedutil.increment(value);
        }
    `));
    writeVfsFile('linkedutil.chip', encode(`
        pub fn u8 increment(value: u8) {
            return value + 1;
        }
    `));

    const program = compile(`
        import linked_math.add_one;
        fn u8 main() {
            return linked_math.add_one(41);
        }
    `, { resolveModule: readVfsFile });
    const result = executeProgram(program, 10000);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 42);
    assert.ok(program.sourceMap.some(({ fileName }) => fileName === 'linkedutil.chip'));
});

test('links and reads exported module read-only data', () => {
    writeVfsFile('constants.chip', encode(`
        pub rodata u8 answer[2] = [40, 2];
    `));
    const program = compile(`
        import constants.answer;
        fn u8 main() {
            return constants.answer[0] + constants.answer[1];
        }
    `, { resolveModule: readVfsFile });
    const result = executeProgram(program, 10000);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 42);
});

test('short-circuits boolean expressions without evaluating division by zero', () => {
    const result = execute(`
        fn u8 main() {
            if (true || (1 / 0 == 0)) {
                return 7;
            } else {
                return 0;
            }
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 7);
});

test('executes byte character literals as u8 values', () => {
    const result = execute(`
        fn u8 main() {
            return '\\x2A';
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 42);
});

test('reports division-by-zero as a runtime fault and halts', () => {
    const result = execute(`
        fn u8 main() {
            return 12 / 0;
        }
    `);

    assert.equal(result.fault, 5);
    assert.notEqual(result.pc, result.program.symbols.__exit);
});

test('zero-initializes BSS objects before main, including sizes above one byte', () => {
    const result = execute(`
        bss u8 scratch[260];
        fn u8 main() {
            return 3;
        }
    `, 100000, (program, writeByte) => {
        for (let index = 0; index < program.bss.size; index++) {
            writeByte(program.bss.start + index, 0xA5);
        }
    });

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 3);
    assert.ok(result.steps > 260);
    assert.deepEqual(
        [...result.memory.slice(result.program.bss.start, result.program.bss.start + result.program.bss.size)],
        new Array(result.program.bss.size).fill(0)
    );
});

test('reads indexed data and writes indexed mutable data', () => {
    const result = execute(`
        data u8 values[3] = [4, 5, 6];
        rodata u8 constants[2] = [10, 20];
        bss u8 scratch[1];

        fn u8 main() {
            u8 index = 1;
            values[index] = constants[index];
            scratch[0] = values[index] + 7;
            return scratch[0];
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 27);
});

test('sorts a byte array using u16 counters and the len intrinsic', () => {
    const result = execute(`
        bss u8 values[5];

        fn u8 main() {
            values[0] = 4;
            values[1] = 1;
            values[2] = 5;
            values[3] = 2;
            values[4] = 3;

            u16 i = 0;
            while (i < len(values)) {
                u16 j = 0;
                while (j + 1 < len(values)) {
                    if (values[j] > values[j + 1]) {
                        u8 temporary = values[j];
                        values[j] = values[j + 1];
                        values[j + 1] = temporary;
                    }
                    j = j + 1;
                }
                i = i + 1;
            }

            if (values[0] == 1 && values[1] == 2 && values[2] == 3 &&
                values[3] == 4 && values[4] == 5) {
                return 1;
            }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
        [...result.memory.slice(result.program.symbols.values, result.program.symbols.values + 5)],
        [1, 2, 3, 4, 5]
    );
});

test('RLE-encodes array prefixes with u16 lengths and leaves short output buffers untouched', () => {
    const result = execute(`
        data u8 samples[6] = [7, 7, 7, 9, 3, 3];
        data u8 packed[6] = [170, 170, 170, 170, 170, 170];
        data u8 shortPacked[5] = [170, 170, 170, 170, 170];
        data u8 emptyPacked[1] = [170];
        bss u8 longSamples[256];
        bss u8 longPacked[4];

        fn u16 rle(input: u8[], inputLength: u16, mut output: u8[]) {
            if (inputLength > len(input)) {
                return 65535;
            }

            u16 read = 0;
            u16 required = 0;
            while (read < inputLength) {
                u8 value = input[read];
                u8 run = 1;
                read = read + 1;
                while (read < inputLength && input[read] == value && run < 255) {
                    run = run + 1;
                    read = read + 1;
                }
                required = required + 2;
            }
            if (required > len(output)) {
                return required;
            }

            read = 0;
            u16 write = 0;
            while (read < inputLength) {
                u8 value = input[read];
                u8 run = 1;
                read = read + 1;
                while (read < inputLength && input[read] == value && run < 255) {
                    run = run + 1;
                    read = read + 1;
                }
                output[write] = run;
                output[write + 1] = value;
                write = write + 2;
            }
            return write;
        }

        fn u8 main() {
            if (rle(samples, len(samples), packed) != 6) { return 1; }
            if (packed[0] != 3 || packed[1] != 7 || packed[2] != 1 ||
                packed[3] != 9 || packed[4] != 2 || packed[5] != 3) { return 2; }

            if (rle(samples, len(samples), shortPacked) != 6) { return 3; }
            if (shortPacked[0] != 170 || shortPacked[1] != 170 ||
                shortPacked[2] != 170 || shortPacked[3] != 170 ||
                shortPacked[4] != 170) { return 4; }

            if (rle(samples, 0, emptyPacked) != 0 || emptyPacked[0] != 170) {
                return 5;
            }
            if (rle(samples, 7, packed) != 65535) { return 6; }

            u16 index = 0;
            while (index < len(longSamples)) {
                longSamples[index] = 7;
                index = index + 1;
            }
            if (rle(longSamples, len(longSamples), longPacked) != 4) { return 7; }
            if (longPacked[0] != 255 || longPacked[1] != 7 ||
                longPacked[2] != 1 || longPacked[3] != 7) { return 8; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
});

test('executes four-bit and signed byte arithmetic, bitwise operations, and casts', () => {
    const result = execute(`
        data u4 nibbles[2] = [15, 8];
        data i4 signedNibbles[2] = [-8, -1];
        fn i4 identity4(value: i4) {
            return value;
        }

        fn u8 main() {
            u4 nibble = 15;
            if (nibble + 1 != 0 || nibbles[0] != 15 || nibbles[1] != 8) { return 1; }

            i4 minimumNibble = -8;
            if (minimumNibble / 2 != -4 || minimumNibble % 3 != -2 ||
                identity4(-1) != -1) { return 2; }

            i8 negativeByte = -100;
            if (negativeByte / 3 != -33 || negativeByte % 3 != -1 ||
                (-8 as i8) >> 1 != -4 || !(negativeByte < 0)) { return 3; }

            u8 bits = (0xF0 & 0xCC) | (0x03 ^ 0x01);
            if (bits != 0xC2 || (~0 as u8) != 255 ||
                (1 as u8) << 7 != 128 || (128 as u8) >> 7 != 1) { return 4; }

            u4 narrowed = 0xFF as u4;
            i4 signedNarrowed = 0xF as i4;
            i16 widened = signedNarrowed as i16;
            u8 truncated = 0x1234 as u8;
            if (narrowed != 15 || signedNarrowed != -1 || widened != -1 ||
                truncated != 0x34 || signedNibbles[0] != -8 ||
                signedNibbles[1] != -1) { return 8; }
            if (((-1 as i8) as u32) != 0xFFFFFFFF ||
                ((255 as u8) as u32) != 255) { return 5; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(
        [...result.memory.slice(result.program.symbols.signedNibbles,
            result.program.symbols.signedNibbles + 2)],
        [0xF8, 0xFF]
    );
});

test('executes unsigned and signed 16-bit arithmetic and typed indexed arrays', () => {
    const result = execute(`
        data u16 words[2] = [0x1234, 0xABCD];
        data i16 signedWords[2] = [-32768, 32767];
        bss u16 wideItems[300];

        fn u8 main() {
            u16 largeWord = 50000;
            if (largeWord / 100 != 500 || largeWord % 100 != 0 ||
                largeWord * 2 != 34464 || words[0] != 0x1234 ||
                words[1] != 0xABCD) { return 1; }

            i16 minimum = -32768;
            i16 negative = -7;
            if (minimum / -1 != minimum || negative / 3 != -2 ||
                negative % 3 != -1 || !(negative < 0) ||
                signedWords[0] != minimum || signedWords[1] != 32767) { return 2; }

            u16 index = 256;
            wideItems[index] = 0xBEEF;
            if (len(wideItems) != 300 || wideItems[index] != 0xBEEF) { return 3; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(
        [...result.memory.slice(result.program.symbols.wideItems + 512,
            result.program.symbols.wideItems + 514)],
        [0xBE, 0xEF]);
});

test('executes 32-bit arithmetic, signed division, casts, and scalar returns', () => {
    const result = execute(`
        data i32 signedDoubleWords[2] = [-2147483648, 2147483647];
        fn u32 identity32(value: u32) {
            return value;
        }

        fn u8 main() {
            u32 maximum = 4294967295;
            if (maximum + 1 != 0 || maximum * 2 != 4294967294 ||
                maximum / 256 != 16777215 || maximum % 256 != 255 ||
                identity32(0x12345678) != 0x12345678) { return 1; }

            i32 minimum = -2147483648;
            i32 negative = -7;
            if (minimum / -1 != minimum || negative / 3 != -2 ||
                negative % 3 != -1 || !(negative < 0) ||
                signedDoubleWords[0] != minimum ||
                signedDoubleWords[1] != 2147483647) { return 2; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(
        [...result.memory.slice(result.program.symbols.signedDoubleWords,
            result.program.symbols.signedDoubleWords + 8)],
        [0x80, 0, 0, 0, 0x7F, 0xFF, 0xFF, 0xFF]
    );
});

test('loads, stores, passes, and returns typed 32-bit arrays', () => {
    const result = execute(`
        data u32 doubleWords[2] = [0, 0];
        fn u32 secondWord(items: u32[]) {
            return items[1];
        }

        fn setWord(mut items: u32[]) {
            items[0] = 0x89ABCDEF;
            return;
        }

        fn u8 main() {
            doubleWords[1] = 0x12345678;
            if (secondWord(doubleWords) != 0x12345678) { return 1; }
            setWord(doubleWords);
            if (doubleWords[0] != 0x89ABCDEF) { return 2; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(
        [...result.memory.slice(result.program.symbols.doubleWords,
            result.program.symbols.doubleWords + 8)],
        [0x89, 0xAB, 0xCD, 0xEF, 0x12, 0x34, 0x56, 0x78]
    );
});

test('draws byte-row sprites and hexadecimal font digits through graphics.chip', () => {
    const result = execute(`
        import graphics;
        rodata u8 player[3] = [0x80, 0x40, 0x20];
        rodata u8 edgeSprite[1] = [0xC0];

        fn u8 main() {
            u8 collision = graphics.draw_sprite(10, 4, player, 3);
            if (collision != 0) { return 1; }
            collision = graphics.draw_sprite(10, 4, player, 1);
            if (collision != 1) { return 2; }

            graphics.draw_sprite(63, 31, edgeSprite, 1);
            graphics.draw_hex_byte(20, 2, 0xA3);
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    const pixel = (x, y) => result.display[y * 64 + x];
    assert.equal(pixel(10, 4), 0);
    assert.equal(pixel(11, 5), 0xFFFFFFFF);
    assert.equal(pixel(12, 6), 0xFFFFFFFF);
    assert.equal(pixel(63, 31), 0xFFFFFFFF);
    assert.equal(pixel(0, 31), 0xFFFFFFFF);
    assert.equal(pixel(20, 2), 0xFFFFFFFF);
    assert.equal(pixel(23, 3), 0xFFFFFFFF);
    assert.equal(pixel(25, 2), 0xFFFFFFFF);
    assert.equal(pixel(27, 3), 0);
    assert.equal(pixel(28, 3), 0xFFFFFFFF);
});

test('traps when a sprite height exceeds its passed array length', () => {
    const result = execute(`
        import graphics;
        rodata u8 shortSprite[2] = [0x80, 0x40];

        fn u8 draw(sprite: u8[], height: u4) {
            return graphics.draw_sprite(0, 0, sprite, height);
        }

        fn u8 main() {
            return draw(shortSprite, 3);
        }
    `);

    assert.equal(result.fault, 9);
});

test('clears the display through the source-level graphics module', () => {
    const result = execute(`
        import graphics;
        rodata u8 pixel[1] = [0x80];

        fn u8 main() {
            graphics.draw_sprite(0, 0, pixel, 1);
            graphics.clear();
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.ok(result.display.every((value) => value === 0));
});

test('reads keypad state and waits for a CHIP-8 key through input.chip', () => {
    const pressed = execute(`
        import input;
        fn u8 main() {
            if (input.is_pressed(0xB)) { return 1; }
            return 0;
        }
    `, 100000, () => machine._set_key(0xB, true));
    assert.equal(pressed.fault, 0);
    assert.equal(pressed.exitCode, 1);

    const released = execute(`
        import input;
        fn u8 main() {
            if (input.is_pressed(0xB)) { return 1; }
            return 0;
        }
    `);
    assert.equal(released.fault, 0);
    assert.equal(released.exitCode, 0);

    const program = compile(`
        import input;
        fn u8 main() {
            return input.wait_for_key() as u8;
        }
    `, { resolveModule: resolveBundledModule });
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._set_chip8_dev_mode(true);
    program.rom.forEach((byte, index) =>
        machine._load_data_at(program.baseAddress + index, byte));

    const blocked = machine._run_steps(100, program.symbols.__exit) >>> 0;
    assert.equal(blocked >>> 30, 0);
    assert.notEqual(machine._get_pc(), program.symbols.__exit);

    machine._set_key(0xB, true);
    const resumed = machine._run_steps(1000, program.symbols.__exit) >>> 0;
    assert.equal(resumed >>> 30, 1);
    assert.equal(new Uint8Array(machine.HEAPU8.buffer, machine._get_v_regs_ptr(), 16)[0], 0xB);
});

test('sets and reads delay timer values and sets the sound timer through timer.chip', () => {
    const result = execute(`
        import timer;
        fn u8 main() {
            timer.set_delay(17);
            timer.set_sound(9);
            return timer.get_delay();
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 17);
    assert.equal(machine._get_sound_timer(), 9);
    assert.match(result.program.assembly, /LD ST, V0/);
});

test('timer.wait polls the delay timer until runtime ticks expire', () => {
    const program = compile(`
        import timer;
        fn u8 main() {
            timer.wait(2);
            return timer.get_delay();
        }
    `, { resolveModule: resolveBundledModule });
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._set_chip8_dev_mode(true);
    program.rom.forEach((byte, index) =>
        machine._load_data_at(program.baseAddress + index, byte));

    let steps = 0;
    while (machine._get_pc() !== program.symbols.__exit &&
        machine._get_execution_fault() === 0 && steps < 10000) {
        machine._step();
        steps++;
        if (steps % 12 === 0) machine._update_timers();
    }

    assert.ok(steps < 10000, 'timer.wait should finish after the timer reaches zero');
    assert.equal(machine._get_execution_fault(), 0);
    assert.equal(machine._get_pc(), program.symbols.__exit);
    assert.equal(new Uint8Array(machine.HEAPU8.buffer, machine._get_v_regs_ptr(), 16)[0], 0);
});

test('stores UTF-8 literals in read-only memory and compares/copies bounded strings', () => {
    const result = execute(`
        import string;
        bss u8 output[6];
        bss u8 binary[4];
        bss u8 small[2];

        fn u8 main() {
            string value = "café";
            string reassigned = "old";
            reassigned = value;
            if (!string.equals(reassigned, value)) { return 13; }
            bool matches = string.equals(value, "café");
            if (!matches) { return 1; }
            if (string.equals(value, "cafe")) { return 2; }
            if (string.byte_len(value) != 5) { return 3; }
            if (!string.copy_to(value, output)) { return 4; }
            if (output[0] != 0x63 || output[1] != 0x61 ||
                output[2] != 0x66 || output[3] != 0xC3 ||
                output[4] != 0xA9 || output[5] != 0) { return 5; }
            if (string.byte_len("a\\0b") != 3) { return 6; }
            if (!string.copy_to("a\\0b", binary)) { return 7; }
            if (binary[0] != 0x61 || binary[1] != 0 || binary[2] != 0x62) {
                return 8;
            }
            if (string.copy_to("abc", small)) { return 9; }
            if (small[0] != 0 || small[1] != 0) { return 10; }
            if (string.byte_len("") != 0 || !string.equals("", "")) { return 11; }
            if (!string.copy_to("", small)) { return 12; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.ok(result.program.sections.rodata.size >= 5);
    assert.ok(result.program.sourceMap.some(({ fileName }) => fileName === 'string.chip'));
});

test('performs wrapping u16 arithmetic and unsigned comparisons', () => {
    const result = execute(`
        fn u8 main() {
            u16 maximum = 65535;
            u16 wrapped = maximum + 1;
            u16 underflow = 0 - 1;
            u16 negated = -1;

            if (255 < 256 && 256 > 255 && 65535 >= 65535 &&
                0 <= 0 && wrapped == 0 && underflow == 65535 &&
                negated == 65535 && 255 != 256) {
                return 1;
            }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 1);
});

test('uses u16 array indexes above 255 and traps indexes at the array length', () => {
    const valid = execute(`
        bss u8 values[300];
        fn u8 main() {
            u16 index = 255;
            index = index + 1;
            values[index] = 77;
            if (len(values) == 300 && values[256] == 77) {
                return 1;
            }
            return 0;
        }
    `);
    assert.equal(valid.fault, 0);
    assert.equal(valid.exitCode, 1);
    assert.equal(valid.memory[valid.program.symbols.values + 256], 77);

    const outOfBounds = execute(`
        bss u8 values[300];
        fn u8 main() {
            u16 index = len(values);
            return values[index];
        }
    `);
    assert.equal(outOfBounds.fault, 9);
});

test('passes arrays by reference through functions and enforces mutability', () => {
    const result = execute(`
        data u8 values[3] = [4, 5, 6];
        fn u8 third(items: u8[]) {
            return items[2];
        }
        fn u8 forward(items: u8[]) {
            return third(items);
        }
        fn update(mut buffer: u8[]) {
            buffer[1] = 42;
            return;
        }
        fn u8 main() {
            update(values);
            return forward(values);
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 6);
});

test('passes checked thin pointers to numeric array elements by reference', () => {
    const result = execute(`
        data u16 values[3] = [1000, 2000, 3000];
        data u8 bytes[2] = [4, 5];

        fn u16 read_word(pointer: *u16) {
            return *pointer;
        }

        fn u8 read_byte(pointer: *u8) {
            return *pointer;
        }

        fn u16 read_indexed(values: u16[], index: u16) {
            return read_word(&values[index]);
        }

        fn u16 write_word(mut pointer: *u16, value: u16) {
            *pointer = value;
            return *pointer;
        }

        fn u8 write_byte(mut pointer: *u8, value: u8) {
            *pointer = value;
            return *pointer;
        }

        fn u16 next_index() { return 1; }
        fn u16 replacement() { return 0xCAFE; }

        fn u8 main() {
            u16 index = 2;
            if (read_indexed(values, index) != 3000) { return 1; }
            if (write_word(&values[1], 0xABCD) != 0xABCD) { return 2; }
            if (values[1] != 0xABCD) { return 3; }
            *(&values[next_index()]) = replacement();
            if (values[1] != 0xCAFE) { return 4; }
            if (read_byte(&bytes[1]) != 5) { return 5; }
            if (write_byte(&bytes[0], 9) != 9 || bytes[0] != 9) { return 6; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
});

test('traps a dynamic out-of-bounds index while creating a thin pointer', () => {
    const result = execute(`
        data u8 values[1] = [1];
        fn u8 read_byte(pointer: *u8) { return *pointer; }
        fn u8 main() {
            u16 index = 1;
            return read_byte(&values[index]);
        }
    `);

    assert.equal(result.fault, 9);

    const parameterResult = execute(`
        data u8 values[1] = [1];
        fn u8 read_byte(pointer: *u8) { return *pointer; }
        fn u8 read_indexed(items: u8[], index: u16) {
            return read_byte(&items[index]);
        }
        fn u8 main() {
            return read_indexed(values, 1);
        }
    `);

    assert.equal(parameterResult.fault, 9);
});

test('bounds-checks array parameters using their runtime extent', () => {
    const result = execute(`
        bss u8 values[1];
        fn u8 read(items: u8[]) {
            return items[1];
        }
        fn u8 main() {
            return read(values);
        }
    `);

    assert.equal(result.fault, 9);
});

test('allows u8 indexes into arrays larger than 255 bytes', () => {
    const result = execute(`
        bss u8 values[260];
        fn u8 read(items: u8[]) {
            return items[255];
        }
        fn u8 main() {
            values[255] = 77;
            return read(values);
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 77);
});

test('traps dynamic out-of-bounds array access', () => {
    const result = execute(`
        bss u8 values[3];
        fn u8 main() {
            u8 index = 3;
            return values[index];
        }
    `);

    assert.equal(result.fault, 9);
});

test('traps runtime writes into read-only data', () => {
    const result = execute(`
        rodata u8 constants[1] = [4];
        fn u8 main() {
            constants[0] = 9;
            return 0;
        }
    `);

    assert.equal(result.fault, 10);
    assert.equal(result.memory[result.program.symbols.constants], 4);
});

test('rejects CHIP-8 store instructions that cross the end of RAM', () => {
    const segments = asmToBin(`
        LD I, 0xFFF
        LD V1, 1
        LD [I], V1
    `);
    const program = {
        baseAddress: segments[0].start,
        symbols: null,
        rom: Uint8Array.from(segments.flatMap(({ bytes }) => bytes.flatMap(({ val }) =>
            [val >> 8, val & 0xFF])))
    };
    const result = executeProgram(program, 20);

    assert.equal(result.fault, 9);
    assert.equal(result.memory[0xFFF], 0);
});

test('rejects CHIP-8 loads that cross the end of RAM without partial register updates', () => {
    const segments = asmToBin(`
        LD V0, 42
        LD I, 0xFFF
        LD V1, [I]
    `);
    const program = {
        baseAddress: segments[0].start,
        symbols: null,
        rom: Uint8Array.from(segments.flatMap(({ bytes }) => bytes.flatMap(({ val }) =>
            [val >> 8, val & 0xFF])))
    };
    const result = executeProgram(program, 20);

    assert.equal(result.fault, 9);
    assert.equal(result.exitCode, 42);
});

test('reports data-stack overflow without corrupting the call stack', () => {
    const segments = asmToBin(`
        ENTER
        ADJSP 255
        ADJSP 255
        ADJSP 255
        ADJSP 255
        ADJSP 2
    `);
    const program = {
        baseAddress: segments[0].start,
        symbols: null,
        rom: Uint8Array.from(segments.flatMap(({ bytes }) => bytes.flatMap(({ val, size }) =>
            size === 2 ? [val >> 8, val & 0xFF] : [val])))
    };
    const result = executeProgram(program, 20);

    assert.equal(result.fault, 1);
    assert.ok(result.steps < 20);
    assert.equal(result.callStackPointer, 0);
});

test('executes VFS size, read, write, and delete syscalls through bounded requests', () => {
    const filename = 'syscall-caf\u00e9.bin';
    const fileBytes = Uint8Array.from([0x10, 0x20, 0xFF]);
    assert.equal(writeVfsFile(filename, fileBytes), 0);

    const getSize = executeVfsSyscall(1, { filename });
    assert.equal(getSize.fault, 0);
    assert.equal(getSize.status, 0);
    assert.equal(getSize.resultSize, fileBytes.length);

    const read = executeVfsSyscall(2, {
        filename,
        bufferLength: fileBytes.length
    });
    assert.equal(read.fault, 0);
    assert.equal(read.status, 0);
    assert.equal(read.resultSize, fileBytes.length);
    assert.deepEqual([...read.memory.slice(0x340, 0x340 + fileBytes.length)], [...fileBytes]);

    const written = executeVfsSyscall(3, {
        filename: 'out.bin',
        bufferLength: fileBytes.length,
        bufferBytes: fileBytes
    });
    assert.equal(written.fault, 0);
    assert.equal(written.status, 0);
    assert.equal(written.resultSize, fileBytes.length);
    assert.deepEqual(readVfsFile('out.bin'), fileBytes);

    const deleted = executeVfsSyscall(4, { filename });
    assert.equal(deleted.fault, 0);
    assert.equal(deleted.status, 0);
    assert.equal(deleted.resultSize, 0);
    assert.equal(getVfsFileSize(filename), 0);
});

test('reads, writes, sizes, and deletes metadata through bounded VFS syscalls', () => {
    const filename = 'metadata.bin';
    const fileBytes = Uint8Array.from([0xA1, 0xB2]);
    const metadata = encode('{"options":{"tickrate":30}}');
    assert.equal(writeVfsFile(filename, fileBytes), 0);
    const freeSpaceBeforeMetadata = machine._fat_get_free_space_bytes();

    const written = executeVfsSyscall(7, {
        filename,
        bufferLength: metadata.length,
        bufferBytes: metadata
    });
    assert.equal(written.fault, 0);
    assert.equal(written.status, 0);
    assert.equal(written.resultSize, metadata.length);
    assert.equal(machine._fat_get_free_space_bytes(), freeSpaceBeforeMetadata - 512);

    const size = executeVfsSyscall(5, { filename });
    assert.equal(size.fault, 0);
    assert.equal(size.status, 0);
    assert.equal(size.resultSize, metadata.length);

    const read = executeVfsSyscall(6, {
        filename,
        bufferLength: metadata.length
    });
    assert.equal(read.fault, 0);
    assert.equal(read.status, 0);
    assert.equal(read.resultSize, metadata.length);
    assert.deepEqual(
        [...read.memory.slice(0x340, 0x340 + metadata.length)],
        [...metadata]
    );

    const tooSmall = executeVfsSyscall(6, {
        filename,
        bufferLength: metadata.length - 1,
        bufferBytes: new Uint8Array(metadata.length - 1).fill(0xCC)
    });
    assert.equal(tooSmall.status, 3);
    assert.equal(tooSmall.resultSize, metadata.length);
    assert.deepEqual(
        [...tooSmall.memory.slice(0x340, 0x340 + metadata.length - 1)],
        new Array(metadata.length - 1).fill(0xCC)
    );

    const deleted = executeVfsSyscall(8, { filename });
    assert.equal(deleted.fault, 0);
    assert.equal(deleted.status, 0);
    assert.equal(deleted.resultSize, 0);
    assert.deepEqual(readVfsFile(filename), fileBytes);
    assert.equal(machine._fat_get_free_space_bytes(), freeSpaceBeforeMetadata);

    const defaultSize = executeVfsSyscall(5, { filename });
    assert.equal(defaultSize.status, 0);
    assert.equal(defaultSize.resultSize, 0);
    const missingMetadata = executeVfsSyscall(6, {
        filename,
        bufferLength: metadata.length
    });
    assert.equal(missingMetadata.status, 1);
    assert.equal(missingMetadata.resultSize, 0);
});

test('returns VFS errors without partially modifying read buffers', () => {
    const filename = 'small.bin';
    assert.equal(writeVfsFile(filename, Uint8Array.from([1, 2, 3])), 0);
    const tooSmall = executeVfsSyscall(2, {
        filename,
        bufferLength: 2,
        bufferBytes: Uint8Array.from([0xAA, 0xBB])
    });

    assert.equal(tooSmall.fault, 0);
    assert.equal(tooSmall.status, 3);
    assert.equal(tooSmall.resultSize, 3);
    assert.deepEqual([...tooSmall.memory.slice(0x340, 0x342)], [0xAA, 0xBB]);

    const invalidUtf8 = executeVfsSyscall(1, {
        filenameBytes: Uint8Array.from([0xC0, 0xAF])
    });
    assert.equal(invalidUtf8.fault, 0);
    assert.equal(invalidUtf8.status, 2);
});

test('turns invalid syscall RAM ranges into fatal faults before VFS access', () => {
    const filename = 'bounds.bin';
    assert.equal(writeVfsFile(filename, Uint8Array.from([7, 8])), 0);

    const outOfBoundsRead = executeVfsSyscall(2, {
        filename,
        bufferAddress: 0xFFF,
        bufferLength: 2
    });
    assert.equal(outOfBoundsRead.fault, 9);
    assert.deepEqual(readVfsFile(filename), Uint8Array.from([7, 8]));

    const protectedRead = executeVfsSyscall(2, {
        filename,
        bufferLength: 2,
        readonlyRange: { start: 0x340, size: 2 }
    });
    assert.equal(protectedRead.fault, 10);
    assert.deepEqual([...protectedRead.memory.slice(0x340, 0x342)], [0, 0]);

    const invalidRequest = executeVfsSyscall(1, { requestAddress: 0xFFF });
    assert.equal(invalidRequest.fault, 9);

    const unsupported = executeVfsSyscall(99);
    assert.equal(unsupported.fault, 0);
    assert.equal(unsupported.status, 7);
});

test('executes CHIP Language VFS wrappers with 32-bit size outputs', () => {
    const filename = 'api.bin';
    const fileBytes = Uint8Array.from([10, 20, 30]);
    assert.equal(writeVfsFile(filename, fileBytes), 0);

    const result = execute(`
        import disk;
        rodata u8 filename[7] = ['a', 'p', 'i', '.', 'b', 'i', 'n'];
        rodata u8 replacement[2] = [4, 5];
        rodata u8 metadata[2] = [6, 7];
        bss u8 output[3];
        bss u8 size[4];
        bss u8 metadata_output[2];
        bss u8 metadata_size[4];
        bss u8 metadata_read[4];

        fn u8 main() {
            if (disk.file_size(filename, size) != 0) { return 1; }
            if (disk.read_file(filename, output, size) != 0) { return 2; }
            if (output[0] == 10 && size[3] == 3) {
                if (disk.write_file(filename, replacement) != 0) { return 3; }
                if (disk.write_metadata(filename, metadata) != 0) { return 4; }
                if (disk.metadata_size(filename, metadata_size) != 0 ||
                    metadata_size[3] != 2) { return 5; }
                if (disk.read_metadata(filename, metadata_output, metadata_read) != 0 ||
                    metadata_output[0] != 6 || metadata_output[1] != 7 ||
                    metadata_read[3] != 2) { return 6; }
                if (disk.delete_metadata(filename) != 0) { return 7; }
                if (disk.metadata_size(filename, metadata_size) != 0 ||
                    metadata_size[3] != 0) { return 8; }
                return disk.delete_file(filename);
            }
            return 9;
        }
    `);

    assert.equal(result.fault, 0);
    assert.deepEqual([...result.memory.slice(
        result.program.symbols.output,
        result.program.symbols.output + fileBytes.length
    )], [...fileBytes]);
    assert.deepEqual([...result.memory.slice(
        result.program.symbols.size,
        result.program.symbols.size + 4
    )], [0, 0, 0, fileBytes.length]);
    assert.equal(result.exitCode, 0);
    assert.equal(getVfsFileSize(filename), 0);
});

test('rejects invalid VFS wrapper lengths and aliased size outputs safely', () => {
    const shortOutput = execute(`
        import disk;
        rodata u8 filename[7] = ['a', 'p', 'i', '.', 'b', 'i', 'n'];
        bss u8 output[3];
        fn u8 get_size(name: u8[], mut size: u8[]) {
            return disk.file_size(name, size);
        }
        fn u8 main() {
            return get_size(filename, output);
        }
    `);
    assert.equal(shortOutput.fault, 0);
    assert.equal(shortOutput.exitCode, 2);

    const longFilename = execute(`
        import disk;
        data u8 filename[18] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
        bss u8 size[4];
        fn u8 get_size(name: u8[]) {
            return disk.file_size(name, size);
        }
        fn u8 main() {
            return get_size(filename);
        }
    `);
    assert.equal(longFilename.fault, 0);
    assert.equal(longFilename.exitCode, 2);

    const aliasedOutput = execute(`
        import disk;
        data u8 filename[7] = ['a', 'p', 'i', '.', 'b', 'i', 'n'];
        fn u8 main() {
            return disk.file_size(filename, filename);
        }
    `);
    assert.equal(aliasedOutput.fault, 0);
    assert.equal(aliasedOutput.exitCode, 2);

    const aliasedReadOutput = execute(`
        import disk;
        rodata u8 filename[7] = ['a', 'p', 'i', '.', 'b', 'i', 'n'];
        data u8 buffer[4] = [1, 2, 3, 4];
        bss u8 size[4];
        fn u8 main() {
            return disk.read_file(filename, buffer, buffer);
        }
    `);
    assert.equal(aliasedReadOutput.fault, 0);
    assert.equal(aliasedReadOutput.exitCode, 2);
    assert.deepEqual([...aliasedReadOutput.memory.slice(
        aliasedReadOutput.program.symbols.buffer,
        aliasedReadOutput.program.symbols.buffer + 4
    )], [1, 2, 3, 4]);
});

test('preserves big-endian 32-bit file sizes above 255 bytes', () => {
    const filename = 'big.bin';
    const fileBytes = Uint8Array.from({ length: 300 }, (_, index) => index & 0xFF);
    assert.equal(writeVfsFile(filename, fileBytes), 0);

    const result = execute(`
        import disk;
        rodata u8 filename[7] = ['b', 'i', 'g', '.', 'b', 'i', 'n'];
        bss u8 output[300];
        bss u8 size[4];
        fn u8 main() {
            if (disk.file_size(filename, size) != 0) { return 1; }
            if (size[2] != 1 || size[3] != 44) { return 2; }
            if (disk.read_file(filename, output, size) != 0) { return 3; }
            if (output[255] != 255) { return 4; }
            return 0;
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 0);
    assert.deepEqual([...result.memory.slice(
        result.program.symbols.size,
        result.program.symbols.size + 4
    )], [0, 0, 1, 44]);
});

test('exposes required read size when the source-level buffer is too small', () => {
    const filename = 'small.bin';
    assert.equal(writeVfsFile(filename, Uint8Array.from([1, 2, 3])), 0);

    const result = execute(`
        import disk;
        rodata u8 filename[9] = ['s', 'm', 'a', 'l', 'l', '.', 'b', 'i', 'n'];
        bss u8 output[2];
        bss u8 bytes_read[4];
        fn u8 main() {
            return disk.read_file(filename, output, bytes_read);
        }
    `);

    assert.equal(result.fault, 0);
    assert.equal(result.exitCode, 3);
    assert.deepEqual([...result.memory.slice(
        result.program.symbols.bytes_read,
        result.program.symbols.bytes_read + 4
    )], [0, 0, 0, 3]);
});

test('runs instruction batches through program exit with the same result as scalar steps', () => {
    const program = compile('fn u8 main() { return 42; }');
    const scalar = executeProgram(program, 10000);
    const batched = executeProgramBatched(program, 10000);

    assert.equal(batched.status, 1);
    assert.equal(batched.steps, scalar.steps);
    assert.equal(batched.pc, program.symbols.__exit);
    assert.equal(batched.exitCode, scalar.exitCode);
    assert.equal(batched.fault, 0);
});

test('stops batched execution on the faulting instruction and exposes its original PC', () => {
    const program = compile(`
        fn u8 main() {
            return 12 / 0;
        }
    `);
    const scalar = executeProgram(program, 10000);
    const batched = executeProgramBatched(program, 10000);

    assert.equal(batched.status, 2);
    assert.equal(batched.fault, scalar.fault);
    assert.equal(batched.fault, 5);
    assert.equal(batched.faultPc, scalar.faultPc);
    assert.ok(program.sourceMap.some(({ address, endAddress }) =>
        batched.faultPc >= address && batched.faultPc < endAddress));
});

test('limits batched execution and preserves exact 60 Hz timer decrements', () => {
    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._load_opcode_at(0x200, 0x6002);
    machine._load_opcode_at(0x202, 0xF015);
    machine._load_opcode_at(0x204, 0xF107);
    machine._load_opcode_at(0x206, 0x1204);

    machine._step();
    machine._step();
    machine._update_timers_many(1);
    machine._step();
    const registers = new Uint8Array(machine.HEAPU8.buffer, machine._get_v_regs_ptr(), 16);
    assert.equal(registers[1], 1);

    machine._update_timers_many(2);
    machine._step();
    machine._step();
    assert.equal(registers[1], 0);

    machine._init();
    machine._init_stack_interface(machine._get_v_regs_ptr());
    machine._load_opcode_at(0x200, 0x1200);
    const result = machine._run_steps(37, 0xFFFF) >>> 0;
    assert.equal(result >>> 30, 0);
    assert.equal(result & 0x3FFFFFFF, 37);
});
