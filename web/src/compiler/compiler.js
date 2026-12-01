import { asmToBin } from '../assembler/asm.js';
import { languageError } from './errors.js';
import { parseProgramWithModules } from './module_loader.js';
import { analyzeProgram } from './semantic.js';
import { encodeNumericBytes, numericType } from '../numeric_types.js';
import { valueTypeWidth } from './types.js';

const BASE_ADDRESS = 0x200;
const MEMORY_END = 0x1000;
const EXTENDED_INSTRUCTIONS = new Set([
    'ENTER', 'LEAVE', 'ADJSP', 'DROP', 'LDX', 'STX', 'LDI', 'TRAP', 'SYS', 'NUM', 'CAST'
]);

export function compile(source, options = {}) {
    const program = parseProgramWithModules(source, options);
    const stringLiterals = collectStringLiterals(program);
    const { main } = analyzeProgram(program);
    const emitter = new CodeEmitter();
    const functionLabels = new Map(
        program.functions.map((fn, index) => {
            fn.label = `__FN_${index}`;
            return [fn.symbolName, fn.label];
        })
    );
    for (const [index, declaration] of program.dataDeclarations.entries()) {
        declaration.label = `__DATA_${index}`;
    }
    const mainLabel = functionLabels.get(main.symbolName);
    const bssDeclarations = program.dataDeclarations.filter(({ section }) => section === 'bss');
    const usesVfs = program.functions.some((fn) =>
        fn.callSites.some((call) => call.function.moduleName === 'disk'));
    const bssSize = bssDeclarations.reduce((total, declaration) => total + declaration.byteSize, 0) +
        (usesVfs ? 11 : 0);

    emitter.instruction('JP __START', syntheticSpan);
    for (const fn of program.functions) {
        emitter.label(fn.label);
        emitter.instruction('ENTER', fn.span);
        emitter.instruction(`ADJSP ${fn.localCount}`, fn.span);
        emitBlock(fn.body, fn, emitter, functionLabels);
        if (fn.returnType === 'void') emitReturn(fn, emitter);
    }

    emitter.label('__START');
    if (bssSize > 0) emitBssInitialization(bssSize, emitter);
    emitter.instruction(`JP ${mainLabel}`, syntheticSpan);
    emitter.label('__EXIT');
    emitter.instruction('JP __EXIT', syntheticSpan);

    for (const section of ['data', 'rodata']) {
        for (const declaration of program.dataDeclarations.filter((entry) => entry.section === section)) {
            emitter.data(
                declaration.label,
                declaration.byteValues.map((value) => ({ value })),
                declaration);
        }
    }
    for (const literal of stringLiterals) {
        emitter.data(
            literal.label,
            literal.bytes.map((value) => ({ value })),
            { section: 'rodata', span: literal.span, name: 'string literal' }
        );
    }
    if (bssSize > 0) {
        emitter.label('__BSS_START');
        for (const declaration of bssDeclarations) {
            emitter.reserve(declaration.label, declaration.byteSize, declaration);
        }
        if (usesVfs) {
            emitter.reserve('__VFS_REQUEST', 11, {
                name: 'compiler VFS request block',
                span: syntheticSpan
            });
        }
    }

    const layout = emitter.resolveLayout();
    const assembly = emitter.toAssembly(layout.symbols);
    const segments = asmToBin(assembly);
    const imageEnd = segments.reduce((end, segment) =>
        Math.max(end, segment.start + segment.bytes.reduce((sum, item) => sum + item.size, 0)), BASE_ADDRESS);
    const rom = new Uint8Array(imageEnd - BASE_ADDRESS);

    for (const segment of segments) {
        let address = segment.start;
        for (const item of segment.bytes) {
            if (item.size === 1) {
                rom[address - BASE_ADDRESS] = item.val;
            } else {
                rom[address - BASE_ADDRESS] = item.val >> 8;
                rom[address - BASE_ADDRESS + 1] = item.val & 0xFF;
            }
            address += item.size;
        }
    }

    const symbols = {};
    for (const fn of program.functions) symbols[fn.symbolName] = layout.symbols.get(fn.label);
    for (const declaration of program.dataDeclarations) {
        const name = declaration.moduleName
            ? `${declaration.moduleName}.${declaration.name}`
            : declaration.name;
        symbols[name] = layout.symbols.get(declaration.label);
    }
    symbols.__entry = BASE_ADDRESS;
    symbols.__start = layout.symbols.get('__START');
    symbols.__exit = layout.symbols.get('__EXIT');
    if (bssSize > 0) symbols.__bss_start = layout.symbols.get('__BSS_START');

    return {
        profile: 'chip8-dev',
        baseAddress: BASE_ADDRESS,
        rom,
        segments,
        symbols,
        bss: { start: layout.bssStart, size: bssSize },
        sections: layout.sections,
        sourceMap: layout.sourceMap,
        assembly
    };
}

const syntheticSpan = { line: 0, column: 0, synthetic: true };

function collectStringLiterals(program) {
    const literals = [];
    const visit = (value) => {
        if (Array.isArray(value)) {
            value.forEach(visit);
            return;
        }
        if (!value || typeof value !== 'object') return;
        if (value.kind === 'StringLiteral') {
            value.label = `__STRING_${literals.length}`;
            literals.push(value);
            return;
        }
        for (const [key, child] of Object.entries(value)) {
            if (key !== 'span') visit(child);
        }
    };

    program.functions.forEach(({ body }) => visit(body));
    return literals;
}

class CodeEmitter {
    constructor() {
        this.records = [];
        this.labelCounter = 0;
    }

    instruction(text, span) {
        this.records.push({ kind: 'instruction', text, span });
    }

    data(label, values, declaration) {
        this.records.push({ kind: 'data', label, values, section: declaration.section, span: declaration });
    }

    addressByte(label, part, span) {
        this.records.push({ kind: 'address-byte', label, part, span });
    }

    reserve(label, size, declaration) {
        this.records.push({ kind: 'bss', label, size, span: declaration });
    }

    label(name) {
        this.records.push({ kind: 'label', text: `${name}:` });
    }

    newLabel() {
        return `__L_${this.labelCounter++}`;
    }

