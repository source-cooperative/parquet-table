import type { DataFrame } from 'hightable'

/**
 * Maximum number of rows for which sorting is enabled.
 *
 * Sorting loads and decodes the whole column in the browser, which can crash the tab on large files
 * (see https://github.com/source-cooperative/parquet-table/issues/28).
 */
export const MAX_SORTABLE_ROWS = 1_000_000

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
