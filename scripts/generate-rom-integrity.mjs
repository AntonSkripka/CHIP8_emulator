import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalogPath = path.join(root, 'web/public/roms/programs.json');
const romDirectory = path.join(root, 'web/public/roms/roms');
const manifestPath = path.join(root, 'web/src/storage/rom_integrity_manifest.json');
const chunkSize = 512;

function hash(bytes) {
    return createHash('sha256').update(bytes).digest();
}

function hashId(slug) {
    const id = hash(Buffer.from(`chip8-catalog:${slug}`, 'utf8')).readUInt32BE(0);
    return id === 0 ? 1 : id;
}

function merkleTree(bytes) {
    let level = [];
    const leaves = [];
    for (let offset = 0, index = 0; offset < bytes.length; offset += chunkSize, index += 1) {
        const indexBytes = Buffer.alloc(4);
        indexBytes.writeUInt32BE(index);
        const leaf = hash(Buffer.concat([
            Buffer.from([0]),
            indexBytes,
            bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length))
        ]));
        leaves.push(leaf.toString('hex'));
        level.push(leaf);
    }

    while (level.length > 1) {
        const nextLevel = [];
        for (let index = 0; index < level.length; index += 2) {
            const left = level[index];
            const right = level[index + 1] ?? left;
            nextLevel.push(hash(Buffer.concat([Buffer.from([1]), left, right])));
        }
        level = nextLevel;
    }

    return { root: level[0].toString('hex'), leaves };
}

const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const games = {};
const ids = new Map();
for (const slug of Object.keys(catalog).sort()) {
    const bytes = await readFile(path.join(romDirectory, `${slug}.ch8`));
    if (bytes.length === 0) throw new Error(`Catalog ROM "${slug}" is empty.`);

    const id = hashId(slug);
    const previousSlug = ids.get(id);
    if (previousSlug) {
        throw new Error(`Catalog ID collision between "${previousSlug}" and "${slug}".`);
    }
    ids.set(id, slug);
    const tree = merkleTree(bytes);
    games[slug] = {
        id,
        size: bytes.length,
        root: tree.root,
        leaves: tree.leaves
    };
}

const serialized = `${JSON.stringify({
    algorithm: 'SHA-256-MERKLE-v1',
    chunkSize,
    games
}, null, 2)}\n`;

if (process.argv.includes('--check')) {
    let current;
    try {
        current = await readFile(manifestPath, 'utf8');
    } catch {
        throw new Error('ROM integrity manifest is missing; run npm run integrity:generate.');
    }
    if (current !== serialized) {
        throw new Error('ROM integrity manifest is stale; run npm run integrity:generate.');
    }
    console.log(`ROM integrity manifest verified (${Object.keys(games).length} games).`);
} else {
    await writeFile(manifestPath, serialized);
    console.log(`Generated ROM integrity manifest (${Object.keys(games).length} games).`);
}