    resolveLayout() {
        let address = BASE_ADDRESS;
        const symbols = new Map();
        const sourceMap = [];
        let bssStart = null;
        let textEnd = null;
        const sectionRanges = {
            data: { start: null, end: null },
            rodata: { start: null, end: null },
            bss: { start: null, end: null }
        };

        for (const record of this.records) {
            if (record.kind === 'label') {
                symbols.set(record.text.slice(0, -1), address);
                continue;
            }

            if (record.kind === 'bss') {
                textEnd ??= address;
                record.address = address;
                symbols.set(record.label, address);
                bssStart ??= address;
                sectionRanges.bss.start ??= address;
                if (address + record.size > MEMORY_END) {
                    throw languageError('LANG010',
                        `BSS object "${record.span.name}" exceeds CHIP-8 memory.`, record.span);
                }
                address += record.size;
                sectionRanges.bss.end = address;
                continue;
            }

            if (record.kind === 'data') {
                textEnd ??= address;
                record.address = address;
                symbols.set(record.label, address);
                if (address + record.values.length > MEMORY_END) {
                    throw languageError('LANG010',
                        `Data object "${record.span.name}" exceeds CHIP-8 memory.`, record.span);
                }
                sourceMap.push({
                    address,
                    endAddress: address + record.values.length,
                    line: record.span.span.line,
                    column: record.span.span.column,
                    synthetic: false,
                    ...(record.span.span.fileName ? { fileName: record.span.span.fileName } : {})
                });
                address += record.values.length;
                sectionRanges[record.section].start ??= record.address;
                sectionRanges[record.section].end = address;
                continue;
            }

            const instruction = record.kind === 'address-byte'
                ? null
                : record.text.split(/\s/, 1)[0].toUpperCase();
            const size = record.kind === 'address-byte'
                ? 2
                : EXTENDED_INSTRUCTIONS.has(instruction) ? 4 : 2;
            if (address + size > MEMORY_END) {
                throw languageError('LANG010', 'Compiled code exceeds CHIP-8 memory.', record.span);
            }
            if (record.span) {
                const sourceSpan = record.span.span ?? record.span;
                sourceMap.push({
                    address,
                    endAddress: address + size,
                    line: sourceSpan.line,
                    column: sourceSpan.column,
                    synthetic: sourceSpan.synthetic === true,
                    ...(sourceSpan.fileName ? { fileName: sourceSpan.fileName } : {})
                });
            }
            address += size;
        }
        textEnd ??= address;
        return {
            symbols,
            sourceMap,
            bssStart,
            sections: {
                text: { start: BASE_ADDRESS, size: textEnd - BASE_ADDRESS },
                data: makeSectionRange(sectionRanges.data),
                rodata: makeSectionRange(sectionRanges.rodata),
                bss: makeSectionRange(sectionRanges.bss)
            }
        };
    }

    toAssembly(symbols) {
        return this.records.flatMap((record) => {
            if (record.kind === 'data') {
                if (record.values.length === 0) return [`${record.label}:`];
                return [`${record.label}: DB ${record.values.map(({ value }) => value).join(', ')}`];
            }
            if (record.kind === 'address-byte') {
                const address = symbols.get(record.label);
                const value = record.part === 'high' ? address >> 8 : address & 0xFF;
                return [`LD V0, ${value}`];
            }
            if (record.kind === 'bss') {
                return [`ORG ${record.address}`, `${record.label}:`];
            }
            return [record.text];
        }).join('\n');
    }
}

function makeSectionRange(range) {
    return {
        start: range.start,
        size: range.start === null ? 0 : range.end - range.start
    };
}

function emitBssInitialization(size, emitter) {
    emitter.instruction('LD I, __BSS_START', syntheticSpan);
    emitter.instruction('LD V0, 0', syntheticSpan);

    let remaining = size;
    while (remaining > 0) {
        const chunkSize = Math.min(remaining, 0xFF);
        const loopLabel = emitter.newLabel();
        emitter.instruction(`LD V1, ${chunkSize}`, syntheticSpan);
        emitter.label(loopLabel);
        emitter.instruction('LD [I], V0', syntheticSpan);
        emitter.instruction('ADD V1, 0xFF', syntheticSpan);
        emitter.instruction('SE V1, 0', syntheticSpan);
        emitter.instruction(`JP ${loopLabel}`, syntheticSpan);
        remaining -= chunkSize;
    }
}

function emitBlock(block, fn, emitter, functionLabels) {
    for (const statement of block.statements) {
        emitStatement(statement, fn, emitter, functionLabels);
    }
}

function emitStatement(statement, fn, emitter, functionLabels) {
    switch (statement.kind) {
        case 'Block':
            emitBlock(statement, fn, emitter, functionLabels);
            return;
        case 'VariableDeclaration':
            emitExpression(statement.initializer, fn, emitter, functionLabels);
            emitStoreLocal(statement, emitter);
            return;
        case 'ExpressionStatement':
            emitExpression(statement.expression, fn, emitter, functionLabels);
            return;
        case 'EmptyStatement':
            emitter.instruction('ADD V0, 0', statement);
            return;
        case 'ReturnStatement':
            if (statement.value) emitExpression(statement.value, fn, emitter, functionLabels);
            emitReturn(fn, emitter);
            return;
        case 'IfStatement': {
            const alternateLabel = emitter.newLabel();
            const endLabel = statement.alternate ? emitter.newLabel() : alternateLabel;
            emitExpression(statement.condition, fn, emitter, functionLabels);
            emitter.instruction('SNE V0, 0', statement.condition);
            emitter.instruction(`JP ${alternateLabel}`, statement.condition);
            emitBlock(statement.consequent, fn, emitter, functionLabels);
            if (statement.alternate) {
                emitter.instruction(`JP ${endLabel}`, statement);
                emitter.label(alternateLabel);
                emitBlock(statement.alternate, fn, emitter, functionLabels);
            }
            emitter.label(endLabel);
            return;
        }
        case 'WhileStatement': {
            const conditionLabel = emitter.newLabel();
            const endLabel = emitter.newLabel();
            emitter.label(conditionLabel);
            emitExpression(statement.condition, fn, emitter, functionLabels);
            emitter.instruction('SNE V0, 0', statement.condition);
            emitter.instruction(`JP ${endLabel}`, statement.condition);
            emitBlock(statement.body, fn, emitter, functionLabels);
            emitter.instruction(`JP ${conditionLabel}`, statement);
            emitter.label(endLabel);
            return;
        }
        default:
            throw languageError('LANG009', `Cannot generate statement "${statement.kind}".`, statement);
    }
}

