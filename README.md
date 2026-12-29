# Threaded - Outfit Tracker Backend

A RESTful API backend for managing your wardrobe and creating outfit combinations. Built with Node.js, Express, PostgreSQL, and AWS S3.

## Live Demo

- **Live API:** https://threaded-backend-viab.onrender.com
- **Frontend App:** https://threaded-seven.vercel.app
- **Frontend Repo:** *([Frontend Repo](https://github.com/nikvxo/threaded-frontend))*

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** PostgreSQL (Render)
- **ORM:** Prisma
- **Authentication:** JWT (JSON Web Tokens)
- **Image Storage:** AWS S3
- **Deployment:** Render

## Features

- User authentication with JWT tokens
- CRUD operations for clothing items and outfits
- Image upload to AWS S3 with unique file naming
- PostgreSQL database with Prisma ORM
- Many-to-many relationship between outfits and clothing items
- RESTful API design with proper error handling
- CORS configured for frontend integration

## API Endpoints

### Authentication
```
POST /api/auth/register - Create new user account
POST /api/auth/login    - Login and receive JWT token
```

### Clothing Items (Protected)
```
GET    /api/clothing     - Get all clothing items
POST   /api/clothing     - Create new clothing item
PUT    /api/clothing/:id - Update clothing item
DELETE /api/clothing/:id - Delete clothing item
```

### Outfits (Protected)
```
GET    /api/outfits     - Get all outfits with items
POST   /api/outfits     - Create new outfit
PUT    /api/outfits/:id - Update outfit
DELETE /api/outfits/:id - Delete outfit
```

### Upload (Protected)
```
POST /api/upload - Upload image to S3 (returns imageUrl)
```

## Database Schema

**User**
- Stores user credentials and authentication info

**ClothingItem**
- Individual clothing pieces with images
- Belongs to a User and Category

**Outfit**
- Collections of clothing items
- Many-to-many relationship with ClothingItems

**Category**
- Organizes clothing items by type

## Local Development

### Prerequisites
- Node.js v20.19+
- PostgreSQL database
- AWS account with S3 bucket

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/nikvxo/threaded-backend.git
   cd threaded-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   
   Create a `.env` file:

   Generate a random JWT secret with `openssl rand -base64 32` and use its output for `JWT_SECRET`.
   The server rejects secrets shorter than 32 characters.

   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/threaded?sslmode=require"
   JWT_SECRET=""
   AWS_ACCESS_KEY_ID="your-aws-access-key"
   AWS_SECRET_ACCESS_KEY="your-aws-secret-key"
   AWS_REGION="us-west-1"
   AWS_BUCKET_NAME="your-bucket-name"
   ```

4. **Run database migrations**
   ```bash
   npx prisma migrate dev
   npx prisma generate
   ```

5. **Start the server**
   ```bash
   npm start
   ```
   
   Server runs at `http://localhost:3000`

### Docker Compose database

The Compose app waits for PostgreSQL to become healthy but does not mutate the database schema on startup. Apply migrations from the host, then start the app:

```bash
docker compose up -d db
DATABASE_URL="postgresql://threaded:pass@localhost:5432/threaded" npm run db:migrate:deploy
docker compose up app
```

If the existing local database was initialized with `prisma db push` and has no migration history, use a disposable database for the first migration run. `npm run db:destroy` deletes the Compose database volume and all data; back up anything important first. `npm run db:down` only stops containers and preserves the volume.

`npm run test:local` starts the database, applies checked-in migrations, and runs tests once. It leaves the database container and volume intact.

### Production migrations

Run `npm run db:migrate:deploy` with the deployment's `DATABASE_URL` as a release/pre-deploy step before starting the new application version. Run it from a release environment with the Prisma CLI installed; the production Docker image intentionally omits development dependencies. Do not use `prisma db push` against production. The repositories do not include provider-specific release configuration, so configure this command in the hosting platform.

## Authentication

Protected routes require a JWT token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

The frontend persists this bearer token in `localStorage`; scripts running in the frontend origin can access it, so prevent cross-site scripting and consider the token-storage tradeoff when changing the threat model. Tokens expire after seven days, and the frontend clears its session when an authenticated request receives `401`. Login attempts are limited to 10 per 15 minutes by default using an in-memory, per-process limiter. `AUTH_RATE_LIMIT_WINDOW_MS` and `AUTH_RATE_LIMIT_MAX` configure it; this limiter is not shared across multiple app instances.

New uploaded image keys are scoped under the authenticated user's ID. Failed outfit saves ask the API to remove their unattached upload, and replacing/deleting a clothing or outfit image removes it from S3 only when no database record references it. Cleanup failures after a record mutation are logged; images uploaded before this behavior was added are not retroactively cleaned up. The S3 IAM policy needs `s3:PutObject` and `s3:DeleteObject` access to the `uploads/` prefix.

## Project Structure

```
threaded-backend/
├── routes/          # API route handlers
├── middleware/      # Authentication middleware
├── lib/             # Prisma client and utilities
├── prisma/          # Database schema and migrations
├── generated/       # Generated Prisma client
├── index.js         # Express app configuration
└── server.js        # HTTP server startup and graceful shutdown
```

## Deployment

The application is deployed on Render with:
- Automatic deployments from main branch
- PostgreSQL database on Render
- AWS S3 for image storage
- Environment variables configured

## Key Learning Outcomes

- Built a full-stack application with separate frontend/backend
- Implemented JWT authentication from scratch
- Integrated AWS S3 for cloud file storage
- Used Prisma ORM with PostgreSQL
- Deployed to cloud platforms (Render)
- Configured CORS for cross-origin requests
- Managed environment variables across deployments

## Future Enhancements

- Category filtering and search
- Additional edge-case and upload tests
- Distributed rate limiting and additional security hardening
- Outfit recommendations based on weather
- Image optimization and caching

