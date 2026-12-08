const twilio = require('twilio');

let twilioClient = null;

const PROVIDER_TIMEOUT_MS = Number(process.env.ALERT_PROVIDER_TIMEOUT_MS) || 12000;
const TWILIO_TRIAL_ERROR_CODES = new Set([21608, 21219, 21408, 63015, 63016]);

const withTimeout = (promise, ms, label) => {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const err = new Error(`${label} timed out after ${ms}ms`);
            err.code = 'PROVIDER_TIMEOUT';
            reject(err);
        }, ms);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
};

const isTwilioTrialError = (error) => {
    const code = Number(error?.code);
    if (TWILIO_TRIAL_ERROR_CODES.has(code)) return true;
    const msg = String(error?.message || '').toLowerCase();
    return msg.includes('trial') || msg.includes('unverified') || msg.includes('sandbox');
};


/* =========================================================
   INITIALIZE TWILIO
   Used for WhatsApp + Voice Calls
========================================================= */

const initializeTwilio = () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const phoneNumber = process.env.TWILIO_PHONE_NUMBER;
    const voiceNumber = process.env.TWILIO_VOICE_NUMBER;
    const contentSid = process.env.TWILIO_CONTENT_SID;

    if (!accountSid || !authToken) {
        console.warn('⚠️ Twilio credentials missing — WhatsApp and Voice calls disabled');

        if (!accountSid) console.warn('   Missing TWILIO_ACCOUNT_SID');
        if (!authToken) console.warn('   Missing TWILIO_AUTH_TOKEN');

        twilioClient = null;
        return null;
    }

    if (!phoneNumber) console.warn('⚠️ Missing TWILIO_PHONE_NUMBER (WhatsApp disabled)');
    if (!contentSid) console.warn('⚠️ Missing TWILIO_CONTENT_SID (WhatsApp template disabled)');
    if (!voiceNumber && !phoneNumber) {
        console.warn('⚠️ Missing TWILIO_VOICE_NUMBER (Voice calls disabled)');
    }

    try {
        twilioClient = twilio(accountSid, authToken);

        console.log('✅ Twilio initialized successfully');
        if (phoneNumber) console.log('📱 Twilio Number:', phoneNumber);
        if (voiceNumber) console.log('📞 Twilio Voice Number:', voiceNumber);
        if (contentSid) console.log('📝 Twilio Content SID:', contentSid);

        return twilioClient;
    } catch (error) {
        console.error('❌ Twilio initialization failed:', error.message);
        twilioClient = null;
        return null;
    }
};


/* =========================================================
   FORMAT PHONE NUMBER
========================================================= */

const formatPhoneNumber = (phone) => {

    if (!phone) {
        throw new Error(
            'Phone number is empty'
        );
    }

    let formattedPhone = String(phone)
        .trim()
        .replace(/[\s\-().]/g, '');

    // Already E.164
    // Example: +918871296211

    if (formattedPhone.startsWith('+')) {
        return formattedPhone;
    }

    // Indian number without +
    // Example: 918871296211

    if (
        formattedPhone.startsWith('91') &&
        formattedPhone.length === 12
    ) {
        return `+${formattedPhone}`;
    }

    // Indian number with leading zero
    // Example: 08871296211

    if (
        formattedPhone.startsWith('0')
    ) {
        formattedPhone =
            formattedPhone.substring(1);
    }

    // Indian 10-digit number
    // Example: 8871296211

    if (formattedPhone.length === 10) {
        return `+91${formattedPhone}`;
    }

    throw new Error(
        `Invalid phone number format: ${phone}`
    );
};


/* =========================================================
   SEND WHATSAPP USING TWILIO
========================================================= */

