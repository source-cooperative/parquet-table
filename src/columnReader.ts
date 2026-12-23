import type { DataFrame, ResolvedValue } from 'hightable'
import type { FileMetaData } from 'hyparquet'
import { type AsyncBufferFrom, parquetReadWorker } from 'hyperparam'

/**
 * Make reading a whole column efficient, which is what sorting needs.
 *
 * parquetDataFrame reads 1,000 rows per worker request, but hyparquet decodes and returns whole pages, which
 * often contain many more rows. Reading a whole column that way decodes and copies the same pages again and
 * again. Here, a whole column is read with one request per row group, one row group at a time.
 *
 * Only the last column read this way is kept in memory.
 * @param df DataFrame created by parquetDataFrame
 * @param from source of the Parquet file
 * @param metadata Parquet file metadata
 * @returns DataFrame with the same contents
 */
export function withColumnReader(df: DataFrame, from: AsyncBufferFrom, metadata: FileMetaData): DataFrame {
  const { numRows } = df
  let current: { column: string, cells: ResolvedValue[], promise: Promise<void> } | undefined

  /**
   * Read all the values of a column.
   * @param column column name
   * @param cells array to fill with the values
   */
  async function readColumn(column: string, cells: ResolvedValue[]) {
    let rowStart = 0
    for (const rowGroup of metadata.row_groups) {
      const rowEnd = rowStart + Number(rowGroup.num_rows)
      await parquetReadWorker({
        from,
        metadata,
        utf8: false,
        columns: [column],
        rowStart,
        rowEnd,
        onChunk: (chunk) => {
          let row = chunk.rowStart
          for (const value of chunk.columnData) {
            cells[row++] = { value }
          }
        },
      })
      rowStart = rowEnd
    }
  }

  return {
    ...df,
    getCell(params) {
      const cell = current?.column === params.column ? current.cells[params.row] : undefined
      return cell ?? df.getCell(params)
    },
    async fetch(params) {
      const { rowStart, rowEnd, columns, signal } = params
      const column = columns?.[0]
      if (column === undefined || columns?.length !== 1 || rowStart !== 0 || rowEnd !== numRows) {
        return df.fetch?.(params)
      }
      if (current?.column !== column) {
        const cells: ResolvedValue[] = []
        current = { column, cells, promise: readColumn(column, cells) }
      }
      const pending = current
      try {
        await pending.promise
      }
      catch (error) {
        // allow trying again
        if (current === pending) current = undefined
        throw error
      }
      signal?.throwIfAborted()
    },
  }
}
