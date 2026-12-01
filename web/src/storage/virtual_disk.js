import romIntegrityManifest from './rom_integrity_manifest.json' with { type: 'json' };
import { verifyRomMerkle } from './rom_integrity.js';

const MAX_FILENAME_BYTES = 17;
const DISK_SIZE = 1024 * 1024;
const LEGACY_MAX_FILE_SIZE = DISK_SIZE - (512 + 4096 + 2048) - 2 * 512;

export class DiskIntegrityError extends Error {
    constructor(filename, item = 'file data') {
        super(`Integrity check failed for ${item} in ${filename}.`);
        this.name = 'DiskIntegrityError';
        this.code = 'DISK_INTEGRITY_ERROR';
        this.filename = filename;
    }
}

function isValidFilename(filename) {
    return typeof filename === 'string' &&
        filename.length > 0 &&
        filename.length <= MAX_FILENAME_BYTES &&
        !filename.includes('\0') &&
        new TextEncoder().encode(filename).length <= MAX_FILENAME_BYTES;
}

export class VirtualDisk {
    constructor(wasmModule, { logger = console } = {}) {
        this.wasm = wasmModule;
        this.logger = logger;
    }

    _allocateString(str) {
        const encoder = new TextEncoder();
        const bytes = encoder.encode(str);
        const ptr = this.wasm._malloc(bytes.length + 1);

        if (ptr === 0 || ptr + bytes.length + 1 > this.wasm.HEAPU8.length) {
            if (ptr !== 0) this.wasm._free(ptr);
            throw new Error('Could not allocate memory for a virtual-disk filename.');
        }

        try {
            this.wasm.HEAPU8.set(bytes, ptr);
            this.wasm.HEAPU8[ptr + bytes.length] = 0;
        } catch (error) {
            this.wasm._free(ptr);
            throw error;
        }
        return ptr;
    }

    writeFile(filename, fileBytes, metadata = null) {
        let namePtr = 0;
        let dataPtr = 0;
        let metadataPtr = 0;

        try {
            if (!isValidFilename(filename)) {
                this.logger.error('Failed to save file: filename must be non-empty, NUL-free, and at most 17 UTF-8 bytes.');
                return false;
            }
            if (!(fileBytes instanceof Uint8Array) || fileBytes.length === 0) {
                this.logger.error('Failed to save file: contents must be a non-empty Uint8Array.');
                return false;
            }
            const maxFileSize = this.getMaxFileSize();
            if (fileBytes.length > maxFileSize) {
                this.logger.error(`Failed to save ${filename}: file exceeds the virtual-disk file-size limit.`);
                return false;
            }

            let metadataBytes = null;
            if (metadata != null) {
                const serializedMetadata = JSON.stringify(metadata);
                if (typeof serializedMetadata !== 'string') {
                    throw new TypeError('Virtual-disk metadata must be JSON serializable.');
                }
                metadataBytes = new TextEncoder().encode(serializedMetadata);
            }
            if (metadataBytes?.length > maxFileSize) {
                this.logger.error(`Failed to save ${filename}: metadata exceeds the virtual-disk file-size limit.`);
                return false;
            }

            namePtr = this._allocateString(filename);
            dataPtr = this.wasm._malloc(fileBytes.length);
            if (dataPtr === 0 || dataPtr + fileBytes.length > this.wasm.HEAPU8.length) {
                if (dataPtr !== 0) this.wasm._free(dataPtr);
                dataPtr = 0;
                throw new Error(`Could not allocate memory for ${filename}.`);
            }
            this.wasm.HEAPU8.set(fileBytes, dataPtr);
            let result;
            if (metadataBytes === null) {
                result = this.wasm._vfs_write(namePtr, dataPtr, fileBytes.length);
            } else {
                if (typeof this.wasm._vfs_write_with_metadata !== 'function') {
                    throw new Error('The WebAssembly module does not support file metadata.');
                }
                if (metadataBytes.length > 0) {
                    metadataPtr = this.wasm._malloc(metadataBytes.length);
                    if (metadataPtr === 0 || metadataPtr + metadataBytes.length > this.wasm.HEAPU8.length) {
                        if (metadataPtr !== 0) this.wasm._free(metadataPtr);
                        metadataPtr = 0;
                        throw new Error(`Could not allocate memory for ${filename} metadata.`);
                    }
                    this.wasm.HEAPU8.set(metadataBytes, metadataPtr);
                }
                result = this.wasm._vfs_write_with_metadata(
                    namePtr,
                    dataPtr,
                    fileBytes.length,
                    metadataPtr,
                    metadataBytes.length
                );
            }

            if (result === 0) {
                const catalogId = metadata?.slug
                    ? romIntegrityManifest.games[metadata.slug]?.id ?? 0
                    : 0;
                if (catalogId > 0) {
                    if (typeof this.wasm._vfs_set_catalog_id !== 'function' ||
                        this.wasm._vfs_set_catalog_id(namePtr, catalogId) !== 0) {
                        throw new Error(`Could not record the catalog source for ${filename}.`);
                    }
                }
                this.logger.log(`File ${filename} saved.`);
                return true;
            } else if (result === -1) {
                this.logger.error(`Failed to save ${filename}: not enough disk space.`);
            } else if (result === -2) {
                this.logger.error(`Failed to save ${filename}: the file limit has been reached (maximum 64 files).`);
            }
            return false;
        } finally {
            if (namePtr) this.wasm._free(namePtr);
            if (dataPtr) this.wasm._free(dataPtr);
            if (metadataPtr) this.wasm._free(metadataPtr);
        }
    }

