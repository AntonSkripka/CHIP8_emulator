#include <stdint.h>
#include <stdbool.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <emscripten.h>
#include "disk_storage.h"
#include "fat.h"

#define FAT_TABLE_OFFSET SECTOR_SIZE
#define ROOT_DIRECTORY_OFFSET (FAT_TABLE_OFFSET + FAT_TABLE_BYTES)
#define ROOT_DIRECTORY_BYTES (MAX_FILES * sizeof(FAT_DirEntry))
#define DATA_AREA_OFFSET (ROOT_DIRECTORY_OFFSET + ROOT_DIRECTORY_BYTES)

#define LEGACY_FAT_BYTES 4096
#define LEGACY_ROOT_DIRECTORY_OFFSET (SECTOR_SIZE + LEGACY_FAT_BYTES)
#define LEGACY_DATA_AREA_OFFSET (LEGACY_ROOT_DIRECTORY_OFFSET + 2048)
#define LEGACY_CLUSTER_COUNT ((DISK_SIZE - LEGACY_DATA_AREA_OFFSET) / CLUSTER_SIZE)
#define LEGACY_FAT_ENTRY_COUNT (LEGACY_FAT_BYTES / sizeof(uint16_t))

typedef struct __attribute__((packed)) {
    char filename[18];
    uint32_t file_size;
    uint16_t start_cluster;
    uint8_t is_used;
    uint8_t reserved[7];
} LegacyFAT_DirEntry;

typedef struct {
    char filename[18];
    uint32_t file_size;
    uint16_t start_cluster;
    uint32_t data_offset;
} LegacyFile;

static FAT_BootSector* boot_sector;
static uint16_t* fat_table;
static FAT_DirEntry* root_directory;
static uint8_t* data_area;

static uint16_t total_disk_clusters = 0;

uint32_t fat_crc32(const uint8_t* data, uint32_t size) {
    uint32_t crc = 0xFFFFFFFFu;
    for (uint32_t index = 0; index < size; index++) {
        crc ^= data[index];
        for (uint8_t bit = 0; bit < 8; bit++) {
            const uint32_t mask = (uint32_t)-(int32_t)(crc & 1u);
            crc = (crc >> 1) ^ (0xEDB88320u & mask);
        }
    }
    return ~crc;
}

void fat_update_entry_checksum(FAT_DirEntry* entry) {
    if (entry == NULL) return;
    entry->entry_crc32 = 0;
    entry->entry_crc32 = fat_crc32((const uint8_t*)entry, sizeof(*entry));
}

bool fat_verify_entry_checksum(const FAT_DirEntry* entry) {
    if (entry == NULL) return false;
    FAT_DirEntry copy = *entry;
    const uint32_t expected = copy.entry_crc32;
    copy.entry_crc32 = 0;
    return fat_crc32((const uint8_t*)&copy, sizeof(copy)) == expected;
}

static bool is_new_format(void) {
    return strncmp(boot_sector->magic, "CH8F", 4) == 0 &&
        boot_sector->version == FAT_VERSION &&
        boot_sector->total_clusters == total_disk_clusters &&
        boot_sector->root_dir_offset == ROOT_DIRECTORY_OFFSET &&
        boot_sector->data_area_offset == DATA_AREA_OFFSET &&
        boot_sector->fat_size_bytes == FAT_TABLE_BYTES &&
        boot_sector->directory_entry_size == sizeof(FAT_DirEntry) &&
        boot_sector->max_files == MAX_FILES;
}

static bool is_v2_format(void) {
    return strncmp(boot_sector->magic, "CH8F", 4) == 0 &&
        boot_sector->version == FAT_VERSION_WITHOUT_INTEGRITY &&
        boot_sector->total_clusters == total_disk_clusters &&
        boot_sector->root_dir_offset == ROOT_DIRECTORY_OFFSET &&
        boot_sector->data_area_offset == DATA_AREA_OFFSET &&
        boot_sector->fat_size_bytes == FAT_TABLE_BYTES &&
        boot_sector->directory_entry_size == sizeof(FAT_DirEntry) &&
        boot_sector->max_files == MAX_FILES;
}

