import { describe, expect, it } from 'vitest';
import { DataType, Precision, SchemaError, Table } from '../../src/index.js';

describe('Table builder', () => {
  const build = (): Table =>
    Table.new('metrics')
      .addTagColumn('host', DataType.String)
      .addFieldColumn('usage', DataType.Float64)
      .addTimestampColumn('ts', Precision.Millisecond);

  it('builds a schema with tag, field, and timestamp columns', () => {
    const t = build();
    const s = t.schema();
    expect(s.tableName).toBe('metrics');
    expect(s.columns.map((c) => c.name)).toEqual(['host', 'usage', 'ts']);
    expect(s.columns.map((c) => c.semantic)).toEqual(['tag', 'field', 'timestamp']);
  });

  it('rejects duplicate column names', () => {
    expect(() =>
      Table.new('metrics')
        .addTagColumn('host', DataType.String)
        .addFieldColumn('host', DataType.Float64),
    ).toThrow(SchemaError);
  });

  it('rejects tables without a timestamp column', () => {
    expect(() => Table.new('metrics').addTagColumn('host', DataType.String).schema()).toThrow(
      SchemaError,
    );
  });

  it('rejects row length mismatch', () => {
    const t = build();
    expect(() => t.addRow(['h1', 1.5])).toThrow(SchemaError);
  });

  it('freezes schema after first row', () => {
    const t = build();
    t.addRow(['h1', 1.5, 1_700_000_000_000]);
    expect(() => t.addFieldColumn('extra', DataType.Int32)).toThrow(SchemaError);
  });

  it('accepts addRowObject and fills missing fields with null', () => {
    const t = build();
    t.addRowObject({ host: 'h1', ts: 1_700_000_000_000 });
    // 缺失字段落到行里是 undefined，由编码层转成 proto-null（空 Value）
    const rows = t.rows();
    expect(rows.length).toBe(1);
    expect(rows[0]).toEqual(['h1', null, 1_700_000_000_000]);
  });

  it('rejects unknown column name in addRowObject', () => {
    const t = build();
    expect(() => t.addRowObject({ not_a_column: 1, ts: 1 })).toThrow(SchemaError);
  });
});
