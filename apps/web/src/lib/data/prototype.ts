/**
 * One switch for what exists only in the prototype: the mock server, the
 * personas and the `/dev` screen index. On unless a build sets
 * `VITE_PROTOTYPE=0`, which talks to the real API.
 */
export const prototypeEnabled = import.meta.env.VITE_PROTOTYPE !== '0'