static bool is_legacy_format(const uint8_t* image) {
    const FAT_BootSector* legacy_boot = (const FAT_BootSector*)image;
    return strncmp(legacy_boot->magic, "CH8F", 4) == 0 &&
        legacy_boot->total_clusters == LEGACY_CLUSTER_COUNT &&
        legacy_boot->root_dir_offset == LEGACY_ROOT_DIRECTORY_OFFSET &&
        legacy_boot->data_area_offset == LEGACY_DATA_AREA_OFFSET;
}

static bool is_blank_disk(const uint8_t* image) {
    for (uint32_t i = 0; i < DISK_SIZE; i++) {
        if (image[i] != 0) return false;
    }
    return true;
}

static bool is_valid_cluster(uint16_t cluster) {
    return cluster >= 2 && cluster < total_disk_clusters;
}

void init_fs_pointers() {
    uint8_t* base = get_disk_memory_ptr();
    
    boot_sector = (FAT_BootSector*)base;
    fat_table = (uint16_t*)(base + FAT_TABLE_OFFSET);
    root_directory = (FAT_DirEntry*)(base + ROOT_DIRECTORY_OFFSET);
    data_area = base + DATA_AREA_OFFSET;
    total_disk_clusters = (DISK_SIZE - DATA_AREA_OFFSET) / CLUSTER_SIZE;
}

void format_disk() {
    clear_disk_memory();
    init_fs_pointers();

    memcpy(boot_sector->magic, "CH8F", 4);
    boot_sector->total_clusters = total_disk_clusters;
    boot_sector->free_clusters = total_disk_clusters - 2;
    boot_sector->root_dir_offset = ROOT_DIRECTORY_OFFSET;
    boot_sector->data_area_offset = DATA_AREA_OFFSET;
    boot_sector->version = FAT_VERSION;
    boot_sector->fat_size_bytes = FAT_TABLE_BYTES;
    boot_sector->directory_entry_size = sizeof(FAT_DirEntry);
    boot_sector->max_files = MAX_FILES;
    
    fat_table[0] = 0xFFF8;
    fat_table[1] = 0xFFFF;
    
    mark_disk_as_dirty();
    printf("Format complete. Available clusters: %d\n", total_disk_clusters - 2);
}

EMSCRIPTEN_KEEPALIVE
int vfs_init() {
    init_fs_pointers();
    if (is_new_format()) {
        fat_recount_free_clusters();
        return 0;
    }

    uint8_t* disk = get_disk_memory_ptr();
    if (is_v2_format()) {
        return fat_migrate_v2_disk();
    }
    if (is_legacy_format(disk)) {
        const int migration_result = fat_migrate_legacy_disk();
        if (migration_result != 1) return -1;
        return 1;
    }

    if (is_blank_disk(disk)) {
        printf("Formatting disk...\n");
        format_disk();
        return 2;
    } else {
        printf("Unsupported or damaged disk image; refusing to format it.\n");
        return -1;
    }
}

static bool read_legacy_file(
    const uint8_t* image,
    const uint16_t* legacy_fat,
    uint16_t start_cluster,
    uint32_t file_size,
    uint8_t* output,
    uint8_t* claimed_clusters)
{
    if (file_size == 0 || output == NULL || claimed_clusters == NULL ||
        file_size > (LEGACY_CLUSTER_COUNT - 2) * CLUSTER_SIZE) {
        return false;
    }

    uint32_t remaining = file_size;
    uint16_t cluster = start_cluster;
    const uint32_t clusters_needed = (file_size + CLUSTER_SIZE - 1) / CLUSTER_SIZE;

    for (uint32_t visited = 0; visited < clusters_needed; visited++) {
        if (cluster < 2 || cluster >= LEGACY_CLUSTER_COUNT ||
            cluster >= LEGACY_FAT_ENTRY_COUNT ||
            legacy_fat[cluster] == FAT_ENTRY_FREE || claimed_clusters[cluster]) {
            return false;
        }
        claimed_clusters[cluster] = 1;

        const uint32_t bytes = remaining > CLUSTER_SIZE ? CLUSTER_SIZE : remaining;
        const uint32_t cluster_offset =
            LEGACY_DATA_AREA_OFFSET + ((uint32_t)cluster - 2) * CLUSTER_SIZE;
        memcpy(output, image + cluster_offset, bytes);
        output += bytes;
        remaining -= bytes;

        if (remaining > 0) {
            const uint16_t next_cluster = legacy_fat[cluster];
            if (next_cluster < 2 || next_cluster >= LEGACY_CLUSTER_COUNT) return false;
            cluster = next_cluster;
        } else if (legacy_fat[cluster] != FAT_ENTRY_EOF) {
            return false;
        }
    }

    return remaining == 0;
}

