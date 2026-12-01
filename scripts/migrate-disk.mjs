import { readFile, writeFile } from 'node:fs/promises';
import createChip8 from '../web/public/wasm/chip8.js';

const DISK_SIZE = 1024 * 1024;
const [inputPath, outputPath, ...extraArgs] = process.argv.slice(2);

if (!inputPath || !outputPath || extraArgs.length > 0) {
    throw new Error('Usage: node scripts/migrate-disk.mjs <legacy-image> <new-image>');
}

const legacyImage = await readFile(inputPath);
if (legacyImage.byteLength !== DISK_SIZE) {
    throw new Error(`Expected a ${DISK_SIZE}-byte disk image; received ${legacyImage.byteLength} bytes.`);
}

const wasm = await createChip8();
const diskPointer = wasm._get_disk_memory_ptr();
wasm.HEAPU8.set(legacyImage, diskPointer);

const migrationResult = wasm._fat_migrate_legacy_disk();
if (migrationResult !== 1) {
    throw new Error(
        migrationResult === 0
            ? 'The input image is not in the legacy CH8F format.'
            : 'Could not migrate the legacy image; the image may be damaged.'
    );
}

const migratedImage = wasm.HEAPU8.slice(diskPointer, diskPointer + DISK_SIZE);
await writeFile(outputPath, migratedImage);
console.log(`Migrated ${inputPath} to ${outputPath}.`);
