/*
 * The API's rules, which the API runs and the prototype's mock runs too
 * (C22.8 part 2, the owner's decision 13 of 2026-12-12): one copy of every
 * rule that touches the store, so the two cannot drift. Pure like
 * `@repo/domain`: no framework, database, network or Node import.
 */
export * from './scope-guard'
export * from './probes'
export * from './facts'
