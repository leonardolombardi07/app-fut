/**
 * One switch for everything that exists only while there is no real backend:
 * the mock server, the personas and the `/dev` screen index. On unless a build
 * sets `VITE_PROTOTYPE=0`.
 */
export const prototypeEnabled = import.meta.env.VITE_PROTOTYPE !== '0'