    readFile(filename) {
        return this.readFileWithMetadata(filename)?.bytes ?? null;
    }

    readFileWithMetadata(filename) {
        let namePtr = 0;
        let outBufferPtr = 0;
        let metadataPtr = 0;

        try {
            if (!isValidFilename(filename)) return null;
            namePtr = this._allocateString(filename);
            const size = this.wasm._vfs_get_file_size(namePtr);
            if (size === 0 || size > this.getMaxFileSize()) {
                this.logger.warn(`File ${filename} was not found on the disk.`);
                return null;
            }

            outBufferPtr = this.wasm._malloc(size);
            if (outBufferPtr === 0 || outBufferPtr + size > this.wasm.HEAPU8.length) {
                if (outBufferPtr !== 0) this.wasm._free(outBufferPtr);
                outBufferPtr = 0;
                throw new Error(`Could not allocate memory to read ${filename}.`);
            }
            const result = this.wasm._vfs_read(namePtr, outBufferPtr, size);
            if (result === -2) throw new DiskIntegrityError(filename);
            if (result !== 0) return null;

            const fileData = new Uint8Array(this.wasm.HEAPU8.buffer, outBufferPtr, size);
            const bytes = new Uint8Array(fileData);
            let metadata = null;
            if (typeof this.wasm._vfs_get_metadata_size === 'function' &&
                typeof this.wasm._vfs_read_metadata === 'function') {
                const metadataSize = this.wasm._vfs_get_metadata_size(namePtr);
                if (metadataSize > 0) {
                    if (metadataSize > this.getMaxFileSize()) {
                        throw new Error(`Metadata for ${filename} exceeds the virtual-disk limit.`);
                    }
                    metadataPtr = this.wasm._malloc(metadataSize);
                    if (metadataPtr === 0 || metadataPtr + metadataSize > this.wasm.HEAPU8.length) {
                        if (metadataPtr !== 0) this.wasm._free(metadataPtr);
                        metadataPtr = 0;
                        throw new Error(`Could not allocate memory to read ${filename} metadata.`);
                    }
                    const metadataResult = this.wasm._vfs_read_metadata(
                        namePtr,
                        metadataPtr,
                        metadataSize
                    );
                    if (metadataResult === -2) {
                        throw new DiskIntegrityError(filename, 'metadata');
                    }
                    if (metadataResult !== 0) {
                        throw new Error(`Could not read metadata for ${filename}.`);
                    }
                    const metadataBytes = this.wasm.HEAPU8.slice(metadataPtr, metadataPtr + metadataSize);
                    try {
                        metadata = JSON.parse(new TextDecoder().decode(metadataBytes));
                    } catch (error) {
                        this.logger.warn(`Ignoring invalid metadata stored with ${filename}.`, error);
                    }
                }
            }
            return { bytes, metadata };
        } finally {
            if (namePtr) this.wasm._free(namePtr);
            if (outBufferPtr) this.wasm._free(outBufferPtr);
            if (metadataPtr) this.wasm._free(metadataPtr);
        }
    }