const sendWhatsApp = async (
    to,
    message,
    userName,
    googleMapsLink
) => {

    if (!twilioClient) {

        console.log(
            '⚠️ Twilio not initialized - WhatsApp not sent'
        );

        return {
            success: false,
            provider: 'twilio',
            channel: 'whatsapp',
            reason: 'Twilio not configured'
        };
    }

    try {

        const formattedPhone =
            formatPhoneNumber(to);

        const contentSid =
            process.env.TWILIO_CONTENT_SID;

        const twilioPhoneNumber =
            process.env.TWILIO_PHONE_NUMBER;

        if (!contentSid) {
            throw new Error(
                'TWILIO_CONTENT_SID is missing from .env'
            );
        }

        if (!twilioPhoneNumber) {
            throw new Error(
                'TWILIO_PHONE_NUMBER is missing from .env'
            );
        }

        console.log(
            '📤 Sending WhatsApp through Twilio...'
        );

        console.log(
            '   From:',
            twilioPhoneNumber
        );

        console.log(
            '   To:',
            formattedPhone
        );

        console.log(
            '   Content SID:',
            contentSid
        );


        /*
           Twilio template variables:

           {{1}} = userName
           {{2}} = Google Maps URL
        */

        const contentVariables =
            JSON.stringify({
                1: String(
                    userName || 'SafeHer User'
                ),

                2: String(
                    googleMapsLink || ''
                )
            });


        const result = await withTimeout(
            twilioClient.messages.create({
                contentSid,
                contentVariables,
                from: `whatsapp:${twilioPhoneNumber}`,
                to: `whatsapp:${formattedPhone}`
            }),
            PROVIDER_TIMEOUT_MS,
            'Twilio WhatsApp'
        );


        console.log(
            '✅ Twilio WhatsApp sent successfully!'
        );

        console.log(
            '   SID:',
            result.sid
        );

        console.log(
            '   Status:',
            result.status
        );


        return {

            success: true,

            provider: 'twilio',

            channel: 'whatsapp',

            sid: result.sid,

            status: result.status

        };

    } catch (error) {

        console.error(
            '❌ Twilio WhatsApp sending failed'
        );

        console.error(
            '   To:',
            to
        );

        console.error(
            '   Error:',
            error.message
        );

        if (error.code) {

            console.error(
                '   Twilio error code:',
                error.code
            );
        }

        if (error.status) {

            console.error(
                '   HTTP status:',
                error.status
            );
        }

        if (error.moreInfo) {

            console.error(
                '   More info:',
                error.moreInfo
            );
        }


        const trialRestricted = isTwilioTrialError(error);

        return {
            success: false,
            provider: 'twilio',
            channel: 'whatsapp',
            trialRestricted,
            reason: trialRestricted
                ? `Twilio trial/sandbox restriction: ${error.message}`
                : error.message,
            code: error.code,
            status: error.status,
            moreInfo: error.moreInfo
        };
    }
};


/* =========================================================
   MAKE VOICE CALL USING TWILIO
========================================================= */

const makeVoiceCall = async (to, userName) => {

    if (!twilioClient) {
        console.log('⚠️ Twilio not initialized - call not placed');

        return {
            success: false,
            provider: 'twilio',
            channel: 'voice',
            reason: 'Twilio not configured'
        };
    }

    const fromNumber =
        process.env.TWILIO_VOICE_NUMBER ||
        process.env.TWILIO_PHONE_NUMBER;

    if (!fromNumber) {
        return {
            success: false,
            provider: 'twilio',
            channel: 'voice',
            reason: 'TWILIO_VOICE_NUMBER is missing from .env'
        };
    }

    try {

        const formattedPhone = formatPhoneNumber(to);
        const twimlUrl =
            (process.env.TWILIO_TWIML_BIN_URL || '').trim() ||
            'https://webhooks.twilio.com/v1/Voice/Template/voice_text_to_speech';

        const call = await withTimeout(
            twilioClient.calls.create({
                to: formattedPhone,
                from: fromNumber,
                url: twimlUrl
            }),
            PROVIDER_TIMEOUT_MS,
            'Twilio Voice'
        );

        console.log(
            '✅ Twilio call started successfully!'
        );

        console.log(
            '   Call SID:',
            call.sid
        );

        console.log(
            '   Status:',
            call.status
        );

        return {
            success: true,
            provider: 'twilio',
            channel: 'voice',
            callId: call.sid,
            status: call.status
        };

    } catch (error) {

        console.error(
            '❌ Twilio voice call failed'
        );

        console.error(
            '   Error:',
            error.message
        );

        if (error.code) {
            console.error(
                '   Twilio error code:',
                error.code
            );
        }

        if (error.status) {
            console.error(
                '   HTTP status:',
                error.status
            );
        }

        if (error.moreInfo) {
            console.error(
                '   More info:',
                error.moreInfo
            );
        }

        const trialRestricted = isTwilioTrialError(error);

        return {
            success: false,
            provider: 'twilio',
            channel: 'voice',
            trialRestricted,
            reason: trialRestricted
                ? `Twilio trial restriction (unverified recipient): ${error.message}`
                : error.message,
            code: error.code,
            status: error.status,
            moreInfo: error.moreInfo
        };
    }
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    initializeTwilio,
    formatPhoneNumber,
    sendWhatsApp,
    makeVoiceCall
};