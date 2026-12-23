import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

import { stringify } from './stringify.js'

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

  useEffect(() => {
    // showModal provides the focus trap, the backdrop and closing with Escape
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      dialog?.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="cell-dialog"
      aria-label={`Contents of ${column}, row ${(row + 1).toLocaleString()}`}
      onClose={onClose}
      onClick={(event) => {
        // the dialog itself is only the target when clicking on the backdrop
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div>
        <header>
          <span>
            {column}
            {', row '}
            {(row + 1).toLocaleString()}
          </span>
          <button type="button" onClick={onClose}>Close</button>
        </header>
        <pre tabIndex={0}>{stringify(value, 2)}</pre>
      </div>
    </dialog>
  )
}
