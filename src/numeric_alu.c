#include "numeric_alu.h"

enum {
    NUMERIC_ADD,
    NUMERIC_SUB,
    NUMERIC_MUL,
    NUMERIC_DIV,
    NUMERIC_REM,
    NUMERIC_AND,
    NUMERIC_OR,
    NUMERIC_XOR,
    NUMERIC_SHL,
    NUMERIC_SHR,
    NUMERIC_NEG,
    NUMERIC_NOT,
    NUMERIC_EQ,
    NUMERIC_NE,
    NUMERIC_LT,
    NUMERIC_LE,
    NUMERIC_GT,
    NUMERIC_GE
};

typedef struct {
    uint8_t bits;
    bool is_signed;
} NumericType;

static bool get_numeric_type(uint8_t code, NumericType *type)
{
    static const NumericType types[] = {
        {4, false}, {4, true}, {8, false}, {8, true},
        {16, false}, {16, true}, {32, false}, {32, true}
    };
    if (code >= sizeof(types) / sizeof(types[0])) return false;
    *type = types[code];
    return true;
}

static uint64_t type_mask(uint8_t bits)
{
    return bits == 32 ? UINT32_MAX : (UINT64_C(1) << bits) - 1;
}

static uint32_t read_register_value(const Chip8 *cpu, uint8_t first_register, uint8_t bytes)
{
    uint32_t value = 0;
    for (uint8_t index = 0; index < bytes; index++) {
        value |= (uint32_t)cpu->V[first_register + index] << (index * 8);
    }
    return value;
}

static int64_t signed_value(uint32_t raw, NumericType type)
{
    const uint64_t mask = type_mask(type.bits);
    const uint64_t sign_bit = UINT64_C(1) << (type.bits - 1);
    raw &= (uint32_t)mask;
    return (raw & sign_bit) ? (int64_t)raw - (int64_t)(mask + 1) : raw;
}

static void write_register_value(Chip8 *cpu, uint8_t first_register,
    uint8_t bytes, NumericType type, uint64_t value)
{
    value &= type_mask(type.bits);
    for (uint8_t index = 0; index < bytes; index++) {
        cpu->V[first_register + index] = (uint8_t)(value >> (index * 8));
    }
    if (type.bits == 4 && type.is_signed && (value & 0x08)) {
        cpu->V[first_register] |= 0xF0;
    }
}

bool chip8_numeric_alu(Chip8 *cpu, uint8_t payload)
{
    const uint8_t operation = (payload >> 3) & 0x1F;
    NumericType type;
    if (operation > NUMERIC_GE || !get_numeric_type(payload & 0x07, &type)) return false;

    const uint8_t bytes = type.bits <= 8 ? 1 : type.bits / 8;
    const uint64_t mask = type_mask(type.bits);
    const uint32_t left_raw = read_register_value(cpu, 0, bytes) & (uint32_t)mask;
    const uint32_t right_raw = read_register_value(cpu, 4, bytes) & (uint32_t)mask;
    const int64_t left_signed = signed_value(left_raw, type);
    const int64_t right_signed = signed_value(right_raw, type);
    uint64_t result = 0;
    bool comparison = false;

    switch (operation) {
        case NUMERIC_ADD: result = (uint64_t)left_raw + right_raw; break;
        case NUMERIC_SUB: result = (uint64_t)left_raw - right_raw; break;
        case NUMERIC_MUL: result = (uint64_t)left_raw * right_raw; break;
        case NUMERIC_DIV:
        case NUMERIC_REM:
            if (right_raw == 0) {
                cpu->execution_fault = CHIP8_FAULT_DIVISION_BY_ZERO;
                return true;
            }
            if (type.is_signed) {
                result = operation == NUMERIC_DIV
                    ? (uint64_t)(left_signed / right_signed)
                    : (uint64_t)(left_signed % right_signed);
            } else {
                result = operation == NUMERIC_DIV
                    ? left_raw / right_raw
                    : left_raw % right_raw;
            }
            break;
        case NUMERIC_AND: result = left_raw & right_raw; break;
        case NUMERIC_OR: result = left_raw | right_raw; break;
        case NUMERIC_XOR: result = left_raw ^ right_raw; break;
        case NUMERIC_SHL:
            result = right_raw >= type.bits ? 0 : (uint64_t)left_raw << right_raw;
            break;
        case NUMERIC_SHR:
            if (right_raw >= type.bits) {
                result = type.is_signed && left_signed < 0 ? mask : 0;
            } else if (type.is_signed && left_signed < 0) {
                result = (left_raw >> right_raw) |
                    (mask ^ (mask >> right_raw));
            } else {
                result = left_raw >> right_raw;
            }
            break;
        case NUMERIC_NEG: result = (uint64_t)(-(int64_t)left_signed); break;
        case NUMERIC_NOT: result = ~left_raw; break;
        case NUMERIC_EQ: comparison = left_raw == right_raw; break;
        case NUMERIC_NE: comparison = left_raw != right_raw; break;
        case NUMERIC_LT:
            comparison = type.is_signed
                ? left_signed < right_signed
                : left_raw < right_raw;
            break;
        case NUMERIC_LE:
            comparison = type.is_signed
                ? left_signed <= right_signed
                : left_raw <= right_raw;
            break;
        case NUMERIC_GT:
            comparison = type.is_signed
                ? left_signed > right_signed
                : left_raw > right_raw;
            break;
        case NUMERIC_GE:
            comparison = type.is_signed
                ? left_signed >= right_signed
                : left_raw >= right_raw;
            break;
    }

    if (operation >= NUMERIC_EQ) {
        cpu->V[0] = comparison ? 1 : 0;
        cpu->V[1] = 0;
        cpu->V[2] = 0;
        cpu->V[3] = 0;
    } else {
        write_register_value(cpu, 0, bytes, type, result);
    }
    return true;
}

bool chip8_numeric_cast(Chip8 *cpu, uint8_t payload)
{
    if (payload & 0xC0) return false;
    NumericType source_type;
    NumericType target_type;
    if (!get_numeric_type((payload >> 3) & 0x07, &source_type) ||
        !get_numeric_type(payload & 0x07, &target_type)) return false;

    const uint8_t source_bytes = source_type.bits <= 8 ? 1 : source_type.bits / 8;
    const uint8_t target_bytes = target_type.bits <= 8 ? 1 : target_type.bits / 8;
    const uint32_t raw = read_register_value(cpu, 4, source_bytes) &
        (uint32_t)type_mask(source_type.bits);
    const int64_t value = source_type.is_signed
        ? signed_value(raw, source_type)
        : raw;
    write_register_value(cpu, 0, target_bytes, target_type, (uint64_t)value);
    return true;
}
