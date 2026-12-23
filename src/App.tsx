import { sortableDataFrame } from 'hightable'
import { byteLengthFromUrl, parquetMetadataAsync, type ParquetReadOptions } from 'hyparquet'
import {
  type AsyncBufferFrom,
  asyncBufferFrom,
  parquetDataFrame,
} from 'hyperparam'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'

import { withColumnReader } from './columnReader.js'
import Dropzone from './Dropzone.js'
import { getSortableColumns } from './helpers.js'
import Layout from './Layout.js'
import Loading from './Loading.js'
import Page, { type PageProps } from './Page.js'
import Welcome from './Welcome.js'

// The options are passed to hyparquet by parquetDataFrame, even if its type only declares 'utf8'.
const readOptions = {
  utf8: false,
  // Only read the pages that contain the visible rows, instead of the whole column chunks, if the file has an
  // offset index.
  useOffsetIndex: true,
} satisfies Partial<ParquetReadOptions>

// Chrome runs parallel range requests to the same URL one at a time, unless its HTTP cache is not used.
// The worker has its own cache.
const requestInit: RequestInit = { cache: 'no-store' }

/**
 * Main App component.
 * @returns App React node
 */
export default function App(): ReactNode {
  const params = new URLSearchParams(location.search)
  const url = params.get('url') ?? undefined
  const iframe = params.get('iframe') ? true : false
  const initialLens = params.get('lens') ?? undefined

  const [error, setError] = useState<Error>()
  const [pageProps, setPageProps] = useState<PageProps>()
  const [loading, setLoading] = useState<boolean>(!pageProps && url !== undefined)

  const setUnknownError = useCallback((e: unknown) => {
    setError(e instanceof Error ? e : new Error(String(e)))
    setLoading(false)
  }, [])

  const setAsyncBuffer = useCallback(
    async function (name: string, from: AsyncBufferFrom) {
      const asyncBuffer = await asyncBufferFrom(from)
      const metadata = await parquetMetadataAsync(asyncBuffer)
      const df = sortableDataFrame(
        withColumnReader(parquetDataFrame(from, metadata, readOptions), from, metadata),
        { sortableColumns: getSortableColumns(metadata) },
      )
      setPageProps({
        metadata,
        df,
        name,
        byteLength: from.byteLength,
        setError: setUnknownError,
        iframe,
        initialLens,
      })
      setLoading(false)
    },
    [setUnknownError, iframe, initialLens],
  )

  useEffect(() => {
    if (!pageProps && url !== undefined) {
      byteLengthFromUrl(url)
        .then(byteLength => setAsyncBuffer(url, { url, byteLength, requestInit }))
        .catch(setUnknownError)
    }
  }, [url, pageProps, setUnknownError, setAsyncBuffer])

  const onUrlDrop = useCallback(
    (url: string) => {
      setLoading(true)
      // Add url=url to query string
      const params = new URLSearchParams(location.search)
      params.set('url', url)
      history.pushState({}, '', `${location.pathname}?${params}`)
      byteLengthFromUrl(url)
        .then(byteLength => setAsyncBuffer(url, { url, byteLength, requestInit }))
        .catch(setUnknownError)
    },
    [setUnknownError, setAsyncBuffer],
  )

  /**
   * Handle file drop.
   * @param file Dropped file
   */
  function onFileDrop(file: File) {
    setLoading(true)
    // Clear query string
    history.pushState({}, '', location.pathname)
    setAsyncBuffer(file.name, { file, byteLength: file.size }).catch(
      setUnknownError,
    )
  }

  return (
    <Layout error={error}>
      <Dropzone
        onError={(e) => {
          setError(e)
        }}
        onFileDrop={onFileDrop}
        onUrlDrop={onUrlDrop}
      >
        {loading
          ? (
              <Loading />
            )
          : pageProps
            ? (
                <Page {...pageProps} />
              )
            : (
                <Welcome />
              )}
      </Dropzone>
    </Layout>
  )
}
