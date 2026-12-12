# Deployment

For the GitHub-connected Render deployment described in this project, follow [the Render Blueprint guide](RENDER.md). The AWS ECS notes below remain an alternative deployment path.

Build each service with its own Dockerfile from the repository root. The pnpm lockfile pins the dependency graph. Use a separate database URL, task definition and health check for every service.

For AWS, use ap-south-1 unless overridden. Publish container images to ECR. Run the gateway, web app and eight services on ECS/Fargate. Place the public ALB in public subnets and service tasks, RDS, Redis and RabbitMQ in private subnets. Allow incoming internal API requests only from the gateway and authorized service security groups.

Create isolated PostgreSQL databases and roles. Install PostGIS in the geospatial database using the database administrator. Apply the migrations using each service's own role before starting its new deployment. Use RDS backups and rehearse restores.

Use ElastiCache for Redis and Amazon MQ for RabbitMQ. Set durable broker storage and monitor queue backlog, dead letters and outbox age. The consumer retries five times with exponential delay before dead-lettering. Correct the cause before replaying the original event ID.

Use task IAM roles for S3 access and Secrets Manager for private configuration. Feed OpenTelemetry into the configured collector and CloudWatch. The frontend receives public Firebase configuration and a separately restricted map key.

Production configuration rejects emulator and demo flags. Use HTTPS and exact CORS origins. Disable public ports on private service task definitions. Use an ALB health check against /health. Container health checks validate the service database connection.

## Verification-code support

A code holder can regenerate a code through the authenticated API. This invalidates the previous code. A pickup code belongs to the assigned driver and is verified by the handover party. A delivery code belongs to the receiver and is verified by the driver.

If a code expires, use authenticated regeneration. If ownership cannot be established, create a dispute, retain the assignment and audit trail, and resolve possession through the original parties. Administrative moderation records the decision and reason. Any manual database intervention requires an operational incident record and a reviewed migration.

## Retention and operations

Expire staged uploads with S3 lifecycle rules. Apply retention schedules to uploaded verification documents according to the operating policy. Account deletion revokes access and removes the application password hash, while operational order references remain for reconciliation and dispute handling. Production retention periods need to be chosen and configured before launch.
