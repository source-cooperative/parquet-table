import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef } from 'react'

import { stringifyFull } from './stringify.js'

// The browser freezes when it has to lay out a very long text
const MAX_LENGTH = 100_000

interface CellDialogProps {
  column: string
  row: number
  value: unknown
  onClose: () => void
}

/**
 * Modal dialog that shows the full contents of a cell.
 * @param props Component props
 * @param props.column - column name
 * @param props.row - row index in the file (0-based)
 * @param props.value - cell value
 * @param props.onClose - called when the dialog is closed
 * @returns ReactNode
 */
export default function CellDialog({ column, row, value, onClose }: CellDialogProps): ReactNode {
  const ref = useRef<HTMLDialogElement>(null)
  const textRef = useRef<HTMLPreElement>(null)
  const pressedBackdrop = useRef(false)
  const text = useMemo(() => stringifyFull(value) ?? '', [value])

  useEffect(() => {
    // showModal provides the focus trap, the backdrop and closing with Escape
    if (!ref.current?.open) ref.current?.showModal()
    // allow scrolling with the keyboard
    textRef.current?.focus()
  }, [])

  // Always close with the native method. It gives the focus back to the cell, and then calls onClose.
  const close = () => {
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="cell-dialog"
      aria-label={`Contents of ${column}, row ${(row + 1).toLocaleString()}`}
      onClose={onClose}
      onMouseDown={(event) => {
        // the dialog itself is only the target when pressing on the backdrop
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        // ignore a text selection that starts inside and ends on the backdrop
        if (pressedBackdrop.current && event.target === event.currentTarget) close()
      }}
    >
      <div>
        <header>
          <span>
            {column}
            {', row '}
            {(row + 1).toLocaleString()}
          </span>
          <button type="button" onClick={close}>Close</button>
        </header>
        {text.length > MAX_LENGTH && (
          <p>
            {`Showing the first ${MAX_LENGTH.toLocaleString()} characters. Copy the cell in the table to get all the contents.`}
          </p>
        )}
        <pre ref={textRef} tabIndex={0}>{text.slice(0, MAX_LENGTH)}</pre>
      </div>
    </dialog>
  )
}
