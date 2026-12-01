import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import createChip8 from '../web/public/wasm/chip8.js';
import { VirtualDisk } from '../web/src/storage/virtual_disk.js';
import { DiskUiManager } from '../web/src/ui/disk_ui.js';
import { EmulatorBridge } from '../web/src/shop/services/emulator_bridge.js';
import { verifyRomMerkle } from '../web/src/storage/rom_integrity.js';

const DISK_SIZE = 1024 * 1024;
const CLUSTER_SIZE = 512;
const LEGACY_FAT_BYTES = 4096;
const LEGACY_ROOT_OFFSET = 512 + LEGACY_FAT_BYTES;
const LEGACY_DATA_OFFSET = LEGACY_ROOT_OFFSET + 2048;
const LEGACY_CLUSTERS = (DISK_SIZE - LEGACY_DATA_OFFSET) / CLUSTER_SIZE;
const ROOT_OFFSET = 512 + 8192;
const DATA_OFFSET = ROOT_OFFSET + 64 * 64;

const wasm = await createChip8();
const logger = { log() {}, warn() {}, error() {} };
const disk = new VirtualDisk(wasm, { logger });
const encoder = new TextEncoder();

test('reports unavailable Web Crypto instead of treating ROMs as corrupt', async () => {
    await assert.rejects(
        verifyRomMerkle(Uint8Array.of(1), { size: 1, leaves: [] }, {}),
        /Web Crypto SHA-256 is required/
    );
});

function resetDisk() {
    const pointer = wasm._get_disk_memory_ptr();
    wasm.HEAPU8.fill(0, pointer, pointer + DISK_SIZE);
    assert.equal(wasm._vfs_init(), 2);
}

function allocateCString(value) {
    const bytes = encoder.encode(value);
    const pointer = wasm._malloc(bytes.length + 1);
    assert.notEqual(pointer, 0);
    wasm.HEAPU8.set(bytes, pointer);
    wasm.HEAPU8[pointer + bytes.length] = 0;
    return pointer;
}

function withCString(value, callback) {
    const pointer = allocateCString(value);
    try {
        return callback(pointer);
    } finally {
        wasm._free(pointer);
    }
}

function writeLegacyImage(filename, contents) {
    const diskPointer = wasm._get_disk_memory_ptr();
    const image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    image.fill(0);
    image.set(encoder.encode('CH8F'), 0);
    const view = new DataView(image.buffer, image.byteOffset, image.byteLength);
    view.setUint16(4, LEGACY_CLUSTERS, true);
    view.setUint16(6, LEGACY_CLUSTERS - 4, true);
    view.setUint16(8, LEGACY_ROOT_OFFSET, true);
    view.setUint16(10, LEGACY_DATA_OFFSET, true);

    const fatOffset = 512;
    view.setUint16(fatOffset, 0xFFF8, true);
    view.setUint16(fatOffset + 2, 0xFFFF, true);

    const firstCluster = 2;
    const neededClusters = Math.ceil(contents.length / CLUSTER_SIZE);
    for (let index = 0; index < neededClusters; index++) {
        view.setUint16(
            fatOffset + (firstCluster + index) * 2,
            index === neededClusters - 1 ? 0xFFFF : firstCluster + index + 1,
            true
        );
    }

    const entryOffset = LEGACY_ROOT_OFFSET;
    image.set(encoder.encode(filename), entryOffset);
    view.setUint32(entryOffset + 18, contents.length, true);
    view.setUint16(entryOffset + 22, firstCluster, true);
    image[entryOffset + 24] = 1;
    image.set(contents, LEGACY_DATA_OFFSET + (firstCluster - 2) * CLUSTER_SIZE);
    if (neededClusters > 1) {
        image.set(
            contents.subarray(CLUSTER_SIZE),
            LEGACY_DATA_OFFSET + (firstCluster - 1) * CLUSTER_SIZE
        );
    }
}

test('stores complete catalog metadata and reads it back with the ROM', () => {
    resetDisk();
    const rom = Uint8Array.from([0x60, 0x01, 0x61, 0x02]);
    const metadata = {
        slug: 'test-game',
        title: 'Metadata Test',
        options: {
            tickrate: '7',
            shiftQuirks: true,
            fillColor: '#112233',
            fillColor2: '#445566',
            blendColor: '#778899',
            futurePalette: ['#ABCDEF', '#FEDCBA'],
            futureOption: 'preserve-unknown-metadata-'.repeat(40)
        }
    };

    assert.equal(disk.writeFile('TEST.CH8', rom, metadata), true);
    const file = disk.readFileWithMetadata('TEST.CH8');
    assert.deepEqual(file.bytes, rom);
    assert.deepEqual(file.metadata, metadata);
    assert.deepEqual(disk.getFilesList(), [{
        name: 'TEST.CH8',
        size: rom.length,
        catalogId: 0
    }]);
});

