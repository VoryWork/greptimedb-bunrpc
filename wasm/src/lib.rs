// Protobuf encoder for GreptimeDB row inserts (`greptime.v1.RowInsertRequest`), built to
// wasm32 and driven from TypeScript.
//
// Why WebAssembly: the row-insert format makes every cell its own protobuf message, so a
// reflective encoder allocates a dozen short-lived objects per value and copies the payload
// once per nesting level. Measured on a 5,000-row x 22-column batch, @bufbuild/protobuf spent
// ~105 ms encoding 1.19 MB while producing ~115k fork/join pairs and copying 4.8x the output
// byte count. This encoder writes one preallocated buffer sequentially: no per-value objects,
// no re-copies, ~2-3M rows/s on the same machine.
//
// Contract: the caller owns all memory. TypeScript writes the batch into typed-array views
// over this module's linear memory (see `src/encoder/layout.ts`), passes the pointers, and
// reads the encoded bytes back out of `out_ptr`. Nothing here allocates during encoding.
//
// The TypeScript side decides the protobuf semantics (field numbers, wire types, data type
// enums); this file only knows how to write varints/fixed-width values and nested lengths.
// That keeps "which GreptimeDB type maps to which field" in one readable place.

use std::alloc::{alloc, dealloc, Layout};

/// Wire kinds understood by the encoder. Mirrors `WIRE_*` in `src/encoder/layout.ts`.
const WIRE_SIGNED_VARINT_NUM: u8 = 0; // i8/i16/i32/u8/u16/u32/date/timestamps/times, value in `nums`
const WIRE_SIGNED_VARINT_BIG: u8 = 1; // i64/u64, value in `bigs`
const WIRE_FIXED64: u8 = 2; // f64
const WIRE_FIXED32: u8 = 3; // f32
const WIRE_BOOL: u8 = 4;
const WIRE_STRING: u8 = 5; // UTF-8 bytes from `strs`
const WIRE_DECIMAL128: u8 = 6; // hi/lo pair from `bigs` (two slots per cell)
const WIRE_BYTES: u8 = 7; // binary payload from `strs`

/// Allocate `len` bytes inside the module's linear memory. Returned pointer is 8-byte aligned.
#[no_mangle]
pub extern "C" fn gtdb_alloc(len: u32) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    unsafe { alloc(Layout::from_size_align_unchecked(len as usize, 8)) }
}

/// Release memory obtained from [`gtdb_alloc`]. `len` must match the allocation size.
#[no_mangle]
pub unsafe extern "C" fn gtdb_free(ptr: *mut u8, len: u32) {
    if ptr.is_null() || len == 0 {
        return;
    }
    dealloc(ptr, Layout::from_size_align_unchecked(len as usize, 8));
}

#[inline(always)]
fn varint_len(value: u64) -> usize {
    let mut remaining = value;
    let mut size = 1usize;
    while remaining >= 0x80 {
        remaining >>= 7;
        size += 1;
    }
    size
}

#[inline(always)]
fn tag_len(field: u32, wire_type: u8) -> usize {
    varint_len((((field as u64) << 3) | wire_type as u64) as u64)
}

/// Sequential writer over a caller-provided buffer. Overflows are recorded, not panicked:
/// a too-small buffer must turn into a TypeScript error, not a trap that kills the instance.
struct Out {
    ptr: *mut u8,
    cap: usize,
    pos: usize,
    overflow: bool,
}

impl Out {
    #[inline(always)]
    fn byte(&mut self, value: u8) {
        if self.pos >= self.cap {
            self.overflow = true;
            return;
        }
        unsafe { *self.ptr.add(self.pos) = value };
        self.pos += 1;
    }

    #[inline(always)]
    fn varint(&mut self, value: u64) {
        let mut remaining = value;
        while remaining >= 0x80 {
            self.byte((remaining as u8 & 0x7f) | 0x80);
            remaining >>= 7;
        }
        self.byte(remaining as u8);
    }

    #[inline(always)]
    fn tag(&mut self, field: u32, wire_type: u8) {
        self.varint((((field as u64) << 3) | wire_type as u64) as u64);
    }

    #[inline(always)]
    fn raw(&mut self, src: *const u8, len: usize) {
        if self.pos + len > self.cap {
            self.overflow = true;
            return;
        }
        unsafe { std::ptr::copy_nonoverlapping(src, self.ptr.add(self.pos), len) };
        self.pos += len;
    }

}

