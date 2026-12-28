// Economy, recovery and crisis-response modules, in execution order.
import economy from './economy.js';
import recovery from './recovery.js';
import response from './response.js';

export const societyModules = [economy, recovery, response];
