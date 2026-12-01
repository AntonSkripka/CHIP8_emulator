const MIN_SCALE = 0.1;
const MAX_SCALE = 0.75;
const FULL_REDRAW_INTERVAL = 30;
const LOW_MEMORY_COLORS = Array.from({ length: 256 }, (_, value) =>
    value === 0 ? 'rgba(20, 30, 50, 0.5)' : `rgb(0, 100, ${50 + value * 0.5})`);
const PROGRAM_MEMORY_COLORS = Array.from({ length: 256 }, (_, value) =>
    value === 0 ? 'rgba(30, 30, 30, 0.5)' : `rgb(0, ${Math.min(255, 50 + value * 0.8)}, 50)`);

export class MemoryMapView {
    constructor({ core, canvas, infoElement, windowRef }) {
        this.core = core;
        this.canvas = canvas;
        this.infoElement = infoElement;
        this.window = windowRef;
        this.context = canvas?.getContext('2d') ?? null;
        this.memorySnapshot = new Uint8Array(4096);
        this.markerDirtyFlags = new Uint8Array(4096);
        this.markerDirtyAddresses = [];
        this.markerAddresses = new Int16Array(8);
        this.lastPC = -1;
        this.lastIndexRegister = -1;
        this.lastSelectedAddress = -2;
        this.lastSelectedValue = undefined;
        this.lastScale = -1;
        this.lastPointX = NaN;
        this.lastPointY = NaN;
        this.lastCanvasWidth = -1;
        this.lastCanvasHeight = -1;
        this.framesSinceFullRedraw = 0;
        this.state = {
            scale: 0.2,
            panning: false,
            pointX: 50,
            pointY: 50,
            startX: 0,
            startY: 0,
            gridSize: 16,
            cols: 64,
            rows: 64,
            selectedAddress: -1
        };
        this.centerMap();
        this.clampPan();
        this.attachInteractions();
    }