function emitReturn(fn, emitter) {
    if (fn.name === 'main') {
        emitter.instruction('LEAVE', fn);
        emitter.instruction('JP __EXIT', fn);
    } else {
        emitter.instruction('LEAVE', fn);
        emitter.instruction('RET', fn);
    }
}

function emitExpression(expression, fn, emitter, functionLabels) {
    switch (expression.kind) {
        case 'NumberLiteral':
        case 'CharacterLiteral':
            {
                const bytes = encodeNumericBytes(expression.type, expression.value);
                const width = numericType(expression.type).bytes;
                for (let index = 0; index < width; index++) {
                    emitter.instruction(`LD V${index}, ${bytes[width - index - 1]}`, expression);
                }
            }
            return;
        case 'StringLiteral':
            emitStringLiteral(expression, emitter);
            return;
        case 'BooleanLiteral':
            emitter.instruction(`LD V0, ${expression.value ? 1 : 0}`, expression);
            return;
        case 'Identifier':
            if (expression.binding.kind === 'pointerParameter') {
                emitter.instruction(`LDX ${expression.binding.offset}`, expression);
                emitter.instruction('LD V1, V0', expression);
                emitter.instruction(`LDX ${expression.binding.offset + 1}`, expression);
                return;
            }
            emitLoadLocal(expression.binding, expression, emitter);
            return;
        case 'IndexExpression':
            emitExpression(expression.index, fn, emitter, functionLabels);
            emitArrayBoundsCheck(expression.index, expression.binding, emitter);
            emitArrayBase(expression.binding, expression, emitter);
            emitArrayIndexOffset(expression.index, expression.binding.elementWidth, expression, emitter);
            emitLoadArrayElement(expression.binding, expression, emitter);
            return;
        case 'Assignment':
            if (expression.left.kind === 'UnaryExpression' &&
                expression.left.operator === '*') {
                emitPointerAssignment(expression, fn, emitter, functionLabels);
            } else if (expression.left.kind === 'IndexExpression') {
                emitArrayAssignment(expression, fn, emitter, functionLabels);
            } else {
                emitExpression(expression.right, fn, emitter, functionLabels);
                emitStoreLocal(expression.left.binding, emitter, expression);
            }
            return;
        case 'CallExpression':
            if (expression.intrinsic === 'len') {
                if (expression.stringLiteralLength !== undefined) {
                    emitter.instruction(`LD V0, ${expression.stringLiteralLength & 0xFF}`, expression);
                    emitter.instruction(`LD V1, ${(expression.stringLiteralLength >> 8) & 0xFF}`, expression);
                } else {
                    emitArrayLength(
                        expression.stringBinding ?? expression.arguments[0].arrayBinding,
                        expression,
                        emitter
                    );
                }
                return;
            }
            if (expression.function.kind === 'BuiltinFunction') {
                if (expression.function.moduleName === 'disk') {
                    emitVfsCall(expression, emitter);
                } else if (expression.function.moduleName === 'screen') {
                    emitScreenCall(expression, emitter, functionLabels, fn);
                } else if (expression.function.moduleName === 'keypad') {
                    emitKeypadCall(expression, emitter, functionLabels, fn);
                } else if (expression.function.moduleName === 'timers') {
                    emitTimerCall(expression, emitter, functionLabels, fn);
                } else {
                    throw languageError('LANG009',
                        `No code generator exists for built-in module "${expression.function.moduleName}".`,
                        expression);
                }
                return;
            }
            for (let index = 0; index < expression.arguments.length; index++) {
                const argument = expression.arguments[index];
                const parameter = expression.function.parameters[index];
                if (parameter.isArray) {
                    emitArrayReferenceArgument(argument.arrayBinding, argument, emitter);
                } else if (parameter.type === 'string') {
                    emitStringReferenceArgument(argument, emitter, functionLabels, fn);
                } else {
                    emitExpression(argument, fn, emitter, functionLabels);
                    for (let byte = parameter.width - 1; byte >= 0; byte--) {
                        emitter.instruction(`PUSH V${byte}`, argument);
                    }
                }
            }
            emitter.instruction(`CALL ${functionLabels.get(expression.function.symbolName)}`, expression);
            for (const parameter of expression.function.parameters) {
                for (let byte = 0; byte < parameter.width; byte++) {
                    emitter.instruction('POP V8', expression);
                }
            }
            return;
        case 'UnaryExpression':
            if (expression.operator === '&') {
                emitArrayElementAddress(
                    expression.operand,
                    fn,
                    emitter,
                    functionLabels,
                    expression
                );
                return;
            }
            if (expression.operator === '*') {
                emitPointerTargetAddress(
                    expression.operand,
                    fn,
                    emitter,
                    functionLabels,
                    expression
                );
                emitLoadArrayElement({ type: expression.pointeeType }, expression, emitter);
                return;
            }
            emitExpression(expression.operand, fn, emitter, functionLabels);
            if (expression.operator === '!') {
                emitter.instruction('LD V1, V0', expression);
                emitter.instruction('LD V0, 1', expression);
                emitter.instruction('SE V1, 0', expression);
                emitter.instruction('LD V0, 0', expression);
            } else {
                emitter.instruction(
                    `NUM ${expression.operator === '-' ? 'NEG' : 'NOT'} ${expression.type}`,
                    expression);
            }
            return;
        case 'CastExpression': {
            const sourceWidth = numericType(expression.sourceType).bytes;
            emitExpression(expression.expression, fn, emitter, functionLabels);
            for (let index = 0; index < sourceWidth; index++) {
                emitter.instruction(`LD V${index + 4}, V${index}`, expression);
            }
            emitter.instruction(`CAST ${expression.sourceType} ${expression.targetType}`, expression);
            return;
        }
        case 'BinaryExpression':
            emitBinaryExpression(expression, fn, emitter, functionLabels);
            return;
        default:
            throw languageError('LANG009', `Cannot generate expression "${expression.kind}".`, expression);
    }
}

