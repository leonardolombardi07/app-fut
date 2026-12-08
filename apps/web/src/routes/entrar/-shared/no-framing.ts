/**
 * Response headers for the pages where a person signs in or lets an
 * assistant act for them: never shown inside another site's frame, where a
 * hidden page could take a click meant for something else. Not reachable
 * today (the cookie is `SameSite=Lax`, so a framed page is signed out); kept
 * as defence in depth.
 */
export function noFraming(): Record<string, string> {
  return { 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY' }
}
