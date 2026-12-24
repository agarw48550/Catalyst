declare module 'ogl' {
  export class Renderer {
    constructor(options?: Record<string, unknown>)
    gl: WebGLRenderingContext & {
      clearColor: (r: number, g: number, b: number, a: number) => void
      getExtension: (name: string) => { loseContext?: () => void } | null
    }
    setSize: (width: number, height: number) => void
    render: (options: { scene: Transform; camera: Camera }) => void
  }

  export class Camera {
    constructor(gl: unknown, options?: Record<string, unknown>)
    position: { z: number; set?: (...args: number[]) => void }
    perspective: (options: { aspect: number }) => void
  }

  export class Transform {
    rotation: { y: number; x?: number; z?: number }
  }

  export class Plane {
    constructor(gl: unknown, options?: Record<string, unknown>)
  }

  export class Program {
    constructor(gl: unknown, options?: Record<string, unknown>)
    uniforms: Record<string, { value: unknown }>
  }

  export class Mesh {
    constructor(gl: unknown, options?: Record<string, unknown>)
    position: { set: (x: number, y: number, z: number) => void; x: number; y: number; z: number }
    rotation: { x: number; y: number; z: number }
    program: Program
    setParent: (parent: Transform) => void
  }
}
