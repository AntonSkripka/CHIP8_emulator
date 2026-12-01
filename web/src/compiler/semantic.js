import { languageError } from './errors.js';
import { createBuiltinModules } from './stdlib.js';
import {
    encodeNumericBytes,
    isNumericType,
    numericRawValue,
    numericType,
    numericValueFits
} from '../numeric_types.js';
import {
    isPointerType,
    pointerPointeeType,
    pointerType,
    valueTypeWidth
} from './types.js';

const RESERVED_IDENTIFIERS = new Set([
    'fn', 'u4', 'i4', 'u8', 'i8', 'u16', 'i16', 'u32', 'i32', 'bool', 'as',
    'if', 'else', 'while', 'return', 'true', 'false', 'len',
    'data', 'rodata', 'bss', 'mut', 'pub', 'string',
    '__entry', '__start', '__exit', '__bss_start'
]);

export function analyzeProgram(program) {
    const builtinModules = createBuiltinModules();
    const functionMaps = new Map();
    const dataSymbolMaps = new Map();
    const units = [program.rootUnit, ...program.modules.values()];
    for (const unit of units) {
        functionMaps.set(unit.moduleName, new Map());
        dataSymbolMaps.set(unit.moduleName, new Map());
    }

    for (const fn of program.functions) {
        if (RESERVED_IDENTIFIERS.has(fn.name)) {
            throw languageError('LANG001', `"${fn.name}" is a reserved keyword.`, fn);
        }
        if (fn.name === 'main' && fn.moduleName !== null) {
            throw languageError('LANG006', 'Imported modules cannot define the entry-point function "main".', fn);
        }
        const functions = functionMaps.get(fn.moduleName);
        const dataSymbols = dataSymbolMaps.get(fn.moduleName);
        if (functions.has(fn.name) || dataSymbols.has(fn.name)) {
            throw languageError('LANG006', `Function "${fn.name}" is already defined.`, fn);
        }
        functions.set(fn.name, fn);
    }

    for (const declaration of program.dataDeclarations) {
        if (RESERVED_IDENTIFIERS.has(declaration.name)) {
            throw languageError('LANG001', `"${declaration.name}" is a reserved keyword.`, declaration.nameSpan);
        }
        if (declaration.exported && declaration.section !== 'rodata') {
            throw languageError('LANG009', 'Only read-only data can be exported from a module.', declaration);
        }
        const functions = functionMaps.get(declaration.moduleName);
        const dataSymbols = dataSymbolMaps.get(declaration.moduleName);
        if (functions.has(declaration.name) || dataSymbols.has(declaration.name)) {
            throw languageError('LANG006', `Data symbol "${declaration.name}" is already defined.`, declaration.nameSpan);
        }
        const element = numericType(declaration.type);
        declaration.elementWidth = element.bytes;
        declaration.byteSize = declaration.size * element.bytes;
        if (declaration.size < 1 || declaration.byteSize > 0xE00) {
            throw languageError('LANG010',
                'Static data objects must occupy between 1 and 3584 bytes.', declaration.sizeSpan);
        }
        if (declaration.section === 'bss') {
            if (declaration.values !== null) {
                throw languageError('LANG002', 'BSS objects cannot have an initializer.', declaration);
            }
        } else {
            if (declaration.values.length !== declaration.size) {
                throw languageError('LANG002',
                    `Object "${declaration.name}" declares ${declaration.size} element(s), but has ${declaration.values.length} initializer(s).`,
                    declaration);
            }
            declaration.byteValues = [];
            for (const value of declaration.values) {
                if (!numericValueFits(declaration.type, value.value)) {
                    const { min, max } = element;
                    throw languageError('LANG002',
                        `Static ${declaration.type} values must be in the range ${min}..${max}.`, value);
                }
                declaration.byteValues.push(...encodeNumericBytes(declaration.type, value.value));
            }
        }
        dataSymbols.set(declaration.name, declaration);
    }

    const exportSymbolMaps = new Map(
        [...builtinModules].map(([moduleName, functions]) => [
            moduleName,
            new Map([...functions].map(([name, symbol]) => [name, { kind: 'function', symbol }]))
        ])
    );
    for (const [moduleName, functions] of functionMaps) {
        if (moduleName !== null) {
            const exports = new Map(
                [...functions]
                    .filter(([, fn]) => fn.exported)
                    .map(([name, symbol]) => [name, { kind: 'function', symbol }])
            );
            for (const [name, symbol] of dataSymbolMaps.get(moduleName)) {
                if (symbol.exported) exports.set(name, { kind: 'data', symbol });
            }
            exportSymbolMaps.set(moduleName, exports);
        }
    }

    for (const unit of units) {
        for (const [moduleName, imported] of unit.imports) {
            const exportedSymbols = exportSymbolMaps.get(moduleName);
            if (imported.all) continue;
            for (const name of imported.names) {
                if (!exportedSymbols?.has(name)) {
                    throw languageError('LANG003',
                        `Module "${moduleName}" does not export "${name}".`,
                        imported.span);
                }
            }
        }
    }

    const main = functionMaps.get(null).get('main');
    if (!main) {
        const rootProgram = program.rootUnit.program;
        const lastRootDeclaration = rootProgram.functions.at(-1) ??
            rootProgram.dataDeclarations.at(-1) ??
            rootProgram.imports.at(-1)?.span ??
            { line: 1, column: 1, ...(program.rootUnit.fileName ? { fileName: program.rootUnit.fileName } : {}) };
        throw languageError('LANG005',
            'The required function "fn u8 main()" is missing.',
            lastRootDeclaration);
    }
    if (main.returnType !== 'u8' || main.parameters.length !== 0) {
        throw languageError('LANG002', '"main" must have signature "fn u8 main()".', main);
    }

    const callGraph = new Map();
    for (const fn of program.functions) {
        const functions = new Map();
        for (const [name, target] of functionMaps.get(fn.moduleName)) {
            functions.set(name, target);
        }
        for (const [moduleName, imported] of fn.imports) {
            const exportedSymbols = exportSymbolMaps.get(moduleName);
            const names = imported.all ? exportedSymbols.keys() : imported.names;
            for (const name of names) {
                const exported = exportedSymbols.get(name);
                if (exported.kind === 'function') {
                    functions.set(`${moduleName}.${name}`, exported.symbol);
                }
            }
        }

        const argumentBytes = fn.parameters.reduce((total, parameter) =>
            total + (parameter.isArray ? 4 : parameter.isPointer ? 2 : valueTypeWidth(parameter.type)), 0);
        if (argumentBytes > 126) {
            throw languageError('LANG009', 'Function arguments may occupy at most 126 stack bytes in the MVP ABI.', fn);
        }
        const scopes = [new Map()];
        fn.localCount = 0;
        fn.callSites = [];
        fn.dataSymbols = new Map(dataSymbolMaps.get(fn.moduleName));
        for (const [moduleName, imported] of fn.imports) {
            const exportedSymbols = exportSymbolMaps.get(moduleName);
            const names = imported.all ? exportedSymbols.keys() : imported.names;
            for (const name of names) {
                const exported = exportedSymbols.get(name);
                if (exported.kind === 'data') {
                    fn.dataSymbols.set(`${moduleName}.${name}`, exported.symbol);
                }
            }
        }
        let parameterOffset = -2 - argumentBytes;
        for (const parameter of fn.parameters) {
            if (RESERVED_IDENTIFIERS.has(parameter.name)) {
                throw languageError('LANG001', `"${parameter.name}" is a reserved keyword.`, parameter);
            }
            if (scopes[0].has(parameter.name)) {
                throw languageError('LANG006', `Identifier "${parameter.name}" is already defined in this scope.`, parameter);
            }
            parameter.kind = parameter.isArray
                ? 'arrayParameter'
                : parameter.isPointer
                    ? 'pointerParameter'
                    : parameter.type === 'string' ? 'stringParameter' : 'scalarParameter';
            parameter.width = parameter.isArray
                ? 4
                : parameter.isPointer ? 2 : valueTypeWidth(parameter.type);
            parameter.elementWidth = parameter.isArray || parameter.isPointer
                ? numericType(parameter.type).bytes
                : parameter.type === 'string' ? 1 : null;
            if (parameter.isPointer) parameter.pointerOrigin = parameter;
            parameter.offset = parameterOffset;
            if (parameter.isArray || parameter.type === 'string') {
                parameter.lengthOffset = parameterOffset + 2;
            }
            parameterOffset += parameter.width;
            scopes[0].set(parameter.name, parameter);
        }
        analyzeBlock(fn.body, fn, functions, scopes, true);
        if (fn.returnType !== 'void' && !alwaysReturns(fn.body)) {
            throw languageError('LANG008',
                `Function "${fn.name}" must return a ${fn.returnType} value on every path.`,
                fn);
        }
        callGraph.set(fn.symbolName, fn.callSites);
    }

    rejectRecursion(program.functions, callGraph);
    const functions = new Map();
    for (const [moduleName, exports] of builtinModules) {
        for (const [name, fn] of exports) functions.set(`${moduleName}.${name}`, fn);
    }
    for (const fn of program.functions) functions.set(fn.symbolName, fn);
    return { functions, dataSymbols: dataSymbolMaps.get(null), main };
}

