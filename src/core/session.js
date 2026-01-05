const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');

// In-memory storage
const sessions = new Map();

// Config
const SESSION_EXPIRY = 24 * 60 * 60 * 1000; // 24 hours
const MAX_SESSIONS = 100;

// Auto cleanup expired sessions every 1 hour
setInterval(() => {
    cleanupExpiredSessions();
}, 60 * 60 * 1000);

/**
 * Create new session
 */
function createSession() {
    // Cleanup if too many sessions
    if (sessions.size >= MAX_SESSIONS) {
        cleanupOldestSessions(10);
    }

    const session = {
        id: uuidv4(),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + SESSION_EXPIRY),
        messages: [],
        decisionData: {
            title: null,
            options: [],
            criteria: [],
            scores: {},
            status: 'gathering' // gathering | ready | completed
        }
    };

    sessions.set(session.id, session);
    logger.info(`Session created: ${session.id}`);

    return session;
}

/**
 * Get session by ID
 */
function getSession(sessionId) {
    const session = sessions.get(sessionId);

    if (!session) {
        return null;
    }

    // Check expiry
    if (new Date() > session.expiresAt) {
        sessions.delete(sessionId);
        logger.info(`Session expired: ${sessionId}`);
        return null;
    }

    return session;
}

/**
 * Update decision data
 */
function updateDecisionData(sessionId, decisionData) {
    const session = getSession(sessionId);

    if (!session) {
        return false;
    }

    session.decisionData = {
        ...session.decisionData,
        ...decisionData
    };

    return true;
}

/**
 * Add message to conversation
 */
function addMessage(sessionId, role, content) {
    const session = getSession(sessionId);

    if (!session) {
        return false;
    }

    session.messages.push({
        role,
        content,
        timestamp: new Date()
    });

    return true;
}

/**
 * Delete session
 */
function deleteSession(sessionId) {
    const deleted = sessions.delete(sessionId);

    if (deleted) {
        logger.info(`Session deleted: ${sessionId}`);
    }

    return deleted;
}

/**
 * Get all sessions
 */
function getAllSessions() {
    return Array.from(sessions.values());
}

/**
 * Get session count
 */
function getSessionCount() {
    return sessions.size;
}

/**
 * Cleanup expired sessions
 */
function cleanupExpiredSessions() {
    const now = new Date();
    let cleaned = 0;

    for (const [id, session] of sessions.entries()) {
        if (now > session.expiresAt) {
            sessions.delete(id);
            cleaned++;
        }
    }

    if (cleaned > 0) {
        logger.info(`Cleaned up ${cleaned} expired sessions`);
    }
}

/**
 * Cleanup oldest sessions
 */
function cleanupOldestSessions(count) {
    const sorted = Array.from(sessions.entries())
        .sort((a, b) => a[1].createdAt - b[1].createdAt);

    for (let i = 0; i < Math.min(count, sorted.length); i++) {
        sessions.delete(sorted[i][0]);
    }

    logger.info(`Cleaned up ${count} oldest sessions`);
}

module.exports = {
    createSession,
    getSession,
    updateDecisionData,
    addMessage,
    deleteSession,
    getAllSessions,
    getSessionCount
};