    draw() {
        if (!this.context || !this.canvas) return;

        const context = this.context;
        const state = this.state;
        const memory = this.core.getMemoryView();
        if (!memory) return;

        this.framesSinceFullRedraw += 1;
        const pc = this.core.getPC();
        const indexRegister = this.core.getI();
        const fullRedraw = this.framesSinceFullRedraw >= FULL_REDRAW_INTERVAL ||
            this.lastScale !== state.scale ||
            this.lastPointX !== state.pointX ||
            this.lastPointY !== state.pointY ||
            this.lastCanvasWidth !== this.canvas.width ||
            this.lastCanvasHeight !== this.canvas.height;
        let memoryChanged = false;

        if (!fullRedraw) {
            for (let address = 0; address < memory.length; address++) {
                if (this.memorySnapshot[address] !== memory[address]) {
                    memoryChanged = true;
                    break;
                }
            }
        }

        const markersChanged = this.lastPC !== pc ||
            this.lastIndexRegister !== indexRegister ||
            this.lastSelectedAddress !== state.selectedAddress;
        if (!fullRedraw && !memoryChanged && !markersChanged) return;

        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        if (fullRedraw) {
            context.fillStyle = '#111';
            context.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
        context.translate(state.pointX, state.pointY);
        context.scale(state.scale, state.scale);

        const cellSize = state.gridSize;
        if (fullRedraw) {
            for (let address = 0; address < memory.length; address++) {
                this.memorySnapshot[address] = memory[address];
                this.drawCell(address, memory[address], pc, indexRegister, cellSize);
            }
        } else {
            if (memoryChanged) {
                for (let address = 0; address < memory.length; address++) {
                    if (this.memorySnapshot[address] !== memory[address]) {
                        this.memorySnapshot[address] = memory[address];
                        const column = address % state.cols;
                        const row = Math.floor(address / state.cols);
                        context.fillStyle = '#111';
                        context.fillRect(column * cellSize, row * cellSize, cellSize, cellSize);
                        this.drawCell(address, memory[address], pc, indexRegister, cellSize);
                    }
                }
            }
            if (markersChanged || memoryChanged) {
                this.redrawMarkerCells(memory, pc, indexRegister, cellSize);
            }
        }

        context.restore();
        if (state.selectedAddress >= 0) {
            this.updateSelectedInfo(memory);
        }
        this.lastPC = pc;
        this.lastIndexRegister = indexRegister;
        this.lastSelectedAddress = state.selectedAddress;
        this.lastScale = state.scale;
        this.lastPointX = state.pointX;
        this.lastPointY = state.pointY;
        this.lastCanvasWidth = this.canvas.width;
        this.lastCanvasHeight = this.canvas.height;
        if (fullRedraw) this.framesSinceFullRedraw = 0;
    }

    getCellColor(address, value) {
        return address < 0x200 ? LOW_MEMORY_COLORS[value] : PROGRAM_MEMORY_COLORS[value];
    }

    drawCell(address, value, pc, indexRegister, cellSize) {
        const column = address % this.state.cols;
        const row = Math.floor(address / this.state.cols);
        const x = column * cellSize;
        const y = row * cellSize;
        this.context.fillStyle = this.getCellColor(address, value);
        this.context.fillRect(x, y, cellSize - 1, cellSize - 1);
        this.drawAddressMarker(
            this.context, address, pc, indexRegister, this.state.selectedAddress, x, y, cellSize
        );
    }

    redrawMarkerCells(memory, pc, indexRegister, cellSize) {
        this.markerAddresses[0] = this.lastPC;
        this.markerAddresses[1] = this.lastPC + 1;
        this.markerAddresses[2] = this.lastIndexRegister;
        this.markerAddresses[3] = this.lastSelectedAddress;
        this.markerAddresses[4] = pc;
        this.markerAddresses[5] = pc + 1;
        this.markerAddresses[6] = indexRegister;
        this.markerAddresses[7] = this.state.selectedAddress;

        const dirtyAddresses = this.markerDirtyAddresses;
        const dirtyFlags = this.markerDirtyFlags;
        for (const address of this.markerAddresses) {
            if (address < 0 || address >= memory.length) continue;
            const column = address % this.state.cols;
            const row = Math.floor(address / this.state.cols);
            for (let y = Math.max(0, row - 1); y <= Math.min(this.state.rows - 1, row + 1); y++) {
                for (let x = Math.max(0, column - 1); x <= Math.min(this.state.cols - 1, column + 1); x++) {
                    const neighbor = y * this.state.cols + x;
                    if (dirtyFlags[neighbor]) continue;
                    dirtyFlags[neighbor] = 1;
                    dirtyAddresses.push(neighbor);
                }
            }
        }

        for (const address of dirtyAddresses) {
            const column = address % this.state.cols;
            const row = Math.floor(address / this.state.cols);
            this.context.fillStyle = '#111';
            this.context.fillRect(column * cellSize, row * cellSize, cellSize, cellSize);
        }
        for (const address of dirtyAddresses) {
            this.drawCell(address, memory[address], pc, indexRegister, cellSize);
            dirtyFlags[address] = 0;
        }
        dirtyAddresses.length = 0;
    }

    drawAddressMarker(context, address, pc, indexRegister, selectedAddress, x, y, cellSize) {
        if (address === pc || address === pc + 1) {
            this.strokeCell(context, '#f00', x, y, cellSize, 2);
        }
        if (address === indexRegister) {
            this.strokeCell(context, '#ff0', x, y, cellSize, 2);
        }
        if (address === selectedAddress) {
            context.save();
            context.beginPath();
            context.rect(x, y, cellSize - 1, cellSize - 1);
            context.clip();
            this.strokeCell(context, '#fff', x, y, cellSize, 3, false);
            context.restore();
        }
    }

    strokeCell(context, color, x, y, cellSize, lineWidth, inset = true) {
        context.lineWidth = lineWidth;
        context.strokeStyle = color;
        const offset = inset ? 1 : 0;
        const size = inset ? cellSize - 3 : cellSize - 1;
        context.strokeRect(x + offset, y + offset, size, size);
    }

    attachInteractions() {
        if (!this.canvas) return;

        this.canvas.addEventListener('wheel', (event) => this.zoom(event), { passive: false });
        this.canvas.addEventListener('mousedown', (event) => this.beginPan(event));
        this.canvas.addEventListener('mouseleave', () => this.clearSelection());
        this.window.addEventListener('mousemove', (event) => this.movePointer(event));
        this.window.addEventListener('mouseup', (event) => this.endPan(event));
    }

    zoom(event) {
        event.preventDefault();
        const position = this.getCanvasPosition(event.clientX, event.clientY);
        const state = this.state;
        const worldX = (position.x - state.pointX) / state.scale;
        const worldY = (position.y - state.pointY) / state.scale;
        const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, state.scale * (event.deltaY < 0 ? 1.1 : 0.9)));

