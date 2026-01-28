// Load environment variables
require('dotenv').config();

const express = require('express');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON bodies
app.use(express.json());

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Own Dog API',
      version: '2.0.0',
      description: 'API for retrieving dog breed information',
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'Authorization',
          description: 'API authentication token',
        },
      },
      schemas: {
        Breed: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
              example: 'f9643a80-af1d-422a-9f15-18d466822053',
            },
            type: {
              type: 'string',
              example: 'breed',
            },
            attributes: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  example: 'Caucasian Shepherd Dog',
                },
                description: {
                  type: 'string',
                  example: 'The Caucasian Shepherd dog is a serious guardian breed and should never be taken lightly.',
                },
                hypoallergenic: {
                  type: 'boolean',
                  example: false,
                },
                life: {
                  type: 'object',
                  properties: {
                    min: {
                      type: 'integer',
                      example: 15,
                    },
                    max: {
                      type: 'integer',
                      example: 20,
                    },
                  },
                },
                male_weight: {
                  type: 'object',
                  properties: {
                    min: {
                      type: 'integer',
                      example: 50,
                    },
                    max: {
                      type: 'integer',
                      example: 100,
                    },
                  },
                },
                female_weight: {
                  type: 'object',
                  properties: {
                    min: {
                      type: 'integer',
                      example: 50,
                    },
                    max: {
                      type: 'integer',
                      example: 100,
                    },
                  },
                },
              },
            },
          },
        },
        BreedsResponse: {
          type: 'object',
          properties: {
            data: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Breed',
              },
            },
            meta: {
              type: 'object',
              properties: {
                pagination: {
                  type: 'object',
                  properties: {
                    current: {
                      type: 'integer',
                      example: 1,
                    },
                    records: {
                      type: 'integer',
                      example: 9,
                    },
                  },
                },
              },
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              example: 'Unauthorized',
            },
            message: {
              type: 'string',
              example: 'Invalid or missing authorization token',
            },
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: ['./server.js'], // Path to the API files
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Serve Swagger UI at /api-docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Serve raw Swagger JSON at /swagger.json
app.get('/swagger.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

/**
 * Authentication Middleware
 * Checks if the Authorization header matches the required token from environment variables
 */
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const requiredToken = process.env.API_AUTH_TOKEN;

  if (!requiredToken) {
    console.error('API_AUTH_TOKEN is not set in environment variables');
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Server configuration error'
    });
  }

  if (!authHeader || authHeader !== requiredToken) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or missing authorization token'
    });
  }

  next();
};

/**
 * Mock data for dog breeds
 * Matches the Dog API v2 format
 */
const breedsData = [
  {
    id: 'f9643a80-af1d-422a-9f15-18d466822053',
    type: 'breed',
    attributes: {
      name: 'Caucasian Shepherd Dog',
      description: 'The Caucasian Shepherd dog is a serious guardian breed and should never be taken lightly.',
      hypoallergenic: false,
      life: {
        min: 15,
        max: 20
      },
      male_weight: {
        min: 50,
        max: 100
      },
      female_weight: {
        min: 50,
        max: 100
      }
    }
  },
  {
    id: 'dc5e84f8-9151-4624-836c-25b4e313118b',
    type: 'breed',
    attributes: {
      name: 'Bouvier des Flandres',
      description: "They don't build 'em like this anymore.",
      hypoallergenic: false,
      life: {
        min: 10,
        max: 14
      },
      male_weight: {
        min: 30,
        max: 40
      },
      female_weight: {
        min: 25,
        max: 35
      }
    }
  }
];

/**
 * @swagger
 * /breeds:
 *   get:
 *     summary: list breeds
 *     tags:
 *       - Breeds
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: page[number]
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number for pagination
 *       - name: page[size]
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 1000
 *         description: Number of records per page (max 1000)
 *     responses:
 *       200:
 *         description: successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BreedsResponse'
 *             examples:
 *               example:
 *                 value:
 *                   data:
 *                     - id: "f9643a80-af1d-422a-9f15-18d466822053"
 *                       type: "breed"
 *                       attributes:
 *                         name: "Caucasian Shepherd Dog"
 *                         description: "The Caucasian Shepherd dog is a serious guardian breed and should never be taken lightly."
 *                         hypoallergenic: false
 *                         life:
 *                           min: 15
 *                           max: 20
 *                         male_weight:
 *                           min: 50
 *                           max: 100
 *                         female_weight:
 *                           min: 50
 *                           max: 100
 *                     - id: "dc5e84f8-9151-4624-836c-25b4e313118b"
 *                       type: "breed"
 *                       attributes:
 *                         name: "Bouvier des Flandres"
 *                         description: "They don't build 'em like this anymore."
 *                         hypoallergenic: false
 *                         life:
 *                           min: 10
 *                           max: 14
 *                         male_weight:
 *                           min: 30
 *                           max: 40
 *                         female_weight:
 *                           min: 25
 *                           max: 35
 *                   meta:
 *                     pagination:
 *                       current: 1
 *                       records: 9
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       400:
 *         description: Bad Request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/breeds', authMiddleware, (req, res) => {
  // Parse pagination parameters
  const pageNumber = parseInt(req.query['page[number]']) || 1;
  const pageSize = parseInt(req.query['page[size]']) || 10;

  // Validate pagination parameters
  if (pageNumber < 1) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'page[number] must be at least 1'
    });
  }

  if (pageSize < 1 || pageSize > 1000) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'page[size] must be between 1 and 1000'
    });
  }

  // Calculate pagination
  const totalRecords = breedsData.length;
  const startIndex = (pageNumber - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedData = breedsData.slice(startIndex, endIndex);

  // Build response matching Dog API v2 format
  const response = {
    data: paginatedData,
    meta: {
      pagination: {
        current: pageNumber,
        records: totalRecords
      }
    }
  };

  res.json(response);
});

// Health check endpoint (optional, for testing server is running)
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log(`Swagger UI available at http://localhost:${PORT}/api-docs`);
  console.log(`Swagger JSON available at http://localhost:${PORT}/swagger.json`);
  if (!process.env.API_AUTH_TOKEN) {
    console.warn('WARNING: API_AUTH_TOKEN is not set in environment variables');
  }
});
