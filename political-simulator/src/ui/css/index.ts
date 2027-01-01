/** A csomagonkénti stíluslapok: a közös style.css után, ebben a sorrendben kerülnek az oldalra. Új csomag: új fájl és egy sor itt. */
import globe from './globe.css';
import elect from './elect.css';
import chron from './chron.css';
import tv from './tv.css';
import person from './person.css';
import scenes from './scenes.css';
import usnight from './usnight.css';
import modules from './modules.css';
import { scaleType } from '../layout.ts';
export const extraCss: string = scaleType([globe, elect, chron, tv, person, scenes, usnight, modules].join('\n'));
