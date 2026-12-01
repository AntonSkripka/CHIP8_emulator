#include "fat.h"
#include <string.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdlib.h>
#include <emscripten.h>

static void safe_copy_filename(char* dest, const char* src) {
    size_t length = strlen(src);
    memcpy(dest, src, length);
    memset(dest + length, 0, 18 - length);
}

static size_t filename_length(const char* name) {
    size_t length = 0;
    while (length <= 17 && name[length] != '\0') length++;
    return length;
}

static bool match_filename(const char* entry_name, const char* search_name) {
    return strncmp(entry_name, search_name, 18) == 0;
}

static FAT_DirEntry* find_directory_entry(const char* name) {
    if (name == NULL || name[0] == '\0' || filename_length(name) > 17) return NULL;

    int max_files = fat_get_max_files();
    for (int i = 0; i < max_files; i++) {
        FAT_DirEntry* entry = fat_get_directory_entry(i);
        if (entry != NULL && entry->is_used && match_filename(entry->filename, name)) {
            return entry;
        }
    }
    return NULL;
}

EMSCRIPTEN_KEEPALIVE
int vfs_delete(const char* name) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL) return -1;
    if (!fat_verify_entry_checksum(entry)) return -2;

    fat_free_chain(entry->start_cluster);
    if (entry->metadata_size > 0) {
        fat_free_chain(entry->metadata_start_cluster);
    }

    entry->is_used = 0;
    entry->file_size = 0;
    entry->start_cluster = 0xFFFF;
    entry->metadata_size = 0;
    entry->metadata_start_cluster = FAT_ENTRY_NO_METADATA;
    entry->catalog_id = 0;
    entry->data_crc32 = 0;
    entry->metadata_crc32 = 0;
    memset(entry->reserved, 0, sizeof(entry->reserved));
    memset(entry->filename, 0, sizeof(entry->filename));
    fat_update_entry_checksum(entry);

    void mark_disk_as_dirty(void);
    mark_disk_as_dirty();
    return 0;
}

static int vfs_write_internal(
    const char* name,
    const uint8_t* data,
    uint32_t size,
    const uint8_t* metadata,
    uint32_t metadata_size,
    bool preserve_existing_metadata)
{
    if (name == NULL || name[0] == '\0' || filename_length(name) > 17 ||
        data == NULL || size == 0 || (metadata_size > 0 && metadata == NULL)) return -1;

    FAT_DirEntry* existing = find_directory_entry(name);

    int free_slot = -1;
    int max_files = fat_get_max_files();
    if (existing != NULL) {
        for (int i = 0; i < max_files; i++) {
            if (fat_get_directory_entry(i) == existing) {
                free_slot = i;
                break;
            }
        }
    } else {
        for (int i = 0; i < max_files; i++) {
            FAT_DirEntry* entry = fat_get_directory_entry(i);
            if (entry != NULL && !entry->is_used) {
                free_slot = i;
                break;
            }
        }
    }

    if (free_slot == -1) return -2;
    if (existing != NULL && !fat_verify_entry_checksum(existing)) return -3;

    uint16_t start_cluster = fat_write_data(data, size);
    if (start_cluster == 0xFFFF) return -1;

    uint16_t metadata_start_cluster = FAT_ENTRY_NO_METADATA;
    if (!preserve_existing_metadata && metadata_size > 0) {
        metadata_start_cluster = fat_write_data(metadata, metadata_size);
        if (metadata_start_cluster == FAT_ERROR_NO_SPACE) {
            fat_free_chain(start_cluster);
            return -1;
        }
    }

    if (existing != NULL) {
        const uint16_t old_metadata_start = existing->metadata_start_cluster;
        const uint32_t old_metadata_size = existing->metadata_size;
        fat_free_chain(existing->start_cluster);
        if (!preserve_existing_metadata && old_metadata_size > 0) {
            fat_free_chain(old_metadata_start);
        }
    }

    FAT_DirEntry* entry = fat_get_directory_entry(free_slot);
    if (entry == NULL) {
        fat_free_chain(start_cluster);
        if (!preserve_existing_metadata && metadata_size > 0) {
            fat_free_chain(metadata_start_cluster);
        }
        return -1;
    }
    safe_copy_filename(entry->filename, name);
    entry->file_size = size;
    entry->start_cluster = start_cluster;
    entry->is_used = 1;
    entry->data_crc32 = fat_crc32(data, size);
    if (!preserve_existing_metadata || existing == NULL) {
        entry->metadata_size = metadata_size;
        entry->metadata_start_cluster = metadata_start_cluster;
        entry->metadata_crc32 = metadata_size > 0
            ? fat_crc32(metadata, metadata_size)
            : 0;
        entry->catalog_id = 0;
    }
    fat_update_entry_checksum(entry);

    void mark_disk_as_dirty(void);
    mark_disk_as_dirty(); 
    return 0;
}