function emitStringLiteral(expression, emitter) {
    emitter.addressByte(expression.label, 'high', expression.span);
    emitter.instruction('LD V8, V0', expression);
    emitter.addressByte(expression.label, 'low', expression.span);
    emitter.instruction('LD V9, V0', expression);
    emitter.instruction(`LD VA, ${(expression.bytes.length >> 8) & 0xFF}`, expression);
    emitter.instruction(`LD VB, ${expression.bytes.length & 0xFF}`, expression);
    emitter.instruction('LD V0, V8', expression);
    emitter.instruction('LD V1, V9', expression);
    emitter.instruction('LD V2, VA', expression);
    emitter.instruction('LD V3, VB', expression);
}

function emitStringReferenceArgument(argument, emitter, functionLabels, fn) {
    emitExpression(argument, fn, emitter, functionLabels);
    for (let byte = 0; byte < 4; byte++) {
        emitter.instruction(`PUSH V${byte}`, argument);
    }
}

function emitPointerAssignment(expression, fn, emitter, functionLabels) {
    const pointer = expression.left.operand;
    const width = numericType(expression.left.pointeeType).bytes;
    const indexedTarget = pointer.kind === 'UnaryExpression' && pointer.operator === '&'
        ? pointer.operand
        : null;
    if (indexedTarget) {
        emitExpression(indexedTarget.index, fn, emitter, functionLabels);
        if (indexedTarget.index.type === 'u16') {
            emitter.instruction('PUSH V1', indexedTarget.index);
        }
        emitter.instruction('PUSH V0', indexedTarget.index);
    }

    emitExpression(expression.right, fn, emitter, functionLabels);
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD ${registerName(byte + 8)}, V${byte}`, expression.right);
    }
    if (indexedTarget) {
        emitter.instruction('POP V0', expression.left);
        if (indexedTarget.index.type === 'u16') {
            emitter.instruction('POP V1', expression.left);
        }
        emitArrayBoundsCheck(indexedTarget.index, indexedTarget.binding, emitter);
        emitArrayBase(indexedTarget.binding, expression.left, emitter);
        emitArrayIndexOffset(
            indexedTarget.index,
            indexedTarget.binding.elementWidth,
            expression.left,
            emitter
        );
    } else {
        emitPointerTargetAddress(pointer, fn, emitter, functionLabels, expression.left);
    }
    emitStoreArrayElement({ type: expression.left.pointeeType }, expression, emitter);
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD V${byte}, ${registerName(byte + 8)}`, expression);
    }
}

function emitArrayElementAddress(indexExpression, fn, emitter, functionLabels, span) {
    const binding = indexExpression.binding;
    emitExpression(indexExpression.index, fn, emitter, functionLabels);
    emitArrayBoundsCheck(indexExpression.index, binding, emitter);
    emitter.instruction('LD V2, V0', indexExpression.index);
    if (indexExpression.index.type === 'u16') {
        emitter.instruction('LD V3, V1', indexExpression.index);
    } else {
        emitter.instruction('LD V3, 0', indexExpression.index);
    }

    const shifts = Math.log2(binding.elementWidth);
    for (let shift = 0; shift < shifts; shift++) {
        emitter.instruction('SHL V2', span);
        emitter.instruction('LD V6, VF', span);
        emitter.instruction('SHL V3, V3', span);
        emitter.instruction('ADD V3, V6', span);
    }

    if (binding.kind === 'arrayParameter') {
        emitter.instruction(`LDX ${binding.offset}`, span);
        emitter.instruction('LD V4, V0', span);
        emitter.instruction(`LDX ${binding.offset + 1}`, span);
        emitter.instruction('LD V5, V0', span);
    } else {
        emitter.addressByte(binding.label, 'high', span);
        emitter.instruction('LD V4, V0', span);
        emitter.addressByte(binding.label, 'low', span);
        emitter.instruction('LD V5, V0', span);
    }

    emitter.instruction('ADD V5, V2', span);
    emitter.instruction('LD V6, VF', span);
    emitter.instruction('ADD V4, V3', span);
    emitter.instruction('ADD V4, V6', span);
    emitter.instruction('LD V0, V5', span);
    emitter.instruction('LD V1, V4', span);
}

function emitPointerTargetAddress(pointer, fn, emitter, functionLabels, span) {
    if (pointer.kind === 'UnaryExpression' && pointer.operator === '&') {
        const indexExpression = pointer.operand;
        const binding = indexExpression.binding;
        emitExpression(indexExpression.index, fn, emitter, functionLabels);
        emitArrayBoundsCheck(indexExpression.index, binding, emitter);
        emitArrayBase(binding, span, emitter);
        emitArrayIndexOffset(indexExpression.index, binding.elementWidth, span, emitter);
        return;
    }

    if (pointer.kind === 'Identifier' &&
        pointer.binding.kind === 'pointerParameter') {
        emitter.instruction(`LDI ${pointer.binding.offset}`, span);
        return;
    }

    throw languageError('LANG009', 'Unsupported pointer expression during code generation.', pointer);
}

function emitArrayAssignment(expression, fn, emitter, functionLabels) {
    const target = expression.left;
    emitExpression(target.index, fn, emitter, functionLabels);
    if (target.index.type === 'u16') emitter.instruction('PUSH V1', target.index);
    emitter.instruction('PUSH V0', target.index);
    emitExpression(expression.right, fn, emitter, functionLabels);
    const width = numericType(target.binding.type).bytes;
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD ${registerName(byte + 8)}, V${byte}`, expression.right);
    }
    emitter.instruction('POP V0', expression);
    if (target.index.type === 'u16') emitter.instruction('POP V1', expression);
    emitArrayBoundsCheck(target.index, target.binding, emitter);
    emitArrayBase(target.binding, expression, emitter);
    emitArrayIndexOffset(target.index, target.binding.elementWidth, expression, emitter);
    emitStoreArrayElement(target.binding, expression, emitter);
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD V${byte}, ${registerName(byte + 8)}`, expression);
    }
}

