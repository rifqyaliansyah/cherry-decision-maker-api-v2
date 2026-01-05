const logger = require('../utils/logger');

/**
 * Normalize score based on criteria type
 */
function normalizeScore(rawScore, criteriaType) {
    if (criteriaType === 'cost') {
        // Cost: lower is better → invert (1→10, 10→1)
        return 11 - rawScore;
    } else {
        // Benefit: higher is better → no change
        return rawScore;
    }
}

/**
 * Calculate score for one option
 */
function calculateOptionScore(option, criteria, scores) {
    let totalScore = 0;
    let maxPossibleScore = 0;
    const breakdown = {};

    criteria.forEach(criterion => {
        const rawScore = scores[criterion.id] || 0;
        const weight = criterion.weight || 1;

        // Normalize based on type
        const normalizedScore = normalizeScore(rawScore, criterion.type);

        // Weighted score
        const weightedScore = normalizedScore * weight;

        // Accumulate
        totalScore += weightedScore;
        maxPossibleScore += 10 * weight;

        // Save breakdown for transparency
        breakdown[criterion.name] = {
            rawScore,
            normalizedScore,
            weight,
            weightedScore: parseFloat(weightedScore.toFixed(2)),
            contribution: maxPossibleScore > 0
                ? parseFloat(((weightedScore / (10 * weight)) * 100).toFixed(2))
                : 0
        };
    });

    // Calculate percentage
    const percentage = maxPossibleScore > 0
        ? (totalScore / maxPossibleScore) * 100
        : 0;

    return {
        option: option.name,
        optionId: option.id,
        totalScore: parseFloat(totalScore.toFixed(2)),
        maxPossibleScore,
        percentage: parseFloat(percentage.toFixed(2)),
        breakdown
    };
}

/**
 * Main calculation function
 */
function calculate(decisionData) {
    try {
        const { options, criteria, scores } = decisionData;

        // Validation
        if (!options || options.length < 2) {
            throw new Error('Need at least 2 options');
        }

        if (!criteria || criteria.length < 1) {
            throw new Error('Need at least 1 criteria');
        }

        logger.info(`Calculating ${options.length} options with ${criteria.length} criteria`);

        // Calculate each option
        const results = options.map(option => {
            const optionScores = scores[option.id] || {};
            return calculateOptionScore(option, criteria, optionScores);
        });

        // Sort by total score (descending)
        results.sort((a, b) => b.totalScore - a.totalScore);

        // Add ranking
        results.forEach((result, index) => {
            result.rank = index + 1;
        });

        logger.success(`Calculation completed. Winner: ${results[0].option}`);

        return {
            success: true,
            results,
            summary: {
                totalOptions: options.length,
                totalCriteria: criteria.length,
                winner: results[0].option,
                winnerScore: results[0].totalScore,
                winnerPercentage: results[0].percentage
            }
        };

    } catch (error) {
        logger.error('Calculation error:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Validate decision data before calculation
 */
function validate(decisionData) {
    const errors = [];

    // Check options
    if (!decisionData.options || decisionData.options.length < 2) {
        errors.push('Need at least 2 options');
    }

    // Check criteria
    if (!decisionData.criteria || decisionData.criteria.length < 1) {
        errors.push('Need at least 1 criteria');
    }

    // Check scores
    if (!decisionData.scores || Object.keys(decisionData.scores).length === 0) {
        errors.push('Scores required for all options');
    }

    // Check completeness
    decisionData.options?.forEach(option => {
        const optionScores = decisionData.scores[option.id];
        if (!optionScores) {
            errors.push(`Scores for ${option.name} incomplete`);
            return;
        }

        decisionData.criteria?.forEach(criterion => {
            if (optionScores[criterion.id] === undefined) {
                errors.push(`Score for ${criterion.name} in ${option.name} missing`);
            }
        });
    });

    return {
        isValid: errors.length === 0,
        errors
    };
}

module.exports = {
    calculate,
    validate,
    normalizeScore,
    calculateOptionScore
};