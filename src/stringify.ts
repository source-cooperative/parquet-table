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
  if (value instanceof Uint8Array) {
    return Array.from(value)
  }
  return value
}

/**
 * Convert a cell value to text.
 *
 * Objects and arrays (e.g. GeoJSON geometries) are converted to valid JSON, so that they can be copied
 * and pasted in other tools. Other values use the default hightable format.
 * @param value cell value
 * @param space number of spaces used to indent the JSON (default: no indentation)
 * @returns text, or undefined if the value cannot be represented
 */
export function stringify(value: unknown, space?: number): string | undefined {
  if (typeof value === 'object' && value !== null && !(value instanceof Date) && !(value instanceof Error)) {
    return JSON.stringify(value, replacer, space)
  }
  return defaultStringify(value)
}
