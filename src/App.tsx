import { sortableDataFrame } from 'hightable'
import { byteLengthFromUrl, parquetMetadataAsync } from 'hyparquet'
import {
  type AsyncBufferFrom,
  asyncBufferFrom,
  parquetDataFrame,
} from 'hyperparam'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'

import { withColumnReader } from './columnReader.js'
import Dropzone from './Dropzone.js'
import { MAX_SORTABLE_ROWS } from './helpers.js'
import Layout from './Layout.js'
import Loading from './Loading.js'
import Page, { type PageProps } from './Page.js'
import Welcome from './Welcome.js'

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
      const unsortedDf = parquetDataFrame(from, metadata, { utf8: false })
      const df = unsortedDf.numRows <= MAX_SORTABLE_ROWS
        ? sortableDataFrame(withColumnReader(unsortedDf, from, metadata))
        : unsortedDf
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
        .then(byteLength => setAsyncBuffer(url, { url, byteLength }))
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
        .then(byteLength => setAsyncBuffer(url, { url, byteLength }))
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
