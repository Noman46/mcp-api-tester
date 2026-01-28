# Own Dog API

A simple Node.js Express API for retrieving dog breed information with authentication and pagination support.

## Features

- Express.js server with authentication middleware
- GET `/breeds` endpoint with pagination support
- Mock data for dog breeds matching Dog API v2 format
- Token-based authentication

## Prerequisites

- Node.js (v14 or higher)
- npm (Node Package Manager)

## Installation

Install project dependencies:

```bash
npm install
```

## Running the Server

Start the development server with nodemon (auto-reload on file changes):

```bash
npm run dev
```

Or start the production server:

```bash
npm start
```

The server will start on `http://localhost:3000` by default (or the PORT environment variable if set).

## API Endpoints

### GET /breeds

Retrieve a list of dog breeds with pagination support.

**Authentication:** Required  
**Authorization Header:** `Authorization: 1amav3ryc0mp73x70ken`

**Query Parameters:**
- `page[number]` (optional): Page number for pagination (minimum: 1, default: 1)
- `page[size]` (optional): Number of records per page (minimum: 1, maximum: 1000, default: 10)

**Example Request:**

```bash
curl -H "Authorization: 1amav3ryc0mp73x70ken" http://localhost:3000/breeds
```

**Example Request with Pagination:**

```bash
curl -H "Authorization: 1amav3ryc0mp73x70ken" "http://localhost:3000/breeds?page[number]=1&page[size]=10"
```

**Success Response (200 OK):**

```json
{
  "data": [
    {
      "id": "f9643a80-af1d-422a-9f15-18d466822053",
      "type": "breed",
      "attributes": {
        "name": "Caucasian Shepherd Dog",
        "description": "The Caucasian Shepherd dog is a serious guardian breed and should never be taken lightly.",
        "hypoallergenic": false,
        "life": {
          "min": 15,
          "max": 20
        },
        "male_weight": {
          "min": 50,
          "max": 100
        },
        "female_weight": {
          "min": 50,
          "max": 100
        }
      }
    },
    {
      "id": "dc5e84f8-9151-4624-836c-25b4e313118b",
      "type": "breed",
      "attributes": {
        "name": "Bouvier des Flandres",
        "description": "They don't build 'em like this anymore.",
        "hypoallergenic": false,
        "life": {
          "min": 10,
          "max": 14
        },
        "male_weight": {
          "min": 30,
          "max": 40
        },
        "female_weight": {
          "min": 25,
          "max": 35
        }
      }
    }
  ],
  "meta": {
    "pagination": {
      "current": 1,
      "records": 2
    }
  }
}
```

**Error Responses:**

- `401 Unauthorized`: Missing or invalid authorization token
- `400 Bad Request`: Invalid pagination parameters

## Testing

Test the API endpoint with curl:

```bash
curl -H "Authorization: 1amav3ryc0mp73x70ken" http://localhost:3000/breeds
```

Test with pagination:

```bash
curl -H "Authorization: 1amav3ryc0mp73x70ken" "http://localhost:3000/breeds?page[number]=1&page[size]=1"
```

Test authentication failure (should return 401):

```bash
curl http://localhost:3000/breeds
```

## Project Structure

```
own-dog-api/
├── server.js      # Main server file with all routes and middleware
├── package.json   # Project dependencies and scripts
└── README.md      # This file
```

## Technologies Used

- **Express.js**: Web framework for Node.js
- **Nodemon**: Development tool for auto-reloading the server

## License

## Swagger
-- http://localhost:3000/api-docs/
-- http://localhost:3000/swagger.json

ISC
