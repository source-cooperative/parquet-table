import { stringify as defaultStringify } from 'hightable'

/**
 * JSON.stringify replacer for the values found in Parquet files that are not supported by JSON.
 * @param _key property name (unused)
 * @param value property value
 * @returns a value supported by JSON.stringify
 */
function replacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    // keep the exact digits when the value does not fit in a JavaScript number
    const number = Number(value)
    return Number.isSafeInteger(number) ? number : value.toString()
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    // NaN, Infinity and -Infinity would be replaced by null
    return value.toString()
  }
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
    return Array.from(value as Uint8Array)
  }
  return value
}

/**
 * Check if a value must be converted to JSON.
 * @param value cell value
 * @returns true for objects and arrays, but not for dates and errors
 */
function isJson(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !(value instanceof Date) && !(value instanceof Error)
}

/**
 * Convert a cell value to text for the table.
 *
 * Objects and arrays (e.g. GeoJSON geometries) are converted to valid JSON, so that they can be copied
 * and pasted in other tools. Other values use the default hightable format.
 * @param value cell value
 * @returns text, or undefined if the value cannot be represented
 */
export function stringify(value: unknown): string | undefined {
  if (isJson(value)) return JSON.stringify(value, replacer)
  if (value instanceof Date && Number.isNaN(value.getTime())) return 'Invalid Date'
  return defaultStringify(value)
}

/**
 * Convert a cell value to its full text. Numbers are not rounded and JSON is indented.
 * @param value cell value
 * @returns text, or undefined if the value cannot be represented
 */
export function stringifyFull(value: unknown): string | undefined {
  if (isJson(value)) return JSON.stringify(value, replacer, 2)
  if (typeof value === 'number' || typeof value === 'bigint') return value.toString()
  return stringify(value)
}