EMSCRIPTEN_KEEPALIVE
int fat_migrate_legacy_disk(void) {
    uint8_t* disk = get_disk_memory_ptr();
    if (disk == NULL || !is_legacy_format(disk)) return 0;

    uint8_t* legacy_image = malloc(DISK_SIZE);
    uint8_t* staged_data = malloc(DISK_SIZE);
    uint8_t* claimed_clusters = calloc(LEGACY_CLUSTER_COUNT, sizeof(*claimed_clusters));
    if (legacy_image == NULL || staged_data == NULL || claimed_clusters == NULL) {
        free(legacy_image);
        free(staged_data);
        free(claimed_clusters);
        return -1;
    }
    memcpy(legacy_image, disk, DISK_SIZE);

    const uint16_t* legacy_fat = (const uint16_t*)(legacy_image + SECTOR_SIZE);
    const LegacyFAT_DirEntry* legacy_directory =
        (const LegacyFAT_DirEntry*)(legacy_image + LEGACY_ROOT_DIRECTORY_OFFSET);
    LegacyFile files[MAX_FILES];
    uint32_t file_count = 0;
    uint32_t staged_size = 0;

    for (uint32_t i = 0; i < MAX_FILES; i++) {
        const LegacyFAT_DirEntry* old_entry = &legacy_directory[i];
        if (!old_entry->is_used) continue;

        const char* terminator = memchr(old_entry->filename, '\0', sizeof(old_entry->filename));
        if (terminator == NULL || terminator == old_entry->filename ||
            terminator - old_entry->filename > 17 ||
            old_entry->file_size == 0 ||
            old_entry->file_size > DISK_SIZE - LEGACY_DATA_AREA_OFFSET ||
            old_entry->file_size > DISK_SIZE - staged_size) {
            free(legacy_image);
            free(staged_data);
            free(claimed_clusters);
            return -1;
        }

        const uint32_t name_length = (uint32_t)(terminator - old_entry->filename);
        for (uint32_t previous = 0; previous < file_count; previous++) {
            if (strncmp(files[previous].filename, old_entry->filename, 18) == 0) {
                free(legacy_image);
                free(staged_data);
                free(claimed_clusters);
                return -1;
            }
        }

        LegacyFile* file = &files[file_count];
        memcpy(file->filename, old_entry->filename, name_length);
        file->filename[name_length] = '\0';
        file->file_size = old_entry->file_size;
        file->start_cluster = old_entry->start_cluster;
        file->data_offset = staged_size;
        if (!read_legacy_file(
                legacy_image,
                legacy_fat,
                file->start_cluster,
                file->file_size,
                staged_data + staged_size,
                claimed_clusters)) {
            free(legacy_image);
            free(staged_data);
            free(claimed_clusters);
            return -1;
        }
        staged_size += file->file_size;
        file_count++;
    }

    init_fs_pointers();
    format_disk();
    for (uint32_t i = 0; i < file_count; i++) {
        LegacyFile* file = &files[i];
        const uint16_t start_cluster = fat_write_data(
            staged_data + file->data_offset,
            file->file_size);
        if (start_cluster == FAT_ERROR_NO_SPACE) {
            memcpy(disk, legacy_image, DISK_SIZE);
            init_fs_pointers();
            free(legacy_image);
            free(staged_data);
            free(claimed_clusters);
            printf("Legacy disk migration failed; original disk was restored.\n");
            return -1;
        }

        FAT_DirEntry* new_entry = &root_directory[i];
        memcpy(new_entry->filename, file->filename, sizeof(new_entry->filename));
        new_entry->file_size = file->file_size;
        new_entry->start_cluster = start_cluster;
        new_entry->metadata_size = 0;
        new_entry->metadata_start_cluster = FAT_ENTRY_NO_METADATA;
        new_entry->is_used = 1;
        new_entry->catalog_id = 0;
        new_entry->data_crc32 = fat_crc32(
            staged_data + file->data_offset,
            file->file_size);
        new_entry->metadata_crc32 = 0;
        fat_update_entry_checksum(new_entry);
    }

    mark_disk_as_dirty();
    free(legacy_image);
    free(staged_data);
    free(claimed_clusters);
    printf("Legacy disk migrated to format version %d (%u files).\n",
        FAT_VERSION, file_count);
    return 1;
}


