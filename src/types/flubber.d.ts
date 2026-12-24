declare module 'flubber' {
  export interface InterpolateOptions {
    maxSegmentLength?: number;
    string?: boolean;
    single?: boolean;
  }

  export function interpolate(
    fromShape: string | number[][],
    toShape: string | number[][],
    options?: InterpolateOptions
  ): (t: number) => string;

  export function interpolateAll(
    fromShapes: Array<string | number[][]>,
    toShapes: Array<string | number[][]>,
    options?: InterpolateOptions
  ): Array<(t: number) => string>;

  export function separate(
    fromShape: string | number[][],
    toShapes: Array<string | number[][]>,
    options?: InterpolateOptions
  ): ((t: number) => string) | Array<(t: number) => string>;

  export function combine(
    fromShapes: Array<string | number[][]>,
    toShape: string | number[][],
    options?: InterpolateOptions
  ): ((t: number) => string) | Array<(t: number) => string>;

  export function toCircle(
    fromShape: string | number[][],
    x: number,
    y: number,
    radius: number,
    options?: InterpolateOptions
  ): (t: number) => string;

  export function fromCircle(
    x: number,
    y: number,
    radius: number,
    toShape: string | number[][],
    options?: InterpolateOptions
  ): (t: number) => string;

  export function toRect(
    fromShape: string | number[][],
    x: number,
    y: number,
    width: number,
    height: number,
    options?: InterpolateOptions
  ): (t: number) => string;

  export function fromRect(
    x: number,
    y: number,
    width: number,
    height: number,
    toShape: string | number[][],
    options?: InterpolateOptions
  ): (t: number) => string;

  export function splitPathString(pathString: string): string[];
}