function analyzeBlock(block, fn, functions, scopes, reuseScope = false) {
    if (!reuseScope) scopes.push(new Map());
    for (const statement of block.statements) {
        analyzeStatement(statement, fn, functions, scopes);
    }
    if (!reuseScope) scopes.pop();
}

function analyzeStatement(statement, fn, functions, scopes) {
    switch (statement.kind) {
        case 'Block':
            analyzeBlock(statement, fn, functions, scopes);
            return;
        case 'VariableDeclaration': {
            if (RESERVED_IDENTIFIERS.has(statement.name)) {
                throw languageError('LANG001', `"${statement.name}" is a reserved keyword.`, statement);
            }
            const currentScope = scopes.at(-1);
            if (currentScope.has(statement.name)) {
                throw languageError('LANG006', `Identifier "${statement.name}" is already defined in this scope.`, statement);
            }
            const initializerType = analyzeExpression(
                statement.initializer,
                fn,
                functions,
                scopes,
                statement.type);
            requireType(initializerType, statement.type, statement.initializer, 'Variable initializer');
            statement.width = valueTypeWidth(statement.type);
            fn.localCount += statement.width;
            statement.offset = fn.localCount - statement.width + 1;
            if (statement.type === 'string') {
                statement.lengthOffset = statement.offset + 2;
                statement.elementWidth = 1;
            }
            if (fn.localCount > 127) {
                throw languageError('LANG009', 'A function may allocate at most 127 local bytes in the MVP ABI.', statement);
            }
            currentScope.set(statement.name, statement);
            return;
        }
        case 'IfStatement':
            requireType(analyzeExpression(statement.condition, fn, functions, scopes), 'bool', statement.condition, 'if condition');
            analyzeBlock(statement.consequent, fn, functions, scopes);
            if (statement.alternate) analyzeBlock(statement.alternate, fn, functions, scopes);
            return;
        case 'WhileStatement':
            requireType(analyzeExpression(statement.condition, fn, functions, scopes), 'bool', statement.condition, 'while condition');
            analyzeBlock(statement.body, fn, functions, scopes);
            return;
        case 'ReturnStatement':
            if (fn.returnType === 'void' && statement.value) {
                throw languageError('LANG002', `Void function "${fn.name}" cannot return a value.`, statement);
            }
            if (fn.returnType !== 'void' && !statement.value) {
                throw languageError('LANG002', `Function "${fn.name}" must return a ${fn.returnType} value.`, statement);
            }
            if (statement.value) {
                requireType(analyzeExpression(statement.value, fn, functions, scopes, fn.returnType),
                    fn.returnType, statement.value, 'return value');
            }
            return;
        case 'ExpressionStatement': {
            const type = analyzeExpression(statement.expression, fn, functions, scopes);
            if (statement.expression.kind !== 'CallExpression' && statement.expression.kind !== 'Assignment') {
                throw languageError('LANG002', `A ${type} expression cannot be used as a statement.`, statement);
            }
            return;
        }
        case 'EmptyStatement':
            return;
        default:
            throw languageError('LANG009', `Unsupported statement "${statement.kind}".`, statement);
    }
}

