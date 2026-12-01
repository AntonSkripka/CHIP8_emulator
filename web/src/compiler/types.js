import { isNumericType, numericType } from '../numeric_types.js';

export function pointerType(type) {
    return `*${type}`;
}

export function isPointerType(type) {
    return typeof type === 'string' &&
        type.startsWith('*') &&
        isNumericType(type.slice(1));
}

export function pointerPointeeType(type) {
    return isPointerType(type) ? type.slice(1) : null;
}

export function isScalarType(type) {
    return isNumericType(type) || type === 'bool';
}

export function isValueType(type) {
    return isScalarType(type) || type === 'string';
}

export function valueTypeWidth(type) {
    if (type === 'bool') return 1;
    if (type === 'string') return 4;
    return numericType(type)?.bytes ?? null;
}
