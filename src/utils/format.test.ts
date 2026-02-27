import { test, expect, describe } from "bun:test"
import { bold, dim, green, yellow, red, cyan, padEnd } from "./format.ts"

describe("ANSI formatting", () => {
  test("bold wraps with bold codes", () => {
    expect(bold("hello")).toBe("\x1b[1mhello\x1b[0m")
  })

  test("dim wraps with dim codes", () => {
    expect(dim("hello")).toBe("\x1b[2mhello\x1b[0m")
  })

  test("green wraps with green codes", () => {
    expect(green("hello")).toBe("\x1b[32mhello\x1b[0m")
  })

  test("yellow wraps with yellow codes", () => {
    expect(yellow("hello")).toBe("\x1b[33mhello\x1b[0m")
  })

  test("red wraps with red codes", () => {
    expect(red("hello")).toBe("\x1b[31mhello\x1b[0m")
  })

  test("cyan wraps with cyan codes", () => {
    expect(cyan("hello")).toBe("\x1b[36mhello\x1b[0m")
  })

  test("empty string still wraps", () => {
    expect(bold("")).toBe("\x1b[1m\x1b[0m")
  })
})

describe("padEnd", () => {
  test("pads shorter strings", () => {
    expect(padEnd("hi", 5)).toBe("hi   ")
  })

  test("keeps longer strings unchanged", () => {
    expect(padEnd("hello world", 5)).toBe("hello world")
  })

  test("exact length stays unchanged", () => {
    expect(padEnd("hello", 5)).toBe("hello")
  })
})