    async verifyFileIntegrity(filename, catalogId = 0) {
        let file;
        try {
            file = this.readFileWithMetadata(filename);
        } catch (error) {
            if (error?.code === 'DISK_INTEGRITY_ERROR') {
                return { status: 'corrupt', slug: this.getCatalogSlug(catalogId) };
            }
            throw error;
        }
        if (!file) return { status: 'corrupt', slug: this.getCatalogSlug(catalogId) };

        const slug = this.getCatalogSlug(catalogId) ??
            (typeof file.metadata?.slug === 'string' ? file.metadata.slug : null);
        const game = slug ? romIntegrityManifest.games[slug] : null;
        if (!game) return { status: 'unverified', slug };

        const result = await verifyRomMerkle(file.bytes, game);
        return {
            status: result.valid ? 'valid' : 'corrupt',
            slug,
            corruptedChunks: result.corruptedChunks
        };
    }

    getCatalogSlug(catalogId) {
        if (!Number.isInteger(catalogId) || catalogId <= 0) return null;
        return Object.entries(romIntegrityManifest.games)
            .find(([, game]) => game.id === catalogId)?.[0] ?? null;
    }

    deleteFile(filename) {
        let namePtr = 0;
        try {
            if (!isValidFilename(filename)) return false;
            namePtr = this._allocateString(filename);
            const result = this.wasm._vfs_delete(namePtr);
            return result === 0;
        } catch (err) {
            this.logger.error(`Failed to delete file ${filename}:`, err);
            return false;
        } finally {
            if (namePtr) this.wasm._free(namePtr);
        }
    }

    getFilesList() {
        const files = [];
        const maxFiles = this.wasm._fat_get_max_files();
        const namePtr = this.wasm._malloc(18);
        if (namePtr === 0 || namePtr + 18 > this.wasm.HEAPU8.length) {
            if (namePtr !== 0) this.wasm._free(namePtr);
            throw new Error('Could not allocate memory to list virtual-disk files.');
        }

        try {
            const decoder = new TextDecoder();
            for (let i = 0; i < maxFiles; i++) {
                const result = this.wasm._fat_get_entry_name(i, namePtr, 18);
                if (result < 0) {
                    throw new Error(`Could not read virtual-disk directory entry ${i}.`);
                }
                if (result === 1) {
                    const nameBytes = this.wasm.HEAPU8.subarray(namePtr, namePtr + 18);
                    const name = decoder.decode(nameBytes).split('\0', 1)[0];
                    const size = this.wasm._fat_get_entry_size(i);
                    const catalogId = typeof this.wasm._fat_get_entry_catalog_id === 'function'
                        ? this.wasm._fat_get_entry_catalog_id(i)
                        : 0;
                    files.push({ name, size, catalogId });
                }
            }
        } finally {
            this.wasm._free(namePtr);
        }
        return files;
    }

    getDiskSpaceInfo() {
        const total = 1024 * 1024;
        const free = this.wasm._fat_get_free_space_bytes();
        const used = total - free;
        return { total, free, used };
    }

    getMaxFileSize() {
        return typeof this.wasm._fat_get_max_file_size === 'function'
            ? this.wasm._fat_get_max_file_size()
            : LEGACY_MAX_FILE_SIZE;
    }
}