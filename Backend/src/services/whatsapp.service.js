import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Format phone number to WhatsApp international standard (e.g. 919235302905)
 * @param {string|number} phone 
 * @returns {string}
 */
export const formatWhatsAppRecipient = (phone) => {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 10) {
        return `91${digits}`;
    }
    return digits;
};

/**
 * Send template message via WhatsApp Cloud API
 * @param {Object} options
 * @param {string|number} options.to - Recipient phone number
 * @param {string} options.templateName - Template name approved in Meta WhatsApp Manager (e.g. 'hello_world')
 * @param {string} [options.languageCode='en_US'] - Language code (e.g. 'en_US', 'en', 'hi')
 * @param {Array} [options.components=[]] - Template components (header, body, button parameters)
 * @returns {Promise<Object>}
 */
export const sendWhatsAppTemplate = async ({
    to,
    templateName,
    languageCode = 'en_US',
    components = []
}) => {
    try {
        const token = config.whatsappApiToken;
        const phoneId = config.whatsappPhoneNumberId;
        const version = config.whatsappApiVersion || 'v21.0';

        if (!token || !phoneId) {
            logger.error('[WhatsApp] Missing WHATSAPP_API_TOKEN or WHATSAPP_PHONE_NUMBER_ID in config.');
            return { success: false, error: 'WhatsApp API credentials not configured' };
        }

        const recipient = formatWhatsAppRecipient(to);
        const url = `https://graph.facebook.com/${version}/${phoneId}/messages`;

        const payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipient,
            type: 'template',
            template: {
                name: templateName,
                language: { code: languageCode },
                ...(components && components.length > 0 ? { components } : {})
            }
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            logger.error(`[WhatsApp] Failed to send template message to ${recipient}: ${JSON.stringify(data)}`);
            return { success: false, error: data?.error || 'Failed to send WhatsApp template' };
        }

        logger.info(`[WhatsApp] Template message '${templateName}' sent to ${recipient}. Message ID: ${data?.messages?.[0]?.id}`);
        return { success: true, data };
    } catch (error) {
        logger.error(`[WhatsApp] Exception in sendWhatsAppTemplate: ${error.message}`);
        return { success: false, error: error.message };
    }
};

/**
 * Send custom text message (requires 24-hour customer service window)
 * @param {Object} options
 * @param {string|number} options.to - Recipient phone number
 * @param {string} options.message - Text message content
 * @returns {Promise<Object>}
 */
export const sendWhatsAppText = async ({ to, message }) => {
    try {
        const token = config.whatsappApiToken;
        const phoneId = config.whatsappPhoneNumberId;
        const version = config.whatsappApiVersion || 'v21.0';

        if (!token || !phoneId) {
            logger.error('[WhatsApp] Missing WHATSAPP_API_TOKEN or WHATSAPP_PHONE_NUMBER_ID in config.');
            return { success: false, error: 'WhatsApp API credentials not configured' };
        }

        const recipient = formatWhatsAppRecipient(to);
        const url = `https://graph.facebook.com/${version}/${phoneId}/messages`;

        const payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipient,
            type: 'text',
            text: {
                preview_url: false,
                body: message
            }
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            logger.error(`[WhatsApp] Failed to send text message to ${recipient}: ${JSON.stringify(data)}`);
            return { success: false, error: data?.error || 'Failed to send WhatsApp text' };
        }

        logger.info(`[WhatsApp] Text message sent to ${recipient}. Message ID: ${data?.messages?.[0]?.id}`);
        return { success: true, data };
    } catch (error) {
        logger.error(`[WhatsApp] Exception in sendWhatsAppText: ${error.message}`);
        return { success: false, error: error.message };
    }
};

/**
 * Send welcome message to user
 * @param {string|number} to - Recipient phone number
 * @param {string} customerName - User name
 */
export const sendUserWelcomeTemplate = async (to, customerName) => {
    return sendWhatsAppTemplate({
        to,
        templateName: 'tastizo_welcome_user',
        languageCode: 'en',
        components: [
            {
                type: 'body',
                parameters: [
                    { type: 'text', parameter_name: 'customer_name', text: String(customerName || 'Customer') }
                ]
            }
        ]
    });
};

/**
 * Send welcome message to delivery partner
 * @param {string|number} to - Recipient phone number
 * @param {string} deliveryBoyName - Delivery partner name
 */
export const sendDeliveryPartnerWelcomeTemplate = async (to, deliveryBoyName) => {
    return sendWhatsAppTemplate({
        to,
        templateName: 'tastizo_welcome_delivery_partner',
        languageCode: 'en',
        components: [
            {
                type: 'body',
                parameters: [
                    { type: 'text', parameter_name: 'deliveryboy_name', text: String(deliveryBoyName || 'Delivery Partner') }
                ]
            }
        ]
    });
};

/**
 * Send welcome message to restaurant
 * @param {string|number} to - Recipient phone number
 * @param {string} restaurantName - Restaurant name
 */
export const sendRestaurantWelcomeTemplate = async (to, restaurantName) => {
    return sendWhatsAppTemplate({
        to,
        templateName: 'tastizo_welcome_restaurant',
        languageCode: 'en',
        components: [
            {
                type: 'body',
                parameters: [
                    { type: 'text', parameter_name: 'restaurant_name', text: String(restaurantName || 'Restaurant Partner') }
                ]
            }
        ]
    });
};

export default {
    sendWhatsAppTemplate,
    sendWhatsAppText,
    sendUserWelcomeTemplate,
    sendDeliveryPartnerWelcomeTemplate,
    sendRestaurantWelcomeTemplate,
    formatWhatsAppRecipient
};