test('saves the full React catalog game record through the store bridge', async () => {
    resetDisk();
    const rom = new Uint8Array(await readFile(
        new URL('../web/public/roms/roms/BadKaiJuJu.ch8', import.meta.url)
    ));
    const game = {
        slug: 'BadKaiJuJu',
        title: 'Palette Game',
        desc: 'Catalog description',
        options: {
            tickrate: 30,
            fillColor: '#112233',
            fillColor2: '#445566',
            blendColor: '#778899'
        }
    };
    const bridge = new EmulatorBridge({
        disk,
        emulator: {},
        refreshDisk() {},
        fetchRef: async () => ({
            ok: true,
            arrayBuffer: async () => rom.buffer
        }),
        baseUrl: '/',
        documentRef: { baseURI: 'http://localhost/' }
    });

    const filename = await bridge.saveGame(game.slug, game);
    const storedFile = disk.readFileWithMetadata(filename);
    assert.deepEqual(storedFile.bytes, rom);
    assert.deepEqual(storedFile.metadata, game);
});

test('marks damaged store ROMs as corrupt and preserves their catalog identity', async () => {
    resetDisk();
    const rom = new Uint8Array(await readFile(
        new URL('../web/public/roms/roms/BadKaiJuJu.ch8', import.meta.url)
    ));
    assert.equal(disk.writeFile('BADKAIJUJU.CH8', rom, { slug: 'BadKaiJuJu' }), true);
    const catalogId = disk.getFilesList()[0].catalogId;

    const validIntegrity = await disk.verifyFileIntegrity('BADKAIJUJU.CH8', catalogId);
    assert.equal(validIntegrity.status, 'valid');
    assert.equal(validIntegrity.slug, 'BadKaiJuJu');

    const diskPointer = wasm._get_disk_memory_ptr();
    const image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    const view = new DataView(image.buffer, image.byteOffset, image.byteLength);
    const firstCluster = view.getUint16(ROOT_OFFSET + 22, true);
    image[DATA_OFFSET + (firstCluster - 2) * CLUSTER_SIZE] ^= 0xFF;

    assert.throws(
        () => disk.readFileWithMetadata('BADKAIJUJU.CH8'),
        (error) => error.code === 'DISK_INTEGRITY_ERROR'
    );
    const damagedIntegrity = await disk.verifyFileIntegrity('BADKAIJUJU.CH8', catalogId);
    assert.deepEqual(damagedIntegrity, {
        status: 'corrupt',
        slug: 'BadKaiJuJu'
    });
});

test('restores a damaged store ROM in place using the verified catalog source', async () => {
    resetDisk();
    const rom = new Uint8Array(await readFile(
        new URL('../web/public/roms/roms/BadKaiJuJu.ch8', import.meta.url)
    ));
    assert.equal(disk.writeFile('MYGAME.CH8', Uint8Array.of(1, 2, 3), {
        slug: 'BadKaiJuJu'
    }), true);

    const restoredGame = {
        title: 'Bad Kaiju Ju',
        platform: 'chip8',
        options: { tickrate: 30, fillColor: '#112233' }
    };
    const bridge = new EmulatorBridge({
        disk,
        emulator: {},
        refreshDisk() {},
        fetchRef: async (url) => {
            if (url.endsWith('/programs.json')) {
                return { ok: true, json: async () => ({ BadKaiJuJu: restoredGame }) };
            }
            if (url.endsWith('/authors.json')) {
                return { ok: true, json: async () => ({}) };
            }
            return {
                ok: true,
                arrayBuffer: async () => rom.buffer
            };
        },
        baseUrl: '/',
        documentRef: { baseURI: 'http://localhost/' }
    });

    await bridge.restoreGame('MYGAME.CH8', 'BadKaiJuJu');
    const restored = disk.readFileWithMetadata('MYGAME.CH8');
    assert.deepEqual(restored.bytes, rom);
    assert.deepEqual(restored.metadata, {
        ...restoredGame,
        slug: 'BadKaiJuJu'
    });
    assert.equal((await disk.verifyFileIntegrity(
        'MYGAME.CH8',
        disk.getFilesList()[0].catalogId
    )).status, 'valid');
});