function analyzeExpression(
    expression,
    fn,
    functions,
    scopes,
    expectedType = null,
    allowSignedMinimumMagnitude = false
) {
    switch (expression.kind) {
        case 'NumberLiteral': {
            expression.type = isNumericType(expectedType)
                ? expectedType
                : defaultLiteralType(expression.value);
            const info = numericType(expression.type);
            const isMinimumMagnitude = allowSignedMinimumMagnitude &&
                info.signed && expression.value === info.modulus / 2;
            if (!numericValueFits(expression.type, expression.value) && !isMinimumMagnitude) {
                throw languageError('LANG002',
                    `${expression.type} integer literals must be in the range ${info.min}..${info.max}.`,
                    expression);
            }
            return expression.type;
        }
        case 'CharacterLiteral':
            expression.type = 'u8';
            return expression.type;
        case 'StringLiteral':
            expression.type = 'string';
            return expression.type;
        case 'BooleanLiteral':
            expression.type = 'bool';
            return expression.type;
        case 'Identifier': {
            const variable = resolveVariable(scopes, expression.name);
            if (variable?.kind === 'arrayParameter') {
                throw languageError('LANG002',
                    `Array parameter "${expression.name}" must be indexed or passed to another array parameter.`,
                    expression);
            }
            if (!variable && fn.dataSymbols.has(expression.name)) {
                throw languageError('LANG009',
                    `Static data symbol "${expression.name}" cannot be read in the current language version.`,
                    expression);
            }
            if (!variable) throw languageError('LANG003', `Variable "${expression.name}" is not defined in this scope.`, expression);
            expression.binding = variable;
            expression.type = variable.kind === 'pointerParameter'
                ? pointerType(variable.type)
                : variable.type;
            return expression.type;
        }
        case 'IndexExpression': {
            const variable = resolveVariable(scopes, expression.name);
            const target = variable ?? fn.dataSymbols.get(expression.name);
            if (!target) {
                throw languageError('LANG003', `Static data object "${expression.name}" is not defined.`, expression);
            }
            const isString = target.type === 'string' &&
                ['stringParameter', 'VariableDeclaration'].includes(target.kind);
            if (variable && variable.kind !== 'arrayParameter' && !isString) {
                throw languageError('LANG002', `Local variable "${expression.name}" is not an array.`, expression);
            }
            if (isString && fn.moduleName !== 'string') {
                throw languageError('LANG009',
                    'String values cannot be indexed; use the string library operations.',
                    expression);
            }
            requireArrayIndexType(
                analyzeExpression(expression.index, fn, functions, scopes),
                expression.index);
            if (target.kind !== 'arrayParameter' && !isString) {
                validateConstantIndex(expression.index, target);
            }
            expression.binding = target;
            expression.type = isString ? 'u8' : target.type;
            return expression.type;
        }
        case 'CallExpression': {
            if (expression.name === 'len') {
                if (expression.arguments.length !== 1) {
                    throw languageError('LANG007', 'Function "len" expects 1 argument.', expression);
                }
                const argument = expression.arguments[0];
                if (argument.kind === 'StringLiteral') {
                    expression.intrinsic = 'len';
                    expression.stringLiteralLength = argument.bytes.length;
                    expression.type = 'u16';
                    return expression.type;
                }
                if (argument.kind !== 'Identifier') {
                    throw languageError('LANG002',
                        'Argument to "len" must be an array, string, or string literal.',
                        argument);
                }
                const variable = resolveVariable(scopes, argument.name);
                const target = variable ?? fn.dataSymbols.get(argument.name);
                if (!target) {
                    throw languageError('LANG003', `Array "${argument.name}" is not defined.`, argument);
                }
                if (target.type === 'string' &&
                    ['stringParameter', 'VariableDeclaration'].includes(target.kind)) {
                    expression.intrinsic = 'len';
                    expression.stringBinding = target;
                    expression.type = 'u16';
                    return expression.type;
                }
                if (variable && variable.kind !== 'arrayParameter') {
                    throw languageError('LANG002', `Local variable "${argument.name}" is not an array.`, argument);
                }
                expression.intrinsic = 'len';
                argument.arrayBinding = target;
                expression.type = 'u16';
                return expression.type;
            }
            const target = functions.get(expression.name);
            if (!target) throw languageError('LANG003', `Function "${expression.name}" is not defined.`, expression);
            expression.function = target;
            if (expression.arguments.length !== target.parameters.length) {
                throw languageError('LANG007', `Function "${expression.name}" expects ${target.parameters.length} argument(s), got ${expression.arguments.length}.`, expression);
            }
            expression.arguments.forEach((argument, index) => {
                const parameter = target.parameters[index];
                if (parameter.isArray) {
                    analyzeArrayArgument(argument, parameter, fn, scopes);
                } else if (parameter.isPointer) {
                    analyzePointerArgument(argument, parameter, fn, functions, scopes);
                } else {
                    const argumentType = analyzeExpression(argument, fn, functions, scopes, parameter.type);
                    requireType(argumentType, parameter.type, argument, `Argument ${index + 1}`);
                }
            });
            if (target.kind !== 'BuiltinFunction') validateCallAliasing(expression);
            fn.callSites.push(expression);
            expression.type = target.returnType;
            return expression.type;
        }
        case 'Assignment': {
            if (expression.left.kind === 'UnaryExpression' &&
                expression.left.operator === '*') {
                const targetType = analyzeExpression(
                    expression.left, fn, functions, scopes);
                if (!expression.left.pointerWritable) {
                    throw languageError('LANG002',
                        'Cannot write through a read-only pointer; declare the pointer parameter with "mut".',
                        expression.left);
                }
                requireType(
                    analyzeExpression(expression.right, fn, functions, scopes, targetType),
                    targetType,
                    expression.right,
                    'Assigned value');
                expression.type = targetType;
                return expression.type;
            }
            if (expression.left.kind === 'IndexExpression') {
                const variable = resolveVariable(scopes, expression.left.name);
                const target = variable ?? fn.dataSymbols.get(expression.left.name);
                if (!target) {
                    throw languageError('LANG003',
                        `Static data object "${expression.left.name}" is not defined.`,
                        expression.left);
                }
                const isString = target.type === 'string' &&
                    ['stringParameter', 'VariableDeclaration'].includes(target.kind);
                if (variable && variable.kind !== 'arrayParameter' && !isString) {
                    throw languageError('LANG002',
                        `Local variable "${expression.left.name}" is not an array.`,
                        expression.left);
                }
                if (isString) {
                    throw languageError('LANG002', 'String values are read-only.', expression.left);
                }
                if (target.kind === 'arrayParameter' && !target.mutable) {
                    throw languageError('LANG002',
                        `Array parameter "${target.name}" is read-only; declare it with "mut" to assign elements.`,
                        expression.left);
                }
                requireArrayIndexType(
                    analyzeExpression(expression.left.index, fn, functions, scopes),
                    expression.left.index);
                if (target.kind !== 'arrayParameter') validateConstantIndex(expression.left.index, target);
                requireType(analyzeExpression(
                    expression.right, fn, functions, scopes, target.type),
                target.type, expression.right, 'Assigned value');
                expression.left.binding = target;
                expression.type = target.type;
                return expression.type;
            }
            if (expression.left.kind !== 'Identifier') {
                throw languageError('LANG002', 'The left side of an assignment must be a local variable.', expression.left);
            }
            const target = resolveVariable(scopes, expression.left.name);
            if (target?.kind === 'arrayParameter') {
                throw languageError('LANG002',
                    `Array parameter "${expression.left.name}" cannot be replaced; assign one of its elements.`,
                    expression.left);
            }
            if (target?.kind === 'pointerParameter') {
                throw languageError('LANG002',
                    `Pointer parameter "${expression.left.name}" cannot be replaced; dereference it to access its target.`,
                    expression.left);
            }
            if (!target && fn.dataSymbols.has(expression.left.name)) {
                throw languageError('LANG009',
                    `Static data symbol "${expression.left.name}" cannot be written in the current language version.`,
                    expression.left);
            }
            if (!target) throw languageError('LANG003', `Variable "${expression.left.name}" is not defined in this scope.`, expression.left);
            expression.left.binding = target;
            expression.left.type = target.type;
            const valueType = analyzeExpression(expression.right, fn, functions, scopes, target.type);
            requireType(valueType, target.type, expression.right, 'Assigned value');
            expression.type = target.type;
            return expression.type;
        }
        case 'UnaryExpression': {
            if (expression.operator === '&') {
                if (expression.operand.kind !== 'IndexExpression') {
                    throw languageError('LANG009',
                        'The address-of operator currently supports numeric array elements only.',
                        expression);
                }
                const pointeeType = analyzeExpression(
                    expression.operand, fn, functions, scopes);
                const binding = expression.operand.binding;
                if (!isNumericType(pointeeType) ||
                    (binding.kind !== 'arrayParameter' && binding.byteSize === undefined)) {
                    throw languageError('LANG009',
                        'The address-of operator requires a numeric static array element or array parameter.',
                        expression);
                }
                expression.pointerOrigin = binding;
                expression.pointerIndex = expression.operand.index;
                expression.pointerElementWidth = numericType(pointeeType).bytes;
                expression.pointerWritable = binding.kind === 'arrayParameter'
                    ? binding.mutable
                    : binding.section !== 'rodata';
                expression.pointeeType = pointeeType;
                expression.type = pointerType(pointeeType);
                return expression.type;
            }
            if (expression.operator === '*') {
                const operandType = analyzeExpression(
                    expression.operand, fn, functions, scopes);
                if (!isPointerType(operandType)) {
                    throw languageError('LANG002',
                        `Unary "*" requires a typed pointer, got ${operandType}.`,
                        expression);
                }
                expression.pointeeType = pointerPointeeType(operandType);
                expression.pointerWritable = expression.operand.kind === 'Identifier' &&
                    expression.operand.binding?.kind === 'pointerParameter'
                    ? expression.operand.binding.mutable
                    : expression.operand.kind === 'UnaryExpression' &&
                        expression.operand.operator === '&'
                        ? expression.operand.pointerWritable
                        : false;
                expression.type = expression.pointeeType;
                return expression.type;
            }
            const operandHint = expressionTypeHint(expression.operand, fn, functions, scopes);
            const required = expression.operator === '!'
                ? 'bool'
                : isNumericType(expectedType)
                    ? expectedType
                    : isNumericType(operandHint)
                        ? operandHint
                        : 'u8';
            const operandType = analyzeExpression(
                expression.operand,
                fn,
                functions,
                scopes,
                required,
                expression.operator === '-');
            requireType(operandType, required, expression.operand, `Unary "${expression.operator}" operand`);
            if (expression.operator !== '!' && !isNumericType(required)) {
                throw languageError('LANG002',
                    `Unary "${expression.operator}" requires a numeric operand.`,
                    expression);
            }
            expression.type = required;
            return expression.type;
        }
        case 'CastExpression': {
            const sourceType = analyzeExpression(
                expression.expression, fn, functions, scopes);
            if (!isNumericType(sourceType)) {
                throw languageError('LANG002', 'Only numeric values can be cast.', expression);
            }
            expression.sourceType = sourceType;
            expression.type = expression.targetType;
            return expression.type;
        }
        case 'BinaryExpression': {
            const operator = expression.operator;
            if (operator === '&&' || operator === '||') {
                const leftType = analyzeExpression(expression.left, fn, functions, scopes, 'bool');
                const rightType = analyzeExpression(expression.right, fn, functions, scopes, 'bool');
                requireType(leftType, 'bool', expression.left, `Left operand of "${operator}"`);
                requireType(rightType, 'bool', expression.right, `Right operand of "${operator}"`);
                expression.type = 'bool';
            } else if (['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>'].includes(operator)) {
                const operandType = chooseNumericType(expression, fn, functions, scopes, expectedType);
                const leftType = analyzeExpression(
                    expression.left, fn, functions, scopes, operandType);
                const rightType = analyzeExpression(
                    expression.right, fn, functions, scopes, operandType);
                requireType(leftType, operandType, expression.left, `Left operand of "${operator}"`);
                requireType(rightType, operandType, expression.right, `Right operand of "${operator}"`);
                expression.type = operandType;
            } else if (['<', '>', '<=', '>=', '==', '!='].includes(operator)) {
                const leftHint = expressionTypeHint(expression.left, fn, functions, scopes);
                const rightHint = expressionTypeHint(expression.right, fn, functions, scopes);
                const operandType = isNumericType(leftHint)
                    ? leftHint
                    : isNumericType(rightHint)
                        ? rightHint
                        : leftHint === 'bool' || rightHint === 'bool'
                            ? 'bool'
                            : chooseNumericType(expression, fn, functions, scopes);
                const leftType = analyzeExpression(
                    expression.left, fn, functions, scopes, operandType);
                const rightType = analyzeExpression(
                    expression.right, fn, functions, scopes, operandType);
                if (leftType !== rightType ||
                    (!isNumericType(leftType) && leftType !== 'bool') ||
                    (['<', '>', '<=', '>='].includes(operator) && !isNumericType(leftType))) {
                    throw languageError('LANG002',
                        `"${operator}" operands must have the same numeric type` +
                        (['==', '!='].includes(operator) ? ' or both be bool.' : '.'),
                        expression);
                }
                expression.operandType = leftType;
                expression.type = 'bool';
            } else {
                throw languageError('LANG009', `Operator "${operator}" is not supported.`, expression);
            }
            return expression.type;
        }
        default:
            throw languageError('LANG009', `Unsupported expression "${expression.kind}".`, expression);
    }
}

