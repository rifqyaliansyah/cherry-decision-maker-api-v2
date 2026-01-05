/**
 * Comprehensive API Testing Script
 * Run: node tests/api.test.js
 */

const http = require('http');

const BASE_URL = 'http://localhost:5000';
let sessionId = null;

// Helper function untuk HTTP request
function request(method, path, body = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(path, BASE_URL);

        const options = {
            method,
            hostname: url.hostname,
            port: url.port,
            path: url.pathname,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    resolve({ status: res.statusCode, data: json });
                } catch (e) {
                    resolve({ status: res.statusCode, data });
                }
            });
        });

        req.on('error', reject);

        if (body) {
            req.write(JSON.stringify(body));
        }

        req.end();
    });
}

// Test functions
async function testHealthCheck() {
    console.log('\n========================================');
    console.log('TEST 1: Health Check');
    console.log('========================================');

    const res = await request('GET', '/api/health');
    console.log('Status:', res.status);
    console.log('Response:', res.data);

    const passed = res.status === 200;
    console.log(passed ? '✅ PASSED' : '❌ FAILED');
    return passed;
}

async function testCreateSession() {
    console.log('\n========================================');
    console.log('TEST 2: Create Session');
    console.log('========================================');

    const res = await request('POST', '/api/session');
    console.log('Status:', res.status);
    console.log('Response:', res.data);

    if (res.data.sessionId) {
        sessionId = res.data.sessionId;
        console.log('✅ Session ID saved:', sessionId);
        return true;
    }

    console.log('❌ FAILED: No sessionId returned');
    return false;
}

async function testSendMessage(message, expectCalculated = false) {
    console.log('\n----------------------------------------');
    console.log('📤 USER:', message);
    console.log('----------------------------------------');

    const res = await request('POST', '/api/chat', {
        sessionId,
        message
    });

    if (res.status !== 200) {
        console.log('❌ Request failed with status:', res.status);
        return false;
    }

    // Display AI response
    const aiMsg = res.data.message || '';
    console.log('🤖 AI:', aiMsg.length > 300 ? aiMsg.substring(0, 300) + '...' : aiMsg);

    // Check decision data
    if (res.data.decisionData) {
        console.log('\n📊 Decision Data Status:', res.data.decisionData.status);
        console.log('   Options:', res.data.decisionData.options?.length || 0);
        console.log('   Criteria:', res.data.decisionData.criteria?.length || 0);
        console.log('   Scores:', Object.keys(res.data.decisionData.scores || {}).length);
    }

    // Check calculation
    console.log('\n🔢 Calculated:', res.data.calculated);

    if (res.data.calculated) {
        console.log('\n🎉 CALCULATION RESULTS:');
        console.log('   Winner:', res.data.summary?.winner);
        console.log('   Score:', res.data.summary?.winnerScore);
        console.log('   Percentage:', res.data.summary?.winnerPercentage + '%');

        console.log('\n📊 Full Rankings:');
        res.data.results?.forEach((r, idx) => {
            console.log(`   ${idx + 1}. ${r.option}: ${r.totalScore} pts (${r.percentage}%)`);
        });
    }

    // Verify expectation
    if (expectCalculated && !res.data.calculated) {
        console.log('\n❌ EXPECTED calculation but got none!');
        return false;
    }

    console.log(res.data.calculated && expectCalculated ? '\n✅ PASSED (Calculated)' : '\n✅ PASSED');
    return true;
}

async function testGetSession() {
    console.log('\n========================================');
    console.log('TEST: Get Session Info');
    console.log('========================================');

    const res = await request('GET', `/api/session/${sessionId}`);
    console.log('Status:', res.status);
    console.log('Response:', res.data);

    const passed = res.status === 200;
    console.log(passed ? '✅ PASSED' : '❌ FAILED');
    return passed;
}

