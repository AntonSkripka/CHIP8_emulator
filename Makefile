CC = emcc
SRC = src/chip8.c src/stack.c src/math_core.c src/numeric_alu.c src/disk_storage.c src/fat.c src/vfs.c
OUT = web/public/wasm/chip8.js

FLAGS = -s MODULARIZE=1 \
        -s EXPORT_NAME="createChip8" \
        -s "EXPORTED_FUNCTIONS=['_init','_set_key','_set_quirks','_set_chip8_dev_mode','_set_memory_readonly_range','_update_timers','_update_timers_many','_get_sound_timer','_step','_run_steps','_get_fault_pc','_load_data_at','_load_opcode_at','_get_display_ptr','_get_draw_flag','_clear_draw_flag','_get_v_regs_ptr','_get_mem_ptr','_get_i','_get_pc','_init_stack_interface','_stack_push','_stack_pop','_get_spd','_get_fp','_get_stack_value','_get_stack_ptr','_get_stack_version','_get_stack_fault','_get_execution_fault','_get_call_stack_ptr', '_math_mul','_math_div','_math_rem','_get_disk_memory_ptr','_get_is_dirty','_set_is_dirty','_vfs_init','_vfs_write','_vfs_write_with_metadata','_vfs_get_file_size','_vfs_read','_vfs_get_metadata_size','_vfs_read_metadata','_vfs_write_metadata','_vfs_delete_metadata','_vfs_set_catalog_id','_vfs_delete','_fat_get_max_files','_fat_get_max_file_size','_fat_get_entry_name','_fat_get_entry_size','_fat_get_entry_catalog_id','_fat_get_free_space_bytes','_fat_migrate_legacy_disk','_fat_migrate_v2_disk', '_malloc','_free']" \
        -s "EXPORTED_RUNTIME_METHODS=['ccall', 'cwrap', 'HEAPU8', 'HEAP32']" \
        -s ALLOW_MEMORY_GROWTH=1 \
        -O3

.PHONY: all wasm build deploy dev preview clean

all: build

wasm:
	mkdir -p $(dir $(OUT))
	$(CC) $(SRC) -o $(OUT) $(FLAGS)

build: wasm
	npm run build:site

deploy: build

dev: wasm
	npm run dev:server

preview:
	npm run preview

clean:
	rm -f web/public/wasm/chip8.js web/public/wasm/chip8.wasm
	rm -rf dist