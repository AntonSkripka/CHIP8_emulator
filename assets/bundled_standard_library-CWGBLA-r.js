const r=`import screen;

pub fn clear() {
    screen.clear();
    return;
}

pub fn u8 draw_sprite(x: u8, y: u8, sprite: u8[], height: u4) {
    return screen.draw_sprite(x, y, sprite, height);
}

pub fn u8 draw_hex_digit(x: u8, y: u8, digit: u4) {
    return screen.draw_hex_digit(x, y, digit);
}

pub fn draw_hex_byte(x: u8, y: u8, value: u8) {
    draw_hex_digit(x, y, (value >> 4) as u4);
    draw_hex_digit(x + 5, y, value as u4);
    return;
}
`,u=`import keypad;

pub fn bool is_pressed(key: u4) {
    return keypad.is_pressed(key);
}

pub fn u4 wait_for_key() {
    return keypad.wait_for_key();
}
`,i=`pub fn u16 byte_len(value: string) {
    return len(value);
}

pub fn bool equals(left: string, right: string) {
    if (len(left) != len(right)) {
        return false;
    }

    u16 index = 0;
    while (index < len(left)) {
        if (left[index] != right[index]) {
            return false;
        }
        index = index + 1;
    }
    return true;
}

pub fn bool copy_to(value: string, mut output: u8[]) {
    u16 required = len(value);
    if (len(output) < required) {
        return false;
    }

    u16 index = 0;
    while (index < required) {
        output[index] = value[index];
        index = index + 1;
    }
    return true;
}
`,s=`import timers;

pub fn u8 get_delay() {
    return timers.get_delay();
}

pub fn set_delay(value: u8) {
    timers.set_delay(value);
    return;
}

pub fn set_sound(value: u8) {
    timers.set_sound(value);
    return;
}

pub fn wait(ticks: u8) {
    timers.set_delay(ticks);
    while (timers.get_delay() != 0) {
        ;
    }
    return;
}
`;function l(){const n=Object.assign({"./stdlib/graphics.chip":r,"./stdlib/input.chip":u,"./stdlib/string.chip":i,"./stdlib/timer.chip":s});return new Map(Object.entries(n).map(([e,t])=>[e.split("/").at(-1),t]))}export{l as loadBundledStandardLibrary};