function emitArrayBoundsCheck(index, target, emitter) {
    if (index.type === 'u16') {
        emitU16ArrayBoundsCheck(index, target, emitter);
        return;
    }

    const hasRuntimeLength = target.kind === 'arrayParameter' || target.type === 'string';
    if (!hasRuntimeLength) {
        if (target.size > 0xFF || index.kind === 'NumberLiteral' ||
            index.kind === 'CharacterLiteral') return;

        emitU8BoundsCheck(index, target.size, emitter);
        return;
    }

    const lowLengthLabel = emitter.newLabel();
    const trapLabel = emitter.newLabel();
    const continueLabel = emitter.newLabel();
    emitter.instruction('PUSH V0', index);
    emitter.instruction(`LDX ${target.lengthOffset}`, index);
    emitter.instruction('SE V0, 0', index);
    emitter.instruction(`JP ${continueLabel}`, index);
    emitter.instruction(`JP ${lowLengthLabel}`, index);
    emitter.label(lowLengthLabel);
    emitter.instruction(`LDX ${target.lengthOffset + 1}`, index);
    emitter.instruction('LD V1, V0', index);
    emitter.instruction('PEAK V0', index);
    emitter.instruction('SUB V1, V0', index);
    emitter.instruction('SNE VF, 0', index);
    emitter.instruction(`JP ${trapLabel}`, index);
    emitter.instruction(`JP ${continueLabel}`, index);
    emitter.label(trapLabel);
    emitter.instruction('TRAP 9', index);
    emitter.label(continueLabel);
    emitter.instruction('POP V0', index);
}

function emitU8BoundsCheck(index, size, emitter) {
    const trapLabel = emitter.newLabel();
    const continueLabel = emitter.newLabel();
    emitter.instruction(`LD V1, ${size}`, index);
    emitter.instruction('SUB V1, V0', index);
    emitter.instruction('SNE VF, 0', index);
    emitter.instruction(`JP ${trapLabel}`, index);
    emitter.instruction(`JP ${continueLabel}`, index);
    emitter.label(trapLabel);
    emitter.instruction('TRAP 9', index);
    emitter.label(continueLabel);
}

function emitArrayBase(binding, span, emitter) {
    if (binding.kind === 'arrayParameter' || binding.type === 'string') {
        emitter.instruction(`LDI ${binding.offset}`, span);
    } else {
        emitter.instruction(`LD I, ${binding.label}`, span);
    }
}

