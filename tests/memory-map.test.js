import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryMapView } from '../web/src/ui/memory_map_view.js';

class FakeCanvas {
    constructor() {
        this.width = 640;
        this.height = 320;
        this.listeners = new Map();
        this.classList = { add() {}, remove() {} };
        let currentClip = null;
        const clipStack = [];
        let pathRect = null;
        this.context = {
            calls: [],
            save() { clipStack.push(currentClip); },
            restore() { currentClip = clipStack.pop(); },
            setTransform() {},
            beginPath() { pathRect = null; },
            rect(x, y, width, height) { pathRect = { x, y, width, height }; },
            clip() { currentClip = pathRect; },
            fillRect(x, y, width, height) {
                this.calls.push({ type: 'fill', x, y, width, height, color: this.fillStyle });
            },
            translate() {},
            scale() {},
            strokeRect(x, y, width, height) {
                this.calls.push({
                    type: 'stroke',
                    x,
                    y,
                    width,
                    height,
                    color: this.strokeStyle,
                    lineWidth: this.lineWidth,
                    clip: currentClip
                });
            }
        };
    }

    addEventListener(name, callback) {
        this.listeners.set(name, callback);
    }

    getContext() {
        return this.context;
    }

    getBoundingClientRect() {
        return { left: 20, top: 30, width: 320, height: 160 };
    }
}

function createMemoryMap() {
    const memory = new Uint8Array(4096);
    const canvas = new FakeCanvas();
    const infoElement = { textContent: '' };
    const view = new MemoryMapView({
        core: {
            getMemoryView: () => memory,
            getPC: () => 0x200,
            getI: () => 0x300
        },
        canvas,
        infoElement,
        windowRef: { addEventListener() {} }
    });
    return { view, canvas, infoElement, memory };
}

function clientPositionForCell(view, canvas, address) {
    const column = address % view.state.cols;
    const row = Math.floor(address / view.state.cols);
    const x = view.state.pointX + (column + 0.5) * view.state.gridSize * view.state.scale;
    const y = view.state.pointY + (row + 0.5) * view.state.gridSize * view.state.scale;
    const rect = canvas.getBoundingClientRect();
    return {
        clientX: rect.left + x * rect.width / canvas.width,
        clientY: rect.top + y * rect.height / canvas.height
    };
}

test('maps hover coordinates through CSS scaling and refreshes changed cell values', () => {
    const { view, canvas, infoElement, memory } = createMemoryMap();
    const address = 0x281;
    memory[address] = 0x2A;

    view.draw();
    const pointer = clientPositionForCell(view, canvas, address);
    view.updateSelectedAddress(pointer.clientX, pointer.clientY);
    assert.equal(view.state.selectedAddress, address);
    assert.equal(infoElement.textContent, 'Addr: 0x281 | Val: 0x2A (42)');

    memory[address] = 0xA5;
    view.draw();
    assert.equal(infoElement.textContent, 'Addr: 0x281 | Val: 0xA5 (165)');
});

test('clears a changed cell before drawing its new value', () => {
    const { view, canvas, memory } = createMemoryMap();
    const address = 0x281;
    memory[address] = 0xA5;
    view.draw();

    canvas.context.calls.length = 0;
    memory[address] = 0;
    view.draw();

    const column = address % view.state.cols;
    const row = Math.floor(address / view.state.cols);
    const cellFills = canvas.context.calls.filter((call) =>
        call.type === 'fill' &&
        call.x === column * view.state.gridSize &&
        call.y === row * view.state.gridSize);

    assert.equal(cellFills[0].color, '#111');
    assert.equal(cellFills[0].width, view.state.gridSize);
    assert.equal(cellFills[1].color, 'rgba(30, 30, 30, 0.5)');
});

test('redraws marker borders when memory changes without marker movement', () => {
    const { view, canvas, memory } = createMemoryMap();
    view.draw();
    canvas.context.calls.length = 0;
    memory[0x202] = 0xA5;
    view.draw();

    assert.ok(canvas.context.calls.some((call) =>
        call.type === 'stroke' && call.color === '#f00'));
    assert.ok(canvas.context.calls.some((call) =>
        call.type === 'fill' && call.color === '#111' &&
        call.x === (0x200 % view.state.cols) * view.state.gridSize &&
        call.y === Math.floor(0x200 / view.state.cols) * view.state.gridSize));
});