function validateConstantIndex(index, target) {
    const constantIndex = constantIndexValue(index);
    if (constantIndex !== null && constantIndex >= target.size) {
        throw languageError('LANG002',
            `Index ${constantIndex} is outside "${target.name}" (length ${target.size}).`,
            index);
    }
}

function analyzeArrayArgument(argument, parameter, fn, scopes) {
    if (argument.kind !== 'Identifier') {
        throw languageError('LANG002', `Argument ${parameter.name} must be a static array or array parameter.`, argument);
    }

    const variable = resolveVariable(scopes, argument.name);
    const target = variable ?? fn.dataSymbols.get(argument.name);
    if (!target) {
        throw languageError('LANG003', `Array "${argument.name}" is not defined.`, argument);
    }
    if (variable && variable.kind !== 'arrayParameter') {
        throw languageError('LANG002', `Local variable "${argument.name}" is not an array.`, argument);
    }
    if (target.type !== parameter.type) {
        throw languageError('LANG002',
            `Array argument "${argument.name}" has element type ${target.type}, expected ${parameter.type}.`,
            argument);
    }
    if (parameter.mutable &&
        ((target.kind === 'arrayParameter' && !target.mutable) ||
            (target.kind !== 'arrayParameter' && target.section === 'rodata'))) {
        throw languageError('LANG002',
            `Argument for mutable array parameter "${parameter.name}" must be writable.`,
            argument);
    }
    if (target.kind !== 'arrayParameter' &&
        ((parameter.minLength !== undefined && target.size < parameter.minLength) ||
            (parameter.maxLength !== undefined && target.size > parameter.maxLength))) {
        const range = parameter.minLength !== undefined
            ? `at least ${parameter.minLength}`
            : `at most ${parameter.maxLength}`;
        throw languageError('LANG002',
            `Array "${argument.name}" must contain ${range} element(s).`,
            argument);
    }

    argument.arrayBinding = target;
}

