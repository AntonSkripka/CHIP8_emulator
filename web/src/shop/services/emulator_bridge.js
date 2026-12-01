import romIntegrityManifest from '../../storage/rom_integrity_manifest.json' with { type: 'json' };
import { verifyRomMerkle } from '../../storage/rom_integrity.js';

export class EmulatorBridge {
    constructor({
        disk,
        emulator,
        refreshDisk,
        fetchRef = fetch,
        baseUrl,
        documentRef = document,
        onLaunch = () => {}
    }) {
        this.disk = disk;
        this.emulator = emulator;
        this.refreshDisk = refreshDisk;
        this.fetch = fetchRef;
        this.baseUrl = baseUrl;
        this.document = documentRef;
        this.onLaunch = onLaunch;
        this.catalogPromise = null;
    }

    async loadCatalog() {
        if (this.catalogPromise) return this.catalogPromise;
        this.catalogPromise = this.fetchCatalog();
        try {
            return await this.catalogPromise;
        } catch (error) {
            this.catalogPromise = null;
            throw error;
        }
    }

    async fetchCatalog() {
        const [programsResponse, authorsResponse] = await Promise.all([
            this.fetch(this.assetUrl('programs.json')),
            this.fetch(this.assetUrl('authors.json'))
        ]);
        if (!programsResponse.ok || !authorsResponse.ok) {
            throw new Error('Could not load game catalog metadata.');
        }

        const [programs, authors] = await Promise.all([
            programsResponse.json(),
            authorsResponse.json()
        ]);
        if (!programs || typeof programs !== 'object' || Array.isArray(programs) ||
            !authors || typeof authors !== 'object' || Array.isArray(authors)) {
            throw new TypeError('Game catalog metadata has an invalid format.');
        }
        return { programs, authors };
    }

    async loadGame(slug, options = {}) {
        const bytes = await this.fetchRom(slug);
        this.emulator.reset();
        this.emulator.loadRom(bytes, options);
        this.onLaunch();
    }

    async saveGame(slug, metadata = null) {
        const bytes = await this.fetchRom(slug);
        const filename = this.createDiskFilename(slug);
        const gameMetadata = metadata ? { ...metadata, slug } : { slug };
        if (!this.disk.writeFile(filename, bytes, gameMetadata)) {
            throw new Error(`Could not save ${filename} to the virtual disk.`);
        }
        this.refreshDisk();
        return filename;
    }

    async restoreGame(filename, slug) {
        const { programs } = await this.loadCatalog();
        const game = programs[slug];
        if (!game || (game.platform &&
            (typeof game.platform !== 'string' || game.platform.toLowerCase() !== 'chip8'))) {
            throw new Error(`The game "${slug}" is not available as a CHIP-8 store ROM.`);
        }
        if (!romIntegrityManifest.games[slug]) {
            throw new Error(`The game "${slug}" has no trusted integrity record and cannot be restored.`);
        }

        const bytes = await this.fetchRom(slug);
        const metadata = { ...game, slug };
        if (!this.disk.writeFile(filename, bytes, metadata)) {
            throw new Error(`Could not restore ${filename} from the game store.`);
        }
        this.refreshDisk();
        return filename;
    }

    assetUrl(path) {
        return new URL(path, new URL(this.baseUrl, this.document.baseURI)).toString();
    }

    async fetchRom(slug) {
        const response = await this.fetch(this.assetUrl(`roms/${encodeURIComponent(slug)}.ch8`));
        if (!response.ok) {
            throw new Error(`Could not load ROM "${slug}" (${response.status}).`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const game = romIntegrityManifest.games[slug];
        if (!game) {
            throw new Error(`The game "${slug}" has no trusted integrity record.`);
        }
        const result = await verifyRomMerkle(bytes, game);
        if (!result.valid) {
            throw new Error(`The game-store ROM "${slug}" failed its SHA-256 integrity check.`);
        }
        return bytes;
    }

    createDiskFilename(slug) {
        const existingNames = new Set(this.disk.getFilesList().map(({ name }) => name.toUpperCase()));
        const base = slug.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12) || 'GAME';
        const extension = '.CH8';

        for (let suffix = 1; suffix <= 64; suffix += 1) {
            const collisionSuffix = suffix === 1 ? '' : `-${suffix}`;
            const filename = `${base.slice(0, 17 - extension.length - collisionSuffix.length)}${collisionSuffix}${extension}`;
            if (!existingNames.has(filename)) return filename;
        }
        throw new Error('Could not find a free filename for this game on the virtual disk.');
    }
}