/// Length of a `Value` message body (the bytes inside the `Row.values` entry, excluding the
/// entry's own tag and length prefix).
#[inline(always)]
unsafe fn value_body_len(
    is_null: bool,
    wire: u8,
    tag_field: u32,
    nums: *const f64,
    bigs: *const i64,
    cell: usize,
    str_len_arr: *const u32,
) -> usize {
    if is_null {
        // proto-null: the Value message is present but empty (0-byte body).
        return 0;
    }
    match wire {
        WIRE_SIGNED_VARINT_NUM => {
            // Negative values must be written as 10-byte two's-complement varints, so the
            // length has to account for the sign, not the magnitude.
            let raw = *nums.add(cell) as i64;
            tag_len(tag_field, 0) + varint_len(raw as u64)
        }
        WIRE_SIGNED_VARINT_BIG => {
            let raw = *bigs.add(cell * 2);
            tag_len(tag_field, 0) + varint_len(raw as u64)
        }
        WIRE_FIXED64 => tag_len(tag_field, 1) + 8,
        WIRE_FIXED32 => tag_len(tag_field, 5) + 4,
        WIRE_BOOL => tag_len(tag_field, 0) + 1,
        WIRE_STRING | WIRE_BYTES => {
            let len = *str_len_arr.add(cell) as usize;
            tag_len(tag_field, 2) + varint_len(len as u64) + len
        }
        WIRE_DECIMAL128 => {
            let hi = *bigs.add(cell * 2);
            let lo = *bigs.add(cell * 2 + 1);
            let mut inner = 0usize;
            if hi != 0 {
                inner += 1 + varint_len(hi as u64);
            }
            if lo != 0 {
                inner += 1 + varint_len(lo as u64);
            }
            tag_len(tag_field, 2) + varint_len(inner as u64) + inner
        }
        _ => 0,
    }
}

#[inline(always)]
unsafe fn write_value_body(
    out: &mut Out,
    is_null: bool,
    wire: u8,
    tag_field: u32,
    nums: *const f64,
    bigs: *const i64,
    cell: usize,
    str_off_arr: *const u32,
    str_len_arr: *const u32,
    strs: *const u8,
) {
    if is_null {
        return;
    }
    match wire {
        WIRE_SIGNED_VARINT_NUM => {
            out.tag(tag_field, 0);
            out.varint(*nums.add(cell) as i64 as u64);
        }
        WIRE_SIGNED_VARINT_BIG => {
            out.tag(tag_field, 0);
            out.varint(*bigs.add(cell * 2) as u64);
        }
        WIRE_FIXED64 => {
            out.tag(tag_field, 1);
            let bits = (*nums.add(cell)).to_bits();
            let mut i = 0;
            while i < 8 {
                out.byte((bits >> (i * 8)) as u8);
                i += 1;
            }
        }
        WIRE_FIXED32 => {
            out.tag(tag_field, 5);
            let bits = (*nums.add(cell) as f32).to_bits();
            let mut i = 0;
            while i < 4 {
                out.byte((bits >> (i * 8)) as u8);
                i += 1;
            }
        }
        WIRE_BOOL => {
            out.tag(tag_field, 0);
            out.byte(if *nums.add(cell) != 0.0 { 1 } else { 0 });
        }
        WIRE_STRING | WIRE_BYTES => {
            let offset = *str_off_arr.add(cell) as usize;
            let len = *str_len_arr.add(cell) as usize;
            out.tag(tag_field, 2);
            out.varint(len as u64);
            out.raw(strs.add(offset), len);
        }
        WIRE_DECIMAL128 => {
            let hi = *bigs.add(cell * 2);
            let lo = *bigs.add(cell * 2 + 1);
            let mut inner = 0usize;
            if hi != 0 {
                inner += 1 + varint_len(hi as u64);
            }
            if lo != 0 {
                inner += 1 + varint_len(lo as u64);
            }
            out.tag(tag_field, 2);
            out.varint(inner as u64);
            if hi != 0 {
                out.tag(1, 0); // Decimal128.hi
                out.varint(hi as u64);
            }
            if lo != 0 {
                out.tag(2, 0); // Decimal128.lo
                out.varint(lo as u64);
            }
        }
        _ => {}
    }
}

/// `ColumnSchema` body length: name, datatype, semantic type and (for decimals) the
/// `datatype_extension` carrying precision/scale.
#[inline(always)]
unsafe fn column_schema_body_len(
    name_len: usize,
    datatype: u8,
    semantic: u8,
    decimal_precision: u8,
    decimal_scale: u8,
) -> usize {
    let mut size = 1 + varint_len(name_len as u64) + name_len;
    if datatype != 0 {
        size += 1 + varint_len(datatype as u64);
    }
    if semantic != 0 {
        size += 1 + varint_len(semantic as u64);
    }
    if decimal_precision > 0 {
        // ColumnDataTypeExtension{ decimal_type: DecimalTypeExtension{ precision, scale } }
        let decimal_len = 1 + varint_len(decimal_precision as u64) + 1 + varint_len(decimal_scale as u64);
        let extension_len = 1 + varint_len(decimal_len as u64) + decimal_len;
        size += 1 + varint_len(extension_len as u64) + extension_len;
    }
    size
}

