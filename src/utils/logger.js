const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
};

function timestamp() {
    return new Date().toISOString();
}

function info(message, ...args) {
    console.log(`${colors.blue}[INFO]${colors.reset} ${timestamp()} -`, message, ...args);
}

function success(message, ...args) {
    console.log(`${colors.green}[SUCCESS]${colors.reset} ${timestamp()} -`, message, ...args);
}

function warn(message, ...args) {
    console.warn(`${colors.yellow}[WARN]${colors.reset} ${timestamp()} -`, message, ...args);
}

function error(message, ...args) {
    console.error(`${colors.red}[ERROR]${colors.reset} ${timestamp()} -`, message, ...args);
}

function debug(message, ...args) {
    if (process.env.NODE_ENV === 'development') {
        console.log(`${colors.cyan}[DEBUG]${colors.reset} ${timestamp()} -`, message, ...args);
    }
}

module.exports = {
    info,
    success,
    warn,
    error,
    debug
};