function analyzePointerArgument(argument, parameter, fn, functions, scopes) {
    const pointerTypeName = pointerType(parameter.type);
    const argumentType = analyzeExpression(
        argument, fn, functions, scopes, pointerTypeName);
    requireType(argumentType, pointerTypeName, argument, `Argument ${parameter.name}`);

    let region;
    let writable;
    if (argument.kind === 'UnaryExpression' && argument.operator === '&') {
        const index = constantIndexValue(argument.pointerIndex);
        const offset = index === null ? null : index * argument.pointerElementWidth;
        region = {
            root: argument.pointerOrigin,
            start: offset,
            end: offset === null ? null : offset + argument.pointerElementWidth
        };
        writable = argument.pointerWritable;
    } else if (argument.kind === 'Identifier' &&
        argument.binding?.kind === 'pointerParameter') {
        const binding = argument.binding;
        region = {
            root: binding.pointerOrigin,
            start: 0,
            end: binding.elementWidth
        };
        writable = binding.mutable;
    } else {
        throw languageError('LANG009',
            'Pointer arguments must be an address-of array element or another pointer parameter.',
            argument);
    }

    if (parameter.mutable && !writable) {
        throw languageError('LANG002',
            `Argument for mutable pointer parameter "${parameter.name}" must be writable.`,
            argument);
    }
    argument.pointerRegion = region;
    argument.pointerWritable = writable;
}

