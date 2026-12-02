export const NUMERIC_TYPE_NAMES = Object.freeze([
    'u4', 'i4', 'u8', 'i8', 'u16', 'i16', 'u32', 'i32'
]);

export const NUMERIC_TYPES = Object.freeze(Object.fromEntries(
    NUMERIC_TYPE_NAMES.map((name, code) => {
        const bits = Number(name.slice(1));
        const signed = name[0] === 'i';
        const modulus = 2 ** bits;
        return [name, Object.freeze({
            name,
            code,
            bits,
            bytes: Math.max(1, bits / 8),
            signed,
            min: signed ? -(modulus / 2) : 0,
            max: signed ? (modulus / 2) - 1 : modulus - 1,
            modulus
        })];
    })
));

export function isNumericType(type) {
    return Object.hasOwn(NUMERIC_TYPES, type);
}

export function numericType(type) {
    return NUMERIC_TYPES[type] ?? null;
}

export function numericRawValue(type, value) {
    const info = NUMERIC_TYPES[type];
    let raw = value % info.modulus;
    if (raw < 0) raw += info.modulus;
    return raw;
}

export function numericValueFits(type, value) {
    const { min, max } = NUMERIC_TYPES[type];
    return Number.isInteger(value) && value >= min && value <= max;
}

export function encodeNumericBytes(type, value) {
    const info = NUMERIC_TYPES[type];
    const raw = numericRawValue(type, value);
    if (type === 'i4' && value < 0) return [0xF0 | raw];

    return Array.from({ length: info.bytes }, (_, index) =>
        Math.floor(raw / (2 ** ((info.bytes - index - 1) * 8))) & 0xFF);
}