static uint16_t find_free_cluster() {
    for (uint16_t i = 2; i < total_disk_clusters; i++) {
        if (fat_table[i] == FAT_ENTRY_FREE) {
            return i;
        }
    }
    return FAT_ERROR_NO_SPACE;
}

static inline uint8_t* get_cluster_address(uint16_t cluster) {
    return data_area + ((cluster - 2) * CLUSTER_SIZE);
}

static void write_cluster_payload(uint16_t cluster, const uint8_t* source, uint32_t size) {
    if (!is_valid_cluster(cluster) || source == NULL || size > CLUSTER_SIZE) {
        return;
    }

    uint8_t* dest = get_cluster_address(cluster);
    memcpy(dest, source, size);
    
    if (size < CLUSTER_SIZE) {
        memset(dest + size, 0, CLUSTER_SIZE - size);
    }
}

uint16_t fat_write_data(const uint8_t* data, uint32_t size) {
    if (size == 0 || data == NULL || boot_sector == NULL || fat_table == NULL ||
        total_disk_clusters < 2) {
        return FAT_ERROR_NO_SPACE;
    }

    const uint32_t max_file_size = ((uint32_t)total_disk_clusters - 2) * CLUSTER_SIZE;
    if (size > max_file_size) return FAT_ERROR_NO_SPACE;
    uint32_t needed_clusters = (size + CLUSTER_SIZE - 1) / CLUSTER_SIZE;
    if (needed_clusters > boot_sector->free_clusters) {
        return FAT_ERROR_NO_SPACE; 
    }

    uint16_t first_cluster = FAT_ERROR_NO_SPACE;
    uint16_t current_cluster = FAT_ERROR_NO_SPACE;
    const uint8_t* data_ptr = data;
    uint32_t bytes_remaining = size;

    for (uint32_t i = 0; i < needed_clusters; i++) {
        uint16_t next_free = find_free_cluster();
        if (next_free == FAT_ERROR_NO_SPACE) {
            if (first_cluster != FAT_ERROR_NO_SPACE) {
                fat_free_chain(first_cluster);
            }
            return FAT_ERROR_NO_SPACE; 
        }

        if (first_cluster == FAT_ERROR_NO_SPACE) {
            first_cluster = next_free;
        } else {
            fat_table[current_cluster] = next_free;
        }

        current_cluster = next_free;
        fat_table[current_cluster] = FAT_ENTRY_EOF;

        uint32_t bytes_to_write = (bytes_remaining > CLUSTER_SIZE) ? CLUSTER_SIZE : bytes_remaining;
        write_cluster_payload(current_cluster, data_ptr, bytes_to_write);

        data_ptr += bytes_to_write;
        bytes_remaining -= bytes_to_write;
        boot_sector->free_clusters--;
    }

    mark_disk_as_dirty(); 
    return first_cluster;
}

bool fat_read_data(uint16_t start_cluster, uint32_t size, uint8_t* out_buffer, uint32_t capacity) {
    if (size == 0 || out_buffer == NULL || size > capacity ||
        boot_sector == NULL || fat_table == NULL || total_disk_clusters < 2 ||
        !is_valid_cluster(start_cluster)) {
        return false;
    }

    const uint32_t max_file_size = ((uint32_t)total_disk_clusters - 2) * CLUSTER_SIZE;
    if (size > max_file_size) return false;
    const uint32_t needed_clusters = 1 + (size - 1) / CLUSTER_SIZE;
    if (needed_clusters > (uint32_t)total_disk_clusters - 2) return false;

    uint16_t current_cluster = start_cluster;
    uint32_t bytes_remaining = size;
    uint8_t* dest_ptr = out_buffer;

    for (uint32_t visited = 0; bytes_remaining > 0 && visited < needed_clusters; visited++) {
        if (!is_valid_cluster(current_cluster) || fat_table[current_cluster] == FAT_ENTRY_FREE) {
            return false;
        }

        uint32_t bytes_to_read = (bytes_remaining > CLUSTER_SIZE) ? CLUSTER_SIZE : bytes_remaining;
        
        const uint8_t* cluster_ptr = get_cluster_address(current_cluster);
        memcpy(dest_ptr, cluster_ptr, bytes_to_read);

        dest_ptr += bytes_to_read;
        bytes_remaining -= bytes_to_read;

        if (bytes_remaining == 0) {
            return fat_table[current_cluster] == FAT_ENTRY_EOF;
        }

        uint16_t next_cluster = fat_table[current_cluster];

        if (next_cluster == FAT_ENTRY_EOF || !is_valid_cluster(next_cluster)) {
            return false;
        }
        current_cluster = next_cluster;
    }

    return false;
}

