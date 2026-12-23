import express from "express";
import { config } from "../config/env.js";
import { logger } from "../utils/logger.js";

const router = express.Router();

/**
 * GET /api/v1/whatsapp/webhook
 * Meta WhatsApp Cloud API webhook verification handshake.
 */
router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token && token === config.whatsappVerifyToken) {
    logger.info("[WhatsApp Webhook] Verification succeeded.");
    return res.status(200).send(String(challenge || ""));
  }

  logger.warn("[WhatsApp Webhook] Verification failed: invalid verify token or mode.");
  return res.sendStatus(403);
});

/**
 * POST /api/v1/whatsapp/webhook
 * Receives incoming WhatsApp messages and delivery/read status updates from Meta.
 */
router.post("/", (req, res) => {
  try {
    const body = req.body;
    if (body?.object === "whatsapp_business_account" && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const value = change?.value || {};
          if (Array.isArray(value.messages)) {
            for (const msg of value.messages) {
              logger.info(
                `[WhatsApp Webhook] Incoming message from ${msg.from} (type=${msg.type}, id=${msg.id})`
              );
            }
          }
          if (Array.isArray(value.statuses)) {
            for (const st of value.statuses) {
              logger.info(
                `[WhatsApp Webhook] Status update: id=${st.id} status=${st.status} recipient=${st.recipient_id}`
              );
            }
          }
        }
      }
      return res.status(200).send("EVENT_RECEIVED");
    }
    return res.sendStatus(404);
  } catch (error) {
    logger.error(`[WhatsApp Webhook] Error processing event: ${error.message}`);
    return res.status(200).send("EVENT_RECEIVED");
  }
});

export default router;