test('performs a full redraw periodically', () => {
    const { view, canvas } = createMemoryMap();
    view.draw();

    for (let frame = 0; frame < 29; frame++) {
        canvas.context.calls.length = 0;
        view.draw();
        assert.equal(canvas.context.calls.some((call) =>
            call.type === 'fill' && call.x === 0 && call.y === 0 &&
            call.width === canvas.width && call.height === canvas.height), false);
    }

    canvas.context.calls.length = 0;
    view.draw();
    assert.ok(canvas.context.calls.some((call) =>
        call.type === 'fill' && call.x === 0 && call.y === 0 &&
        call.width === canvas.width && call.height === canvas.height));
});

test('clears the selected cell when the pointer leaves the map', () => {
    const { view, canvas, infoElement } = createMemoryMap();
    const pointer = clientPositionForCell(view, canvas, 0x210);

    view.updateSelectedAddress(pointer.clientX, pointer.clientY);
    assert.equal(view.state.selectedAddress, 0x210);

    canvas.listeners.get('mouseleave')();
    assert.equal(view.state.selectedAddress, -1);
    assert.equal(infoElement.textContent, 'Addr: --- | Val: --');
});

test('removes old hover, PC, and index-register borders on partial redraws', () => {
    let pc = 0x200;
    let indexRegister = 0x300;
    const memory = new Uint8Array(4096);
    const canvas = new FakeCanvas();
    const view = new MemoryMapView({
        core: {
            getMemoryView: () => memory,
            getPC: () => pc,
            getI: () => indexRegister
        },
        canvas,
        infoElement: { textContent: '' },
        windowRef: { addEventListener() {} }
    });

    view.draw();
    const previousHover = 0x380;
    const nextHover = 0x381;
    let pointer = clientPositionForCell(view, canvas, previousHover);
    view.updateSelectedAddress(pointer.clientX, pointer.clientY);
    view.draw();

    canvas.context.calls.length = 0;
    pointer = clientPositionForCell(view, canvas, nextHover);
    view.updateSelectedAddress(pointer.clientX, pointer.clientY);
    pc = 0x202;
    indexRegister = 0x301;
    view.draw();

    const oldHoverColumn = previousHover % view.state.cols;
    const oldHoverRow = Math.floor(previousHover / view.state.cols);
    const oldHoverFills = canvas.context.calls.filter((call) =>
        call.type === 'fill' &&
        call.x === oldHoverColumn * view.state.gridSize &&
        call.y === oldHoverRow * view.state.gridSize);
    assert.equal(oldHoverFills[0].color, '#111');
    assert.equal(oldHoverFills.at(-1).color, 'rgba(30, 30, 30, 0.5)');

    const hasBorderAt = (address, color) => {
        const left = (address % view.state.cols) * view.state.gridSize;
        const top = Math.floor(address / view.state.cols) * view.state.gridSize;
        return canvas.context.calls.some((call) => {
            if (call.type !== 'stroke' || call.color !== color) return false;
            const halfWidth = call.lineWidth / 2;
            const strokeLeft = Math.max(call.x - halfWidth, call.clip?.x ?? -Infinity);
            const strokeRight = Math.min(call.x + call.width + halfWidth,
                call.clip ? call.clip.x + call.clip.width : Infinity);
            const strokeTop = Math.max(call.y - halfWidth, call.clip?.y ?? -Infinity);
            const strokeBottom = Math.min(call.y + call.height + halfWidth,
                call.clip ? call.clip.y + call.clip.height : Infinity);
            return strokeLeft < left + view.state.gridSize &&
                strokeRight > left &&
                strokeTop < top + view.state.gridSize &&
                strokeBottom > top;
        });
    };

    assert.equal(hasBorderAt(previousHover, '#fff'), false);
    assert.equal(hasBorderAt(0x200, '#f00'), false);
    assert.equal(hasBorderAt(0x201, '#f00'), false);
    assert.equal(hasBorderAt(0x300, '#ff0'), false);
    assert.equal(hasBorderAt(nextHover, '#fff'), true);
});
