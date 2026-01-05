const express = require('express');
const router = express.Router();
const handlers = require('./handlers');
const sessionManager = require('../core/session');

router.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date(),
        uptime: process.uptime(),
        activeSessions: sessionManager.getSessionCount(),
        environment: process.env.NODE_ENV || 'development'
    });
});

router.get('/docs', (req, res) => {
    res.json({
        name: 'AI Decision Assistant API',
        version: '2.0.0',
        description: 'Asisten AI untuk bantu kamu ambil keputusan dengan structured data',

        features: [
            'Chat natural dengan AI',
            'AI otomatis kumpulin data terstruktur (opsi, kriteria, bobot, skor)',
            'Auto-calculate hasil di akhir conversation',
            'AI jelasin kenapa opsi X menang',
            'Support semua jenis keputusan (gadget, tempat tinggal, gebetan, dll)'
        ],

        endpoints: {
            'POST /api/session': 'Buat session baru',
            'GET /api/session/:sessionId': 'Get session info',
            'DELETE /api/session/:sessionId': 'Hapus session',
            'GET /api/sessions': 'List semua sessions',

            'POST /api/chat': 'Chat dengan AI (main endpoint)',
            'GET /api/chat/:sessionId': 'Get chat history',
        },

        flow: [
            '1. POST /api/session → Dapet sessionId',
            '2. POST /api/chat → Mulai ngobrol',
            '3. AI akan tanya: opsi apa aja? kriteria apa? dll',
            '4. Ketika data lengkap, AI auto-calculate & kasih hasil',
            '5. Done!'
        ],

        example: {
            step1: 'POST /api/session',
            step2: 'POST /api/chat { sessionId, message: "Gue bingung pilih laptop nih" }',
            step3: 'AI: "Laptopnya apa aja yang lagi kamu pertimbangkan?"',
            step4: 'POST /api/chat { sessionId, message: "MacBook Air vs ThinkPad X1" }',
            step5: '... (conversation continues) ...',
            finalResponse: {
                message: 'AI explanation',
                calculated: true,
                results: '...',
                winner: 'MacBook Air'
            }
        }
    });
});

router.post('/session', handlers.createSession);
router.get('/session/:sessionId', handlers.getSession);
router.delete('/session/:sessionId', handlers.deleteSession);
router.get('/sessions', handlers.listSessions);

router.post('/chat', handlers.sendMessage);
router.get('/chat/:sessionId', handlers.getChatHistory);

module.exports = router;