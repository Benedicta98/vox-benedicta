// Geological modules, in execution order (ARCHITECTURE §5).
import earthquake from './earthquake.js';
import volcano from './volcano.js';
import tsunami from './tsunami.js';
import landslide from './landslide.js';

export const geologyModules = [earthquake, volcano, tsunami, landslide];
