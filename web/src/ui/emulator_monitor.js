export class EmulatorMonitor {
    constructor({ core, documentRef, debugPanel, stackContainer }) {
        this.core = core;
        this.document = documentRef;
        this.stackContainer = stackContainer;
        this.regElements = [];
        this.lastRegisters = new Int16Array(16).fill(-1);
        this.lastPC = -1;
        this.lastIndex = -1;
        this.lastCallStackPointer = -1;
        this.lastStackPointer = -1;
        this.lastStackSize = -1;
        this.lastStackStart = -1;
        this.lastStackVersion = -1;
        this.createDebugUI(debugPanel);
    }

    updateDebug() {
        const registers = this.core.getVRegistersView();
        if (!registers) return;

        for (let index = 0; index < registers.length; index++) {
            const register = registers[index];
            if (this.lastRegisters[index] !== register) {
                this.regElements[index].textContent = register.toString(16).toUpperCase().padStart(2, '0');
                this.lastRegisters[index] = register;
            }
        }

        const pc = this.core.getPC();
        if (this.lastPC !== pc) {
            this.pcElement.textContent = `0x${pc.toString(16).toUpperCase().padStart(3, '0')}`;
            this.lastPC = pc;
        }
        const indexRegister = this.core.getI();
        if (this.lastIndex !== indexRegister) {
            this.iElement.textContent = `0x${indexRegister.toString(16).toUpperCase().padStart(3, '0')}`;
            this.lastIndex = indexRegister;
        }
        const callStackPointer = this.core.getCallStackPtr();
        if (this.lastCallStackPointer !== callStackPointer) {
            this.spElement.textContent = `0x${callStackPointer.toString(16).toUpperCase().padStart(2, '0')}`;
            this.lastCallStackPointer = callStackPointer;
        }
        const stackPointer = this.core.getSpd();
        if (this.lastStackPointer !== stackPointer) {
            this.spdElement.textContent = stackPointer;
            this.lastStackPointer = stackPointer;
        }
    }

    updateStackUI() {
        if (!this.stackContainer || !this.core.hasStackSupport()) return;

        const stackSize = this.core.getSpd();
        const startIndex = Math.max(0, stackSize - 64);
        const stackVersion = this.core.getStackVersion?.() ?? stackSize;
        if (this.lastStackSize === stackSize && this.lastStackStart === startIndex &&
            this.lastStackVersion === stackVersion) return;

        const stackValues = this.core.getDataStackView?.();
        this.stackContainer.replaceChildren();
        for (let index = stackSize - 1; index >= startIndex; index--) {
            const cell = this.document.createElement('div');
            const value = stackValues
                ? stackValues[index]
                : this.core.getStackValue(index);
            cell.className = 'stack-cell';
            cell.textContent = `#${index.toString().padStart(4, '0')}: 0x${value.toString(16).toUpperCase().padStart(2, '0')}`;
            this.stackContainer.appendChild(cell);
        }

        this.lastStackSize = stackSize;
        this.lastStackStart = startIndex;
        this.lastStackVersion = stackVersion;
    }

    reset() {
        this.lastStackSize = -1;
        this.lastStackStart = -1;
        this.lastStackVersion = -1;
        this.lastRegisters.fill(-1);
        this.lastPC = -1;
        this.lastIndex = -1;
        this.lastCallStackPointer = -1;
        this.lastStackPointer = -1;
        this.updateStackUI();
    }

    createDebugUI(debugPanel) {
        const container = this.document.createElement('div');
        container.classList.add('debug-container');

        for (let index = 0; index < 16; index++) {
            const register = this.document.createElement('div');
            register.innerHTML = `V${index.toString(16).toUpperCase()}: <span>00</span>`;
            container.appendChild(register);
            this.regElements.push(register.querySelector('span'));
        }

        this.pcElement = this.appendValueRow(container, 'PC', '0x000', 'pc-row');
        this.iElement = this.appendValueRow(container, 'I', '0x000');
        this.spElement = this.appendValueRow(container, 'SP', '0x00');
        this.spdElement = this.appendValueRow(container, 'SPD', '0');
        (debugPanel ?? this.document.body).appendChild(container);
    }

    appendValueRow(container, label, initialValue, className = '') {
        const row = this.document.createElement('div');
        if (className) row.classList.add(className);
        row.innerHTML = `${label}: <span>${initialValue}</span>`;
        container.appendChild(row);
        return row.querySelector('span');
    }
}
