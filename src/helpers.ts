import type { DataFrame } from 'hightable'
import { type FileMetaData, parquetSchema } from 'hyparquet'

// Sorting loads and decodes the whole column in the browser, which can crash the tab
// (see https://github.com/source-cooperative/parquet-table/issues/28).
const MAX_SORTABLE_ROWS = 1_000_000
const MAX_SORTABLE_BYTES = 200_000_000 // uncompressed size of the column

/**
 * Get the columns that are small enough to be sorted in the browser.
 * @param metadata Parquet file metadata
 * @returns names of the sortable columns
 */
export function getSortableColumns(metadata: FileMetaData): Set<string> {
  if (metadata.num_rows > MAX_SORTABLE_ROWS) return new Set()
  const bytes = new Map<string, number>(parquetSchema(metadata).children.map(({ element }) => [element.name, 0]))
  for (const { columns } of metadata.row_groups) {
    for (const { meta_data } of columns) {
      const name = meta_data?.path_in_schema[0]
      if (name === undefined) continue
      bytes.set(name, (bytes.get(name) ?? 0) + Number(meta_data?.total_uncompressed_size))
    }
  }
  return new Set([...bytes].filter(([, size]) => size <= MAX_SORTABLE_BYTES).map(([name]) => name))
}

interface Options {
  maxColumns: number
}

/**
 * Limit the number of columns in a DataFrame.
 * @param df DataFrame to limit
 * @param options options
 * @param options.maxColumns Maximum number of columns to keep
 * @returns Limited DataFrame
 */
export function limitColumns(df: DataFrame, options: Options): DataFrame {
  return {
    ...df,
    columnDescriptors: df.columnDescriptors.slice(0, options.maxColumns),
  }
}
