function arrayParameter(name, { mutable = false, minLength, maxLength } = {}) {
    return {
        name,
        type: 'u8',
        isArray: true,
        mutable,
        minLength,
        maxLength
    };
}

export function createBuiltinModules() {
    const diskFunctions = [
        {
            kind: 'BuiltinFunction',
            name: 'file_size',
            operation: 1,
            resultParameter: 1,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('size_out', { mutable: true, minLength: 4 })
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'read_file',
            operation: 2,
            bufferParameter: 1,
            resultParameter: 2,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('buffer', { mutable: true }),
                arrayParameter('bytes_read', { mutable: true, minLength: 4 })
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'write_file',
            operation: 3,
            bufferParameter: 1,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('data')
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'delete_file',
            operation: 4,
            returnType: 'u8',
            parameters: [arrayParameter('filename', { maxLength: 17 })]
        },
        {
            kind: 'BuiltinFunction',
            name: 'metadata_size',
            operation: 5,
            resultParameter: 1,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('size_out', { mutable: true, minLength: 4 })
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'read_metadata',
            operation: 6,
            bufferParameter: 1,
            resultParameter: 2,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('buffer', { mutable: true }),
                arrayParameter('bytes_read', { mutable: true, minLength: 4 })
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'write_metadata',
            operation: 7,
            bufferParameter: 1,
            returnType: 'u8',
            parameters: [
                arrayParameter('filename', { maxLength: 17 }),
                arrayParameter('data')
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'delete_metadata',
            operation: 8,
            returnType: 'u8',
            parameters: [arrayParameter('filename', { maxLength: 17 })]
        }
    ];
    const screenFunctions = [
        {
            kind: 'BuiltinFunction',
            name: 'clear',
            returnType: 'void',
            parameters: []
        },
        {
            kind: 'BuiltinFunction',
            name: 'draw_sprite',
            returnType: 'u8',
            parameters: [
                { name: 'x', type: 'u8', isArray: false },
                { name: 'y', type: 'u8', isArray: false },
                arrayParameter('sprite'),
                { name: 'height', type: 'u4', isArray: false }
            ]
        },
        {
            kind: 'BuiltinFunction',
            name: 'draw_hex_digit',
            returnType: 'u8',
            parameters: [
                { name: 'x', type: 'u8', isArray: false },
                { name: 'y', type: 'u8', isArray: false },
                { name: 'digit', type: 'u4', isArray: false }
            ]
        }
    ];
    const keypadFunctions = [
        {
            kind: 'BuiltinFunction',
            name: 'is_pressed',
            returnType: 'bool',
            parameters: [{ name: 'key', type: 'u4', isArray: false }]
        },
        {
            kind: 'BuiltinFunction',
            name: 'wait_for_key',
            returnType: 'u4',
            parameters: []
        }
    ];
    const timerFunctions = [
        {
            kind: 'BuiltinFunction',
            name: 'get_delay',
            returnType: 'u8',
            parameters: []
        },
        {
            kind: 'BuiltinFunction',
            name: 'set_delay',
            returnType: 'void',
            parameters: [{ name: 'value', type: 'u8', isArray: false }]
        },
        {
            kind: 'BuiltinFunction',
            name: 'set_sound',
            returnType: 'void',
            parameters: [{ name: 'value', type: 'u8', isArray: false }]
        }
    ];

    const builtinModule = (name, functions) => new Map(
        functions.map((fn) => [fn.name, { ...fn, moduleName: name }])
    );

    return new Map([
        ['disk', builtinModule('disk', diskFunctions)],
        ['screen', builtinModule('screen', screenFunctions)],
        ['keypad', builtinModule('keypad', keypadFunctions)],
        ['timers', builtinModule('timers', timerFunctions)]
    ]);
}

export function isBuiltinModule(name) {
    return ['disk', 'screen', 'keypad', 'timers'].includes(name);
}
