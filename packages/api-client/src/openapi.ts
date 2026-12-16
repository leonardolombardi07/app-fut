import {
  ApiError,
  AttachmentType,
  BatchOutcome,
  CommandBatch,
  HistoryCursor,
  SubjectsAnswer,
  SignalsConnection,
  SubjectsRequest,
  historyPageLimit,
  historyFilterPaths,
  historyRanged,
  historyResources,
  CommandEnvelope,
  CommandPreview,
  PhotoType,
  UploadDeclaration,
  UploadTicket,
  MediaImageType,
  MediaVideoType,
  actorHeader,
  apiPaths,
  commandDoc,
  commandNames,
  isPublicCommand,
  commands,
  confirmationHeader,
  dryRunParam,
  fileNameHeader,
  needsConfirmation,
  publicQueryNames,
  queries,
  queryNames,
  photoWidths,
  resources,
} from '@repo/domain'
import { z } from 'zod'

/*
 * The OpenAPI document, built from the same schemas the client and the mock
 * server use. It exists for consumers outside this repository (the native app
 * later, partners, venue software); TypeScript code uses the schemas directly.
 */

type JsonSchema = Record<string, unknown>

function schemaOf(schema: z.ZodType): JsonSchema {
  /* Request bodies are described as they are sent: before defaults and transforms. */
  return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' })
}

/* One named schema, not a copy in every answer: refusals grew a reason (C30.8). */
const errorResponse = {
  description: 'The request was refused',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
}