function validateCallAliasing(expression) {
    const accesses = expression.arguments
        .map((argument, index) => {
            const parameter = expression.function.parameters[index];
            if (parameter.isArray) {
                const binding = argument.arrayBinding;
                return {
                    region: {
                        root: binding,
                        start: 0,
                        end: binding.byteSize ?? Number.POSITIVE_INFINITY
                    },
                    writable: parameter.mutable,
                    argument
                };
            }
            if (parameter.isPointer) {
                return {
                    region: argument.pointerRegion,
                    writable: parameter.mutable,
                    argument
                };
            }
            return null;
        })
        .filter(Boolean);

    for (let left = 0; left < accesses.length; left++) {
        for (let right = left + 1; right < accesses.length; right++) {
            const first = accesses[left];
            const second = accesses[right];
            if (!first.writable && !second.writable) continue;
            if (first.region.root !== second.region.root) continue;
            const overlaps = first.region.start === null || first.region.end === null ||
                second.region.start === null || second.region.end === null ||
                (first.region.start < second.region.end &&
                    second.region.start < first.region.end);
            if (overlaps) {
                throw languageError('LANG002',
                    'Overlapping references cannot be passed when either parameter is mutable.',
                    second.argument);
            }
        }
    }
}

function requireArrayIndexType(type, node) {
    if (type !== 'u4' && type !== 'u8' && type !== 'u16') {
        throw languageError('LANG002', `Array index must have type u4, u8, or u16, got ${type}.`, node);
    }
}