        state.pointX = position.x - worldX * scale;
        state.pointY = position.y - worldY * scale;
        state.scale = scale;
        this.clampPan();
    }

    beginPan(event) {
        const position = this.getCanvasPosition(event.clientX, event.clientY);
        this.state.panning = true;
        this.state.startX = position.x - this.state.pointX;
        this.state.startY = position.y - this.state.pointY;
        this.canvas.classList.add('panning');
    }

    movePointer(event) {
        if (this.state.panning) {
            const position = this.getCanvasPosition(event.clientX, event.clientY);
            this.state.pointX = position.x - this.state.startX;
            this.state.pointY = position.y - this.state.startY;
            this.clampPan();
            this.updateSelectedAddress(event.clientX, event.clientY);
            return;
        }
        this.updateSelectedAddress(event.clientX, event.clientY);
    }

    endPan(event) {
        this.state.panning = false;
        this.canvas?.classList.remove('panning');
        if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
            this.updateSelectedAddress(event.clientX, event.clientY);
        }
    }

    getCanvasPosition(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (clientX - rect.left) * (this.canvas.width / rect.width),
            y: (clientY - rect.top) * (this.canvas.height / rect.height)
        };
    }

    clampPan() {
        this.state.pointX = this.clampAxis(
            this.state.pointX,
            this.state.cols * this.state.gridSize * this.state.scale,
            this.canvas.width
        );
        this.state.pointY = this.clampAxis(
            this.state.pointY,
            this.state.rows * this.state.gridSize * this.state.scale,
            this.canvas.height
        );
    }

    centerMap() {
        const contentWidth = this.state.cols * this.state.gridSize * this.state.scale;
        const contentHeight = this.state.rows * this.state.gridSize * this.state.scale;
        this.state.pointX = (this.canvas.width - contentWidth) / 2;
        this.state.pointY = (this.canvas.height - contentHeight) / 2;
    }

    clampAxis(offset, contentSize, viewportSize) {
        const minOffset = Math.min(0, viewportSize - contentSize);
        const maxOffset = Math.max(0, viewportSize - contentSize);
        return Math.max(minOffset, Math.min(maxOffset, offset));
    }

    updateSelectedAddress(clientX, clientY) {
        const position = this.getCanvasPosition(clientX, clientY);
        const column = Math.floor((position.x - this.state.pointX) / this.state.scale / this.state.gridSize);
        const row = Math.floor((position.y - this.state.pointY) / this.state.scale / this.state.gridSize);
        const address = row * this.state.cols + column;

        if (column >= 0 && column < this.state.cols && row >= 0 && row < this.state.rows && address < 4096) {
            const memory = this.core.getMemoryView();
            if (!memory) return;
            if (this.state.selectedAddress === address && this.lastSelectedValue === memory[address]) return;
            this.state.selectedAddress = address;
            this.updateInfo(address, memory[address]);
            return;
        }

        this.clearSelection();
    }

    updateSelectedInfo(memory) {
        const address = this.state.selectedAddress;
        const value = memory[address];
        if (value !== this.lastSelectedValue) this.updateInfo(address, value);
    }

    updateInfo(address, value) {
        if (this.infoElement) {
            if (address < 0) {
                this.infoElement.textContent = 'Addr: --- | Val: --';
            } else {
                const hexAddress = address.toString(16).toUpperCase().padStart(3, '0');
                const hexValue = value.toString(16).toUpperCase().padStart(2, '0');
                this.infoElement.textContent = `Addr: 0x${hexAddress} | Val: 0x${hexValue} (${value})`;
            }
        }
        this.lastSelectedValue = address < 0 ? undefined : value;
    }

    clearSelection() {
        if (this.state.selectedAddress === -1) return;
        this.state.selectedAddress = -1;
        this.updateInfo(-1);
    }
}