static bool read_chain_with_ownership(
    uint16_t start_cluster,
    uint32_t size,
    uint8_t* output,
    uint8_t* claimed_clusters)
{
    if (size == 0 || output == NULL || claimed_clusters == NULL) return false;

    const uint32_t needed_clusters = (size + CLUSTER_SIZE - 1) / CLUSTER_SIZE;
    uint32_t remaining = size;
    uint16_t cluster = start_cluster;

    for (uint32_t index = 0; index < needed_clusters; index++) {
        if (!is_valid_cluster(cluster) || claimed_clusters[cluster] ||
            fat_table[cluster] == FAT_ENTRY_FREE) {
            return false;
        }
        claimed_clusters[cluster] = 1;

        const uint32_t bytes = remaining > CLUSTER_SIZE ? CLUSTER_SIZE : remaining;
        memcpy(output, get_cluster_address(cluster), bytes);
        output += bytes;
        remaining -= bytes;

        const uint16_t next_cluster = fat_table[cluster];
        if (index + 1 == needed_clusters) {
            return remaining == 0 && next_cluster == FAT_ENTRY_EOF;
        }
        if (next_cluster == FAT_ENTRY_EOF || !is_valid_cluster(next_cluster)) return false;
        cluster = next_cluster;
    }
    return false;
}

EMSCRIPTEN_KEEPALIVE
int fat_migrate_v2_disk(void) {
    uint8_t* disk = get_disk_memory_ptr();
    if (disk == NULL || !is_v2_format()) return 0;

    uint8_t* backup = malloc(DISK_SIZE);
    uint8_t* claimed_clusters = calloc(total_disk_clusters, sizeof(uint8_t));
    if (backup == NULL || claimed_clusters == NULL) {
        free(backup);
        free(claimed_clusters);
        return -1;
    }
    memcpy(backup, disk, DISK_SIZE);

    int result = -1;
    for (uint32_t index = 0; index < MAX_FILES; index++) {
        FAT_DirEntry* entry = &root_directory[index];
        if (!entry->is_used) continue;

        const char* terminator = memchr(entry->filename, '\0', sizeof(entry->filename));
        if (terminator == NULL || terminator == entry->filename ||
            terminator - entry->filename > 17 || entry->file_size == 0 ||
            entry->file_size > fat_get_max_file_size() ||
            entry->metadata_size > fat_get_max_file_size()) {
            goto migration_failed;
        }
        for (uint32_t previous = 0; previous < index; previous++) {
            const FAT_DirEntry* previous_entry = &root_directory[previous];
            if (previous_entry->is_used &&
                strncmp(previous_entry->filename, entry->filename, 18) == 0) {
                goto migration_failed;
            }
        }

        uint8_t* file_data = malloc(entry->file_size);
        uint8_t* metadata = entry->metadata_size > 0
            ? malloc(entry->metadata_size)
            : NULL;
        if (file_data == NULL || (entry->metadata_size > 0 && metadata == NULL)) {
            free(file_data);
            free(metadata);
            goto migration_failed;
        }

        const bool valid_file_chain = read_chain_with_ownership(
            entry->start_cluster,
            entry->file_size,
            file_data,
            claimed_clusters);
        const bool valid_metadata_chain = entry->metadata_size == 0
            ? true
            : read_chain_with_ownership(
                entry->metadata_start_cluster,
                entry->metadata_size,
                metadata,
                claimed_clusters);
        if (!valid_file_chain || !valid_metadata_chain) {
            free(file_data);
            free(metadata);
            goto migration_failed;
        }

        entry->catalog_id = 0;
        entry->data_crc32 = fat_crc32(file_data, entry->file_size);
        entry->metadata_crc32 = entry->metadata_size > 0
            ? fat_crc32(metadata, entry->metadata_size)
            : 0;
        memset(entry->reserved, 0, sizeof(entry->reserved));
        if (entry->metadata_size == 0) {
            entry->metadata_start_cluster = FAT_ENTRY_NO_METADATA;
        }
        fat_update_entry_checksum(entry);
        free(file_data);
        free(metadata);
    }

    boot_sector->version = FAT_VERSION;
    mark_disk_as_dirty();
    result = 1;
    goto migration_complete;

migration_failed:
    memcpy(disk, backup, DISK_SIZE);
    init_fs_pointers();

migration_complete:
    free(backup);
    free(claimed_clusters);
    return result;
}

