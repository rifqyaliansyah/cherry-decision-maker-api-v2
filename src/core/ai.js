const { GoogleGenerativeAI } = require('@google/generative-ai');
const { SYSTEM_PROMPT, EXPLANATION_PROMPT } = require('../utils/prompts');
const logger = require('../utils/logger');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const generationConfig = {
    temperature: 1,
    topP: 0.95,
    topK: 40,
    maxOutputTokens: 8192,
};

/**
 * Build conversation history for Gemini
 */
function buildHistory(messages) {
    const history = [
        {
            role: 'user',
            parts: [{ text: SYSTEM_PROMPT }]
        },
        {
            role: 'model',
            parts: [{ text: 'Siap! Keputusan apa yang lagi kamu pertimbangkan?' }]
        }
    ];

    // Add conversation messages
    messages.forEach(msg => {
        history.push({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.content }]
        });
    });

    return history;
}

/**
 * Chat with AI
 */
async function chat(conversationHistory, userMessage) {
    try {
        const model = genAI.getGenerativeModel({
            model: 'gemini-3-flash-preview',
            generationConfig
        });

        const history = buildHistory(conversationHistory);
        const chatSession = model.startChat({ history });

        logger.debug(`Sending to Gemini: ${userMessage.substring(0, 50)}...`);
        const result = await chatSession.sendMessage(userMessage);
        const response = result.response.text();
        logger.debug(`Received from Gemini: ${response.substring(0, 50)}...`);

        return {
            success: true,
            message: response
        };

    } catch (error) {
        logger.error('Gemini API error:', error.message);

        if (error.message.includes('API key')) {
            return {
                success: false,
                error: 'Invalid API key. Check GEMINI_API_KEY in .env'
            };
        }

        if (error.message.includes('quota') || error.message.includes('rate limit')) {
            return {
                success: false,
                error: 'Rate limit exceeded. Try again in a few minutes.'
            };
        }

        return {
            success: false,
            error: 'Failed to process message. Please try again.'
        };
    }
}

/**
 * Generate explanation for calculation results
 */
async function generateExplanation(results, decisionData) {
    try {
        const model = genAI.getGenerativeModel({
            model: 'gemini-3-flash-preview',
            generationConfig: {
                ...generationConfig,
                temperature: 0.8, // More creative
                maxOutputTokens: 2048
            }
        });

        const prompt = EXPLANATION_PROMPT(results, decisionData);

        logger.debug('Generating explanation...');
        const result = await model.generateContent({
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
        });

        const explanation = result.response.text();
        logger.debug('Explanation generated');

        return {
            success: true,
            text: explanation
        };

    } catch (error) {
        logger.error('Failed to generate explanation:', error.message);

        // Fallback explanation
        const fallback = generateFallbackExplanation(results, decisionData);

        return {
            success: false,
            text: fallback,
            error: error.message
        };
    }
}

/**
 * Fallback explanation when AI fails
 */
function generateFallbackExplanation(results, decisionData) {
    const winner = results[0];
    const runnerUp = results[1];

    let text = `🎉 Hasil Perhitungan:\n\n`;
    text += `Pilihan terbaik: ${winner.option} (${winner.percentage}%)\n\n`;

    text += `Kenapa ${winner.option} menang?\n`;
    text += `Secara keseluruhan, ${winner.option} mendapat skor ${winner.totalScore} dari maksimal ${winner.maxPossibleScore} poin.\n\n`;

    if (runnerUp) {
        const diff = (winner.totalScore - runnerUp.totalScore).toFixed(2);
        text += `Dibanding ${runnerUp.option} (${runnerUp.totalScore}), ${winner.option} unggul ${diff} poin.\n\n`;
    }

    text += `💡 Catatan: Hasil ini berdasarkan pertimbangan dan bobot yang kamu tentukan. `;
    text += `Keputusan akhir tetap di tangan kamu ya!`;

    return text;
}

/**
 * Parse decision data from AI response
 * Extract structured JSON from the last assistant message
 */
function parseDecisionData(messages) {
    try {
        // Get last assistant message
        const lastAssistantMsg = messages
            .slice()
            .reverse()
            .find(msg => msg.role === 'assistant');

        if (!lastAssistantMsg) {
            logger.debug('No assistant message found');
            return null;
        }

        // Extract JSON block from message
        const jsonMatch = lastAssistantMsg.content.match(/```json\s*\n([\s\S]*?)\n```/);

        if (!jsonMatch) {
            logger.debug('No JSON block found in message');
            return null;
        }

        const jsonStr = jsonMatch[1].trim();
        const parsed = JSON.parse(jsonStr);

        // Validate structure
        if (!parsed.options || !parsed.criteria || !parsed.scores || !parsed.status) {
            logger.warn('Invalid JSON structure - missing required fields');
            return null;
        }

        // Validate data types
        if (!Array.isArray(parsed.options) || !Array.isArray(parsed.criteria)) {
            logger.warn('Invalid JSON structure - options and criteria must be arrays');
            return null;
        }

        if (typeof parsed.scores !== 'object') {
            logger.warn('Invalid JSON structure - scores must be object');
            return null;
        }

        logger.debug('Successfully parsed decision data:', {
            optionsCount: parsed.options.length,
            criteriaCount: parsed.criteria.length,
            status: parsed.status
        });

        return parsed;

    } catch (error) {
        logger.error('Failed to parse decision data:', error.message);
        return null;
    }
}

/**
 * Check if should auto-calculate
 */
function shouldAutoCalculate(aiMessage, decisionData) {
    // Don't calculate if already completed
    if (decisionData.status === 'completed') {
        logger.debug('Skipping calculation - already completed');
        return false;
    }

    const lowerMsg = aiMessage.toLowerCase();

    // Check for trigger phrases
    const triggers = [
        'siap dihitung',
        'kita hitung',
        'lanjut hitung',
        'proses sekarang',
        'oke, gue hitung',
        'baik, saya hitung',
        'mari kita hitung',
        'hitung sekarang'
    ];

    const hasTrigger = triggers.some(trigger => lowerMsg.includes(trigger));

    // Check data completeness
    const hasOptions = decisionData.options && decisionData.options.length >= 2;
    const hasCriteria = decisionData.criteria && decisionData.criteria.length >= 1;
    const hasScores = decisionData.scores && Object.keys(decisionData.scores).length > 0;

    // Additional check: all options must have scores for all criteria
    let allScoresComplete = false;
    if (hasOptions && hasCriteria && hasScores) {
        allScoresComplete = decisionData.options.every(opt => {
            const optScores = decisionData.scores[opt.id];
            if (!optScores) return false;

            return decisionData.criteria.every(crit => {
                return optScores[crit.id] !== undefined && optScores[crit.id] !== null;
            });
        });
    }

    const shouldCalculate = hasTrigger && hasOptions && hasCriteria && hasScores && allScoresComplete;

    if (shouldCalculate) {
        logger.info('Auto-calculate triggered!', {
            hasTrigger,
            hasOptions,
            hasCriteria,
            hasScores,
            allScoresComplete
        });
    } else {
        logger.debug('Auto-calculate NOT triggered', {
            hasTrigger,
            hasOptions,
            hasCriteria,
            hasScores,
            allScoresComplete
        });
    }

    return shouldCalculate;
}

module.exports = {
    chat,
    generateExplanation,
    parseDecisionData,
    shouldAutoCalculate
};