async function testGetChatHistory() {
    console.log('\n========================================');
    console.log('TEST: Get Chat History');
    console.log('========================================');

    const res = await request('GET', `/api/chat/${sessionId}`);
    console.log('Status:', res.status);
    console.log('Message Count:', res.data.messageCount);
    console.log('Messages:', res.data.messages?.length);

    const passed = res.status === 200;
    console.log(passed ? '✅ PASSED' : '❌ FAILED');
    return passed;
}

async function testDeleteSession() {
    console.log('\n========================================');
    console.log('TEST: Delete Session');
    console.log('========================================');

    const res = await request('DELETE', `/api/session/${sessionId}`);
    console.log('Status:', res.status);
    console.log('Response:', res.data);

    const passed = res.status === 200;
    console.log(passed ? '✅ PASSED' : '❌ FAILED');
    return passed;
}

// Main test runner
async function runTests() {
    console.log('\n╔════════════════════════════════════════╗');
    console.log('║   API COMPREHENSIVE TEST SUITE         ║');
    console.log('╚════════════════════════════════════════╝');
    console.log('Base URL:', BASE_URL);
    console.log('Start Time:', new Date().toLocaleString());

    const results = {
        passed: 0,
        failed: 0
    };

    try {
        // Basic tests
        if (await testHealthCheck()) results.passed++; else results.failed++;
        if (await testCreateSession()) results.passed++; else results.failed++;

        if (!sessionId) {
            console.error('\n❌ Failed to create session. Stopping tests.');
            return;
        }

        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   CONVERSATION FLOW TEST               ║');
        console.log('╚════════════════════════════════════════╝');

        // Conversation flow
        await testSendMessage('Gue bingung pilih laptop nih');
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for AI

        await testSendMessage('MacBook Air vs ThinkPad X1');
        await new Promise(resolve => setTimeout(resolve, 2000));

        await testSendMessage('Harga, performa, sama battery life');
        await new Promise(resolve => setTimeout(resolve, 2000));

        await testSendMessage('Harga: 9, Performa: 8, Battery: 7');
        await new Promise(resolve => setTimeout(resolve, 2000));

        await testSendMessage('MacBook - Harga: 3, Performa: 9, Battery: 9');
        await new Promise(resolve => setTimeout(resolve, 2000));

        await testSendMessage('ThinkPad - Harga: 8, Performa: 7, Battery: 6');
        await new Promise(resolve => setTimeout(resolve, 3000));

        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   POST-CALCULATION CONVERSATION TEST   ║');
        console.log('╚════════════════════════════════════════╝');
        console.log('ℹ️  Testing if system handles messages after calculation...');

        // This should be handled gracefully (not calculate again)
        await testSendMessage('Terima kasih! Penjelasannya jelas banget');
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Check results
        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   VALIDATION TESTS                     ║');
        console.log('╚════════════════════════════════════════╝');

        if (await testGetSession()) results.passed++; else results.failed++;
        if (await testGetChatHistory()) results.passed++; else results.failed++;

        // Cleanup
        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   CLEANUP                              ║');
        console.log('╚════════════════════════════════════════╝');

        if (await testDeleteSession()) results.passed++; else results.failed++;

        // Summary
        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   TEST SUMMARY                         ║');
        console.log('╚════════════════════════════════════════╝');
        console.log(`✅ Passed: ${results.passed}`);
        console.log(`❌ Failed: ${results.failed}`);
        console.log(`📊 Total: ${results.passed + results.failed}`);
        console.log(`🎯 Success Rate: ${((results.passed / (results.passed + results.failed)) * 100).toFixed(1)}%`);

        if (results.failed === 0) {
            console.log('\n🎉 ALL TESTS PASSED! 🎉');
        } else {
            console.log('\n⚠️  Some tests failed. Check logs above.');
        }

    } catch (error) {
        console.error('\n❌ Test suite failed:', error.message);
        console.error(error.stack);
    }
}

// Run tests
runTests();