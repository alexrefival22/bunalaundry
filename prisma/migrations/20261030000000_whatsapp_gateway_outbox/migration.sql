CREATE TABLE "GatewayOutbox" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "gatewayMessageId" TEXT,
  "checkedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GatewayOutbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GatewayOutbox_notificationId_key" ON "GatewayOutbox"("notificationId");
CREATE UNIQUE INDEX "GatewayOutbox_idempotencyKey_key" ON "GatewayOutbox"("idempotencyKey");
CREATE INDEX "GatewayOutbox_status_createdAt_idx" ON "GatewayOutbox"("status", "createdAt");
ALTER TABLE "GatewayOutbox" ADD CONSTRAINT "GatewayOutbox_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "NotificationLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