function emitLoadLocal(binding, span, emitter) {
    const width = valueTypeWidth(binding.type);
    if (binding.type === 'string') {
        for (let byte = 0; byte < width; byte++) {
            emitter.instruction(`LDX ${binding.offset + byte}`, span);
            emitter.instruction(`LD ${registerName(byte + 8)}, V0`, span);
        }
        for (let byte = 0; byte < width; byte++) {
            emitter.instruction(`LD V${byte}, ${registerName(byte + 8)}`, span);
        }
        return;
    }

    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LDX ${binding.offset + byte}`, span);
        const register = width - byte - 1;
        if (register !== 0) emitter.instruction(`LD V${register}, V0`, span);
    }
}

function emitStoreLocal(binding, emitter, span = binding) {
    const width = valueTypeWidth(binding.type);
    if (binding.type === 'string') {
        for (let byte = 0; byte < width; byte++) {
            emitter.instruction(`LD ${registerName(byte + 8)}, V${byte}`, span);
        }
        for (let byte = 0; byte < width; byte++) {
            emitter.instruction(`LD V0, ${registerName(byte + 8)}`, span);
            emitter.instruction(`STX ${binding.offset + byte}`, span);
        }
        for (let byte = 0; byte < width; byte++) {
            emitter.instruction(`LD V${byte}, ${registerName(byte + 8)}`, span);
        }
        return;
    }

    if (width === 1) {
        emitter.instruction(`STX ${binding.offset}`, span);
        return;
    }

    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD ${registerName(byte + 8)}, V${byte}`, span);
    }
    for (let byte = 0; byte < width; byte++) {
        const register = registerName(8 + width - byte - 1);
        emitter.instruction(`LD V0, ${register}`, span);
        emitter.instruction(`STX ${binding.offset + byte}`, span);
    }
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD V${byte}, ${registerName(byte + 8)}`, span);
    }
}

function emitArrayLength(binding, span, emitter) {
    if (binding.kind === 'arrayParameter' || binding.type === 'string') {
        const lengthOffset = binding.type === 'string'
            ? binding.offset + 2
            : binding.lengthOffset;
        emitter.instruction(`LDX ${lengthOffset}`, span);
        emitter.instruction('LD V1, V0', span);
        emitter.instruction(`LDX ${lengthOffset + 1}`, span);
    } else {
        emitter.instruction(`LD V0, ${binding.size & 0xFF}`, span);
        emitter.instruction(`LD V1, ${(binding.size >> 8) & 0xFF}`, span);
    }
}

function emitU16ArrayBoundsCheck(index, target, emitter) {
    const trapLabel = emitter.newLabel();
    const continueLabel = emitter.newLabel();

    emitter.instruction('LD V2, V0', index);
    emitter.instruction('LD V3, V1', index);
    emitArrayLength(target, index, emitter);
    emitU16Comparison('<', index, emitter, {
        leftLow: 'V2',
        leftHigh: 'V3',
        rightLow: 'V0',
        rightHigh: 'V1'
    });
    emitter.instruction('SNE V0, 0', index);
    emitter.instruction(`JP ${trapLabel}`, index);
    emitter.instruction(`JP ${continueLabel}`, index);
    emitter.label(trapLabel);
    emitter.instruction('TRAP 9', index);
    emitter.label(continueLabel);
    emitter.instruction('LD V0, V2', index);
    emitter.instruction('LD V1, V3', index);
}

function emitArrayIndexOffset(index, elementWidth, span, emitter) {
    const shifts = Math.log2(elementWidth);
    if (shifts > 0) {
        if (index.type !== 'u16') emitter.instruction('LD V1, 0', span);
        for (let shift = 0; shift < shifts; shift++) {
            emitter.instruction('SHL V0', span);
            emitter.instruction('LD V6, VF', span);
            emitter.instruction('SHL V1, V1', span);
            emitter.instruction('ADD V1, V6', span);
        }
    }

    emitter.instruction('ADD I, V0', span);
    if (index.type !== 'u16') return;

    const loopLabel = emitter.newLabel();
    const endLabel = emitter.newLabel();
    emitter.instruction('LD V4, 255', span);
    emitter.instruction('LD V5, 1', span);
    emitter.instruction('LD V6, V1', span);
    emitter.label(loopLabel);
    emitter.instruction('SNE V6, 0', span);
    emitter.instruction(`JP ${endLabel}`, span);
    emitter.instruction('ADD I, V4', span);
    emitter.instruction('ADD I, V5', span);
    emitter.instruction('ADD V6, 255', span);
    emitter.instruction(`JP ${loopLabel}`, span);
    emitter.label(endLabel);
}

function emitLoadArrayElement(binding, span, emitter) {
    const width = binding.type === 'string' ? 1 : numericType(binding.type).bytes;
    for (let byte = 0; byte < width; byte++) {
        const register = width - byte - 1;
        emitter.instruction('LD V0, [I]', span);
        if (register !== 0) emitter.instruction(`LD V${register}, V0`, span);
    }
}

function emitStoreArrayElement(binding, span, emitter) {
    const width = numericType(binding.type).bytes;
    for (let byte = 0; byte < width; byte++) {
        const register = registerName(8 + width - byte - 1);
        emitter.instruction(`LD V0, ${register}`, span);
        emitter.instruction('LD [I], V0', span);
    }
}

function registerName(index) {
    return `V${index.toString(16).toUpperCase()}`;
}

function emitArrayReferenceArgument(binding, span, emitter) {
    if (binding.kind === 'arrayParameter') {
        for (let offset = 0; offset < 4; offset++) {
            emitter.instruction(`LDX ${binding.offset + offset}`, span);
            emitter.instruction('PUSH V0', span);
        }
        return;
    }

    emitter.addressByte(binding.label, 'high', span);
    emitter.instruction('PUSH V0', span);
    emitter.addressByte(binding.label, 'low', span);
    emitter.instruction('PUSH V0', span);
    emitter.instruction(`LD V0, ${(binding.size >> 8) & 0xFF}`, span);
    emitter.instruction('PUSH V0', span);
    emitter.instruction(`LD V0, ${binding.size & 0xFF}`, span);
    emitter.instruction('PUSH V0', span);
}

function emitVfsCall(expression, emitter) {
    const builtin = expression.function;
    const bindings = expression.arguments.map(({ arrayBinding }) => arrayBinding);
    const invalidLabel = emitter.newLabel();
    const endLabel = emitter.newLabel();

    for (let index = 0; index < builtin.parameters.length; index++) {
        const parameter = builtin.parameters[index];
        if (parameter.minLength !== undefined || parameter.maxLength !== undefined) {
            emitArrayLengthGuard(
                bindings[index],
                parameter,
                invalidLabel,
                emitter,
                expression
            );
        }
    }

    if (builtin.resultParameter !== undefined) {
        const outputBinding = bindings[builtin.resultParameter];
        for (let index = 0; index < bindings.length; index++) {
            if (index !== builtin.resultParameter) {
                emitRejectAliasedArray(
                    outputBinding,
                    bindings[index],
                    invalidLabel,
                    emitter,
                    expression
                );
            }
        }
    }

    emitStoreRequestArrayField(0, bindings[0], 'address-high', expression, emitter);
    emitStoreRequestArrayField(1, bindings[0], 'address-low', expression, emitter);
    emitStoreRequestArrayField(2, bindings[0], 'length-low', expression, emitter);
    if (builtin.bufferParameter !== undefined) {
        const bufferBinding = bindings[builtin.bufferParameter];
        emitStoreRequestArrayField(3, bufferBinding, 'address-high', expression, emitter);
        emitStoreRequestArrayField(4, bufferBinding, 'address-low', expression, emitter);
        emitStoreRequestArrayField(5, bufferBinding, 'length-high', expression, emitter);
        emitStoreRequestArrayField(6, bufferBinding, 'length-low', expression, emitter);
    }

    emitter.instruction('LD I, __VFS_REQUEST', expression);
    emitter.instruction(`SYS ${builtin.operation}`, expression);
    if (builtin.resultParameter !== undefined) {
        emitCopyVfsResult(
            bindings[builtin.resultParameter],
            expression,
            emitter
        );
    }
    emitter.instruction(`JP ${endLabel}`, expression);
    emitter.label(invalidLabel);
    emitter.instruction('LD V0, 2', expression);
    emitter.label(endLabel);
}

function emitScreenCall(expression, emitter, functionLabels, fn) {
    const builtin = expression.function;
    if (builtin.name === 'clear') {
        emitter.instruction('CLS', expression);
        return;
    }

    const scalarArguments = expression.arguments
        .map((argument, index) => ({ argument, index }))
        .filter(({ index }) => !builtin.parameters[index].isArray);
    for (const { argument } of scalarArguments) {
        emitExpression(argument, fn, emitter, functionLabels);
        emitter.instruction('PUSH V0', argument);
    }

    const registers = ['V8', 'V9', 'VA'];
    for (let index = scalarArguments.length - 1; index >= 0; index--) {
        emitter.instruction(`POP ${registers[index]}`, expression);
    }

    if (builtin.name === 'draw_hex_digit') {
        emitter.instruction('LD V0, V8', expression);
        emitter.instruction('LD V1, V9', expression);
        emitter.instruction('LD F, VA', expression);
        emitter.instruction('DRW V0, V1, 5', expression);
        emitter.instruction('LD V0, VF', expression);
        return;
    }

    if (builtin.name !== 'draw_sprite') {
        throw languageError('LANG009', `Unknown screen operation "${builtin.name}".`, expression);
    }

    const sprite = expression.arguments[2].arrayBinding;
    const heightRegister = registers[2];
    emitScreenSpriteLengthCheck(sprite, heightRegister, expression, emitter);
    emitArrayBase(sprite, expression, emitter);

    const endLabel = emitter.newLabel();
    const heightLabels = Array.from({ length: 16 }, () => emitter.newLabel());
    for (let height = 1; height <= 15; height++) {
        emitter.instruction(`SNE ${heightRegister}, ${height}`, expression);
        emitter.instruction(`JP ${heightLabels[height]}`, expression);
    }
    emitter.instruction('LD V0, 0', expression);
    emitter.instruction(`JP ${endLabel}`, expression);

    for (let height = 1; height <= 15; height++) {
        emitter.label(heightLabels[height]);
        emitter.instruction('LD V0, V8', expression);
        emitter.instruction('LD V1, V9', expression);
        emitter.instruction(`DRW V0, V1, ${height}`, expression);
        emitter.instruction('LD V0, VF', expression);
        emitter.instruction(`JP ${endLabel}`, expression);
    }
    emitter.label(endLabel);
}

function emitKeypadCall(expression, emitter, functionLabels, fn) {
    if (expression.function.name === 'wait_for_key') {
        emitter.instruction('LD V0, K', expression);
        return;
    }

    if (expression.function.name !== 'is_pressed') {
        throw languageError('LANG009',
            `Unknown keypad operation "${expression.function.name}".`, expression);
    }

    emitExpression(expression.arguments[0], fn, emitter, functionLabels);
    const notPressedLabel = emitter.newLabel();
    emitter.instruction('LD V1, 0', expression);
    emitter.instruction('SKP V0', expression);
    emitter.instruction(`JP ${notPressedLabel}`, expression);
    emitter.instruction('LD V1, 1', expression);
    emitter.label(notPressedLabel);
    emitter.instruction('LD V0, V1', expression);
}

function emitTimerCall(expression, emitter, functionLabels, fn) {
    switch (expression.function.name) {
        case 'get_delay':
            emitter.instruction('LD V0, DT', expression);
            return;
        case 'set_delay':
        case 'set_sound':
            emitExpression(expression.arguments[0], fn, emitter, functionLabels);
            emitter.instruction(
                `LD ${expression.function.name === 'set_delay' ? 'DT' : 'ST'}, V0`,
                expression
            );
            return;
        default:
            throw languageError('LANG009',
                `Unknown timer operation "${expression.function.name}".`, expression);
    }
}

function emitScreenSpriteLengthCheck(binding, heightRegister, span, emitter) {
    const checkLowLabel = emitter.newLabel();
    const checkGreaterLabel = emitter.newLabel();
    const invalidLabel = emitter.newLabel();
    const validLabel = emitter.newLabel();

    emitArrayLength(binding, span, emitter);
    emitter.instruction('SNE V1, 0', span);
    emitter.instruction(`JP ${checkLowLabel}`, span);
    emitter.instruction(`JP ${validLabel}`, span);
    emitter.label(checkLowLabel);
    emitter.instruction(`LD V2, ${heightRegister}`, span);
    emitter.instruction('SE V0, V2', span);
    emitter.instruction(`JP ${checkGreaterLabel}`, span);
    emitter.instruction(`JP ${validLabel}`, span);
    emitter.label(checkGreaterLabel);
    emitter.instruction('SUB V0, V2', span);
    emitter.instruction('SNE VF, 0', span);
    emitter.instruction(`JP ${invalidLabel}`, span);
    emitter.instruction(`JP ${validLabel}`, span);
    emitter.label(invalidLabel);
    emitter.instruction('TRAP 9', span);
    emitter.label(validLabel);
}

function emitArrayLengthGuard(binding, parameter, invalidLabel, emitter, span) {
    if (binding.kind !== 'arrayParameter') return;

    const validLengthLabel = emitter.newLabel();
    if (parameter.maxLength !== undefined) {
        emitter.instruction(`LDX ${binding.lengthOffset}`, span);
        emitter.instruction('SE V0, 0', span);
        emitter.instruction(`JP ${invalidLabel}`, span);
        emitter.instruction(`LDX ${binding.lengthOffset + 1}`, span);
        emitter.instruction(`LD V1, ${parameter.maxLength}`, span);
        emitter.instruction('SUB V0, V1', span);
        emitter.instruction('SE VF, 0', span);
        emitter.instruction(`JP ${invalidLabel}`, span);
        return;
    }

    emitter.instruction(`LDX ${binding.lengthOffset}`, span);
    emitter.instruction('SE V0, 0', span);
    emitter.instruction(`JP ${validLengthLabel}`, span);
    emitter.instruction(`LDX ${binding.lengthOffset + 1}`, span);
    emitter.instruction(`LD V1, ${parameter.minLength}`, span);
    emitter.instruction('SUB V1, V0', span);
    emitter.instruction('SE VF, 0', span);
    emitter.instruction(`JP ${invalidLabel}`, span);
    emitter.label(validLengthLabel);
}

function emitRejectAliasedArray(first, second, invalidLabel, emitter, span) {
    const compareLowLabel = emitter.newLabel();
    const differentLabel = emitter.newLabel();
    emitLoadArrayAddressByte(first, 'high', 'V1', span, emitter);
    emitLoadArrayAddressByte(second, 'high', 'V0', span, emitter);
    emitter.instruction('SNE V0, V1', span);
    emitter.instruction(`JP ${compareLowLabel}`, span);
    emitter.instruction(`JP ${differentLabel}`, span);
    emitter.label(compareLowLabel);
    emitLoadArrayAddressByte(first, 'low', 'V1', span, emitter);
    emitLoadArrayAddressByte(second, 'low', 'V0', span, emitter);
    emitter.instruction('SNE V0, V1', span);
    emitter.instruction(`JP ${invalidLabel}`, span);
    emitter.instruction(`JP ${differentLabel}`, span);
    emitter.label(differentLabel);
}

function emitLoadArrayAddressByte(binding, part, register, span, emitter) {
    if (binding.kind === 'arrayParameter') {
        const offset = binding.offset + (part === 'low' ? 1 : 0);
        emitter.instruction(`LDX ${offset}`, span);
        if (register !== 'V0') emitter.instruction(`LD ${register}, V0`, span);
    } else {
        emitter.addressByte(binding.label, part, span);
        if (register !== 'V0') emitter.instruction(`LD ${register}, V0`, span);
    }
}

function emitStoreRequestArrayField(offset, binding, field, span, emitter) {
    emitter.instruction('LD I, __VFS_REQUEST', span);
    if (offset > 0) {
        emitter.instruction(`LD V1, ${offset}`, span);
        emitter.instruction('ADD I, V1', span);
    }

    if (field.startsWith('address-')) {
        emitLoadArrayAddressByte(binding, field.slice(8), 'V0', span, emitter);
    } else if (binding.kind === 'arrayParameter') {
        const lengthOffset = binding.lengthOffset + (field === 'length-low' ? 1 : 0);
        emitter.instruction(`LDX ${lengthOffset}`, span);
    } else {
        const value = field === 'length-high'
            ? binding.size >> 8
            : binding.size & 0xFF;
        emitter.instruction(`LD V0, ${value}`, span);
    }
    emitter.instruction('LD [I], V0', span);
}

function emitCopyVfsResult(binding, span, emitter) {
    emitter.instruction('LD V5, V0', span);
    emitter.instruction('LD I, __VFS_REQUEST', span);
    emitter.instruction('LD V0, 7', span);
    emitter.instruction('ADD I, V0', span);
    for (let index = 1; index <= 4; index++) {
        emitter.instruction('LD V0, [I]', span);
        emitter.instruction(`LD V${index}, V0`, span);
    }

    emitArrayBase(binding, span, emitter);
    for (let index = 1; index <= 4; index++) {
        emitter.instruction(`LD V0, V${index}`, span);
        emitter.instruction('LD [I], V0', span);
    }
    emitter.instruction('LD V0, V5', span);
}

function emitBinaryExpression(expression, fn, emitter, functionLabels) {
    const { operator } = expression;
    if (operator === '&&') {
        const falseLabel = emitter.newLabel();
        const endLabel = emitter.newLabel();
        emitExpression(expression.left, fn, emitter, functionLabels);
        emitter.instruction('SNE V0, 0', expression.left);
        emitter.instruction(`JP ${falseLabel}`, expression.left);
        emitExpression(expression.right, fn, emitter, functionLabels);
        emitter.instruction(`JP ${endLabel}`, expression);
        emitter.label(falseLabel);
        emitter.instruction('LD V0, 0', expression);
        emitter.label(endLabel);
        return;
    }

    if (operator === '||') {
        const trueLabel = emitter.newLabel();
        const endLabel = emitter.newLabel();
        emitExpression(expression.left, fn, emitter, functionLabels);
        emitter.instruction('SE V0, 0', expression.left);
        emitter.instruction(`JP ${trueLabel}`, expression.left);
        emitExpression(expression.right, fn, emitter, functionLabels);
        emitter.instruction(`JP ${endLabel}`, expression);
        emitter.label(trueLabel);
        emitter.instruction('LD V0, 1', expression);
        emitter.label(endLabel);
        return;
    }

    const type = expression.operandType ?? expression.type;
    if (type === 'bool') {
        emitExpression(expression.left, fn, emitter, functionLabels);
        emitter.instruction('PUSH V0', expression.left);
        emitExpression(expression.right, fn, emitter, functionLabels);
        emitter.instruction('POP V1', expression);
        emitEquality(operator, expression, emitter);
        return;
    }

    const width = numericType(type).bytes;
    emitExpression(expression.left, fn, emitter, functionLabels);
    for (let byte = width - 1; byte >= 0; byte--) {
        emitter.instruction(`PUSH V${byte}`, expression.left);
    }
    emitExpression(expression.right, fn, emitter, functionLabels);
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`LD V${byte + 4}, V${byte}`, expression.right);
    }
    for (let byte = 0; byte < width; byte++) {
        emitter.instruction(`POP V${byte}`, expression);
    }
    const operation = {
        '+': 'ADD',
        '-': 'SUB',
        '*': 'MUL',
        '/': 'DIV',
        '%': 'REM',
        '&': 'AND',
        '|': 'OR',
        '^': 'XOR',
        '<<': 'SHL',
        '>>': 'SHR',
        '<': 'LT',
        '>': 'GT',
        '<=': 'LE',
        '>=': 'GE',
        '==': 'EQ',
        '!=': 'NE'
    }[operator];
    if (!operation) {
        throw languageError('LANG009', `Cannot generate operator "${operator}".`, expression);
    }
    emitter.instruction(`NUM ${operation} ${type}`, expression);
}

function emitU16Comparison(operator, span, emitter, registers = {}) {
    const leftLow = registers.leftLow ?? 'V0';
    const leftHigh = registers.leftHigh ?? 'V1';
    const rightLow = registers.rightLow ?? 'V2';
    const rightHigh = registers.rightHigh ?? 'V3';
    const lessLabel = emitter.newLabel();
    const equalLabel = emitter.newLabel();
    const greaterLabel = emitter.newLabel();
    const highEqualLabel = emitter.newLabel();
    const endLabel = emitter.newLabel();

    emitter.instruction(`SNE ${leftHigh}, ${rightHigh}`, span);
    emitter.instruction(`JP ${highEqualLabel}`, span);
    emitter.instruction(`LD V4, ${leftHigh}`, span);
    emitter.instruction(`LD V5, ${rightHigh}`, span);
    emitter.instruction('SUBN V4, V5', span);
    emitter.instruction('SNE VF, 0', span);
    emitter.instruction(`JP ${greaterLabel}`, span);
    emitter.instruction(`JP ${lessLabel}`, span);

    emitter.label(highEqualLabel);
    emitter.instruction(`SNE ${leftLow}, ${rightLow}`, span);
    emitter.instruction(`JP ${equalLabel}`, span);
    emitter.instruction(`LD V4, ${leftLow}`, span);
    emitter.instruction(`LD V5, ${rightLow}`, span);
    emitter.instruction('SUBN V4, V5', span);
    emitter.instruction('SNE VF, 0', span);
    emitter.instruction(`JP ${greaterLabel}`, span);
    emitter.instruction(`JP ${lessLabel}`, span);

    const resultFor = (comparison) => {
        switch (operator) {
            case '<': return comparison === 'less';
            case '>': return comparison === 'greater';
            case '<=': return comparison !== 'greater';
            case '>=': return comparison !== 'less';
            case '==': return comparison === 'equal';
            case '!=': return comparison !== 'equal';
            default: return false;
        }
    };

    for (const [label, comparison] of [
        [lessLabel, 'less'],
        [equalLabel, 'equal'],
        [greaterLabel, 'greater']
    ]) {
        emitter.label(label);
        emitter.instruction(`LD V0, ${resultFor(comparison) ? 1 : 0}`, span);
        emitter.instruction(`JP ${endLabel}`, span);
    }
    emitter.label(endLabel);
}

function emitEquality(operator, expression, emitter) {
    const endLabel = emitter.newLabel();
    emitter.instruction('LD V2, 0', expression);
    emitter.instruction(`${operator === '==' ? 'SE' : 'SNE'} V1, V0`, expression);
    emitter.instruction(`JP ${endLabel}`, expression);
    emitter.instruction('LD V2, 1', expression);
    emitter.label(endLabel);
    emitter.instruction('LD V0, V2', expression);
}
