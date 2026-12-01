#ifndef NUMERIC_ALU_H
#define NUMERIC_ALU_H

#include "chip8.h"

#include <stdbool.h>
#include <stdint.h>

bool chip8_numeric_alu(Chip8 *cpu, uint8_t payload);
bool chip8_numeric_cast(Chip8 *cpu, uint8_t payload);

#endif