export function buildOpenApi(): JsonSchema {
  const paths: Record<string, unknown> = {}

  /* The public contract only: what only the server or the operator sends is not described. */
  for (const name of commandNames.filter(isPublicCommand)) {
    const spec = commands[name]
    const flags = commandDoc(name)
    paths[apiPaths.command(name)] = {
      post: {
        operationId: name,
        tags: ['commands'],
        description: flags.description,
        /* For a client that lists or guards commands, a model above all (docs/backend.md, "Agents"). */
        'x-money': flags.money === true,
        'x-trust': flags.trust === true,
        'x-destructive': flags.destructive === true,
        'x-needs-confirmation': needsConfirmation(name),
        ...(flags.undoneBy === undefined ? {} : { 'x-undone-by': flags.undoneBy }),
        parameters: [
          ...('anonymous' in spec
            ? []
            : [
                {
                  name: actorHeader,
                  in: 'header',
                  required: true,
                  description: 'Mock-phase stand-in for the authenticated session.',
                  schema: { type: 'string' },
                },
              ]),
          { $ref: '#/components/parameters/dryRun' },
          { $ref: '#/components/parameters/confirmation' },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: schemaOf(CommandEnvelope.extend({ input: spec.input })),
            },
          },
        },
        responses: {
          200: {
            description: 'A dry run: whether it would be accepted, and what it would change',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/CommandPreview' } },
            },
          },
          204: { description: 'Applied, or already applied under the same commandId' },
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          409: errorResponse,
        },
      },
    }
  }

  for (const name of queryNames) {
    const spec = queries[name]
    const open = (publicQueryNames as readonly string[]).includes(name)
    /* A query that names the subjects it reads is tagged (data-loading.md section 15). */
    const tagged = 'reads' in spec
    const etag = {
      description:
        'The versions the answer is made of, for this caller. Sent back in If-None-Match, a `304` says the answer is the same.',
      schema: { type: 'string' },
    }
    paths[apiPaths.query(name)] = {
      post: {
        operationId: `query_${name}`,
        tags: ['queries'],
        description: open
          ? `${spec.description} Public: answered without a session.`
          : spec.description,
        ...(tagged
          ? {
              parameters: [
                {
                  name: 'If-None-Match',
                  in: 'header',
                  required: false,
                  description: 'The ETag of the answer the caller holds.',
                  schema: { type: 'string' },
                },
              ],
            }
          : {}),
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: schemaOf(z.object({ input: spec.input })) },
          },
        },
        responses: {
          200: {
            description: 'The answer, as the caller may see it',
            ...(tagged ? { headers: { ETag: etag } } : {}),
            content: {
              'application/json': {
                schema: z.toJSONSchema(z.object({ result: spec.output }), {
                  io: 'output',
                  unrepresentable: 'any',
                }),
              },
            },
          },
          ...(tagged
            ? {
                304: {
                  description: 'The answer the caller holds is current',
                  headers: { ETag: etag },
                },
              }
            : {}),
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    }
  }

  paths[apiPaths.file('{id}')] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    put: {
      operationId: 'uploadFile',
      tags: ['files'],
      description:
        'Stores the bytes and creates the attachments row. Idempotent on the id. Where the API offers direct uploads (declareUpload), those are preferred: this PUT is capped by the request size of the host.',
      parameters: [
        { name: 'groupId', in: 'query', required: true, schema: { type: 'string' } },
        {
          name: fileNameHeader,
          in: 'header',
          required: true,
          description: 'The file name, URI-encoded.',
          schema: { type: 'string' },
        },
        {
          name: actorHeader,
          in: 'header',
          required: true,
          description: 'Mock-phase stand-in for the authenticated session.',
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: Object.fromEntries(
          AttachmentType.options.map((type) => [
            type,
            { schema: { type: 'string', contentMediaType: type } },
          ]),
        ),
      },
      responses: {
        204: { description: 'Stored, or already stored under the same id' },
        400: errorResponse,
        401: errorResponse,
        403: errorResponse,
        404: errorResponse,
        409: errorResponse,
      },
    },
    get: {
      operationId: 'readFile',
      tags: ['files'],
      responses: {
        200: { description: 'The bytes, with their content type' },
        404: errorResponse,
      },
    },
  }

  paths[apiPaths.photo('{id}')] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    put: {
      operationId: 'uploadPhoto',
      tags: ['photos'],
      description:
        "Stores a player's square photo and creates the photos row. Idempotent on the id. The player may be one about to be added.",
      parameters: [
        { name: 'playerId', in: 'query', required: true, schema: { type: 'string' } },
        {
          name: actorHeader,
          in: 'header',
          required: true,
          description: 'Mock-phase stand-in for the authenticated session.',
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: Object.fromEntries(
          PhotoType.options.map((type) => [
            type,
            { schema: { type: 'string', contentMediaType: type } },
          ]),
        ),
      },
      responses: {
        204: { description: 'Stored, or already stored under the same id' },
        400: errorResponse,
        401: errorResponse,
        403: errorResponse,
        409: errorResponse,
      },
    },
    get: {
      operationId: 'readPhoto',
      tags: ['photos'],
      parameters: [
        {
          name: 'w',
          in: 'query',
          required: false,
          description: 'A smaller square derived from the photo, this many pixels a side.',
          schema: { type: 'integer', enum: [...photoWidths] },
        },
      ],
      responses: {
        200: { description: 'The bytes, with their content type' },
        400: errorResponse,
        404: errorResponse,
      },
    },
  }

  paths[apiPaths.photoCopy('{id}')] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: {
      operationId: 'copyPhoto',
      tags: ['photos'],
      description:
        "Copies another group's picture of a Player (from) as a new photo with this id of the Player about to be started from it (playerId; then addPlayers with from and this photo). The bytes are copied, so removing either picture leaves the other. Only who may edit the roster of the group copied from, and never a minor's photo. Idempotent on the id.",
      parameters: [
        { name: 'playerId', in: 'query', required: true, schema: { type: 'string' } },
        { name: 'from', in: 'query', required: true, schema: { type: 'string' } },
        {
          name: actorHeader,
          in: 'header',
          required: true,
          description: 'Mock-phase stand-in for the authenticated session.',
          schema: { type: 'string' },
        },
      ],
      responses: {
        204: { description: 'Copied, or already copied under the same id' },
        400: errorResponse,
        401: errorResponse,
        404: errorResponse,
        409: errorResponse,
      },
    },
  }

  paths[apiPaths.mediaFile('{id}')] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    put: {
      operationId: 'uploadMediaFile',
      tags: ['media'],
      description:
        'Stores a photo, video or poster frame and creates the mediaFiles row. Exactly one of groupId (a pelada or championship of that group) and venueId (the venue itself) says whose it is. Idempotent on the id. Where the API offers direct uploads (declareUpload), those are preferred: this PUT is capped by the request size of the host.',
      parameters: [
        { name: 'groupId', in: 'query', required: false, schema: { type: 'string' } },
        { name: 'venueId', in: 'query', required: false, schema: { type: 'string' } },
        {
          name: actorHeader,
          in: 'header',
          required: true,
          description: 'Mock-phase stand-in for the authenticated session.',
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: Object.fromEntries(
          [...MediaImageType.options, ...MediaVideoType.options].map((type) => [
            type,
            { schema: { type: 'string', contentMediaType: type } },
          ]),
        ),
      },
      responses: {
        204: { description: 'Stored, or already stored under the same id' },
        400: errorResponse,
        401: errorResponse,
        403: errorResponse,
        404: errorResponse,
        409: errorResponse,
      },
    },
    get: {
      operationId: 'readMediaFile',
      tags: ['media'],
      parameters: [
        {
          name: 'range',
          in: 'header',
          required: false,
          description: 'A single byte range, for seeking in a video.',
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: { description: 'The bytes, with their content type' },
        206: { description: 'The part asked for, with its content range' },
        404: errorResponse,
        416: { description: 'The range is outside the file' },
      },
    },
  }

  paths[apiPaths.uploads] = {
    post: {
      operationId: 'declareUpload',
      tags: ['files'],
      description:
        "Declares a file before its bytes: an attachment, a player's photo or a media file, with its exact size. Runs the upload's checks and answers where to send the bytes: one PUT straight to the file store, made with exactly the headers given (the body's length is the declared size), valid for some minutes; or direct null, when the bytes go through the PUT of files, photos or media instead. Writes nothing; the file is stored only by the confirmation.",
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaOf(UploadDeclaration) } },
      },
      responses: {
        200: {
          description: 'Where to send the bytes',
          content: { 'application/json': { schema: schemaOf(UploadTicket) } },
        },
        400: errorResponse,
        401: errorResponse,
        403: errorResponse,
        404: errorResponse,
        409: errorResponse,
        429: errorResponse,
      },
    },
  }

  paths[apiPaths.uploadConfirm] = {
    post: {
      operationId: 'confirmUpload',
      tags: ['files'],
      description:
        'After a direct upload: the same declaration again. The API checks the stored file (its size, type, first bytes and uploader) and the upload rules, then creates the row. Idempotent on the id.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaOf(UploadDeclaration) } },
      },
      responses: {
        204: { description: 'Stored, or already stored under the same id' },
        400: errorResponse,
        401: errorResponse,
        403: errorResponse,
        404: errorResponse,
        409: errorResponse,
        429: errorResponse,
        503: { description: 'The file store did not answer; nothing was stored' },
      },
    },
  }

  paths[apiPaths.subjects] = {
    post: {
      operationId: 'readSubjects',
      tags: ['subjects'],
      description:
        "Reads subjects (a group's core, a day, a championship, a group's history, someone's own) at one moment: each whole, or only what changed since the version the device holds when its epoch and access are the ones given. A subject the caller may not open is answered missing, as one that is not there. The rows the answers name (people, Players, photos, venues) come once, in named. A read: never retried as a write.",
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaOf(SubjectsRequest) } },
      },
      responses: {
        200: {
          description: 'Each subject whole, since, or missing',
          content: { 'application/json': { schema: schemaOf(SubjectsAnswer) } },
        },
        400: errorResponse,
        401: errorResponse,
        429: errorResponse,
        503: { description: 'This store does not read by subject yet' },
      },
    },
  }

  paths[apiPaths.signals] = {
    get: {
      operationId: 'listenForSignals',
      tags: ['subjects'],
      description:
        "How this page listens for signals: the vendor, a token the API signed that lets it subscribe to exactly the channels of the caller's groups, their own and the days they were hired for, and each channel's name at the vendor. A signal is { subject, version, origin }: a device holding that subject at a lower version asks subjects since. Ask again before expiresAt and after the caller's own subject moves. none: no vendor here, the poll is all there is. On a published championship's page, public names it (its id or its address): its public channel is added, which carries only what its public page shows, and then anyone may ask, signed out included.",
      parameters: [
        {
          name: 'public',
          in: 'query',
          required: false,
          description:
            'The championship page the caller is on, by id or address: its public channel too. An unknown or unpublished one adds nothing.',
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: {
          description: 'The vendor and a token, or none',
          content: { 'application/json': { schema: schemaOf(SignalsConnection) } },
        },
        401: errorResponse,
        429: errorResponse,
      },
    },
  }

  paths[apiPaths.commands] = {
    post: {
      operationId: 'sendCommands',
      tags: ['commands'],
      description:
        'The waiting commands of a device, in order, each applied or refused on its own as its own path would, each with its commandId for idempotency. An applied command answers what it wrote into each subject, cut for the caller: a device holding the subject at from applies it and is at version; an empty wrote (a repeat) means ask since. A failure of the store stops the batch: send it again.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: schemaOf(CommandBatch) } },
      },
      responses: {
        200: {
          description: 'One outcome per command, in order',
          content: {
            'application/json': { schema: schemaOf(z.object({ outcomes: z.array(BatchOutcome) })) },
          },
        },
        400: errorResponse,
        401: errorResponse,
        429: errorResponse,
        503: { description: 'The store failed during the batch; send it again' },
      },
    },
  }

  for (const resource of historyResources) {
    const parameters = [
      {
        name: 'subject',
        in: 'query',
        required: true,
        description: `With history:<group>: a page of that group's ${resource}, newest first, cut as the history subject is. Answers { rows, next }.`,
        schema: { type: 'string' },
      },
      {
        name: 'before',
        in: 'query',
        required: false,
        description: `The previous page's next, as given: where this page starts (JSON of ${JSON.stringify(Object.keys(HistoryCursor.shape))}).`,
        schema: { type: 'string' },
      },
      {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: historyPageLimit },
      },
      /* Only the filters this resource takes; any other is refused as invalid. */
      ...Object.keys(historyFilterPaths[resource] ?? {}).map((name) => ({
        name,
        in: 'query',
        required: false,
        description: `With a history subject: only the ${resource} about this ${name} (an id). Several filters must all match.`,
        schema: { type: 'string' },
      })),
      ...(historyRanged.has(resource)
        ? [
            {
              name: 'from',
              in: 'query',
              required: false,
              description:
                'With a history subject: only entries on or after this calendar day (YYYY-MM-DD). An expense counts on its own date, anything else on the day it was recorded, in `zone`.',
              schema: { type: 'string', format: 'date' },
            },
            {
              name: 'to',
              in: 'query',
              required: false,
              description:
                'With a history subject: only entries on or before this calendar day (YYYY-MM-DD), inclusive.',
              schema: { type: 'string', format: 'date' },
            },
            {
              name: 'zone',
              in: 'query',
              required: false,
              description: `With from or to: the IANA time zone a recorded instant is read in (the group's own when absent).`,
              schema: { type: 'string' },
            },
          ]
        : []),
    ]
    paths[apiPaths.resource(resource)] = {
      get: {
        operationId: `history_${resource}`,
        tags: ['history'],
        parameters,
        responses: {
          200: {
            description: `A page of the group's ${resource}, newest first, cut for the caller`,
            content: {
              'application/json': {
                schema: schemaOf(
                  z.object({ rows: z.array(resources[resource]), next: z.string().nullable() }),
                ),
              },
            },
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
        },
      },
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Domain API',
      version: '0.1.0',
      description:
        'Reads are subjects, pages of history and named queries; every write is a named command with a client-generated commandId for idempotency, which can be dry-run first.',
    },
    paths,
    components: {
      schemas: { CommandPreview: schemaOf(CommandPreview), ApiError: schemaOf(ApiError) },
      parameters: {
        dryRun: {
          name: dryRunParam,
          in: 'query',
          required: false,
          description:
            'With 1: run the command under the same rules and store nothing; answers 200 with what it would change.',
          schema: { type: 'string', enum: ['1'] },
        },
        confirmation: {
          name: confirmationHeader,
          in: 'header',
          required: false,
          description:
            "An agent's credential needs it for a command with x-needs-confirmation: the confirmation a dry run of exactly this body answered.",
          schema: { type: 'string' },
        },
      },
    },
  }
}

/** The document as committed to `openapi.json`. */
export function renderOpenApi(): string {
  return JSON.stringify(buildOpenApi(), null, 2) + String.fromCharCode(10)
}
