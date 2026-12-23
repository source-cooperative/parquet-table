import type { DataFrame } from 'hightable'
import { type FileMetaData, type ParquetReadOptions, parquetSchema } from 'hyparquet'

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

// Below this size, downloading the whole row group once is faster than many small requests,
// especially when the table is sorted because the visible rows are scattered.
const MIN_ROW_GROUP_BYTES_FOR_PAGES = 32_000_000

/**
 * Get the options to read the rows of a file.
 *
 * They are passed to hyparquet by parquetDataFrame, even if its type only declares 'utf8'.
 * @param metadata Parquet file metadata
 * @returns the options
 */
export function getReadOptions(metadata: FileMetaData) {
  return {
    utf8: false,
    // Only read the pages that contain the visible rows, if the file has an offset index.
    useOffsetIndex: metadata.row_groups.some(({ columns }) =>
      columns.reduce((sum, { meta_data }) => sum + Number(meta_data?.total_compressed_size ?? 0), 0)
      > MIN_ROW_GROUP_BYTES_FOR_PAGES,
    ),
  } satisfies Partial<ParquetReadOptions>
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
