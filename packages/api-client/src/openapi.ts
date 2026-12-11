import {
  ApiError,
  AttachmentType,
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
  commands,
  confirmationHeader,
  dryRunParam,
  fileNameHeader,
  needsConfirmation,
  publicQueryNames,
  queries,
  queryNames,
  photoWidths,
  servedResourceNames,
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

const errorResponse = {
  description: 'The request was refused',
  content: { 'application/json': { schema: schemaOf(ApiError) } },
}

export function buildOpenApi(): JsonSchema {
  const paths: Record<string, unknown> = {}

  for (const resource of servedResourceNames) {
    paths[apiPaths.resource(resource)] = {
      get: {
        operationId: `list_${resource}`,
        tags: ['resources'],
        responses: {
          200: {
            description: `All ${resource} the actor may see`,
            content: {
              'application/json': {
                schema: schemaOf(z.object({ rows: z.array(resources[resource]) })),
              },
            },
          },
          404: errorResponse,
        },
      },
    }
  }

  for (const name of commandNames) {
    const spec = commands[name]
    const flags = commandDoc(name)
    paths[apiPaths.command(name)] = {
      post: {
        operationId: name,
        tags: ['commands'],
        description: `${flags.description} Changes: ${spec.touches.join(', ')}.`,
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
    paths[apiPaths.query(name)] = {
      post: {
        operationId: `query_${name}`,
        tags: ['queries'],
        description: open
          ? `${spec.description} Public: answered without a session.`
          : spec.description,
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: schemaOf(z.object({ input: spec.input })) },
          },
        },
        responses: {
          200: {
            description: 'The answer, as the caller may see it',
            content: {
              'application/json': {
                schema: z.toJSONSchema(z.object({ result: spec.output }), {
                  io: 'output',
                  unrepresentable: 'any',
                }),
              },
            },
          },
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

  return {
    openapi: '3.1.0',
    info: {
      title: 'Domain API',
      version: '0.1.0',
      description:
        'Reads are resource lists and named queries; every write is a named command with a client-generated commandId for idempotency, which can be dry-run first.',
    },
    paths,
    components: {
      schemas: { CommandPreview: schemaOf(CommandPreview) },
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
