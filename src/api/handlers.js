const sessionManager = require('../core/session');
const aiService = require('../core/ai');
const calculator = require('../core/calculator');
const logger = require('../utils/logger');

async function createSession(req, res, next) {
    try {
        const session = sessionManager.createSession();

        res.json({
            success: true,
            sessionId: session.id,
            createdAt: session.createdAt,
            message: 'Session created! Mulai chat dengan POST /api/chat'
        });
    } catch (error) {
        next(error);
    }
}

async function getSession(req, res, next) {
    try {
        const { sessionId } = req.params;
        const session = sessionManager.getSession(sessionId);

        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        res.json({
            success: true,
            session: {
                id: session.id,
                createdAt: session.createdAt,
                messageCount: session.messages.length,
                status: session.decisionData.status,
                hasResult: session.decisionData.status === 'completed'
            }
        });
    } catch (error) {
        next(error);
    }
}

async function deleteSession(req, res, next) {
    try {
        const { sessionId } = req.params;
        const deleted = sessionManager.deleteSession(sessionId);

        if (!deleted) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        res.json({
            success: true,
            message: 'Session deleted'
        });
    } catch (error) {
        next(error);
    }
}

async function listSessions(req, res, next) {
    try {
        const sessions = sessionManager.getAllSessions();

        res.json({
            success: true,
            count: sessions.length,
            sessions: sessions.map(s => ({
                id: s.id,
                createdAt: s.createdAt,
                messageCount: s.messages.length,
                status: s.decisionData.status
            }))
        });
    } catch (error) {
        next(error);
    }
}

async function sendMessage(req, res, next) {
    try {
        const { sessionId, message } = req.body;
        if (!sessionId) {
            return res.status(400).json({
                success: false,
                error: 'sessionId required'
            });
        }

        if (!message || typeof message !== 'string' || message.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'message required and must be non-empty string'
            });
        }

        const session = sessionManager.getSession(sessionId);
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Check if already completed
        if (session.decisionData.status === 'completed') {
            logger.info(`Session ${sessionId} already completed - handling gracefully`);

            // Still allow conversation, but inform user
            sessionManager.addMessage(sessionId, 'user', message);

            const aiResponse = await aiService.chat(session.messages, message);

            if (!aiResponse.success) {
                return res.status(500).json({
                    success: false,
                    error: aiResponse.error
                });
            }

            sessionManager.addMessage(sessionId, 'assistant', aiResponse.message);

            return res.json({
                success: true,
                message: aiResponse.message,
                calculated: false,
                alreadyCompleted: true,
                decisionData: session.decisionData
            });
        }

        sessionManager.addMessage(sessionId, 'user', message);

        logger.info(`Processing message for session ${sessionId}`);
        const aiResponse = await aiService.chat(session.messages, message);

        if (!aiResponse.success) {
            return res.status(500).json({
                success: false,
                error: aiResponse.error
            });
        }

        sessionManager.addMessage(sessionId, 'assistant', aiResponse.message);

        const updatedSession = sessionManager.getSession(sessionId);
        const parsedData = aiService.parseDecisionData(updatedSession.messages);

        if (parsedData) {
            sessionManager.updateDecisionData(sessionId, parsedData);
        }

        const finalSession = sessionManager.getSession(sessionId);
        const shouldCalculate = aiService.shouldAutoCalculate(
            aiResponse.message,
            finalSession.decisionData
        );

        if (shouldCalculate && finalSession.decisionData.status === 'ready') {
            logger.info('Auto-calculating results...');

            const calcResult = calculator.calculate(finalSession.decisionData);

            if (calcResult.success) {
                const explanation = await aiService.generateExplanation(
                    calcResult.results,
                    finalSession.decisionData
                );

                sessionManager.updateDecisionData(sessionId, {
                    ...finalSession.decisionData,
                    status: 'completed'
                });

                if (explanation.success) {
                    sessionManager.addMessage(sessionId, 'assistant', explanation.text);
                }

                return res.json({
                    success: true,
                    message: explanation.success ? explanation.text : aiResponse.message,
                    calculated: true,
                    results: calcResult.results,
                    summary: calcResult.summary,
                    decisionData: finalSession.decisionData
                });
            } else {
                logger.error('Calculation failed:', calcResult.error);

                // Return error but don't crash
                return res.json({
                    success: true,
                    message: aiResponse.message + '\n\n⚠️ Terjadi error saat menghitung. Coba cek data-nya lagi ya!',
                    calculated: false,
                    calculationError: calcResult.error,
                    decisionData: finalSession.decisionData
                });
            }
        }

        res.json({
            success: true,
            message: aiResponse.message,
            calculated: false,
            decisionData: finalSession.decisionData
        });

    } catch (error) {
        logger.error('Error in sendMessage:', error);
        next(error);
    }
}

async function getChatHistory(req, res, next) {
    try {
        const { sessionId } = req.params;
        const session = sessionManager.getSession(sessionId);

        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        res.json({
            success: true,
            sessionId: session.id,
            messages: session.messages,
            messageCount: session.messages.length
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createSession,
    getSession,
    deleteSession,
    listSessions,
    sendMessage,
    getChatHistory
};