test('preserves metadata when a CHIP-8 VFS writer replaces file contents', () => {
    resetDisk();
    const metadata = { options: { tickrate: 30, backgroundColor: '#000000' } };
    assert.equal(disk.writeFile('KEEP.CH8', Uint8Array.of(1, 2), metadata), true);

    const replacement = Uint8Array.of(3, 4, 5);
    const dataPointer = wasm._malloc(replacement.length);
    try {
        wasm.HEAPU8.set(replacement, dataPointer);
        withCString('KEEP.CH8', (namePointer) => {
            assert.equal(wasm._vfs_write(namePointer, dataPointer, replacement.length), 0);
        });
    } finally {
        wasm._free(dataPointer);
    }

    const file = disk.readFileWithMetadata('KEEP.CH8');
    assert.deepEqual(file.bytes, replacement);
    assert.deepEqual(file.metadata, metadata);
});

test('migrates FAT v2 data and metadata while adding integrity checks', () => {
    resetDisk();
    const rom = Uint8Array.from({ length: 700 }, (_, index) => (index * 7) & 0xFF);
    const metadata = {
        slug: 'old-store-game',
        options: { tickrate: 24, fillColor: '#112233' }
    };
    assert.equal(disk.writeFile('V2GAME.CH8', rom, metadata), true);

    const diskPointer = wasm._get_disk_memory_ptr();
    const image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    new DataView(image.buffer, image.byteOffset, image.byteLength)
        .setUint16(12, 2, true);

    assert.equal(wasm._vfs_init(), 1);
    assert.equal(wasm._vfs_init(), 0);
    const migrated = disk.readFileWithMetadata('V2GAME.CH8');
    assert.deepEqual(migrated.bytes, rom);
    assert.deepEqual(migrated.metadata, metadata);
    assert.equal(disk.getFilesList()[0].catalogId, 0);
});

test('preserves the 64-file limit and frees metadata clusters on deletion', () => {
    resetDisk();
    const metadata = { options: { tickrate: 7 } };
    for (let index = 0; index < 64; index++) {
        const name = `G${String(index).padStart(2, '0')}.CH8`;
        assert.equal(disk.writeFile(name, Uint8Array.of(index), metadata), true);
    }
    assert.equal(wasm._fat_get_max_files(), 64);
    assert.equal(disk.getFilesList().length, 64);
    assert.equal(disk.writeFile('EXTRA.CH8', Uint8Array.of(1), metadata), false);

    assert.equal(disk.deleteFile('G00.CH8'), true);
    assert.equal(disk.writeFile('EXTRA.CH8', Uint8Array.of(1), metadata), true);
});

test('runs a ROM loaded from disk with its persisted game options', () => {
    resetDisk();
    const metadata = {
        options: { tickrate: '7', shiftQuirks: true, loadStoreQuirks: true }
    };
    assert.equal(disk.writeFile('RUN.CH8', Uint8Array.of(0x12, 0x00), metadata), true);

    let launched;
    const ui = new DiskUiManager({
        disk,
        documentRef: {},
        onRunRom: (...args) => { launched = args; },
        logger,
        confirmDelete: () => false,
        showAlert() {}
    });

    ui.handleFileAction('RUN.CH8');

    assert.deepEqual(launched[0], Uint8Array.of(0x12, 0x00));
    assert.equal(launched[1], 'RUN.CH8');
    assert.deepEqual(launched[2], metadata);
});