EMSCRIPTEN_KEEPALIVE
int vfs_write(const char* name, const uint8_t* data, uint32_t size) {
    return vfs_write_internal(name, data, size, NULL, 0, true);
}

EMSCRIPTEN_KEEPALIVE
int vfs_write_with_metadata(
    const char* name,
    const uint8_t* data,
    uint32_t size,
    const uint8_t* metadata,
    uint32_t metadata_size)
{
    return vfs_write_internal(name, data, size, metadata, metadata_size, false);
}

EMSCRIPTEN_KEEPALIVE
uint32_t vfs_get_file_size(const char* name) {
    FAT_DirEntry* entry = find_directory_entry(name);
    return (entry != NULL && entry->file_size <= fat_get_max_file_size())
        ? entry->file_size
        : 0;
}

EMSCRIPTEN_KEEPALIVE
int vfs_read(const char* name, uint8_t* out_buffer, uint32_t capacity) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL || out_buffer == NULL || entry->file_size == 0 ||
        entry->file_size > capacity) return -1;

    if (!fat_verify_entry_checksum(entry)) return -2;
    uint8_t* temporary = malloc(entry->file_size);
    if (temporary == NULL) return -1;

    const bool read_successfully = fat_read_data(
        entry->start_cluster,
        entry->file_size,
        temporary,
        entry->file_size);
    const bool checksum_matches = read_successfully &&
        fat_crc32(temporary, entry->file_size) == entry->data_crc32;
    if (checksum_matches) memcpy(out_buffer, temporary, entry->file_size);
    free(temporary);
    return checksum_matches ? 0 : -2;
}

EMSCRIPTEN_KEEPALIVE
uint32_t vfs_get_metadata_size(const char* name) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL || entry->metadata_size > fat_get_max_file_size()) return 0;
    return entry->metadata_size;
}

EMSCRIPTEN_KEEPALIVE
int vfs_read_metadata(const char* name, uint8_t* out_buffer, uint32_t capacity) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL || entry->metadata_size == 0 || out_buffer == NULL ||
        entry->metadata_size > capacity ||
        entry->metadata_size > fat_get_max_file_size()) {
        return -1;
    }
    if (!fat_verify_entry_checksum(entry)) return -2;
    uint8_t* temporary = malloc(entry->metadata_size);
    if (temporary == NULL) return -1;

    const bool read_successfully = fat_read_data(
        entry->metadata_start_cluster,
        entry->metadata_size,
        temporary,
        entry->metadata_size);
    const bool checksum_matches = read_successfully &&
        fat_crc32(temporary, entry->metadata_size) == entry->metadata_crc32;
    if (checksum_matches) memcpy(out_buffer, temporary, entry->metadata_size);
    free(temporary);
    return checksum_matches ? 0 : -2;
}

EMSCRIPTEN_KEEPALIVE
int vfs_write_metadata(const char* name, const uint8_t* metadata, uint32_t metadata_size) {
    if (metadata == NULL || metadata_size == 0 ||
        metadata_size > fat_get_max_file_size()) return -1;

    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL) return -1;
    if (!fat_verify_entry_checksum(entry)) return -3;

    const uint16_t new_metadata_start = fat_write_data(metadata, metadata_size);
    if (new_metadata_start == FAT_ERROR_NO_SPACE) return -2;

    if (entry->metadata_size > 0) {
        fat_free_chain(entry->metadata_start_cluster);
    }
    entry->metadata_size = metadata_size;
    entry->metadata_start_cluster = new_metadata_start;
    entry->metadata_crc32 = fat_crc32(metadata, metadata_size);
    fat_update_entry_checksum(entry);

    void mark_disk_as_dirty(void);
    mark_disk_as_dirty();
    return 0;
}

EMSCRIPTEN_KEEPALIVE
int vfs_delete_metadata(const char* name) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL) return -1;
    if (!fat_verify_entry_checksum(entry)) return -2;

    if (entry->metadata_size > 0) {
        fat_free_chain(entry->metadata_start_cluster);
    }
    if (entry->metadata_size != 0 ||
        entry->metadata_start_cluster != FAT_ENTRY_NO_METADATA) {
        entry->metadata_size = 0;
        entry->metadata_start_cluster = FAT_ENTRY_NO_METADATA;
        entry->metadata_crc32 = 0;
        fat_update_entry_checksum(entry);
        void mark_disk_as_dirty(void);
        mark_disk_as_dirty();
    }
    return 0;
}

EMSCRIPTEN_KEEPALIVE
int vfs_set_catalog_id(const char* name, uint32_t catalog_id) {
    FAT_DirEntry* entry = find_directory_entry(name);
    if (entry == NULL || !fat_verify_entry_checksum(entry)) return -1;
    entry->catalog_id = catalog_id;
    fat_update_entry_checksum(entry);
    void mark_disk_as_dirty(void);
    mark_disk_as_dirty();
    return 0;
}