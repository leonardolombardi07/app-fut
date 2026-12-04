import {
  ApiError,
  AttachmentType,
  CommandEnvelope,
  PhotoType,
  MediaImageType,
  MediaVideoType,
  actorHeader,
  apiPaths,
  commandNames,
  commands,
  fileNameHeader,
  photoWidths,
  resourceNames,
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

  for (const resource of resourceNames) {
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
    paths[apiPaths.command(name)] = {
      post: {
        operationId: name,
        tags: ['commands'],
        description: `Changes: ${spec.touches.join(', ')}.`,
        parameters:
          'anonymous' in spec
            ? []
            : [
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
          content: {
            'application/json': {
              schema: schemaOf(CommandEnvelope.extend({ input: spec.input })),
            },
          },
        },
        responses: {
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

  paths[apiPaths.file('{id}')] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    put: {
      operationId: 'uploadFile',
      tags: ['files'],
      description:
        'Stores the bytes and creates the attachments row. Idempotent on the id. Mock-phase stand-in for a signed upload URL.',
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
        'Stores a photo, video or poster frame and creates the mediaFiles row. Exactly one of groupId (a pelada or championship of that group) and venueId (the venue itself) says whose it is. Idempotent on the id. Mock-phase stand-in for a signed upload URL.',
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

  return {
    openapi: '3.1.0',
    info: {
      title: 'Domain API',
      version: '0.1.0',
      description:
        'Reads are resource lists; every write is a named command with a client-generated commandId for idempotency.',
    },
    paths,
  }
}

/** The document as committed to `openapi.json`. */
export function renderOpenApi(): string {
  return JSON.stringify(buildOpenApi(), null, 2) + String.fromCharCode(10)
}
