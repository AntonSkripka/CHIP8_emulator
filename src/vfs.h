#ifndef VFS_H
#define VFS_H
#include "fat.h"

int vfs_init(void);
int vfs_write(const char* name, const uint8_t* data, uint32_t size);
int vfs_write_with_metadata(
    const char* name,
    const uint8_t* data,
    uint32_t size,
    const uint8_t* metadata,
    uint32_t metadata_size);
uint32_t vfs_get_file_size(const char* name);
int vfs_read(const char* name, uint8_t* out_buffer, uint32_t capacity);
uint32_t vfs_get_metadata_size(const char* name);
int vfs_read_metadata(const char* name, uint8_t* out_buffer, uint32_t capacity);
int vfs_write_metadata(const char* name, const uint8_t* metadata, uint32_t metadata_size);
int vfs_delete_metadata(const char* name);
int vfs_set_catalog_id(const char* name, uint32_t catalog_id);
int vfs_delete(const char* name);

#endif