void fat_free_chain(uint16_t start_cluster) {
    if (fat_table == NULL || boot_sector == NULL || !is_valid_cluster(start_cluster)) return;

    uint16_t current_cluster = start_cluster;
    
    for (uint32_t visited = 0; visited < (uint32_t)total_disk_clusters - 2; visited++) {
        if (!is_valid_cluster(current_cluster)) break;

        if (fat_table[current_cluster] == FAT_ENTRY_FREE) break;
        uint16_t next_cluster = fat_table[current_cluster];

        fat_table[current_cluster] = FAT_ENTRY_FREE;

        if (boot_sector->free_clusters < (uint16_t)(total_disk_clusters - 2)) {
            boot_sector->free_clusters++;
        }
        
        if (next_cluster == FAT_ENTRY_FREE || !is_valid_cluster(next_cluster)) {
            break;
        }
        
        current_cluster = next_cluster;
    }
    
    mark_disk_as_dirty();
}

void fat_recount_free_clusters(void) {
    if (fat_table == NULL || boot_sector == NULL || total_disk_clusters < 2) return;

    uint16_t free_clusters = 0;
    for (uint16_t cluster = 2; cluster < total_disk_clusters; cluster++) {
        if (fat_table[cluster] == FAT_ENTRY_FREE) free_clusters++;
    }

    if (boot_sector->free_clusters != free_clusters) {
        boot_sector->free_clusters = free_clusters;
        mark_disk_as_dirty();
    }
}

FAT_DirEntry* fat_get_directory_entry(int index) {
    if (index < 0 || index >= MAX_FILES || root_directory == NULL) {
        return NULL;
    }
    return &root_directory[index];
}

EMSCRIPTEN_KEEPALIVE
int fat_get_entry_name(int index, char* out_name, uint32_t capacity) {
    if (index < 0 || index >= MAX_FILES || out_name == NULL || capacity < 18 || root_directory == NULL) {
        return -1;
    }

    FAT_DirEntry* entry = &root_directory[index];
    if (!entry->is_used) {
        out_name[0] = '\0';
        return 0;
    }

    memcpy(out_name, entry->filename, sizeof(entry->filename));
    out_name[17] = '\0';
    return 1;
}

EMSCRIPTEN_KEEPALIVE
int fat_get_max_files(void) {
    return MAX_FILES;
}

EMSCRIPTEN_KEEPALIVE
uint32_t fat_get_entry_size(int index) {
    if (index < 0 || index >= MAX_FILES || root_directory == NULL) return 0;
    if (!root_directory[index].is_used) return 0;
    if (total_disk_clusters < 2) return 0;

    return root_directory[index].file_size <= fat_get_max_file_size()
        ? root_directory[index].file_size
        : 0;
}

EMSCRIPTEN_KEEPALIVE
uint32_t fat_get_max_file_size(void) {
    if (total_disk_clusters < 2) return 0;
    return ((uint32_t)total_disk_clusters - 2) * CLUSTER_SIZE;
}

EMSCRIPTEN_KEEPALIVE
uint32_t fat_get_free_space_bytes(void) {
    if (boot_sector == NULL) return 0;
    return (uint32_t)boot_sector->free_clusters * CLUSTER_SIZE;
}

EMSCRIPTEN_KEEPALIVE
uint32_t fat_get_entry_catalog_id(int index) {
    if (index < 0 || index >= MAX_FILES || root_directory == NULL) return 0;
    if (!root_directory[index].is_used) return 0;
    if (!fat_verify_entry_checksum(&root_directory[index])) return 0;
    return root_directory[index].catalog_id;
}