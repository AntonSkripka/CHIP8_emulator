export class DiskUiManager {
    constructor({
        disk,
        documentRef,
        fileListElement,
        diskHeaderElement,
        editor,
        confirmDelete,
        showAlert,
        onLoadSource,
        onRunRom,
        onRestoreFromStore,
        logger = console
    }) {
        this.disk = disk;
        this.document = documentRef;
        this.fileListElement = fileListElement;
        this.diskHeaderElement = diskHeaderElement;
        this.editor = editor;
        this.confirmDelete = confirmDelete;
        this.showAlert = showAlert;
        this.onLoadSource = onLoadSource;
        this.onRunRom = onRunRom;
        this.onRestoreFromStore = onRestoreFromStore;
        this.logger = logger;
        this.refreshVersion = 0;
    }

    async refresh() {
        if (!this.fileListElement) return;
        const refreshVersion = ++this.refreshVersion;

        const space = this.disk.getDiskSpaceInfo();
        if (this.diskHeaderElement) {
            this.diskHeaderElement.innerHTML = `
                <span>VIRTUAL DISK</span>
                <span class="disk-stats">Used: ${(space.used / 1024).toFixed(1)} KB / ${(space.total / 1024).toFixed(0)} KB</span>
            `;
        }

        const files = this.disk.getFilesList();
        this.fileListElement.innerHTML = '';

        if (files.length === 0) {
            this.fileListElement.innerHTML = '<li class="empty-disk">Disk is empty</li>';
            return;
        }

        const integrityChecks = [];
        files.forEach(file => {
            const li = this.document.createElement('li');
            li.className = 'file-item';

            const infoDiv = this.document.createElement('div');
            infoDiv.className = 'file-info';
            const infoSpan = this.document.createElement('span');
            infoSpan.textContent = `${file.name} [${file.size} bytes]`;
            const integritySpan = this.document.createElement('span');
            integritySpan.className = 'file-integrity';
            integritySpan.textContent = 'CHECKING...';
            infoDiv.appendChild(infoSpan);
            infoDiv.appendChild(integritySpan);

            const actionsDiv = this.document.createElement('div');
            actionsDiv.className = 'file-actions';

            const runBtn = this.document.createElement('button');
            runBtn.className = 'run-file-btn';
            runBtn.textContent = 'RUN';
            runBtn.disabled = true;
            runBtn.addEventListener('click', () => this.handleFileAction(file.name));

            const restoreBtn = this.document.createElement('button');
            restoreBtn.className = 'restore-file-btn';
            restoreBtn.textContent = 'RESTORE FROM STORE';
            restoreBtn.hidden = true;
            restoreBtn.addEventListener('click', async () => {
                if (!file.integrity?.slug || !this.onRestoreFromStore ||
                    !this.confirmDelete(
                        `Replace ${file.name} with the verified React-store ROM?`
                    )) {
                    return;
                }
                restoreBtn.disabled = true;
                restoreBtn.textContent = 'RESTORING...';
                try {
                    await this.onRestoreFromStore(file.name, file.integrity.slug);
                    await this.refresh();
                } catch (error) {
                    this.logger.error(`Could not restore ${file.name} from the game store:`, error);
                    this.showAlert(error.message || `Could not restore ${file.name} from the game store.`);
                    restoreBtn.disabled = false;
                    restoreBtn.textContent = 'RESTORE FROM STORE';
                }
            });

            const deleteBtn = this.document.createElement('button');
            deleteBtn.className = 'delete-file-btn';
            deleteBtn.textContent = 'DELETE';
            deleteBtn.addEventListener('click', () => {
                if (this.confirmDelete(`Delete ${file.name} from the virtual disk?`)) {
                    const wasDeleted = this.disk.deleteFile(file.name);
                    if (!wasDeleted) {
                        this.showAlert(`Could not delete ${file.name} from the virtual disk.`);
                        return;
                    }
                    this.refresh();
                }
            });

            actionsDiv.appendChild(runBtn);
            actionsDiv.appendChild(restoreBtn);
            actionsDiv.appendChild(deleteBtn);
            
            li.appendChild(infoDiv);
            li.appendChild(actionsDiv);
            
            this.fileListElement.appendChild(li);

            integrityChecks.push(this.disk.verifyFileIntegrity(file.name, file.catalogId)
                .then((integrity) => {
                    if (refreshVersion !== this.refreshVersion) return;
                    file.integrity = integrity;
                    integritySpan.textContent = integrity.status === 'valid'
                        ? 'VERIFIED'
                        : integrity.status === 'corrupt'
                            ? this.formatCorruptStatus(integrity)
                            : 'NOT A STORE ROM';
                    li.className = integrity.status === 'corrupt'
                        ? 'file-item is-corrupt'
                        : 'file-item';
                    runBtn.disabled = integrity.status === 'corrupt';
                    restoreBtn.hidden = integrity.status !== 'corrupt' ||
                        !integrity.slug || !this.onRestoreFromStore;
                })
                .catch((error) => {
                    if (refreshVersion !== this.refreshVersion) return;
                    integritySpan.textContent = 'CHECK FAILED';
                    runBtn.disabled = true;
                    this.logger.error(`Could not verify ${file.name}:`, error);
                }));
        });
        await Promise.all(integrityChecks);
    }

    formatCorruptStatus(integrity) {
        const chunks = integrity.corruptedChunks ?? [];
        return chunks.length > 0
            ? `CORRUPTED (BLOCKS ${chunks.map((index) => index + 1).join(', ')})`
            : 'CORRUPTED';
    }

    handleFileAction(filename) {
        let diskFile;
        try {
            diskFile = typeof this.disk.readFileWithMetadata === 'function'
                ? this.disk.readFileWithMetadata(filename)
                : { bytes: this.disk.readFile(filename), metadata: null };
        } catch (error) {
            if (error?.code === 'DISK_INTEGRITY_ERROR') {
                this.showAlert(`The file ${filename} is corrupted. Restore it from the game store.`);
                return;
            }
            throw error;
        }
        const romBytes = diskFile?.bytes;
        if (!romBytes || romBytes.length === 0) {
            this.showAlert('Could not read the file from the disk.');
            return;
        }

        if (filename.toLowerCase().endsWith('.asm') || filename.toLowerCase().endsWith('.chip')) {
            const decoder = new TextDecoder();
            const textCode = decoder.decode(romBytes);
            if (this.editor) {
                this.onLoadSource(textCode, filename);
                this.logger.log(`[VFS UI] Source file ${filename} loaded into the editor.`);
            }
        } else {
            this.onRunRom(romBytes, filename, diskFile.metadata);
            this.logger.log(`[VFS UI] Binary file ${filename} started successfully.`);
        }
    }
}