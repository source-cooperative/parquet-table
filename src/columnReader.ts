import type { DataFrame, ResolvedValue } from 'hightable'
import type { FileMetaData } from 'hyparquet'
import { type AsyncBufferFrom, parquetReadWorker } from 'hyperparam'

// parquetDataFrame reads up to this number of rows per request, so there is nothing to gain below it.
const MIN_ROWS = 1000

interface ColumnRead {
  cells: ResolvedValue[]
  promise: Promise<void>
  // number of fetch calls that need the cells
  users: number
}

/**
 * Make reading a whole column efficient, which is what sorting needs.
 *
 * parquetDataFrame reads 1,000 rows per worker request, but hyparquet decodes and returns whole pages, which
 * often contain many more rows. Reading a whole column that way decodes and copies the same pages again and
 * again. Here, a whole column is read with one request per row group, one row group at a time.
 *
 * The columns in use are kept in memory, plus the last one that was used.
 * @param df DataFrame created by parquetDataFrame
 * @param from source of the Parquet file
 * @param metadata Parquet file metadata
 * @returns DataFrame with the same contents
 */
export function withColumnReader(df: DataFrame, from: AsyncBufferFrom, metadata: FileMetaData): DataFrame {
  const { numRows } = df
  // sorted by last use, the most recent at the end
  const reads = new Map<string, ColumnRead>()

  /**
   * Read all the values of a column. It stops between two row groups if nobody needs the column anymore.
   * @param column column name
   * @param read where to store the values
   */
  async function readColumn(column: string, read: ColumnRead) {
    let rowStart = 0
    for (const rowGroup of metadata.row_groups) {
      if (read.users === 0) {
        if (reads.get(column) === read) reads.delete(column)
        return
      }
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
            read.cells[row++] = { value }
          }
        },
      })
      rowStart = rowEnd
    }
  }

  /**
   * Get the current read of a column, or start a new one. The caller must decrease `users` when done.
   * @param column column name
   * @returns the column read
   */
  function acquireColumn(column: string): ColumnRead {
    let read = reads.get(column)
    if (read) {
      read.users++
      // move to the end
      reads.delete(column)
    }
    else {
      const newRead: ColumnRead = { cells: [], promise: Promise.resolve(), users: 1 }
      newRead.promise = readColumn(column, newRead)
      newRead.promise.catch(() => {
        // allow trying again
        if (reads.get(column) === newRead) reads.delete(column)
      })
      read = newRead
    }
    reads.set(column, read)
    return read
  }

  /**
   * Forget the columns that are not used, except the last one.
   */
  function releaseColumns() {
    const unused = [...reads].filter(([, { users }]) => users === 0)
    for (const [column] of unused.slice(0, -1)) {
      reads.delete(column)
    }
  }

  return {
    ...df,
    getCell(params) {
      return reads.get(params.column)?.cells[params.row] ?? df.getCell(params)
    },
    async fetch(params) {
      const { rowStart, rowEnd, columns, signal } = params
      const column = columns?.[0]
      if (column === undefined || columns?.length !== 1 || rowStart !== 0 || rowEnd !== numRows || numRows <= MIN_ROWS) {
        return df.fetch?.(params)
      }
      signal?.throwIfAborted()
      const read = acquireColumn(column)
      try {
        await untilAborted(read.promise, signal)
      }
      finally {
        // wait for the caller to get the cells before releasing them
        setTimeout(() => {
          read.users--
          releaseColumns()
        }, 0)
      }
    },
  }
}

/**
 * Wait for a promise, or reject as soon as the signal is aborted.
 * @param promise promise to wait for
 * @param signal optional abort signal
 * @returns a promise that settles like the original one, unless aborted before
 */
function untilAborted(promise: Promise<void>, signal?: AbortSignal): Promise<void> {
  if (!signal) return promise
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason as Error)
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort)
    })
  })
}