function expressionTypeHint(expression, fn, functions, scopes) {
    switch (expression.kind) {
        case 'NumberLiteral':
            return expression.value <= 0xFF
                ? null
                : expression.value <= 0xFFFF ? 'u16' : 'u32';
        case 'CharacterLiteral':
            return 'u8';
        case 'StringLiteral':
            return 'string';
        case 'IndexExpression': {
            const variable = resolveVariable(scopes, expression.name);
            return (variable ?? fn.dataSymbols.get(expression.name))?.type ?? null;
        }
        case 'BooleanLiteral':
            return 'bool';
        case 'Identifier':
            {
                const binding = resolveVariable(scopes, expression.name);
                return binding?.kind === 'pointerParameter'
                    ? pointerType(binding.type)
                    : binding?.type ?? null;
            }
        case 'CallExpression':
            if (expression.name === 'len') return 'u16';
            return functions.get(expression.name)?.returnType ?? null;
        case 'Assignment':
            return expressionTypeHint(expression.left, fn, functions, scopes);
        case 'CastExpression':
            return expression.targetType;
        case 'UnaryExpression':
            if (expression.operator === '!') return 'bool';
            if (expression.operator === '&') {
                const pointeeType = expression.operand.kind === 'IndexExpression'
                    ? expressionTypeHint(expression.operand, fn, functions, scopes)
                    : null;
                return pointeeType ? pointerType(pointeeType) : null;
            }
            if (expression.operator === '*') {
                return pointerPointeeType(
                    expressionTypeHint(expression.operand, fn, functions, scopes));
            }
            return expressionTypeHint(expression.operand, fn, functions, scopes);
        case 'BinaryExpression':
            if (['&&', '||', '==', '!=', '<', '>', '<=', '>='].includes(expression.operator)) {
                return 'bool';
            }
            return chooseNumericType(expression, fn, functions, scopes);
        default:
            return null;
    }
}

