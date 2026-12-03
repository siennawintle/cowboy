export type Phase = 'idle' | 'working' | 'done'
export type Show = { phase: Phase; move: string; line: string; n: number }

declare module 'claude-code' {
  interface PluginState {
    'cowboy-whip': { show: Shaped<Show>; pool: Shaped<string[]> }
  }
}