test('shows corruption and offers restoration only for a trusted store game', async () => {
    class Element {
        constructor() {
            this.children = [];
            this.listeners = {};
            this.hidden = false;
        }

        appendChild(child) {
            this.children.push(child);
        }

        addEventListener(name, callback) {
            this.listeners[name] = callback;
        }
    }

    const fileListElement = new Element();
    const restoreCalls = [];
    const ui = new DiskUiManager({
        disk: {
            getDiskSpaceInfo: () => ({ used: 0, total: DISK_SIZE }),
            getFilesList: () => [{ name: 'BAD.CH8', size: 12, catalogId: 9 }],
            verifyFileIntegrity: async () => ({
                status: 'corrupt',
                slug: 'BadKaiJuJu',
                corruptedChunks: [1]
            })
        },
        documentRef: { createElement: () => new Element() },
        fileListElement,
        confirmDelete: () => true,
        showAlert(message) { assert.fail(message); },
        onRestoreFromStore: async (...args) => restoreCalls.push(args),
        logger
    });

    await ui.refresh();
    const [fileElement] = fileListElement.children;
    const [info, actions] = fileElement.children;
    const [runButton, restoreButton] = actions.children;
    assert.equal(fileElement.className, 'file-item is-corrupt');
    assert.match(info.children[1].textContent, /CORRUPTED/);
    assert.equal(runButton.disabled, true);
    assert.equal(restoreButton.hidden, false);

    await restoreButton.listeners.click();
    assert.deepEqual(restoreCalls, [['BAD.CH8', 'BadKaiJuJu']]);
});

test('removing game metadata preserves the ROM and restores default launch options', () => {
    resetDisk();
    const rom = Uint8Array.of(0x12, 0x00);
    assert.equal(disk.writeFile('DEFAULT.CH8', rom, {
        options: { tickrate: 7, shiftQuirks: true }
    }), true);
    withCString('DEFAULT.CH8', (namePointer) => {
        assert.equal(wasm._vfs_delete_metadata(namePointer), 0);
    });

    const file = disk.readFileWithMetadata('DEFAULT.CH8');
    assert.deepEqual(file.bytes, rom);
    assert.equal(file.metadata, null);

    let launchOptions;
    const ui = new DiskUiManager({
        disk,
        documentRef: {},
        onRunRom: (bytes, _filename, metadata) => {
            assert.deepEqual(bytes, rom);
            launchOptions = metadata?.options ?? {};
        },
        logger,
        confirmDelete: () => false,
        showAlert() {}
    });
    ui.handleFileAction('DEFAULT.CH8');
    assert.deepEqual(launchOptions, {});
});

test('migrates a legacy disk image without losing files or changing the file limit', () => {
    resetDisk();
    const contents = Uint8Array.from({ length: 700 }, (_, index) => index & 0xFF);
    writeLegacyImage('LEGACY.CH8', contents);

    assert.equal(wasm._vfs_init(), 1);
    assert.equal(wasm._vfs_init(), 0);
    assert.equal(wasm._fat_get_max_files(), 64);
    const file = disk.readFileWithMetadata('LEGACY.CH8');
    assert.deepEqual(file.bytes, contents);
    assert.equal(file.metadata, null);
});

test('refuses damaged legacy images without overwriting the original disk', () => {
    resetDisk();
    writeLegacyImage('BROKEN.CH8', Uint8Array.of(1, 2, 3));
    const diskPointer = wasm._get_disk_memory_ptr();
    const image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    const entryOffset = LEGACY_ROOT_OFFSET;
    new DataView(image.buffer, image.byteOffset, image.byteLength)
        .setUint16(entryOffset + 22, LEGACY_CLUSTERS + 1, true);
    const before = image.slice();

    assert.equal(wasm._vfs_init(), -1);
    assert.deepEqual(image, before);
});

test('rejects legacy FAT cycles and clusters shared by multiple files', () => {
    const diskPointer = wasm._get_disk_memory_ptr();

    resetDisk();
    writeLegacyImage('CYCLE.CH8', new Uint8Array(CLUSTER_SIZE + 1));
    let image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    let view = new DataView(image.buffer, image.byteOffset, image.byteLength);
    view.setUint16(512 + 3 * 2, 2, true);
    let before = image.slice();

    assert.equal(wasm._vfs_init(), -1);
    assert.deepEqual(image, before);

    resetDisk();
    writeLegacyImage('FIRST.CH8', Uint8Array.of(1));
    image = wasm.HEAPU8.subarray(diskPointer, diskPointer + DISK_SIZE);
    view = new DataView(image.buffer, image.byteOffset, image.byteLength);
    const secondEntryOffset = LEGACY_ROOT_OFFSET + 32;
    image.set(encoder.encode('SECOND.CH8'), secondEntryOffset);
    view.setUint32(secondEntryOffset + 18, 1, true);
    view.setUint16(secondEntryOffset + 22, 2, true);
    image[secondEntryOffset + 24] = 1;
    before = image.slice();

    assert.equal(wasm._vfs_init(), -1);
    assert.deepEqual(image, before);
});