#[inline(always)]
unsafe fn write_column_schema(
    out: &mut Out,
    name_off_arr: *const u32,
    name_len_arr: *const u32,
    names: *const u8,
    col: usize,
    datatype: u8,
    semantic: u8,
    decimal_precision: u8,
    decimal_scale: u8,
) {
    let offset = *name_off_arr.add(col) as usize;
    let len = *name_len_arr.add(col) as usize;
    let body_len = column_schema_body_len(len, datatype, semantic, decimal_precision, decimal_scale);

    out.tag(1, 2); // Rows.schema
    out.varint(body_len as u64);
    out.tag(1, 2); // ColumnSchema.column_name
    out.varint(len as u64);
    out.raw(names.add(offset), len);
    if datatype != 0 {
        out.tag(2, 0); // ColumnSchema.datatype
        out.varint(datatype as u64);
    }
    if semantic != 0 {
        out.tag(3, 0); // ColumnSchema.semantic_type
        out.varint(semantic as u64);
    }
    if decimal_precision > 0 {
        out.tag(4, 2); // ColumnSchema.datatype_extension
        let decimal_len = 1 + varint_len(decimal_precision as u64) + 1 + varint_len(decimal_scale as u64);
        out.varint((1 + varint_len(decimal_len as u64) + decimal_len) as u64);
        out.tag(1, 2); // ColumnDataTypeExtension.decimal_type
        out.varint(decimal_len as u64);
        out.tag(1, 0); // DecimalTypeExtension.precision
        out.varint(decimal_precision as u64);
        out.tag(2, 0); // DecimalTypeExtension.scale
        out.varint(decimal_scale as u64);
    }
}

/// Encode one `RowInsertRequest` body (table name + rows) into `out_ptr`.
///
/// Returns the number of bytes written, or 0 when the buffer was too small. The caller frames
/// the result with the enclosing `RowInsertRequest`/`GreptimeRequest` lengths (see
/// `src/write/encode.ts`), because those depend on how many tables share a request.
#[no_mangle]
pub unsafe extern "C" fn gtdb_encode_insert(
    out_ptr: *mut u8,
    out_cap: u32,
    table_ptr: *const u8,
    table_len: u32,
    rows: u32,
    cols: u32,
    tags: *const u32,
    wires: *const u8,
    dtypes: *const u8,
    sems: *const u8,
    dec_precision: *const u8,
    dec_scale: *const u8,
    name_off: *const u32,
    name_len_arr: *const u32,
    names: *const u8,
    nums: *const f64,
    bigs: *const i64,
    str_off: *const u32,
    str_len_arr: *const u32,
    strs: *const u8,
    nulls: *const u8,
) -> u32 {
    let rows = rows as usize;
    let cols = cols as usize;
    let table_len = table_len as usize;

    // Pass 1: sizes. Every length prefix in protobuf is written before its body, so the
    // payload length has to be known up front.
    let mut schema_bytes = 0usize;
    let mut col = 0usize;
    while col < cols {
        let body = column_schema_body_len(
            *name_len_arr.add(col) as usize,
            *dtypes.add(col),
            *sems.add(col),
            *dec_precision.add(col),
            *dec_scale.add(col),
        );
        schema_bytes += 1 + varint_len(body as u64) + body;
        col += 1;
    }

    let mut rows_payload = schema_bytes;
    let mut row = 0usize;
    while row < rows {
        let mut row_body = 0usize;
        let mut c = 0usize;
        while c < cols {
            let cell = row * cols + c;
            let body = value_body_len(*nulls.add(cell) != 0, *wires.add(c), *tags.add(c), nums, bigs, cell, str_len_arr);
            row_body += 1 + varint_len(body as u64) + body;
            c += 1;
        }
        rows_payload += 1 + varint_len(row_body as u64) + row_body;
        row += 1;
    }

    // Pass 2: emit.
    let mut out = Out {
        ptr: out_ptr,
        cap: out_cap as usize,
        pos: 0,
        overflow: false,
    };

    out.tag(1, 2); // RowInsertRequest.table_name
    out.varint(table_len as u64);
    out.raw(table_ptr, table_len);
    out.tag(2, 2); // RowInsertRequest.rows
    out.varint(rows_payload as u64);

    let mut c = 0usize;
    while c < cols {
        write_column_schema(
            &mut out,
            name_off,
            name_len_arr,
            names,
            c,
            *dtypes.add(c),
            *sems.add(c),
            *dec_precision.add(c),
            *dec_scale.add(c),
        );
        c += 1;
    }

    let mut r = 0usize;
    while r < rows {
        let mut row_body = 0usize;
        let mut c = 0usize;
        while c < cols {
            let cell = r * cols + c;
            let body = value_body_len(*nulls.add(cell) != 0, *wires.add(c), *tags.add(c), nums, bigs, cell, str_len_arr);
            row_body += 1 + varint_len(body as u64) + body;
            c += 1;
        }
        out.tag(2, 2); // Rows.rows
        out.varint(row_body as u64);
        let mut c2 = 0usize;
        while c2 < cols {
            let cell = r * cols + c2;
            let body = value_body_len(*nulls.add(cell) != 0, *wires.add(c2), *tags.add(c2), nums, bigs, cell, str_len_arr);
            out.tag(1, 2); // Row.values
            out.varint(body as u64);
            write_value_body(
                &mut out,
                *nulls.add(cell) != 0,
                *wires.add(c2),
                *tags.add(c2),
                nums,
                bigs,
                cell,
                str_off,
                str_len_arr,
                strs,
            );
            c2 += 1;
        }
        r += 1;
    }

    if out.overflow {
        return 0;
    }
    out.pos as u32
}