function defaultLiteralType(value) {
    if (value <= 0xFF) return 'u8';
    if (value <= 0xFFFF) return 'u16';
    return 'u32';
}

function chooseNumericType(expression, fn, functions, scopes, expectedType = null) {
    if (isNumericType(expectedType)) return expectedType;
    const leftType = expressionTypeHint(expression.left, fn, functions, scopes);
    const rightType = expressionTypeHint(expression.right, fn, functions, scopes);
    if (isNumericType(leftType)) return leftType;
    if (isNumericType(rightType)) return rightType;
    return defaultLiteralType(Math.max(
        expression.left.kind === 'NumberLiteral' ? expression.left.value : 0,
        expression.right.kind === 'NumberLiteral' ? expression.right.value : 0
    ));
}

function constantIndexValue(expression) {
    if (expression.kind === 'NumberLiteral' || expression.kind === 'CharacterLiteral') {
        return expression.value;
    }

    if (expression.kind === 'CastExpression') {
        const operand = constantIndexValue(expression.expression);
        return operand === null ? null : numericRawValue(expression.targetType, operand);
    }

    if (expression.kind === 'UnaryExpression' &&
        (expression.operator === '-' || expression.operator === '~')) {
        const operand = constantIndexValue(expression.operand);
        if (operand === null) return null;
        const info = numericType(expression.type);
        const result = expression.operator === '-'
            ? -operand
            : ~numericRawValue(expression.type, operand);
        return numericRawValue(expression.type, result);
    }

    if (expression.kind !== 'BinaryExpression' ||
        !['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>'].includes(expression.operator)) {
        return null;
    }

    const left = constantIndexValue(expression.left);
    const right = constantIndexValue(expression.right);
    const type = numericType(expression.type);
    if (left === null || right === null ||
        (right === 0 && ['/', '%'].includes(expression.operator)) ||
        (right >= type.bits && ['<<', '>>'].includes(expression.operator))) {
        return null;
    }

    let result;
    switch (expression.operator) {
        case '+': result = left + right; break;
        case '-': result = left - right; break;
        case '*': result = left * right; break;
        case '/': result = type.signed
            ? Math.trunc(left / right)
            : Math.floor(left / right);
            break;
        case '%': result = left % right; break;
        case '&': result = numericRawValue(expression.type, left) & numericRawValue(expression.type, right); break;
        case '|': result = numericRawValue(expression.type, left) | numericRawValue(expression.type, right); break;
        case '^': result = numericRawValue(expression.type, left) ^ numericRawValue(expression.type, right); break;
        case '<<': result = numericRawValue(expression.type, left) * (2 ** right); break;
        case '>>': result = type.signed
            ? Math.floor(left / (2 ** right))
            : Math.floor(left / (2 ** right));
            break;
    }
    return numericRawValue(expression.type, result);
}

function resolveVariable(scopes, name) {
    for (let index = scopes.length - 1; index >= 0; index--) {
        const variable = scopes[index].get(name);
        if (variable) return variable;
    }
    return null;
}

function requireType(actual, expected, node, context) {
    if (actual !== expected) {
        throw languageError('LANG002', `${context} must have type ${expected}, got ${actual}.`, node);
    }
}

function alwaysReturns(statement) {
    if (statement.kind === 'ReturnStatement') return true;
    if (statement.kind === 'Block') {
        return statement.statements.some((child) => alwaysReturns(child));
    }
    if (statement.kind === 'IfStatement') {
        return Boolean(statement.alternate) &&
            alwaysReturns(statement.consequent) &&
            alwaysReturns(statement.alternate);
    }
    return false;
}

function rejectRecursion(functions, callGraph) {
    const states = new Map();
    const path = [];

    const visit = (name) => {
        states.set(name, 1);
        path.push(name);
        for (const call of callGraph.get(name) ?? []) {
            if (call.function.kind === 'BuiltinFunction') continue;
            const target = call.function.symbolName;
            if (states.get(target) === 1) {
                throw languageError('LANG004', `Recursive call cycle: ${[...path.slice(path.indexOf(target)), target].join(' -> ')}.`, call);
            }
            if (!states.has(target)) visit(target);
        }
        path.pop();
        states.set(name, 2);
    };

    for (const fn of functions) {
        if (!states.has(fn.symbolName)) visit(fn.symbolName);
    }
}
