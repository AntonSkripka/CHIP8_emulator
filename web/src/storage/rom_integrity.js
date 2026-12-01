export const MERKLE_CHUNK_SIZE = 512;
export const MERKLE_ALGORITHM = 'SHA-256-MERKLE-v1';

function toHex(bytes) {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function digest(bytes, cryptoApi) {
    return new Uint8Array(await cryptoApi.subtle.digest('SHA-256', bytes));
}

export async function verifyRomMerkle(bytes, game, cryptoApi = globalThis.crypto) {
    if (!cryptoApi?.subtle?.digest) {
        throw new Error('Web Crypto SHA-256 is required to verify ROM integrity.');
    }
    if (!(bytes instanceof Uint8Array) || !game ||
        game.size !== bytes.length || !Array.isArray(game.leaves) ||
        game.leaves.length !== Math.ceil(bytes.length / MERKLE_CHUNK_SIZE)) {
        return { valid: false, corruptedChunks: [] };
    }

    let level = [];
    const corruptedChunks = [];
    for (let offset = 0, index = 0; offset < bytes.length;
        offset += MERKLE_CHUNK_SIZE, index += 1) {
        const indexBytes = new Uint8Array(4);
        new DataView(indexBytes.buffer).setUint32(0, index, false);
        const chunk = bytes.subarray(offset, Math.min(offset + MERKLE_CHUNK_SIZE, bytes.length));
        const leafInput = new Uint8Array(1 + indexBytes.length + chunk.length);
        leafInput[0] = 0;
        leafInput.set(indexBytes, 1);
        leafInput.set(chunk, 5);
        const leaf = await digest(leafInput, cryptoApi);
        level.push(leaf);
        if (toHex(leaf) !== game.leaves[index]) corruptedChunks.push(index);
    }

    while (level.length > 1) {
        const nextLevel = [];
        for (let index = 0; index < level.length; index += 2) {
            const left = level[index];
            const right = level[index + 1] ?? left;
            const parentInput = new Uint8Array(1 + left.length + right.length);
            parentInput[0] = 1;
            parentInput.set(left, 1);
            parentInput.set(right, 1 + left.length);
            nextLevel.push(await digest(parentInput, cryptoApi));
        }
        level = nextLevel;
    }

    return {
        valid: level.length === 1 && toHex(level[0]) === game.root && corruptedChunks.length === 0,
        corruptedChunks
    };
}
